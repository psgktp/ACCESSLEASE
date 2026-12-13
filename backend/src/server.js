import app from './app.js';
import config from './config/env.js';
import { connectDatabase } from './config/db.js';

async function startServer() {
  try {
    await connectDatabase(config.mongodbUri);
    console.log(`[DB] Connected to MongoDB at ${config.mongodbUri}`);

    app.listen(config.port, () => {
      console.log(`[Server] AccessLease backend listening on http://localhost:${config.port}`);
    });
  } catch (error) {
    console.error('[Startup] Failed to start server:', error.message);
    process.exit(1);
  }
}

startServer();
