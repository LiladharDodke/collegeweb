// routes/notifications.js — MySQL version
const express = require('express');
const router = express.Router();
const { query, run, get } = require('../models/database');
const { authenticateToken } = require('../middleware/auth');

router.get('/', authenticateToken, async (req, res) => {
  const notifications = await query(`
    SELECT n.*, u.name as related_user_name, u.profile_pic as related_user_pic
    FROM notifications n LEFT JOIN users u ON n.related_user_id = u.id
    WHERE n.user_id = ? ORDER BY n.created_at DESC LIMIT 50
  `, [req.user.id]);
  res.json(notifications);
});

router.get('/unread-count', authenticateToken, async (req, res) => {
  const result = await get('SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0', [req.user.id]);
  res.json({ count: result.count });
});

router.put('/mark-all-read', authenticateToken, async (req, res) => {
  await run('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
  res.json({ message: 'All notifications marked as read' });
});

router.put('/:id/read', authenticateToken, async (req, res) => {
  await run('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  res.json({ message: 'Notification marked as read' });
});

router.delete('/', authenticateToken, async (req, res) => {
  await run('DELETE FROM notifications WHERE user_id = ?', [req.user.id]);
  res.json({ message: 'Notifications cleared' });
});

module.exports = router;
