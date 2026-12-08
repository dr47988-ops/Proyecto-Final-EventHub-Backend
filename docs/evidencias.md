# Evidencias de las integraciones con AWS

Lista de capturas para la entrega (sección 9.3 del enunciado). Las imágenes están en
`docs/evidencias/`. Algunas evidencias son la salida de texto del comando (`.txt`). Antes de capturar, revisa que no se vean
claves, contraseñas, la cadena de conexión de MongoDB ni el secreto de API Gateway.

Estado: ⬜ pendiente · ✅ hecha

## Correos (RF-10)

| # | Archivo | Qué capturar | Estado |
|---|---|---|---|
| 1 | `01-ses-identidad.jpg` | SES → Identities: el remitente en estado *Verified* | ✅ |
| 2 | `02-correo-verificacion.png` | Bandeja de entrada: correo de verificación de cuenta | ⬜ |
| 3 | `03-correo-recuperacion.png` | Correo de recuperación de contraseña | ⬜ |
| 4 | `04-correo-reserva.png` | Correo de confirmación de reserva | ⬜ |
| 5 | `05-correo-cancelacion.png` | Correo de cancelación de reserva | ⬜ |
| 6 | `06-correo-recordatorio.png` | Correo de recordatorio de un evento en las próximas 24 horas | ⬜ |
| 7 | `07-correo-reporte-diario.png` | Correo "Tu reporte diario está listo" | ⬜ |

## Almacenamiento en S3 (RC-03)

| # | Archivo | Qué capturar | Estado |
|---|---|---|---|
| 8 | `08-s3-bucket-privado.jpg` | S3 → bucket → Permissions: *Block all public access* activado | ✅ |
| 9 | `09-s3-imagenes.png` | Objetos en `events/images/` | ⬜ |
| 10 | `10-s3-reportes.png` | Objetos en `reports/` | ⬜ |
| 11 | `11-app-imagen-evento.png` | Formulario de evento con la imagen subida y la tarjeta del evento mostrándola | ⬜ |
| 12 | `12-s3-acceso-denegado.txt` | Abrir la URL de un objeto sin firma: *AccessDenied* | ✅ |

## Lambda y API Gateway (RC-01, RC-02)

| # | Archivo | Qué capturar | Estado |
|---|---|---|---|
| 13 | `13-lambda-funcion.jpg` | Lambda → `eventhub-report-generator`: diagrama con el disparador de API Gateway y EventBridge | ✅ |
| 14 | `14-api-gateway-ruta.jpg` | API Gateway → `eventhub-reports-api` → ruta `POST /reports` integrada con la Lambda | ✅ |
| 15 | `15-app-generar-reporte.png` | Panel del organizador: reporte generado en la lista | ⬜ |
| 16 | `16-reporte-pdf.png` | El PDF descargado abierto | ⬜ |
| 17 | `17-reporte-csv.png` | El CSV abierto en Excel | ⬜ |
| 18 | `18-cloudwatch-reporte.png` | CloudWatch Logs de una invocación desde el backend | ⬜ |
| 19 | `19-api-sin-secreto.jpg` | Llamada a API Gateway sin el secreto: respuesta 401 | ✅ |

## Tarea programada (RC-04)

| # | Archivo | Qué capturar | Estado |
|---|---|---|---|
| 20 | `20-scheduler.jpg`, `20b-scheduler-destino.jpg` | EventBridge → Schedules → `eventhub-daily-job`: cron, zona horaria y destino | ✅ |
| 21 | `21-cloudwatch-tarea-diaria.png` | CloudWatch Logs: "Tarea diaria terminada" con el resumen, a las 23:00 | ⬜ |
| 22 | `22-app-reporte-automatico.png` | Panel del organizador: reporte con origen "Automático" | ⬜ |

## Pruebas automatizadas

| # | Archivo | Qué capturar | Estado |
|---|---|---|---|
| 23 | `23-tests-backend.txt` | Terminal con `npm test` en verde | ✅ |
| 24 | `24-tests-lambda.txt` | Terminal con `npm run test:lambda` en verde | ✅ |

## Seguridad y costos

| # | Archivo | Qué capturar | Estado |
|---|---|---|---|
| 25 | `25-iam-politica.jpg` | IAM → `EventHubBackendPolicy` en JSON (solo S3 y SES) | ✅ |
| 26 | `26-presupuesto.jpg` | Budgets: presupuesto mensual de USD 5 | ✅ |

## Cómo provocar cada evidencia

- **Recordatorio (6):** crea un evento publicado que empiece dentro de las próximas 24
  horas, resérvalo con un correo verificado en SES y ejecuta la tarea a mano: Lambda →
  Test → evento `{"job":"daily"}`.
- **Reporte diario (7, 21, 22):** la misma ejecución manual genera el reporte y el
  correo. Para la evidencia de ejecución *automática*, captura el log de las 23:00.
- **Sin secreto (19):** en PowerShell:
  `Invoke-WebRequest -Method Post -Uri "<REPORTS_API_URL>" -SkipHttpErrorCheck | Select-Object StatusCode`
- **Acceso denegado (12):** copia la URL firmada de una imagen y borra todo lo que va
  después del `?`.
