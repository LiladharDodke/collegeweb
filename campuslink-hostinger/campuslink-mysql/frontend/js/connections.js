// js/connections.js

async function loadConnectionsPage() {
  await Promise.all([loadMyConnections(), loadPendingRequests()]);
}

async function loadMyConnections() {
  const container = document.getElementById('connections-list');
  container.innerHTML = '<div class="loading-spinner"><div class="spinner"></div></div>';
  try {
    const connections = await api.getConnections();
    container.innerHTML = '';
    if (connections.length === 0) {
      container.innerHTML = '<div class="empty-state"><p>No connections yet. Search for people to connect with!</p></div>';
      return;
    }
    connections.forEach(user => container.appendChild(createConnectionCard(user)));
  } catch {
    container.innerHTML = '<div class="empty-state"><p>Failed to load connections.</p></div>';
  }
}

async function loadPendingRequests() {
  const container = document.getElementById('pending-list');
  const countEl = document.getElementById('pending-count');
  container.innerHTML = '<div class="loading-spinner"><div class="spinner"></div></div>';
  try {
    const requests = await api.getRequests();
    if (countEl) countEl.textContent = requests.length;
    container.innerHTML = '';
    if (requests.length === 0) {
      container.innerHTML = '<div class="empty-state"><p>No pending requests.</p></div>';
      return;
    }
    requests.forEach(req => container.appendChild(createRequestCard(req)));
  } catch {
    container.innerHTML = '<div class="empty-state"><p>Failed to load requests.</p></div>';
  }
}

function createConnectionCard(user) {
  const card = document.createElement('div');
  card.className = 'user-card';
  const name = escapeHtml(user.name);
  const email = escapeHtml(user.email);
  const pic = user.profile_pic || '';
  card.innerHTML = `
    <img class="uc-avatar" src="${avatarSrc(user.profile_pic, user.name)}" alt="${name}" />
    <div class="uc-info">
      <div class="uc-name">${name}</div>
      <div class="uc-email">${email}</div>
    </div>
    <div class="uc-actions">
      <button class="btn-primary-sm" onclick="goChat('${user.id}','${name}','${pic}')">Message</button>
      <button class="btn-ghost" onclick="navigateTo('profile','${user.id}')">View</button>
    </div>`;
  return card;
}

function goChat(userId, name, pic) {
  navigateTo('chat');
  setTimeout(() => startChat(userId, name, pic), 100);
}

function createRequestCard(req) {
  const card = document.createElement('div');
  card.className = 'user-card';
  card.dataset.connId = req.connection_id;
  const name = escapeHtml(req.name);
  const email = escapeHtml(req.email);
  card.innerHTML = `
    <img class="uc-avatar" src="${avatarSrc(req.profile_pic, req.name)}" alt="${name}" />
    <div class="uc-info">
      <div class="uc-name">${name}</div>
      <div class="uc-email">${email}</div>
    </div>
    <div class="uc-actions">
      <button class="btn-primary-sm" onclick="acceptRequest('${req.connection_id}', this)">Accept</button>
      <button class="btn-ghost" onclick="rejectRequest('${req.connection_id}', this)">Decline</button>
    </div>`;
  return card;
}

async function acceptRequest(connId, btn) {
  btn.disabled = true;
  try {
    await api.acceptRequest(connId);
    btn.closest('.user-card').remove();
    showToast('Connection accepted!', 'success');
    loadMyConnections();
    const countEl = document.getElementById('pending-count');
    if (countEl) countEl.textContent = Math.max(0, parseInt(countEl.textContent) - 1);
    loadPendingRequestsMini();
  } catch (err) {
    showToast(err.message || 'Failed to accept', 'error');
    btn.disabled = false;
  }
}

async function rejectRequest(connId, btn) {
  btn.disabled = true;
  try {
    await api.rejectRequest(connId);
    btn.closest('.user-card').remove();
    const countEl = document.getElementById('pending-count');
    if (countEl) countEl.textContent = Math.max(0, parseInt(countEl.textContent) - 1);
    loadPendingRequestsMini();
  } catch (err) {
    showToast(err.message || 'Failed to decline', 'error');
    btn.disabled = false;
  }
}
