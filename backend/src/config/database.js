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

const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  waitForConnections: true,
  connectionLimit: 15,
  queueLimit: 0,
  decimalNumbers: true,
  timezone: 'Z',
  allowPublicKeyRetrieval: true,
  ...(sslConfig ? { ssl: sslConfig } : {}),
});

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
