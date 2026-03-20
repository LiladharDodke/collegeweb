// js/socket.js - Real-time Socket.IO client

let socket = null;
let typingTimeout = null;

function initSocket(token) {
  if (socket) socket.disconnect();

  socket = io({ auth: { token } });

  socket.on('connect', () => {
    console.log('⚡ Socket connected');
  });

  socket.on('disconnect', () => {
    console.log('Socket disconnected');
  });

  socket.on('connect_error', (err) => {
    console.error('Socket error:', err.message);
  });

  // Real-time message
  socket.on('new_message', (msg) => {
    // Update chat if we're viewing that conversation
    if (window.currentChatUserId === msg.sender_id) {
      appendMessage(msg, false);
      socket.emit('mark_read', { senderId: msg.sender_id });
    }
    // Update conversation list
    updateConversationInList(msg);
    // Show badge if not on chat page
    updateChatBadge();
  });

  socket.on('message_sent', (msg) => {
    // Already added optimistically; can update with server data
  });

  socket.on('user_typing', ({ userId, name, typing }) => {
    if (window.currentChatUserId === userId) {
      const indicator = document.getElementById('typing-indicator');
      const nameEl = document.getElementById('typing-name');
      if (typing) {
        if (nameEl) nameEl.textContent = name;
        indicator?.classList.remove('hidden');
      } else {
        indicator?.classList.add('hidden');
      }
    }
  });

  socket.on('user_online', ({ userId, online, lastSeen }) => {
    // Update online status in chat header if viewing that user
    if (window.currentChatUserId === userId) {
      updateChatOnlineStatus(userId, online, lastSeen);
    }
    // Update in conversation list
    const convoItem = document.querySelector(`.convo-item[data-user="${userId}"]`);
    if (convoItem) {
      const dot = convoItem.querySelector('.online-dot');
      if (dot) dot.classList.toggle('hidden', !online);
    }
  });

  socket.on('messages_read', ({ by }) => {
    // Could add read receipts here
  });

  socket.on('notification', (notif) => {
    // Increment badge
    const badge = document.getElementById('notif-badge');
    if (badge) {
      const count = (parseInt(badge.textContent) || 0) + 1;
      badge.textContent = count;
      badge.classList.remove('hidden');
    }
    showToast(notif.message, 'info');
  });
}

function sendSocketMessage(receiverId, message) {
  if (!socket?.connected) return false;
  socket.emit('send_message', { receiverId, message });
  return true;
}

function emitTypingStart(receiverId) {
  socket?.emit('typing_start', { receiverId });
}

function emitTypingStop(receiverId) {
  socket?.emit('typing_stop', { receiverId });
}

function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

// Handles typing indicator logic with debounce
function handleTyping() {
  const receiverId = window.currentChatUserId;
  if (!receiverId) return;

  emitTypingStart(receiverId);
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => emitTypingStop(receiverId), 1500);
}
