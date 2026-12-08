import { MongoClient } from "mongodb";

// La conexión se crea fuera del handler para reutilizarla entre invocaciones
// mientras el contenedor de Lambda siga activo.
let clientPromise;

export async function getDb() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI no está configurado");

  if (!clientPromise) {
    const client = new MongoClient(process.env.MONGODB_URI, {
      maxPoolSize: 2,
      serverSelectionTimeoutMS: 8000
    });
    clientPromise = client.connect().catch((error) => {
      clientPromise = undefined;
      throw error;
    });
  }

  const client = await clientPromise;
  // Usa MONGODB_DB o la base indicada en la URI
  return client.db(process.env.MONGODB_DB || undefined);
}
