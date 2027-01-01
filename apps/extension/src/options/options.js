import { DEFAULT_API_BASE, STORAGE_KEYS } from '../shared/config.js';

const apiBaseEl = document.getElementById('apiBase');
const autoSyncEl = document.getElementById('autoSync');
const connStatus = document.getElementById('connStatus');
const authStatus = document.getElementById('authStatus');
const loggedOutView = document.getElementById('loggedOutView');
const loggedInView = document.getElementById('loggedInView');
const userInfo = document.getElementById('userInfo');

function setStatus(el, msg, ok = true) {
  el.textContent = msg;
  el.className = `status ${ok ? 'ok' : 'err'}`;
}
async function refresh() {
  const status = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });
  apiBaseEl.value = status.apiBase || DEFAULT_API_BASE;
  autoSyncEl.checked = Boolean(status.autoSync);
  if (status.authenticated && status.user) {
    loggedOutView.style.display = 'none';
    loggedInView.style.display = 'block';
    userInfo.textContent = `Signed in as ${status.user.name} (${status.user.email})`;
  } else {
    loggedOutView.style.display = 'block';
    loggedInView.style.display = 'none';
  }
}
document.getElementById('saveBtn').addEventListener('click', async () => {
  await chrome.storage.local.set({ [STORAGE_KEYS.API_BASE]: apiBaseEl.value.trim().replace(/\/$/, '') || DEFAULT_API_BASE, [STORAGE_KEYS.AUTO_SYNC]: autoSyncEl.checked });
  setStatus(connStatus, 'Settings saved.');
});
document.getElementById('checkBtn').addEventListener('click', async () => {
  const res = await chrome.runtime.sendMessage({ type: 'CHECK_HEALTH' });
  if (res?.ok) setStatus(connStatus, `Connected! API v${res.data.version} · DB: ${res.data.databaseMode}`);
  else setStatus(connStatus, `Connection failed: ${res?.error || 'Unreachable'}`, false);
});
document.getElementById('fillDemoBtn').addEventListener('click', () => {
  document.getElementById('email').value = 'seller@businesslens.pk';
  document.getElementById('password').value = 'Password123!';
  setStatus(authStatus, 'Demo credentials filled. Click Sign In.');
});
document.getElementById('loginBtn').addEventListener('click', async () => {
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  const res = await chrome.runtime.sendMessage({ type: 'LOGIN', email, password });
  if (res?.ok) { setStatus(authStatus, `Signed in as ${res.user.name}.`); refresh(); }
  else setStatus(authStatus, res?.error || 'Sign in failed.', false);
});
document.getElementById('logoutBtn').addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'LOGOUT' });
  setStatus(authStatus, 'Signed out.');
  refresh();
});
refresh();
