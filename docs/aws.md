# Integraciones con AWS

EventHub usa cinco servicios de AWS en la región `us-east-1`. Este documento explica
qué hace cada uno, cómo se comunican y qué permisos tienen. Cubre RF-10 y RC-01 a RC-04.

| Requerimiento | Servicio | Recurso |
|---|---|---|
| RF-10 Correos | Amazon SES | Identidad verificada usada como `SES_FROM` |
| RC-01 Función serverless | AWS Lambda | `eventhub-report-generator` (Node.js, `lambda/report-generator`) |
| RC-02 API Gateway | Amazon API Gateway (HTTP API) | `eventhub-reports-api`, ruta `POST /reports` |
| RC-03 Almacenamiento | Amazon S3 | Bucket privado `eventhub-files-p4-2026` |
| RC-04 Cron job | Amazon EventBridge Scheduler | `eventhub-daily-job`, todos los días a las 23:00 (Costa Rica) |

## Arquitectura

```mermaid
flowchart LR
  U[Navegador<br/>Vue + Vite] -->|JWT| API[Backend Express]
  U -->|POST firmado<br/>imagen| S3[(S3 privado<br/>events/images/<br/>reports/)]
  U -->|GET firmado<br/>imagen o reporte| S3
  API --> DB[(MongoDB Atlas)]
  API -->|URLs firmadas| S3
  API -->|SendEmail| SES[Amazon SES]
  API -->|POST /reports<br/>x-internal-secret| GW[API Gateway<br/>HTTP API]
  GW --> L[Lambda<br/>report-generator]
  SCH[EventBridge Scheduler<br/>23:00 diario] -->|job: daily| L
  L --> DB
  L -->|PutObject reports/| S3
  L -->|reporte listo<br/>recordatorios| SES
  SES --> M[Correo del usuario]
  L -.logs.-> CW[CloudWatch Logs]
```

El backend y la Lambda son independientes: la Lambda tiene su propio `package.json`,
su propio rol y su propia conexión a MongoDB. El backend solo la conoce por la URL de
API Gateway.

## Flujos

### Correos (SES)

`src/services/emailService.js` envía la verificación de correo, la recuperación de
contraseña y la confirmación y cancelación de reservas. Los correos de reservas se
envían después de la transacción y sin bloquear la respuesta: si SES falla, la reserva
no se ve afectada y el error queda en el log. Los recordatorios y el aviso de reporte
diario los envía la Lambda.

Todo el contenido variable se escapa antes de insertarse en el HTML.

### Imágenes de eventos (S3)

```mermaid
sequenceDiagram
  participant N as Navegador
  participant B as Backend
  participant S as S3
  N->>B: POST /api/uploads/event-image {contentType}
  B-->>N: url + campos firmados + key (vence en 5 min)
  N->>S: POST multipart con el archivo
  S-->>N: 204
  N->>B: POST/PUT /api/events {imageKey}
  B->>B: valida que la clave sea del propio usuario
  N->>B: GET /api/events/:id
  B-->>N: imageUrl firmada (vence en 1 hora)
```

- La política firmada solo acepta JPG, PNG o WEBP, hasta 5 MB y en la clave exacta
  `events/images/{usuario}/{uuid}.{ext}`. S3 rechaza un archivo más grande con
  `EntityTooLarge`.
- El backend no deja asignar a un evento una imagen subida por otra persona.
- El archivo nunca pasa por el servidor de Express ni se guarda en el repositorio.

### Reportes bajo demanda (API Gateway + Lambda + S3)

```mermaid
sequenceDiagram
  participant N as Navegador
  participant B as Backend
  participant G as API Gateway
  participant L as Lambda
  participant D as MongoDB
  participant S as S3
  N->>B: POST /api/reports {format, from, to}
  B->>G: POST /reports + x-internal-secret
  G->>L: evento HTTP
  L->>L: valida el secreto y los datos
  L->>D: agrega eventos, reservas y check-ins
  L->>S: PutObject reports/{organizador}/{fecha}-{id}.pdf
  L-->>B: 201 {key, format, size, events}
  B->>D: guarda el registro en reports
  N->>B: GET /api/reports/:id/download
  B-->>N: URL firmada (vence en 5 min)
```

- El backend envía siempre el id del organizador autenticado; el cliente no puede
  pedir el reporte de otra persona.
- El backend comprueba que la clave devuelta empiece por `reports/{organizador}/`.
- Solo el dueño del reporte o un administrador pueden descargarlo.
- Las celdas del CSV que empiezan por `=`, `+`, `-` o `@` se escapan para evitar la
  inyección de fórmulas en Excel.

### Tarea diaria (EventBridge Scheduler + Lambda)

EventBridge Scheduler invoca la Lambda con `{"job":"daily"}` todos los días a las 23:00
(`cron(0 23 * * ? *)`, zona `America/Costa_Rica`). La tarea:

1. **Reporte diario:** para cada organizador con eventos publicados recientes o
   futuros genera un PDF, lo guarda en S3, lo registra en `reports` con
   `source: "scheduled"` y le avisa por correo. Si ya existe un reporte automático del
   día, no genera otro.
2. **Recordatorios:** para cada reserva confirmada de un evento en las próximas 24 horas
   marca `reminderSentAt` con una actualización atómica y envía el correo. Si la tarea
   corre dos veces, el correo sale una sola vez. Si SES falla, se quita la marca para
   reintentar en la siguiente ejecución.

El resultado de cada ejecución queda en CloudWatch Logs (`/aws/lambda/eventhub-report-generator`).

## Permisos (mínimo privilegio)

| Identidad | Usada por | Permisos |
|---|---|---|
| Usuario IAM `eventhub-backend` (sin consola) | Backend Express | `s3:PutObject`, `s3:GetObject` sobre `eventhub-files-p4-2026/*`; `ses:SendEmail`, `ses:SendRawEmail` |
| Rol de ejecución de la Lambda | `eventhub-report-generator` | Logs de CloudWatch; `s3:PutObject` solo sobre `reports/*`; `ses:SendEmail`, `ses:SendRawEmail` |
| Rol del Scheduler | `eventhub-daily-job` | `lambda:InvokeFunction` solo sobre `eventhub-report-generator` |
| Usuario de MongoDB Atlas de la Lambda | Lambda | Lectura y escritura sobre la base de EventHub (escribe en `reports` y marca `reservations`) |

Otras medidas:

- El bucket bloquea todo el acceso público y cifra con SSE-S3. Solo se accede con URLs
  firmadas de corta duración.
- CORS del bucket permite solo el origen del frontend.
- API Gateway es público, pero la Lambda rechaza con 401 cualquier llamada sin el
  encabezado `x-internal-secret` correcto. La comparación es de tiempo constante.
- Los errores internos de la Lambda (S3, MongoDB) no se devuelven al cliente.
- La cuenta root tiene MFA y un presupuesto mensual de USD 5 con alertas por correo.
- Ninguna clave se guarda en el repositorio: van en `.env` (ignorado por git) y en las
  variables de entorno de la Lambda.

## Variables de entorno

Backend (`.env`, ver `.env.example`):

| Variable | Uso |
|---|---|
| `AWS_REGION` | Región de S3 y SES (`us-east-1`) |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Claves del usuario IAM `eventhub-backend` |
| `S3_BUCKET` | Bucket de imágenes y reportes |
| `SES_FROM` | Remitente verificado en SES |
| `REPORTS_API_URL` | URL de API Gateway, terminada en `/reports` |
| `REPORTS_API_SECRET` | Secreto compartido con la Lambda |

Lambda (configuración de la función):

| Variable | Uso |
|---|---|
| `MONGODB_URI` | Conexión a Atlas |
| `MONGODB_DB` | Opcional, si la URI no incluye la base |
| `S3_BUCKET` | Bucket donde se guardan los reportes |
| `REPORTS_API_SECRET` | El mismo secreto del backend |
| `SES_FROM` | Remitente de los recordatorios y avisos |
| `FRONTEND_URL` | Base de los enlaces en los correos |

La Lambda no necesita claves de AWS: usa su rol de ejecución.

## Costos

Con el volumen de un proyecto académico todo cabe en la capa gratuita o cuesta
centavos: Lambda y API Gateway cobran por invocación, S3 por almacenamiento, SES por
correo enviado y EventBridge Scheduler incluye 14 millones de invocaciones al mes.

## Limitaciones conocidas

- SES está en modo sandbox: solo envía a direcciones verificadas en la consola.
- Un remitente de Gmail puede llegar a spam porque el correo sale de servidores de AWS.
  Con un dominio propio verificado (DKIM) se resolvería.
- Atlas debe permitir conexiones desde `0.0.0.0/0`, porque Lambda no tiene una IP fija
  sin una VPC con NAT, que tiene costo.
