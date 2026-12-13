import app from './app.js';
import config from './config/env.js';
import { connectDatabase } from './config/db.js';
import AccessLease from './models/AccessLease.js';

async function startServer() {
  try {
    await connectDatabase(config.mongodbUri);
    await AccessLease.init();
    console.log('[DB] Connected to MongoDB and initialized lease indexes');

    app.listen(config.port, () => {
      console.log(`[Server] AccessLease backend listening on http://localhost:${config.port}`);
    });
  } catch (error) {
    console.error('[Startup] Failed to start server:', { errorType: error.name, code: error.code });
    process.exit(1);
  }
}

startServer();
