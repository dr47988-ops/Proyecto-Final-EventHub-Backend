# Base de datos

EventHub usa MongoDB Atlas con Mongoose. Todas las colecciones tienen `createdAt` y
`updatedAt` (`timestamps`), salvo `categories`. El diagrama sigue los modelos de
`src/models`.

```mermaid
erDiagram
  USERS ||--o{ EVENTS : "organiza"
  USERS ||--o{ RESERVATIONS : "reserva"
  USERS ||--o{ COMMENTS : "escribe"
  USERS ||--o{ REPORTS : "es dueño de"
  USERS ||--o{ REFRESH_TOKENS : "sesiones"
  USERS ||--o{ EMAIL_VERIFICATION_TOKENS : "verifica correo"
  USERS ||--o{ PASSWORD_RESET_TOKENS : "recupera contraseña"
  CATEGORIES ||--o{ EVENTS : "clasifica"
  EVENTS ||--o{ RESERVATIONS : "recibe"
  EVENTS ||--o{ COMMENTS : "recibe"
  RESERVATIONS ||--|{ TICKETS : "contiene (embebido)"

  USERS {
    ObjectId _id PK
    string name
    string email UK
    string password "hash, select false"
    string googleId UK "opcional"
    string role "attendee | organizer | admin"
    boolean isEmailVerified
    boolean isActive
  }

  CATEGORIES {
    string _id PK "slug, ej. music"
    string name
  }

  EVENTS {
    ObjectId _id PK
    string title
    string description
    string category FK "categories._id"
    date date
    date endDate
    string city
    string address
    string imageUrl "URL externa heredada"
    string imageKey "clave privada en S3"
    number price
    number capacity
    number reservedSeats
    number ticketChecks
    string status "draft | published | cancelled"
    ObjectId organizer FK "users._id"
  }

  RESERVATIONS {
    ObjectId _id PK
    ObjectId event FK "events._id"
    ObjectId user FK "users._id"
    number quantity
    string status "confirmed | cancelled"
    string attendeeName
    string eventTitle "copia al reservar"
    date eventDate "copia al reservar"
    number unitPrice "copia al reservar"
    date cancelledAt
    date reminderSentAt "lo marca la tarea diaria"
  }

  TICKETS {
    string code UK "QR"
    date usedAt
  }

  COMMENTS {
    ObjectId _id PK
    ObjectId event FK "events._id"
    ObjectId user FK "users._id"
    number rating "1 a 5"
    string text
  }

  REPORTS {
    ObjectId _id PK
    ObjectId owner FK "users._id"
    string key UK "clave en S3"
    string format "pdf | csv"
    string source "manual | scheduled"
    number size
    number events
    date from
    date to
  }

  REFRESH_TOKENS {
    ObjectId _id PK
    ObjectId user FK
    string tokenHash UK
    date expiresAt
    date revokedAt
  }

  EMAIL_VERIFICATION_TOKENS {
    ObjectId _id PK
    ObjectId user FK
    string tokenHash UK
    date expiresAt
    date usedAt
  }

  PASSWORD_RESET_TOKENS {
    ObjectId _id PK
    ObjectId userId FK
    string tokenHash UK
    date expiresAt
    date usedAt
  }
```

## Índices

| Colección | Índice | Para qué |
|---|---|---|
| `users` | `email` único; `googleId` único y disperso | Inicio de sesión con correo o Google |
| `events` | `organizer`; `{status, date}` | Panel del organizador; listado público y tarea diaria |
| `reservations` | `{event, user, status}`; `{user, createdAt}`; `tickets.code` único | Evitar reservas duplicadas; "mis reservas"; verificación de QR |
| `comments` | `event`; `{event, user}` único | Un comentario por usuario y evento |
| `reports` | `key` único; `{owner, createdAt}` | Listado de reportes del organizador |
| tokens | `tokenHash` único; `user` | Buscar el token por su hash |

## Decisiones de diseño

- **Entradas embebidas:** cada reserva guarda sus entradas (`tickets`) dentro del mismo
  documento, porque siempre se leen y se cancelan juntas.
- **Copia de datos del evento:** la reserva guarda título, fecha y precio del momento de
  la compra, para que el historial no cambie si el organizador edita el evento.
- **Cupos:** `events.reservedSeats` se actualiza dentro de una transacción junto con la
  reserva, así dos personas no pueden ocupar el último cupo.
- **Tokens con hash:** solo se guarda el hash de los tokens de sesión, de verificación y
  de recuperación; quien lea la base no puede usarlos.
- **Archivos fuera de la base:** imágenes y reportes viven en S3; MongoDB guarda solo la
  clave (`imageKey`, `reports.key`).
- **Colecciones que usa la Lambda:** lee `users`, `events` y `reservations`, inserta en
  `reports` y actualiza `reservations.reminderSentAt`.
