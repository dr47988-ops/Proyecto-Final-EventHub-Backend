
# Evidencias de funcionamiento e integraciones de EventHub

Documentación de evidencias para la entrega del proyecto final, según la sección 9.3 del enunciado.

Las imágenes y los resultados de las pruebas automatizadas se encuentran en `docs/evidencias/`.

Algunas evidencias corresponden a capturas de pantalla y otras a archivos de texto con los resultados de ejecución.

Antes de capturar o publicar evidencias, se debe verificar que no aparezcan claves, contraseñas, tokens, cadenas de conexión de MongoDB, credenciales de AWS ni el secreto de API Gateway.

Estado: ⬜ pendiente · ✅ realizada

## Correos (RF-10)

| # | Archivo | Descripción de la evidencia | Estado |
|---|---|---|---|
| 1 | `01-ses-identidad.jpg` | SES → Identities: remitente en estado Verified | ✅ |
| 2 | `02-correo-verificacion.jpg` | Correo de verificación de cuenta | ✅ |
| 3 | `03-correo-recuperacion.jpg` | Correo de recuperación de contraseña | ✅ |
| 4 | `04-correo-reserva.jpg` | Correo de confirmación de reservación | ✅ |
| 5 | `05-correo-cancelacion.jpg` | Correo de cancelación de reservación | ✅ |
| 6 | `06-correo-recordatorio.jpg` | Correo de recordatorio de un evento en las próximas 24 horas | ✅ |
| 7 | `07-correo-reporte-diario.jpg` | Correo de notificación del reporte diario | ✅ |

## Almacenamiento en S3 (RC-03)

| # | Archivo | Descripción de la evidencia | Estado |
|---|---|---|---|
| 8 | `08-s3-bucket-privado.jpg` | S3 → Permissions: Block all public access activado | ✅ |
| 9 | `09-s3-imagenes.jpg` | Objetos almacenados en `events/images/` | ✅ |
| 10 | `10-s3-reportes.jpg` | Objetos almacenados en `reports/` | ✅ |
| 11 | `11-app-imagen-evento.jpg`, `11b-app-imagen-evento-detalle.jpg` | Formulario de evento con imagen subida y visualización de la imagen en el evento | ✅ |
| 12 | `12-s3-acceso-denegado.txt` | Acceso a un objeto sin firma rechazado mediante AccessDenied | ✅ |

## Lambda y API Gateway (RC-01, RC-02)

| # | Archivo | Descripción de la evidencia | Estado |
|---|---|---|---|
| 13 | `13-lambda-funcion.jpg` | Función `eventhub-report-generator` y sus integraciones | ✅ |
| 14 | `14-api-gateway-ruta.jpg` | API Gateway → `eventhub-reports-api` → ruta `POST /reports` integrada con Lambda | ✅ |
| 15 | `15-app-generar-reporte.jpg` | Reporte generado desde el panel del organizador | ✅ |
| 16 | `16-reporte-pdf.jpg` | Reporte PDF generado y descargado | ✅ |
| 17 | `17-reporte.csv` | Archivo CSV generado por el sistema | ✅ |
| 18 | `18-cloudwatch-reporte.jpg` | CloudWatch Logs de una invocación desde el backend | ✅ |
| 19 | `19-api-sin-secreto.jpg` | Evidencia de rechazo de una solicitud sin el secreto requerido, respuesta 401 | ✅ |

## Tarea programada (RC-04)

| # | Archivo | Descripción de la evidencia | Estado |
|---|---|---|---|
| 20 | `20-scheduler.jpg`, `20b-scheduler-destino.jpg` | EventBridge → `eventhub-daily-job`: programación cron, zona horaria y destino | ✅ |
| 21 | `21-cloudwatch-tarea-diaria.jpg`, `21a-lambda-tarea-diaria.jpg`, `21b-lambda-tarea-diaria.jpg` | CloudWatch Logs y evidencias de ejecución de la tarea diaria | ✅ |
| 22 | `22-app-reporte-automatico.jpg` | Panel del organizador con reporte de origen Automático | ✅ |

La tarea diaria está configurada para ejecutarse a las 23:00, hora de Costa Rica, mediante Amazon EventBridge Scheduler.

La ejecución automática debe distinguirse de las invocaciones manuales realizadas durante las pruebas de la función Lambda.

## Pruebas automatizadas

| # | Archivo | Descripción de la evidencia | Estado |
|---|---|---|---|
| 23 | `23-tests-backend.txt` | Ejecución de `npm test` con 136 pruebas aprobadas | ✅ |
| 24 | `24-tests-lambda.txt` | Ejecución de `npm run test:lambda` con 20 pruebas aprobadas | ✅ |
| 25 | `25-tests-autenticacion.txt` | Evidencias de las pruebas de autenticación | ✅ |
| 26 | `26-tests-backend-completo.txt` | Ejecución completa de las 136 pruebas del backend | ✅ |
| 27 | `27-tests-lambda-completo.txt` | Ejecución completa de las 20 pruebas de Lambda | ✅ |
| 28 | `28-tests-integracion.txt` | Ejecución de las 5 pruebas de integración | ✅ |
| 29 | `29-tests-logging.txt` | Ejecución de las 136 pruebas del backend después de incorporar el middleware de logging | ✅ |

### Resultados consolidados

| Categoría | Pruebas aprobadas |
|---|---:|
| Backend | 136 |
| AWS Lambda | 20 |
| Integración | 5 |
| Total | 161 |

Las pruebas fueron aprobadas durante las ejecuciones realizadas en el desarrollo del proyecto.

Las ejecuciones repetidas del backend no se contabilizan como pruebas adicionales.

### Cobertura funcional de las pruebas

Las pruebas automatizadas incluyen:

- Registro y autenticación.
- Verificación de correo electrónico.
- Reenvío del correo de verificación.
- Recuperación de contraseña.
- Gestión de sesiones y tokens.
- Autorización y control de roles.
- Validación de entradas.
- Administración de usuarios.
- Gestión de eventos.
- Reservaciones.
- Comentarios y calificaciones.
- Estadísticas del organizador.
- Carga de imágenes.
- Generación de reportes.
- Servicios de correo electrónico.
- Operaciones concurrentes de reservación.
- Consistencia de datos mediante transacciones.
- Funcionalidades de la función Lambda.

### Comandos de ejecución

Pruebas del backend:

```bash
npm test
```

Pruebas de Lambda:

```bash
npm --prefix lambda/report-generator install
npm run test:lambda
```

Pruebas de integración:

```bash
npm run test:integration
```

Para las pruebas de integración se requiere configurar `EVENTHUB_TEST_MONGO_URI` con una instancia MongoDB replica set exclusiva para pruebas.

No se debe utilizar una base de datos de producción para ejecutar las pruebas de integración.

## Evidencia del middleware de logging

El 10 de diciembre de 2026 se incorporó un middleware global para el registro de solicitudes HTTP.

Archivo:

`src/middlewares/loggerMiddleware.js`

El middleware se integra en:

`src/app.js`

Los registros incluyen:

- Fecha y hora.
- Método HTTP.
- Ruta solicitada.
- Código de respuesta HTTP.
- Tiempo de ejecución en milisegundos.

Ejemplos obtenidos durante las pruebas automatizadas:

```text
POST /api/events 201 - 24ms
POST /api/auth/login 200 - 6ms
POST /api/auth/login 401 - 2ms
GET /api/admin/users 403 - 5ms
POST /api/auth/resend-verification 429 - 2ms
POST /api/reports 201 - 10ms
```

Los códigos de respuesta correspondientes a solicitudes inválidas o no autorizadas forman parte de las pruebas de validación y seguridad.

El middleware no registra cuerpos de solicitudes, cookies, encabezados de autorización ni parámetros de consulta. Las rutas registradas no deben contener credenciales ni tokens sensibles.

### Resultados posteriores a la implementación

| Indicador | Resultado |
|---|---|
| Suites aprobadas | 11 de 11 |
| Pruebas aprobadas | 136 de 136 |
| Pruebas fallidas | 0 |
| Tiempo de ejecución | 21.389 segundos |
| Porcentaje de aprobación | 100% |

La incorporación del middleware no produjo fallos en las pruebas automatizadas del backend.

Evidencia:

[29-tests-logging.txt](evidencias/29-tests-logging.txt)

Comando utilizado para generar la evidencia desde PowerShell:

```powershell
npm test 2>&1 | Tee-Object -FilePath docs/evidencias/29-tests-logging.txt
```

## Seguridad y costos

| # | Archivo | Descripción de la evidencia | Estado |
|---|---|---|---|
| 30 | `25-iam-politica.jpg` | IAM → EventHubBackendPolicy: permisos correspondientes a S3 y SES | ✅ |
| 31 | `26-presupuesto.jpg` | AWS Budgets: presupuesto mensual de USD 5 | ✅ |

## Evidencias de funcionamiento en producción

La aplicación se encuentra desplegada en los siguientes servicios:

- Frontend en Vercel: https://eventhub-frontend-flax.vercel.app
- Backend en Render: https://eventhub-backend-mv0l.onrender.com
- Ruta de documentación Scalar: https://eventhub-backend-mv0l.onrender.com/reference

Durante las comprobaciones manuales de la aplicación desplegada se verificaron las siguientes funcionalidades:

- Inicio de sesión mediante correo y contraseña.
- Inicio de sesión mediante Google OAuth 2.0.
- Persistencia de sesión al recargar la página.
- Cierre de sesión.
- Registro de nuevos usuarios.
- Recepción de correo de verificación.
- Verificación de cuentas.
- Recuperación y restablecimiento de contraseña.
- Consulta del catálogo de eventos.
- Creación de reservaciones.
- Recepción de correos de confirmación.
- Cancelación de reservaciones.
- Recepción de correos de cancelación.
- Generación de entradas digitales con códigos QR individuales.
- Validación de entradas mediante el rol administrador.
- Rechazo de entradas utilizadas anteriormente.
- Lectura de códigos QR mediante imágenes.
- Carga y visualización de imágenes de eventos.
- Generación y descarga de reportes PDF.
- Generación y descarga de reportes CSV.
- Restricción de acceso a vistas administrativas desde el rol asistente.

Estas comprobaciones complementan las pruebas automatizadas del backend y las evidencias de las integraciones Cloud.

## Reproducción de evidencias

### Recordatorios de eventos

En el entorno autorizado del proyecto, crear un evento publicado que empiece dentro de las próximas 24 horas y realizar una reservación con un correo verificado en SES.

La ejecución manual de la tarea diaria permite comprobar el funcionamiento del envío de recordatorios.

### Reportes diarios

La ejecución de la tarea diaria genera los reportes correspondientes y envía las notificaciones por correo electrónico.

Para demostrar la ejecución automática se deben utilizar los registros de CloudWatch correspondientes a la programación de EventBridge Scheduler a las 23:00, hora de Costa Rica.

Una ejecución manual de Lambda no sustituye la evidencia de ejecución automática.

### Protección de API Gateway

La evidencia 19 documenta el rechazo de solicitudes que no incluyen el secreto requerido por la integración.

### Protección de Amazon S3

La evidencia 12 documenta el rechazo de acceso a objetos privados sin una autorización válida.

### Pruebas automatizadas

Ejecutar los comandos de pruebas correspondientes y conservar los resultados en la carpeta `docs/evidencias/`.

## Documentación relacionada

- [README del backend](../README.md)
- [Configuración e integraciones AWS](aws.md)
- [Diagrama y documentación de base de datos](base-de-datos.md)
- [Documentación de Lambda](../lambda/report-generator/README.md)

## Proyecto académico

Universidad Técnica Nacional (UTN).

Ingeniería en Software.

Proyecto final EventHub — 2026.
