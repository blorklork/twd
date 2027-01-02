const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function genId(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function genInviteCode(prefix = 'TDW') {
  const part = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${part()}-${part()}`;
}

function genVerifyCode() {
  const part = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `TDW-LINK-${part()}${part()}`;
}

function createInitialData() {
  const now = new Date().toISOString();
  const adminId = genId('usr');
  const modId = genId('usr');
  const member1Id = genId('usr');
  const member2Id = genId('usr');
  const member3Id = genId('usr');

  const adminPass = process.env.DEFAULT_ADMIN_PASS || 'TDWAdmin2027!';
  const adminEmail = process.env.DEFAULT_ADMIN_EMAIL || 'admin@tdw.network';
  const adminUser = process.env.DEFAULT_ADMIN_USER || 'Admin';

  const demoHash = bcrypt.hashSync('Member123!', 10);
  const adminHash = bcrypt.hashSync(adminPass, 10);

  const apiKey = process.env.ROBLOX_API_KEY || `tdw_rblx_${crypto.randomBytes(16).toString('hex')}`;

  return {
    settings: {
      siteName: 'TDW Network',
      siteTagline: 'Invite-Only Roblox Community & Forum',
      noticeBanner: 'TDW Network is a fictional Roblox roleplay community. Join our official Discord server for announcements & invites.',
      discordUrl: 'https://discord.gg/tdw-network',
      gameUrl: 'https://www.roblox.com/games/0000000000/TDW-Network',
      placeId: '0000000000',
      autoWhitelistOnLink: false,
      requireInviteToRegister: true,
      robloxApiKey: apiKey,
      lastHeartbeat: null,
      livePlayers: 0,
      liveServers: 0
    },
    users: [
      {
        id: adminId,
        username: adminUser,
        email: adminEmail,
        passwordHash: adminHash,
        role: 'admin',
        avatarColor: '#5b8def',
        title: 'Network Administrator',
        joinedAt: new Date(Date.now() - 86400000 * 120).toISOString(),
        lastSeen: now,
        invitedBy: null,
        inviteCodeUsed: 'SYSTEM',
        roblox: {
          linked: true,
          userId: '1',
          username: 'TDW_Director',
          displayName: 'TDW Director',
          linkedAt: now,
          verifyCode: null,
          pendingUsername: null,
          pendingUserId: null
        },
        whitelist: {
          status: 'whitelisted', // 'none' | 'pending' | 'whitelisted' | 'blacklisted'
          updatedAt: now,
          updatedBy: 'SYSTEM',
          reason: 'Founder Account'
        },
        messagesCount: 24,
        threadsCount: 5,
        reactionsReceived: 48
      },
      {
        id: modId,
        username: 'Neralium',
        email: 'neralium@tdw.network',
        passwordHash: demoHash,
        role: 'staff',
        avatarColor: '#c084fc',
        title: 'TDW Forum Staff',
        joinedAt: new Date(Date.now() - 86400000 * 90).toISOString(),
        lastSeen: now,
        invitedBy: adminId,
        inviteCodeUsed: 'TDW-STAFF-01',
        roblox: {
          linked: true,
          userId: '24581920',
          username: 'Neralium_RBLX',
          displayName: 'Neralium',
          linkedAt: now,
          verifyCode: null,
          pendingUsername: null,
          pendingUserId: null
        },
        whitelist: {
          status: 'whitelisted',
          updatedAt: now,
          updatedBy: adminUser,
          reason: 'Staff Verification'
        },
        messagesCount: 19,
        threadsCount: 2,
        reactionsReceived: 31
      },
      {
        id: member1Id,
        username: 'MarcusV',
        email: 'marcus@tdw.network',
        passwordHash: demoHash,
        role: 'member',
        avatarColor: '#34d399',
        title: 'Verified Member',
        joinedAt: new Date(Date.now() - 86400000 * 45).toISOString(),
        lastSeen: new Date(Date.now() - 60000 * 3).toISOString(),
        invitedBy: modId,
        inviteCodeUsed: 'TDW-DEMO-1001',
        roblox: {
          linked: true,
          userId: '88392014',
          username: 'Marcus_Builds',
          displayName: 'MarcusV',
          linkedAt: now,
          verifyCode: null,
          pendingUsername: null,
          pendingUserId: null
        },
        whitelist: {
          status: 'whitelisted',
          updatedAt: now,
          updatedBy: 'Neralium',
          reason: 'Approved application'
        },
        messagesCount: 14,
        threadsCount: 1,
        reactionsReceived: 12
      },
      {
        id: member2Id,
        username: 'KieranH',
        email: 'kieran@tdw.network',
        passwordHash: demoHash,
        role: 'member',
        avatarColor: '#f59e0b',
        title: 'Member',
        joinedAt: new Date(Date.now() - 86400000 * 12).toISOString(),
        lastSeen: new Date(Date.now() - 60000 * 2).toISOString(),
        invitedBy: adminId,
        inviteCodeUsed: 'TDW-DEMO-1002',
        roblox: {
          linked: true,
          userId: '99124851',
          username: 'Kieran_Plays',
          displayName: 'Kieran',
          linkedAt: now,
          verifyCode: null,
          pendingUsername: null,
          pendingUserId: null
        },
        whitelist: {
          status: 'pending',
          updatedAt: now,
          updatedBy: 'SYSTEM',
          reason: 'Awaiting staff whitelist approval'
        },
        messagesCount: 5,
        threadsCount: 0,
        reactionsReceived: 3
      },
      {
        id: member3Id,
        username: 'EliasR',
        email: 'elias@tdw.network',
        passwordHash: demoHash,
        role: 'member',
        avatarColor: '#ef4444',
        title: 'New Member',
        joinedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
        lastSeen: new Date(Date.now() - 60000 * 40).toISOString(),
        invitedBy: member1Id,
        inviteCodeUsed: 'TDW-DEMO-1003',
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
          reason: 'Roblox account not linked yet'
        },
        messagesCount: 1,
        threadsCount: 0,
        reactionsReceived: 0
      }
    ],
    invites: [
      {
        id: genId('inv'),
        code: 'TDW-WELCOME-2027',
        createdBy: adminId,
        createdByUsername: adminUser,
        createdAt: now,
        maxUses: 10,
        uses: 0,
        usedBy: [],
        expiresAt: null,
        revoked: false,
        note: 'Starter public demo invite code'
      },
      {
        id: genId('inv'),
        code: 'TDW-VIP1-9942',
        createdBy: adminId,
        createdByUsername: adminUser,
        createdAt: now,
        maxUses: 1,
        uses: 0,
        usedBy: [],
        expiresAt: null,
        revoked: false,
        note: 'Single-use VIP invite'
      },
      {
        id: genId('inv'),
        code: 'TDW-TEST-4410',
        createdBy: modId,
        createdByUsername: 'Neralium',
        createdAt: now,
        maxUses: 5,
        uses: 0,
        usedBy: [],
        expiresAt: null,
        revoked: false,
        note: 'Community tester wave'
      }
    ],
    categories: [
      {
        id: 'cat_information',
        name: 'Information',
        description: 'Here you can link your Roblox, find game link, etc.',
        order: 1
      },
      {
        id: 'cat_community',
        name: 'Community & Roleplay',
        description: 'General discussion, group coordination, suggestions, and member support.',
        order: 2
      }
    ],
    forums: [
      {
        id: 'announcements',
        categoryId: 'cat_information',
        name: 'Announcements',
        description: 'Official news, patch releases, and community updates from TDW staff.',
        icon: 'file',
        type: 'forum',
        order: 1
      },
      {
        id: 'development',
        categoryId: 'cat_information',
        name: 'Development',
        description: 'Sneak peeks, build logs, scripting updates, and roadmap discussions.',
        icon: 'code',
        type: 'forum',
        order: 2
      },
      {
        id: 'rules',
        categoryId: 'cat_information',
        name: 'Rules',
        description: 'Community guidelines, roleplay expectations, and forum conduct.',
        icon: 'shield',
        type: 'forum',
        order: 3
      },
      {
        id: 'controls',
        categoryId: 'cat_information',
        name: 'Controls',
        description: 'A list of game controls and keybinds for PC and mobile players.',
        icon: 'sliders',
        type: 'forum',
        order: 4
      },
      {
        id: 'documents',
        categoryId: 'cat_information',
        name: 'Documents',
        description: 'Official handbooks, lore archives, and verified community documents.',
        icon: 'doc',
        type: 'forum',
        order: 5
      },
      {
        id: 'blacklists',
        categoryId: 'cat_information',
        name: 'Blacklists',
        description: 'Public archive of revoked accounts and community blacklist records.',
        icon: 'ban',
        type: 'forum',
        order: 6
      },
      {
        id: 'polls',
        categoryId: 'cat_information',
        name: 'Polls',
        description: 'Vote on upcoming features, events, and server changes.',
        icon: 'poll',
        type: 'forum',
        order: 7
      },
      {
        id: 'discord',
        categoryId: 'cat_information',
        name: 'Discord',
        description: 'Link to our current Discord server.',
        icon: 'discord',
        type: 'link',
        externalUrl: 'https://discord.gg/tdw-network',
        order: 8
      },
      {
        id: 'game-link',
        categoryId: 'cat_information',
        name: 'Game Link',
        description: 'Here you can find the updated game link and launch directly into it.',
        icon: 'gamepad',
        type: 'route',
        route: 'game-link',
        order: 9
      },
      {
        id: 'general',
        categoryId: 'cat_community',
        name: 'General Discussion',
        description: 'Chat about anything related to TDW Network and Roblox.',
        icon: 'chat',
        type: 'forum',
        order: 1
      },
      {
        id: 'introductions',
        categoryId: 'cat_community',
        name: 'Introductions',
        description: 'New to the network? Introduce yourself to the community here.',
        icon: 'user',
        type: 'forum',
        order: 2
      },
      {
        id: 'suggestions',
        categoryId: 'cat_community',
        name: 'Suggestions & Feedback',
        description: 'Propose new features, map updates, or forum improvements.',
        icon: 'bulb',
        type: 'forum',
        order: 3
      },
      {
        id: 'support',
        categoryId: 'cat_community',
        name: 'Whitelist Support',
        description: 'Need help linking your Roblox account or checking whitelist status?',
        icon: 'help',
        type: 'forum',
        order: 4
      }
    ],
    threads: [
      {
        id: 'thr_welcome',
        forumId: 'announcements',
        title: 'Welcome to the New TDW Network Forum & Whitelist System',
        prefix: 'Announcement',
        prefixColor: '#ef4444',
        authorId: adminId,
        pinned: true,
        locked: false,
        views: 412,
        createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
        updatedAt: new Date(Date.now() - 86400000 * 1).toISOString(),
        posts: [
          {
            id: genId('pst'),
            authorId: adminId,
            content: 'Welcome to **TDW Network**!\n\nTo play the Roblox experience, every member must complete our 4-step onboarding process:\n1. **Get an Invite** from an existing community member or staff.\n2. **Register on the Forum** using your invite code, username, email, and password.\n3. **Link Your Roblox Account** from the `Game Link` or `Link Roblox` page.\n4. **Get Whitelisted** — once verified and approved by staff in the Admin Panel, you can launch straight into the game!\n\nOur API server syncs directly with Roblox in real time. Enjoy your stay!',
            createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
            likes: [modId, member1Id, member2Id]
          },
          {
            id: genId('pst'),
            authorId: modId,
            content: 'If anyone runs into issues verifying their Roblox bio code or getting assigned to a group, feel free to drop a message in the chatbox or open a thread in **Whitelist Support**.',
            createdAt: new Date(Date.now() - 86400000 * 9).toISOString(),
            likes: [adminId, member1Id]
          }
        ]
      },
      {
        id: 'thr_devlog_1',
        forumId: 'development',
        title: 'Devlog #14 — Live API Whitelist Bridge & Assembly Hall Lighting',
        prefix: 'Dev',
        prefixColor: '#3b82f6',
        authorId: adminId,
        pinned: false,
        locked: false,
        views: 268,
        createdAt: new Date(Date.now() - 86400000 * 6).toISOString(),
        updatedAt: new Date(Date.now() - 86400000 * 3).toISOString(),
        posts: [
          {
            id: genId('pst'),
            authorId: adminId,
            content: 'We have completed the integration between the TDW web forum and the Roblox `HttpService` whitelist endpoint:\n\n- Instant `GET /api/roblox/whitelist/check?userId=` verification on `PlayerAdded`\n- In-game verification code support (`POST /api/roblox/verify`)\n- Real-time server heartbeat so live player counts appear right on the homepage\n\nMore visual upgrades for the main hall are coming this week.',
            createdAt: new Date(Date.now() - 86400000 * 6).toISOString(),
            likes: [modId, member1Id]
          }
        ]
      },
      {
        id: 'thr_rules_1',
        forumId: 'rules',
        title: 'Official Community & In-Game Rules (Updated 2027)',
        prefix: 'Guide',
        prefixColor: '#10b981',
        authorId: adminId,
        pinned: true,
        locked: true,
        views: 530,
        createdAt: new Date(Date.now() - 86400000 * 14).toISOString(),
        updatedAt: new Date(Date.now() - 86400000 * 14).toISOString(),
        posts: [
          {
            id: genId('pst'),
            authorId: adminId,
            content: 'Please review the core rules before participating on the forum or in-game:\n\n1. **Respect Everyone** — Harassment, slurs, hate speech, and toxic behavior result in immediate blacklisting.\n2. **No Invite Selling or Sharing** — Your invite codes are tied to your account history.\n3. **One Roblox Account Per Member** — Alt accounts without staff approval are prohibited.\n4. **Stay In Character** during formal events and follow staff instructions.\n5. **No Exploits** — Attempting to bypass the whitelist API or exploit inside Roblox results in a permanent ban.',
            createdAt: new Date(Date.now() - 86400000 * 14).toISOString(),
            likes: [modId]
          }
        ]
      },
      {
        id: 'thr_controls_1',
        forumId: 'controls',
        title: 'Complete Game Controls & Keybind Reference',
        prefix: 'Guide',
        prefixColor: '#10b981',
        authorId: modId,
        pinned: true,
        locked: false,
        views: 194,
        createdAt: new Date(Date.now() - 86400000 * 11).toISOString(),
        updatedAt: new Date(Date.now() - 86400000 * 11).toISOString(),
        posts: [
          {
            id: genId('pst'),
            authorId: modId,
            content: '**Standard Controls (PC):**\n- `W A S D` — Move\n- `Shift` — Sprint\n- `E` — Interact / Open Doors / Sit\n- `M` — Toggle Music & Ambient Audio\n- `Tab` — Player Roster & Group Tags\n- `/` — Open In-Game Chat\n- `F` — Focus / Emote Menu\n\nMobile users will automatically see touch buttons for Interact, Sprint, and Menu.',
            createdAt: new Date(Date.now() - 86400000 * 11).toISOString(),
            likes: [member1Id, member2Id]
          }
        ]
      },
      {
        id: 'thr_intro_1',
        forumId: 'introductions',
        title: 'Hey everyone! MarcusV here — glad to be whitelisted',
        prefix: 'Member',
        prefixColor: '#8b5cf6',
        authorId: member1Id,
        pinned: false,
        locked: false,
        views: 64,
        createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
        updatedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
        posts: [
          {
            id: genId('pst'),
            authorId: member1Id,
            content: 'Got my invite earlier this week and linked my Roblox account smoothly. Looking forward to the next community event!',
            createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
            likes: [adminId, modId]
          }
        ]
      }
    ],
    chatMessages: [
      {
        id: genId('msg'),
        authorId: modId,
        content: 'If you need help linking your Roblox account or getting accepted into a group, contact me — TDW Forum Staff.',
        createdAt: new Date(Date.now() - 60000 * 42).toISOString()
      },
      {
        id: genId('msg'),
        authorId: member1Id,
        content: 'Just tested the new whitelist API check in Studio, worked instantaneously on join!',
        createdAt: new Date(Date.now() - 60000 * 25).toISOString()
      },
      {
        id: genId('msg'),
        authorId: member2Id,
        content: 'Hey staff, I linked my Roblox profile just now. Waiting on whitelist approval when someone is free.',
        createdAt: new Date(Date.now() - 60000 * 14).toISOString()
      },
      {
        id: genId('msg'),
        authorId: adminId,
        content: 'Checking the Admin Panel queue right now! Welcome to everyone joining via the new invite wave.',
        createdAt: new Date(Date.now() - 60000 * 4).toISOString()
      }
    ],
    auditLogs: [
      {
        id: genId('log'),
        action: 'SYSTEM_INIT',
        actor: 'SYSTEM',
        target: 'Database',
        details: 'Initialized TDW Network database with default admin, categories, and sample invites.',
        createdAt: now
      }
    ],
    groups: [
      {
        id: 'grp_1',
        name: 'Assembly Guard',
        tagline: 'Ceremonial hall security and event coordination unit.',
        description: 'The Assembly Guard coordinates community ceremonies, manages hall access, and assists new members during scheduled Roblox sessions.',
        category: 'Factions',
        language: 'English (US)',
        privacy: 'request', // 'public' | 'request' | 'invite'
        avatarUrl: '/images/slide-1.jpg',
        bannerUrl: '/images/slide-4.jpg',
        accentColor: '#4c7ef3',
        robloxDivisionName: '',
        robloxUniformSet: '',
        views: 128,
        createdAt: now,
        createdBy: adminId,
        roles: [
          { id: 'role_ag_lead', name: 'Commander', color: '#f59e0b', robloxRankKey: '', isLeader: true, order: 1 },
          { id: 'role_ag_off', name: 'Officer', color: '#3b82f6', robloxRankKey: '', isLeader: false, order: 2 },
          { id: 'role_ag_mem', name: 'Member', color: '#94a3b8', robloxRankKey: '', isLeader: false, order: 3 }
        ],
        members: [
          { userId: adminId, roleId: 'role_ag_lead', status: 'approved', joinedAt: now },
          { userId: modId, roleId: 'role_ag_off', status: 'approved', joinedAt: now },
          { userId: member1Id, roleId: 'role_ag_mem', status: 'approved', joinedAt: now }
        ],
        posts: [
          {
            id: genId('gp'),
            authorId: adminId,
            content: 'Welcome to the Assembly Guard group page! Admins can edit the PFP, banner, roles, and Roblox Uniform/Overhead mapping anytime using the Edit Group button.',
            createdAt: now,
            likes: [modId]
          }
        ],
        discussions: [],
        events: [
          {
            id: genId('ge'),
            title: 'Weekly Hall Assembly',
            date: new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10),
            description: 'General community meetup inside the main hall.',
            createdBy: adminId
          }
        ],
        resources: []
      },
      {
        id: 'grp_2',
        name: 'Administration Corps',
        tagline: 'Network moderation, whitelist reviews, and technical operations.',
        description: 'Official staff group overseeing forum administration, invite distribution, and Roblox server integrations.',
        category: 'Administration',
        language: 'English (US)',
        privacy: 'invite',
        avatarUrl: '/images/slide-3.jpg',
        bannerUrl: '/images/slide-2.jpg',
        accentColor: '#a855f7',
        robloxDivisionName: '',
        robloxUniformSet: '',
        views: 94,
        createdAt: now,
        createdBy: adminId,
        roles: [
          { id: 'role_ac_dir', name: 'Director', color: '#ef4444', robloxRankKey: '', isLeader: true, order: 1 },
          { id: 'role_ac_mod', name: 'Moderator', color: '#a855f7', robloxRankKey: '', isLeader: false, order: 2 }
        ],
        members: [
          { userId: adminId, roleId: 'role_ac_dir', status: 'approved', joinedAt: now },
          { userId: modId, roleId: 'role_ac_mod', status: 'approved', joinedAt: now }
        ],
        posts: [],
        discussions: [],
        events: [],
        resources: []
      }
    ]
  };
}

let db = null;

function loadDb() {
  ensureDir();
  if (!fs.existsSync(DB_PATH)) {
    db = createInitialData();
    saveDb();
    console.log('[DB] Created initial database at', DB_PATH);
    console.log(`[DB] Default Admin -> username: "${db.users[0].username}" | email: "${db.users[0].email}" | password: "${process.env.DEFAULT_ADMIN_PASS || 'TDWAdmin2027!'}"`);
    console.log(`[DB] Starter Invite Code -> "TDW-WELCOME-2027"`);
  } else {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      db = JSON.parse(raw);
    } catch (err) {
      console.error('[DB] Failed to parse db.json, backing up and recreating:', err);
      fs.copyFileSync(DB_PATH, `${DB_PATH}.bak.${Date.now()}`);
      db = createInitialData();
      saveDb();
    }
    if (!Array.isArray(db.groups)) {
      db.groups = createInitialData().groups;
      saveDb();
    }
  }
  return db;
}

function saveDb() {
  ensureDir();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

function getDb() {
  if (!db) loadDb();
  return db;
}

function logAudit(action, actor, target, details) {
  const data = getDb();
  data.auditLogs.unshift({
    id: genId('log'),
    action,
    actor,
    target,
    details,
    createdAt: new Date().toISOString()
  });
  if (data.auditLogs.length > 200) {
    data.auditLogs = data.auditLogs.slice(0, 200);
  }
}

function getUserGroupBadges(userId) {
  const data = getDb();
  const badges = [];
  for (const g of data.groups || []) {
    const m = (g.members || []).find((x) => x.userId === userId && x.status === 'approved');
    if (!m) continue;
    const role = (g.roles || []).find((r) => r.id === m.roleId) || (g.roles || [])[0];
    badges.push({
      groupId: g.id,
      groupName: g.name,
      roleId: role?.id || '',
      roleName: role?.name || 'Member',
      roleColor: role?.color || g.accentColor || '#4c7ef3',
      robloxDivisionName: g.robloxDivisionName || '',
      robloxUniformSet: g.robloxUniformSet || '',
      robloxRankKey: role?.robloxRankKey || ''
    });
  }
  return badges;
}

function sanitizeUser(user, includePrivate = false) {
  if (!user) return null;
  const base = {
    id: user.id,
    username: user.username,
    role: user.role,
    avatarColor: user.avatarColor,
    avatarUrl: user.avatarUrl || '',
    bannerUrl: user.bannerUrl || '',
    bio: user.bio || '',
    gender: user.gender || 'Male',
    title: user.title,
    joinedAt: user.joinedAt,
    lastSeen: user.lastSeen,
    roblox: user.roblox ? {
      linked: Boolean(user.roblox.linked),
      userId: user.roblox.userId,
      username: user.roblox.username,
      displayName: user.roblox.displayName,
      avatarUrl: user.roblox.avatarUrl || null,
      linkedAt: user.roblox.linkedAt,
      ...(includePrivate ? {
        verifyCode: user.roblox.verifyCode,
        pendingUsername: user.roblox.pendingUsername,
        pendingUserId: user.roblox.pendingUserId,
        pendingDisplayName: user.roblox.pendingDisplayName || null,
        pendingAvatarUrl: user.roblox.pendingAvatarUrl || null
      } : {})
    } : { linked: false },
    whitelist: user.whitelist || { status: 'none' },
    groupBadges: getUserGroupBadges(user.id),
    messagesCount: user.messagesCount || 0,
    threadsCount: user.threadsCount || 0,
    reactionsReceived: user.reactionsReceived || 0
  };
  if (includePrivate) {
    base.email = user.email;
    base.invitedBy = user.invitedBy;
    base.inviteCodeUsed = user.inviteCodeUsed;
  }
  return base;
}

module.exports = {
  loadDb,
  saveDb,
  getDb,
  genId,
  genInviteCode,
  genVerifyCode,
  logAudit,
  sanitizeUser,
  getUserGroupBadges
};
