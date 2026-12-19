'use strict';

const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const multer = require('multer');

// --- Configuration ---
const PORT = parseInt(process.env.PORT, 10) || 3000;
const COOKIE_SECURE = process.env.COOKIE_SECURE === '1';
const MAX_VIDEO_MB = Math.max(1, parseInt(process.env.MAX_VIDEO_MB, 10) || 200);
const MAX_VIDEO_BYTES = MAX_VIDEO_MB * 1024 * 1024;
const MAX_LOGO_BYTES = 10 * 1024 * 1024;
const TOKEN_COOKIE_NAME = 'grudge27_token';
const TOKEN_EXPIRY = '7d';
const TOKEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const SPORTS = [
  { id: 'basketball', label: 'Basketball' },
  { id: 'volleyball', label: 'Volleyball' },
  { id: 'badminton', label: 'Badminton' },
  { id: 'tug-of-war', label: 'Tug of War' },
  { id: 'cricket', label: 'Cricket' },
  { id: 'football', label: 'Football' },
  { id: 'relay-4x100m', label: '4*100m Relay' },
];
const VALID_SPORT_IDS = new Set(SPORTS.map((s) => s.id));
const VALID_FIXTURE_STAGES = new Set([
  'group_a',
  'group_b',
  'quarterfinal',
  'semifinal',
  'final',
]);
const THREE_POINT_FINAL_SPORTS = new Set([
  'badminton',
  'volleyball',
  'cricket',
  'tug-of-war',
  'basketball',
  'football',
]);
const BADMINTON_EVENTS = [
  { key: 'mixed_doubles', label: 'Mixed Doubles' },
  { key: 'mens_doubles', label: "Men's Doubles" },
  { key: 'mens_doubles_tie', label: "Men's Doubles — Tie / Third Rubber" },
];

const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const LOGOS_DIR = path.join(UPLOADS_DIR, 'logos');
const PUBLIC_DIR = path.join(__dirname, 'public');
const DB_PATH = path.join(DATA_DIR, 'grudge27.db');
const SECRET_PATH = path.join(DATA_DIR, '.jwt_secret');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(LOGOS_DIR, { recursive: true });

function loadJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
    return process.env.JWT_SECRET.trim();
  }
  if (fs.existsSync(SECRET_PATH)) {
    const existing = fs.readFileSync(SECRET_PATH, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(SECRET_PATH, generated, { encoding: 'utf8', mode: 0o600 });
  return generated;
}

const JWT_SECRET = loadJwtSecret();

// --- Database Setup & Idempotent Migrations ---
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    logo_filename TEXT,
    owner_name TEXT NOT NULL DEFAULT '',
    manager_name TEXT NOT NULL DEFAULT '',
    marquee_player TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    is_marquee INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_a_id INTEGER NOT NULL,
    team_b_id INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('upcoming', 'completed')),
    score_a INTEGER,
    score_b INTEGER,
    match_time TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (team_a_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (team_b_id) REFERENCES teams(id) ON DELETE CASCADE,
    CHECK (team_a_id != team_b_id)
  );

  CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sport TEXT NOT NULL DEFAULT 'basketball',
    author TEXT NOT NULL,
    text TEXT NOT NULL DEFAULT '',
    video_filename TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS group_assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sport TEXT NOT NULL,
    group_name TEXT NOT NULL CHECK (group_name IN ('A', 'B')),
    team_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    UNIQUE (sport, team_id)
  );

  CREATE TABLE IF NOT EXISTS fixtures (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sport TEXT NOT NULL,
    stage TEXT NOT NULL CHECK (stage IN ('group_a', 'group_b', 'quarterfinal', 'semifinal', 'final')),
    match_label TEXT NOT NULL DEFAULT '',
    team_a_id INTEGER,
    team_b_id INTEGER,
    status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'completed')),
    score_a INTEGER,
    score_b INTEGER,
    winner_team_id INTEGER,
    match_time TEXT,
    next_fixture_id INTEGER,
    next_slot TEXT CHECK (next_slot IN ('a', 'b')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    badminton_data TEXT,
    sport_data TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (team_a_id) REFERENCES teams(id) ON DELETE SET NULL,
    FOREIGN KEY (team_b_id) REFERENCES teams(id) ON DELETE SET NULL,
    FOREIGN KEY (winner_team_id) REFERENCES teams(id) ON DELETE SET NULL,
    FOREIGN KEY (next_fixture_id) REFERENCES fixtures(id) ON DELETE SET NULL
  );
`);

function ensureColumn(tableName, columnName, alterSql) {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
  if (!cols.some((c) => c.name === columnName)) {
    db.exec(alterSql);
  }
}

ensureColumn('teams', 'logo_filename', `ALTER TABLE teams ADD COLUMN logo_filename TEXT`);
ensureColumn('teams', 'owner_name', `ALTER TABLE teams ADD COLUMN owner_name TEXT NOT NULL DEFAULT ''`);
ensureColumn('teams', 'manager_name', `ALTER TABLE teams ADD COLUMN manager_name TEXT NOT NULL DEFAULT ''`);
ensureColumn('teams', 'marquee_player', `ALTER TABLE teams ADD COLUMN marquee_player TEXT NOT NULL DEFAULT ''`);
ensureColumn(
  'announcements',
  'sport',
  `ALTER TABLE announcements ADD COLUMN sport TEXT NOT NULL DEFAULT 'basketball'`
);
ensureColumn('fixtures', 'badminton_data', `ALTER TABLE fixtures ADD COLUMN badminton_data TEXT`);
ensureColumn('fixtures', 'sport_data', `ALTER TABLE fixtures ADD COLUMN sport_data TEXT`);

db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('subtitle', ?)`).run('Where Legends Clash');

// --- Helpers ---
function nowIso() {
  return new Date().toISOString();
}

function parsePositiveInt(val) {
  if (val === undefined || val === null) return null;
  const str = String(val).trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function parseNonNegativeInt(val) {
  if (val === undefined || val === null) return null;
  const str = String(val).trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  return Number.isSafeInteger(num) && num >= 0 ? num : null;
}

function safeJsonParse(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function safeDeleteFile(baseDir, filename) {
  if (!filename) return;
  const base = path.basename(filename);
  const fullPath = path.resolve(baseDir, base);
  const root = path.resolve(baseDir);
  if (!fullPath.startsWith(root + path.sep)) return;
  try {
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch (err) {
    console.error('Failed to delete file:', err.message);
  }
}

function deleteVideoFile(filename) {
  safeDeleteFile(UPLOADS_DIR, filename);
}

function deleteLogoFile(filename) {
  safeDeleteFile(LOGOS_DIR, filename);
}

function logoUrlFor(filename) {
  return filename ? `/uploads/logos/${encodeURIComponent(filename)}` : null;
}

function getSubtitle() {
  const row = db.prepare(`SELECT value FROM settings WHERE key = 'subtitle'`).get();
  return row ? row.value : 'Where Legends Clash';
}

const MAX_TEAMS = 8;
const MAX_ADDITIONAL_PLAYERS = 12;

function getTeams() {
  const rows = db
    .prepare(
      `SELECT id, name, logo_filename, owner_name, manager_name, marquee_player, created_at
       FROM teams
       ORDER BY name COLLATE NOCASE ASC`
    )
    .all();

  const playerRows = db
    .prepare(
      `SELECT id, team_id, name, created_at
       FROM players
       ORDER BY id ASC`
    )
    .all();

  const playersByTeam = new Map();
  for (const p of playerRows) {
    if (!playersByTeam.has(p.team_id)) playersByTeam.set(p.team_id, []);
    playersByTeam.get(p.team_id).push({
      id: p.id,
      team_id: p.team_id,
      name: p.name,
      role: 'player',
      created_at: p.created_at,
    });
  }

  return rows.map((r) => {
    const players = playersByTeam.get(r.id) || [];
    const ownerName = r.owner_name || '';
    const managerName = r.manager_name || '';
    const marqueePlayer = r.marquee_player || '';

    const playingRoster = [];
    if (managerName) {
      playingRoster.push({ id: null, name: managerName, role: 'manager' });
    }
    if (marqueePlayer) {
      playingRoster.push({ id: null, name: marqueePlayer, role: 'marquee' });
    }
    for (const p of players) {
      playingRoster.push(p);
    }

    return {
      id: r.id,
      name: r.name,
      logo_url: logoUrlFor(r.logo_filename),
      owner_name: ownerName,
      manager_name: managerName,
      marquee_player: marqueePlayer,
      players,
      player_count: players.length,
      playing_roster: playingRoster,
      playing_count: playingRoster.length,
      created_at: r.created_at,
    };
  });
}

function getStandings() {
  const teams = db
    .prepare(`SELECT id, name, logo_filename FROM teams ORDER BY name COLLATE NOCASE ASC`)
    .all();
  const completedMatches = db
    .prepare(`
      SELECT NULL AS sport, NULL AS stage, team_a_id, team_b_id, score_a, score_b, NULL AS winner_team_id, NULL AS sport_data
      FROM matches
      WHERE status = 'completed'
      UNION ALL
      SELECT sport, stage, team_a_id, team_b_id, score_a, score_b, winner_team_id, sport_data
      FROM fixtures
      WHERE status = 'completed'
    `)
    .all();

  const table = new Map();
  for (const t of teams) {
    table.set(t.id, {
      id: t.id,
      name: t.name,
      logo_url: logoUrlFor(t.logo_filename),
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      points: 0,
    });
  }

  for (const m of completedMatches) {
    if (m.sport === 'relay-4x100m') {
      const sData = m.sport_data ? safeJsonParse(m.sport_data) : null;
      const entries = sData && Array.isArray(sData.entries) ? sData.entries : [];
      const isFinal = m.stage === 'final';
      for (const entry of entries) {
        const row = table.get(entry.team_id);
        if (!row || !entry.position) continue;
        row.played += 1;
        if (entry.position === 1) {
          row.won += 1;
          row.points += isFinal ? 3 : 4;
        } else if (entry.position === 2) {
          row.points += 2;
        } else {
          row.lost += 1;
        }
      }
      continue;
    }

    if (!m.team_a_id || !m.team_b_id) continue;
    const a = table.get(m.team_a_id);
    const b = table.get(m.team_b_id);
    if (!a || !b) continue;

    const hasScores = m.score_a !== null && m.score_a !== undefined && m.score_b !== null && m.score_b !== undefined;
    const sa = hasScores ? Number(m.score_a) : null;
    const sb = hasScores ? Number(m.score_b) : null;

    let outcome = null; // 'a' | 'b' | 'draw'
    if (hasScores) {
      if (sa > sb) outcome = 'a';
      else if (sb > sa) outcome = 'b';
      else if (m.winner_team_id === m.team_a_id) outcome = 'a';
      else if (m.winner_team_id === m.team_b_id) outcome = 'b';
      else outcome = 'draw';
    } else if (m.winner_team_id === m.team_a_id) {
      outcome = 'a';
    } else if (m.winner_team_id === m.team_b_id) {
      outcome = 'b';
    } else {
      outcome = 'draw';
    }

    const winPoints = m.stage === 'final' && THREE_POINT_FINAL_SPORTS.has(m.sport) ? 3 : 2;

    a.played += 1;
    b.played += 1;

    if (outcome === 'a') {
      a.won += 1;
      a.points += winPoints;
      b.lost += 1;
    } else if (outcome === 'b') {
      b.won += 1;
      b.points += winPoints;
      a.lost += 1;
    } else {
      a.drawn += 1;
      b.drawn += 1;
      a.points += 1;
      b.points += 1;
    }
  }

  const list = Array.from(table.values());
  list.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.won !== a.won) return b.won - a.won;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });

  return list.map((row, idx) => ({
    rank: idx + 1,
    ...row,
  }));
}

function getMatches() {
  const fixtureRows = db
    .prepare(`
      SELECT
        f.id,
        f.sport,
        f.stage,
        f.match_label,
        f.team_a_id,
        f.team_b_id,
        ta.name AS team_a_name,
        tb.name AS team_b_name,
        ta.logo_filename AS team_a_logo,
        tb.logo_filename AS team_b_logo,
        f.status,
        f.score_a,
        f.score_b,
        f.winner_team_id,
        f.match_time,
        f.badminton_data,
        f.sport_data,
        f.created_at
      FROM fixtures f
      JOIN teams ta ON ta.id = f.team_a_id
      JOIN teams tb ON tb.id = f.team_b_id
      WHERE f.team_a_id IS NOT NULL AND f.team_b_id IS NOT NULL
      ORDER BY f.sort_order ASC, f.id ASC
    `)
    .all();

  const legacyRows = db
    .prepare(`
      SELECT
        m.id,
        NULL AS sport,
        NULL AS stage,
        NULL AS match_label,
        m.team_a_id,
        m.team_b_id,
        ta.name AS team_a_name,
        tb.name AS team_b_name,
        ta.logo_filename AS team_a_logo,
        tb.logo_filename AS team_b_logo,
        m.status,
        m.score_a,
        m.score_b,
        NULL AS winner_team_id,
        m.match_time,
        NULL AS badminton_data,
        NULL AS sport_data,
        m.created_at
      FROM matches m
      JOIN teams ta ON ta.id = m.team_a_id
      JOIN teams tb ON tb.id = m.team_b_id
      ORDER BY m.created_at DESC, m.id DESC
    `)
    .all();

  const mapped = [...fixtureRows, ...legacyRows].map((r) => ({
    id: r.id,
    sport: r.sport,
    stage: r.stage,
    match_label: r.match_label,
    team_a_id: r.team_a_id,
    team_b_id: r.team_b_id,
    team_a_name: r.team_a_name,
    team_b_name: r.team_b_name,
    team_a_logo_url: logoUrlFor(r.team_a_logo),
    team_b_logo_url: logoUrlFor(r.team_b_logo),
    status: r.status,
    score_a: r.score_a,
    score_b: r.score_b,
    winner_team_id: r.winner_team_id,
    match_time: r.match_time,
    badminton_data: r.badminton_data ? safeJsonParse(r.badminton_data) : null,
    sport_data: r.sport_data ? safeJsonParse(r.sport_data) : null,
    created_at: r.created_at,
  }));

  const upcoming = mapped
    .filter((r) => r.status === 'upcoming')
    .sort((a, b) => {
      if (a.match_time && b.match_time) return a.match_time.localeCompare(b.match_time);
      if (a.match_time) return -1;
      if (b.match_time) return 1;
      return a.id - b.id;
    });

  const completed = mapped
    .filter((r) => r.status === 'completed')
    .sort((a, b) => {
      if (a.match_time && b.match_time) return b.match_time.localeCompare(a.match_time);
      if (a.match_time) return -1;
      if (b.match_time) return 1;
      return b.id - a.id;
    });

  return [...upcoming, ...completed];
}

function getAnnouncements() {
  const rows = db
    .prepare(`
      SELECT id, sport, author, text, video_filename, created_at, updated_at
      FROM announcements
      ORDER BY created_at DESC, id DESC
    `)
    .all();

  return rows.map((r) => ({
    id: r.id,
    sport: VALID_SPORT_IDS.has(r.sport) ? r.sport : 'basketball',
    author: r.author,
    text: r.text,
    video_url: r.video_filename ? `/uploads/${encodeURIComponent(r.video_filename)}` : null,
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));
}

function getGroupsBySport() {
  const rows = db
    .prepare(`
      SELECT
        ga.id,
        ga.sport,
        ga.group_name,
        ga.team_id,
        t.name AS team_name,
        t.logo_filename
      FROM group_assignments ga
      JOIN teams t ON t.id = ga.team_id
      ORDER BY ga.id ASC
    `)
    .all();

  const grouped = {};
  for (const s of SPORTS) {
    grouped[s.id] = { A: [], B: [] };
  }

  for (const r of rows) {
    if (!grouped[r.sport]) continue;
    grouped[r.sport][r.group_name].push({
      assignment_id: r.id,
      team_id: r.team_id,
      name: r.team_name,
      logo_url: logoUrlFor(r.logo_filename),
    });
  }
  return grouped;
}

function getFixtures() {
  const rows = db
    .prepare(`
      SELECT
        f.id,
        f.sport,
        f.stage,
        f.match_label,
        f.team_a_id,
        f.team_b_id,
        ta.name AS team_a_name,
        tb.name AS team_b_name,
        ta.logo_filename AS team_a_logo,
        tb.logo_filename AS team_b_logo,
        f.status,
        f.score_a,
        f.score_b,
        f.winner_team_id,
        tw.name AS winner_name,
        f.match_time,
        f.next_fixture_id,
        f.next_slot,
        f.sort_order,
        f.badminton_data,
        f.sport_data,
        f.created_at
      FROM fixtures f
      LEFT JOIN teams ta ON ta.id = f.team_a_id
      LEFT JOIN teams tb ON tb.id = f.team_b_id
      LEFT JOIN teams tw ON tw.id = f.winner_team_id
      ORDER BY f.sort_order ASC, f.id ASC
    `)
    .all();

  const teamById = new Map();
  for (const t of getTeams()) {
    teamById.set(t.id, t);
  }

  return rows.map((r) => {
    const parsedSportData = r.sport_data ? safeJsonParse(r.sport_data) : null;
    if (parsedSportData && Array.isArray(parsedSportData.entries)) {
      parsedSportData.entries = parsedSportData.entries.map((e) => {
        const t = e.team_id ? teamById.get(e.team_id) : null;
        return {
          ...e,
          team_name: t ? t.name : null,
          logo_url: t ? t.logo_url : null,
        };
      });
    }
    return {
      id: r.id,
      sport: r.sport,
      stage: r.stage,
      match_label: r.match_label,
      team_a_id: r.team_a_id,
      team_b_id: r.team_b_id,
      team_a_name: r.team_a_name || null,
      team_b_name: r.team_b_name || null,
      team_a_logo_url: logoUrlFor(r.team_a_logo),
      team_b_logo_url: logoUrlFor(r.team_b_logo),
      status: r.status,
      score_a: r.score_a,
      score_b: r.score_b,
      winner_team_id: r.winner_team_id,
      winner_name: r.winner_name || null,
      match_time: r.match_time,
      next_fixture_id: r.next_fixture_id,
      next_slot: r.next_slot,
      sort_order: r.sort_order,
      badminton_data: r.badminton_data ? safeJsonParse(r.badminton_data) : null,
      sport_data: parsedSportData,
      created_at: r.created_at,
    };
  });
}

function advanceWinnerIfLinked(fixtureId) {
  const f = db
    .prepare(
      `SELECT id, sport, stage, status, winner_team_id, next_fixture_id, next_slot, sport_data FROM fixtures WHERE id = ?`
    )
    .get(fixtureId);
  if (!f || !f.next_fixture_id) return;

  const target = db
    .prepare(`SELECT id, sport, team_a_id, team_b_id, sport_data FROM fixtures WHERE id = ?`)
    .get(f.next_fixture_id);
  if (!target) return;

  if (f.sport === 'relay-4x100m') {
    const srcData = f.sport_data ? safeJsonParse(f.sport_data) : null;
    const srcEntries = srcData && Array.isArray(srcData.entries) ? srcData.entries : [];
    const first = srcEntries.find((e) => e.position === 1);
    const second = srcEntries.find((e) => e.position === 2);

    const tgtData = (target.sport_data ? safeJsonParse(target.sport_data) : null) || { entries: [] };
    const tgtEntries = Array.isArray(tgtData.entries) ? [...tgtData.entries] : [];
    while (tgtEntries.length < 4) {
      tgtEntries.push({ team_id: null, position: null, time: '' });
    }

    const baseIdx = f.next_slot === 'b' ? 2 : 0;
    tgtEntries[baseIdx] = {
      team_id: f.status === 'completed' && first ? first.team_id : null,
      position: tgtEntries[baseIdx] ? tgtEntries[baseIdx].position : null,
      time: tgtEntries[baseIdx] ? tgtEntries[baseIdx].time || '' : '',
    };
    tgtEntries[baseIdx + 1] = {
      team_id: f.status === 'completed' && second ? second.team_id : null,
      position: tgtEntries[baseIdx + 1] ? tgtEntries[baseIdx + 1].position : null,
      time: tgtEntries[baseIdx + 1] ? tgtEntries[baseIdx + 1].time || '' : '',
    };

    db.prepare(`UPDATE fixtures SET sport_data = ? WHERE id = ?`).run(
      JSON.stringify({ entries: tgtEntries }),
      target.id
    );
    return;
  }

  if (!f.next_slot) return;
  const nextTeamId = f.status === 'completed' ? f.winner_team_id : null;
  if (f.next_slot === 'a') {
    db.prepare(`UPDATE fixtures SET team_a_id = ? WHERE id = ?`).run(nextTeamId, target.id);
  } else {
    db.prepare(`UPDATE fixtures SET team_b_id = ? WHERE id = ?`).run(nextTeamId, target.id);
  }
}

function getPublicPayload() {
  return {
    subtitle: getSubtitle(),
    sports: SPORTS,
    teams: getTeams(),
    standings: getStandings(),
    matches: getMatches(),
    announcements: getAnnouncements(),
    groups: getGroupsBySport(),
    fixtures: getFixtures(),
  };
}

// --- Express App ---
const app = express();
if (process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 1);
}

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Serve uploaded videos and logos with range support
app.use(
  '/uploads',
  express.static(UPLOADS_DIR, {
    fallthrough: false,
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  })
);
app.use('/uploads', (err, _req, res, _next) => {
  res.status(err.status || 404).json({ error: 'Uploaded media not found.' });
});

app.use(express.static(PUBLIC_DIR));

// --- Rate Limiter (10 login attempts per 10 minutes per IP) ---
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;
const loginAttempts = new Map();

function loginRateLimiter(req, res, next) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const timestamps = (loginAttempts.get(ip) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);

  if (timestamps.length >= LOGIN_MAX_ATTEMPTS) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((LOGIN_WINDOW_MS - (now - oldest)) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    return res.status(429).json({
      error: `Too many login attempts. Try again in ${Math.ceil(retryAfterSec / 60)} minute(s).`,
    });
  }

  timestamps.push(now);
  loginAttempts.set(ip, timestamps);
  next();
}

setInterval(() => {
  const now = Date.now();
  for (const [ip, timestamps] of loginAttempts.entries()) {
    const fresh = timestamps.filter((ts) => now - ts < LOGIN_WINDOW_MS);
    if (fresh.length === 0) loginAttempts.delete(ip);
    else loginAttempts.set(ip, fresh);
  }
}, 5 * 60 * 1000).unref();

// --- Auth Helpers & Middleware ---
function issueAuthCookie(res, admin) {
  const token = jwt.sign(
    { sub: admin.id, username: admin.username },
    JWT_SECRET,
    { expiresIn: TOKEN_EXPIRY }
  );
  res.cookie(TOKEN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: COOKIE_SECURE,
    maxAge: TOKEN_MAX_AGE_MS,
    path: '/',
  });
}

function resolveAdminFromRequest(req) {
  const token = req.cookies && req.cookies[TOKEN_COOKIE_NAME];
  if (!token) return null;
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const admin = db
      .prepare(`SELECT id, username, created_at FROM admins WHERE id = ?`)
      .get(payload.sub);
    return admin || null;
  } catch {
    return null;
  }
}

function requireAuth(req, res, next) {
  const admin = resolveAdminFromRequest(req);
  if (!admin) {
    res.clearCookie(TOKEN_COOKIE_NAME, { path: '/' });
    return res.status(401).json({ error: 'Authentication required or session expired.' });
  }
  req.admin = admin;
  next();
}

// --- Multer Upload Configurations ---
const VIDEO_EXT_MAP = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/ogg': '.ogv',
  'video/quicktime': '.mov',
  'video/x-m4v': '.m4v',
  'video/x-matroska': '.mkv',
  'video/x-msvideo': '.avi',
};

const LOGO_EXT_MAP = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const videoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const rawExt = path.extname(file.originalname || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
    const mappedExt = VIDEO_EXT_MAP[file.mimetype] || (rawExt && rawExt.length <= 6 ? rawExt : '.mp4');
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${mappedExt}`);
  },
});

const uploadVideo = multer({
  storage: videoStorage,
  limits: { fileSize: MAX_VIDEO_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || !file.mimetype.startsWith('video/')) {
      const err = new Error('Only video files (video/*) are allowed.');
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

function handleVideoUpload(req, res, next) {
  uploadVideo.single('video')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: `Video exceeds maximum size of ${MAX_VIDEO_MB} MB.` });
      }
      return res.status(400).json({ error: err.message });
    }
    return res.status(err.status || 400).json({ error: err.message || 'Invalid video upload.' });
  });
}

const logoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, LOGOS_DIR),
  filename: (_req, file, cb) => {
    const mappedExt = LOGO_EXT_MAP[file.mimetype];
    if (!mappedExt) {
      return cb(new Error('Unsupported logo format. Use PNG, JPG, WebP, or GIF.'));
    }
    cb(null, `logo-${Date.now()}-${crypto.randomBytes(8).toString('hex')}${mappedExt}`);
  },
});

const uploadLogo = multer({
  storage: logoStorage,
  limits: { fileSize: MAX_LOGO_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || !LOGO_EXT_MAP[file.mimetype]) {
      const err = new Error('Team logo must be a PNG, JPG, WebP, or GIF image.');
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

function handleLogoUpload(req, res, next) {
  if (req.is('application/json')) return next();
  uploadLogo.single('logo')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: 'Team logo exceeds maximum size of 10 MB.' });
      }
      return res.status(400).json({ error: err.message });
    }
    return res.status(err.status || 400).json({ error: err.message || 'Invalid logo upload.' });
  });
}

// --- Public API ---
app.get('/api/public', (_req, res) => {
  res.json(getPublicPayload());
});

// --- Auth API ---
app.get('/api/auth/status', (req, res) => {
  const countRow = db.prepare(`SELECT COUNT(*) AS count FROM admins`).get();
  const hasAdmins = countRow.count > 0;
  const admin = resolveAdminFromRequest(req);
  if (!admin && req.cookies && req.cookies[TOKEN_COOKIE_NAME]) {
    res.clearCookie(TOKEN_COOKIE_NAME, { path: '/' });
  }
  res.json({
    hasAdmins,
    authenticated: Boolean(admin),
    admin: admin ? { id: admin.id, username: admin.username } : null,
  });
});

app.post('/api/auth/setup', (req, res) => {
  const countRow = db.prepare(`SELECT COUNT(*) AS count FROM admins`).get();
  if (countRow.count > 0) {
    return res.status(403).json({ error: 'Initial admin has already been created.' });
  }

  const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (username.length < 3 || username.length > 40) {
    return res.status(400).json({ error: 'Username must be between 3 and 40 characters.' });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }

  const passwordHash = bcrypt.hashSync(password, 12);
  const info = db
    .prepare(`INSERT INTO admins (username, password_hash, created_at) VALUES (?, ?, ?)`)
    .run(username, passwordHash, nowIso());

  const admin = { id: info.lastInsertRowid, username };
  issueAuthCookie(res, admin);
  res.status(201).json({ admin });
});

app.post('/api/auth/login', loginRateLimiter, (req, res) => {
  const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  const admin = db
    .prepare(`SELECT id, username, password_hash FROM admins WHERE username = ? COLLATE NOCASE`)
    .get(username);

  if (!admin || !bcrypt.compareSync(password, admin.password_hash)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  issueAuthCookie(res, admin);
  res.json({ admin: { id: admin.id, username: admin.username } });
});

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie(TOKEN_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

// --- Admin Data Bootstrap ---
app.get('/api/admin/data', requireAuth, (req, res) => {
  const admins = db
    .prepare(`SELECT id, username, created_at FROM admins ORDER BY created_at ASC, id ASC`)
    .all();

  res.json({
    admin: { id: req.admin.id, username: req.admin.username },
    maxVideoMb: MAX_VIDEO_MB,
    subtitle: getSubtitle(),
    sports: SPORTS,
    teams: getTeams(),
    standings: getStandings(),
    matches: getMatches(),
    announcements: getAnnouncements(),
    groups: getGroupsBySport(),
    fixtures: getFixtures(),
    admins,
  });
});

// --- Admin Teams (with Logo, Owner, Team Manager & Marquee Player) ---
app.post('/api/admin/teams', requireAuth, handleLogoUpload, (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const ownerName = typeof req.body.owner_name === 'string' ? req.body.owner_name.trim().slice(0, 60) : '';
  const managerName = typeof req.body.manager_name === 'string' ? req.body.manager_name.trim().slice(0, 60) : '';
  const marqueePlayer = typeof req.body.marquee_player === 'string' ? req.body.marquee_player.trim().slice(0, 60) : '';
  const logoFilename = req.file ? req.file.filename : null;

  if (!name || name.length > 60) {
    if (logoFilename) deleteLogoFile(logoFilename);
    return res.status(400).json({ error: 'Team name must be between 1 and 60 characters.' });
  }

  const teamCountRow = db.prepare(`SELECT COUNT(*) AS count FROM teams`).get();
  if (teamCountRow.count >= MAX_TEAMS) {
    if (logoFilename) deleteLogoFile(logoFilename);
    return res.status(400).json({ error: `GRUDGE '27 is capped at ${MAX_TEAMS} teams.` });
  }

  const existing = db.prepare(`SELECT id FROM teams WHERE name = ? COLLATE NOCASE`).get(name);
  if (existing) {
    if (logoFilename) deleteLogoFile(logoFilename);
    return res.status(409).json({ error: 'A team with that name already exists.' });
  }

  const info = db
    .prepare(
      `INSERT INTO teams (name, logo_filename, owner_name, manager_name, marquee_player, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(name, logoFilename, ownerName, managerName, marqueePlayer, nowIso());
  res.status(201).json({
    id: info.lastInsertRowid,
    name,
    owner_name: ownerName,
    manager_name: managerName,
    marquee_player: marqueePlayer,
    logo_url: logoUrlFor(logoFilename),
  });
});

app.put('/api/admin/teams/:id', requireAuth, handleLogoUpload, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    if (req.file) deleteLogoFile(req.file.filename);
    return res.status(400).json({ error: 'Invalid team ID.' });
  }

  const team = db
    .prepare(`SELECT id, name, logo_filename, owner_name, manager_name, marquee_player FROM teams WHERE id = ?`)
    .get(id);
  if (!team) {
    if (req.file) deleteLogoFile(req.file.filename);
    return res.status(404).json({ error: 'Team not found.' });
  }

  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > 60) {
    if (req.file) deleteLogoFile(req.file.filename);
    return res.status(400).json({ error: 'Team name must be between 1 and 60 characters.' });
  }

  const ownerName =
    typeof req.body.owner_name === 'string' ? req.body.owner_name.trim().slice(0, 60) : team.owner_name;
  const managerName =
    typeof req.body.manager_name === 'string' ? req.body.manager_name.trim().slice(0, 60) : team.manager_name;
  const marqueePlayer =
    typeof req.body.marquee_player === 'string'
      ? req.body.marquee_player.trim().slice(0, 60)
      : team.marquee_player;

  const conflict = db
    .prepare(`SELECT id FROM teams WHERE name = ? COLLATE NOCASE AND id != ?`)
    .get(name, id);
  if (conflict) {
    if (req.file) deleteLogoFile(req.file.filename);
    return res.status(409).json({ error: 'Another team with that name already exists.' });
  }

  const removeLogo = req.body.remove_logo === '1' || req.body.remove_logo === 'true';
  let nextLogo = team.logo_filename;
  if (req.file) {
    nextLogo = req.file.filename;
  } else if (removeLogo) {
    nextLogo = null;
  }

  db.prepare(
    `UPDATE teams SET name = ?, logo_filename = ?, owner_name = ?, manager_name = ?, marquee_player = ? WHERE id = ?`
  ).run(name, nextLogo, ownerName, managerName, marqueePlayer, id);

  if (team.logo_filename && (req.file || removeLogo)) {
    deleteLogoFile(team.logo_filename);
  }

  res.json({
    id,
    name,
    owner_name: ownerName,
    manager_name: managerName,
    marquee_player: marqueePlayer,
    logo_url: logoUrlFor(nextLogo),
  });
});

// --- Admin Players (Admin-only, capped at 12 added players; Team Manager + Marquee * = 14 total) ---
app.post('/api/admin/players', requireAuth, (req, res) => {
  const teamId = parsePositiveInt(req.body.team_id);
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';

  if (!teamId) {
    return res.status(400).json({ error: 'Please select a valid team.' });
  }
  if (!name || name.length > 60) {
    return res.status(400).json({ error: 'Player name must be between 1 and 60 characters.' });
  }

  const team = db
    .prepare(`SELECT id, manager_name, marquee_player FROM teams WHERE id = ?`)
    .get(teamId);
  if (!team) {
    return res.status(404).json({ error: 'Team not found.' });
  }

  const lower = name.toLowerCase();
  if (team.manager_name && team.manager_name.trim().toLowerCase() === lower) {
    return res.status(409).json({
      error: 'That person is already in the playing roster as Team Manager.',
    });
  }
  if (team.marquee_player && team.marquee_player.trim().toLowerCase() === lower) {
    return res.status(409).json({
      error: 'That person is already in the playing roster as Marquee Player (*).',
    });
  }

  const countRow = db.prepare(`SELECT COUNT(*) AS count FROM players WHERE team_id = ?`).get(teamId);
  if (countRow.count >= MAX_ADDITIONAL_PLAYERS) {
    return res.status(400).json({
      error: `Additional squad is capped at ${MAX_ADDITIONAL_PLAYERS} players (Team Manager and Marquee Player * fill the remaining 2 of 14 playing spots; Owner is non-playing).`,
    });
  }

  const dup = db
    .prepare(`SELECT id FROM players WHERE team_id = ? AND name = ? COLLATE NOCASE`)
    .get(teamId, name);
  if (dup) {
    return res.status(409).json({ error: 'That player is already on this team.' });
  }

  const info = db
    .prepare(`INSERT INTO players (team_id, name, is_marquee, created_at) VALUES (?, ?, 0, ?)`)
    .run(teamId, name, nowIso());

  res.status(201).json({
    id: info.lastInsertRowid,
    team_id: teamId,
    name,
  });
});

app.put('/api/admin/players/:id', requireAuth, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid player ID.' });

  const existing = db.prepare(`SELECT id, team_id, name FROM players WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'Player not found.' });

  const name = typeof req.body.name === 'string' ? req.body.name.trim() : existing.name;
  if (!name || name.length > 60) {
    return res.status(400).json({ error: 'Player name must be between 1 and 60 characters.' });
  }

  const team = db
    .prepare(`SELECT manager_name, marquee_player FROM teams WHERE id = ?`)
    .get(existing.team_id);
  const lower = name.toLowerCase();
  if (team && team.manager_name && team.manager_name.trim().toLowerCase() === lower) {
    return res.status(409).json({ error: 'That person is already listed as Team Manager.' });
  }
  if (team && team.marquee_player && team.marquee_player.trim().toLowerCase() === lower) {
    return res.status(409).json({ error: 'That person is already listed as Marquee Player (*).' });
  }

  const dup = db
    .prepare(`SELECT id FROM players WHERE team_id = ? AND name = ? COLLATE NOCASE AND id != ?`)
    .get(existing.team_id, name, id);
  if (dup) {
    return res.status(409).json({ error: 'Another player with that name is already on this team.' });
  }

  db.prepare(`UPDATE players SET name = ? WHERE id = ?`).run(name, id);
  res.json({ id, team_id: existing.team_id, name });
});

app.delete('/api/admin/players/:id', requireAuth, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid player ID.' });

  const existing = db.prepare(`SELECT id FROM players WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'Player not found.' });

  db.prepare(`DELETE FROM players WHERE id = ?`).run(id);
  res.json({ ok: true });
});

app.delete('/api/admin/teams/:id', requireAuth, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid team ID.' });

  const team = db.prepare(`SELECT id, logo_filename FROM teams WHERE id = ?`).get(id);
  if (!team) return res.status(404).json({ error: 'Team not found.' });

  db.prepare(`DELETE FROM teams WHERE id = ?`).run(id);
  if (team.logo_filename) {
    deleteLogoFile(team.logo_filename);
  }
  res.json({ ok: true });
});

// --- Admin Matches ---
function validateMatchBody(body) {
  const teamAId = parsePositiveInt(body.team_a_id);
  const teamBId = parsePositiveInt(body.team_b_id);
  const status = body.status === 'completed' || body.status === 'upcoming' ? body.status : null;
  const matchTime =
    typeof body.match_time === 'string' ? body.match_time.trim().slice(0, 64) : '';

  if (!teamAId || !teamBId) {
    return { error: 'Both Team A and Team B must be selected.' };
  }
  if (teamAId === teamBId) {
    return { error: 'Team A and Team B cannot be the same team.' };
  }
  if (!status) {
    return { error: 'Match status must be "completed" or "upcoming".' };
  }

  const teamA = db.prepare(`SELECT id FROM teams WHERE id = ?`).get(teamAId);
  const teamB = db.prepare(`SELECT id FROM teams WHERE id = ?`).get(teamBId);
  if (!teamA || !teamB) {
    return { error: 'One or both selected teams do not exist.' };
  }

  let scoreA = null;
  let scoreB = null;
  if (status === 'completed') {
    scoreA = parseNonNegativeInt(body.score_a);
    scoreB = parseNonNegativeInt(body.score_b);
    if (scoreA === null || scoreB === null) {
      return { error: 'Completed matches require whole number scores (0 or higher) for both teams.' };
    }
  }

  return {
    teamAId,
    teamBId,
    status,
    scoreA,
    scoreB,
    matchTime: matchTime || null,
  };
}

app.post('/api/admin/matches', requireAuth, (req, res) => {
  const validated = validateMatchBody(req.body);
  if (validated.error) return res.status(400).json({ error: validated.error });

  const info = db
    .prepare(`
      INSERT INTO matches (team_a_id, team_b_id, status, score_a, score_b, match_time, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      validated.teamAId,
      validated.teamBId,
      validated.status,
      validated.scoreA,
      validated.scoreB,
      validated.matchTime,
      nowIso()
    );

  res.status(201).json({ id: info.lastInsertRowid });
});

app.put('/api/admin/matches/:id', requireAuth, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid match ID.' });

  const existing = db.prepare(`SELECT id FROM matches WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'Match not found.' });

  const validated = validateMatchBody(req.body);
  if (validated.error) return res.status(400).json({ error: validated.error });

  db.prepare(`
    UPDATE matches
    SET team_a_id = ?, team_b_id = ?, status = ?, score_a = ?, score_b = ?, match_time = ?
    WHERE id = ?
  `).run(
    validated.teamAId,
    validated.teamBId,
    validated.status,
    validated.scoreA,
    validated.scoreB,
    validated.matchTime,
    id
  );

  res.json({ ok: true });
});

app.delete('/api/admin/matches/:id', requireAuth, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid match ID.' });

  const info = db.prepare(`DELETE FROM matches WHERE id = ?`).run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Match not found.' });
  res.json({ ok: true });
});

// --- Admin Announcements (7 Sports) ---
app.post('/api/admin/announcements', requireAuth, handleVideoUpload, (req, res) => {
  const sport = typeof req.body.sport === 'string' ? req.body.sport.trim() : '';
  const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  const videoFilename = req.file ? req.file.filename : null;

  if (!VALID_SPORT_IDS.has(sport)) {
    if (videoFilename) deleteVideoFile(videoFilename);
    return res.status(400).json({ error: 'Please select one of the 7 valid sports.' });
  }

  if (text.length > 2000) {
    if (videoFilename) deleteVideoFile(videoFilename);
    return res.status(400).json({ error: 'Announcement text must be 2000 characters or fewer.' });
  }

  if (!text && !videoFilename) {
    return res.status(400).json({ error: 'An announcement requires text or a video.' });
  }

  const timestamp = nowIso();
  const info = db
    .prepare(`
      INSERT INTO announcements (sport, author, text, video_filename, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(sport, req.admin.username, text, videoFilename, timestamp, timestamp);

  res.status(201).json({ id: info.lastInsertRowid });
});

app.put('/api/admin/announcements/:id', requireAuth, handleVideoUpload, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    if (req.file) deleteVideoFile(req.file.filename);
    return res.status(400).json({ error: 'Invalid announcement ID.' });
  }

  const existing = db
    .prepare(`SELECT id, sport, text, video_filename FROM announcements WHERE id = ?`)
    .get(id);

  if (!existing) {
    if (req.file) deleteVideoFile(req.file.filename);
    return res.status(404).json({ error: 'Announcement not found.' });
  }

  const sport = typeof req.body.sport === 'string' && req.body.sport.trim()
    ? req.body.sport.trim()
    : existing.sport;
  if (!VALID_SPORT_IDS.has(sport)) {
    if (req.file) deleteVideoFile(req.file.filename);
    return res.status(400).json({ error: 'Invalid sport selected.' });
  }

  const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  if (text.length > 2000) {
    if (req.file) deleteVideoFile(req.file.filename);
    return res.status(400).json({ error: 'Announcement text must be 2000 characters or fewer.' });
  }

  const removeVideo = req.body.remove_video === '1' || req.body.remove_video === 'true';
  let nextVideo = existing.video_filename;
  if (req.file) {
    nextVideo = req.file.filename;
  } else if (removeVideo) {
    nextVideo = null;
  }

  if (!text && !nextVideo) {
    if (req.file) deleteVideoFile(req.file.filename);
    return res.status(400).json({ error: 'An announcement requires text or a video.' });
  }

  db.prepare(`
    UPDATE announcements
    SET sport = ?, text = ?, video_filename = ?, updated_at = ?
    WHERE id = ?
  `).run(sport, text, nextVideo, nowIso(), id);

  if (existing.video_filename && (req.file || removeVideo)) {
    deleteVideoFile(existing.video_filename);
  }

  res.json({ ok: true });
});

app.delete('/api/admin/announcements/:id', requireAuth, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid announcement ID.' });

  const existing = db
    .prepare(`SELECT id, video_filename FROM announcements WHERE id = ?`)
    .get(id);
  if (!existing) return res.status(404).json({ error: 'Announcement not found.' });

  db.prepare(`DELETE FROM announcements WHERE id = ?`).run(id);
  if (existing.video_filename) {
    deleteVideoFile(existing.video_filename);
  }

  res.json({ ok: true });
});

// --- Admin Groups (A & B per Sport) ---
app.post('/api/admin/groups', requireAuth, (req, res) => {
  const sport = typeof req.body.sport === 'string' ? req.body.sport.trim() : '';
  const groupName = req.body.group_name === 'A' || req.body.group_name === 'B' ? req.body.group_name : null;
  const teamId = parsePositiveInt(req.body.team_id);

  if (!VALID_SPORT_IDS.has(sport)) {
    return res.status(400).json({ error: 'Invalid sport selected.' });
  }
  if (!groupName) {
    return res.status(400).json({ error: 'Group must be A or B.' });
  }
  if (!teamId) {
    return res.status(400).json({ error: 'Please select a valid team.' });
  }

  const team = db.prepare(`SELECT id FROM teams WHERE id = ?`).get(teamId);
  if (!team) return res.status(404).json({ error: 'Team not found.' });

  db.prepare(`
    INSERT INTO group_assignments (sport, group_name, team_id, created_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(sport, team_id) DO UPDATE SET group_name = excluded.group_name
  `).run(sport, groupName, teamId, nowIso());

  res.status(201).json({ ok: true });
});

app.delete('/api/admin/groups/:sport/:teamId', requireAuth, (req, res) => {
  const sport = req.params.sport;
  const teamId = parsePositiveInt(req.params.teamId);
  if (!VALID_SPORT_IDS.has(sport) || !teamId) {
    return res.status(400).json({ error: 'Invalid sport or team ID.' });
  }
  db.prepare(`DELETE FROM group_assignments WHERE sport = ? AND team_id = ?`).run(sport, teamId);
  res.json({ ok: true });
});

// --- Admin Fixtures (7 Sports, Multi-Stage Progression) ---
function getTeamRosterNamesSet(teamId) {
  const team = db
    .prepare(`SELECT manager_name, marquee_player FROM teams WHERE id = ?`)
    .get(teamId);
  const players = db.prepare(`SELECT name FROM players WHERE team_id = ?`).all(teamId);
  const set = new Set();
  if (team && team.manager_name) set.add(team.manager_name.trim().toLowerCase());
  if (team && team.marquee_player) set.add(team.marquee_player.trim().toLowerCase());
  for (const p of players) {
    if (p.name) set.add(p.name.trim().toLowerCase());
  }
  return set;
}

function validateBadmintonTie(rawTie, stage, teamAId, teamBId) {
  if (!rawTie || typeof rawTie !== 'object' || !Array.isArray(rawTie.rubbers)) {
    return { error: 'Completed Badminton ties require Mixed Doubles and Men\'s Doubles event details.' };
  }

  const targetPoints = stage === 'final' ? 21 : 15;
  const rosterA = getTeamRosterNamesSet(teamAId);
  const rosterB = getTeamRosterNamesSet(teamBId);
  const usedA = new Set();
  const usedB = new Set();

  const validateRubber = (idx, requirePlayed) => {
    const def = BADMINTON_EVENTS[idx];
    const input = rawTie.rubbers[idx] || {};
    if (!requirePlayed) {
      return {
        event: def.key,
        label: def.label,
        played: false,
        players_a: [],
        players_b: [],
        sets: [],
        sets_won_a: 0,
        sets_won_b: 0,
        winner_side: null,
      };
    }

    const playersA = Array.isArray(input.players_a)
      ? input.players_a.map((p) => (typeof p === 'string' ? p.trim() : '')).filter(Boolean)
      : [];
    const playersB = Array.isArray(input.players_b)
      ? input.players_b.map((p) => (typeof p === 'string' ? p.trim() : '')).filter(Boolean)
      : [];

    if (playersA.length !== 2 || playersB.length !== 2) {
      return { error: `${def.label}: Select 2 players for Team A and 2 players for Team B.` };
    }
    if (playersA[0].toLowerCase() === playersA[1].toLowerCase()) {
      return { error: `${def.label}: Team A cannot select the same player twice in one rubber.` };
    }
    if (playersB[0].toLowerCase() === playersB[1].toLowerCase()) {
      return { error: `${def.label}: Team B cannot select the same player twice in one rubber.` };
    }

    for (const p of playersA) {
      const key = p.toLowerCase();
      if (rosterA.size > 0 && !rosterA.has(key)) {
        return { error: `${def.label}: "${p}" is not in Team A's playing roster.` };
      }
      if (usedA.has(key)) {
        return { error: `Player "${p}" cannot be repeated across Badminton events for Team A.` };
      }
      usedA.add(key);
    }

    for (const p of playersB) {
      const key = p.toLowerCase();
      if (rosterB.size > 0 && !rosterB.has(key)) {
        return { error: `${def.label}: "${p}" is not in Team B's playing roster.` };
      }
      if (usedB.has(key)) {
        return { error: `Player "${p}" cannot be repeated across Badminton events for Team B.` };
      }
      usedB.add(key);
    }

    const rawSets = Array.isArray(input.sets) ? input.sets.slice(0, 3) : [];
    const sets = [];
    let setsWonA = 0;
    let setsWonB = 0;

    for (let sIdx = 0; sIdx < rawSets.length; sIdx += 1) {
      const s = rawSets[sIdx];
      const hasA = s && s.a !== '' && s.a !== null && s.a !== undefined;
      const hasB = s && s.b !== '' && s.b !== null && s.b !== undefined;
      if (!hasA && !hasB) continue;

      const sa = parseNonNegativeInt(s.a);
      const sb = parseNonNegativeInt(s.b);
      if (sa === null || sb === null) {
        return { error: `${def.label} Set ${sIdx + 1}: Scores must be whole numbers (0 or higher).` };
      }
      if (sa === sb) {
        return { error: `${def.label} Set ${sIdx + 1}: A set cannot end in a tie (${sa}-${sb}).` };
      }
      if (sa > sb) setsWonA += 1;
      else setsWonB += 1;
      sets.push({ a: sa, b: sb });
    }

    if (sets.length < 2) {
      return { error: `${def.label}: At least 2 completed sets are required (Best of 3, games to ${targetPoints}).` };
    }
    if (setsWonA < 2 && setsWonB < 2) {
      return { error: `${def.label}: Best of 3 requires one pair to win 2 sets (record Set 3 if tied 1-1).` };
    }

    return {
      event: def.key,
      label: def.label,
      played: true,
      players_a: playersA,
      players_b: playersB,
      sets,
      sets_won_a: setsWonA,
      sets_won_b: setsWonB,
      winner_side: setsWonA > setsWonB ? 'a' : 'b',
    };
  };

  const r1 = validateRubber(0, true);
  if (r1.error) return r1;
  const r2 = validateRubber(1, true);
  if (r2.error) return r2;

  const splitRubbers = r1.winner_side !== r2.winner_side;
  const r3 = validateRubber(2, splitRubbers);
  if (r3.error) return r3;

  const rubbers = [r1, r2, r3];
  const scoreA = rubbers.filter((r) => r.played && r.winner_side === 'a').length;
  const scoreB = rubbers.filter((r) => r.played && r.winner_side === 'b').length;

  return {
    scoreA,
    scoreB,
    winnerTeamId: scoreA > scoreB ? teamAId : teamBId,
    badmintonData: {
      target_points: targetPoints,
      rubbers,
      score_a: scoreA,
      score_b: scoreB,
    },
  };
}

function validateFootballPenalties(rawData, stage, teamAId, teamBId) {
  const isKnockout = stage === 'quarterfinal' || stage === 'semifinal' || stage === 'final';
  if (!rawData || typeof rawData !== 'object' || !rawData.used) {
    if (isKnockout) {
      return {
        error:
          'Knockout football matches ending in a draw require a Penalty Shootout (5 penalties per team, female player takes the 1st penalty, sudden death if still tied).',
      };
    }
    return { used: false, winnerTeamId: null, sportData: null };
  }

  const pen5A = parseNonNegativeInt(rawData.pen5_a);
  const pen5B = parseNonNegativeInt(rawData.pen5_b);
  if (pen5A === null || pen5B === null || pen5A > 5 || pen5B > 5) {
    return { error: 'Initial 5-penalty shootout scores must be between 0 and 5 per team.' };
  }

  const femaleFirst = Boolean(rawData.female_first_confirmed);
  if (!femaleFirst) {
    return { error: 'Confirm that a female player took the first penalty in the shootout.' };
  }

  let sdA = null;
  let sdB = null;
  let totalA = pen5A;
  let totalB = pen5B;

  if (pen5A === pen5B) {
    sdA = parseNonNegativeInt(rawData.sd_a);
    sdB = parseNonNegativeInt(rawData.sd_b);
    if (sdA === null || sdB === null) {
      return { error: 'Initial 5 penalties are tied — enter Sudden Death penalty scores.' };
    }
    if (sdA === sdB) {
      return { error: 'Sudden death cannot end in a tie — enter the decisive sudden death score.' };
    }
    totalA += sdA;
    totalB += sdB;
  }

  return {
    used: true,
    winnerTeamId: totalA > totalB ? teamAId : teamBId,
    sportData: {
      penalties: {
        pen5_a: pen5A,
        pen5_b: pen5B,
        sd_a: sdA,
        sd_b: sdB,
        total_a: totalA,
        total_b: totalB,
        female_first_confirmed: true,
        female_taker_a: typeof rawData.female_taker_a === 'string' ? rawData.female_taker_a.trim().slice(0, 60) : '',
        female_taker_b: typeof rawData.female_taker_b === 'string' ? rawData.female_taker_b.trim().slice(0, 60) : '',
        sudden_death: pen5A === pen5B,
      },
    },
  };
}

function validateCricketInnings(rawData, teamAId, teamBId) {
  if (!rawData || typeof rawData !== 'object') {
    return { error: 'Completed Cricket matches require 1st and 2nd innings runs, wickets, and overs.' };
  }
  const runsA = parseNonNegativeInt(rawData.runs_a);
  const wicketsA = parseNonNegativeInt(rawData.wickets_a);
  const oversA = typeof rawData.overs_a === 'string' || typeof rawData.overs_a === 'number'
    ? String(rawData.overs_a).trim()
    : '';
  const runsB = parseNonNegativeInt(rawData.runs_b);
  const wicketsB = parseNonNegativeInt(rawData.wickets_b);
  const oversB = typeof rawData.overs_b === 'string' || typeof rawData.overs_b === 'number'
    ? String(rawData.overs_b).trim()
    : '';

  if (runsA === null || runsB === null) {
    return { error: 'Cricket innings runs must be whole numbers (0 or higher).' };
  }
  if (wicketsA === null || wicketsA > 10 || wicketsB === null || wicketsB > 10) {
    return { error: 'Cricket wickets must be whole numbers between 0 and 10.' };
  }
  if (!/^\d+(\.[0-5])?$/.test(oversA) || !/^\d+(\.[0-5])?$/.test(oversB)) {
    return { error: 'Cricket overs must be valid (e.g. 6, 5.4, or 10.0).' };
  }

  let winnerTeamId = null;
  if (runsA > runsB) winnerTeamId = teamAId;
  else if (runsB > runsA) winnerTeamId = teamBId;

  return {
    scoreA: runsA,
    scoreB: runsB,
    winnerTeamId,
    sportData: {
      innings: {
        runs_a: runsA,
        wickets_a: wicketsA,
        overs_a: oversA,
        runs_b: runsB,
        wickets_b: wicketsB,
        overs_b: oversB,
      },
    },
  };
}

function validateRelayRace(rawData, status) {
  const rawEntries = rawData && Array.isArray(rawData.entries) ? rawData.entries : [];
  const entries = [];
  const seenTeams = new Set();

  for (let i = 0; i < Math.min(4, rawEntries.length); i += 1) {
    const e = rawEntries[i] || {};
    const tId = e.team_id ? parsePositiveInt(e.team_id) : null;
    if (tId) {
      if (!db.prepare(`SELECT id FROM teams WHERE id = ?`).get(tId)) {
        return { error: 'One of the selected relay teams does not exist.' };
      }
      if (seenTeams.has(tId)) {
        return { error: 'A team cannot occupy two lanes in the same relay race.' };
      }
      seenTeams.add(tId);
    }
    const pos = e.position ? parsePositiveInt(e.position) : null;
    const time = typeof e.time === 'string' ? e.time.trim().slice(0, 32) : '';
    entries.push({ team_id: tId, position: pos, time });
  }

  if (status === 'completed') {
    const active = entries.filter((e) => e.team_id !== null);
    if (active.length < 2) {
      return { error: 'Completed Relay race requires at least 2 competing teams.' };
    }
    const usedPositions = new Set();
    for (const e of active) {
      if (!e.position || e.position < 1 || e.position > active.length) {
        return { error: `Assign finishing positions 1 to ${active.length} for all competing relay teams.` };
      }
      if (usedPositions.has(e.position)) {
        return { error: 'Each competing relay team must have a unique finishing position.' };
      }
      usedPositions.add(e.position);
    }
    const first = active.find((e) => e.position === 1);
    const second = active.find((e) => e.position === 2);
    return {
      teamAId: first ? first.team_id : null,
      teamBId: second ? second.team_id : null,
      winnerTeamId: first ? first.team_id : null,
      sportData: { entries },
    };
  }

  const active = entries.filter((e) => e.team_id !== null);
  return {
    teamAId: active[0] ? active[0].team_id : null,
    teamBId: active[1] ? active[1].team_id : null,
    winnerTeamId: null,
    sportData: { entries },
  };
}

function validateFixtureBody(body, existingId = null) {
  const sport = typeof body.sport === 'string' ? body.sport.trim() : '';
  const stage = typeof body.stage === 'string' ? body.stage.trim() : '';
  const matchLabel =
    typeof body.match_label === 'string' ? body.match_label.trim().slice(0, 60) : '';
  let teamAId = body.team_a_id ? parsePositiveInt(body.team_a_id) : null;
  let teamBId = body.team_b_id ? parsePositiveInt(body.team_b_id) : null;
  const status = body.status === 'completed' || body.status === 'upcoming' ? body.status : 'upcoming';
  const matchTime =
    typeof body.match_time === 'string' ? body.match_time.trim().slice(0, 64) : '';
  const nextFixtureId = body.next_fixture_id ? parsePositiveInt(body.next_fixture_id) : null;
  const nextSlot = body.next_slot === 'a' || body.next_slot === 'b' ? body.next_slot : null;

  if (!VALID_SPORT_IDS.has(sport)) {
    return { error: 'Please select a valid sport.' };
  }
  if (!VALID_FIXTURE_STAGES.has(stage)) {
    return { error: 'Please select a valid fixture stage.' };
  }
  if (sport === 'relay-4x100m' && stage === 'semifinal') {
    return { error: '4*100m Relay has no Semi-Finals — top 2 from Group A and Group B go straight to the Final.' };
  }
  if (sport !== 'relay-4x100m') {
    if (teamAId && teamBId && teamAId === teamBId) {
      return { error: 'Team A and Team B cannot be the same team.' };
    }
    if (teamAId && !db.prepare(`SELECT id FROM teams WHERE id = ?`).get(teamAId)) {
      return { error: 'Team A does not exist.' };
    }
    if (teamBId && !db.prepare(`SELECT id FROM teams WHERE id = ?`).get(teamBId)) {
      return { error: 'Team B does not exist.' };
    }
  }

  if (nextFixtureId) {
    if (existingId && nextFixtureId === existingId) {
      return { error: 'A fixture cannot advance into itself.' };
    }
    const target = db.prepare(`SELECT id, sport FROM fixtures WHERE id = ?`).get(nextFixtureId);
    if (!target || target.sport !== sport) {
      return { error: 'Next-round fixture must exist within the same sport.' };
    }
    if (sport !== 'relay-4x100m' && !nextSlot) {
      return { error: 'Select slot A or B when linking to a next-round fixture.' };
    }
  }

  let scoreA = null;
  let scoreB = null;
  let winnerTeamId = null;
  let badmintonDataJson = null;
  let sportDataJson = null;

  if (sport === 'relay-4x100m') {
    const rVal = validateRelayRace(body.sport_data, status);
    if (rVal.error) return { error: rVal.error };
    teamAId = rVal.teamAId;
    teamBId = rVal.teamBId;
    winnerTeamId = rVal.winnerTeamId;
    sportDataJson = JSON.stringify(rVal.sportData);
  } else if (status === 'completed') {
    if (!teamAId || !teamBId) {
      return { error: 'Both teams must be assigned before marking a fixture completed.' };
    }

    if (sport === 'badminton') {
      const bVal = validateBadmintonTie(body.badminton_data, stage, teamAId, teamBId);
      if (bVal.error) return { error: bVal.error };
      scoreA = bVal.scoreA;
      scoreB = bVal.scoreB;
      winnerTeamId = bVal.winnerTeamId;
      badmintonDataJson = JSON.stringify(bVal.badmintonData);
    } else if (sport === 'cricket') {
      const cVal = validateCricketInnings(body.sport_data && body.sport_data.innings, teamAId, teamBId);
      if (cVal.error) return { error: cVal.error };
      scoreA = cVal.scoreA;
      scoreB = cVal.scoreB;
      winnerTeamId = cVal.winnerTeamId;
      sportDataJson = JSON.stringify(cVal.sportData);
    } else {
      const hasScoreA = body.score_a !== '' && body.score_a !== null && body.score_a !== undefined;
      const hasScoreB = body.score_b !== '' && body.score_b !== null && body.score_b !== undefined;
      if (hasScoreA || hasScoreB) {
        scoreA = parseNonNegativeInt(body.score_a);
        scoreB = parseNonNegativeInt(body.score_b);
        if (scoreA === null || scoreB === null) {
          return { error: 'Scores must be whole numbers (0 or higher).' };
        }
        if (scoreA > scoreB) winnerTeamId = teamAId;
        else if (scoreB > scoreA) winnerTeamId = teamBId;
      }

      if (sport === 'football' && scoreA !== null && scoreA === scoreB) {
        const fVal = validateFootballPenalties(
          body.sport_data && body.sport_data.penalties,
          stage,
          teamAId,
          teamBId
        );
        if (fVal.error) return { error: fVal.error };
        if (fVal.used) {
          winnerTeamId = fVal.winnerTeamId;
          sportDataJson = JSON.stringify(fVal.sportData);
        }
      } else {
        const explicitWinner = body.winner_team_id ? parsePositiveInt(body.winner_team_id) : null;
        if (explicitWinner) {
          if (explicitWinner !== teamAId && explicitWinner !== teamBId) {
            return { error: 'Winner must be either Team A or Team B.' };
          }
          winnerTeamId = explicitWinner;
        }
      }
    }
  }

  return {
    sport,
    stage,
    matchLabel,
    teamAId,
    teamBId,
    status,
    scoreA,
    scoreB,
    winnerTeamId,
    matchTime: matchTime || null,
    nextFixtureId,
    nextSlot: nextFixtureId ? nextSlot : null,
    badmintonDataJson,
    sportDataJson,
  };
}

app.post('/api/admin/fixtures', requireAuth, (req, res) => {
  const v = validateFixtureBody(req.body);
  if (v.error) return res.status(400).json({ error: v.error });

  const orderRow = db
    .prepare(`SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM fixtures WHERE sport = ?`)
    .get(v.sport);

  const info = db
    .prepare(`
      INSERT INTO fixtures (
        sport, stage, match_label, team_a_id, team_b_id, status,
        score_a, score_b, winner_team_id, match_time, next_fixture_id, next_slot, sort_order, badminton_data, sport_data, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      v.sport,
      v.stage,
      v.matchLabel,
      v.teamAId,
      v.teamBId,
      v.status,
      v.scoreA,
      v.scoreB,
      v.winnerTeamId,
      v.matchTime,
      v.nextFixtureId,
      v.nextSlot,
      orderRow.next_order,
      v.badmintonDataJson,
      v.sportDataJson,
      nowIso()
    );

  advanceWinnerIfLinked(info.lastInsertRowid);
  res.status(201).json({ id: info.lastInsertRowid });
});

app.put('/api/admin/fixtures/:id', requireAuth, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid fixture ID.' });

  const existing = db.prepare(`SELECT id FROM fixtures WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'Fixture not found.' });

  const v = validateFixtureBody(req.body, id);
  if (v.error) return res.status(400).json({ error: v.error });

  db.prepare(`
    UPDATE fixtures
    SET sport = ?, stage = ?, match_label = ?, team_a_id = ?, team_b_id = ?, status = ?,
        score_a = ?, score_b = ?, winner_team_id = ?, match_time = ?, next_fixture_id = ?, next_slot = ?, badminton_data = ?, sport_data = ?
    WHERE id = ?
  `).run(
    v.sport,
    v.stage,
    v.matchLabel,
    v.teamAId,
    v.teamBId,
    v.status,
    v.scoreA,
    v.scoreB,
    v.winnerTeamId,
    v.matchTime,
    v.nextFixtureId,
    v.nextSlot,
    v.badmintonDataJson,
    v.sportDataJson,
    id
  );

  advanceWinnerIfLinked(id);
  res.json({ ok: true });
});

app.post('/api/admin/fixtures/:id/advance', requireAuth, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid fixture ID.' });

  const source = db.prepare(`SELECT * FROM fixtures WHERE id = ?`).get(id);
  if (!source) return res.status(404).json({ error: 'Fixture not found.' });
  if (source.status !== 'completed' || !source.winner_team_id) {
    return res.status(400).json({ error: 'Complete this match with a winning team before advancing.' });
  }

  const targetFixtureId = req.body.target_fixture_id
    ? parsePositiveInt(req.body.target_fixture_id)
    : source.next_fixture_id;
  const targetSlot =
    req.body.target_slot === 'a' || req.body.target_slot === 'b'
      ? req.body.target_slot
      : source.next_slot || 'a';

  if (targetFixtureId) {
    if (targetFixtureId === source.id) {
      return res.status(400).json({ error: 'Cannot advance a match into itself.' });
    }
    const target = db.prepare(`SELECT id, sport FROM fixtures WHERE id = ?`).get(targetFixtureId);
    if (!target || target.sport !== source.sport) {
      return res.status(400).json({ error: 'Target fixture must belong to the same sport.' });
    }
    db.prepare(`UPDATE fixtures SET next_fixture_id = ?, next_slot = ? WHERE id = ?`).run(
      targetFixtureId,
      targetSlot,
      source.id
    );
    advanceWinnerIfLinked(source.id);
    return res.json({ ok: true, target_fixture_id: targetFixtureId });
  }

  // Otherwise create a new next-stage fixture and link to it
  const nextStageMap = {
    group_a: 'semifinal',
    group_b: 'semifinal',
    quarterfinal: 'semifinal',
    semifinal: 'final',
  };
  const nextStage = nextStageMap[source.stage];
  if (!nextStage) {
    return res.status(400).json({ error: 'Final match already crowns the champion.' });
  }

  const orderRow = db
    .prepare(`SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM fixtures WHERE sport = ?`)
    .get(source.sport);
  const label = nextStage === 'final' ? 'Grand Final' : 'Semi-Final';

  const created = db
    .prepare(`
      INSERT INTO fixtures (sport, stage, match_label, team_a_id, status, sort_order, created_at)
      VALUES (?, ?, ?, ?, 'upcoming', ?, ?)
    `)
    .run(source.sport, nextStage, label, source.winner_team_id, orderRow.next_order, nowIso());

  db.prepare(`UPDATE fixtures SET next_fixture_id = ?, next_slot = 'a' WHERE id = ?`).run(
    created.lastInsertRowid,
    source.id
  );

  res.status(201).json({ ok: true, target_fixture_id: created.lastInsertRowid });
});

app.post('/api/admin/fixtures/generate-bracket', requireAuth, (req, res) => {
  const sport = typeof req.body.sport === 'string' ? req.body.sport.trim() : '';
  const mode = req.body.mode === 'knockout' ? 'knockout' : 'groups';
  const replace = Boolean(req.body.replace);
  if (!VALID_SPORT_IDS.has(sport)) {
    return res.status(400).json({ error: 'Invalid sport selected.' });
  }

  if (replace) {
    db.prepare(`DELETE FROM fixtures WHERE sport = ?`).run(sport);
  }

  const timestamp = nowIso();
  const orderRow = db
    .prepare(`SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM fixtures WHERE sport = ?`)
    .get(sport);
  let order = orderRow.max_order;

  if (mode === 'knockout') {
    const finalInfo = db
      .prepare(`
        INSERT INTO fixtures (sport, stage, match_label, status, sort_order, created_at)
        VALUES (?, 'final', 'Final', 'upcoming', ?, ?)
      `)
      .run(sport, order + 3, timestamp);

    db.prepare(`
      INSERT INTO fixtures (sport, stage, match_label, status, next_fixture_id, next_slot, sort_order, created_at)
      VALUES (?, 'semifinal', 'Semi-Final 1', 'upcoming', ?, 'a', ?, ?)
    `).run(sport, finalInfo.lastInsertRowid, order + 1, timestamp);

    db.prepare(`
      INSERT INTO fixtures (sport, stage, match_label, status, next_fixture_id, next_slot, sort_order, created_at)
      VALUES (?, 'semifinal', 'Semi-Final 2', 'upcoming', ?, 'b', ?, ?)
    `).run(sport, finalInfo.lastInsertRowid, order + 2, timestamp);

    return res.status(201).json({ ok: true, created: 3 });
  }

  // Generate sequential Group A (1 vs 2, 3 vs 4...) and Group B (1 vs 2, 3 vs 4...) fixtures
  // in exact insertion order, linked forward into Semi-Finals and Final for this sport.
  const groups = getGroupsBySport()[sport];
  const groupA = groups.A || [];
  const groupB = groups.B || [];

  if (groupA.length < 2 && groupB.length < 2) {
    return res.status(400).json({ error: 'Add at least 2 teams to Group A or Group B first.' });
  }

  if (sport === 'relay-4x100m') {
    const insertRelay = db.prepare(`
      INSERT INTO fixtures (
        sport, stage, match_label, status,
        next_fixture_id, next_slot, sort_order, sport_data, created_at
      )
      VALUES (?, ?, ?, 'upcoming', ?, ?, ?, ?, ?)
    `);

    const totalCreated = db.transaction(() => {
      const emptyFinalEntries = [0, 1, 2, 3].map(() => ({ team_id: null, position: null, time: '' }));
      const finalInfo = insertRelay.run(
        sport,
        'final',
        '4*100m Relay Final',
        null,
        null,
        order + 100,
        JSON.stringify({ entries: emptyFinalEntries }),
        timestamp
      );
      const finalId = finalInfo.lastInsertRowid;

      const makeHeatEntries = (list) =>
        list.slice(0, 4).map((t) => ({ team_id: t.team_id, position: null, time: '' }));

      let count = 1;
      if (groupA.length >= 2) {
        insertRelay.run(
          sport,
          'group_a',
          'Group A Heat (4 Teams)',
          finalId,
          'a',
          order + 1,
          JSON.stringify({ entries: makeHeatEntries(groupA) }),
          timestamp
        );
        count += 1;
      }
      if (groupB.length >= 2) {
        insertRelay.run(
          sport,
          'group_b',
          'Group B Heat (4 Teams)',
          finalId,
          'b',
          order + 2,
          JSON.stringify({ entries: makeHeatEntries(groupB) }),
          timestamp
        );
        count += 1;
      }
      return count;
    })();

    return res.status(201).json({ ok: true, created: totalCreated });
  }

  const insertFix = db.prepare(`
    INSERT INTO fixtures (
      sport, stage, match_label, team_a_id, team_b_id, status,
      next_fixture_id, next_slot, sort_order, created_at
    )
    VALUES (?, ?, ?, ?, ?, 'upcoming', ?, ?, ?, ?)
  `);

  const runTx = db.transaction(() => {
    let createdCount = 0;

    // Create Final & Semi-Finals first so earlier matches can link forward
    const finalInfo = insertFix.run(
      sport,
      'final',
      'Final',
      null,
      null,
      null,
      null,
      order + 1000,
      timestamp
    );
    const finalId = finalInfo.lastInsertRowid;

    const sf1Info = insertFix.run(
      sport,
      'semifinal',
      'Semi-Final 1',
      null,
      null,
      finalId,
      'a',
      order + 500,
      timestamp
    );
    const sf1Id = sf1Info.lastInsertRowid;

    const sf2Info = insertFix.run(
      sport,
      'semifinal',
      'Semi-Final 2',
      null,
      null,
      finalId,
      'b',
      order + 501,
      timestamp
    );
    const sf2Id = sf2Info.lastInsertRowid;
    createdCount += 3;

    const pairSequential = (list) => {
      const pairs = [];
      for (let i = 0; i < list.length; i += 2) {
        pairs.push({
          teamA: list[i] ? list[i].team_id : null,
          teamB: list[i + 1] ? list[i + 1].team_id : null,
        });
      }
      return pairs;
    };

    const pairsA = pairSequential(groupA);
    const pairsB = pairSequential(groupB);

    const scheduleGroupWithLinks = (pairs, stageName, labelPrefix, targetSfId) => {
      if (pairs.length <= 2) {
        pairs.forEach((p, idx) => {
          order += 1;
          createdCount += 1;
          insertFix.run(
            sport,
            stageName,
            `${labelPrefix} · Match ${idx + 1}`,
            p.teamA,
            p.teamB,
            targetSfId,
            idx === 0 ? 'a' : 'b',
            order,
            timestamp
          );
        });
        return;
      }

      const qfCount = Math.ceil(pairs.length / 2);
      const qfIds = [];
      for (let q = 0; q < qfCount; q += 1) {
        const qfInfo = insertFix.run(
          sport,
          'quarterfinal',
          `${labelPrefix} · Quarter-Final ${q + 1}`,
          null,
          null,
          targetSfId,
          q === 0 ? 'a' : 'b',
          order + 200 + q,
          timestamp
        );
        qfIds.push(qfInfo.lastInsertRowid);
        createdCount += 1;
      }

      pairs.forEach((p, idx) => {
        order += 1;
        createdCount += 1;
        const targetQfId = qfIds[Math.floor(idx / 2)] || targetSfId;
        const slot = idx % 2 === 0 ? 'a' : 'b';
        insertFix.run(
          sport,
          stageName,
          `${labelPrefix} · Match ${idx + 1}`,
          p.teamA,
          p.teamB,
          targetQfId,
          slot,
          order,
          timestamp
        );
      });
    };

    scheduleGroupWithLinks(pairsA, 'group_a', 'Group A', sf1Id);
    scheduleGroupWithLinks(pairsB, 'group_b', 'Group B', sf2Id);

    return createdCount;
  });

  const totalCreated = runTx();
  res.status(201).json({ ok: true, created: totalCreated });
});

app.delete('/api/admin/fixtures/:id', requireAuth, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid fixture ID.' });

  const info = db.prepare(`DELETE FROM fixtures WHERE id = ?`).run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Fixture not found.' });
  res.json({ ok: true });
});

// --- Admin Management & Settings ---
app.post('/api/admin/admins', requireAuth, (req, res) => {
  const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (username.length < 3 || username.length > 40) {
    return res.status(400).json({ error: 'Username must be between 3 and 40 characters.' });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }

  const existing = db
    .prepare(`SELECT id FROM admins WHERE username = ? COLLATE NOCASE`)
    .get(username);
  if (existing) {
    return res.status(409).json({ error: 'An admin with that username already exists.' });
  }

  const passwordHash = bcrypt.hashSync(password, 12);
  const info = db
    .prepare(`INSERT INTO admins (username, password_hash, created_at) VALUES (?, ?, ?)`)
    .run(username, passwordHash, nowIso());

  res.status(201).json({ id: info.lastInsertRowid, username });
});

app.delete('/api/admin/admins/:id', requireAuth, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid admin ID.' });

  if (id === req.admin.id) {
    return res.status(400).json({ error: 'You cannot remove your own admin account.' });
  }

  const info = db.prepare(`DELETE FROM admins WHERE id = ?`).run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Admin not found.' });
  res.json({ ok: true });
});

app.put('/api/admin/password', requireAuth, (req, res) => {
  const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';

  if (!currentPassword) {
    return res.status(400).json({ error: 'Current password is required.' });
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }

  const adminRow = db
    .prepare(`SELECT id, password_hash FROM admins WHERE id = ?`)
    .get(req.admin.id);

  if (!adminRow || !bcrypt.compareSync(currentPassword, adminRow.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }

  const newHash = bcrypt.hashSync(newPassword, 12);
  db.prepare(`UPDATE admins SET password_hash = ? WHERE id = ?`).run(newHash, req.admin.id);
  res.json({ ok: true });
});

app.put('/api/admin/settings', requireAuth, (req, res) => {
  const subtitle = typeof req.body.subtitle === 'string' ? req.body.subtitle.trim() : '';
  if (!subtitle || subtitle.length > 120) {
    return res.status(400).json({ error: 'Header subtitle must be between 1 and 120 characters.' });
  }

  db.prepare(`
    INSERT INTO settings (key, value) VALUES ('subtitle', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(subtitle);

  res.json({ subtitle });
});

// Fallback for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`GRUDGE '27 — Clash of Olympus running on http://localhost:${PORT}`);
  });
}

module.exports = { app, db, SPORTS };
