# 🎓 CampusLink — Campus Social Network

A full-stack, production-ready campus social networking platform with real-time messaging, verified access control, and a modern UI.

---

## ✨ Features

| Feature | Details |
|---------|---------|
| 🔐 Auth | College-email-only registration with OTP verification |
| 👤 Profiles | Avatars, bio, stats, editable |
| 📰 Feed | College-wide posts with image/video upload |
| 🤝 Connections | Send/accept/reject requests, social graph |
| 💬 Chat | Real-time 1-on-1 messaging (connections only) |
| ⚡ Real-time | Socket.IO: live messages, typing indicators, online status |
| 🔔 Notifications | New requests, accepts, messages with badge counts |
| 🔍 Search | Find users by name or email |
| 🛡️ Security | JWT auth, file validation, route protection |

---

## 🗂️ Project Structure

```
campuslink/
├── backend/
│   ├── server.js              # Express + Socket.IO entry point
│   ├── models/
│   │   └── database.js        # SQLite schema + initialization
│   ├── middleware/
│   │   ├── auth.js            # JWT authentication
│   │   ├── email.js           # OTP email sending
│   │   └── upload.js          # Multer file upload config
│   ├── routes/
│   │   ├── auth.js            # Register, login, OTP verify
│   │   ├── users.js           # Profile CRUD, search
│   │   ├── posts.js           # Feed, create, delete
│   │   ├── connections.js     # Social graph management
│   │   ├── messages.js        # Chat history REST API
│   │   └── notifications.js   # Notification management
│   ├── uploads/               # Media storage (gitignored)
│   │   ├── avatars/
│   │   └── posts/
│   ├── package.json
│   └── .env.example
└── frontend/
    ├── index.html             # Single-page app shell
    ├── css/
    │   └── style.css          # Complete responsive styles
    └── js/
        ├── api.js             # Centralized API client + utilities
        ├── socket.js          # Socket.IO real-time client
        ├── auth.js            # Login/register/OTP pages
        ├── feed.js            # Post feed logic
        ├── profile.js         # Profile page logic
        ├── connections.js     # Connections page logic
        ├── chat.js            # Chat page + real-time messages
        └── app.js             # App bootstrap + navigation
```

---

## 🚀 Setup Instructions

### Prerequisites
- **Node.js** v18+ ([nodejs.org](https://nodejs.org))
- **npm** v8+

### 1. Install Dependencies

```bash
cd campuslink/backend
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
# Edit .env with your settings
```

Key settings in `.env`:
- `JWT_SECRET` — Change to a strong random string in production
- `COLLEGE_DOMAINS` — Set your college's email domain (e.g., `myuniversity.edu`)
- `SMTP_*` — Optional: configure real email for OTPs

### 3. Start the Server

```bash
# Development (auto-restart)
npm run dev

# Production
npm start
```

### 4. Open the App

Navigate to: **http://localhost:3000**

---

## 📧 Email & OTP in Development

By default (no SMTP configured), the app uses **Ethereal** — a fake SMTP service.

When a user registers:
1. Check the **terminal console** for the Ethereal preview URL
2. Click the URL to see the OTP email
3. The OTP is also returned in the API response as `devOtp` (dev mode only)
4. The OTP auto-fills in the verification form in dev mode

For production, configure real SMTP in `.env`:
```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-account@gmail.com
SMTP_PASS=your-app-password   # Gmail: use App Password, not your real password
```

---

## 🗄️ Database Schema

The app uses **SQLite** (via better-sqlite3) — zero configuration, file-based.

```sql
users         (id, name, email, password, verified, profile_pic, bio, otp, otp_expires, online, last_seen, created_at)
posts         (id, user_id, content, media_url, media_type, created_at)
connections   (id, sender_id, receiver_id, status, created_at)
messages      (id, sender_id, receiver_id, message, is_read, created_at)
notifications (id, user_id, type, message, related_user_id, is_read, created_at)
```

The database file `campuslink.db` is auto-created on first run.

---

## 🌐 API Reference

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register with college email |
| POST | `/api/auth/verify-otp` | Verify OTP code |
| POST | `/api/auth/resend-otp` | Resend OTP |
| POST | `/api/auth/login` | Login |

### Users
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/users/me` | Get own profile |
| PUT | `/api/users/me` | Update profile |
| POST | `/api/users/me/avatar` | Upload avatar |
| GET | `/api/users/search?q=` | Search users |
| GET | `/api/users/:id` | Get user profile |

### Posts
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/posts/feed` | College-wide feed |
| GET | `/api/posts/user/:id` | Posts by user |
| POST | `/api/posts` | Create post (multipart) |
| DELETE | `/api/posts/:id` | Delete own post |

### Connections
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/connections` | My connections |
| GET | `/api/connections/requests` | Incoming requests |
| POST | `/api/connections/send/:userId` | Send request |
| PUT | `/api/connections/:id/accept` | Accept request |
| PUT | `/api/connections/:id/reject` | Reject request |
| DELETE | `/api/connections/:userId` | Remove connection |

### Messages
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/messages/conversations` | All conversations |
| GET | `/api/messages/:userId` | Chat history |
| POST | `/api/messages/:userId` | Send message (REST fallback) |

---

## ⚡ Socket.IO Events

### Client → Server
| Event | Payload | Description |
|-------|---------|-------------|
| `send_message` | `{receiverId, message}` | Send a message |
| `typing_start` | `{receiverId}` | Start typing indicator |
| `typing_stop` | `{receiverId}` | Stop typing indicator |
| `mark_read` | `{senderId}` | Mark messages as read |

### Server → Client
| Event | Payload | Description |
|-------|---------|-------------|
| `new_message` | Message object | Incoming message |
| `message_sent` | Message object | Confirmation of sent message |
| `user_typing` | `{userId, name, typing}` | Typing indicator |
| `user_online` | `{userId, online, lastSeen}` | Online status change |
| `notification` | `{type, message, relatedUserId}` | New notification |
| `messages_read` | `{by}` | Messages read by peer |

---

## 🔒 Security Notes

- Passwords are hashed with **bcrypt** (12 rounds)
- JWTs expire after **7 days**
- File uploads are validated by **MIME type** and **size limits** (5MB avatars, 50MB posts)
- All routes (except login/register) require a valid JWT
- Messaging is restricted to **mutually connected** users only
- Platform access is restricted to **verified college email** users only
- Change `JWT_SECRET` and remove `gmail.com` from `COLLEGE_DOMAINS` for production

---

## 🏗️ Production Deployment

For production:
1. Set `NODE_ENV=production` 
2. Use a strong random `JWT_SECRET`
3. Set real SMTP credentials
4. Configure allowed domains to your college only
5. Consider using **nginx** as reverse proxy
6. Use **PM2** for process management: `pm2 start server.js --name campuslink`
7. For scale: migrate from SQLite to **PostgreSQL** using the same schema
