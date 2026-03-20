// routes/messages.js — MySQL version
const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { query, run, get } = require('../models/database');
const { authenticateToken } = require('../middleware/auth');

async function areConnected(userId1, userId2) {
  const conn = await get(`
    SELECT id FROM connections
    WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)) AND status = 'accepted'
  `, [userId1, userId2, userId2, userId1]);
  return !!conn;
}

router.get('/conversations', authenticateToken, async (req, res) => {
  const conversations = await query(`
    SELECT u.id, u.name, u.email, u.profile_pic, u.online, u.last_seen,
      (SELECT message FROM messages
       WHERE (sender_id = u.id AND receiver_id = ?) OR (sender_id = ? AND receiver_id = u.id)
       ORDER BY created_at DESC LIMIT 1) AS last_message,
      (SELECT created_at FROM messages
       WHERE (sender_id = u.id AND receiver_id = ?) OR (sender_id = ? AND receiver_id = u.id)
       ORDER BY created_at DESC LIMIT 1) AS last_message_time,
      (SELECT COUNT(*) FROM messages WHERE sender_id = u.id AND receiver_id = ? AND is_read = 0) AS unread_count
    FROM users u
    JOIN connections c ON ((c.sender_id = ? AND c.receiver_id = u.id) OR (c.sender_id = u.id AND c.receiver_id = ?)) AND c.status = 'accepted'
    ORDER BY last_message_time DESC, u.name ASC
  `, [req.user.id, req.user.id, req.user.id, req.user.id, req.user.id, req.user.id, req.user.id]);
  res.json(conversations);
});

router.get('/:userId', authenticateToken, async (req, res) => {
  const targetId = req.params.userId;
  if (!(await areConnected(req.user.id, targetId)))
    return res.status(403).json({ error: 'You must be connected to view messages' });

  const page = parseInt(req.query.page) || 1;
  const limit = 50;
  const offset = (page - 1) * limit;

  const messages = await query(`
    SELECT m.*, su.name as sender_name, su.profile_pic as sender_pic
    FROM messages m JOIN users su ON m.sender_id = su.id
    WHERE (m.sender_id = ? AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = ?)
    ORDER BY m.created_at DESC LIMIT ? OFFSET ?
  `, [req.user.id, targetId, targetId, req.user.id, limit, offset]);

  await run(`UPDATE messages SET is_read = 1 WHERE sender_id = ? AND receiver_id = ? AND is_read = 0`,
    [targetId, req.user.id]);

  res.json(messages.reverse());
});

router.post('/:userId', authenticateToken, async (req, res) => {
  const targetId = req.params.userId;
  const { message } = req.body;
  if (!message?.trim()) return res.status(400).json({ error: 'Message cannot be empty' });
  if (message.length > 1000) return res.status(400).json({ error: 'Message too long' });
  if (!(await areConnected(req.user.id, targetId)))
    return res.status(403).json({ error: 'You must be connected to send messages' });

  const msgId = uuidv4();
  const now = Math.floor(Date.now() / 1000);
  await run(`INSERT INTO messages (id, sender_id, receiver_id, message, created_at) VALUES (?, ?, ?, ?, ?)`,
    [msgId, req.user.id, targetId, message.trim(), now]);

  const saved = await get('SELECT * FROM messages WHERE id = ?', [msgId]);
  res.status(201).json(saved);
});

module.exports = router;
