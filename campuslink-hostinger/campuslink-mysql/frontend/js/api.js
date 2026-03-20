// js/api.js - Centralized API client

const API_BASE = '/api';

let authToken = localStorage.getItem('cl_token') || null;
let currentUser = JSON.parse(localStorage.getItem('cl_user') || 'null');

function setAuth(token, user) {
  authToken = token;
  currentUser = user;
  localStorage.setItem('cl_token', token);
  localStorage.setItem('cl_user', JSON.stringify(user));
}

function clearAuth() {
  authToken = null;
  currentUser = null;
  localStorage.removeItem('cl_token');
  localStorage.removeItem('cl_user');
}

function getToken() { return authToken; }
function getUser() { return currentUser; }

async function apiRequest(method, path, body = null, isFormData = false) {
  const headers = {};
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  if (!isFormData) headers['Content-Type'] = 'application/json';

  const opts = { method, headers };
  if (body) opts.body = isFormData ? body : JSON.stringify(body);

  try {
    const res = await fetch(`${API_BASE}${path}`, opts);
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw { status: res.status, message: data.error || 'Request failed', data };
    }
    return data;
  } catch (err) {
    if (err.status) throw err;
    throw { status: 0, message: 'Network error' };
  }
}

const api = {
  // Auth
  register: (data) => apiRequest('POST', '/auth/register', data),
  verifyOtp: (userId, otp) => apiRequest('POST', '/auth/verify-otp', { userId, otp }),
  resendOtp: (userId) => apiRequest('POST', '/auth/resend-otp', { userId }),
  login: (email, password) => apiRequest('POST', '/auth/login', { email, password }),

  // Users
  getMe: () => apiRequest('GET', '/users/me'),
  updateMe: (data) => apiRequest('PUT', '/users/me', data),
  uploadAvatar: (formData) => apiRequest('POST', '/users/me/avatar', formData, true),
  searchUsers: (q) => apiRequest('GET', `/users/search?q=${encodeURIComponent(q)}`),
  getUser: (id) => apiRequest('GET', `/users/${id}`),

  // Posts
  getFeed: (page = 1) => apiRequest('GET', `/posts/feed?page=${page}`),
  getUserPosts: (userId) => apiRequest('GET', `/posts/user/${userId}`),
  createPost: (formData) => apiRequest('POST', '/posts', formData, true),
  deletePost: (id) => apiRequest('DELETE', `/posts/${id}`),

  // Connections
  getConnections: () => apiRequest('GET', '/connections'),
  getRequests: () => apiRequest('GET', '/connections/requests'),
  getSentRequests: () => apiRequest('GET', '/connections/sent'),
  sendRequest: (userId) => apiRequest('POST', `/connections/send/${userId}`),
  acceptRequest: (connId) => apiRequest('PUT', `/connections/${connId}/accept`),
  rejectRequest: (connId) => apiRequest('PUT', `/connections/${connId}/reject`),
  removeConnection: (userId) => apiRequest('DELETE', `/connections/${userId}`),
  checkConnection: (userId) => apiRequest('GET', `/connections/check/${userId}`),

  // Messages
  getConversations: () => apiRequest('GET', '/messages/conversations'),
  getMessages: (userId, page = 1) => apiRequest('GET', `/messages/${userId}?page=${page}`),
  sendMessage: (userId, message) => apiRequest('POST', `/messages/${userId}`, { message }),

  // Notifications
  getNotifications: () => apiRequest('GET', '/notifications'),
  getUnreadCount: () => apiRequest('GET', '/notifications/unread-count'),
  markAllRead: () => apiRequest('PUT', '/notifications/mark-all-read'),
  clearNotifications: () => apiRequest('DELETE', '/notifications'),
};

// Avatar helper
function avatarSrc(profilePic, name = '?') {
  if (profilePic) return profilePic;
  // Generate initials-based placeholder
  const initials = name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  const colors = ['4f46e5', '7c3aed', '2563eb', '059669', 'd97706', 'dc2626'];
  const colorIdx = name.charCodeAt(0) % colors.length;
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(initials)}&background=${colors[colorIdx]}&color=fff&size=128&bold=true`;
}

function timeAgo(timestamp) {
  const seconds = Math.floor((Date.now() - timestamp * 1000) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(timestamp * 1000).toLocaleDateString();
}

function formatTime(timestamp) {
  // Handle both Unix timestamps (seconds) and JS timestamps (ms)
  const ms = timestamp > 1e12 ? timestamp : timestamp * 1000;
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(timestamp) {
  const ms = timestamp > 1e12 ? timestamp : timestamp * 1000;
  const d = new Date(ms);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return 'Today';
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icon = { success: '✓', error: '✕', info: 'ℹ' }[type] || 'ℹ';
  toast.innerHTML = `<span>${icon}</span> ${message}`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(40px)';
    toast.style.transition = 'all .3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}
