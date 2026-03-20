// routes/connections.js — MySQL version
const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { query, run, get } = require('../models/database');
const { authenticateToken } = require('../middleware/auth');

async function createNotification(userId, type, message, relatedUserId) {
  const now = Math.floor(Date.now() / 1000);
  await run(`INSERT INTO notifications (id, user_id, type, message, related_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [uuidv4(), userId, type, message, relatedUserId, now]);
}

router.get('/', authenticateToken, async (req, res) => {
  const connections = await query(`
    SELECT u.id, u.name, u.email, u.profile_pic, u.bio, u.online, u.last_seen,
           c.id as connection_id, c.created_at as connected_at
    FROM connections c
    JOIN users u ON (CASE WHEN c.sender_id = ? THEN c.receiver_id ELSE c.sender_id END = u.id)
    WHERE (c.sender_id = ? OR c.receiver_id = ?) AND c.status = 'accepted'
    ORDER BY u.name ASC
  `, [req.user.id, req.user.id, req.user.id]);
  res.json(connections);
});

router.get('/requests', authenticateToken, async (req, res) => {
  const requests = await query(`
    SELECT c.id as connection_id, c.created_at,
           u.id, u.name, u.email, u.profile_pic, u.bio
    FROM connections c JOIN users u ON c.sender_id = u.id
    WHERE c.receiver_id = ? AND c.status = 'pending'
    ORDER BY c.created_at DESC
  `, [req.user.id]);
  res.json(requests);
});

router.get('/sent', authenticateToken, async (req, res) => {
  const sent = await query(`
    SELECT c.id as connection_id, c.created_at, u.id, u.name, u.email, u.profile_pic
    FROM connections c JOIN users u ON c.receiver_id = u.id
    WHERE c.sender_id = ? AND c.status = 'pending'
    ORDER BY c.created_at DESC
  `, [req.user.id]);
  res.json(sent);
});

router.post('/send/:userId', authenticateToken, async (req, res) => {
  const targetId = req.params.userId;
  if (targetId === req.user.id) return res.status(400).json({ error: "Can't connect with yourself" });

  const target = await get('SELECT id, name FROM users WHERE id = ? AND verified = 1', [targetId]);
  if (!target) return res.status(404).json({ error: 'User not found' });

  const existing = await get(`
    SELECT * FROM connections WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
  `, [req.user.id, targetId, targetId, req.user.id]);
  if (existing) return res.status(409).json({ error: 'Connection already exists', status: existing.status });

  const connId = uuidv4();
  const now = Math.floor(Date.now() / 1000);
  await run(`INSERT INTO connections (id, sender_id, receiver_id, status, created_at) VALUES (?, ?, ?, 'pending', ?)`,
    [connId, req.user.id, targetId, now]);
  await createNotification(targetId, 'connection_request', `${req.user.name} sent you a connection request`, req.user.id);
  res.status(201).json({ message: 'Connection request sent', connectionId: connId });
});

router.put('/:connectionId/accept', authenticateToken, async (req, res) => {
  const conn = await get('SELECT * FROM connections WHERE id = ?', [req.params.connectionId]);
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  if (conn.receiver_id !== req.user.id) return res.status(403).json({ error: 'Not authorized' });
  if (conn.status !== 'pending') return res.status(400).json({ error: 'Connection not pending' });

  await run('UPDATE connections SET status = ? WHERE id = ?', ['accepted', conn.id]);
  await createNotification(conn.sender_id, 'connection_accepted', `${req.user.name} accepted your connection request`, req.user.id);
  res.json({ message: 'Connection accepted' });
});

router.put('/:connectionId/reject', authenticateToken, async (req, res) => {
  const conn = await get('SELECT * FROM connections WHERE id = ?', [req.params.connectionId]);
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  if (conn.receiver_id !== req.user.id) return res.status(403).json({ error: 'Not authorized' });
  await run('DELETE FROM connections WHERE id = ?', [conn.id]);
  res.json({ message: 'Connection rejected' });
});

router.delete('/:userId', authenticateToken, async (req, res) => {
  const result = await run(`
    DELETE FROM connections WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)) AND status = 'accepted'
  `, [req.user.id, req.params.userId, req.params.userId, req.user.id]);
  if (result.affectedRows === 0) return res.status(404).json({ error: 'Connection not found' });
  res.json({ message: 'Connection removed' });
});

router.get('/check/:userId', authenticateToken, async (req, res) => {
  const conn = await get(`
    SELECT * FROM connections WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
  `, [req.user.id, req.params.userId, req.params.userId, req.user.id]);
  res.json({ connection: conn || null, isConnected: conn?.status === 'accepted' });
});

module.exports = router;
