// js/profile.js

let viewingUserId = null;
let isOwnProfile = false;

async function loadProfile(userId) {
  const me = getUser();
  viewingUserId = userId || me.id;
  isOwnProfile = viewingUserId === me.id;

  const uploadLabel = document.getElementById('avatar-upload-label');
  const editCard = document.getElementById('edit-profile-card');
  if (uploadLabel) uploadLabel.classList.toggle('hidden', !isOwnProfile);
  if (editCard) editCard.classList.add('hidden');

  try {
    const user = await api.getUser(viewingUserId);
    document.getElementById('profile-pic').src = avatarSrc(user.profile_pic, user.name);
    document.getElementById('profile-name').textContent = user.name;
    document.getElementById('profile-email').textContent = user.email;
    document.getElementById('profile-bio-display').textContent = user.bio || (isOwnProfile ? 'Add a bio...' : '');
    document.getElementById('stat-posts').textContent = user.stats?.posts ?? 0;
    document.getElementById('stat-connections').textContent = user.stats?.connections ?? 0;

    if (isOwnProfile) {
      document.getElementById('edit-name').value = user.name;
      document.getElementById('edit-bio').value = user.bio || '';
    }

    renderProfileActions(user);
    loadUserPosts(viewingUserId);
  } catch (err) {
    showToast('Failed to load profile', 'error');
  }
}

function renderProfileActions(user) {
  const actionsEl = document.getElementById('profile-actions');
  if (!actionsEl) return;

  if (isOwnProfile) {
    actionsEl.innerHTML = `<button class="btn-outline-sm" onclick="showEditProfile()">Edit Profile</button>`;
    return;
  }

  const conn = user.connection;
  const myId = getUser().id;

  if (!conn) {
    actionsEl.innerHTML = `<button class="btn-primary-sm" onclick="sendConnectionRequest('${user.id}', this)">Connect</button>`;
  } else if (conn.status === 'pending' && conn.sender_id === myId) {
    actionsEl.innerHTML = `<button class="btn-outline-sm" disabled>Request Sent</button>`;
  } else if (conn.status === 'pending' && conn.receiver_id === myId) {
    actionsEl.innerHTML = `
      <button class="btn-primary-sm" onclick="acceptFromProfile('${conn.id}', '${user.id}')">Accept</button>
      <button class="btn-ghost" onclick="rejectFromProfile('${conn.id}')">Decline</button>`;
  } else if (conn.status === 'accepted') {
    actionsEl.innerHTML = `
      <button class="btn-primary-sm" onclick="openChatWith('${user.id}', '${user.name}', '${user.profile_pic || ''}')">Message</button>
      <button class="btn-outline-sm" onclick="removeConnectionFromProfile('${user.id}', this)">Connected ✓</button>`;
  }
}

async function sendConnectionRequest(userId, btn) {
  btn.disabled = true; btn.textContent = 'Sending...';
  try {
    await api.sendRequest(userId);
    btn.textContent = 'Request Sent'; btn.className = 'btn-outline-sm';
    showToast('Connection request sent!', 'success');
  } catch (err) {
    showToast(err.message || 'Failed to send request', 'error');
    btn.disabled = false; btn.textContent = 'Connect';
  }
}

async function acceptFromProfile(connId, userId) {
  try { await api.acceptRequest(connId); showToast('Connected!', 'success'); loadProfile(userId); }
  catch { showToast('Failed to accept', 'error'); }
}

async function rejectFromProfile(connId) {
  try { await api.rejectRequest(connId); showToast('Request declined', 'info'); loadProfile(viewingUserId); }
  catch {}
}

async function removeConnectionFromProfile(userId, btn) {
  if (!confirm('Remove this connection?')) return;
  try { await api.removeConnection(userId); showToast('Connection removed', 'info'); loadProfile(userId); }
  catch { showToast('Failed to remove connection', 'error'); }
}

function openChatWith(userId, name, pic) {
  navigateTo('chat');
  setTimeout(() => startChat(userId, name, pic), 100);
}

async function loadUserPosts(userId) {
  const container = document.getElementById('profile-posts');
  container.innerHTML = '<div class="loading-spinner"><div class="spinner"></div></div>';
  try {
    const posts = await api.getUserPosts(userId);
    container.innerHTML = '';
    if (posts.length === 0) { container.innerHTML = '<div class="empty-state"><p>No posts yet.</p></div>'; return; }
    posts.forEach(post => container.appendChild(createPostCard(post)));
  } catch { container.innerHTML = '<div class="empty-state"><p>Failed to load posts.</p></div>'; }
}

function showEditProfile() {
  document.getElementById('edit-profile-card').classList.remove('hidden');
  document.getElementById('edit-name').focus();
}

function cancelEdit() { document.getElementById('edit-profile-card').classList.add('hidden'); }

async function saveProfile() {
  const name = document.getElementById('edit-name').value.trim();
  const bio = document.getElementById('edit-bio').value.trim();
  if (!name || name.length < 2) { showToast('Name must be at least 2 characters', 'error'); return; }
  try {
    const data = await api.updateMe({ name, bio });
    const updated = { ...getUser(), name: data.user.name, bio: data.user.bio };
    setAuth(getToken(), updated);
    document.getElementById('profile-name').textContent = data.user.name;
    document.getElementById('profile-bio-display').textContent = data.user.bio || '';
    document.getElementById('sp-name').textContent = data.user.name;
    document.getElementById('sp-bio').textContent = data.user.bio || '';
    document.getElementById('edit-profile-card').classList.add('hidden');
    showToast('Profile updated!', 'success');
  } catch (err) { showToast(err.message || 'Update failed', 'error'); }
}

async function uploadAvatar(input) {
  const file = input.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) { showToast('Only image files allowed', 'error'); return; }
  if (file.size > 5 * 1024 * 1024) { showToast('Image too large (max 5MB)', 'error'); return; }
  const formData = new FormData();
  formData.append('avatar', file);
  try {
    const data = await api.uploadAvatar(formData);
    const newSrc = data.profile_pic;
    document.getElementById('profile-pic').src = newSrc;
    document.getElementById('nav-avatar-img').src = newSrc;
    document.getElementById('sp-avatar-img').src = newSrc;
    document.getElementById('cp-avatar').src = newSrc;
    setAuth(getToken(), { ...getUser(), profile_pic: newSrc });
    showToast('Profile photo updated!', 'success');
  } catch (err) { showToast(err.message || 'Upload failed', 'error'); }
}
