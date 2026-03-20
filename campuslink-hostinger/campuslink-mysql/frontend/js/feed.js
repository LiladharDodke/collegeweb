// js/feed.js

let feedPage = 1;
let feedLoading = false;
let hasMorePosts = true;

async function loadFeed(reset = false) {
  if (feedLoading) return;
  feedLoading = true;

  if (reset) {
    feedPage = 1;
    hasMorePosts = true;
    document.getElementById('feed-posts').innerHTML = '<div class="loading-spinner"><div class="spinner"></div></div>';
  }

  try {
    const posts = await api.getFeed(feedPage);

    const container = document.getElementById('feed-posts');

    if (reset || feedPage === 1) {
      container.innerHTML = '';
    }

    if (posts.length === 0 && feedPage === 1) {
      container.innerHTML = '<div class="empty-state"><p>No posts yet. Be the first to share something! 🎉</p></div>';
      return;
    }

    posts.forEach(post => container.appendChild(createPostCard(post)));

    hasMorePosts = posts.length === 20;
    document.getElementById('feed-load-more')?.classList.toggle('hidden', !hasMorePosts);

    if (hasMorePosts) feedPage++;
  } catch (err) {
    console.error('Feed error:', err);
  } finally {
    feedLoading = false;
  }
}

function loadMorePosts() { loadFeed(); }

function createPostCard(post) {
  const isOwn = post.user_id === getUser()?.id;
  const card = document.createElement('div');
  card.className = 'post-card';
  card.dataset.postId = post.id;

  const avatarSrcUrl = avatarSrc(post.user_pic, post.user_name);
  const timeTxt = timeAgo(post.created_at);

  let mediaHtml = '';
  if (post.media_url) {
    if (post.media_type === 'video') {
      mediaHtml = `<div class="post-media"><video src="${post.media_url}" controls preload="metadata"></video></div>`;
    } else {
      mediaHtml = `<div class="post-media"><img src="${post.media_url}" alt="Post media" onclick="openImageFull('${post.media_url}')" /></div>`;
    }
  }

  card.innerHTML = `
    <div class="post-header">
      <img class="post-avatar" src="${avatarSrcUrl}" alt="${post.user_name}" onclick="navigateTo('profile', '${post.user_id}')" />
      <div class="post-user-info">
        <div class="post-user-name" onclick="navigateTo('profile', '${post.user_id}')">${escapeHtml(post.user_name)}</div>
        <div class="post-time">${timeTxt}</div>
      </div>
      ${isOwn ? `<button class="post-delete-btn" onclick="deletePost('${post.id}')" title="Delete post">✕</button>` : ''}
    </div>
    ${post.content ? `<div class="post-content">${escapeHtml(post.content)}</div>` : ''}
    ${mediaHtml}
  `;
  return card;
}

function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 200) + 'px';
}

function previewMedia(input) {
  const file = input.files[0];
  if (!file) return;

  const maxSize = 50 * 1024 * 1024;
  if (file.size > maxSize) {
    showToast('File too large (max 50MB)', 'error');
    input.value = '';
    return;
  }

  const preview = document.getElementById('media-preview');
  const imgEl = document.getElementById('media-preview-img');
  const vidEl = document.getElementById('media-preview-vid');
  const url = URL.createObjectURL(file);

  imgEl.classList.add('hidden');
  vidEl.classList.add('hidden');

  if (file.type.startsWith('video/')) {
    vidEl.src = url;
    vidEl.classList.remove('hidden');
  } else {
    imgEl.src = url;
    imgEl.classList.remove('hidden');
  }

  preview.classList.remove('hidden');
}

function removeMedia() {
  document.getElementById('post-media').value = '';
  document.getElementById('media-preview').classList.add('hidden');
  document.getElementById('media-preview-img').src = '';
  document.getElementById('media-preview-vid').src = '';
}

async function createPost() {
  const text = document.getElementById('post-text').value.trim();
  const mediaInput = document.getElementById('post-media');
  const file = mediaInput.files[0];

  if (!text && !file) {
    showToast('Add some text or media to post', 'error');
    return;
  }

  const btn = document.getElementById('post-btn');
  btn.disabled = true;
  btn.textContent = 'Posting...';

  try {
    const formData = new FormData();
    if (text) formData.append('content', text);
    if (file) formData.append('media', file);

    const post = await api.createPost(formData);

    // Add to top of feed
    const container = document.getElementById('feed-posts');
    const emptyState = container.querySelector('.empty-state');
    if (emptyState) emptyState.remove();

    const card = createPostCard({
      ...post,
      user_name: getUser().name,
      user_pic: getUser().profile_pic,
      user_id: getUser().id,
    });
    container.insertBefore(card, container.firstChild);

    // Reset form
    document.getElementById('post-text').value = '';
    document.getElementById('post-text').style.height = 'auto';
    removeMedia();

    showToast('Post shared!', 'success');
  } catch (err) {
    showToast(err.message || 'Failed to post', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Post';
  }
}

async function deletePost(postId) {
  if (!confirm('Delete this post?')) return;
  try {
    await api.deletePost(postId);
    document.querySelector(`[data-post-id="${postId}"]`)?.remove();
    showToast('Post deleted', 'success');
  } catch (err) {
    showToast('Failed to delete post', 'error');
  }
}

async function loadPendingRequestsMini() {
  try {
    const requests = await api.getRequests();
    const container = document.getElementById('pending-requests-mini');
    if (!container) return;

    if (requests.length === 0) {
      container.innerHTML = '<p style="font-size:.82rem;color:var(--text-4);">No pending requests</p>';
      return;
    }

    container.innerHTML = requests.slice(0, 3).map(r => `
      <div class="mini-request-item">
        <img class="mini-req-avatar" src="${avatarSrc(r.profile_pic, r.name)}" alt="${r.name}" />
        <span class="mini-req-name">${escapeHtml(r.name)}</span>
        <div class="mini-req-actions">
          <button style="background:var(--indigo);color:white;" onclick="quickAccept('${r.connection_id}', this)">✓</button>
          <button style="background:var(--border);color:var(--text-3);" onclick="quickReject('${r.connection_id}', this)">✕</button>
        </div>
      </div>
    `).join('');
  } catch (e) {}
}

async function quickAccept(connId, btn) {
  try {
    await api.acceptRequest(connId);
    btn.closest('.mini-request-item').remove();
    showToast('Connection accepted!', 'success');
  } catch {}
}

async function quickReject(connId, btn) {
  try {
    await api.rejectRequest(connId);
    btn.closest('.mini-request-item').remove();
  } catch {}
}

function openImageFull(url) {
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.9);z-index:9999;display:flex;align-items:center;justify-content:center;cursor:pointer;';
  overlay.innerHTML = `<img src="${url}" style="max-width:90vw;max-height:90vh;border-radius:8px;object-fit:contain;" />`;
  overlay.onclick = () => overlay.remove();
  document.body.appendChild(overlay);
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
