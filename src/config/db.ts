import mongoose from "mongoose";

/**
 * Connects to MongoDB using the URI from environment variables.
 * Called once when the server boots (see server.ts).
 *
 * We exit the process on failure because the app is useless without a DB
 * connection - better to fail fast and loud (e.g. visible in deploy logs)
 * than to run a server that will error on every request.
 */
export const connectDB = async (): Promise<void> => {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    console.error("MONGODB_URI is not defined in environment variables");
    process.exit(1);
  }

  try {
    const conn = await mongoose.connect(uri);
    console.log(`MongoDB connected: ${conn.connection.host}`);
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    process.exit(1);
  }
};
