const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "secreto-pruebas-eventos";

// Usuarios de prueba
const users = {
  organizer: { _id: "507f1f77bcf86cd799439011", name: "Organizador", email: "org@test.com", role: "organizer" },
  otherOrganizer: { _id: "507f1f77bcf86cd799439012", name: "Otro", email: "otro@test.com", role: "organizer" },
  attendee: { _id: "507f1f77bcf86cd799439013", name: "Asistente", email: "att@test.com", role: "attendee" },
  admin: { _id: "507f1f77bcf86cd799439014", name: "Admin", email: "admin@test.com", role: "admin" }
};

const EVENT_ID = "607f1f77bcf86cd799439021";
const COMMENT_ID = "707f1f77bcf86cd799439031";

// Prepara User.findById para que devuelva los usuarios de prueba
const mockUsers = (User) => {
  User.findById.mockImplementation(async (id) => {
    const user = Object.values(users).find((u) => u._id === id);
    return user ? { ...user, isActive: true, isEmailVerified: true } : null;
  });
};

const tokenFor = (user) =>
  jwt.sign({ userId: user._id }, process.env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "15m"
  });

// Simula las consultas encadenadas de Mongoose (.populate().sort()...)
const chain = (result) => {
  const query = {
    populate: () => query,
    sort: () => query,
    skip: () => query,
    limit: () => query,
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject)
  };
  return query;
};

// Fecha futura para los eventos de prueba
const futureDate = (days = 10) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

const validEvent = () => ({
  title: "Festival de Jazz",
  description: "Una noche de música en vivo",
  category: "music",
  date: futureDate(),
  city: "San José",
  address: "Teatro Nacional",
  price: 15000,
  capacity: 100
});

// Evento tal como lo devolvería MongoDB
const makeEvent = (overrides = {}) => {
  const event = {
    _id: EVENT_ID,
    ...validEvent(),
    date: new Date(futureDate()),
    status: "draft",
    organizer: users.organizer._id,
    save: jest.fn().mockResolvedValue(true),
    ...overrides
  };
  event.populate = jest.fn().mockResolvedValue({
    ...event,
    organizer: { _id: event.organizer, name: "Organizador" }
  });
  return event;
};

module.exports = {
  users,
  EVENT_ID,
  COMMENT_ID,
  mockUsers,
  tokenFor,
  chain,
  futureDate,
  validEvent,
  makeEvent
};
