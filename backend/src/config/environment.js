const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function normalizeOrigin(origin) {
  return String(origin || '').trim().replace(/\/+$/, '');
}

function parseClientOrigins() {
  const defaults = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:5174',
    'http://127.0.0.1:5174',
  ];
  const configured = (process.env.CLIENT_ORIGIN || '')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);
  return Array.from(new Set([...configured, ...defaults]));
}

function parseDatabaseUrl() {
  const rawUrl = process.env.DATABASE_URL || process.env.MYSQL_URL || '';
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    return {
      host: parsed.hostname,
      port: Number(parsed.port) || 3306,
      user: decodeURIComponent(parsed.username || ''),
      password: decodeURIComponent(parsed.password || ''),
      database: parsed.pathname ? parsed.pathname.replace(/^\//, '') : '',
      ssl: parsed.searchParams.get('ssl-mode') === 'REQUIRED' || parsed.searchParams.get('ssl') === 'true',
    };
  } catch {
    return null;
  }
}

const urlDb = parseDatabaseUrl();
const clientOrigins = parseClientOrigins();
const allowVercelPreviews = process.env.ALLOW_VERCEL_PREVIEWS === 'true';

function isOriginAllowed(origin) {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(normalized)) {
    return true;
  }
  if (allowVercelPreviews && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalized)) {
    return true;
  }
  return clientOrigins.some((allowed) => {
    if (allowed === '*') return true;
    if (allowed.includes('*')) {
      const escaped = allowed.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]+');
      return new RegExp(`^${escaped}$`, 'i').test(normalized);
    }
    return allowed === normalized;
  });
}

const sslEnabled =
  process.env.DB_SSL === 'true' ||
  process.env.DB_SSL === '1' ||
  Boolean(urlDb?.ssl);

const dbHost = process.env.DB_HOST || urlDb?.host || '127.0.0.1';
const defaultConnLimit = dbHost.includes('filess.io')
  ? 2
  : (process.env.NODE_ENV === 'production' ? 4 : 10);

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  clientOrigin: clientOrigins[0] || 'http://localhost:5173',
  clientOrigins,
  isOriginAllowed,
  db: {
    host: dbHost,
    port: Number(process.env.DB_PORT) || urlDb?.port || 3306,
    user: process.env.DB_USER || urlDb?.user || 'root',
    password: process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : (urlDb?.password || ''),
    database: process.env.DB_NAME || urlDb?.database || 'flowpilot_ai',
    connectionLimit: Math.max(1, Number(process.env.DB_CONNECTION_LIMIT) || defaultConnLimit),
    ssl: sslEnabled,
    sslRejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
    sslCa: process.env.DB_SSL_CA ? process.env.DB_SSL_CA.replace(/\\n/g, '\n') : '',
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'flowpilot_dev_secret_nexora_2026',
    expiresIn: process.env.JWT_EXPIRES_IN || '12h',
  },
  ai: {
    provider: process.env.AI_PROVIDER || 'mock',
    apiKey: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || '',
  },
};
