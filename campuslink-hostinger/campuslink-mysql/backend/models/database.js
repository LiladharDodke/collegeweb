// models/database.js — MySQL version for Hostinger
const mysql = require('mysql2/promise');

let pool = null;

async function getPool() {
  if (pool) return pool;

  pool = mysql.createPool({
    host:     process.env.DB_HOST     || 'localhost',
    port:     parseInt(process.env.DB_PORT || '3306'),
    user:     process.env.DB_USER     || 'root',
    password: process.env.DB_PASS     || '',
    database: process.env.DB_NAME     || 'campuslink',
    waitForConnections: true,
    connectionLimit: 10,
    charset: 'utf8mb4',
  });

  return pool;
}

// Helper: run a query, returns rows
async function query(sql, params = []) {
  const db = await getPool();
  const [rows] = await db.execute(sql, params);
  return rows;
}

// Helper: run INSERT/UPDATE/DELETE, returns result info
async function run(sql, params = []) {
  const db = await getPool();
  const [result] = await db.execute(sql, params);
  return result;
}

// Helper: get single row
async function get(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

async function initializeDatabase() {
  try {
    const db = await getPool();

    await db.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(36) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        verified TINYINT(1) DEFAULT 0,
        profile_pic VARCHAR(500) DEFAULT NULL,
        bio TEXT DEFAULT NULL,
        otp VARCHAR(6) DEFAULT NULL,
        otp_expires BIGINT DEFAULT NULL,
        online TINYINT(1) DEFAULT 0,
        last_seen BIGINT DEFAULT NULL,
        created_at BIGINT DEFAULT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS posts (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        content TEXT,
        media_url VARCHAR(500) DEFAULT NULL,
        media_type VARCHAR(20) DEFAULT NULL,
        created_at BIGINT DEFAULT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS connections (
        id VARCHAR(36) PRIMARY KEY,
        sender_id VARCHAR(36) NOT NULL,
        receiver_id VARCHAR(36) NOT NULL,
        status VARCHAR(20) DEFAULT 'pending',
        created_at BIGINT DEFAULT NULL,
        UNIQUE KEY unique_connection (sender_id, receiver_id),
        FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS messages (
        id VARCHAR(36) PRIMARY KEY,
        sender_id VARCHAR(36) NOT NULL,
        receiver_id VARCHAR(36) NOT NULL,
        message TEXT NOT NULL,
        is_read TINYINT(1) DEFAULT 0,
        created_at BIGINT DEFAULT NULL,
        FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS notifications (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        type VARCHAR(50) NOT NULL,
        message TEXT NOT NULL,
        related_user_id VARCHAR(36) DEFAULT NULL,
        is_read TINYINT(1) DEFAULT 0,
        created_at BIGINT DEFAULT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // Indexes
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_posts_user ON posts(user_id)`).catch(()=>{});
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at)`).catch(()=>{});
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_conn_sender ON connections(sender_id)`).catch(()=>{});
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_conn_receiver ON connections(receiver_id)`).catch(()=>{});
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_msg_convo ON messages(sender_id, receiver_id)`).catch(()=>{});
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id)`).catch(()=>{});

    console.log('✅ MySQL database initialized');
  } catch (err) {
    console.error('❌ DB init error:', err.message);
    process.exit(1);
  }
}

module.exports = { query, run, get, initializeDatabase };
