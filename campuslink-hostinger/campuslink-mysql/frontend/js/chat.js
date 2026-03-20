// js/chat.js

window.currentChatUserId = null;
let currentChatUser = null;
let chatPage = 1;
let loadingMessages = false;

async function loadConversations() {
  const container = document.getElementById('conversation-list');
  try {
    const conversations = await api.getConversations();
    container.innerHTML = '';
    if (conversations.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:24px"><p>No conversations yet.<br/>Connect with someone to start chatting.</p></div>';
      return;
    }
    conversations.forEach(convo => container.appendChild(createConvoItem(convo)));
  } catch {
    container.innerHTML = '<div class="empty-state"><p>Failed to load conversations.</p></div>';
  }
}

function createConvoItem(user) {
  const item = document.createElement('div');
  item.className = 'convo-item';
  item.dataset.user = user.id;

  const isOnline = user.online === 1;
  const lastMsg = user.last_message ? escapeHtml(user.last_message.substring(0, 40)) + (user.last_message.length > 40 ? '…' : '') : 'Start chatting';
  const time = user.last_message_time ? formatTime(user.last_message_time) : '';

  item.innerHTML = `
    <div class="convo-avatar-wrap">
      <img class="convo-avatar" src="${avatarSrc(user.profile_pic, user.name)}" alt="${escapeHtml(user.name)}" />
      <span class="online-dot ${isOnline ? '' : 'hidden'}"></span>
    </div>
    <div class="convo-info">
      <div class="convo-name">${escapeHtml(user.name)}</div>
      <div class="convo-last-msg">${lastMsg}</div>
    </div>
    <div class="convo-meta">
      <div class="convo-time">${time}</div>
      ${user.unread_count > 0 ? `<div class="convo-unread">${user.unread_count}</div>` : ''}
    </div>`;

  item.onclick = () => startChat(user.id, user.name, user.profile_pic);
  return item;
}

async function startChat(userId, name, profilePic) {
  window.currentChatUserId = userId;
  currentChatUser = { id: userId, name, profile_pic: profilePic };
  chatPage = 1;

  // Show active chat, hide empty state
  document.getElementById('chat-empty').classList.add('hidden');
  const activeChat = document.getElementById('active-chat');
  activeChat.classList.remove('hidden');
  activeChat.style.display = 'flex';

  // Update header
  document.getElementById('chat-user-name').textContent = name;
  document.getElementById('chat-user-pic').src = avatarSrc(profilePic, name);

  // Mark active in sidebar
  document.querySelectorAll('.convo-item').forEach(i => {
    i.classList.toggle('active', i.dataset.user === userId);
    // Clear unread badge
    if (i.dataset.user === userId) {
      const badge = i.querySelector('.convo-unread');
      if (badge) badge.remove();
    }
  });

  // Check online status
  try {
    const userData = await api.getUser(userId);
    updateChatOnlineStatus(userId, userData.online === 1, userData.last_seen);
  } catch {}

  // Load messages
  await loadMessages(userId, true);

  // Focus input
  document.getElementById('msg-input').focus();
}

async function loadMessages(userId, reset = false) {
  if (loadingMessages) return;
  loadingMessages = true;

  const container = document.getElementById('chat-messages');

  if (reset) {
    chatPage = 1;
    container.innerHTML = '<div class="loading-spinner"><div class="spinner"></div></div>';
  }

  try {
    const messages = await api.getMessages(userId, chatPage);
    if (reset) container.innerHTML = '';

    if (messages.length === 0 && chatPage === 1) {
      container.innerHTML = '<div class="empty-state" style="padding:40px"><p>No messages yet. Say hello! 👋</p></div>';
      loadingMessages = false;
      return;
    }

    const myId = getUser().id;
    let lastDate = null;

    // Prepend older messages
    const fragment = document.createDocumentFragment();

    messages.forEach(msg => {
      const msgDate = formatDate(msg.created_at);
      if (msgDate !== lastDate) {
        const divider = document.createElement('div');
        divider.className = 'date-divider';
        divider.textContent = msgDate;
        fragment.appendChild(divider);
        lastDate = msgDate;
      }
      fragment.appendChild(createMessageEl(msg, msg.sender_id === myId));
    });

    if (reset) {
      container.appendChild(fragment);
      container.scrollTop = container.scrollHeight;
    } else {
      const oldHeight = container.scrollHeight;
      container.insertBefore(fragment, container.firstChild);
      container.scrollTop = container.scrollHeight - oldHeight;
    }

    chatPage++;
  } catch (err) {
    console.error('Load messages error:', err);
  } finally {
    loadingMessages = false;
  }
}

function createMessageEl(msg, isOwn) {
  const wrapper = document.createElement('div');
  wrapper.className = `message ${isOwn ? 'own' : ''}`;
  wrapper.dataset.msgId = msg.id;

  const time = formatTime(msg.created_at);

  wrapper.innerHTML = `
    <div class="msg-bubble">${escapeHtml(msg.message)}</div>
    <div class="msg-time">${time}</div>`;
  return wrapper;
}

function appendMessage(msg, isOwn) {
  const container = document.getElementById('chat-messages');
  if (!container) return;

  // Remove empty state if present
  const empty = container.querySelector('.empty-state');
  if (empty) empty.remove();

  const isAtBottom = container.scrollHeight - container.clientHeight - container.scrollTop < 80;
  container.appendChild(createMessageEl(msg, isOwn));
  if (isAtBottom) container.scrollTop = container.scrollHeight;
}

async function sendMessage() {
  const input = document.getElementById('msg-input');
  const message = input.value.trim();
  if (!message || !window.currentChatUserId) return;

  input.value = '';
  input.focus();

  const receiverId = window.currentChatUserId;

  // Optimistic UI
  const tempMsg = {
    id: 'temp-' + Date.now(),
    sender_id: getUser().id,
    receiver_id: receiverId,
    message,
    created_at: Math.floor(Date.now() / 1000)
  };
  appendMessage(tempMsg, true);

  // Stop typing indicator
  emitTypingStop(receiverId);

  // Send via socket
  const sent = sendSocketMessage(receiverId, message);
  if (!sent) {
    // Fallback to REST
    try { await api.sendMessage(receiverId, message); } catch {}
  }

  updateConversationInList({ sender_id: getUser().id, receiver_id: receiverId, message, created_at: tempMsg.created_at });
}

function handleMsgKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

function updateConversationInList(msg) {
  const myId = getUser().id;
  const peerId = msg.sender_id === myId ? msg.receiver_id : msg.sender_id;

  const item = document.querySelector(`.convo-item[data-user="${peerId}"]`);
  if (item) {
    const lastMsgEl = item.querySelector('.convo-last-msg');
    const timeEl = item.querySelector('.convo-time');
    if (lastMsgEl) lastMsgEl.textContent = msg.message.substring(0, 40);
    if (timeEl) timeEl.textContent = formatTime(msg.created_at);

    // Add unread badge if not current chat
    if (window.currentChatUserId !== peerId && msg.sender_id !== myId) {
      let badge = item.querySelector('.convo-unread');
      if (!badge) {
        badge = document.createElement('div');
        badge.className = 'convo-unread';
        item.querySelector('.convo-meta').appendChild(badge);
      }
      badge.textContent = (parseInt(badge.textContent) || 0) + 1;
    }

    // Move to top
    const parent = item.parentNode;
    parent.insertBefore(item, parent.firstChild);
  }
}

function updateChatOnlineStatus(userId, online, lastSeen) {
  if (window.currentChatUserId !== userId) return;
  const dot = document.getElementById('chat-online-dot');
  const status = document.getElementById('chat-user-status');
  if (dot) dot.classList.toggle('hidden', !online);
  if (status) {
    if (online) {
      status.textContent = 'Online now';
      status.className = 'chat-user-status online';
    } else {
      const ago = lastSeen ? `Last seen ${timeAgo(Math.floor(lastSeen / 1000))}` : 'Offline';
      status.textContent = ago;
      status.className = 'chat-user-status';
    }
  }
}

function updateChatBadge() {
  // This is handled by the notification system
  const chatPage = document.getElementById('page-chat');
  if (!chatPage?.classList.contains('active')) {
    const badge = document.getElementById('chat-badge');
    if (badge) {
      const count = (parseInt(badge.textContent) || 0) + 1;
      badge.textContent = count;
      badge.classList.remove('hidden');
    }
  }
}
