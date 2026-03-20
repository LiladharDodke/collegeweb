// server.js — MySQL version for Hostinger
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');

const { initializeDatabase, get, run, query } = require('./models/database');
const { JWT_SECRET } = require('./middleware/auth');

const authRoutes        = require('./routes/auth');
const userRoutes        = require('./routes/users');
const postRoutes        = require('./routes/posts');
const connectionRoutes  = require('./routes/connections');
const messageRoutes     = require('./routes/messages');
const notificationRoutes = require('./routes/notifications');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*', methods: ['GET', 'POST'] } });

// Init DB then start server
initializeDatabase().then(() => {
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
  app.use(express.static(path.join(__dirname, '../frontend')));

  app.use('/api/auth',          authRoutes);
  app.use('/api/users',         userRoutes);
  app.use('/api/posts',         postRoutes);
  app.use('/api/connections',   connectionRoutes);
  app.use('/api/messages',      messageRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date() }));
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api') && !req.path.startsWith('/uploads'))
      res.sendFile(path.join(__dirname, '../frontend/index.html'));
  });

  // =====================
  // SOCKET.IO Real-time
  // =====================
  const onlineUsers = new Map();

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      get('SELECT id, name, email, profile_pic FROM users WHERE id = ? AND verified = 1', [decoded.userId])
        .then(user => {
          if (!user) return next(new Error('User not found'));
          socket.user = user;
          next();
        });
    } catch { next(new Error('Invalid token')); }
  });

  io.on('connection', async (socket) => {
    const userId = socket.user.id;
    console.log(`⚡ ${socket.user.name} connected`);

    if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
    onlineUsers.get(userId).add(socket.id);
    await run('UPDATE users SET online = 1 WHERE id = ?', [userId]);
    socket.join(`user:${userId}`);

    const connections = await query(`
      SELECT CASE WHEN sender_id = ? THEN receiver_id ELSE sender_id END as peer_id
      FROM connections WHERE (sender_id = ? OR receiver_id = ?) AND status = 'accepted'
    `, [userId, userId, userId]);
    connections.forEach(({ peer_id }) => io.to(`user:${peer_id}`).emit('user_online', { userId, online: true }));

    socket.on('send_message', async ({ receiverId, message }) => {
      if (!message?.trim() || !receiverId || message.length > 1000) return;
      const connected = await get(`
        SELECT id FROM connections WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)) AND status = 'accepted'
      `, [userId, receiverId, receiverId, userId]);
      if (!connected) { socket.emit('error', { message: 'Not connected with this user' }); return; }

      const msgId = uuidv4();
      const now = Math.floor(Date.now() / 1000);
      await run(`INSERT INTO messages (id, sender_id, receiver_id, message, created_at) VALUES (?, ?, ?, ?, ?)`,
        [msgId, userId, receiverId, message.trim(), now]);

      const savedMsg = await get(`
        SELECT m.*, u.name as sender_name, u.profile_pic as sender_pic
        FROM messages m JOIN users u ON m.sender_id = u.id WHERE m.id = ?
      `, [msgId]);

      io.to(`user:${receiverId}`).emit('new_message', savedMsg);
      socket.emit('message_sent', savedMsg);

      await run(`INSERT INTO notifications (id, user_id, type, message, related_user_id, created_at) VALUES (?, ?, 'new_message', ?, ?, ?)`,
        [uuidv4(), receiverId, `New message from ${socket.user.name}`, userId, now]);
      io.to(`user:${receiverId}`).emit('notification', { type: 'new_message', message: `New message from ${socket.user.name}`, relatedUserId: userId });
    });

    socket.on('typing_start', ({ receiverId }) => io.to(`user:${receiverId}`).emit('user_typing', { userId, name: socket.user.name, typing: true }));
    socket.on('typing_stop',  ({ receiverId }) => io.to(`user:${receiverId}`).emit('user_typing', { userId, name: socket.user.name, typing: false }));
    socket.on('mark_read', async ({ senderId }) => {
      await run(`UPDATE messages SET is_read = 1 WHERE sender_id = ? AND receiver_id = ? AND is_read = 0`, [senderId, userId]);
      io.to(`user:${senderId}`).emit('messages_read', { by: userId });
    });

    socket.on('disconnect', async () => {
      const sockets = onlineUsers.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(userId);
          const lastSeen = Date.now();
          await run('UPDATE users SET online = 0, last_seen = ? WHERE id = ?', [lastSeen, userId]);
          connections.forEach(({ peer_id }) => io.to(`user:${peer_id}`).emit('user_online', { userId, online: false, lastSeen }));
        }
      }
      console.log(`👋 ${socket.user.name} disconnected`);
    });
  });

  const PORT = process.env.PORT || 3000;
  server.listen(PORT, () => {
    console.log(`\n🚀 CampusLink running on port ${PORT}`);
    console.log(`🗄️  MySQL: ${process.env.DB_NAME}@${process.env.DB_HOST}\n`);
  });
});
