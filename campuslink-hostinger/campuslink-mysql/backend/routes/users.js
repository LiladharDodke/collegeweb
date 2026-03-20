// routes/users.js — MySQL version
const express = require('express');
const router = express.Router();
const { query, run, get } = require('../models/database');
const { authenticateToken } = require('../middleware/auth');
const { uploadAvatar } = require('../middleware/upload');
const path = require('path');
const fs = require('fs');

router.get('/me', authenticateToken, async (req, res) => {
  const user = await get('SELECT id, name, email, profile_pic, bio, created_at FROM users WHERE id = ?', [req.user.id]);
  res.json(user);
});

router.put('/me', authenticateToken, async (req, res) => {
  const { name, bio } = req.body;
  if (name && name.trim().length < 2) return res.status(400).json({ error: 'Name too short' });
  await run('UPDATE users SET name = COALESCE(?, name), bio = COALESCE(?, bio) WHERE id = ?',
    [name?.trim() || null, bio ?? null, req.user.id]);
  const updated = await get('SELECT id, name, email, profile_pic, bio FROM users WHERE id = ?', [req.user.id]);
  res.json({ message: 'Profile updated', user: updated });
});

router.post('/me/avatar', authenticateToken, uploadAvatar.single('avatar'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const oldUser = await get('SELECT profile_pic FROM users WHERE id = ?', [req.user.id]);
  if (oldUser?.profile_pic) {
    const oldPath = path.join(__dirname, '../uploads/avatars', path.basename(oldUser.profile_pic));
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }
  const avatarUrl = `/uploads/avatars/${req.file.filename}`;
  await run('UPDATE users SET profile_pic = ? WHERE id = ?', [avatarUrl, req.user.id]);
  res.json({ message: 'Avatar updated', profile_pic: avatarUrl });
});

router.get('/search', authenticateToken, async (req, res) => {
  const { q } = req.query;
  if (!q || q.trim().length < 2) return res.status(400).json({ error: 'Search query too short' });
  const search = `%${q.trim()}%`;
  const users = await query(`
    SELECT u.id, u.name, u.email, u.profile_pic, u.bio,
      (SELECT status FROM connections
       WHERE (sender_id = ? AND receiver_id = u.id) OR (sender_id = u.id AND receiver_id = ?)
       LIMIT 1) AS connection_status,
      (SELECT sender_id FROM connections
       WHERE (sender_id = ? AND receiver_id = u.id) OR (sender_id = u.id AND receiver_id = ?)
       LIMIT 1) AS connection_sender
    FROM users u
    WHERE u.id != ? AND u.verified = 1
    AND (LOWER(u.name) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?))
    LIMIT 20
  `, [req.user.id, req.user.id, req.user.id, req.user.id, req.user.id, search, search]);
  res.json(users);
});

router.get('/:id', authenticateToken, async (req, res) => {
  const user = await get(
    'SELECT id, name, email, profile_pic, bio, online, last_seen, created_at FROM users WHERE id = ? AND verified = 1',
    [req.params.id]
  );
  if (!user) return res.status(404).json({ error: 'User not found' });

  const [connection] = await query(`
    SELECT * FROM connections
    WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
  `, [req.user.id, req.params.id, req.params.id, req.user.id]);

  const postCount = await get('SELECT COUNT(*) as count FROM posts WHERE user_id = ?', [req.params.id]);
  const connCount = await get(
    `SELECT COUNT(*) as count FROM connections WHERE (sender_id = ? OR receiver_id = ?) AND status = 'accepted'`,
    [req.params.id, req.params.id]
  );

  res.json({ ...user, connection: connection || null, stats: { posts: postCount.count, connections: connCount.count } });
});

module.exports = router;
