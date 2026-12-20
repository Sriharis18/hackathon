const http = require('http');
const { Server } = require('socket.io');
const app = require('./app');
const env = require('./config/environment');
const { pool } = require('./config/database');
const notificationService = require('./services/notificationService');
const slaWatchdogService = require('./services/slaWatchdogService');

async function startServer() {
  try {
    await pool.query('SELECT 1');
    console.log(`[DB] Connected to MySQL (${env.db.host}:${env.db.port}/${env.db.database})`);
  } catch (err) {
    console.error('[DB] Failed to connect to MySQL:', err.message);
    process.exit(1);
  }

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: (origin, callback) => {
        if (env.isOriginAllowed(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    socket.on('disconnect', () => {});
  });

  notificationService.attachSocketIO(io);

  server.listen(env.port, () => {
    console.log(`[FlowPilot Backend] Server listening on http://localhost:${env.port}`);
    slaWatchdogService.startWatchdogScheduler();
  });
}

startServer();
