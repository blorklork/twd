const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const {
  loadDb,
  saveDb,
  getDb,
  genId,
  genInviteCode,
  genVerifyCode,
  logAudit,
  sanitizeUser,
  getUserGroupBadges
} = require('./db');

loadDb();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || 'tdw-network-dev-secret-change-in-production-2027';

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---- Helpers ----

function signToken(user) {
  return jwt.sign(
    { sub: user.id, username: user.username, role: user.role },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function getAuthUser(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const db = getDb();
    const user = db.users.find((u) => u.id === payload.sub);
    if (!user) return null;
    return user;
  } catch {
    return null;
  }
}

function requireAuth(req, res, next) {
  const user = getAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required. Please log in.' });
  user.lastSeen = new Date().toISOString();
  req.user = user;
  next();
}

function requireStaff(req, res, next) {
  const user = getAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.role !== 'admin' && user.role !== 'staff') {
    return res.status(403).json({ error: 'Staff or Administrator access required.' });
  }
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  const user = getAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  req.user = user;
  next();
}

function requireRobloxApiKey(req, res, next) {
  const db = getDb();
  const provided = req.headers['x-api-key'] || req.query.apiKey || '';
  const expected = db.settings.robloxApiKey;
  if (!expected || provided !== expected) {
    return res.status(401).json({
      allowed: false,
      error: 'Invalid or missing Roblox API key.'
    });
  }
  next();
}

function pickAvatarColor(username) {
  const palette = ['#5b8def', '#c084fc', '#34d399', '#f59e0b', '#ef4444', '#06b6d4', '#ec4899', '#818cf8'];
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = (hash * 31 + username.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}

function validateInvite(code) {
  const db = getDb();
  const normalized = String(code || '').trim().toUpperCase();
  if (!normalized) return { valid: false, error: 'Invite code is required.' };
  const invite = db.invites.find((i) => i.code.toUpperCase() === normalized);
  if (!invite) return { valid: false, error: 'Invite code not found.' };
  if (invite.revoked) return { valid: false, error: 'This invite code has been revoked.' };
  if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
    return { valid: false, error: 'This invite code has expired.' };
  }
  if (invite.maxUses > 0 && invite.uses >= invite.maxUses) {
    return { valid: false, error: 'This invite code has already reached its maximum uses.' };
  }
  return { valid: true, invite };
}

function isOnline(user) {
  if (!user.lastSeen) return false;
  return Date.now() - new Date(user.lastSeen).getTime() < 15 * 60 * 1000;
}

function computeStats() {
  const db = getDb();
  const totalThreads = db.threads.length;
  const totalMessages = db.threads.reduce((acc, t) => acc + t.posts.length, 0);
  const totalMembers = db.users.length;
  const whitelistedCount = db.users.filter((u) => u.whitelist?.status === 'whitelisted').length;
  const pendingCount = db.users.filter((u) => u.whitelist?.status === 'pending').length;
  const onlineUsers = db.users.filter(isOnline).map((u) => ({
    id: u.id,
    username: u.username,
    role: u.role,
    avatarColor: u.avatarColor
  }));
  const latestMember = db.users.slice().sort((a, b) => new Date(b.joinedAt) - new Date(a.joinedAt))[0];

  const heartbeatFresh = db.settings.lastHeartbeat
    && Date.now() - new Date(db.settings.lastHeartbeat).getTime() < 120 * 1000;

  return {
    threads: totalThreads,
    messages: totalMessages,
    members: totalMembers,
    whitelisted: whitelistedCount,
    pendingWhitelist: pendingCount,
    onlineMembers: onlineUsers,
    onlineMembersCount: onlineUsers.length,
    guestsCount: 4,
    latestMember: latestMember ? sanitizeUser(latestMember) : null,
    livePlayers: heartbeatFresh ? db.settings.livePlayers : 0,
    liveServers: heartbeatFresh ? db.settings.liveServers : 0,
    gameOnline: Boolean(heartbeatFresh)
  };
}

// Roblox Users API helpers (real lookups, no fake IDs)
async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'TDWNetworkForum/1.0',
        ...(options.headers || {})
      },
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRobloxAvatar(userId) {
  try {
    const resp = await fetchWithTimeout(
      `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${encodeURIComponent(userId)}&size=150x150&format=Png&isCircular=false`,
      {},
      10000
    );
    if (!resp.ok) return null;
    const json = await resp.json();
    const url = json?.data?.[0]?.imageUrl;
    return url || null;
  } catch {
    return null;
  }
}

async function lookupRobloxUserByUsername(username) {
  const clean = String(username || '').trim();
  const lower = clean.toLowerCase();

  // Primary: official exact usernames lookup endpoint (with 1 retry)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = await fetchWithTimeout('https://users.roblox.com/v1/usernames/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usernames: [clean], excludeBannedUsers: false })
      }, 15000);

      if (resp.ok) {
        const json = await resp.json();
        const match = json?.data?.[0];
        if (match && match.id) {
          const avatarUrl = await fetchRobloxAvatar(String(match.id));
          return {
            userId: String(match.id),
            username: match.name,
            displayName: match.displayName || match.name,
            avatarUrl,
            source: 'roblox-usernames-api'
          };
        }
        break; // API responded cleanly with no match
      }
    } catch (err) {
      console.warn(`[Roblox Lookup] Attempt ${attempt + 1} failed for "${clean}":`, err.message);
    }
  }

  // Fallback: official users/search endpoint with exact username match
  try {
    const resp = await fetchWithTimeout(
      `https://users.roblox.com/v1/users/search?keyword=${encodeURIComponent(clean)}&limit=10`,
      {},
      15000
    );
    if (resp.ok) {
      const json = await resp.json();
      const match = (json?.data || []).find((u) => (u.name || '').toLowerCase() === lower);
      if (match && match.id) {
        const avatarUrl = await fetchRobloxAvatar(String(match.id));
        return {
          userId: String(match.id),
          username: match.name,
          displayName: match.displayName || match.name,
          avatarUrl,
          source: 'roblox-search-api'
        };
      }
    }
  } catch (err) {
    console.warn(`[Roblox Search] Failed for "${clean}":`, err.message);
  }

  return null;
}

async function fetchRobloxBio(userId) {
  let bioUnavailable = false;

  // 1) Optional official Open Cloud v2 API (if ROBLOX_OPEN_CLOUD_KEY env var is set)
  const openCloudKey = process.env.ROBLOX_OPEN_CLOUD_KEY;
  if (openCloudKey) {
    try {
      const resp = await fetchWithTimeout(
        `https://apis.roblox.com/cloud/v2/users/${encodeURIComponent(userId)}`,
        { headers: { 'x-api-key': openCloudKey } },
        12000
      );
      if (resp.ok) {
        const data = await resp.json();
        if (typeof data.about === 'string') {
          return { bio: data.about, source: 'open-cloud-v2', bioUnavailable: false };
        }
      }
    } catch (err) {
      console.warn('[Roblox Open Cloud] Bio fetch failed:', err.message);
    }
  }

  // 2) Public Users API (note: Roblox removed/omits `description` for many accounts/regions)
  try {
    const resp = await fetchWithTimeout(
      `https://users.roblox.com/v1/users/${encodeURIComponent(userId)}?_=${Date.now()}`,
      { headers: { 'Cache-Control': 'no-cache' } },
      12000
    );
    if (resp.ok) {
      const data = await resp.json();
      if (typeof data.description === 'string') {
        return { bio: data.description, source: 'users-v1', bioUnavailable: false };
      }
      bioUnavailable = true;
    }
  } catch (err) {
    console.warn('[Roblox Users v1] Bio fetch failed:', err.message);
  }

  return { bio: null, source: null, bioUnavailable };
}

// ---- Public Site & Stats ----

app.get('/api/bootstrap', (req, res) => {
  const db = getDb();
  const me = getAuthUser(req);
  if (me) {
    me.lastSeen = new Date().toISOString();
    saveDb();
  }
  const categories = db.categories.slice().sort((a, b) => a.order - b.order).map((cat) => {
    const forums = db.forums
      .filter((f) => f.categoryId === cat.id)
      .sort((a, b) => a.order - b.order)
      .map((f) => {
        const forumThreads = db.threads.filter((t) => t.forumId === f.id);
        const msgCount = forumThreads.reduce((acc, t) => acc + t.posts.length, 0);
        const latest = forumThreads.slice().sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))[0];
        const latestAuthor = latest
          ? db.users.find((u) => u.id === (latest.posts[latest.posts.length - 1]?.authorId || latest.authorId))
          : null;
        return {
          ...f,
          threadsCount: forumThreads.length,
          messagesCount: msgCount,
          latestThread: latest ? {
            id: latest.id,
            title: latest.title,
            prefix: latest.prefix,
            prefixColor: latest.prefixColor,
            updatedAt: latest.updatedAt,
            authorUsername: latestAuthor?.username || 'Unknown',
            authorRole: latestAuthor?.role || 'member'
          } : null
        };
      });
    return { ...cat, forums };
  });

  res.json({
    settings: {
      siteName: db.settings.siteName,
      siteTagline: db.settings.siteTagline,
      noticeBanner: db.settings.noticeBanner,
      discordUrl: db.settings.discordUrl,
      gameUrl: db.settings.gameUrl,
      placeId: db.settings.placeId,
      requireInviteToRegister: db.settings.requireInviteToRegister,
      autoWhitelistOnLink: db.settings.autoWhitelistOnLink
    },
    stats: computeStats(),
    categories,
    user: me ? sanitizeUser(me, true) : null
  });
});

app.get('/api/invites/validate/:code', (req, res) => {
  const result = validateInvite(req.params.code);
  if (!result.valid) {
    return res.status(400).json({ valid: false, error: result.error });
  }
  res.json({
    valid: true,
    code: result.invite.code,
    note: result.invite.note || '',
    usesRemaining: result.invite.maxUses > 0 ? result.invite.maxUses - result.invite.uses : 'Unlimited'
  });
});

// ---- Auth ----

app.post('/api/auth/register', (req, res) => {
  const db = getDb();
  const { inviteCode, username, email, password } = req.body || {};

  const cleanUser = String(username || '').trim().replace(/\s+/g, ' ');
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(password || '');

  if (cleanUser.length < 3 || cleanUser.length > 32) {
    return res.status(400).json({ error: 'Username must be between 3 and 32 characters.' });
  }
  if (!/^[a-zA-Z0-9_.\- ]+$/.test(cleanUser)) {
    return res.status(400).json({ error: 'Username can only contain letters, numbers, spaces, underscores, dots, and hyphens.' });
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  if (cleanPass.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
  }

  let matchedInvite = null;
  if (db.settings.requireInviteToRegister) {
    const check = validateInvite(inviteCode);
    if (!check.valid) return res.status(400).json({ error: check.error });
    matchedInvite = check.invite;
  }

  if (db.users.some((u) => u.username.toLowerCase() === cleanUser.toLowerCase())) {
    return res.status(409).json({ error: 'That username is already taken.' });
  }
  if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    return res.status(409).json({ error: 'An account with that email already exists.' });
  }

  const now = new Date().toISOString();
  const newUser = {
    id: genId('usr'),
    username: cleanUser,
    email: cleanEmail,
    passwordHash: bcrypt.hashSync(cleanPass, 10),
    role: 'member',
    avatarColor: pickAvatarColor(cleanUser),
    title: 'New Member',
    joinedAt: now,
    lastSeen: now,
    invitedBy: matchedInvite ? matchedInvite.createdBy : null,
    inviteCodeUsed: matchedInvite ? matchedInvite.code : 'OPEN',
    roblox: {
      linked: false,
      userId: null,
      username: null,
      displayName: null,
      linkedAt: null,
      verifyCode: null,
      pendingUsername: null,
      pendingUserId: null
    },
    whitelist: {
      status: 'none',
      updatedAt: now,
      updatedBy: 'SYSTEM',
      reason: 'Link your Roblox account to apply for whitelist.'
    },
    messagesCount: 0,
    threadsCount: 0,
    reactionsReceived: 0
  };

  db.users.push(newUser);
  if (matchedInvite) {
    matchedInvite.uses += 1;
    matchedInvite.usedBy.push({
      userId: newUser.id,
      username: newUser.username,
      usedAt: now
    });
  }

  logAudit('USER_REGISTER', newUser.username, newUser.username, `Registered using invite code ${newUser.inviteCodeUsed}`);
  saveDb();

  const token = signToken(newUser);
  res.status(201).json({
    token,
    user: sanitizeUser(newUser, true)
  });
});

app.post('/api/auth/login', (req, res) => {
  const db = getDb();
  const { identifier, password } = req.body || {};
  const cleanId = String(identifier || '').trim().toLowerCase();
  const cleanPass = String(password || '');

  if (!cleanId || !cleanPass) {
    return res.status(400).json({ error: 'Username/email and password are required.' });
  }

  const user = db.users.find(
    (u) => u.username.toLowerCase() === cleanId || u.email.toLowerCase() === cleanId
  );
  if (!user || !bcrypt.compareSync(cleanPass, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid credentials. Please check your username and password.' });
  }

  user.lastSeen = new Date().toISOString();
  saveDb();

  const token = signToken(user);
  res.json({ token, user: sanitizeUser(user, true) });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  saveDb();
  res.json({ user: sanitizeUser(req.user, true) });
});

// ---- Chatbox / Shoutbox ----

app.get('/api/chat', (req, res) => {
  const db = getDb();
  const messages = db.chatMessages.slice(-40).map((m) => {
    const author = db.users.find((u) => u.id === m.authorId);
    return {
      id: m.id,
      content: m.content,
      createdAt: m.createdAt,
      author: author ? {
        id: author.id,
        username: author.username,
        role: author.role,
        avatarColor: author.avatarColor,
        avatarUrl: author.avatarUrl || '',
        title: author.title
      } : { username: 'Deleted User', role: 'member', avatarColor: '#6b7280', avatarUrl: '' }
    };
  });
  res.json({ messages });
});

app.post('/api/chat', requireAuth, (req, res) => {
  const db = getDb();
  const content = String(req.body?.content || '').trim();
  if (!content) return res.status(400).json({ error: 'Message cannot be empty.' });
  if (content.length > 400) return res.status(400).json({ error: 'Message must be 400 characters or fewer.' });

  const msg = {
    id: genId('msg'),
    authorId: req.user.id,
    content,
    createdAt: new Date().toISOString()
  };
  db.chatMessages.push(msg);
  if (db.chatMessages.length > 200) {
    db.chatMessages = db.chatMessages.slice(-200);
  }
  saveDb();

  res.status(201).json({
    message: {
      id: msg.id,
      content: msg.content,
      createdAt: msg.createdAt,
      author: {
        id: req.user.id,
        username: req.user.username,
        role: req.user.role,
        avatarColor: req.user.avatarColor,
        avatarUrl: req.user.avatarUrl || '',
        title: req.user.title
      }
    }
  });
});

// ---- Forums & Threads ----

app.get('/api/forums/:forumId/threads', (req, res) => {
  const db = getDb();
  const forum = db.forums.find((f) => f.id === req.params.forumId);
  if (!forum) return res.status(404).json({ error: 'Forum not found.' });

  const threads = db.threads
    .filter((t) => t.forumId === forum.id)
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    })
    .map((t) => {
      const author = db.users.find((u) => u.id === t.authorId);
      const lastPost = t.posts[t.posts.length - 1];
      const lastAuthor = lastPost ? db.users.find((u) => u.id === lastPost.authorId) : author;
      return {
        id: t.id,
        forumId: t.forumId,
        title: t.title,
        prefix: t.prefix,
        prefixColor: t.prefixColor,
        pinned: t.pinned,
        locked: t.locked,
        views: t.views,
        repliesCount: Math.max(0, t.posts.length - 1),
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        author: sanitizeUser(author),
        lastPostBy: sanitizeUser(lastAuthor),
        lastPostAt: lastPost?.createdAt || t.updatedAt
      };
    });

  res.json({ forum, threads });
});

app.get('/api/threads/recent', (req, res) => {
  const db = getDb();
  const threads = db.threads
    .slice()
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, 20)
    .map((t) => {
      const author = db.users.find((u) => u.id === t.authorId);
      const forum = db.forums.find((f) => f.id === t.forumId);
      return {
        id: t.id,
        forumId: t.forumId,
        forumName: forum?.name || t.forumId,
        title: t.title,
        prefix: t.prefix,
        prefixColor: t.prefixColor,
        pinned: t.pinned,
        views: t.views,
        repliesCount: Math.max(0, t.posts.length - 1),
        updatedAt: t.updatedAt,
        author: sanitizeUser(author)
      };
    });
  res.json({ threads });
});

app.get('/api/threads/:threadId', (req, res) => {
  const db = getDb();
  const thread = db.threads.find((t) => t.id === req.params.threadId);
  if (!thread) return res.status(404).json({ error: 'Thread not found.' });

  thread.views = (thread.views || 0) + 1;
  saveDb();

  const forum = db.forums.find((f) => f.id === thread.forumId);
  const posts = thread.posts.map((p) => ({
    id: p.id,
    content: p.content,
    createdAt: p.createdAt,
    likesCount: (p.likes || []).length,
    likes: p.likes || [],
    author: sanitizeUser(db.users.find((u) => u.id === p.authorId))
  }));

  res.json({
    thread: {
      id: thread.id,
      forumId: thread.forumId,
      forumName: forum?.name || thread.forumId,
      title: thread.title,
      prefix: thread.prefix,
      prefixColor: thread.prefixColor,
      pinned: thread.pinned,
      locked: thread.locked,
      views: thread.views,
      createdAt: thread.createdAt,
      updatedAt: thread.updatedAt,
      posts
    }
  });
});

app.post('/api/threads', requireAuth, (req, res) => {
  const db = getDb();
  const { forumId, title, content, prefix } = req.body || {};
  const forum = db.forums.find((f) => f.id === forumId && f.type === 'forum');
  if (!forum) return res.status(400).json({ error: 'Please select a valid forum category.' });

  const cleanTitle = String(title || '').trim();
  const cleanContent = String(content || '').trim();
  if (cleanTitle.length < 4 || cleanTitle.length > 140) {
    return res.status(400).json({ error: 'Thread title must be between 4 and 140 characters.' });
  }
  if (cleanContent.length < 8) {
    return res.status(400).json({ error: 'Post content must be at least 8 characters.' });
  }

  const prefixColors = {
    Announcement: '#ef4444',
    Dev: '#3b82f6',
    Guide: '#10b981',
    Poll: '#f59e0b',
    Question: '#06b6d4',
    Discussion: '#8b5cf6',
    Member: '#8b5cf6'
  };
  const chosenPrefix = prefix && prefixColors[prefix] ? prefix : '';

  const now = new Date().toISOString();
  const thread = {
    id: genId('thr'),
    forumId: forum.id,
    title: cleanTitle,
    prefix: chosenPrefix,
    prefixColor: prefixColors[chosenPrefix] || '#5b8def',
    authorId: req.user.id,
    pinned: false,
    locked: false,
    views: 1,
    createdAt: now,
    updatedAt: now,
    posts: [
      {
        id: genId('pst'),
        authorId: req.user.id,
        content: cleanContent,
        createdAt: now,
        likes: []
      }
    ]
  };

  db.threads.unshift(thread);
  req.user.threadsCount = (req.user.threadsCount || 0) + 1;
  req.user.messagesCount = (req.user.messagesCount || 0) + 1;
  logAudit('THREAD_CREATE', req.user.username, thread.title, `Posted in ${forum.name}`);
  saveDb();

  res.status(201).json({ thread });
});

app.post('/api/threads/:threadId/replies', requireAuth, (req, res) => {
  const db = getDb();
  const thread = db.threads.find((t) => t.id === req.params.threadId);
  if (!thread) return res.status(404).json({ error: 'Thread not found.' });
  if (thread.locked && req.user.role === 'member') {
    return res.status(403).json({ error: 'This thread is locked.' });
  }

  const content = String(req.body?.content || '').trim();
  if (content.length < 2) return res.status(400).json({ error: 'Reply cannot be empty.' });

  const now = new Date().toISOString();
  const post = {
    id: genId('pst'),
    authorId: req.user.id,
    content,
    createdAt: now,
    likes: []
  };
  thread.posts.push(post);
  thread.updatedAt = now;
  req.user.messagesCount = (req.user.messagesCount || 0) + 1;
  saveDb();

  res.status(201).json({
    post: {
      id: post.id,
      content: post.content,
      createdAt: post.createdAt,
      likesCount: 0,
      likes: [],
      author: sanitizeUser(req.user)
    }
  });
});

app.post('/api/threads/:threadId/posts/:postId/like', requireAuth, (req, res) => {
  const db = getDb();
  const thread = db.threads.find((t) => t.id === req.params.threadId);
  if (!thread) return res.status(404).json({ error: 'Thread not found.' });
  const post = thread.posts.find((p) => p.id === req.params.postId);
  if (!post) return res.status(404).json({ error: 'Post not found.' });

  post.likes = post.likes || [];
  const idx = post.likes.indexOf(req.user.id);
  const author = db.users.find((u) => u.id === post.authorId);
  if (idx >= 0) {
    post.likes.splice(idx, 1);
    if (author) author.reactionsReceived = Math.max(0, (author.reactionsReceived || 0) - 1);
  } else {
    post.likes.push(req.user.id);
    if (author) author.reactionsReceived = (author.reactionsReceived || 0) + 1;
  }
  saveDb();

  res.json({ liked: idx < 0, likesCount: post.likes.length });
});

app.get('/api/members', (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const filter = String(req.query.filter || 'all');

  let list = db.users.slice();
  if (q) {
    list = list.filter((u) =>
      u.username.toLowerCase().includes(q)
      || (u.roblox?.username || '').toLowerCase().includes(q)
    );
  }
  if (filter === 'staff') list = list.filter((u) => u.role === 'admin' || u.role === 'staff');
  if (filter === 'whitelisted') list = list.filter((u) => u.whitelist?.status === 'whitelisted');
  if (filter === 'blacklisted') list = list.filter((u) => u.whitelist?.status === 'blacklisted');

  res.json({ members: list.map((u) => sanitizeUser(u)) });
});

app.get('/api/search', (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) return res.json({ threads: [], members: [] });

  const threads = db.threads
    .filter((t) =>
      t.title.toLowerCase().includes(q)
      || t.posts.some((p) => p.content.toLowerCase().includes(q))
    )
    .slice(0, 15)
    .map((t) => ({
      id: t.id,
      forumId: t.forumId,
      title: t.title,
      prefix: t.prefix,
      prefixColor: t.prefixColor,
      updatedAt: t.updatedAt
    }));

  const members = db.users
    .filter((u) => u.username.toLowerCase().includes(q) || (u.roblox?.username || '').toLowerCase().includes(q))
    .slice(0, 10)
    .map((u) => sanitizeUser(u));

  res.json({ threads, members });
});

// ---- User Roblox Account Linking ----

app.post('/api/roblox-link/start', requireAuth, async (req, res) => {
  const cleanName = String(req.body?.robloxUsername || '').trim();
  if (!cleanName || cleanName.length < 3 || cleanName.length > 20) {
    return res.status(400).json({ error: 'Please enter a valid Roblox username (3-20 characters).' });
  }

  const resolved = await lookupRobloxUserByUsername(cleanName);
  if (!resolved) {
    return res.status(404).json({
      error: `Could not find a real Roblox account named "${cleanName}". Check the spelling (use your @username, not Display Name) and try again.`
    });
  }

  const code = genVerifyCode();
  req.user.roblox = {
    ...(req.user.roblox || {}),
    pendingUsername: resolved.username,
    pendingUserId: resolved.userId,
    pendingDisplayName: resolved.displayName,
    pendingAvatarUrl: resolved.avatarUrl || null,
    verifyCode: code
  };
  saveDb();

  res.json({
    pending: resolved,
    verifyCode: code,
    instructions: 'Enter this verification code inside the TDW Roblox game (most reliable), or place it in your Roblox Bio if your bio is publicly readable via API.'
  });
});

app.post('/api/roblox-link/verify', requireAuth, async (req, res) => {
  const db = getDb();
  const pending = req.user.roblox;
  if (!pending?.verifyCode || !pending?.pendingUserId) {
    return res.status(400).json({ error: 'No pending Roblox verification found. Start linking first.' });
  }

  const allowInstantConfirm = Boolean(req.body?.confirmOwnership);
  let verified = false;
  let verifySource = 'bio-check';

  const bioResult = await fetchRobloxBio(pending.pendingUserId);
  if (typeof bioResult.bio === 'string' && bioResult.bio.includes(pending.verifyCode)) {
    verified = true;
    verifySource = bioResult.source;
  }

  if (!verified && allowInstantConfirm) {
    verified = true;
    verifySource = 'manual-confirm';
  }

  if (!verified) {
    if (bioResult.bioUnavailable) {
      return res.status(422).json({
        bioUnavailable: true,
        error: 'Roblox has disabled public bio/description text on its public API (users.roblox.com/v1/users). Use In-Game Code Verification (POST /api/roblox/verify), configure ROBLOX_OPEN_CLOUD_KEY, or click "Submit Account Link" to send it to the Admin whitelist queue.'
      });
    }
    return res.status(400).json({
      error: `Verification code "${pending.verifyCode}" was not detected in your Roblox bio yet. Make sure you saved your About bio on Roblox and retry.`
    });
  }

  // Ensure no other user owns this Roblox ID
  const taken = db.users.find(
    (u) => u.id !== req.user.id && u.roblox?.linked && u.roblox?.userId === pending.pendingUserId
  );
  if (taken) {
    return res.status(409).json({ error: 'That Roblox account is already linked to another forum member.' });
  }

  const now = new Date().toISOString();
  req.user.roblox = {
    linked: true,
    userId: pending.pendingUserId,
    username: pending.pendingUsername,
    displayName: pending.pendingDisplayName || pending.pendingUsername,
    avatarUrl: pending.pendingAvatarUrl || null,
    linkedAt: now,
    verifyCode: null,
    pendingUsername: null,
    pendingUserId: null,
    pendingDisplayName: null,
    pendingAvatarUrl: null
  };

  if (req.user.whitelist?.status !== 'blacklisted') {
    if (db.settings.autoWhitelistOnLink) {
      req.user.whitelist = {
        status: 'whitelisted',
        updatedAt: now,
        updatedBy: 'AUTO-SYSTEM',
        reason: 'Auto-whitelisted upon Roblox account verification'
      };
    } else if (req.user.whitelist?.status !== 'whitelisted') {
      req.user.whitelist = {
        status: 'pending',
        updatedAt: now,
        updatedBy: 'SYSTEM',
        reason: 'Roblox account linked — awaiting staff whitelist approval'
      };
    }
  }

  logAudit(
    'ROBLOX_LINK',
    req.user.username,
    `${req.user.roblox.username} (${req.user.roblox.userId})`,
    `Verified via ${verifySource}. Whitelist status: ${req.user.whitelist.status}`
  );
  saveDb();

  res.json({
    success: true,
    user: sanitizeUser(req.user, true),
    whitelistStatus: req.user.whitelist.status
  });
});

app.post('/api/roblox-link/unlink', requireAuth, (req, res) => {
  const now = new Date().toISOString();
  const prev = req.user.roblox?.username || 'unknown';
  req.user.roblox = {
    linked: false,
    userId: null,
    username: null,
    displayName: null,
    linkedAt: null,
    verifyCode: null,
    pendingUsername: null,
    pendingUserId: null
  };
  if (req.user.whitelist?.status !== 'blacklisted') {
    req.user.whitelist = {
      status: 'none',
      updatedAt: now,
      updatedBy: 'SYSTEM',
      reason: 'Roblox account unlinked'
    };
  }
  logAudit('ROBLOX_UNLINK', req.user.username, prev, 'User unlinked their Roblox account');
  saveDb();
  res.json({ user: sanitizeUser(req.user, true) });
});

// ---- Admin Panel API ----

app.get('/api/admin/overview', requireStaff, (req, res) => {
  const db = getDb();
  res.json({
    stats: {
      ...computeStats(),
      totalInvites: db.invites.length,
      activeInvites: db.invites.filter((i) => !i.revoked && (i.maxUses === 0 || i.uses < i.maxUses)).length,
      blacklisted: db.users.filter((u) => u.whitelist?.status === 'blacklisted').length,
      linkedAccounts: db.users.filter((u) => u.roblox?.linked).length
    },
    settings: {
      ...db.settings,
      robloxApiKey: req.user.role === 'admin' ? db.settings.robloxApiKey : 'HIDDEN_FOR_STAFF'
    },
    auditLogs: db.auditLogs.slice(0, 40)
  });
});

app.get('/api/admin/users', requireStaff, (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const status = String(req.query.status || 'all');

  let users = db.users.slice();
  if (q) {
    users = users.filter((u) =>
      u.username.toLowerCase().includes(q)
      || u.email.toLowerCase().includes(q)
      || (u.roblox?.username || '').toLowerCase().includes(q)
      || (u.roblox?.userId || '').includes(q)
    );
  }
  if (status === 'whitelisted') users = users.filter((u) => u.whitelist?.status === 'whitelisted');
  if (status === 'pending') users = users.filter((u) => u.whitelist?.status === 'pending');
  if (status === 'blacklisted') users = users.filter((u) => u.whitelist?.status === 'blacklisted');
  if (status === 'unlinked') users = users.filter((u) => !u.roblox?.linked);

  users.sort((a, b) => new Date(b.joinedAt) - new Date(a.joinedAt));
  res.json({ users: users.map((u) => sanitizeUser(u, true)) });
});

app.patch('/api/admin/users/:userId/whitelist', requireStaff, (req, res) => {
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.userId);
  if (!target) return res.status(404).json({ error: 'User not found.' });

  const { status, reason } = req.body || {};
  const allowed = ['none', 'pending', 'whitelisted', 'blacklisted'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Invalid whitelist status.' });
  }

  target.whitelist = {
    status,
    updatedAt: new Date().toISOString(),
    updatedBy: req.user.username,
    reason: String(reason || `Updated to ${status} by ${req.user.username}`).slice(0, 200)
  };

  logAudit('WHITELIST_UPDATE', req.user.username, target.username, `Status -> ${status} (${target.whitelist.reason})`);
  saveDb();
  res.json({ user: sanitizeUser(target, true) });
});

app.patch('/api/admin/users/:userId/roblox', requireStaff, (req, res) => {
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.userId);
  if (!target) return res.status(404).json({ error: 'User not found.' });

  const { unlink, robloxUserId, robloxUsername } = req.body || {};
  if (unlink) {
    target.roblox = {
      linked: false,
      userId: null,
      username: null,
      displayName: null,
      linkedAt: null,
      verifyCode: null,
      pendingUsername: null,
      pendingUserId: null
    };
    logAudit('ADMIN_ROBLOX_UNLINK', req.user.username, target.username, 'Force-unlinked Roblox account');
  } else {
    const uid = String(robloxUserId || '').trim();
    const uname = String(robloxUsername || '').trim();
    if (!uid || !uname) {
      return res.status(400).json({ error: 'Both Roblox User ID and Username are required.' });
    }
    target.roblox = {
      linked: true,
      userId: uid,
      username: uname,
      displayName: uname,
      linkedAt: new Date().toISOString(),
      verifyCode: null,
      pendingUsername: null,
      pendingUserId: null
    };
    logAudit('ADMIN_ROBLOX_LINK', req.user.username, target.username, `Manually linked ${uname} (${uid})`);
  }
  saveDb();
  res.json({ user: sanitizeUser(target, true) });
});

app.patch('/api/admin/users/:userId/role', requireAdmin, (req, res) => {
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.userId);
  if (!target) return res.status(404).json({ error: 'User not found.' });

  const { role, title } = req.body || {};
  if (!['member', 'staff', 'admin'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role.' });
  }
  target.role = role;
  if (title !== undefined) target.title = String(title).trim().slice(0, 40) || target.title;
  logAudit('ROLE_UPDATE', req.user.username, target.username, `Role -> ${role}`);
  saveDb();
  res.json({ user: sanitizeUser(target, true) });
});

app.patch('/api/admin/users/:userId/rename', requireStaff, (req, res) => {
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.userId);
  if (!target) return res.status(404).json({ error: 'User not found.' });

  const newName = String(req.body?.username || '').trim().replace(/\s+/g, ' ');
  if (newName.length < 3 || newName.length > 32) {
    return res.status(400).json({ error: 'Username must be between 3 and 32 characters.' });
  }
  if (!/^[a-zA-Z0-9_.\- ]+$/.test(newName)) {
    return res.status(400).json({ error: 'Username can only contain letters, numbers, spaces, underscores, dots, and hyphens.' });
  }
  const taken = db.users.some((u) => u.id !== target.id && u.username.toLowerCase() === newName.toLowerCase());
  if (taken) {
    return res.status(409).json({ error: 'That username is already taken.' });
  }

  const oldName = target.username;
  target.username = newName;
  logAudit('USER_RENAME', req.user.username, oldName, `Renamed to "${newName}"`);
  saveDb();
  res.json({ user: sanitizeUser(target, true) });
});

// ---- User Profiles (XenForo-style PFP, Banner, Bio) ----

app.get('/api/users/:userId', (req, res) => {
  const db = getDb();
  const param = decodeURIComponent(req.params.userId || '').trim();
  const target = db.users.find((u) => u.id === param || u.username.toLowerCase() === param.toLowerCase());
  if (!target) return res.status(404).json({ error: 'User not found.' });

  const me = getAuthUser(req);
  const canSeePrivate = Boolean(me && (me.id === target.id || me.role === 'admin' || me.role === 'staff'));

  const recentThreads = db.threads
    .filter((t) => t.authorId === target.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 8)
    .map((t) => ({
      id: t.id,
      forumId: t.forumId,
      title: t.title,
      prefix: t.prefix,
      prefixColor: t.prefixColor,
      createdAt: t.createdAt,
      views: t.views
    }));

  res.json({
    profile: sanitizeUser(target, canSeePrivate),
    recentThreads
  });
});

app.patch('/api/users/me/profile', requireAuth, (req, res) => {
  const { avatarUrl, bannerUrl, bio, title, gender } = req.body || {};
  if (avatarUrl !== undefined) req.user.avatarUrl = String(avatarUrl).trim().slice(0, 500);
  if (bannerUrl !== undefined) req.user.bannerUrl = String(bannerUrl).trim().slice(0, 500);
  if (bio !== undefined) req.user.bio = String(bio).trim().slice(0, 600);
  if (title !== undefined) req.user.title = String(title).trim().slice(0, 48) || req.user.title;
  if (gender === 'Male' || gender === 'Female') req.user.gender = gender;
  saveDb();
  res.json({ user: sanitizeUser(req.user, true) });
});

app.patch('/api/admin/users/:userId/profile', requireStaff, (req, res) => {
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.userId);
  if (!target) return res.status(404).json({ error: 'User not found.' });
  const { avatarUrl, bannerUrl, bio, title, gender } = req.body || {};
  if (avatarUrl !== undefined) target.avatarUrl = String(avatarUrl).trim().slice(0, 500);
  if (bannerUrl !== undefined) target.bannerUrl = String(bannerUrl).trim().slice(0, 500);
  if (bio !== undefined) target.bio = String(bio).trim().slice(0, 600);
  if (title !== undefined) target.title = String(title).trim().slice(0, 48) || target.title;
  if (gender === 'Male' || gender === 'Female') target.gender = gender;
  logAudit('PROFILE_UPDATE', req.user.username, target.username, 'Updated profile PFP/banner/bio');
  saveDb();
  res.json({ user: sanitizeUser(target, true) });
});

app.get('/api/admin/invites', requireStaff, (req, res) => {
  const db = getDb();
  const invites = db.invites.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ invites });
});

app.post('/api/admin/invites', requireStaff, (req, res) => {
  const db = getDb();
  const count = Math.min(25, Math.max(1, Number(req.body?.count || 1)));
  const maxUses = Math.max(0, Number(req.body?.maxUses ?? 1));
  const prefix = String(req.body?.prefix || 'TDW').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'TDW';
  const note = String(req.body?.note || '').trim().slice(0, 120);
  const customCode = String(req.body?.customCode || '').trim().toUpperCase();
  const expiresDays = Number(req.body?.expiresDays || 0);
  const expiresAt = expiresDays > 0 ? new Date(Date.now() + expiresDays * 86400000).toISOString() : null;

  const created = [];
  for (let i = 0; i < count; i++) {
    const code = (count === 1 && customCode) ? customCode : genInviteCode(prefix);
    if (db.invites.some((inv) => inv.code.toUpperCase() === code)) continue;
    const inv = {
      id: genId('inv'),
      code,
      createdBy: req.user.id,
      createdByUsername: req.user.username,
      createdAt: new Date().toISOString(),
      maxUses,
      uses: 0,
      usedBy: [],
      expiresAt,
      revoked: false,
      note
    };
    db.invites.push(inv);
    created.push(inv);
  }

  logAudit('INVITE_CREATE', req.user.username, `${created.length} code(s)`, note || `Max uses: ${maxUses || 'Unlimited'}`);
  saveDb();
  res.status(201).json({ invites: created });
});

app.patch('/api/admin/invites/:id/revoke', requireStaff, (req, res) => {
  const db = getDb();
  const inv = db.invites.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ error: 'Invite code not found.' });
  inv.revoked = !inv.revoked;
  logAudit('INVITE_TOGGLE', req.user.username, inv.code, inv.revoked ? 'Revoked' : 'Restored');
  saveDb();
  res.json({ invite: inv });
});

app.delete('/api/admin/invites/:id', requireAdmin, (req, res) => {
  const db = getDb();
  const idx = db.invites.findIndex((i) => i.id === req.params.id);
  if (idx < 0) return res.status(404).json({ error: 'Invite code not found.' });
  const [removed] = db.invites.splice(idx, 1);
  logAudit('INVITE_DELETE', req.user.username, removed.code, 'Deleted invite code');
  saveDb();
  res.json({ deleted: true });
});

app.patch('/api/admin/settings', requireAdmin, (req, res) => {
  const db = getDb();
  const allowedKeys = [
    'siteName', 'siteTagline', 'noticeBanner', 'discordUrl',
    'gameUrl', 'placeId', 'autoWhitelistOnLink', 'requireInviteToRegister'
  ];
  for (const k of allowedKeys) {
    if (req.body?.[k] !== undefined) {
      db.settings[k] = req.body[k];
    }
  }
  logAudit('SETTINGS_UPDATE', req.user.username, 'Site Settings', 'Updated site configuration');
  saveDb();
  res.json({ settings: db.settings });
});

app.post('/api/admin/rotate-api-key', requireAdmin, (req, res) => {
  const db = getDb();
  db.settings.robloxApiKey = `tdw_rblx_${crypto.randomBytes(16).toString('hex')}`;
  logAudit('API_KEY_ROTATE', req.user.username, 'Roblox API Key', 'Generated a new Roblox API key');
  saveDb();
  res.json({ robloxApiKey: db.settings.robloxApiKey });
});

app.delete('/api/admin/threads/:threadId', requireStaff, (req, res) => {
  const db = getDb();
  const idx = db.threads.findIndex((t) => t.id === req.params.threadId);
  if (idx < 0) return res.status(404).json({ error: 'Thread not found.' });
  const [removed] = db.threads.splice(idx, 1);
  logAudit('THREAD_DELETE', req.user.username, removed.title, 'Removed thread');
  saveDb();
  res.json({ deleted: true });
});

app.delete('/api/admin/chat/:msgId', requireStaff, (req, res) => {
  const db = getDb();
  const idx = db.chatMessages.findIndex((m) => m.id === req.params.msgId);
  if (idx < 0) return res.status(404).json({ error: 'Message not found.' });
  db.chatMessages.splice(idx, 1);
  saveDb();
  res.json({ deleted: true });
});

// ---- Roblox Game Server API Bridge (/api/roblox/*) ----

app.get('/api/roblox/whitelist/check', requireRobloxApiKey, (req, res) => {
  const db = getDb();
  const userId = String(req.query.userId || '').trim();
  const username = String(req.query.username || '').trim().toLowerCase();

  if (!userId && !username) {
    return res.status(400).json({ allowed: false, error: 'Provide userId or username query param.' });
  }

  const user = db.users.find((u) => {
    if (!u.roblox?.linked) return false;
    if (userId && String(u.roblox.userId) === userId) return true;
    if (username && (u.roblox.username || '').toLowerCase() === username) return true;
    return false;
  });

  if (!user) {
    return res.json({
      allowed: false,
      status: 'not_linked',
      reason: 'This Roblox account is not linked to a TDW Network forum account.'
    });
  }

  const wlStatus = user.whitelist?.status || 'none';
  if (wlStatus === 'blacklisted') {
    return res.json({
      allowed: false,
      status: 'blacklisted',
      forumUsername: user.username,
      robloxId: user.roblox.userId,
      robloxUsername: user.roblox.username,
      reason: user.whitelist?.reason || 'Your account has been blacklisted from TDW Network.'
    });
  }

  if (wlStatus !== 'whitelisted') {
    return res.json({
      allowed: false,
      status: wlStatus,
      forumUsername: user.username,
      robloxId: user.roblox.userId,
      robloxUsername: user.roblox.username,
      reason: user.whitelist?.reason || 'Your account is pending whitelist approval by TDW staff.'
    });
  }

  return res.json({
    allowed: true,
    status: 'whitelisted',
    forumUsername: user.username,
    role: user.role,
    title: user.title,
    gender: user.gender || 'Male',
    robloxId: user.roblox.userId,
    robloxUsername: user.roblox.username,
    groups: getUserGroupBadges(user.id),
    roles: Array.from(new Set(
      getUserGroupBadges(user.id).flatMap((b) => [
        b.robloxDivisionName,
        b.robloxUniformSet,
        b.robloxRankKey,
        b.groupName,
        b.roleName
      ].filter(Boolean))
    ))
  });
});

// ---- Social Groups & Roles API ----

function formatGroupSummary(g, meId = null) {
  const approvedMembers = (g.members || []).filter((m) => m.status === 'approved');
  const pendingMembers = (g.members || []).filter((m) => m.status === 'pending');
  const myEntry = meId ? (g.members || []).find((m) => m.userId === meId) : null;
  return {
    id: g.id,
    name: g.name,
    tagline: g.tagline || '',
    description: g.description || '',
    category: g.category || 'Factions',
    language: g.language || 'English (US)',
    privacy: g.privacy || 'public',
    avatarUrl: g.avatarUrl || '',
    bannerUrl: g.bannerUrl || '',
    accentColor: g.accentColor || '#4c7ef3',
    robloxDivisionName: g.robloxDivisionName || '',
    robloxUniformSet: g.robloxUniformSet || '',
    views: g.views || 0,
    createdAt: g.createdAt,
    membersCount: approvedMembers.length,
    pendingCount: pendingMembers.length,
    discussionsCount: (g.discussions || []).length,
    eventsCount: (g.events || []).length,
    postsCount: (g.posts || []).length,
    resourcesCount: (g.resources || []).length,
    roles: (g.roles || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0)),
    myStatus: myEntry ? myEntry.status : 'none',
    myRoleId: myEntry ? myEntry.roleId : null
  };
}

app.get('/api/groups', (req, res) => {
  const db = getDb();
  const me = getAuthUser(req);
  const groups = (db.groups || []).map((g) => formatGroupSummary(g, me?.id));
  res.json({ groups });
});

app.get('/api/groups/:groupId', (req, res) => {
  const db = getDb();
  const me = getAuthUser(req);
  const g = (db.groups || []).find((x) => x.id === req.params.groupId);
  if (!g) return res.status(404).json({ error: 'Group not found.' });

  g.views = (g.views || 0) + 1;
  saveDb();

  const summary = formatGroupSummary(g, me?.id);
  const members = (g.members || []).map((m) => {
    const u = db.users.find((x) => x.id === m.userId);
    const role = (g.roles || []).find((r) => r.id === m.roleId) || (g.roles || [])[0];
    return {
      userId: m.userId,
      status: m.status,
      joinedAt: m.joinedAt,
      roleId: m.roleId,
      roleName: role?.name || 'Member',
      roleColor: role?.color || '#94a3b8',
      robloxRankKey: role?.robloxRankKey || '',
      user: u ? sanitizeUser(u) : { username: 'Unknown', role: 'member', avatarColor: '#6b7280' }
    };
  });

  const posts = (g.posts || []).slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map((p) => ({
    ...p,
    likesCount: (p.likes || []).length,
    author: sanitizeUser(db.users.find((x) => x.id === p.authorId))
  }));

  const discussions = (g.discussions || []).slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map((d) => ({
    ...d,
    author: sanitizeUser(db.users.find((x) => x.id === d.authorId))
  }));

  res.json({
    group: {
      ...summary,
      members,
      posts,
      discussions,
      events: g.events || [],
      resources: g.resources || []
    }
  });
});

app.post('/api/groups', requireStaff, (req, res) => {
  const db = getDb();
  const name = String(req.body?.name || '').trim();
  if (name.length < 2 || name.length > 60) {
    return res.status(400).json({ error: 'Group name must be between 2 and 60 characters.' });
  }
  const id = genId('grp');
  const defaultRoleId = genId('role');
  const leaderRoleId = genId('role');
  const now = new Date().toISOString();

  const group = {
    id,
    name,
    tagline: String(req.body?.tagline || '').trim().slice(0, 180),
    description: String(req.body?.description || '').trim().slice(0, 2000),
    category: String(req.body?.category || 'Factions').trim().slice(0, 40),
    language: String(req.body?.language || 'English (US)').trim().slice(0, 30),
    privacy: ['public', 'request', 'invite'].includes(req.body?.privacy) ? req.body.privacy : 'request',
    avatarUrl: String(req.body?.avatarUrl || '').trim(),
    bannerUrl: String(req.body?.bannerUrl || '').trim(),
    accentColor: String(req.body?.accentColor || '#4c7ef3').trim(),
    robloxDivisionName: String(req.body?.robloxDivisionName || '').trim(),
    robloxUniformSet: String(req.body?.robloxUniformSet || '').trim(),
    views: 1,
    createdAt: now,
    createdBy: req.user.id,
    roles: [
      { id: leaderRoleId, name: 'Leader', color: '#f59e0b', robloxRankKey: '', isLeader: true, order: 1 },
      { id: defaultRoleId, name: 'Member', color: '#94a3b8', robloxRankKey: '', isLeader: false, order: 2 }
    ],
    members: [
      { userId: req.user.id, roleId: leaderRoleId, status: 'approved', joinedAt: now }
    ],
    posts: [],
    discussions: [],
    events: [],
    resources: []
  };

  db.groups = db.groups || [];
  db.groups.push(group);
  logAudit('GROUP_CREATE', req.user.username, group.name, `Privacy: ${group.privacy}`);
  saveDb();
  res.status(201).json({ group: formatGroupSummary(group, req.user.id) });
});

app.patch('/api/groups/:groupId', requireStaff, (req, res) => {
  const db = getDb();
  const g = (db.groups || []).find((x) => x.id === req.params.groupId);
  if (!g) return res.status(404).json({ error: 'Group not found.' });

  const fields = ['name', 'tagline', 'description', 'category', 'language', 'avatarUrl', 'bannerUrl', 'accentColor', 'robloxDivisionName', 'robloxUniformSet'];
  for (const f of fields) {
    if (req.body?.[f] !== undefined) g[f] = String(req.body[f]).trim();
  }
  if (['public', 'request', 'invite'].includes(req.body?.privacy)) {
    g.privacy = req.body.privacy;
  }

  logAudit('GROUP_UPDATE', req.user.username, g.name, 'Updated group details / imagery / Roblox mapping');
  saveDb();
  res.json({ group: formatGroupSummary(g, req.user.id) });
});

app.delete('/api/groups/:groupId', requireStaff, (req, res) => {
  const db = getDb();
  const idx = (db.groups || []).findIndex((x) => x.id === req.params.groupId);
  if (idx < 0) return res.status(404).json({ error: 'Group not found.' });
  const [removed] = db.groups.splice(idx, 1);
  logAudit('GROUP_DELETE', req.user.username, removed.name, 'Deleted group');
  saveDb();
  res.json({ deleted: true });
});

app.post('/api/groups/:groupId/roles', requireStaff, (req, res) => {
  const db = getDb();
  const g = (db.groups || []).find((x) => x.id === req.params.groupId);
  if (!g) return res.status(404).json({ error: 'Group not found.' });

  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Role name is required.' });
  const role = {
    id: genId('role'),
    name: name.slice(0, 48),
    color: String(req.body?.color || '#3b82f6').trim(),
    robloxRankKey: String(req.body?.robloxRankKey || '').trim(),
    isLeader: Boolean(req.body?.isLeader),
    order: (g.roles || []).length + 1
  };
  g.roles = g.roles || [];
  g.roles.push(role);
  logAudit('GROUP_ROLE_ADD', req.user.username, g.name, `Added role "${role.name}" (Roblox: ${role.robloxRankKey || 'none'})`);
  saveDb();
  res.status(201).json({ role, roles: g.roles });
});

app.delete('/api/groups/:groupId/roles/:roleId', requireStaff, (req, res) => {
  const db = getDb();
  const g = (db.groups || []).find((x) => x.id === req.params.groupId);
  if (!g) return res.status(404).json({ error: 'Group not found.' });
  if ((g.roles || []).length <= 1) return res.status(400).json({ error: 'A group must have at least one role.' });

  g.roles = (g.roles || []).filter((r) => r.id !== req.params.roleId);
  const fallback = g.roles[g.roles.length - 1].id;
  for (const m of g.members || []) {
    if (m.roleId === req.params.roleId) m.roleId = fallback;
  }
  saveDb();
  res.json({ deleted: true, roles: g.roles });
});

app.post('/api/groups/:groupId/join', requireAuth, (req, res) => {
  const db = getDb();
  const g = (db.groups || []).find((x) => x.id === req.params.groupId);
  if (!g) return res.status(404).json({ error: 'Group not found.' });

  if (g.privacy === 'invite' && req.user.role === 'member') {
    return res.status(403).json({ error: 'This group is invite-only. Contact staff to join.' });
  }

  g.members = g.members || [];
  const existing = g.members.find((m) => m.userId === req.user.id);
  if (existing) {
    return res.json({ status: existing.status });
  }

  const defaultRole = (g.roles || []).slice().sort((a, b) => (b.order || 0) - (a.order || 0))[0];
  const status = (g.privacy === 'public' || req.user.role !== 'member') ? 'approved' : 'pending';
  g.members.push({
    userId: req.user.id,
    roleId: defaultRole?.id || '',
    status,
    joinedAt: new Date().toISOString()
  });
  saveDb();
  res.json({ status });
});

app.post('/api/groups/:groupId/leave', requireAuth, (req, res) => {
  const db = getDb();
  const g = (db.groups || []).find((x) => x.id === req.params.groupId);
  if (!g) return res.status(404).json({ error: 'Group not found.' });
  g.members = (g.members || []).filter((m) => m.userId !== req.user.id);
  saveDb();
  res.json({ status: 'none' });
});

app.patch('/api/groups/:groupId/members/:userId', requireStaff, (req, res) => {
  const db = getDb();
  const g = (db.groups || []).find((x) => x.id === req.params.groupId);
  if (!g) return res.status(404).json({ error: 'Group not found.' });

  const idx = (g.members || []).findIndex((m) => m.userId === req.params.userId);
  if (req.body?.action === 'remove') {
    if (idx >= 0) g.members.splice(idx, 1);
    saveDb();
    return res.json({ removed: true });
  }

  if (idx < 0) return res.status(404).json({ error: 'Member not found in group.' });
  if (['approved', 'pending'].includes(req.body?.status)) {
    g.members[idx].status = req.body.status;
  }
  if (req.body?.roleId && (g.roles || []).some((r) => r.id === req.body.roleId)) {
    g.members[idx].roleId = req.body.roleId;
  }

  const targetUser = db.users.find((u) => u.id === req.params.userId);
  logAudit('GROUP_MEMBER_UPDATE', req.user.username, `${targetUser?.username || req.params.userId} in ${g.name}`, `Status: ${g.members[idx].status}`);
  saveDb();
  res.json({ member: g.members[idx] });
});

app.post('/api/groups/:groupId/posts', requireAuth, (req, res) => {
  const db = getDb();
  const g = (db.groups || []).find((x) => x.id === req.params.groupId);
  if (!g) return res.status(404).json({ error: 'Group not found.' });
  const content = String(req.body?.content || '').trim();
  if (content.length < 2) return res.status(400).json({ error: 'Post cannot be empty.' });

  g.posts = g.posts || [];
  const post = { id: genId('gp'), authorId: req.user.id, content, createdAt: new Date().toISOString(), likes: [] };
  g.posts.unshift(post);
  saveDb();
  res.status(201).json({ post });
});

app.post('/api/groups/:groupId/discussions', requireAuth, (req, res) => {
  const db = getDb();
  const g = (db.groups || []).find((x) => x.id === req.params.groupId);
  if (!g) return res.status(404).json({ error: 'Group not found.' });
  const title = String(req.body?.title || '').trim();
  const content = String(req.body?.content || '').trim();
  if (title.length < 3 || content.length < 4) return res.status(400).json({ error: 'Title and content are required.' });

  g.discussions = g.discussions || [];
  const disc = { id: genId('gd'), title, content, authorId: req.user.id, createdAt: new Date().toISOString(), replies: [] };
  g.discussions.unshift(disc);
  saveDb();
  res.status(201).json({ discussion: disc });
});

app.post('/api/groups/:groupId/events', requireStaff, (req, res) => {
  const db = getDb();
  const g = (db.groups || []).find((x) => x.id === req.params.groupId);
  if (!g) return res.status(404).json({ error: 'Group not found.' });
  const title = String(req.body?.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Event title is required.' });
  g.events = g.events || [];
  const ev = {
    id: genId('ge'),
    title,
    date: String(req.body?.date || new Date().toISOString().slice(0, 10)),
    description: String(req.body?.description || '').trim(),
    createdBy: req.user.id
  };
  g.events.unshift(ev);
  saveDb();
  res.status(201).json({ event: ev });
});

app.post('/api/groups/:groupId/resources', requireStaff, (req, res) => {
  const db = getDb();
  const g = (db.groups || []).find((x) => x.id === req.params.groupId);
  if (!g) return res.status(404).json({ error: 'Group not found.' });
  const title = String(req.body?.title || '').trim();
  const url = String(req.body?.url || '').trim();
  if (!title || !url) return res.status(400).json({ error: 'Title and URL are required.' });
  g.resources = g.resources || [];
  const resItem = { id: genId('gr'), title, url, description: String(req.body?.description || '').trim(), createdBy: req.user.id };
  g.resources.unshift(resItem);
  saveDb();
  res.status(201).json({ resource: resItem });
});

app.get('/api/roblox/groups', requireRobloxApiKey, (req, res) => {
  const db = getDb();
  const list = (db.groups || []).map((g) => ({
    id: g.id,
    name: g.name,
    robloxDivisionName: g.robloxDivisionName,
    robloxUniformSet: g.robloxUniformSet,
    roles: g.roles
  }));
  res.json({ groups: list });
});

app.get('/api/roblox/whitelist', requireRobloxApiKey, (req, res) => {
  const db = getDb();
  const list = db.users
    .filter((u) => u.roblox?.linked && u.whitelist?.status === 'whitelisted')
    .map((u) => ({
      robloxId: u.roblox.userId,
      robloxUsername: u.roblox.username,
      forumUsername: u.username,
      role: u.role
    }));
  res.json({ count: list.length, whitelist: list });
});

app.post('/api/roblox/verify', requireRobloxApiKey, (req, res) => {
  const db = getDb();
  const code = String(req.body?.code || '').trim().toUpperCase();
  const userId = String(req.body?.userId || '').trim();
  const username = String(req.body?.username || '').trim();

  if (!code || !userId || !username) {
    return res.status(400).json({ success: false, error: 'code, userId, and username are required.' });
  }

  const user = db.users.find((u) => (u.roblox?.verifyCode || '').toUpperCase() === code);
  if (!user) {
    return res.status(404).json({ success: false, error: 'Invalid or expired verification code.' });
  }

  const now = new Date().toISOString();
  user.roblox = {
    linked: true,
    userId,
    username,
    displayName: username,
    linkedAt: now,
    verifyCode: null,
    pendingUsername: null,
    pendingUserId: null
  };

  if (user.whitelist?.status !== 'blacklisted') {
    user.whitelist = db.settings.autoWhitelistOnLink
      ? { status: 'whitelisted', updatedAt: now, updatedBy: 'ROBLOX-GAME', reason: 'Verified in-game & auto-whitelisted' }
      : { status: 'pending', updatedAt: now, updatedBy: 'ROBLOX-GAME', reason: 'Verified in-game — awaiting staff approval' };
  }

  logAudit('ROBLOX_INGAME_VERIFY', username, user.username, `Linked in-game via code ${code}`);
  saveDb();

  res.json({
    success: true,
    forumUsername: user.username,
    whitelistStatus: user.whitelist.status,
    allowed: user.whitelist.status === 'whitelisted'
  });
});

app.post('/api/roblox/heartbeat', requireRobloxApiKey, (req, res) => {
  const db = getDb();
  db.settings.lastHeartbeat = new Date().toISOString();
  db.settings.livePlayers = Math.max(0, Number(req.body?.players || 0));
  db.settings.liveServers = Math.max(0, Number(req.body?.servers || 1));
  saveDb();
  res.json({ ok: true, serverTime: db.settings.lastHeartbeat });
});

// SPA fallback
app.get(/^(?!\/api\/).*/, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n================================================`);
  console.log(`  TDW Network Forum & Roblox API Server`);
  console.log(`  Running at: http://localhost:${PORT}`);
  console.log(`  Roblox API: http://localhost:${PORT}/api/roblox/whitelist/check`);
  console.log(`================================================\n`);
});
