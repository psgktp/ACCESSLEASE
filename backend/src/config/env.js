import dotenv from 'dotenv';

dotenv.config();

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/accesslease',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
};

export default config;
