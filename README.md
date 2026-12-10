
# EventHub - Backend

EventHub es una plataforma Full Stack para la publicación, administración y reservación de eventos, desarrollada como proyecto final de Ingeniería en Software de la Universidad Técnica Nacional (UTN).

El backend proporciona una API REST encargada de la autenticación, autorización, lógica de negocio, persistencia de datos, gestión de reservaciones, entradas digitales e integración con servicios Cloud.

## Aplicación desplegada

- Frontend (Vercel): https://eventhub-frontend-flax.vercel.app
- Backend (Render): https://eventhub-backend-mv0l.onrender.com
- Documentación de la API: https://eventhub-backend-mv0l.onrender.com/reference

## Tecnologías utilizadas

- Node.js
- Express.js
- MongoDB Atlas
- Mongoose
- JWT
- bcrypt
- Google OAuth 2.0
- express-validator
- Helmet
- express-rate-limit
- CORS
- cookie-parser
- Scalar / OpenAPI
- Jest
- Supertest
- Docker para pruebas de integración
- Amazon SES
- Amazon S3
- AWS Lambda
- Amazon API Gateway
- Amazon EventBridge Scheduler
- Git y GitHub
- Render

## Requerimientos funcionales

| Código | Funcionalidad |
|---|---|
| RF-01 | Registro y autenticación |
| RF-02 | Recuperación y restablecimiento de contraseña |
| RF-03 | Gestión de usuarios y roles |
| RF-04 | Gestión de eventos |
| RF-05 | Reservaciones |
| RF-06 | Entradas digitales y códigos QR |
| RF-07 | Comentarios y calificaciones |
| RF-08 | Dashboard del organizador |
| RF-09 | Dashboard administrativo |
| RF-10 | Notificaciones por correo electrónico |

## Autenticación y seguridad

- Registro e inicio de sesión mediante correo y contraseña.
- Inicio de sesión mediante Google OAuth 2.0.
- Verificación de correo electrónico.
- Reenvío del correo de verificación.
- Recuperación y restablecimiento de contraseña.
- Access tokens y refresh tokens.
- Cierre de sesión.
- Gestión de sesiones.
- Control de acceso basado en roles.
- Protección de rutas y recursos.
- Hash de contraseñas mediante bcrypt.
- Validación de entradas mediante express-validator.
- Configuración de CORS.
- Encabezados de seguridad mediante Helmet.
- Limitación de solicitudes mediante rate limiting.
- Manejo centralizado de errores.
- Middleware de logging de solicitudes HTTP.
- Administración de credenciales mediante variables de entorno.

## Middlewares

El backend utiliza middlewares para gestionar la seguridad, el procesamiento de solicitudes y el control de acceso.

| Middleware | Responsabilidad |
|---|---|
| authMiddleware.js | Autenticación de usuarios |
| roleMiddleware.js | Autorización según el rol |
| optionalAuth.js | Autenticación opcional |
| emailVerificationLimiter.js | Limitación de solicitudes de verificación |
| passwordResetLimiter.js | Limitación de solicitudes de recuperación |
| errorMiddleware.js | Manejo centralizado de errores |
| loggerMiddleware.js | Registro de solicitudes HTTP |
| Helmet | Encabezados de seguridad HTTP |
| CORS | Control de orígenes permitidos |
| express-validator | Validación de datos |
| cookie-parser | Procesamiento de cookies |

### Logging de solicitudes HTTP

El middleware se encuentra en:

`src/middlewares/loggerMiddleware.js`

Se integra globalmente en `src/app.js` antes de las rutas y los demás middlewares.

Registra:

- Fecha y hora de la solicitud.
- Método HTTP.
- Ruta solicitada.
- Código de respuesta HTTP.
- Tiempo de ejecución en milisegundos.

Ejemplo de registro:

```text
[2026-12-10T18:45:54.120Z] POST /api/auth/login 200 - 6ms
```

El middleware no registra cuerpos de solicitudes, cookies, encabezados de autorización ni parámetros de consulta.

Su funcionamiento fue comprobado mediante las 136 pruebas automatizadas del backend, sin presentar fallos.

## Roles del sistema

### Administrador

Responsable de la administración general del sistema, usuarios, categorías, eventos, reservaciones, moderación de contenido, estadísticas y reportes.

### Organizador

Responsable de la creación y administración de sus propios eventos, consulta de reservaciones, estadísticas, reportes y validación de entradas correspondientes a sus eventos.

### Asistente

Puede consultar eventos, realizar reservaciones, cancelar reservaciones según las reglas del sistema, consultar entradas digitales y participar mediante comentarios y calificaciones.

## Arquitectura general

EventHub utiliza una arquitectura con separación de responsabilidades entre el frontend, el backend, la base de datos y los servicios externos.

```mermaid
flowchart TD
    U[Usuario] --> F[Frontend Vue 3 - Vercel]
    F --> B[API REST Express - Render]
    B --> M[(MongoDB Atlas)]
    B --> SES[Amazon SES]
    B --> S3[Amazon S3]
    F -->|Carga firmada| S3
    B --> G[Amazon API Gateway]
    G --> L[AWS Lambda]
    L --> M
    L --> S3
    L --> SES
    E[EventBridge Scheduler] --> L
    L --> C[CloudWatch Logs]
```

El frontend consume los endpoints de la API REST. El backend procesa las solicitudes, aplica las reglas de negocio y se comunica con MongoDB y los servicios Cloud.

La función Lambda es independiente del servidor Express y dispone de su propia configuración y dependencias.

### Estructura del backend

```text
src/
├── config/
├── controllers/
├── middlewares/
├── models/
├── routes/
├── services/
├── utils/
├── validators/
├── app.js
└── server.js

docs/
├── evidencias/
├── aws.md
├── base-de-datos.md
└── evidencias.md

lambda/
└── report-generator/

tests/
integration/
```

Responsabilidades principales:

- `config`: configuración de MongoDB y documentación Scalar.
- `controllers`: procesamiento de solicitudes y reglas de negocio.
- `middlewares`: autenticación, autorización, logging y manejo de errores.
- `models`: modelos y esquemas de MongoDB.
- `routes`: definición de endpoints.
- `services`: servicios reutilizables e integraciones externas.
- `utils`: funciones auxiliares.
- `validators`: validación de datos.
- `tests`: pruebas automatizadas del backend.
- `integration`: pruebas de integración.
- `lambda`: función serverless independiente.
- `docs`: documentación técnica y evidencias.

## Base de datos

El sistema utiliza MongoDB Atlas para almacenar la información de usuarios, eventos, categorías, reservaciones, entradas digitales, comentarios y reportes.

Las operaciones críticas de reservación, cancelación y verificación de entradas utilizan transacciones para mantener la consistencia de los datos.

El diagrama y la documentación de la base de datos se encuentran en:

[docs/base-de-datos.md](docs/base-de-datos.md)

## Requisitos previos

- Node.js y npm.
- Git.
- Acceso a MongoDB Atlas o MongoDB configurado como replica set.
- Cliente OAuth de Google.
- Servicios Cloud configurados.
- Docker, si se desea utilizar un replica set local para las pruebas de integración.

## Instalación local

### 1. Clonar el repositorio

```bash
git clone https://github.com/dr47988-ops/Proyecto-Final-EventHub-Backend.git
```

### 2. Entrar a la carpeta

```bash
cd Proyecto-Final-EventHub-Backend
```

### 3. Instalar dependencias

```bash
npm install
```

### 4. Configurar variables de entorno

Crear un archivo `.env` utilizando `.env.example` como referencia.

```env
PORT=3000
NODE_ENV=development
MONGODB_URI=
JWT_SECRET=
JWT_REFRESH_SECRET=
GOOGLE_CLIENT_ID=
FRONTEND_URL=http://localhost:5173
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
S3_BUCKET=
SES_FROM=
REPORTS_API_URL=
REPORTS_API_SECRET=
```

Las credenciales reales deben configurarse de forma segura por los responsables del proyecto.

No se deben publicar archivos `.env`, contraseñas, claves privadas ni secretos en GitHub.

### 5. Ejecutar el servidor

```bash
npm start
```

También puede ejecutarse mediante:

```bash
node src/server.js
```

El servidor utiliza por defecto:

http://localhost:3000

## Documentación de la API

La API REST dispone de documentación mediante Scalar y OpenAPI.

- Documentación local: http://localhost:3000/reference
- Documentación en producción: https://eventhub-backend-mv0l.onrender.com/reference

La configuración se encuentra en:

`src/config/scalar.js`

### Módulos principales de la API

| Ruta base | Módulo |
|---|---|
| `/api/auth` | Autenticación |
| `/api/admin` | Administración |
| `/api/events` | Eventos |
| `/api/comments` | Comentarios y calificaciones |
| `/api/organizer` | Estadísticas del organizador |
| `/api/reservations` | Reservaciones y entradas digitales |
| `/api/categories` | Categorías |
| `/api/uploads` | Carga de imágenes |
| `/api/reports` | Reportes |

La documentación de Scalar permite consultar los endpoints, métodos HTTP, parámetros y requisitos de autenticación según las operaciones documentadas.

## Integraciones Cloud

| Requerimiento | Servicio |
|---|---|
| RF-10 - Notificaciones | Amazon SES |
| RC-01 - Función serverless | AWS Lambda |
| RC-02 - API Gateway | Amazon API Gateway |
| RC-03 - Almacenamiento externo | Amazon S3 |
| RC-04 - Tareas programadas | Amazon EventBridge Scheduler |

## Correos con Amazon SES

Los correos se envían con Amazon SES mediante `src/services/emailService.js`.

- Verificación de correo electrónico.
- Reenvío del correo de verificación.
- Recuperación de contraseña.
- Confirmación de reservaciones.
- Confirmación de cancelaciones.
- Recordatorios de eventos próximos mediante la tarea programada.
- Notificaciones de reportes automáticos.

Los correos de reservaciones se envían después de la transacción y sin bloquear la respuesta. Si el envío falla, la reservación no se ve afectada.

`SES_FROM` debe corresponder a una identidad verificada en SES.

Mientras la cuenta esté en modo sandbox, los destinatarios también deben estar verificados.

El usuario IAM del backend requiere los permisos de correo `ses:SendEmail` y `ses:SendRawEmail`, además de los permisos de almacenamiento correspondientes a S3.

## Imágenes de eventos en Amazon S3

El bucket de almacenamiento es privado.

El endpoint `POST /api/uploads/event-image`, disponible para organizadores y administradores autorizados, devuelve información firmada para que el navegador cargue la imagen directamente en S3.

Características:

- Formatos JPG, PNG y WEBP.
- Tamaño máximo de 5 MB.
- Autorización de carga válida durante 5 minutos.
- Almacenamiento de la clave mediante `imageKey`.
- Consulta mediante `imageUrl` con URL firmada de lectura válida durante una hora.

## Reportes con AWS Lambda y API Gateway

El endpoint `POST /api/reports` llama a la función serverless `lambda/report-generator` mediante Amazon API Gateway.

La función consulta MongoDB, procesa los datos, genera un documento PDF o CSV y lo almacena en Amazon S3.

Endpoints principales:

| Método | Endpoint | Descripción |
|---|---|---|
| POST | `/api/reports` | Generar reporte |
| GET | `/api/reports` | Consultar reportes |
| GET | `/api/reports/:id/download` | Obtener enlace de descarga |

Las URLs firmadas para descargar reportes tienen una duración de 5 minutos.

Documentación adicional:

[lambda/report-generator/README.md](lambda/report-generator/README.md)

## Tarea diaria con EventBridge Scheduler

La programación `eventhub-daily-job` invoca la función Lambda con el evento:

```json
{"job":"daily"}
```

La tarea está configurada para ejecutarse todos los días a las 23:00, hora de Costa Rica.

Sus responsabilidades incluyen:

- Consultar eventos y reservaciones.
- Generar un reporte PDF para cada organizador con eventos activos.
- Almacenar el reporte en S3.
- Registrar el reporte con origen "Automático".
- Notificar al organizador mediante correo electrónico.
- Enviar recordatorios de eventos que ocurren durante las próximas 24 horas.

El campo `reminderSentAt` permite evitar el envío repetido de recordatorios.

Las evidencias de la configuración y ejecución de la tarea se encuentran en `docs/evidencias/`.

## Reservaciones y entradas digitales

Las operaciones de reservación, cancelación y verificación utilizan transacciones de MongoDB.

Para ejecutar estas operaciones, `MONGODB_URI` debe apuntar a MongoDB Atlas o a un replica set local.

Ejemplo de conexión local:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/eventhub?replicaSet=rs0
```

Reglas de negocio:

- Se emite un código QR por cada cupo reservado.
- El titular de las entradas es quien realiza la reservación.
- Un administrador o el organizador responsable puede verificar las entradas.
- Una entrada no puede utilizarse más de una vez.
- Antes del inicio del evento se puede cancelar una reservación si ninguna de sus entradas se ha utilizado.
- La cancelación de un evento invalida sus entradas y conserva el historial de reservaciones.
- Las transacciones permiten mantener la consistencia en las operaciones concurrentes.

## Pruebas automatizadas

El proyecto utiliza Jest y Supertest para comprobar el funcionamiento de los servicios y endpoints, incluyendo autenticación, autorización, validaciones y operaciones de reservación.

### Pruebas del backend

```bash
npm test
```

Los módulos evaluados incluyen:

- Autenticación.
- Verificación de correo electrónico.
- Administración de usuarios.
- Gestión de eventos.
- Comentarios y calificaciones.
- Reservaciones.
- Estadísticas del organizador.
- Carga de imágenes.
- Generación de reportes.
- Servicios de correo electrónico.
- Notificaciones de reservaciones.

### Pruebas de la función Lambda

Instalar las dependencias de la función:

```bash
npm --prefix lambda/report-generator install
```

Ejecutar las pruebas:

```bash
npm run test:lambda
```

### Pruebas de integración

Configurar la variable `EVENTHUB_TEST_MONGO_URI` con una conexión a un replica set exclusivo para pruebas.

```bash
npm run test:integration
```

Estas pruebas crean y eliminan su propia base de datos temporal.

No se debe utilizar una base de datos de producción para ejecutar las pruebas de integración.

### Resultados de las pruebas

| Categoría | Pruebas aprobadas |
|---|---:|
| Backend | 136 |
| AWS Lambda | 20 |
| Integración | 5 |
| Total | 161 |

Las 161 pruebas fueron aprobadas durante las ejecuciones realizadas en el desarrollo del proyecto.

El 10 de diciembre de 2026 se ejecutaron nuevamente las pruebas del backend después de incorporar el middleware de logging, obteniendo los siguientes resultados:

| Indicador | Resultado |
|---|---|
| Suites aprobadas | 11 de 11 |
| Pruebas aprobadas | 136 de 136 |
| Pruebas fallidas | 0 |
| Tiempo de ejecución | 21.389 segundos |
| Porcentaje de aprobación | 100% |

Las pruebas de Lambda e integración corresponden a las ejecuciones anteriores.

### Evidencias de pruebas

- [Pruebas de autenticación](docs/evidencias/25-tests-autenticacion.txt)
- [Pruebas completas del backend](docs/evidencias/26-tests-backend-completo.txt)
- [Pruebas completas de Lambda](docs/evidencias/27-tests-lambda-completo.txt)
- [Pruebas de integración](docs/evidencias/28-tests-integracion.txt)
- [Pruebas posteriores a la implementación del logging](docs/evidencias/29-tests-logging.txt)

## Documentación técnica y evidencias

- [Arquitectura, integraciones Cloud, permisos IAM y variables de AWS](docs/aws.md)
- [Diagrama y documentación de base de datos](docs/base-de-datos.md)
- [Evidencias de funcionamiento e integraciones](docs/evidencias.md)
- [Documentación de la función Lambda](lambda/report-generator/README.md)

La documentación incluye información sobre los servicios externos, los flujos de comunicación, la configuración y las evidencias de las integraciones.

## Despliegue en producción

El backend está desplegado en Render y conectado al repositorio de GitHub.

La rama `main` contiene la versión destinada a producción.

Las variables de entorno se configuran desde el panel de Render, sin almacenar secretos en el repositorio.

El frontend se encuentra desplegado en Vercel y se comunica con el backend mediante solicitudes HTTP.

Los registros de solicitudes HTTP generados por el middleware de logging pueden consultarse en los logs del servicio de Render una vez desplegada la versión que lo incorpora.

## Repositorio del frontend

https://github.com/dr47988-ops/Proyecto-Final-EventHub-Frontend

El frontend se ejecuta de manera independiente y utiliza normalmente el puerto 5173 durante el desarrollo local.

## Limitaciones conocidas

- El servicio gratuito de Render puede presentar una demora inicial después de un periodo de inactividad.
- Amazon SES se encuentra en modo sandbox, por lo que los destinatarios deben estar verificados.
- Algunos correos pueden llegar a la carpeta de spam dependiendo del proveedor de correo.
- Las operaciones transaccionales requieren MongoDB Atlas o un replica set.
- Las URLs firmadas de almacenamiento y descarga tienen una duración limitada.

## Trabajo colaborativo

- Utilizar ramas independientes durante el desarrollo.
- Revisar los cambios antes de integrarlos en la rama principal.
- Ejecutar las pruebas correspondientes antes de subir modificaciones.
- Mantener un historial de commits descriptivo.
- No publicar credenciales privadas ni archivos `.env`.

## Uso de herramientas de inteligencia artificial

Durante el desarrollo se utilizaron herramientas de inteligencia artificial como apoyo para la implementación, revisión de código, resolución de errores, pruebas, documentación y configuración del despliegue.

Los integrantes son responsables de revisar, validar y comprender las soluciones incorporadas al proyecto, así como de explicar su funcionamiento durante la defensa técnica individual.

## Proyecto académico

Universidad Técnica Nacional (UTN).

Ingeniería en Software.

Proyecto final EventHub — 2026.
