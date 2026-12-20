const mysql = require('mysql2/promise');
const env = require('./environment');

function getSslConfig() {
  if (!env.db.ssl) return undefined;
  const ssl = {
    rejectUnauthorized: env.db.sslRejectUnauthorized,
  };
  if (env.db.sslCa) {
    ssl.ca = env.db.sslCa;
  }
  return ssl;
}

const sslConfig = getSslConfig();
const isFiless = env.db.host.includes('filess.io');

const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  waitForConnections: true,
  connectionLimit: env.db.connectionLimit,
  maxIdle: isFiless ? Math.min(1, env.db.connectionLimit) : env.db.connectionLimit,
  idleTimeout: isFiless ? 10000 : 30000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  connectTimeout: 20000,
  queueLimit: 0,
  decimalNumbers: true,
  timezone: 'Z',
  allowPublicKeyRetrieval: true,
  ...(sslConfig ? { ssl: sslConfig } : {}),
});

const TRANSIENT_CODES = new Set([
  'ER_USER_LIMIT_REACHED',
  'ER_CON_COUNT_ERROR',
  'PROTOCOL_CONNECTION_LOST',
  'ECONNRESET',
  'ETIMEDOUT',
]);

async function withDbRetry(fn, retries = 3) {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      attempt += 1;
      if (!TRANSIENT_CODES.has(err?.code) || attempt > retries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 350 * attempt));
    }
  }
}

const rawQuery = pool.query.bind(pool);
pool.query = (...args) => withDbRetry(() => rawQuery(...args));

const rawGetConnection = pool.getConnection.bind(pool);
pool.getConnection = () => withDbRetry(() => rawGetConnection());

async function withTransaction(callback) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

module.exports = {
  pool,
  withTransaction,
  getSslConfig,
};
