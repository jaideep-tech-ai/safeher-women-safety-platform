import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

const defaultDbPath = process.env.VERCEL
  ? '/tmp/safeher-safety.db'
  : path.join(rootDir, 'server/data/safety.db');

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isVercel: Boolean(process.env.VERCEL),
  dbPath: process.env.DB_PATH || defaultDbPath,
  jwtSecret: process.env.JWT_SECRET || 'safeher-dev-jwt-secret-change-in-prod-2026',
  encryptionSecret: process.env.DATA_ENCRYPTION_KEY || 'safeher-dev-aes256-key-change-in-prod-2026',
  tokenTtlSeconds: Number(process.env.TOKEN_TTL_SECONDS || 60 * 60 * 24 * 7),
  clientDistDir: path.join(rootDir, 'client/dist'),
  corsOrigin: process.env.CORS_ORIGIN || '*'
};
