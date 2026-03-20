// js/app.js - Main application controller

let searchDebounce = null;
let currentPage = 'feed';

// =====================
// APP INIT
// =====================
document.addEventListener('DOMContentLoaded', () => {
  const token = getToken();
  const user = getUser();

  if (token && user) {
    // Validate token by fetching current user
    api.getMe().then(freshUser => {
      setAuth(token, { ...user, ...freshUser });
      initSocket(token);
      showApp();
    }).catch(() => {
      clearAuth();
      showAuth();
    });
  } else {
    showAuth();
  }

  // Close notifications panel on outside click
  document.addEventListener('click', (e) => {
    const panel = document.getElementById('notifications-panel');
    const btn = document.getElementById('nav-notif');
    if (panel && !panel.contains(e.target) && !btn.contains(e.target)) {
      panel.classList.add('hidden');
    }
  });
});

function showAuth() {
  document.getElementById('auth-container').classList.add('active');
  document.getElementById('auth-container').classList.remove('hidden');
  document.getElementById('main-container').classList.add('hidden');
  showPage('login');
}

function showApp() {
  document.getElementById('auth-container').classList.remove('active');
  document.getElementById('auth-container').classList.add('hidden');
  document.getElementById('main-container').classList.remove('hidden');

  const user = getUser();

  // Populate nav avatar
  const navImg = document.getElementById('nav-avatar-img');
  if (navImg) navImg.src = avatarSrc(user.profile_pic, user.name);

  // Populate sidebar
  document.getElementById('sp-name').textContent = user.name;
  document.getElementById('sp-email').textContent = user.email;
  document.getElementById('sp-bio').textContent = user.bio || '';
  const spAvatar = document.getElementById('sp-avatar-img');
  if (spAvatar) spAvatar.src = avatarSrc(user.profile_pic, user.name);

  // Populate post avatar
  const cpAvatar = document.getElementById('cp-avatar');
  if (cpAvatar) cpAvatar.src = avatarSrc(user.profile_pic, user.name);

  // Load notifications count
  loadNotificationCount();

  // Navigate to feed
  navigateTo('feed');
}

// =====================
// NAVIGATION
// =====================
function navigateTo(page, param = null) {
  currentPage = page;

  // Update nav active states
  ['feed', 'connections', 'chat', 'profile'].forEach(p => {
    document.getElementById(`nav-${p}`)?.classList.remove('active');
  });
  document.getElementById(`nav-${page}`)?.classList.add('active');

  // Clear chat badge when going to chat
  if (page === 'chat') {
    const badge = document.getElementById('chat-badge');
    if (badge) { badge.textContent = '0'; badge.classList.add('hidden'); }
  }

  // Hide all main pages
  document.querySelectorAll('.main-page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById(`page-${page}`);
  if (target) target.classList.add('active');

  // Load page content
  switch (page) {
    case 'feed':
      loadFeed(true);
      loadPendingRequestsMini();
      break;
    case 'profile':
      loadProfile(param || getUser().id);
      break;
    case 'connections':
      loadConnectionsPage();
      break;
    case 'chat':
      loadConversations();
      break;
  }
}

// =====================
// SEARCH
// =====================
function handleSearch(query) {
  clearTimeout(searchDebounce);
  const dropdown = document.getElementById('search-dropdown');

  if (!query || query.trim().length < 2) {
    dropdown.classList.add('hidden');
    return;
  }

  searchDebounce = setTimeout(async () => {
    try {
      const results = await api.searchUsers(query);
      renderSearchDropdown(results);
    } catch {}
  }, 300);
}

function renderSearchDropdown(users) {
  const dropdown = document.getElementById('search-dropdown');

  if (users.length === 0) {
    dropdown.innerHTML = '<div style="padding:16px;text-align:center;color:var(--text-4);font-size:.85rem;">No users found</div>';
    dropdown.classList.remove('hidden');
    return;
  }

  dropdown.innerHTML = users.map(user => `
    <div class="search-result-item" onclick="selectSearchResult('${user.id}')">
      <img class="sri-avatar" src="${avatarSrc(user.profile_pic, user.name)}" alt="${escapeHtml(user.name)}" />
      <div class="sri-info">
        <div class="sri-name">${escapeHtml(user.name)}</div>
        <div class="sri-email">${escapeHtml(user.email)}</div>
      </div>
    </div>`).join('');

  dropdown.classList.remove('hidden');
}

function selectSearchResult(userId) {
  document.getElementById('search-dropdown').classList.add('hidden');
  document.getElementById('nav-search').value = '';
  navigateTo('profile', userId);
}

// =====================
// NOTIFICATIONS
// =====================
async function loadNotificationCount() {
  try {
    const data = await api.getUnreadCount();
    const badge = document.getElementById('notif-badge');
    if (data.count > 0) {
      badge.textContent = data.count;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  } catch {}
}

async function toggleNotifications() {
  const panel = document.getElementById('notifications-panel');
  if (panel.classList.contains('hidden')) {
    panel.classList.remove('hidden');
    await loadNotifications();
    await api.markAllRead();
    document.getElementById('notif-badge').classList.add('hidden');
  } else {
    panel.classList.add('hidden');
  }
}

async function loadNotifications() {
  const list = document.getElementById('notif-list');
  list.innerHTML = '<div class="loading-spinner" style="padding:20px"><div class="spinner"></div></div>';
  try {
    const notifications = await api.getNotifications();
    if (notifications.length === 0) {
      list.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-4);font-size:.85rem;">No notifications</div>';
      return;
    }
    list.innerHTML = notifications.map(n => `
      <div class="notif-item ${n.is_read ? '' : 'unread'}" onclick="handleNotifClick('${n.type}','${n.related_user_id || ''}')">
        <img class="notif-avatar" src="${avatarSrc(n.related_user_pic, n.related_user_name || '?')}" alt="" />
        <div>
          <div class="notif-text">${escapeHtml(n.message)}</div>
          <div class="notif-time">${timeAgo(n.created_at)}</div>
        </div>
      </div>`).join('');
  } catch {
    list.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-4);">Failed to load</div>';
  }
}

function handleNotifClick(type, relatedUserId) {
  document.getElementById('notifications-panel').classList.add('hidden');
  if (!relatedUserId) return;
  if (type === 'new_message') {
    navigateTo('chat');
  } else {
    navigateTo('profile', relatedUserId);
  }
}

async function clearNotifications() {
  try {
    await api.clearNotifications();
    document.getElementById('notif-list').innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-4);font-size:.85rem;">No notifications</div>';
    document.getElementById('notif-badge').classList.add('hidden');
  } catch {}
}
