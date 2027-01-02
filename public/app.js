/* ==========================================================
   TDW Network — SPA Frontend Application
   ========================================================== */

const state = {
  token: localStorage.getItem('tdw_token') || '',
  user: null,
  settings: {},
  stats: {},
  categories: [],
  route: 'home',
  routeParam: null,
  carouselIndex: 0,
  carouselTimer: null,
  chatTimer: null,
  adminTab: 'overview'
};

const appEl = document.getElementById('app');
const navActionsEl = document.getElementById('nav-actions');
const navAdminTab = document.getElementById('nav-admin-tab');
const modalRoot = document.getElementById('modal-root');
const modalCard = document.getElementById('modal-card');
const modalContent = document.getElementById('modal-content');
const loaderEl = document.getElementById('top-loader');

// ---- Utilities ----

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPostText(raw) {
  let text = escapeHtml(raw);
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
  return text;
}

function timeAgo(iso) {
  if (!iso) return '—';
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function setLoading(on) {
  if (on) {
    loaderEl.classList.remove('done');
    loaderEl.classList.add('active');
  } else {
    loaderEl.classList.remove('active');
    loaderEl.classList.add('done');
    setTimeout(() => loaderEl.classList.remove('done'), 320);
  }
}

function toast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateX(16px)';
    el.style.transition = 'all 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3600);
}

async function copyText(text, label = 'Copied to clipboard!') {
  try {
    await navigator.clipboard.writeText(text);
    toast(label, 'success');
  } catch {
    toast('Copy failed — select and copy manually.', 'error');
  }
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function nodeIconSvg(type) {
  const icons = {
    file: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
    code: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
    shield: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    sliders: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/></svg>',
    doc: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    ban: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>',
    poll: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
    discord: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    gamepad: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="3"/><line x1="6" y1="12" x2="10" y2="12"/><line x1="8" y1="10" x2="8" y2="14"/><circle cx="15.5" cy="11" r="1"/><circle cx="17.5" cy="13" r="1"/></svg>',
    chat: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
    user: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    bulb: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z"/></svg>',
    help: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
  };
  return icons[type] || icons.file;
}

function whitelistBadge(status) {
  const map = {
    whitelisted: '<span class="badge badge-whitelisted">Whitelisted</span>',
    pending: '<span class="badge badge-pending">Pending</span>',
    blacklisted: '<span class="badge badge-blacklisted">Blacklisted</span>',
    none: '<span class="badge badge-none">Unlinked</span>'
  };
  return map[status] || map.none;
}

function roleBadge(role) {
  if (role === 'admin') return '<span class="badge badge-admin">Admin</span>';
  if (role === 'staff') return '<span class="badge badge-staff">Staff</span>';
  return '<span class="badge badge-member">Member</span>';
}

function avatarHtml(user, sizeClass = '') {
  const name = user?.username || '?';
  const initial = name[0] ? name[0].toUpperCase() : '?';
  const color = escapeHtml(user?.avatarColor || '#4c7ef3');
  if (user?.avatarUrl) {
    return `<span class="avatar ${sizeClass}" style="background:${color}"><img src="${escapeHtml(user.avatarUrl)}" alt="${escapeHtml(name)}" /></span>`;
  }
  return `<span class="avatar ${sizeClass}" style="background:${color}">${escapeHtml(initial)}</span>`;
}

function getRobloxLuaScript() {
  const origin = window.location.origin;
  return `--[[
  TDW Network — Whitelist & Verification Server Script
  Place inside: ServerScriptService -> TDWWhitelist.server.lua
  Enable: Game Settings -> Security -> Allow HTTP Requests
]]

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")

local API_BASE = "${origin}"
local API_KEY  = "YOUR_ROBLOX_API_KEY_FROM_ADMIN_PANEL"

local function httpGet(path)
  local ok, res = pcall(function()
    return HttpService:RequestAsync({
      Url = API_BASE .. path,
      Method = "GET",
      Headers = { ["x-api-key"] = API_KEY }
    })
  end)
  if ok and res.Success then
    return HttpService:JSONDecode(res.Body)
  end
  return nil
end

local function checkWhitelist(player)
  local data = httpGet("/api/roblox/whitelist/check?userId=" .. tostring(player.UserId))
  if not data then
    player:Kick("TDW Network: Unable to contact whitelist API. Please retry shortly.")
    return
  end

  if data.allowed == true then
    player:SetAttribute("TDWForumUser", data.forumUsername or "")
    player:SetAttribute("TDWRole", data.role or "member")
    print("[TDW] Whitelist OK -> " .. player.Name .. " (" .. tostring(data.forumUsername) .. ")")
  else
    local reason = data.reason or "You are not whitelisted."
    player:Kick("TDW Network Access Denied\\n" .. reason .. "\\nVisit: " .. API_BASE)
  end
end

Players.PlayerAdded:Connect(checkWhitelist)

-- Optional: Live server heartbeat (every 45 seconds)
task.spawn(function()
  while true do
    pcall(function()
      HttpService:RequestAsync({
        Url = API_BASE .. "/api/roblox/heartbeat",
        Method = "POST",
        Headers = {
          ["Content-Type"] = "application/json",
          ["x-api-key"] = API_KEY
        },
        Body = HttpService:JSONEncode({
          players = #Players:GetPlayers(),
          servers = 1
        })
      })
    end)
    task.wait(45)
  end
end)`;
}

// ---- Bootstrap & Navigation ----

async function bootstrap() {
  try {
    const data = await api('/api/bootstrap');
    state.settings = data.settings || {};
    state.stats = data.stats || {};
    state.categories = data.categories || [];
    state.user = data.user || null;
    if (!state.user && state.token) {
      state.token = '';
      localStorage.removeItem('tdw_token');
    }
    updateHeader();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function updateHeader() {
  const isStaff = state.user && (state.user.role === 'admin' || state.user.role === 'staff');
  navAdminTab.classList.toggle('hidden', !isStaff);

  const statusText = document.getElementById('subnav-status-text');
  if (state.stats?.gameOnline) {
    statusText.textContent = `${state.stats.livePlayers} Playing In-Game`;
  } else {
    statusText.textContent = `${state.stats?.whitelisted || 0} Whitelisted · API Ready`;
  }

  const discordUrl = state.settings?.discordUrl || 'https://discord.gg/tdw-network';
  const gdl = document.getElementById('global-discord-link');
  if (gdl) gdl.href = discordUrl;
  const fdl = document.getElementById('footer-discord-link');
  if (fdl) fdl.href = discordUrl;

  if (state.user) {
    const initial = (state.user.username || '?')[0].toUpperCase();
    navActionsEl.innerHTML = `
      <a href="#link-roblox" class="btn btn-ghost btn-sm" data-route="link-roblox" title="Roblox Link Status">
        ${state.user.roblox?.linked ? '✓ Linked' : 'Link Roblox'}
      </a>
      <button type="button" class="user-pill" id="user-menu-btn">
        ${avatarHtml(state.user, 'avatar-sm')}
        <span class="role-${escapeHtml(state.user.role)}" style="font-weight:600;font-size:13px;">${escapeHtml(state.user.username)}</span>
      </button>
    `;
    document.getElementById('user-menu-btn').onclick = openAccountModal;
  } else {
    navActionsEl.innerHTML = `
      <button type="button" class="btn btn-ghost btn-sm" id="btn-login">Log in</button>
      <button type="button" class="btn btn-primary btn-sm" id="btn-register">Register</button>
    `;
    document.getElementById('btn-login').onclick = openLoginModal;
    document.getElementById('btn-register').onclick = openRegisterModal;
  }

  // Highlight active tab
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    const target = tab.dataset.nav;
    const isMatch = target === state.route
      || (target === 'forum' && (state.route === 'forum' || state.route === 'thread'));
    tab.classList.toggle('active', isMatch);
  });
}

function navigate(hash) {
  const clean = hash.replace(/^#\/?/, '');
  window.location.hash = clean || 'home';
  document.getElementById('nav-links').classList.remove('open');
}

function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, '') || 'home';
  const [route, ...rest] = raw.split('/');
  state.route = route || 'home';
  state.routeParam = rest.join('/') || null;
}

function clearTimers() {
  if (state.carouselTimer) {
    clearInterval(state.carouselTimer);
    state.carouselTimer = null;
  }
  if (state.chatTimer) {
    clearInterval(state.chatTimer);
    state.chatTimer = null;
  }
}

async function renderRoute() {
  clearTimers();
  parseHash();
  updateHeader();
  setLoading(true);

  try {
    switch (state.route) {
      case 'home':
        await renderHome();
        break;
      case 'forum':
        if (state.routeParam) {
          await renderForumCategory(state.routeParam);
        } else {
          await renderForumIndex();
        }
        break;
      case 'thread':
        await renderThreadView(state.routeParam);
        break;
      case 'whats-new':
        await renderWhatsNew();
        break;
      case 'members':
        await renderMembers();
        break;
      case 'groups':
        if (state.routeParam) {
          await renderGroupDetail(state.routeParam);
        } else {
          await renderGroups();
        }
        break;
      case 'game-link':
        renderGameLink();
        break;
      case 'link-roblox':
        renderLinkRoblox();
        break;
      case 'faq':
        renderFaq();
        break;
      case 'admin':
        await renderAdminPanel();
        break;
      case 'profile':
        await renderProfile(state.routeParam || (state.user ? state.user.id : ''));
        break;
      default:
        renderHome();
    }
  } catch (err) {
    appEl.innerHTML = `<div class="container page-wrap"><div class="xf-block"><div class="xf-block-body" style="padding:32px;text-align:center;"><h3>Error loading page</h3><p style="color:var(--text-muted)">${escapeHtml(err.message)}</p><a href="#home" class="btn btn-primary btn-sm">Return Home</a></div></div></div>`;
  } finally {
    setLoading(false);
    // Re-trigger gentle enter animation
    appEl.style.animation = 'none';
    void appEl.offsetWidth;
    appEl.style.animation = '';
  }
}

// ---- Modals ----

function openModal(html, wide = false) {
  modalCard.classList.toggle('modal-wide', wide);
  modalContent.innerHTML = html;
  modalRoot.classList.remove('hidden');
}

function closeModal() {
  modalRoot.classList.add('hidden');
  modalContent.innerHTML = '';
}

document.getElementById('modal-close').onclick = closeModal;
document.getElementById('modal-backdrop').onclick = closeModal;
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modalRoot.classList.contains('hidden')) closeModal();
});

function openLoginModal() {
  openModal(`
    <h2 class="modal-title">Log in</h2>
    <p class="modal-subtitle">Access your TDW Network forum account and whitelist dashboard.</p>
    <form id="login-form">
      <div class="form-group">
        <label class="form-label">Username or Email</label>
        <input class="form-control" name="identifier" placeholder="Enter your username or email" required autocomplete="username" />
      </div>
      <div class="form-group">
        <label class="form-label">Password</label>
        <input class="form-control" type="password" name="password" placeholder="••••••••" required autocomplete="current-password" />
      </div>
      <div id="login-error" class="form-hint err hidden" style="margin-bottom:10px;"></div>
      <button type="submit" class="btn btn-primary" style="width:100%;padding:11px;">Log in</button>
    </form>
    <p class="form-hint" style="text-align:center;margin-top:16px;">
      Have an invite code? <a href="#" id="switch-to-reg" style="color:#7ea6ff;font-weight:600;">Register account</a>
    </p>
    <div style="margin-top:14px;padding:10px 12px;border-radius:7px;background:#101217;border:1px solid var(--border);font-size:12px;color:var(--text-muted);">
      <strong>Demo Admin:</strong> <code>Admin</code> / <code>TDWAdmin2027!</code><br/>
      <strong>Starter Invite:</strong> <code>TDW-WELCOME-2027</code>
    </div>
  `);

  document.getElementById('switch-to-reg').onclick = (e) => {
    e.preventDefault();
    openRegisterModal();
  };

  document.getElementById('login-form').onsubmit = async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('login-error');
    errEl.classList.add('hidden');
    const fd = new FormData(e.target);
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: fd.get('identifier'),
          password: fd.get('password')
        })
      });
      state.token = data.token;
      state.user = data.user;
      localStorage.setItem('tdw_token', data.token);
      closeModal();
      toast(`Welcome back, ${data.user.username}!`, 'success');
      await bootstrap();
      await renderRoute();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  };
}

function openRegisterModal() {
  openModal(`
    <h2 class="modal-title">Register for TDW Network</h2>
    <p class="modal-subtitle">Enter your invite code to create an account and begin Roblox verification.</p>
    <div class="register-steps-bar">
      <div class="reg-step-pill active">1. Invite</div>
      <div class="reg-step-pill active">2. Account</div>
      <div class="reg-step-pill">3. Link Roblox</div>
      <div class="reg-step-pill">4. Whitelist</div>
    </div>
    <form id="register-form">
      <div class="form-group">
        <label class="form-label">Invite Code</label>
        <input class="form-control" name="inviteCode" id="reg-invite-input" placeholder="e.g. TDW-WELCOME-2027" required style="font-family:var(--font-mono);text-transform:uppercase;" />
        <div id="invite-check-msg" class="form-hint">Required to register. Demo code: <code>TDW-WELCOME-2027</code></div>
      </div>
      <div class="form-group">
        <label class="form-label">Forum Username</label>
        <input class="form-control" name="username" placeholder="e.g. Karl Homan (spaces allowed)" required minlength="3" maxlength="32" />
      </div>
      <div class="form-group">
        <label class="form-label">Email Address</label>
        <input class="form-control" type="email" name="email" placeholder="you@example.com" required />
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div class="form-group">
          <label class="form-label">Password</label>
          <input class="form-control" type="password" name="password" placeholder="Min 6 chars" required minlength="6" />
        </div>
        <div class="form-group">
          <label class="form-label">Confirm Password</label>
          <input class="form-control" type="password" name="confirmPassword" placeholder="Repeat password" required minlength="6" />
        </div>
      </div>
      <div id="reg-error" class="form-hint err hidden" style="margin-bottom:10px;"></div>
      <button type="submit" class="btn btn-primary" style="width:100%;padding:11px;">Create Account &amp; Continue</button>
    </form>
    <p class="form-hint" style="text-align:center;margin-top:14px;">
      Already have an account? <a href="#" id="switch-to-login" style="color:#7ea6ff;font-weight:600;">Log in</a>
    </p>
  `);

  document.getElementById('switch-to-login').onclick = (e) => {
    e.preventDefault();
    openLoginModal();
  };

  let validateTimer = null;
  document.getElementById('reg-invite-input').oninput = (e) => {
    const val = e.target.value.trim();
    const msgEl = document.getElementById('invite-check-msg');
    clearTimeout(validateTimer);
    if (!val) {
      msgEl.className = 'form-hint';
      msgEl.innerHTML = 'Required to register. Demo code: <code>TDW-WELCOME-2027</code>';
      return;
    }
    validateTimer = setTimeout(async () => {
      try {
        const res = await api(`/api/invites/validate/${encodeURIComponent(val)}`);
        msgEl.className = 'form-hint ok';
        msgEl.textContent = `✓ Valid invite code (${res.usesRemaining} use(s) remaining)`;
      } catch (err) {
        msgEl.className = 'form-hint err';
        msgEl.textContent = `✗ ${err.message}`;
      }
    }, 350);
  };

  document.getElementById('register-form').onsubmit = async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('reg-error');
    errEl.classList.add('hidden');
    const fd = new FormData(e.target);
    if (fd.get('password') !== fd.get('confirmPassword')) {
      errEl.textContent = 'Passwords do not match.';
      errEl.classList.remove('hidden');
      return;
    }
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          inviteCode: fd.get('inviteCode'),
          username: fd.get('username'),
          email: fd.get('email'),
          password: fd.get('password')
        })
      });
      state.token = data.token;
      state.user = data.user;
      localStorage.setItem('tdw_token', data.token);
      closeModal();
      toast('Account created! Next step: Link your Roblox account.', 'success');
      await bootstrap();
      navigate('link-roblox');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  };
}

function openAccountModal() {
  if (!state.user) return;
  const u = state.user;
  const initial = u.username[0].toUpperCase();
  openModal(`
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:18px;">
      ${avatarHtml(u, 'avatar-lg')}
      <div>
        <div style="font-size:18px;font-weight:700;" class="role-${escapeHtml(u.role)}">${escapeHtml(u.username)}</div>
        <div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap;">
          ${roleBadge(u.role)}
          ${whitelistBadge(u.whitelist?.status)}
        </div>
      </div>
    </div>
    <div class="xf-block" style="margin-bottom:16px;">
      <div class="xf-block-body" style="padding:12px 14px;">
        <div class="stat-list">
          <div class="stat-pair"><span>Email</span><strong>${escapeHtml(u.email)}</strong></div>
          <div class="stat-pair"><span>Roblox Account</span><strong>${u.roblox?.linked ? `${escapeHtml(u.roblox.username)} (#${escapeHtml(u.roblox.userId)})` : 'Not linked'}</strong></div>
          <div class="stat-pair"><span>Invite Used</span><code>${escapeHtml(u.inviteCodeUsed || '—')}</code></div>
          <div class="stat-pair"><span>Messages</span><strong>${u.messagesCount || 0}</strong></div>
        </div>
      </div>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">
      <button type="button" class="btn btn-primary" id="acc-profile-btn">View / Edit My Profile (PFP &amp; Banner)</button>
      <button type="button" class="btn btn-ghost" id="acc-link-btn">Manage Roblox Link &amp; Whitelist</button>
      ${(u.role === 'admin' || u.role === 'staff') ? '<button type="button" class="btn btn-ghost" id="acc-admin-btn">Open Admin Panel</button>' : ''}
      <button type="button" class="btn btn-danger" id="acc-logout-btn">Log out</button>
    </div>
  `);

  document.getElementById('acc-profile-btn').onclick = () => { closeModal(); navigate(`profile/${encodeURIComponent(u.id)}`); };
  document.getElementById('acc-link-btn').onclick = () => { closeModal(); navigate('link-roblox'); };
  const admBtn = document.getElementById('acc-admin-btn');
  if (admBtn) admBtn.onclick = () => { closeModal(); navigate('admin'); };
  document.getElementById('acc-logout-btn').onclick = () => {
    state.token = '';
    state.user = null;
    localStorage.removeItem('tdw_token');
    closeModal();
    updateHeader();
    toast('You have logged out.', 'info');
    navigate('home');
  };
}

function openSearchModal() {
  openModal(`
    <h2 class="modal-title">Search Forums &amp; Members</h2>
    <p class="modal-subtitle">Search thread titles, post contents, forum usernames, or Roblox handles.</p>
    <div class="form-group">
      <input class="form-control" id="search-input" placeholder="Type to search..." autofocus />
    </div>
    <div id="search-results" style="max-height:320px;overflow-y:auto;"></div>
  `, true);

  let timer = null;
  document.getElementById('search-input').oninput = (e) => {
    const q = e.target.value.trim();
    const resEl = document.getElementById('search-results');
    clearTimeout(timer);
    if (!q) { resEl.innerHTML = ''; return; }
    timer = setTimeout(async () => {
      const data = await api(`/api/search?q=${encodeURIComponent(q)}`);
      let html = '';
      if (data.threads.length) {
        html += '<div style="font-size:11.5px;color:var(--text-muted);text-transform:uppercase;margin:8px 0 6px;">Threads</div>';
        html += data.threads.map((t) => `
          <a href="#thread/${t.id}" class="node-row" style="grid-template-columns:1fr auto;padding:9px 10px;" data-search-nav>
            <div>${t.prefix ? `<span class="thread-prefix" style="background:${escapeHtml(t.prefixColor)}">${escapeHtml(t.prefix)}</span>` : ''}${escapeHtml(t.title)}</div>
            <span style="font-size:11px;color:var(--text-muted);">${timeAgo(t.updatedAt)}</span>
          </a>
        `).join('');
      }
      if (data.members.length) {
        html += '<div style="font-size:11.5px;color:var(--text-muted);text-transform:uppercase;margin:12px 0 6px;">Members</div>';
        html += data.members.map((m) => `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-bottom:1px solid rgba(255,255,255,0.04);">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="avatar avatar-sm" style="background:${escapeHtml(m.avatarColor)}">${escapeHtml(m.username[0])}</span>
              <strong class="role-${escapeHtml(m.role)}">${escapeHtml(m.username)}</strong>
            </div>
            ${whitelistBadge(m.whitelist?.status)}
          </div>
        `).join('');
      }
      if (!html) html = '<p class="form-hint">No matching results found.</p>';
      resEl.innerHTML = html;
      resEl.querySelectorAll('[data-search-nav]').forEach((a) => {
        a.onclick = () => closeModal();
      });
    }, 250);
  };
}

// ---- VIEW 1: HOMEPAGE (TRIUMPH OF THE WILL + HOW TO PLAY + Highlights + Faction List + Discord) ----

async function renderHome() {
  const slides = [
    {
      img: '/images/slide-1.jpg',
      step: 1,
      title: 'Get an Invite',
      desc: 'Receive an invitation from a member of the community.'
    },
    {
      img: '/images/slide-2.jpg',
      step: 2,
      title: 'Register on Forum',
      desc: 'Create an account on our forum to join the community.'
    },
    {
      img: '/images/slide-3.jpg',
      step: 3,
      title: 'Link Your Account',
      desc: 'Connect your Roblox account to your forum profile.'
    },
    {
      img: '/images/slide-4.jpg',
      step: 4,
      title: 'Play the Roblox Game',
      desc: 'Join the game and start your journey.'
    }
  ];

  let groups = [];
  try {
    const gData = await api('/api/groups');
    groups = gData.groups || [];
  } catch {}

  const discordUrl = state.settings?.discordUrl || 'https://discord.gg/tdw-network';
  state.carouselIndex = 0;

  appEl.innerHTML = `
    <section class="hero-section">
      <div class="hero-bg-image"></div>
      <div class="hero-bg-overlay"></div>
      <div class="container hero-inner">
        <h1 class="hero-title">TRIUMPH<span class="hero-title-accent">OF THE WILL</span></h1>
        <p class="hero-subtitle">
          Relive a historically accurate Nazi-occupied Germany on Roblox.
        </p>
        <div class="hero-cta">
          ${state.user
            ? `<a href="#link-roblox" class="btn btn-primary btn-lg">Manage Roblox Link</a>
               <a href="#forum" class="btn btn-ghost btn-lg">Enter Forums</a>`
            : `<button type="button" class="btn btn-primary btn-lg" id="hero-reg-btn">Register with Invite</button>
               <button type="button" class="btn btn-ghost btn-lg" id="hero-login-btn">Log in</button>
               <a href="#forum" class="btn btn-ghost btn-lg">Browse Forums</a>`
          }
        </div>
      </div>
    </section>

    <section class="how-to-play-section" id="how-to-play">
      <div class="container">
        <div class="htp-header">
          <h2 class="htp-title">HOW TO PLAY</h2>
          <p class="htp-subtitle">Get started in minutes</p>
        </div>

        <div class="htp-grid">
          <div class="htp-steps" id="htp-steps">
            ${slides.map((s, idx) => `
              <button type="button" class="htp-step-card ${idx === 0 ? 'active' : ''}" data-slide-idx="${idx}">
                <span class="htp-step-num">${s.step}</span>
                <div class="htp-step-body">
                  <h3>${escapeHtml(s.title)}</h3>
                  <p>${escapeHtml(s.desc)}</p>
                </div>
              </button>
            `).join('')}
          </div>

          <div class="htp-carousel-wrap">
            <div class="htp-carousel" id="htp-carousel">
              ${slides.map((s, idx) => `
                <div class="htp-slide ${idx === 0 ? 'active' : ''}" data-slide="${idx}">
                  <img src="${s.img}" alt="${escapeHtml(s.title)}" loading="eager" />
                </div>
              `).join('')}
              <button type="button" class="htp-arrow htp-arrow-prev" id="htp-prev" aria-label="Previous slide">‹</button>
              <button type="button" class="htp-arrow htp-arrow-next" id="htp-next" aria-label="Next slide">›</button>
              <div class="htp-dots" id="htp-dots">
                ${slides.map((_, idx) => `<button type="button" class="htp-dot ${idx === 0 ? 'active' : ''}" data-dot="${idx}" aria-label="Slide ${idx + 1}"></button>`).join('')}
              </div>
            </div>

            <div class="htp-thumbs" id="htp-thumbs">
              ${slides.map((s, idx) => `
                <button type="button" class="htp-thumb ${idx === 0 ? 'active' : ''}" data-thumb="${idx}" aria-label="View ${escapeHtml(s.title)}">
                  <img src="${s.img}" alt="${escapeHtml(s.title)} thumbnail" />
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="highlights-section">
      <div class="container">
        <div class="highlights-grid">
          <article class="highlight-card">
            <img src="/images/authentic-warfare.jpg" alt="Authentic Warfare" class="highlight-img" />
            <div class="highlight-body">
              <h3>Authentic Warfare</h3>
              <p>Experience tactical combat in dense forests with realistic military operations, machine gun emplacements, and coordinated squad movements.</p>
            </div>
          </article>
          <article class="highlight-card">
            <img src="/images/slide-1.jpg" alt="Historic Events" class="highlight-img" />
            <div class="highlight-body">
              <h3>Historic Events</h3>
              <p>Participate in grand rallies and parades through authentic city squares, complete with period-accurate uniforms, flags, and architecture.</p>
            </div>
          </article>
        </div>
      </div>
    </section>

    <section class="factions-section" id="factions">
      <div class="container">
        <div class="htp-header" style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:12px;">
          <div>
            <h2 class="htp-title" style="font-size:34px;">FACTION LIST</h2>
            <p class="htp-subtitle">Browse active groups and divisions on the forum</p>
          </div>
          <a href="#groups" class="btn btn-ghost btn-sm">View All Groups →</a>
        </div>

        <div class="group-cards-grid">
          ${groups.map((g) => `
            <article class="group-card" data-home-gid="${escapeHtml(g.id)}">
              <div class="group-card-banner" style="background-image:${g.bannerUrl ? `url('${escapeHtml(g.bannerUrl)}')` : `linear-gradient(135deg, ${escapeHtml(g.accentColor)}44, #14161b)`};"></div>
              <div class="group-card-body">
                <div class="group-card-pfp" style="background:${escapeHtml(g.accentColor)};">
                  ${g.avatarUrl ? `<img src="${escapeHtml(g.avatarUrl)}" alt="${escapeHtml(g.name)}" />` : escapeHtml((g.name || 'G')[0])}
                </div>
                <div class="group-card-title">${escapeHtml(g.name)}</div>
                <p class="group-card-tagline">${escapeHtml(g.tagline || g.description || 'Community faction')}</p>
                <div class="group-card-meta">
                  <span>${escapeHtml(g.category)}</span>
                  <span class="badge ${g.privacy === 'public' ? 'badge-whitelisted' : g.privacy === 'invite' ? 'badge-blacklisted' : 'badge-pending'}">
                    ${g.privacy === 'public' ? 'Public' : g.privacy === 'invite' ? 'Invite Only' : 'Request'}
                  </span>
                </div>
              </div>
            </article>
          `).join('') || '<div class="xf-block" style="padding:28px;text-align:center;color:var(--text-muted);grid-column:1/-1;">No factions listed yet.</div>'}
        </div>
      </div>
    </section>

    <section class="discord-cta-section">
      <div class="container">
        <div class="discord-cta-box">
          <h2>Join Our Discord</h2>
          <p>Stay updated on announcements, invite waves, events, and community discussions.</p>
          <a href="${escapeHtml(discordUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-lg">
            Join the Discord Server →
          </a>
        </div>
      </div>
    </section>
  `;

  const heroReg = document.getElementById('hero-reg-btn');
  const heroLog = document.getElementById('hero-login-btn');
  if (heroReg) heroReg.onclick = openRegisterModal;
  if (heroLog) heroLog.onclick = openLoginModal;

  document.querySelectorAll('[data-home-gid]').forEach((card) => {
    card.onclick = () => navigate(`groups/${card.dataset.homeGid}`);
  });

  function setSlide(idx) {
    state.carouselIndex = (idx + slides.length) % slides.length;
    document.querySelectorAll('.htp-slide').forEach((el, i) => el.classList.toggle('active', i === state.carouselIndex));
    document.querySelectorAll('.htp-step-card').forEach((el, i) => el.classList.toggle('active', i === state.carouselIndex));
    document.querySelectorAll('.htp-dot').forEach((el, i) => el.classList.toggle('active', i === state.carouselIndex));
    document.querySelectorAll('.htp-thumb').forEach((el, i) => el.classList.toggle('active', i === state.carouselIndex));
  }

  document.getElementById('htp-prev').onclick = () => setSlide(state.carouselIndex - 1);
  document.getElementById('htp-next').onclick = () => setSlide(state.carouselIndex + 1);
  document.querySelectorAll('[data-slide-idx]').forEach((el) => {
    el.onclick = () => setSlide(Number(el.dataset.slideIdx));
  });
  document.querySelectorAll('[data-dot]').forEach((el) => {
    el.onclick = () => setSlide(Number(el.dataset.dot));
  });
  document.querySelectorAll('[data-thumb]').forEach((el) => {
    el.onclick = () => setSlide(Number(el.dataset.thumb));
  });

  state.carouselTimer = setInterval(() => setSlide(state.carouselIndex + 1), 5200);
}

// ---- VIEW 2: FORUM INDEX (Matches forum.tdw.network screenshot) ----

async function renderForumIndex() {
  await bootstrap();
  const chatData = await api('/api/chat');
  const stats = state.stats || {};

  appEl.innerHTML = `
    <div class="container page-wrap">
      <div class="notice-banner">
        <span>${escapeHtml(state.settings.noticeBanner || 'Welcome to TDW Network!')}</span>
        ${state.settings.discordUrl ? `<a href="${escapeHtml(state.settings.discordUrl)}" target="_blank" rel="noopener">Discord Server →</a>` : ''}
      </div>

      <div class="forum-header-bar">
        <div>
          <h1 class="forum-title">${escapeHtml(state.settings.siteName || 'TDW Network')}</h1>
          <p class="forum-title-sub">Official community forum, documentation &amp; Roblox whitelist hub</p>
        </div>
        <div class="forum-header-actions">
          <a href="#whats-new" class="btn btn-ghost btn-sm">New posts</a>
          <button type="button" class="btn btn-primary btn-sm" id="btn-new-thread">Post thread...</button>
        </div>
      </div>

      <div class="forum-grid">
        <div>
          <!-- Live Chat Box -->
          <div class="xf-block">
            <div class="xf-block-header">
              <h2>Chat box</h2>
              <span style="font-size:11.5px;color:var(--text-muted);display:flex;align-items:center;gap:6px;"><span class="pulse-dot"></span>Live</span>
            </div>
            <div class="chatbox-messages" id="chatbox-messages">
              ${renderChatRows(chatData.messages)}
            </div>
            <form class="chatbox-form" id="chatbox-form">
              <input class="chatbox-input" id="chatbox-input" placeholder="${state.user ? 'Enter your message...' : 'Log in to chat in the shoutbox...'}" ${state.user ? '' : 'disabled'} maxlength="400" />
              <button type="submit" class="btn btn-primary btn-sm" ${state.user ? '' : 'disabled'}>Send</button>
            </form>
          </div>

          <!-- Forum Categories -->
          ${state.categories.map((cat) => `
            <div class="xf-block">
              <div class="xf-block-header">
                <div>
                  <h2>${escapeHtml(cat.name)}</h2>
                  ${cat.description ? `<p>${escapeHtml(cat.description)}</p>` : ''}
                </div>
              </div>
              <div>
                ${cat.forums.map((f) => `
                  <div class="node-row" data-forum-id="${escapeHtml(f.id)}" data-forum-type="${escapeHtml(f.type)}" data-url="${escapeHtml(f.externalUrl || '')}" data-route-target="${escapeHtml(f.route || '')}">
                    <div class="node-icon">${nodeIconSvg(f.icon)}</div>
                    <div>
                      <div class="node-title">${escapeHtml(f.name)}</div>
                      <div class="node-desc">${escapeHtml(f.description)}</div>
                    </div>
                    <div class="node-stats">
                      ${f.type === 'forum'
                        ? `<div><strong>${f.threadsCount}</strong> Threads</div><div><strong>${f.messagesCount}</strong> Messages</div>`
                        : `<span style="color:var(--text-muted);font-size:11.5px;">${f.type === 'link' ? 'External Link' : 'Launch Page'}</span>`
                      }
                    </div>
                    <div class="node-latest">
                      ${f.latestThread
                        ? `<span class="node-latest-title">${escapeHtml(f.latestThread.title)}</span><span>${timeAgo(f.latestThread.updatedAt)} · ${escapeHtml(f.latestThread.authorUsername)}</span>`
                        : `<span>${f.type === 'forum' ? 'None' : '—'}</span>`
                      }
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>

        <!-- XenForo Right Sidebar -->
        <aside class="xf-sidebar">
          ${state.user ? `
            <div class="xf-block">
              <div class="xf-block-header"><h2>Your Whitelist</h2></div>
              <div class="xf-block-body">
                <div class="stat-list" style="margin-bottom:12px;">
                  <div class="stat-pair"><span>Status</span>${whitelistBadge(state.user.whitelist?.status)}</div>
                  <div class="stat-pair"><span>Roblox</span><strong>${state.user.roblox?.linked ? escapeHtml(state.user.roblox.username) : 'Not linked'}</strong></div>
                </div>
                <a href="#link-roblox" class="btn btn-primary btn-sm" style="width:100%;">
                  ${state.user.roblox?.linked ? 'View Link Status' : 'Link Roblox Account'}
                </a>
              </div>
            </div>
          ` : `
            <div class="xf-block">
              <div class="xf-block-header"><h2>Join TDW Network</h2></div>
              <div class="xf-block-body">
                <p style="font-size:12.5px;color:var(--text-secondary);margin:0 0 12px;">Have an invite code? Register to link your Roblox account and apply for whitelist access.</p>
                <div style="display:flex;gap:8px;">
                  <button type="button" class="btn btn-primary btn-sm" style="flex:1;" id="side-reg-btn">Register</button>
                  <button type="button" class="btn btn-ghost btn-sm" style="flex:1;" id="side-log-btn">Log in</button>
                </div>
              </div>
            </div>
          `}

          <div class="xf-block">
            <div class="xf-block-header"><h2>Members online</h2></div>
            <div class="xf-block-body">
              <div class="online-list">
                ${(stats.onlineMembers || []).map((m) => `<span class="role-${escapeHtml(m.role)}" style="font-weight:600;font-size:12.5px;">${escapeHtml(m.username)}</span>`).join('<span style="color:var(--text-muted)">,</span> ') || '<span class="online-meta">None right now</span>'}
              </div>
              <div class="online-meta">Total: ${(stats.onlineMembersCount || 0) + (stats.guestsCount || 0)} (members: ${stats.onlineMembersCount || 0}, guests: ${stats.guestsCount || 0})</div>
            </div>
          </div>

          <div class="xf-block">
            <div class="xf-block-header"><h2>Forum statistics</h2></div>
            <div class="xf-block-body">
              <div class="stat-list">
                <div class="stat-pair"><span>Threads</span><strong>${stats.threads || 0}</strong></div>
                <div class="stat-pair"><span>Messages</span><strong>${stats.messages || 0}</strong></div>
                <div class="stat-pair"><span>Members</span><strong>${stats.members || 0}</strong></div>
                <div class="stat-pair"><span>Whitelisted</span><strong>${stats.whitelisted || 0}</strong></div>
                <div class="stat-pair"><span>Latest member</span><strong>${escapeHtml(stats.latestMember?.username || '—')}</strong></div>
              </div>
            </div>
          </div>

          <div class="xf-block">
            <div class="xf-block-header"><h2>Share this page</h2></div>
            <div class="xf-block-body">
              <div class="share-grid">
                <button class="share-btn" data-share="copy" title="Copy link">🔗</button>
                <button class="share-btn" data-share="x" title="Share on X">𝕏</button>
                <button class="share-btn" data-share="reddit" title="Share on Reddit">R</button>
                <button class="share-btn" data-share="discord" title="Copy for Discord">D</button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  `;

  // Scroll chat to bottom
  const chatBox = document.getElementById('chatbox-messages');
  chatBox.scrollTop = chatBox.scrollHeight;

  document.getElementById('btn-new-thread').onclick = () => openNewThreadModal();
  const sideReg = document.getElementById('side-reg-btn');
  const sideLog = document.getElementById('side-log-btn');
  if (sideReg) sideReg.onclick = openRegisterModal;
  if (sideLog) sideLog.onclick = openLoginModal;

  document.querySelectorAll('.node-row').forEach((row) => {
    row.onclick = () => {
      const type = row.dataset.forumType;
      if (type === 'link' && row.dataset.url) {
        window.open(row.dataset.url, '_blank', 'noopener');
      } else if (type === 'route' && row.dataset.routeTarget) {
        navigate(row.dataset.routeTarget);
      } else {
        navigate(`forum/${row.dataset.forumId}`);
      }
    };
  });

  document.querySelectorAll('[data-share]').forEach((btn) => {
    btn.onclick = () => copyText(window.location.href, 'Forum link copied to clipboard!');
  });

  document.getElementById('chatbox-messages').addEventListener('click', async (e) => {
    const delBtn = e.target.closest('[data-del-chat]');
    if (delBtn) {
      e.preventDefault();
      if (!confirm('Delete this chat message?')) return;
      try {
        await api(`/api/admin/chat/${delBtn.dataset.delChat}`, { method: 'DELETE' });
        const updated = await api('/api/chat');
        chatBox.innerHTML = renderChatRows(updated.messages);
        toast('Message deleted.', 'info');
      } catch (err) { toast(err.message, 'error'); }
    }
  });

  document.getElementById('chatbox-form').onsubmit = async (e) => {
    e.preventDefault();
    if (!state.user) return openLoginModal();
    const input = document.getElementById('chatbox-input');
    const content = input.value.trim();
    if (!content) return;
    try {
      await api('/api/chat', { method: 'POST', body: JSON.stringify({ content }) });
      input.value = '';
      const updated = await api('/api/chat');
      chatBox.innerHTML = renderChatRows(updated.messages);
      chatBox.scrollTop = chatBox.scrollHeight;
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  state.chatTimer = setInterval(async () => {
    try {
      const updated = await api('/api/chat');
      const box = document.getElementById('chatbox-messages');
      if (box) {
        const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
        box.innerHTML = renderChatRows(updated.messages);
        if (atBottom) box.scrollTop = box.scrollHeight;
      }
    } catch {}
  }, 6000);
}

function renderChatRows(messages = []) {
  if (!messages.length) return '<div class="form-hint" style="padding:14px;">No chat messages yet. Say hello!</div>';
  const isStaff = state.user && (state.user.role === 'admin' || state.user.role === 'staff');
  return messages.map((m) => `
    <div class="chat-row">
      <a href="#profile/${encodeURIComponent(m.author?.id || '')}">${avatarHtml(m.author, 'avatar-sm')}</a>
      <div style="flex:1;min-width:0;">
        <div class="chat-meta">
          <a href="#profile/${encodeURIComponent(m.author?.id || '')}" class="chat-author user-link role-${escapeHtml(m.author?.role || 'member')}">${escapeHtml(m.author?.username || 'Unknown')}</a>
          <span class="chat-time">${timeAgo(m.createdAt)}</span>
        </div>
        <div class="chat-text">${escapeHtml(m.content)}</div>
      </div>
      ${isStaff ? `<button type="button" class="chat-del-btn" data-del-chat="${escapeHtml(m.id)}" title="Delete message">&times;</button>` : ''}
    </div>
  `).join('');
}

// ---- VIEW 3: FORUM CATEGORY (Thread List) ----

async function renderForumCategory(forumId) {
  const data = await api(`/api/forums/${encodeURIComponent(forumId)}/threads`);
  appEl.innerHTML = `
    <div class="container page-wrap">
      <div style="margin-bottom:10px;font-size:12.5px;color:var(--text-muted);">
        <a href="#forum" style="color:#7ea6ff;">Forums</a> › <span>${escapeHtml(data.forum.name)}</span>
      </div>
      <div class="forum-header-bar">
        <div>
          <h1 class="forum-title">${escapeHtml(data.forum.name)}</h1>
          <p class="forum-title-sub">${escapeHtml(data.forum.description)}</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="cat-new-thread">Post thread...</button>
      </div>

      <div class="xf-block">
        ${data.threads.length ? data.threads.map((t) => `
          <div class="thread-row" data-tid="${escapeHtml(t.id)}">
            <span class="avatar" style="background:${escapeHtml(t.author?.avatarColor || '#5b8def')}">${escapeHtml((t.author?.username || '?')[0])}</span>
            <div>
              <div class="thread-title">
                ${t.pinned ? '<span style="color:#fbbf24;margin-right:4px;" title="Pinned">📌</span>' : ''}
                ${t.prefix ? `<span class="thread-prefix" style="background:${escapeHtml(t.prefixColor)}">${escapeHtml(t.prefix)}</span>` : ''}
                ${escapeHtml(t.title)}
              </div>
              <div class="thread-meta">Started by <strong class="role-${escapeHtml(t.author?.role || 'member')}">${escapeHtml(t.author?.username || 'Unknown')}</strong> · ${timeAgo(t.createdAt)}</div>
            </div>
            <div class="node-stats">
              <div><strong>${t.repliesCount}</strong> Replies</div>
              <div><strong>${t.views}</strong> Views</div>
            </div>
            <div class="node-latest">
              <span class="node-latest-title">${timeAgo(t.lastPostAt)}</span>
              <span>by ${escapeHtml(t.lastPostBy?.username || 'Unknown')}</span>
            </div>
          </div>
        `).join('') : '<div style="padding:36px;text-align:center;color:var(--text-muted);">No threads in this forum yet. Be the first to post!</div>'}
      </div>
    </div>
  `;

  document.getElementById('cat-new-thread').onclick = () => openNewThreadModal(forumId);
  document.querySelectorAll('.thread-row').forEach((row) => {
    row.onclick = () => navigate(`thread/${row.dataset.tid}`);
  });
}

function openNewThreadModal(defaultForumId = 'general') {
  if (!state.user) {
    toast('Please log in to post a thread.', 'info');
    return openLoginModal();
  }
  const writableForums = state.categories.flatMap((c) => c.forums.filter((f) => f.type === 'forum'));
  openModal(`
    <h2 class="modal-title">Post New Thread</h2>
    <p class="modal-subtitle">Share news, guides, questions, or feedback with the TDW community.</p>
    <form id="new-thread-form">
      <div style="display:grid;grid-template-columns:1fr 140px;gap:10px;">
        <div class="form-group">
          <label class="form-label">Forum</label>
          <select class="form-control" name="forumId">
            ${writableForums.map((f) => `<option value="${escapeHtml(f.id)}" ${f.id === defaultForumId ? 'selected' : ''}>${escapeHtml(f.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Prefix</label>
          <select class="form-control" name="prefix">
            <option value="">None</option>
            <option value="Discussion">Discussion</option>
            <option value="Question">Question</option>
            <option value="Guide">Guide</option>
            <option value="Dev">Dev</option>
            <option value="Announcement">Announcement</option>
            <option value="Poll">Poll</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Thread Title</label>
        <input class="form-control" name="title" placeholder="Clear, descriptive title..." required minlength="4" maxlength="140" />
      </div>
      <div class="form-group">
        <label class="form-label">Content</label>
        <textarea class="form-control" name="content" placeholder="Write your post here... (supports **bold** and \`code\`)" required minlength="8"></textarea>
      </div>
      <button type="submit" class="btn btn-primary" style="width:100%;">Publish Thread</button>
    </form>
  `, true);

  document.getElementById('new-thread-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const data = await api('/api/threads', {
        method: 'POST',
        body: JSON.stringify({
          forumId: fd.get('forumId'),
          prefix: fd.get('prefix'),
          title: fd.get('title'),
          content: fd.get('content')
        })
      });
      closeModal();
      toast('Thread published!', 'success');
      navigate(`thread/${data.thread.id}`);
    } catch (err) {
      toast(err.message, 'error');
    }
  };
}

// ---- VIEW 4: THREAD DETAIL ----

async function renderThreadView(threadId) {
  const data = await api(`/api/threads/${encodeURIComponent(threadId)}`);
  const t = data.thread;
  const isStaff = state.user && (state.user.role === 'admin' || state.user.role === 'staff');

  appEl.innerHTML = `
    <div class="container page-wrap">
      <div style="margin-bottom:10px;font-size:12.5px;color:var(--text-muted);">
        <a href="#forum" style="color:#7ea6ff;">Forums</a> › <a href="#forum/${escapeHtml(t.forumId)}" style="color:#7ea6ff;">${escapeHtml(t.forumName)}</a>
      </div>
      <div class="forum-header-bar">
        <div>
          <h1 class="forum-title">
            ${t.prefix ? `<span class="thread-prefix" style="background:${escapeHtml(t.prefixColor)}">${escapeHtml(t.prefix)}</span>` : ''}
            ${escapeHtml(t.title)}
          </h1>
          <p class="forum-title-sub">${t.views} views · ${t.posts.length} post(s)</p>
        </div>
        ${isStaff ? `<button type="button" class="btn btn-danger btn-sm" id="del-thread-btn">Delete Thread</button>` : ''}
      </div>

      ${t.posts.map((p) => {
        const liked = state.user && (p.likes || []).includes(state.user.id);
        return `
          <article class="xf-post">
            <div class="post-author-col">
              <a href="#profile/${encodeURIComponent(p.author?.id || '')}">${avatarHtml(p.author, 'avatar-lg')}</a>
              <div>
                <a href="#profile/${encodeURIComponent(p.author?.id || '')}" class="post-author-name user-link role-${escapeHtml(p.author?.role || 'member')}">${escapeHtml(p.author?.username || 'Deleted')}</a>
                <div class="post-author-title">${escapeHtml(p.author?.title || 'Member')}</div>
              </div>
              ${roleBadge(p.author?.role || 'member')}
              ${whitelistBadge(p.author?.whitelist?.status || 'none')}
              ${(p.author?.groupBadges || []).slice(0, 2).map((gb) => `<span class="group-role-pill" style="color:${escapeHtml(gb.roleColor)}">${escapeHtml(gb.roleName)}</span>`).join('')}
              <div class="post-author-stats">
                <span>Messages: ${p.author?.messagesCount || 0}</span>
                <span>Reactions: ${p.author?.reactionsReceived || 0}</span>
                ${p.author?.roblox?.linked ? `<span style="color:#7ea6ff;">RBLX: ${escapeHtml(p.author.roblox.username)}</span>` : ''}
              </div>
            </div>
            <div class="post-body-col">
              <div class="post-body-meta">${new Date(p.createdAt).toLocaleString()}</div>
              <div class="post-content">${formatPostText(p.content)}</div>
              <div class="post-actions">
                <button type="button" class="btn btn-sm ${liked ? 'btn-primary' : 'btn-ghost'}" data-like-post="${escapeHtml(p.id)}">
                  ▲ Like (${p.likesCount || 0})
                </button>
              </div>
            </div>
          </article>
        `;
      }).join('')}

      <div class="xf-block" style="margin-top:18px;">
        <div class="xf-block-header"><h2>Post a Reply</h2></div>
        <div style="padding:16px;">
          ${state.user ? `
            <form id="reply-form">
              <div class="form-group">
                <textarea class="form-control" name="content" placeholder="Write your reply..." required></textarea>
              </div>
              <button type="submit" class="btn btn-primary">Post Reply</button>
            </form>
          ` : `
            <p class="form-hint" style="margin:0;">Please <a href="#" id="reply-login" style="color:#7ea6ff;font-weight:600;">log in</a> or <a href="#" id="reply-reg" style="color:#7ea6ff;font-weight:600;">register with an invite</a> to reply.</p>
          `}
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll('[data-like-post]').forEach((btn) => {
    btn.onclick = async () => {
      if (!state.user) return openLoginModal();
      try {
        const res = await api(`/api/threads/${threadId}/posts/${btn.dataset.likePost}/like`, { method: 'POST' });
        btn.classList.toggle('btn-primary', res.liked);
        btn.classList.toggle('btn-ghost', !res.liked);
        btn.textContent = `▲ Like (${res.likesCount})`;
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });

  const delBtn = document.getElementById('del-thread-btn');
  if (delBtn) {
    delBtn.onclick = async () => {
      if (!confirm('Delete this thread permanently?')) return;
      await api(`/api/admin/threads/${threadId}`, { method: 'DELETE' });
      toast('Thread deleted.', 'success');
      navigate(`forum/${t.forumId}`);
    };
  }

  const replyForm = document.getElementById('reply-form');
  if (replyForm) {
    replyForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api(`/api/threads/${threadId}/replies`, {
          method: 'POST',
          body: JSON.stringify({ content: fd.get('content') })
        });
        toast('Reply posted!', 'success');
        await renderThreadView(threadId);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
  const rl = document.getElementById('reply-login');
  const rr = document.getElementById('reply-reg');
  if (rl) rl.onclick = (e) => { e.preventDefault(); openLoginModal(); };
  if (rr) rr.onclick = (e) => { e.preventDefault(); openRegisterModal(); };
}

// ---- VIEW 5: LINK ROBLOX ACCOUNT ----

function renderLinkRoblox() {
  if (!state.user) {
    appEl.innerHTML = `
      <div class="container page-wrap" style="max-width:640px;">
        <div class="xf-block" style="padding:36px;text-align:center;">
          <h2 style="margin-top:0;">Link Your Roblox Account</h2>
          <p style="color:var(--text-secondary);">You must register with an invite code and log in before linking your Roblox account for game whitelist verification.</p>
          <div style="display:flex;gap:10px;justify-content:center;margin-top:20px;">
            <button class="btn btn-primary" id="link-reg-btn">Register with Invite</button>
            <button class="btn btn-ghost" id="link-log-btn">Log in</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('link-reg-btn').onclick = openRegisterModal;
    document.getElementById('link-log-btn').onclick = openLoginModal;
    return;
  }

  const u = state.user;
  const pendingCode = u.roblox?.verifyCode;
  const wl = u.whitelist?.status || 'none';

  appEl.innerHTML = `
    <div class="container page-wrap" style="max-width:780px;">
      <div class="forum-header-bar">
        <div>
          <h1 class="forum-title">Link Roblox Account</h1>
          <p class="forum-title-sub">Connect your Roblox profile to your TDW forum account to qualify for game whitelist access.</p>
        </div>
        ${whitelistBadge(wl)}
      </div>

      <div class="register-steps-bar" style="margin-bottom:20px;">
        <div class="reg-step-pill active">1. Invite Used ✓</div>
        <div class="reg-step-pill active">2. Forum Account ✓</div>
        <div class="reg-step-pill ${u.roblox?.linked ? 'active' : ''}">3. Link Roblox ${u.roblox?.linked ? '✓' : ''}</div>
        <div class="reg-step-pill ${wl === 'whitelisted' ? 'active' : ''}">4. Whitelisted ${wl === 'whitelisted' ? '✓' : ''}</div>
      </div>

      <div class="xf-block">
        <div class="xf-block-header"><h2>Current Account Status</h2></div>
        <div style="padding:20px;">
          <div class="stat-list" style="margin-bottom:16px;">
            <div class="stat-pair"><span>Forum Username</span><strong>${escapeHtml(u.username)}</strong></div>
            <div class="stat-pair"><span>Roblox Linked</span><strong>${u.roblox?.linked ? `Yes — ${escapeHtml(u.roblox.username)} (ID: ${escapeHtml(u.roblox.userId)})` : 'Not linked yet'}</strong></div>
            <div class="stat-pair"><span>Whitelist Status</span>${whitelistBadge(wl)}</div>
            <div class="stat-pair"><span>Status Note</span><span style="color:var(--text-secondary);">${escapeHtml(u.whitelist?.reason || '—')}</span></div>
          </div>

          ${u.roblox?.linked ? `
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <a href="#game-link" class="btn btn-primary">Go to Game Launch Page</a>
              <button type="button" class="btn btn-danger btn-sm" id="btn-unlink-rblx">Unlink Account</button>
            </div>
          ` : ''}
        </div>
      </div>

      ${!u.roblox?.linked ? `
        <div class="xf-block">
          <div class="xf-block-header"><h2>${pendingCode ? 'Step 2: Verify Ownership' : 'Step 1: Enter Your Roblox Username'}</h2></div>
          <div style="padding:20px;">
            ${!pendingCode ? `
              <form id="start-link-form">
                <div class="form-group">
                  <label class="form-label">Roblox Username</label>
                  <input class="form-control" name="robloxUsername" placeholder="Enter your exact Roblox username" required minlength="3" maxlength="20" />
                  <div class="form-hint">We will look up your Roblox User ID automatically and generate a verification code.</div>
                </div>
                <button type="submit" class="btn btn-primary">Generate Verification Code</button>
              </form>
            ` : `
              <div style="display:flex;align-items:center;gap:14px;padding:14px;background:#101217;border:1px solid var(--border);border-radius:9px;margin-bottom:16px;">
                ${u.roblox.pendingAvatarUrl
                  ? `<img src="${escapeHtml(u.roblox.pendingAvatarUrl)}" alt="${escapeHtml(u.roblox.pendingUsername)}" style="width:58px;height:58px;border-radius:10px;background:#1a1d24;border:1px solid var(--border-strong);object-fit:cover;" />`
                  : `<div class="avatar avatar-lg" style="background:#3b4458;">${escapeHtml((u.roblox.pendingUsername || '?')[0])}</div>`}
                <div style="flex:1;min-width:0;">
                  <div style="font-size:16px;font-weight:700;color:#fff;">
                    ${escapeHtml(u.roblox.pendingDisplayName || u.roblox.pendingUsername)}
                    <span style="font-size:12.5px;color:var(--text-muted);font-weight:500;">@${escapeHtml(u.roblox.pendingUsername)}</span>
                  </div>
                  <div style="font-size:12.5px;color:var(--text-secondary);margin-top:2px;">
                    Real Roblox User ID: <code>${escapeHtml(u.roblox.pendingUserId)}</code>
                    · <a href="https://www.roblox.com/users/${encodeURIComponent(u.roblox.pendingUserId)}/profile" target="_blank" rel="noopener" style="color:#7ea6ff;">Open Profile ↗</a>
                  </div>
                </div>
              </div>

              <label class="form-label">Verification Code (enter inside the Roblox game or Bio):</label>
              <div style="display:flex;gap:10px;align-items:center;margin-bottom:14px;">
                <div class="code-box" style="flex:1;font-size:16px;font-weight:700;letter-spacing:0.06em;">${escapeHtml(pendingCode)}</div>
                <button type="button" class="btn btn-ghost" id="copy-verify-code">Copy</button>
              </div>
              <div style="padding:10px 13px;border-radius:7px;background:rgba(245,158,11,0.09);border:1px solid rgba(245,158,11,0.28);color:#fde68a;font-size:12.5px;margin-bottom:16px;">
                <strong>Heads-up about Roblox Bios:</strong> Roblox removed the public <code>description</code> field from <code>users.roblox.com/v1/users/{id}</code> for privacy compliance. For automatic verification, players should enter this code <strong>in-game</strong> (calls <code>POST /api/roblox/verify</code>) or set <code>ROBLOX_OPEN_CLOUD_KEY</code> on the server.
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <button type="button" class="btn btn-success" id="btn-verify-demo">Confirm Link &amp; Send to Whitelist Queue</button>
                <button type="button" class="btn btn-primary" id="btn-verify-bio">Check Bio (Open Cloud / API)</button>
                <button type="button" class="btn btn-ghost" id="btn-restart-link">Change Username</button>
              </div>
              <p class="form-hint" style="margin-top:12px;">
                Once linked, your account enters the <strong>Admin Panel Whitelist Queue</strong> (or auto-whitelists if enabled by Admin).
              </p>
            `}
          </div>
        </div>
      ` : ''}
    </div>
  `;

  const unlinkBtn = document.getElementById('btn-unlink-rblx');
  if (unlinkBtn) {
    unlinkBtn.onclick = async () => {
      if (!confirm('Unlink your Roblox account? This will remove your whitelist status until re-linked.')) return;
      const res = await api('/api/roblox-link/unlink', { method: 'POST' });
      state.user = res.user;
      toast('Roblox account unlinked.', 'info');
      renderLinkRoblox();
      updateHeader();
    };
  }

  const startForm = document.getElementById('start-link-form');
  if (startForm) {
    startForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api('/api/roblox-link/start', {
          method: 'POST',
          body: JSON.stringify({ robloxUsername: fd.get('robloxUsername') })
        });
        await bootstrap();
        renderLinkRoblox();
        toast('Verification code generated!', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }

  const copyBtn = document.getElementById('copy-verify-code');
  if (copyBtn) copyBtn.onclick = () => copyText(pendingCode, 'Verification code copied!');

  const verifyBio = document.getElementById('btn-verify-bio');
  if (verifyBio) {
    verifyBio.onclick = async () => {
      try {
        const res = await api('/api/roblox-link/verify', { method: 'POST', body: JSON.stringify({ confirmOwnership: false }) });
        state.user = res.user;
        toast(`Linked! Whitelist status: ${res.whitelistStatus}`, 'success');
        await bootstrap();
        renderLinkRoblox();
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }

  const verifyDemo = document.getElementById('btn-verify-demo');
  if (verifyDemo) {
    verifyDemo.onclick = async () => {
      try {
        const res = await api('/api/roblox-link/verify', { method: 'POST', body: JSON.stringify({ confirmOwnership: true }) });
        state.user = res.user;
        toast(`Roblox account linked! Whitelist status: ${res.whitelistStatus}`, 'success');
        await bootstrap();
        renderLinkRoblox();
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }

  const restartBtn = document.getElementById('btn-restart-link');
  if (restartBtn) {
    restartBtn.onclick = async () => {
      await api('/api/roblox-link/unlink', { method: 'POST' });
      await bootstrap();
      renderLinkRoblox();
    };
  }
}

// ---- VIEW 6: GAME LINK ----

function renderGameLink() {
  const wl = state.user?.whitelist?.status;
  const canLaunch = wl === 'whitelisted';

  appEl.innerHTML = `
    <div class="container page-wrap" style="max-width:780px;">
      <div class="xf-block" style="overflow:hidden;">
        <div style="height:210px;background:linear-gradient(180deg,transparent,rgba(15,17,22,0.96)),url('/images/slide-1.jpg') center/cover;display:flex;align-items:flex-end;padding:24px;">
          <div>
            <h1 class="forum-title" style="font-size:28px;">TDW Network — Roblox Game</h1>
            <p style="margin:4px 0 0;color:var(--text-secondary);">Direct launch link &amp; live whitelist gate check</p>
          </div>
        </div>
        <div style="padding:24px;">
          <div class="stat-list" style="margin-bottom:20px;">
            <div class="stat-pair"><span>Place ID</span><code>${escapeHtml(state.settings.placeId || '0000000000')}</code></div>
            <div class="stat-pair"><span>Server Status</span><strong style="color:${state.stats.gameOnline ? '#4ade80' : '#a1a7b5'}">${state.stats.gameOnline ? `Online (${state.stats.livePlayers} playing)` : 'Standby / API Ready'}</strong></div>
            <div class="stat-pair"><span>Your Access</span>${state.user ? whitelistBadge(wl) : '<span class="badge badge-none">Not Logged In</span>'}</div>
          </div>

          ${canLaunch
            ? `<a href="${escapeHtml(state.settings.gameUrl || '#')}" target="_blank" rel="noopener" class="btn btn-primary btn-lg">Launch Roblox Game →</a>`
            : state.user
              ? `<p style="color:var(--text-secondary);margin-top:0;">Your account is currently <strong>${escapeHtml(wl || 'unlinked')}</strong>. Complete Roblox linking and wait for staff approval in the Admin Panel to unlock direct play.</p>
                 <a href="#link-roblox" class="btn btn-primary">Go to Link Roblox</a>`
              : `<p style="color:var(--text-secondary);margin-top:0;">Register with an invite code and link your Roblox account to get whitelisted.</p>
                 <button class="btn btn-primary" id="gl-reg-btn">Register with Invite</button>`
          }
        </div>
      </div>
    </div>
  `;

  const glReg = document.getElementById('gl-reg-btn');
  if (glReg) glReg.onclick = openRegisterModal;
}

// ---- VIEW 7: WHAT'S NEW, MEMBERS, GROUPS, FAQ ----

async function renderWhatsNew() {
  const data = await api('/api/threads/recent');
  appEl.innerHTML = `
    <div class="container page-wrap">
      <div class="forum-header-bar">
        <div>
          <h1 class="forum-title">What's new</h1>
          <p class="forum-title-sub">Latest threads and replies across TDW Network</p>
        </div>
        <button class="btn btn-primary btn-sm" id="wn-post-btn">Post thread...</button>
      </div>
      <div class="xf-block">
        ${data.threads.map((t) => `
          <div class="thread-row" data-tid="${escapeHtml(t.id)}">
            <span class="avatar" style="background:${escapeHtml(t.author?.avatarColor || '#5b8def')}">${escapeHtml((t.author?.username || '?')[0])}</span>
            <div>
              <div class="thread-title">
                ${t.prefix ? `<span class="thread-prefix" style="background:${escapeHtml(t.prefixColor)}">${escapeHtml(t.prefix)}</span>` : ''}
                ${escapeHtml(t.title)}
              </div>
              <div class="thread-meta">${escapeHtml(t.forumName)} · Started by ${escapeHtml(t.author?.username || 'Unknown')}</div>
            </div>
            <div class="node-stats">
              <div><strong>${t.repliesCount}</strong> Replies</div>
              <div><strong>${t.views}</strong> Views</div>
            </div>
            <div class="node-latest"><span class="node-latest-title">${timeAgo(t.updatedAt)}</span></div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
  document.getElementById('wn-post-btn').onclick = () => openNewThreadModal();
  document.querySelectorAll('.thread-row').forEach((r) => {
    r.onclick = () => navigate(`thread/${r.dataset.tid}`);
  });
}

async function renderMembers() {
  const loadList = async (filter = 'all', q = '') => {
    const data = await api(`/api/members?filter=${encodeURIComponent(filter)}&q=${encodeURIComponent(q)}`);
    document.getElementById('members-grid').innerHTML = data.members.map((m) => `
      <a href="#profile/${encodeURIComponent(m.id)}" class="member-card">
        ${avatarHtml(m, 'avatar-lg')}
        <div style="min-width:0;flex:1;">
          <div style="font-weight:700;" class="role-${escapeHtml(m.role)}">${escapeHtml(m.username)}</div>
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">${escapeHtml(m.title || 'Member')}</div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            ${roleBadge(m.role)}
            ${whitelistBadge(m.whitelist?.status)}
            ${(m.groupBadges || []).slice(0, 2).map((gb) => `<span class="group-role-pill" style="color:${escapeHtml(gb.roleColor)}">${escapeHtml(gb.roleName)}</span>`).join('')}
          </div>
        </div>
      </a>
    `).join('') || '<p class="form-hint">No members match that filter.</p>';
  };

  appEl.innerHTML = `
    <div class="container page-wrap">
      <div class="forum-header-bar">
        <div>
          <h1 class="forum-title">Members</h1>
          <p class="forum-title-sub">Registered TDW Network community members</p>
        </div>
        <input class="form-control" id="members-search" placeholder="Search members..." style="width:240px;" />
      </div>
      <div class="filter-tabs">
        <button class="filter-tab active" data-mf="all">All</button>
        <button class="filter-tab" data-mf="staff">Staff &amp; Admin</button>
        <button class="filter-tab" data-mf="whitelisted">Whitelisted</button>
        <button class="filter-tab" data-mf="blacklisted">Blacklisted</button>
      </div>
      <div class="members-grid" id="members-grid"></div>
    </div>
  `;

  let currentFilter = 'all';
  await loadList();
  document.querySelectorAll('[data-mf]').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('[data-mf]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.mf;
      loadList(currentFilter, document.getElementById('members-search').value.trim());
    };
  });
  document.getElementById('members-search').oninput = (e) => loadList(currentFilter, e.target.value.trim());
}

async function renderGroups() {
  const isStaff = state.user && (state.user.role === 'admin' || state.user.role === 'staff');
  const data = await api('/api/groups');
  const groups = data.groups || [];

  appEl.innerHTML = `
    <div class="container page-wrap">
      <div class="forum-header-bar">
        <div>
          <h1 class="forum-title">Groups</h1>
          <p class="forum-title-sub">Official divisions &amp; social groups synced with in-game uniforms and overhead ranks</p>
        </div>
        ${isStaff ? '<button type="button" class="btn btn-primary btn-sm" id="btn-create-group">+ Create Group</button>' : ''}
      </div>

      <div class="group-cards-grid">
        ${groups.map((g) => `
          <article class="group-card" data-gid="${escapeHtml(g.id)}">
            <div class="group-card-banner" style="background-image:${g.bannerUrl ? `url('${escapeHtml(g.bannerUrl)}')` : `linear-gradient(135deg, ${escapeHtml(g.accentColor)}44, #14161b)`};"></div>
            <div class="group-card-body">
              <div class="group-card-pfp" style="background:${escapeHtml(g.accentColor)};">
                ${g.avatarUrl ? `<img src="${escapeHtml(g.avatarUrl)}" alt="${escapeHtml(g.name)}" />` : escapeHtml((g.name || 'G')[0])}
              </div>
              <div class="group-card-title">${escapeHtml(g.name)}</div>
              <p class="group-card-tagline">${escapeHtml(g.tagline || g.description || 'Community group')}</p>
              <div class="group-card-meta">
                <span>${escapeHtml(g.category)} · ${g.membersCount} member(s)</span>
                <span class="badge ${g.privacy === 'public' ? 'badge-whitelisted' : g.privacy === 'invite' ? 'badge-blacklisted' : 'badge-pending'}">
                  ${g.privacy === 'public' ? 'Public' : g.privacy === 'invite' ? 'Invite Only' : 'Request'}
                </span>
              </div>
            </div>
          </article>
        `).join('') || '<div class="xf-block" style="padding:36px;text-align:center;color:var(--text-muted);grid-column:1/-1;">No groups created yet.</div>'}
      </div>
    </div>
  `;

  document.querySelectorAll('.group-card').forEach((card) => {
    card.onclick = () => navigate(`groups/${card.dataset.gid}`);
  });

  const createBtn = document.getElementById('btn-create-group');
  if (createBtn) createBtn.onclick = () => openGroupEditorModal(null);
}

function openGroupEditorModal(group = null) {
  const isEdit = Boolean(group);
  openModal(`
    <h2 class="modal-title">${isEdit ? 'Edit Group' : 'Create New Group'}</h2>
    <p class="modal-subtitle">Only Admins and Staff can create or modify groups, PFPs, banners, and Roblox mappings.</p>
    <form id="group-editor-form">
      <div style="display:grid;grid-template-columns:1fr 140px;gap:10px;">
        <div class="form-group">
          <label class="form-label">Group Name</label>
          <input class="form-control" name="name" value="${escapeHtml(group?.name || '')}" required placeholder="e.g. Assembly Guard" />
        </div>
        <div class="form-group">
          <label class="form-label">Privacy</label>
          <select class="form-control" name="privacy">
            <option value="public" ${group?.privacy === 'public' ? 'selected' : ''}>Public Group</option>
            <option value="request" ${(!group || group?.privacy === 'request') ? 'selected' : ''}>Request to Join</option>
            <option value="invite" ${group?.privacy === 'invite' ? 'selected' : ''}>Invite Only</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Short Tagline / Subtitle</label>
        <input class="form-control" name="tagline" value="${escapeHtml(group?.tagline || '')}" placeholder="Shown right under the group title" />
      </div>
      <div class="form-group">
        <label class="form-label">About Description</label>
        <textarea class="form-control" name="description" style="min-height:80px;">${escapeHtml(group?.description || '')}</textarea>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div class="form-group">
          <label class="form-label">Category</label>
          <input class="form-control" name="category" value="${escapeHtml(group?.category || 'Factions')}" />
        </div>
        <div class="form-group">
          <label class="form-label">Language</label>
          <input class="form-control" name="language" value="${escapeHtml(group?.language || 'English (US)')}" />
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div class="form-group">
          <label class="form-label">PFP / Icon Image URL</label>
          <input class="form-control" name="avatarUrl" value="${escapeHtml(group?.avatarUrl || '')}" placeholder="https://... or /images/slide-1.jpg" />
        </div>
        <div class="form-group">
          <label class="form-label">Banner Image URL</label>
          <input class="form-control" name="bannerUrl" value="${escapeHtml(group?.bannerUrl || '')}" placeholder="https://... or /images/slide-4.jpg" />
        </div>
      </div>
      <div style="padding:12px;border-radius:8px;background:#101217;border:1px solid var(--border);margin-bottom:14px;">
        <div style="font-size:12px;font-weight:700;color:#93c5fd;margin-bottom:8px;">Roblox Uniform &amp; Overhead Mapping (Optional)</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div>
            <label class="form-label" style="font-size:11.5px;">Uniform/Overhead Folder Name</label>
            <input class="form-control" name="robloxDivisionName" value="${escapeHtml(group?.robloxDivisionName || '')}" placeholder="Matches ServerStorage.TDWStorage.Uniforms" />
          </div>
          <div>
            <label class="form-label" style="font-size:11.5px;">Uniform Set Folder Name</label>
            <input class="form-control" name="robloxUniformSet" value="${escapeHtml(group?.robloxUniformSet || '')}" placeholder="e.g. Feldgrau, Brown, Heer" />
          </div>
        </div>
      </div>
      <div style="display:flex;gap:8px;">
        <button type="submit" class="btn btn-primary" style="flex:1;">${isEdit ? 'Save Changes' : 'Create Group'}</button>
        ${isEdit ? '<button type="button" class="btn btn-danger" id="btn-delete-group">Delete</button>' : ''}
      </div>
    </form>
  `, true);

  document.getElementById('group-editor-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = Object.fromEntries(fd.entries());
    try {
      if (isEdit) {
        await api(`/api/groups/${group.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        closeModal();
        toast('Group updated!', 'success');
        await renderGroupDetail(group.id);
      } else {
        const res = await api('/api/groups', { method: 'POST', body: JSON.stringify(payload) });
        closeModal();
        toast('Group created!', 'success');
        navigate(`groups/${res.group.id}`);
      }
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const delBtn = document.getElementById('btn-delete-group');
  if (delBtn) {
    delBtn.onclick = async () => {
      if (!confirm(`Delete group "${group.name}" permanently?`)) return;
      await api(`/api/groups/${group.id}`, { method: 'DELETE' });
      closeModal();
      toast('Group deleted.', 'info');
      navigate('groups');
    };
  }
}

function openGroupRolesModal(group) {
  const renderModal = async () => {
    const fresh = (await api(`/api/groups/${group.id}`)).group;
    openModal(`
      <h2 class="modal-title">Manage Roles — ${escapeHtml(fresh.name)}</h2>
      <p class="modal-subtitle">Custom roles appear on forum profiles and are pushed into Roblox <code>player.Roles</code> for UniformHandler &amp; Overhead.</p>
      <div style="margin-bottom:16px;">
        ${(fresh.roles || []).map((r) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid var(--border);border-radius:7px;margin-bottom:6px;background:#101217;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="group-role-pill" style="color:${escapeHtml(r.color)}">${escapeHtml(r.name)}</span>
              <span style="font-size:11.5px;color:var(--text-muted);">Roblox Rank Key: <code>${escapeHtml(r.robloxRankKey || 'none')}</code></span>
            </div>
            <button type="button" class="btn btn-danger btn-sm" data-del-role="${escapeHtml(r.id)}">Remove</button>
          </div>
        `).join('')}
      </div>
      <form id="add-role-form" style="border-top:1px solid var(--border);padding-top:14px;">
        <div style="display:grid;grid-template-columns:1fr 90px;gap:8px;">
          <div class="form-group">
            <label class="form-label">New Role Name</label>
            <input class="form-control" name="name" placeholder="e.g. Sergeant, Officer" required />
          </div>
          <div class="form-group">
            <label class="form-label">Color</label>
            <input class="form-control" type="color" name="color" value="#3b82f6" style="padding:4px;height:40px;" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Roblox Rank Folder Name (Optional)</label>
          <input class="form-control" name="robloxRankKey" placeholder="Exact rank folder name inside ServerStorage.TDWStorage.Uniforms" />
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;">+ Add Role</button>
      </form>
    `, true);

    document.querySelectorAll('[data-del-role]').forEach((b) => {
      b.onclick = async () => {
        try {
          await api(`/api/groups/${fresh.id}/roles/${b.dataset.delRole}`, { method: 'DELETE' });
          toast('Role removed.', 'info');
          renderModal();
        } catch (err) { toast(err.message, 'error'); }
      };
    });

    document.getElementById('add-role-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api(`/api/groups/${fresh.id}/roles`, {
          method: 'POST',
          body: JSON.stringify({
            name: fd.get('name'),
            color: fd.get('color'),
            robloxRankKey: fd.get('robloxRankKey')
          })
        });
        toast('Role added!', 'success');
        renderModal();
      } catch (err) { toast(err.message, 'error'); }
    };
  };
  renderModal();
}

async function renderGroupDetail(groupId, activeTab = 'feed') {
  const isStaff = state.user && (state.user.role === 'admin' || state.user.role === 'staff');
  const data = await api(`/api/groups/${encodeURIComponent(groupId)}`);
  const g = data.group;
  const shareUrl = `${window.location.origin}/#groups/${g.id}`;
  const bbCode = `[GROUP=${g.id}][/GROUP]`;

  const joinBtnHtml = (() => {
    if (!state.user) return '<button type="button" class="btn btn-primary btn-sm" id="grp-login-btn">Log in to join</button>';
    if (g.myStatus === 'approved') return '<button type="button" class="btn btn-ghost btn-sm" id="grp-leave-btn">Leave group</button>';
    if (g.myStatus === 'pending') return '<button type="button" class="btn btn-warning btn-sm" id="grp-leave-btn">↺ Cancel requesting</button>';
    if (g.privacy === 'invite' && !isStaff) return '<span class="badge badge-blacklisted">Invite Only</span>';
    return `<button type="button" class="btn btn-primary btn-sm" id="grp-join-btn">${g.privacy === 'public' ? 'Join group' : 'Request to join'}</button>`;
  })();

  const renderTabBody = () => {
    if (activeTab === 'about') {
      return `
        <div class="xf-block">
          <div class="xf-block-header"><h2>About ${escapeHtml(g.name)}</h2></div>
          <div style="padding:18px;">
            <p style="margin-top:0;color:var(--text-secondary);white-space:pre-wrap;">${escapeHtml(g.description || 'No description provided yet.')}</p>
            <div style="margin-top:16px;padding:12px 14px;background:#101217;border:1px solid var(--border);border-radius:8px;font-size:12.5px;">
              <div style="font-weight:700;color:#93c5fd;margin-bottom:6px;">Roblox Integration Mapping</div>
              <div class="stat-list">
                <div class="stat-pair"><span>Division / Overhead Folder</span><code>${escapeHtml(g.robloxDivisionName || 'Not mapped')}</code></div>
                <div class="stat-pair"><span>Uniform Set Folder</span><code>${escapeHtml(g.robloxUniformSet || 'Not mapped')}</code></div>
                <div class="stat-pair"><span>Roles Synced</span><strong>${(g.roles || []).length} role(s)</strong></div>
              </div>
            </div>
          </div>
        </div>`;
    }

    if (activeTab === 'feed') {
      return `
        ${state.user ? `
          <div class="xf-block">
            <form id="grp-post-form" style="padding:12px 14px;display:flex;gap:8px;">
              <input class="chatbox-input" name="content" placeholder="Post an update to the group news feed..." required />
              <button type="submit" class="btn btn-primary btn-sm">Post</button>
            </form>
          </div>` : ''}
        <div class="xf-block">
          ${(g.posts || []).length ? g.posts.map((p) => `
            <div style="padding:14px 16px;border-bottom:1px solid rgba(255,255,255,0.045);">
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
                <span class="avatar avatar-sm" style="background:${escapeHtml(p.author?.avatarColor || '#4c7ef3')}">${escapeHtml((p.author?.username || '?')[0])}</span>
                <strong class="role-${escapeHtml(p.author?.role || 'member')}">${escapeHtml(p.author?.username || 'Unknown')}</strong>
                <span style="font-size:11.5px;color:var(--text-muted);">${timeAgo(p.createdAt)}</span>
              </div>
              <div style="color:#e2e6ef;white-space:pre-wrap;">${escapeHtml(p.content)}</div>
            </div>
          `).join('') : '<div style="padding:28px;color:var(--text-muted);text-align:center;">There are no posts to display.</div>'}
        </div>`;
    }

    if (activeTab === 'discussions') {
      return `
        <div class="xf-block">
          <div class="xf-block-header">
            <h2>Discussions</h2>
            ${state.user ? '<button type="button" class="btn btn-primary btn-sm" id="grp-new-disc">+ Start Discussion</button>' : ''}
          </div>
          ${(g.discussions || []).length ? g.discussions.map((d) => `
            <div style="padding:13px 16px;border-bottom:1px solid rgba(255,255,255,0.045);">
              <div style="font-weight:700;font-size:14.5px;margin-bottom:4px;">${escapeHtml(d.title)}</div>
              <div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">By ${escapeHtml(d.author?.username || 'Unknown')} · ${timeAgo(d.createdAt)}</div>
              <div style="font-size:13px;color:var(--text-secondary);">${escapeHtml(d.content)}</div>
            </div>
          `).join('') : '<div style="padding:28px;color:var(--text-muted);text-align:center;">No discussions yet.</div>'}
        </div>`;
    }

    if (activeTab === 'members') {
      const sorted = (g.members || []).slice().sort((a, b) => (a.status === 'pending' ? -1 : 1));
      return `
        <div class="xf-block">
          <div class="xf-block-header">
            <h2>Members (${g.membersCount})</h2>
            ${isStaff ? '<button type="button" class="btn btn-ghost btn-sm" id="grp-roles-inline">Manage Roles</button>' : ''}
          </div>
          <div class="data-table-wrap">
            <table class="data-table">
              <thead><tr><th>Member</th><th>Group Role</th><th>Status</th>${isStaff ? '<th>Actions</th>' : ''}</tr></thead>
              <tbody>
                ${sorted.map((m) => `
                  <tr>
                    <td>
                      <div style="display:flex;align-items:center;gap:8px;">
                        <span class="avatar avatar-sm" style="background:${escapeHtml(m.user?.avatarColor || '#4c7ef3')}">${escapeHtml((m.user?.username || '?')[0])}</span>
                        <div>
                          <strong class="role-${escapeHtml(m.user?.role || 'member')}">${escapeHtml(m.user?.username || 'Unknown')}</strong>
                          ${m.user?.roblox?.linked ? `<div style="font-size:11px;color:var(--text-muted);">RBLX: ${escapeHtml(m.user.roblox.username)}</div>` : ''}
                        </div>
                      </div>
                    </td>
                    <td>
                      ${isStaff
                        ? `<select class="form-control" style="padding:4px 8px;font-size:12px;width:auto;" data-role-select="${escapeHtml(m.userId)}">
                             ${(g.roles || []).map((r) => `<option value="${escapeHtml(r.id)}" ${r.id === m.roleId ? 'selected' : ''}>${escapeHtml(r.name)}</option>`).join('')}
                           </select>`
                        : `<span class="group-role-pill" style="color:${escapeHtml(m.roleColor)}">${escapeHtml(m.roleName)}</span>`}
                    </td>
                    <td>${m.status === 'pending' ? '<span class="badge badge-pending">Pending</span>' : '<span class="badge badge-whitelisted">Member</span>'}</td>
                    ${isStaff ? `
                      <td>
                        <div style="display:flex;gap:5px;">
                          ${m.status === 'pending' ? `<button class="btn btn-success btn-sm" data-gm-approve="${escapeHtml(m.userId)}">Approve</button>` : ''}
                          <button class="btn btn-danger btn-sm" data-gm-kick="${escapeHtml(m.userId)}">Remove</button>
                        </div>
                      </td>` : ''}
                  </tr>
                `).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:20px;">No members yet.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    if (activeTab === 'events') {
      return `
        <div class="xf-block">
          <div class="xf-block-header">
            <h2>Upcoming Events</h2>
            ${isStaff ? '<button type="button" class="btn btn-primary btn-sm" id="grp-add-event">+ Add Event</button>' : ''}
          </div>
          ${(g.events || []).length ? g.events.map((ev) => `
            <div style="padding:14px 16px;border-bottom:1px solid rgba(255,255,255,0.045);">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong>${escapeHtml(ev.title)}</strong>
                <span class="badge badge-member">${escapeHtml(ev.date)}</span>
              </div>
              <p style="margin:6px 0 0;color:var(--text-secondary);font-size:13px;">${escapeHtml(ev.description || '')}</p>
            </div>
          `).join('') : '<div style="padding:28px;color:var(--text-muted);text-align:center;">No events scheduled.</div>'}
        </div>`;
    }

    return `
      <div class="xf-block">
        <div class="xf-block-header">
          <h2>Resources</h2>
          ${isStaff ? '<button type="button" class="btn btn-primary btn-sm" id="grp-add-res">+ Add Resource</button>' : ''}
        </div>
        ${(g.resources || []).length ? g.resources.map((r) => `
          <div style="padding:14px 16px;border-bottom:1px solid rgba(255,255,255,0.045);display:flex;justify-content:space-between;align-items:center;gap:12px;">
            <div>
              <strong>${escapeHtml(r.title)}</strong>
              <div style="font-size:12.5px;color:var(--text-secondary);">${escapeHtml(r.description || '')}</div>
            </div>
            <a href="${escapeHtml(r.url)}" target="_blank" rel="noopener" class="btn btn-ghost btn-sm">Open ↗</a>
          </div>
        `).join('') : '<div style="padding:28px;color:var(--text-muted);text-align:center;">No resources uploaded yet.</div>'}
      </div>`;
  };

  appEl.innerHTML = `
    <div class="container page-wrap">
      <div style="margin-bottom:8px;font-size:12.5px;color:var(--text-muted);">
        <a href="#home" style="color:#7ea6ff;">Home</a> › <a href="#groups" style="color:#7ea6ff;">Groups</a> › <span>${escapeHtml(g.category)}</span>
      </div>
      <div style="margin-bottom:16px;">
        <h1 class="forum-title" style="font-size:26px;">${escapeHtml(g.name)}</h1>
        ${g.tagline ? `<p class="forum-title-sub">${escapeHtml(g.tagline)}</p>` : ''}
      </div>

      <div class="group-detail-grid">
        <aside class="group-left-col">
          <div class="group-pfp-box" style="background:${escapeHtml(g.accentColor)};">
            ${g.avatarUrl ? `<img src="${escapeHtml(g.avatarUrl)}" alt="${escapeHtml(g.name)}" />` : escapeHtml((g.name || 'G')[0])}
          </div>

          <div class="xf-block" style="margin-bottom:0;">
            <div class="group-menu-head">
              <h3>${escapeHtml(g.name)}</h3>
              <div class="group-privacy">
                ${g.privacy === 'public' ? '🌐 Public Group' : g.privacy === 'invite' ? '🔒 Invite-Only Group' : '🛡️ Request-to-Join Group'}
              </div>
            </div>
            <div class="group-tab-list">
              ${[
                ['about', 'About', ''],
                ['feed', 'News feed', g.postsCount || ''],
                ['discussions', 'Discussions', g.discussionsCount || ''],
                ['members', 'Members', g.membersCount],
                ['events', 'Events', g.eventsCount || ''],
                ['resources', 'Resources', g.resourcesCount || '']
              ].map(([id, label, count]) => `
                <button type="button" class="group-tab-btn ${activeTab === id ? 'active' : ''}" data-gtab="${id}">
                  <span>${label}</span>
                  ${count !== '' ? `<span style="font-size:11.5px;color:var(--text-muted);">${count}</span>` : ''}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="xf-block" style="margin-bottom:0;">
            <div class="xf-block-header"><h2>Share this group</h2></div>
            <div class="xf-block-body" style="padding:12px 14px;">
              <div class="form-label" style="font-size:11px;">Group URL:</div>
              <div style="display:flex;gap:5px;margin-bottom:10px;">
                <input class="form-control" value="${escapeHtml(shareUrl)}" readonly style="padding:6px 8px;font-size:11.5px;" />
                <button type="button" class="btn btn-ghost btn-sm" id="copy-grp-url">Copy</button>
              </div>
              <div class="form-label" style="font-size:11px;">Copy group BBCode:</div>
              <div style="display:flex;gap:5px;">
                <input class="form-control" value="${escapeHtml(bbCode)}" readonly style="padding:6px 8px;font-size:11.5px;font-family:var(--font-mono);" />
                <button type="button" class="btn btn-ghost btn-sm" id="copy-grp-bb">Copy</button>
              </div>
            </div>
          </div>

          <div class="xf-block" style="margin-bottom:0;">
            <div class="xf-block-header"><h2>Quick Overview</h2></div>
            <div class="xf-block-body" style="padding:12px 14px;">
              <div class="stat-list">
                <div class="stat-pair"><span>Category:</span><strong>${escapeHtml(g.category)}</strong></div>
                <div class="stat-pair"><span>Language:</span><strong>${escapeHtml(g.language)}</strong></div>
                <div class="stat-pair"><span>Total members:</span><strong>${g.membersCount}</strong></div>
                <div class="stat-pair"><span>Total events:</span><strong>${g.eventsCount}</strong></div>
                <div class="stat-pair"><span>Total discussions:</span><strong>${g.discussionsCount}</strong></div>
                <div class="stat-pair"><span>Total views:</span><strong>${g.views}</strong></div>
              </div>
            </div>
          </div>
        </aside>

        <div>
          <div class="group-banner-wrap">
            <div class="group-banner-img" style="background-image:${g.bannerUrl ? `url('${escapeHtml(g.bannerUrl)}')` : `linear-gradient(135deg, ${escapeHtml(g.accentColor)}55, #12141a)`};"></div>
            <div class="group-action-bar">
              <div style="display:flex;gap:8px;align-items:center;">${joinBtnHtml}</div>
              ${isStaff ? `
                <div style="display:flex;gap:8px;">
                  <button type="button" class="btn btn-ghost btn-sm" id="grp-edit-btn">⚙️ Edit Group (PFP/Banner)</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="grp-roles-btn">🛡️ Roles (${(g.roles || []).length})</button>
                </div>` : ''}
            </div>
          </div>

          ${renderTabBody()}
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll('[data-gtab]').forEach((b) => {
    b.onclick = () => renderGroupDetail(g.id, b.dataset.gtab);
  });
  document.getElementById('copy-grp-url').onclick = () => copyText(shareUrl, 'Group URL copied!');
  document.getElementById('copy-grp-bb').onclick = () => copyText(bbCode, 'BBCode copied!');

  const loginBtn = document.getElementById('grp-login-btn');
  if (loginBtn) loginBtn.onclick = openLoginModal;
  const joinBtn = document.getElementById('grp-join-btn');
  if (joinBtn) joinBtn.onclick = async () => {
    try {
      const res = await api(`/api/groups/${g.id}/join`, { method: 'POST' });
      toast(res.status === 'approved' ? `Joined ${g.name}!` : 'Join request sent!', 'success');
      renderGroupDetail(g.id, activeTab);
    } catch (err) { toast(err.message, 'error'); }
  };
  const leaveBtn = document.getElementById('grp-leave-btn');
  if (leaveBtn) leaveBtn.onclick = async () => {
    await api(`/api/groups/${g.id}/leave`, { method: 'POST' });
    toast('Updated group membership.', 'info');
    renderGroupDetail(g.id, activeTab);
  };
  const editBtn = document.getElementById('grp-edit-btn');
  if (editBtn) editBtn.onclick = () => openGroupEditorModal(g);
  const rolesBtn = document.getElementById('grp-roles-btn');
  if (rolesBtn) rolesBtn.onclick = () => openGroupRolesModal(g);
  const rolesInline = document.getElementById('grp-roles-inline');
  if (rolesInline) rolesInline.onclick = () => openGroupRolesModal(g);

  const postForm = document.getElementById('grp-post-form');
  if (postForm) postForm.onsubmit = async (e) => {
    e.preventDefault();
    const content = new FormData(e.target).get('content');
    await api(`/api/groups/${g.id}/posts`, { method: 'POST', body: JSON.stringify({ content }) });
    toast('Posted to group feed!', 'success');
    renderGroupDetail(g.id, 'feed');
  };

  const newDisc = document.getElementById('grp-new-disc');
  if (newDisc) newDisc.onclick = async () => {
    const title = prompt('Discussion Title:');
    if (!title) return;
    const content = prompt('Discussion Content:');
    if (!content) return;
    await api(`/api/groups/${g.id}/discussions`, { method: 'POST', body: JSON.stringify({ title, content }) });
    renderGroupDetail(g.id, 'discussions');
  };

  const addEvent = document.getElementById('grp-add-event');
  if (addEvent) addEvent.onclick = async () => {
    const title = prompt('Event Title:');
    if (!title) return;
    const date = prompt('Event Date (YYYY-MM-DD):', new Date().toISOString().slice(0, 10));
    const description = prompt('Event Description:') || '';
    await api(`/api/groups/${g.id}/events`, { method: 'POST', body: JSON.stringify({ title, date, description }) });
    renderGroupDetail(g.id, 'events');
  };

  const addRes = document.getElementById('grp-add-res');
  if (addRes) addRes.onclick = async () => {
    const title = prompt('Resource Title:');
    if (!title) return;
    const url = prompt('Resource URL (https://...):');
    if (!url) return;
    const description = prompt('Description:') || '';
    await api(`/api/groups/${g.id}/resources`, { method: 'POST', body: JSON.stringify({ title, url, description }) });
    renderGroupDetail(g.id, 'resources');
  };

  document.querySelectorAll('[data-gm-approve]').forEach((b) => {
    b.onclick = async () => {
      await api(`/api/groups/${g.id}/members/${b.dataset.gmApprove}`, { method: 'PATCH', body: JSON.stringify({ status: 'approved' }) });
      toast('Member approved!', 'success');
      renderGroupDetail(g.id, 'members');
    };
  });
  document.querySelectorAll('[data-gm-kick]').forEach((b) => {
    b.onclick = async () => {
      await api(`/api/groups/${g.id}/members/${b.dataset.gmKick}`, { method: 'PATCH', body: JSON.stringify({ action: 'remove' }) });
      toast('Member removed.', 'info');
      renderGroupDetail(g.id, 'members');
    };
  });
  document.querySelectorAll('[data-role-select]').forEach((sel) => {
    sel.onchange = async () => {
      await api(`/api/groups/${g.id}/members/${sel.dataset.roleSelect}`, { method: 'PATCH', body: JSON.stringify({ roleId: sel.value }) });
      toast('Group role updated (synced to Roblox API)!', 'success');
    };
  });
}

function renderFaq() {
  const faqs = [
    { q: 'How do I get an invite code?', a: 'Invite codes are distributed by TDW Network administrators and trusted community members. Admins can generate single-use or multi-use codes directly from the Admin Panel.' },
    { q: 'How do I link my Roblox account?', a: 'After registering with your invite code, go to the Link Roblox page, enter your Roblox username, and verify your generated code via your Roblox profile About bio or inside the game server.' },
    { q: 'When do I get whitelisted?', a: 'Once your Roblox account is linked, your status becomes Pending Whitelist until staff approves you in the Admin Panel (or instantly if Auto-Whitelist is enabled).' },
    { q: 'How does the Roblox game check my whitelist?', a: 'The Roblox server script calls GET /api/roblox/whitelist/check?userId=<UserId> using your secret x-api-key header every time a player joins.' }
  ];
  appEl.innerHTML = `
    <div class="container page-wrap" style="max-width:820px;">
      <div class="forum-header-bar">
        <div>
          <h1 class="forum-title">Frequently Asked Questions</h1>
          <p class="forum-title-sub">Everything you need to know about invites, linking, and whitelisting</p>
        </div>
      </div>
      <div class="xf-block">
        ${faqs.map((f, i) => `
          <div class="faq-item ${i === 0 ? 'open' : ''}">
            <button type="button" class="faq-q">${escapeHtml(f.q)} <span>▾</span></button>
            <div class="faq-a">${escapeHtml(f.a)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
  document.querySelectorAll('.faq-q').forEach((btn) => {
    btn.onclick = () => btn.parentElement.classList.toggle('open');
  });
}

// ---- VIEW 8: ADMIN PANEL (Whitelist, Invites, Roblox API) ----

async function renderAdminPanel() {
  if (!state.user || (state.user.role !== 'admin' && state.user.role !== 'staff')) {
    appEl.innerHTML = `<div class="container page-wrap"><div class="xf-block" style="padding:36px;text-align:center;"><h2>Access Denied</h2><p style="color:var(--text-muted);">Administrator or Staff credentials are required to access the Admin Panel.</p><button class="btn btn-primary" id="adm-login-btn">Log in as Admin</button></div></div>`;
    document.getElementById('adm-login-btn').onclick = openLoginModal;
    return;
  }

  appEl.innerHTML = `
    <div class="container page-wrap">
      <div class="forum-header-bar">
        <div>
          <h1 class="forum-title">Admin Panel</h1>
          <p class="forum-title-sub">Manage whitelist approvals, invite codes, forum settings, and the Roblox API bridge.</p>
        </div>
        ${roleBadge(state.user.role)}
      </div>

      <div class="admin-layout">
        <aside class="admin-nav">
          <button class="admin-nav-btn ${state.adminTab === 'overview' ? 'active' : ''}" data-atab="overview">📊 Overview</button>
          <button class="admin-nav-btn ${state.adminTab === 'whitelist' ? 'active' : ''}" data-atab="whitelist">✅ Whitelist &amp; Users</button>
          <button class="admin-nav-btn ${state.adminTab === 'invites' ? 'active' : ''}" data-atab="invites">🎟️ Invite Codes</button>
          <button class="admin-nav-btn ${state.adminTab === 'roblox-api' ? 'active' : ''}" data-atab="roblox-api">🔌 Roblox API</button>
          <button class="admin-nav-btn ${state.adminTab === 'settings' ? 'active' : ''}" data-atab="settings">⚙️ Site Settings</button>
        </aside>
        <div id="admin-content"></div>
      </div>
    </div>
  `;

  document.querySelectorAll('[data-atab]').forEach((btn) => {
    btn.onclick = () => {
      state.adminTab = btn.dataset.atab;
      document.querySelectorAll('[data-atab]').forEach((b) => b.classList.toggle('active', b.dataset.atab === state.adminTab));
      loadAdminTab();
    };
  });

  await loadAdminTab();
}

async function loadAdminTab() {
  const container = document.getElementById('admin-content');
  if (!container) return;

  if (state.adminTab === 'overview') {
    const data = await api('/api/admin/overview');
    const s = data.stats;
    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Total Users</div><div class="kpi-val">${s.members}</div></div>
        <div class="kpi-card"><div class="kpi-label">Whitelisted</div><div class="kpi-val" style="color:#4ade80;">${s.whitelisted}</div></div>
        <div class="kpi-card"><div class="kpi-label">Pending Queue</div><div class="kpi-val" style="color:#fbbf24;">${s.pendingWhitelist}</div></div>
        <div class="kpi-card"><div class="kpi-label">Active Invites</div><div class="kpi-val" style="color:#7ea6ff;">${s.activeInvites}</div></div>
      </div>
      <div class="xf-block">
        <div class="xf-block-header"><h2>Recent Audit Log</h2></div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead><tr><th>Action</th><th>Actor</th><th>Target</th><th>Details</th><th>Time</th></tr></thead>
            <tbody>
              ${data.auditLogs.map((l) => `
                <tr>
                  <td><code>${escapeHtml(l.action)}</code></td>
                  <td>${escapeHtml(l.actor)}</td>
                  <td>${escapeHtml(l.target)}</td>
                  <td style="color:var(--text-secondary);">${escapeHtml(l.details)}</td>
                  <td style="color:var(--text-muted);white-space:nowrap;">${timeAgo(l.createdAt)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  if (state.adminTab === 'whitelist') {
    const loadUsers = async (status = 'all', q = '') => {
      const data = await api(`/api/admin/users?status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}`);
      document.getElementById('wl-tbody').innerHTML = data.users.map((u) => `
        <tr>
          <td>
            <div style="display:flex;align-items:center;gap:8px;">
              <a href="#profile/${encodeURIComponent(u.id)}">${avatarHtml(u, 'avatar-sm')}</a>
              <div>
                <a href="#profile/${encodeURIComponent(u.id)}" class="user-link"><strong class="role-${escapeHtml(u.role)}">${escapeHtml(u.username)}</strong></a>
                <div style="font-size:11px;color:var(--text-muted);">${escapeHtml(u.email)}</div>
              </div>
            </div>
          </td>
          <td>
            ${u.roblox?.linked
              ? `<strong>${escapeHtml(u.roblox.username)}</strong><div style="font-size:11px;color:var(--text-muted);">ID: ${escapeHtml(u.roblox.userId)}</div>`
              : `<span style="color:var(--text-muted);">Not linked</span>`}
          </td>
          <td>
            ${state.user.role === 'admin'
              ? `<select class="form-control" style="padding:4px 8px;font-size:12px;width:auto;" data-role-user="${u.id}">
                   <option value="member" ${u.role === 'member' ? 'selected' : ''}>Member</option>
                   <option value="staff" ${u.role === 'staff' ? 'selected' : ''}>Staff</option>
                   <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
                 </select>`
              : roleBadge(u.role)}
          </td>
          <td>${whitelistBadge(u.whitelist?.status)}</td>
          <td>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button class="btn btn-success btn-sm" data-wl-act="whitelisted" data-uid="${u.id}">Whitelist</button>
              <button class="btn btn-warning btn-sm" data-wl-act="pending" data-uid="${u.id}">Pending</button>
              <button class="btn btn-danger btn-sm" data-wl-act="blacklisted" data-uid="${u.id}">Blacklist</button>
              <button class="btn btn-ghost btn-sm" data-rename-user="${u.id}" data-uname="${escapeHtml(u.username)}">Rename</button>
              <button class="btn btn-ghost btn-sm" data-force-link="${u.id}" data-uname="${escapeHtml(u.username)}">Link RBLX</button>
            </div>
          </td>
        </tr>
      `).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:20px;">No users found.</td></tr>';

      document.querySelectorAll('[data-wl-act]').forEach((btn) => {
        btn.onclick = async () => {
          const newStatus = btn.dataset.wlAct;
          await api(`/api/admin/users/${btn.dataset.uid}/whitelist`, {
            method: 'PATCH',
            body: JSON.stringify({ status: newStatus })
          });
          toast(`Updated whitelist status to ${newStatus}.`, 'success');
          loadUsers(status, q);
        };
      });

      document.querySelectorAll('[data-role-user]').forEach((sel) => {
        sel.onchange = async () => {
          try {
            await api(`/api/admin/users/${sel.dataset.roleUser}/role`, {
              method: 'PATCH',
              body: JSON.stringify({ role: sel.value })
            });
            toast(`Updated user role to ${sel.value}.`, 'success');
            loadUsers(status, q);
          } catch (err) { toast(err.message, 'error'); }
        };
      });

      document.querySelectorAll('[data-rename-user]').forEach((btn) => {
        btn.onclick = async () => {
          const nextName = prompt(`Enter new username for "${btn.dataset.uname}" (spaces allowed, e.g. Karl Homan):`, btn.dataset.uname);
          if (!nextName || nextName.trim() === btn.dataset.uname) return;
          try {
            await api(`/api/admin/users/${btn.dataset.renameUser}/rename`, {
              method: 'PATCH',
              body: JSON.stringify({ username: nextName.trim() })
            });
            toast(`Renamed to "${nextName.trim()}"!`, 'success');
            await bootstrap();
            loadUsers(status, q);
          } catch (err) { toast(err.message, 'error'); }
        };
      });

      document.querySelectorAll('[data-force-link]').forEach((btn) => {
        btn.onclick = async () => {
          const rUser = prompt(`Enter Roblox Username to manually link to "${btn.dataset.uname}":`);
          if (!rUser) return;
          const rId = prompt(`Enter Roblox User ID for "${rUser}":`);
          if (!rId) return;
          await api(`/api/admin/users/${btn.dataset.forceLink}/roblox`, {
            method: 'PATCH',
            body: JSON.stringify({ robloxUsername: rUser, robloxUserId: rId })
          });
          toast('Roblox account linked manually!', 'success');
          loadUsers(status, q);
        };
      });
    };

    container.innerHTML = `
      <div class="xf-block">
        <div class="xf-block-header">
          <h2>Whitelist &amp; User Management</h2>
          <input class="form-control" id="wl-search" placeholder="Search user, email, Roblox..." style="width:240px;padding:6px 10px;" />
        </div>
        <div style="padding:12px 16px 0;">
          <div class="filter-tabs" style="margin-bottom:8px;">
            <button class="filter-tab active" data-wlf="all">All</button>
            <button class="filter-tab" data-wlf="pending">Pending Approval</button>
            <button class="filter-tab" data-wlf="whitelisted">Whitelisted</button>
            <button class="filter-tab" data-wlf="unlinked">Not Linked</button>
            <button class="filter-tab" data-wlf="blacklisted">Blacklisted</button>
          </div>
        </div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead><tr><th>User</th><th>Roblox Account</th><th>Role</th><th>Whitelist</th><th>Actions</th></tr></thead>
            <tbody id="wl-tbody"></tbody>
          </table>
        </div>
      </div>
    `;

    let curStatus = 'all';
    await loadUsers();
    document.querySelectorAll('[data-wlf]').forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll('[data-wlf]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        curStatus = btn.dataset.wlf;
        loadUsers(curStatus, document.getElementById('wl-search').value.trim());
      };
    });
    document.getElementById('wl-search').oninput = (e) => loadUsers(curStatus, e.target.value.trim());
  }

  if (state.adminTab === 'invites') {
    const loadInvites = async () => {
      const data = await api('/api/admin/invites');
      document.getElementById('inv-tbody').innerHTML = data.invites.map((inv) => `
        <tr>
          <td><code style="font-weight:700;color:#93c5fd;">${escapeHtml(inv.code)}</code></td>
          <td>${inv.uses} / ${inv.maxUses || '∞'}</td>
          <td style="color:var(--text-secondary);">${escapeHtml(inv.note || '—')}</td>
          <td>${inv.revoked ? '<span class="badge badge-blacklisted">Revoked</span>' : '<span class="badge badge-whitelisted">Active</span>'}</td>
          <td>
            <div style="display:flex;gap:5px;">
              <button class="btn btn-ghost btn-sm" data-copy-inv="${escapeHtml(inv.code)}">Copy</button>
              <button class="btn btn-warning btn-sm" data-rev-inv="${inv.id}">${inv.revoked ? 'Restore' : 'Revoke'}</button>
              ${state.user.role === 'admin' ? `<button class="btn btn-danger btn-sm" data-del-inv="${inv.id}">Delete</button>` : ''}
            </div>
          </td>
        </tr>
      `).join('');

      document.querySelectorAll('[data-copy-inv]').forEach((b) => {
        b.onclick = () => copyText(b.dataset.copyInv, `Copied ${b.dataset.copyInv}`);
      });
      document.querySelectorAll('[data-rev-inv]').forEach((b) => {
        b.onclick = async () => {
          await api(`/api/admin/invites/${b.dataset.revInv}/revoke`, { method: 'PATCH' });
          loadInvites();
        };
      });
      document.querySelectorAll('[data-del-inv]').forEach((b) => {
        b.onclick = async () => {
          await api(`/api/admin/invites/${b.dataset.delInv}`, { method: 'DELETE' });
          toast('Invite deleted.', 'info');
          loadInvites();
        };
      });
    };

    container.innerHTML = `
      <div class="xf-block">
        <div class="xf-block-header"><h2>Generate Invite Codes</h2></div>
        <form id="gen-inv-form" style="padding:16px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px;align-items:end;">
          <div>
            <label class="form-label">Prefix</label>
            <input class="form-control" name="prefix" value="TDW" />
          </div>
          <div>
            <label class="form-label">Quantity</label>
            <input class="form-control" type="number" name="count" min="1" max="25" value="1" />
          </div>
          <div>
            <label class="form-label">Max Uses (0=∞)</label>
            <input class="form-control" type="number" name="maxUses" min="0" value="1" />
          </div>
          <div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Generate</button>
          </div>
          <div style="grid-column:span 4;">
            <input class="form-control" name="note" placeholder="Optional note (e.g. Wave 2 Discord drop)" />
          </div>
        </form>
      </div>
      <div class="xf-block">
        <div class="xf-block-header"><h2>All Invite Codes</h2></div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead><tr><th>Code</th><th>Uses</th><th>Note</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody id="inv-tbody"></tbody>
          </table>
        </div>
      </div>
    `;

    await loadInvites();
    document.getElementById('gen-inv-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const res = await api('/api/admin/invites', {
        method: 'POST',
        body: JSON.stringify({
          prefix: fd.get('prefix'),
          count: Number(fd.get('count')),
          maxUses: Number(fd.get('maxUses')),
          note: fd.get('note')
        })
      });
      toast(`Generated ${res.invites.length} invite code(s)!`, 'success');
      e.target.reset();
      e.target.prefix.value = 'TDW';
      e.target.count.value = 1;
      e.target.maxUses.value = 1;
      loadInvites();
    };
  }

  if (state.adminTab === 'roblox-api') {
    const overview = await api('/api/admin/overview');
    const apiKey = overview.settings.robloxApiKey;
    container.innerHTML = `
      <div class="xf-block">
        <div class="xf-block-header"><h2>Roblox Game API Bridge</h2></div>
        <div style="padding:18px;">
          <label class="form-label">Secret API Key (<code>x-api-key</code> header)</label>
          <div style="display:flex;gap:8px;margin-bottom:16px;">
            <div class="code-box" style="flex:1;" id="api-key-val">${escapeHtml(apiKey)}</div>
            <button type="button" class="btn btn-ghost" id="copy-apikey-btn">Copy</button>
            ${state.user.role === 'admin' ? '<button type="button" class="btn btn-danger" id="rotate-apikey-btn">Rotate Key</button>' : ''}
          </div>

          <h3 style="font-size:14px;margin:16px 0 8px;">Endpoints</h3>
          <div class="stat-list" style="margin-bottom:18px;font-size:12.5px;">
            <div class="stat-pair"><code>GET /api/roblox/whitelist/check?userId=123456</code><span>Check single player on join</span></div>
            <div class="stat-pair"><code>GET /api/roblox/whitelist</code><span>Download full whitelist roster</span></div>
            <div class="stat-pair"><code>POST /api/roblox/verify</code><span>Verify player link code in-game</span></div>
            <div class="stat-pair"><code>POST /api/roblox/heartbeat</code><span>Report live player count</span></div>
          </div>

          <h3 style="font-size:14px;margin:16px 0 8px;">Test Whitelist Lookup</h3>
          <div style="display:flex;gap:8px;margin-bottom:10px;">
            <input class="form-control" id="test-rblx-id" placeholder="Enter Roblox User ID (e.g. 88392014 or 1)" />
            <button type="button" class="btn btn-primary" id="test-rblx-btn">Test Check</button>
          </div>
          <pre class="code-box-pre hidden" id="test-rblx-out"></pre>

          <div style="display:flex;justify-content:space-between;align-items:center;margin:20px 0 8px;">
            <h3 style="font-size:14px;margin:0;">Roblox Studio Luau Script</h3>
            <button type="button" class="btn btn-ghost btn-sm" id="copy-lua-btn">Copy Script</button>
          </div>
          <pre class="code-box-pre" id="lua-script-box">${escapeHtml(getRobloxLuaScript())}</pre>
        </div>
      </div>
    `;

    document.getElementById('copy-apikey-btn').onclick = () => copyText(apiKey, 'API key copied!');
    document.getElementById('copy-lua-btn').onclick = () => copyText(getRobloxLuaScript(), 'Luau script copied!');
    const rotBtn = document.getElementById('rotate-apikey-btn');
    if (rotBtn) {
      rotBtn.onclick = async () => {
        if (!confirm('Rotate the Roblox API key? Update your Roblox Studio script afterward.')) return;
        const res = await api('/api/admin/rotate-api-key', { method: 'POST' });
        toast('New API key generated!', 'success');
        loadAdminTab();
      };
    }

    document.getElementById('test-rblx-btn').onclick = async () => {
      const uid = document.getElementById('test-rblx-id').value.trim();
      const out = document.getElementById('test-rblx-out');
      if (!uid) return toast('Enter a Roblox User ID first.', 'info');
      try {
        const res = await fetch(`/api/roblox/whitelist/check?userId=${encodeURIComponent(uid)}`, {
          headers: { 'x-api-key': apiKey }
        });
        const json = await res.json();
        out.textContent = JSON.stringify(json, null, 2);
        out.classList.remove('hidden');
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }

  if (state.adminTab === 'settings') {
    if (state.user.role !== 'admin') {
      container.innerHTML = '<div class="xf-block" style="padding:24px;">Only Administrators can change site settings.</div>';
      return;
    }
    const overview = await api('/api/admin/overview');
    const s = overview.settings;
    container.innerHTML = `
      <div class="xf-block">
        <div class="xf-block-header"><h2>Site Settings</h2></div>
        <form id="settings-form" style="padding:18px;">
          <div class="form-group">
            <label class="form-label">Site Name</label>
            <input class="form-control" name="siteName" value="${escapeHtml(s.siteName || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Forum Notice Banner</label>
            <input class="form-control" name="noticeBanner" value="${escapeHtml(s.noticeBanner || '')}" />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            <div class="form-group">
              <label class="form-label">Discord Invite URL</label>
              <input class="form-control" name="discordUrl" value="${escapeHtml(s.discordUrl || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label">Roblox Place ID</label>
              <input class="form-control" name="placeId" value="${escapeHtml(s.placeId || '')}" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Roblox Game Launch URL</label>
            <input class="form-control" name="gameUrl" value="${escapeHtml(s.gameUrl || '')}" />
          </div>
          <div style="display:flex;gap:20px;margin:14px 0 18px;flex-wrap:wrap;">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="checkbox" name="requireInviteToRegister" ${s.requireInviteToRegister ? 'checked' : ''} />
              Require invite code to register
            </label>
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="checkbox" name="autoWhitelistOnLink" ${s.autoWhitelistOnLink ? 'checked' : ''} />
              Auto-whitelist immediately on Roblox link
            </label>
          </div>
          <button type="submit" class="btn btn-primary">Save Settings</button>
        </form>
      </div>
    `;

    document.getElementById('settings-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await api('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          siteName: fd.get('siteName'),
          noticeBanner: fd.get('noticeBanner'),
          discordUrl: fd.get('discordUrl'),
          placeId: fd.get('placeId'),
          gameUrl: fd.get('gameUrl'),
          requireInviteToRegister: Boolean(fd.get('requireInviteToRegister')),
          autoWhitelistOnLink: Boolean(fd.get('autoWhitelistOnLink'))
        })
      });
      await bootstrap();
      toast('Settings saved!', 'success');
    };
  }
}

// ---- VIEW 9: XENFORO USER PROFILE (PFP, Banner, Bio, Group Roles) ----

async function renderProfile(userId) {
  if (!userId) {
    appEl.innerHTML = `<div class="container page-wrap"><div class="xf-block" style="padding:32px;text-align:center;"><h3>Profile not found</h3><a href="#members" class="btn btn-primary btn-sm">Browse Members</a></div></div>`;
    return;
  }

  const data = await api(`/api/users/${encodeURIComponent(userId)}`);
  const p = data.profile;
  const isOwner = state.user && state.user.id === p.id;
  const isStaff = state.user && (state.user.role === 'admin' || state.user.role === 'staff');
  const canEdit = isOwner || isStaff;

  appEl.innerHTML = `
    <div class="container page-wrap">
      <div class="profile-header-card">
        <div class="profile-banner" style="${p.bannerUrl ? `background-image:url('${escapeHtml(p.bannerUrl)}');` : ''}"></div>
        <div class="profile-header-body">
          ${avatarHtml(p, 'profile-avatar')}
          <div class="profile-meta">
            <h1 class="profile-username role-${escapeHtml(p.role)}">${escapeHtml(p.username)}</h1>
            <div class="profile-title-text">${escapeHtml(p.title || 'Member')}</div>
            <div class="profile-badges">
              ${roleBadge(p.role)}
              ${whitelistBadge(p.whitelist?.status)}
              ${(p.groupBadges || []).map((gb) => `<a href="#groups/${escapeHtml(gb.groupId)}" class="group-role-pill" style="color:${escapeHtml(gb.roleColor)}">${escapeHtml(gb.groupName)} · ${escapeHtml(gb.roleName)}</a>`).join('')}
            </div>
          </div>
          ${canEdit ? `
            <div class="profile-actions">
              <button type="button" class="btn btn-primary btn-sm" id="btn-edit-profile">Edit Profile</button>
              ${isStaff ? `<button type="button" class="btn btn-ghost btn-sm" id="btn-rename-profile">Rename</button>` : ''}
            </div>` : ''}
        </div>
      </div>

      <div class="profile-grid">
        <div>
          <div class="xf-block">
            <div class="xf-block-header"><h2>Overview</h2></div>
            <div class="xf-block-body">
              <div class="stat-list">
                <div class="stat-pair"><span>Joined</span><strong>${new Date(p.joinedAt).toLocaleDateString()}</strong></div>
                <div class="stat-pair"><span>Last Seen</span><strong>${timeAgo(p.lastSeen)}</strong></div>
                <div class="stat-pair"><span>Messages</span><strong>${p.messagesCount || 0}</strong></div>
                <div class="stat-pair"><span>Threads</span><strong>${p.threadsCount || 0}</strong></div>
                <div class="stat-pair"><span>Reactions</span><strong>${p.reactionsReceived || 0}</strong></div>
                <div class="stat-pair"><span>Gender</span><strong>${escapeHtml(p.gender || 'Male')}</strong></div>
              </div>
            </div>
          </div>

          <div class="xf-block">
            <div class="xf-block-header"><h2>Roblox Account</h2></div>
            <div class="xf-block-body">
              ${p.roblox?.linked ? `
                <div style="display:flex;align-items:center;gap:12px;">
                  ${p.roblox.avatarUrl ? `<img src="${escapeHtml(p.roblox.avatarUrl)}" alt="${escapeHtml(p.roblox.username)}" style="width:48px;height:48px;border-radius:8px;background:#1a1d24;border:1px solid var(--border);" />` : ''}
                  <div>
                    <div style="font-weight:700;">${escapeHtml(p.roblox.displayName || p.roblox.username)}</div>
                    <div style="font-size:12px;color:var(--text-muted);">@${escapeHtml(p.roblox.username)} · ID ${escapeHtml(p.roblox.userId)}</div>
                    <a href="https://www.roblox.com/users/${encodeURIComponent(p.roblox.userId)}/profile" target="_blank" rel="noopener" style="font-size:12px;color:#7ea6ff;">Open Roblox Profile ↗</a>
                  </div>
                </div>
              ` : '<p class="form-hint" style="margin:0;">No Roblox account linked yet.</p>'}
            </div>
          </div>
        </div>

        <div>
          <div class="xf-block">
            <div class="xf-block-header"><h2>About</h2></div>
            <div class="xf-block-body">
              <p style="margin:0;color:var(--text-secondary);white-space:pre-wrap;">${escapeHtml(p.bio || 'No bio added yet.')}</p>
            </div>
          </div>

          <div class="xf-block">
            <div class="xf-block-header"><h2>Recent Threads</h2></div>
            ${(data.recentThreads || []).length ? data.recentThreads.map((t) => `
              <a href="#thread/${escapeHtml(t.id)}" class="node-row" style="grid-template-columns:1fr auto;">
                <div>
                  ${t.prefix ? `<span class="thread-prefix" style="background:${escapeHtml(t.prefixColor)}">${escapeHtml(t.prefix)}</span>` : ''}
                  <strong>${escapeHtml(t.title)}</strong>
                </div>
                <span style="font-size:12px;color:var(--text-muted);">${timeAgo(t.createdAt)}</span>
              </a>
            `).join('') : '<div style="padding:20px;color:var(--text-muted);font-size:13px;">No threads started yet.</div>'}
          </div>
        </div>
      </div>
    </div>
  `;

  const editBtn = document.getElementById('btn-edit-profile');
  if (editBtn) editBtn.onclick = () => openEditProfileModal(p, !isOwner && isStaff);

  const renBtn = document.getElementById('btn-rename-profile');
  if (renBtn) renBtn.onclick = async () => {
    const nextName = prompt(`Enter new username for "${p.username}" (spaces allowed, e.g. Karl Homan):`, p.username);
    if (!nextName || nextName.trim() === p.username) return;
    try {
      await api(`/api/admin/users/${p.id}/rename`, { method: 'PATCH', body: JSON.stringify({ username: nextName.trim() }) });
      toast(`Renamed to "${nextName.trim()}"!`, 'success');
      await bootstrap();
      renderProfile(p.id);
    } catch (err) { toast(err.message, 'error'); }
  };
}

function openEditProfileModal(profile, isAdminEdit = false) {
  openModal(`
    <h2 class="modal-title">Edit Profile — ${escapeHtml(profile.username)}</h2>
    <p class="modal-subtitle">Customize your profile picture, banner image, bio, and display title.</p>
    <form id="edit-profile-form">
      <div class="form-group">
        <label class="form-label">Profile Picture (PFP) URL</label>
        <input class="form-control" name="avatarUrl" value="${escapeHtml(profile.avatarUrl || '')}" placeholder="https://... (leave blank for colored initial)" />
      </div>
      <div class="form-group">
        <label class="form-label">Profile Banner Image URL</label>
        <input class="form-control" name="bannerUrl" value="${escapeHtml(profile.bannerUrl || '')}" placeholder="https://... or /images/slide-4.jpg" />
      </div>
      <div style="display:grid;grid-template-columns:1fr 140px;gap:10px;">
        <div class="form-group">
          <label class="form-label">Custom Title</label>
          <input class="form-control" name="title" value="${escapeHtml(profile.title || '')}" maxlength="48" />
        </div>
        <div class="form-group">
          <label class="form-label">Gender</label>
          <select class="form-control" name="gender">
            <option value="Male" ${(profile.gender || 'Male') === 'Male' ? 'selected' : ''}>Male</option>
            <option value="Female" ${profile.gender === 'Female' ? 'selected' : ''}>Female</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">About / Bio</label>
        <textarea class="form-control" name="bio" maxlength="600" placeholder="Write something about yourself...">${escapeHtml(profile.bio || '')}</textarea>
      </div>
      <button type="submit" class="btn btn-primary" style="width:100%;">Save Profile</button>
    </form>
  `, true);

  document.getElementById('edit-profile-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      avatarUrl: fd.get('avatarUrl'),
      bannerUrl: fd.get('bannerUrl'),
      title: fd.get('title'),
      gender: fd.get('gender'),
      bio: fd.get('bio')
    };
    const url = isAdminEdit ? `/api/admin/users/${profile.id}/profile` : '/api/users/me/profile';
    try {
      await api(url, { method: 'PATCH', body: JSON.stringify(payload) });
      closeModal();
      toast('Profile updated!', 'success');
      await bootstrap();
      renderProfile(profile.id);
    } catch (err) { toast(err.message, 'error'); }
  };
}

// ---- Global Event Wiring ----

document.getElementById('open-search-btn').onclick = openSearchModal;
document.getElementById('mobile-menu-btn').onclick = () => {
  document.getElementById('nav-links').classList.toggle('open');
};

window.addEventListener('hashchange', renderRoute);

(async () => {
  await bootstrap();
  await renderRoute();
})();
