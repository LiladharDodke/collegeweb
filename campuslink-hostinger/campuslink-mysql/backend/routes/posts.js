// routes/posts.js — MySQL version
const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { query, run, get } = require('../models/database');
const { authenticateToken } = require('../middleware/auth');
const { uploadPost } = require('../middleware/upload');
const path = require('path');
const fs = require('fs');

router.get('/feed', authenticateToken, async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = 20;
  const offset = (page - 1) * limit;
  const posts = await query(`
    SELECT p.id, p.content, p.media_url, p.media_type, p.created_at,
           u.id as user_id, u.name as user_name, u.profile_pic as user_pic, u.email as user_email
    FROM posts p JOIN users u ON p.user_id = u.id
    WHERE u.verified = 1
    ORDER BY p.created_at DESC
    LIMIT ? OFFSET ?
  `, [limit, offset]);
  res.json(posts);
});

router.get('/user/:id', authenticateToken, async (req, res) => {
  const posts = await query(`
    SELECT p.id, p.content, p.media_url, p.media_type, p.created_at,
           u.id as user_id, u.name as user_name, u.profile_pic as user_pic
    FROM posts p JOIN users u ON p.user_id = u.id
    WHERE p.user_id = ? AND u.verified = 1
    ORDER BY p.created_at DESC LIMIT 50
  `, [req.params.id]);
  res.json(posts);
});

router.post('/', authenticateToken, uploadPost.single('media'), async (req, res) => {
  const { content } = req.body;
  const mediaFile = req.file;
  if (!content?.trim() && !mediaFile) return res.status(400).json({ error: 'Post must have content or media' });
  if (content && content.length > 2000) return res.status(400).json({ error: 'Content too long (max 2000 chars)' });

  const postId = uuidv4();
  const now = Math.floor(Date.now() / 1000);
  let mediaUrl = null, mediaType = null;
  if (mediaFile) {
    mediaUrl = `/uploads/posts/${mediaFile.filename}`;
    mediaType = mediaFile.mimetype.startsWith('video/') ? 'video' : 'image';
  }

  await run(`INSERT INTO posts (id, user_id, content, media_url, media_type, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [postId, req.user.id, content?.trim() || null, mediaUrl, mediaType, now]);

  const post = await get(`
    SELECT p.*, u.name as user_name, u.profile_pic as user_pic
    FROM posts p JOIN users u ON p.user_id = u.id WHERE p.id = ?
  `, [postId]);
  res.status(201).json(post);
});

router.delete('/:id', authenticateToken, async (req, res) => {
  const post = await get('SELECT * FROM posts WHERE id = ?', [req.params.id]);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  if (post.user_id !== req.user.id) return res.status(403).json({ error: 'Not authorized' });
  if (post.media_url) {
    const filePath = path.join(__dirname, '..', post.media_url);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
  await run('DELETE FROM posts WHERE id = ?', [req.params.id]);
  res.json({ message: 'Post deleted' });
});

module.exports = router;
