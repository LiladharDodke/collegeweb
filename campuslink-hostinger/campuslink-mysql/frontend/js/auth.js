// js/auth.js

let pendingUserId = null;

function showPage(page) {
  document.querySelectorAll('.auth-page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById(`page-${page}`);
  if (target) target.classList.add('active');
}

function setLoading(btnId, loading, text = null) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.disabled = loading;
  if (loading) {
    btn.innerHTML = `<span class="spinner" style="width:18px;height:18px;display:inline-block;vertical-align:middle;"></span>`;
  } else {
    btn.innerHTML = `<span>${text || btn.dataset.text || 'Submit'}</span>`;
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const errorEl = document.getElementById('login-error');

  errorEl.classList.add('hidden');
  setLoading('login-btn', true);
  document.getElementById('login-btn').dataset.text = 'Sign In';

  try {
    const data = await api.login(email, password);
    setAuth(data.token, data.user);
    initSocket(data.token);
    showApp();
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.classList.remove('hidden');

    if (err.data?.needsVerification) {
      pendingUserId = err.data.userId;
      document.getElementById('verify-email-hint').textContent = `We sent a code to ${email}`;
      showPage('verify');
    }
  } finally {
    setLoading('login-btn', false, 'Sign In');
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const name = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  const errorEl = document.getElementById('register-error');

  errorEl.classList.add('hidden');
  setLoading('register-btn', true);
  document.getElementById('register-btn').dataset.text = 'Create Account';

  try {
    const data = await api.register({ name, email, password });
    pendingUserId = data.userId;

    document.getElementById('verify-email-hint').textContent = `We sent a 6-digit code to ${email}`;
    showPage('verify');

    // Dev mode: auto-fill OTP
    if (data.devOtp) {
      const digits = document.querySelectorAll('.otp-digit');
      data.devOtp.split('').forEach((d, i) => {
        if (digits[i]) {
          digits[i].value = d;
          digits[i].classList.add('filled');
        }
      });
      showToast(`Dev mode: OTP is ${data.devOtp}`, 'info');
    }
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.classList.remove('hidden');
  } finally {
    setLoading('register-btn', false, 'Create Account');
  }
}

// OTP input handling
document.addEventListener('DOMContentLoaded', () => {
  const otpInputs = document.querySelectorAll('.otp-digit');
  otpInputs.forEach((input, idx) => {
    input.addEventListener('input', (e) => {
      const val = e.target.value.replace(/\D/g, '');
      e.target.value = val;
      if (val) {
        e.target.classList.add('filled');
        if (idx < otpInputs.length - 1) otpInputs[idx + 1].focus();
      } else {
        e.target.classList.remove('filled');
      }
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !input.value && idx > 0) {
        otpInputs[idx - 1].focus();
        otpInputs[idx - 1].value = '';
        otpInputs[idx - 1].classList.remove('filled');
      }
    });
    input.addEventListener('paste', (e) => {
      e.preventDefault();
      const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
      pasted.split('').forEach((d, i) => {
        if (otpInputs[i]) {
          otpInputs[i].value = d;
          otpInputs[i].classList.add('filled');
        }
      });
      otpInputs[Math.min(pasted.length, otpInputs.length - 1)].focus();
    });
  });
});

async function handleVerify(e) {
  e.preventDefault();
  const digits = document.querySelectorAll('.otp-digit');
  const otp = Array.from(digits).map(d => d.value).join('');
  const errorEl = document.getElementById('verify-error');

  if (otp.length !== 6) {
    errorEl.textContent = 'Please enter the complete 6-digit code';
    errorEl.classList.remove('hidden');
    return;
  }

  errorEl.classList.add('hidden');
  setLoading('verify-btn', true);
  document.getElementById('verify-btn').dataset.text = 'Verify Email';

  try {
    const data = await api.verifyOtp(pendingUserId, otp);
    setAuth(data.token, data.user);
    initSocket(data.token);
    showToast('Email verified! Welcome to CampusLink 🎉', 'success');
    showApp();
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.classList.remove('hidden');
  } finally {
    setLoading('verify-btn', false, 'Verify Email');
  }
}

async function resendOTP(e) {
  e.preventDefault();
  if (!pendingUserId) return;
  try {
    const data = await api.resendOtp(pendingUserId);
    showToast('OTP resent to your email', 'success');
    if (data.devOtp) showToast(`Dev: OTP is ${data.devOtp}`, 'info');
  } catch (err) {
    showToast('Failed to resend OTP', 'error');
  }
}

function logout() {
  disconnectSocket();
  clearAuth();
  location.reload();
}
