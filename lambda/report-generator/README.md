# Lambda `eventhub-report-generator`

Función serverless independiente que genera reportes PDF o CSV de los eventos de un organizador.

```
Express  POST /api/reports
   │  HTTPS + encabezado x-internal-secret
   ▼
API Gateway (HTTP API)  POST /reports
   ▼
Lambda eventhub-report-generator
   ├─ consulta MongoDB Atlas (events, reservations, users)
   ├─ genera el PDF (pdfkit) o el CSV
   ├─ lo guarda en S3: reports/{organizerId}/{fecha}-{id}.{pdf|csv}
   └─ responde { key, format, size, events, generatedAt }
```

El mismo handler atiende la tarea diaria de EventBridge Scheduler (`{ "job": "daily" }`, `daily.mjs`):

1. **Reporte diario:** para cada organizador con eventos publicados activos genera un PDF, lo
   guarda en S3, lo registra en `reports` con `source: "scheduled"` y le avisa por correo (SES).
   Si ya existe un reporte programado del mismo día (hora de Costa Rica), no lo repite.
2. **Recordatorios:** a las reservas confirmadas de eventos que ocurren en las próximas 24 horas
   les envía un correo. Antes de enviarlo marca `reminderSentAt` con una actualización atómica,
   así el correo sale una sola vez aunque la tarea se ejecute dos veces.

Programación: `cron(0 23 * * ? *)` en la zona `America/Costa_Rica`.

## Entrada

```json
{ "organizerId": "507f1f77bcf86cd799439011", "format": "pdf", "from": "2027-01-01", "to": "2027-03-31" }
```

`from` y `to` son opcionales y filtran por la fecha del evento.

## Variables de entorno

| Variable | Valor |
|---|---|
| `MONGODB_URI` | URI de Atlas del usuario de la Lambda (lee todo; escribe en `reports` y `reservations`) |
| `MONGODB_DB` | Opcional. Base de datos, si no viene en la URI |
| `S3_BUCKET` | `eventhub-files-p4-2026` |
| `REPORTS_API_SECRET` | El mismo valor que `REPORTS_API_SECRET` del backend |
| `SES_FROM` | Remitente verificado en SES |
| `FRONTEND_URL` | URL del frontend para los enlaces de los correos |

## Permisos del rol de ejecución

- `AWSLambdaBasicExecutionRole` (logs en CloudWatch).
- `s3:PutObject` sobre `arn:aws:s3:::eventhub-files-p4-2026/reports/*`.
- `ses:SendEmail` y `ses:SendRawEmail`.

## Pruebas

```
npm install
npm test
```

## Empaquetar (PowerShell)

```powershell
cd lambda\report-generator
npm ci --omit=dev
Compress-Archive -Force -Path index.mjs,daily.mjs,db.mjs,reports.mjs,format.mjs,csv.mjs,pdf.mjs,package.json,node_modules -DestinationPath function.zip
```

Sube `function.zip` en la consola de Lambda: **Código → Cargar desde → Archivo .zip**.
Runtime Node.js 22.x o superior (desplegada con 26.x), handler `index.handler`, tiempo de espera 30 s y 512 MB de memoria.
El SDK de AWS (`@aws-sdk/client-s3`) ya viene incluido en el runtime.
