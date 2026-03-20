// routes/auth.js — MySQL version
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { query, run, get } = require('../models/database');
const { generateToken } = require('../middleware/auth');
const { sendOTPEmail, generateOTP } = require('../middleware/email');

const COLLEGE_DOMAINS = process.env.COLLEGE_DOMAINS
  ? process.env.COLLEGE_DOMAINS.split(',').map(d => d.trim().toLowerCase())
  : ['college.edu', 'gmail.com'];

function isCollegeEmail(email) {
  const domain = email.split('@')[1]?.toLowerCase();
  return COLLEGE_DOMAINS.includes(domain);
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password)
      return res.status(400).json({ error: 'All fields are required' });
    if (!isCollegeEmail(email))
      return res.status(400).json({ error: 'Only college email addresses are allowed' });
    if (password.length < 8)
      return res.status(400).json({ error: 'Password must be at least 8 characters' });

    const existing = await get('SELECT id FROM users WHERE email = ?', [email.toLowerCase()]);
    if (existing) return res.status(409).json({ error: 'Email already registered' });

    const hashedPassword = await bcrypt.hash(password, 12);
    const otp = generateOTP();
    const otpExpires = Date.now() + 10 * 60 * 1000;
    const userId = uuidv4();
    const now = Math.floor(Date.now() / 1000);

    await run(
      `INSERT INTO users (id, name, email, password, otp, otp_expires, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [userId, name.trim(), email.toLowerCase(), hashedPassword, otp, otpExpires, now]
    );

    await sendOTPEmail(email, name, otp);
    const devOtp = process.env.NODE_ENV === 'production' ? undefined : otp;

    res.status(201).json({
      message: 'Registration successful. Check your email for the verification code.',
      userId,
      ...(devOtp && { devOtp }),
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// POST /api/auth/verify-otp
router.post('/verify-otp', async (req, res) => {
  try {
    const { userId, otp } = req.body;
    if (!userId || !otp) return res.status(400).json({ error: 'User ID and OTP required' });

    const user = await get('SELECT * FROM users WHERE id = ?', [userId]);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.verified) return res.status(400).json({ error: 'Account already verified' });
    if (!user.otp || !user.otp_expires) return res.status(400).json({ error: 'No OTP found. Please register again.' });
    if (Date.now() > user.otp_expires) return res.status(400).json({ error: 'OTP has expired. Please request a new one.' });
    if (user.otp !== otp.toString()) return res.status(400).json({ error: 'Invalid OTP' });

    await run('UPDATE users SET verified = 1, otp = NULL, otp_expires = NULL WHERE id = ?', [userId]);

    const token = generateToken(userId);
    const updated = await get('SELECT id, name, email, profile_pic, bio FROM users WHERE id = ?', [userId]);
    res.json({ message: 'Email verified successfully!', token, user: updated });
  } catch (err) {
    res.status(500).json({ error: 'Verification failed' });
  }
});

// POST /api/auth/resend-otp
router.post('/resend-otp', async (req, res) => {
  try {
    const { userId } = req.body;
    const user = await get('SELECT * FROM users WHERE id = ?', [userId]);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.verified) return res.status(400).json({ error: 'Already verified' });

    const otp = generateOTP();
    const otpExpires = Date.now() + 10 * 60 * 1000;
    await run('UPDATE users SET otp = ?, otp_expires = ? WHERE id = ?', [otp, otpExpires, userId]);
    await sendOTPEmail(user.email, user.name, otp);

    const devOtp = process.env.NODE_ENV === 'production' ? undefined : otp;
    res.json({ message: 'OTP resent', ...(devOtp && { devOtp }) });
  } catch {
    res.status(500).json({ error: 'Failed to resend OTP' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const user = await get('SELECT * FROM users WHERE email = ?', [email.toLowerCase()]);
    if (!user) return res.status(401).json({ error: 'Invalid email or password' });

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).json({ error: 'Invalid email or password' });

    if (!user.verified) return res.status(403).json({ error: 'Email not verified', userId: user.id, needsVerification: true });

    const token = generateToken(user.id);
    res.json({
      message: 'Login successful',
      token,
      user: { id: user.id, name: user.name, email: user.email, profile_pic: user.profile_pic, bio: user.bio },
    });
  } catch (err) {
    res.status(500).json({ error: 'Login failed' });
  }
});

module.exports = router;
