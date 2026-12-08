# EventHub - Backend

Backend del proyecto final EventHub.

## Tecnologías
- Node.js
- Express
- MongoDB
- JWT
- Google OAuth
- Jest

## Funcionalidades implementadas

- Registro e inicio de sesión.
- Autenticación con Google.
- Verificación de correo electrónico.
- Recuperación de contraseña.
- Autenticación mediante JWT.
- Roles de usuario y administración de usuarios.

## Requisitos

- Node.js y npm.
- Acceso a una base de datos MongoDB.
- Variables de entorno configuradas.

## Instalación

1. Clonar el repositorio:

git clone https://github.com/dr47988-ops/Proyecto-Final-EventHub-Backend.git

2. Entrar a la carpeta:

cd Proyecto-Final-EventHub-Backend

3. Instalar dependencias:

npm install

4. Crear el archivo .env utilizando .env.example como referencia.

5. Configurar las variables necesarias:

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

Las credenciales reales deben obtenerse de la persona encargada del proyecto. No deben subirse a GitHub.

## Ejecutar el servidor

node src/server.js

El servidor utiliza por defecto:

http://localhost:3000

## Correos con Amazon SES

Los correos se envían con Amazon SES (`src/services/emailService.js`):

- Verificación de correo y recuperación de contraseña.
- Confirmación y cancelación de reservas. Se envían después de la transacción y sin
  bloquear la respuesta: si el correo falla, la reserva no se ve afectada.
- Recordatorios de eventos próximos (los usa la tarea programada).

`SES_FROM` debe ser una identidad verificada en SES. Mientras la cuenta esté en el
sandbox de SES, los destinatarios también deben estar verificados. El usuario IAM del
backend solo necesita `ses:SendEmail` y `ses:SendRawEmail`.

## Imágenes de eventos en Amazon S3

El bucket es privado. `POST /api/uploads/event-image` (organizador o administrador) devuelve
una URL firmada para que el navegador suba la imagen directo a S3 (JPG, PNG o WEBP, máximo
5 MB, vence en 5 minutos). El evento guarda la clave en `imageKey` y la API responde
`imageUrl` con una URL firmada de lectura que vence en 1 hora.

## Reportes con AWS Lambda y API Gateway

`POST /api/reports` llama a la función serverless `lambda/report-generator` a través de
Amazon API Gateway. La Lambda consulta MongoDB, genera un PDF o CSV y lo guarda en S3.
`GET /api/reports` lista los reportes y `GET /api/reports/:id/download` devuelve una URL
firmada que vence en 5 minutos. Ver `lambda/report-generator/README.md`.

```
npm run test:lambda
```

## Tarea diaria con EventBridge Scheduler

La programación `eventhub-daily-job` invoca la misma Lambda con `{"job":"daily"}` todos
los días a las 23:00 (hora de Costa Rica). La tarea genera un reporte PDF para cada
organizador con eventos activos, lo registra con origen "Automático" y le avisa por
correo. También envía un recordatorio a cada reserva confirmada de un evento que ocurre
en las próximas 24 horas, una sola vez gracias al campo `reminderSentAt`.

La arquitectura, los flujos, los permisos IAM y las variables de AWS están en
[`docs/aws.md`](docs/aws.md). La lista de evidencias para la entrega está en
[`docs/evidencias.md`](docs/evidencias.md). El diagrama de base de datos está en
[`docs/base-de-datos.md`](docs/base-de-datos.md).

## Reservas y entradas

Las operaciones de reserva, cancelación y verificación usan transacciones. Configura
`MONGODB_URI` con MongoDB Atlas o un replica set local (por ejemplo
`mongodb://127.0.0.1:27017/eventhub?replicaSet=rs0`).

Se emite un QR por cupo reservado y su titular es quien realiza la reserva.
Un administrador o el organizador del evento puede verificar cada entrada una vez.
Antes del inicio se puede cancelar una reserva si ninguna entrada se ha utilizado.
Cancelar un evento invalida sus entradas y conserva el historial de reservas.

## Ejecutar pruebas

npm test

Para ejecutar también las pruebas de concurrencia, cancelación, consumo de QR
y permisos, configura `EVENTHUB_TEST_MONGO_URI` con un replica set de pruebas
antes de ejecutar `npm run test:integration`. Estas pruebas crean y eliminan su propia base
de datos temporal.

## Frontend

Repositorio:
https://github.com/dr47988-ops/Proyecto-Final-EventHub-Frontend

El frontend se ejecuta por separado, normalmente en http://localhost:5173.

## Trabajo colaborativo

Cada integrante debe crear su propia rama para desarrollar nuevas funcionalidades.

No modificar directamente la rama main sin revisar los cambios.

No subir archivos .env, contraseñas ni claves privadas.
