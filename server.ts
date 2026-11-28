import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { getRankByXp } from './src/shared/ranks.ts';
import {
  autoCorrectPhrase,
  buildDailyChallenges,
  getQuestionsForMatch,
  getTodayUtcDateKey,
  isTypedAnswerCorrect,
} from './src/shared/questions.ts';
import type {
  ActiveMatchState,
  ClientQuestion,
  EndlessAnswerResult,
  EndlessLeaderboardEntry,
  EndlessRunState,
  LeaderboardEntry,
  LobbyRoomState,
  MatchEndSummary,
  MatchMode,
  MatchParticipant,
  OpenRoomSummary,
  PlayerProfile,
  Question,
  RegionCode,
  RoundResolution,
  ServerWsMessage,
  TeamSide,
} from './src/shared/types.ts';
import { REGIONS } from './src/shared/types.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'selva_db.json');
const ROUND_DURATION_MS = 20000;
const MAX_ROUNDS = 14;

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface StoredAccount {
  username: string;
  displayName: string;
  salt: string;
  passwordHash: string;
  playerId: string;
  createdAt: number;
}

interface PersistedDb {
  accounts?: Record<string, StoredAccount>;
  profiles: Record<string, PlayerProfile>;
}

const guestProfiles = new Map<string, PlayerProfile>();

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(storedHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signSessionToken(playerId: string, isGuest: boolean): string {
  const payload = Buffer.from(JSON.stringify({ pid: playerId, g: isGuest, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: unknown): { playerId: string; isGuest: boolean } | null {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      pid?: string;
      g?: boolean;
    };
    if (typeof parsed.pid !== 'string' || !getAnyProfile(parsed.pid)) return null;
    return { playerId: parsed.pid, isGuest: Boolean(parsed.g) };
  } catch {
    return null;
  }
}

function getBearerAuth(req: express.Request): { playerId: string; isGuest: boolean } | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null;
  return verifySessionToken(header.slice(7).trim());
}

function loadDb(): PersistedDb {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as PersistedDb;
      if (parsed && parsed.profiles) {
        if (!parsed.accounts) parsed.accounts = {};
        const accountIds = new Set(Object.values(parsed.accounts).map((a) => a.playerId));
        let cleaned = false;
        for (const id of Object.keys(parsed.profiles)) {
          if (id.startsWith('seed-') || !accountIds.has(id)) {
            delete parsed.profiles[id];
            cleaned = true;
          }
        }
        if (cleaned) {
          saveDb(parsed);
        }
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed loading selva_db.json, initializing fresh store:', err);
  }
  const fresh: PersistedDb = { accounts: {}, profiles: {} };
  saveDb(fresh);
  return fresh;
}

function saveDb(dbData: PersistedDb): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(dbData, null, 2), 'utf-8');
    fs.renameSync(tmp, DB_FILE);
  } catch (err) {
    console.error('Failed saving selva_db.json:', err);
  }
}

const db = loadDb();

function getAnyProfile(id: string): PlayerProfile | undefined {
  return db.profiles[id] ?? guestProfiles.get(id);
}

function persistIfAccount(profile: PlayerProfile): void {
  if (!profile.isGuest && db.profiles[profile.id]) {
    saveDb(db);
  }
}

function sanitizeCallsign(raw: unknown): string {
  if (typeof raw !== 'string') return 'JungleScout';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
  return cleaned.length >= 2 ? cleaned : 'JungleScout';
}

function sanitizeRegion(raw: unknown): RegionCode {
  if (typeof raw === 'string' && (REGIONS as readonly string[]).includes(raw)) {
    return raw as RegionCode;
  }
  return 'NA-East';
}

function createGuestProfile(callsign?: string, region?: RegionCode): PlayerProfile {
  const id = `guest-${crypto.randomUUID().slice(0, 10)}`;
  const profile: PlayerProfile = {
    id,
    isGuest: true,
    callsign: sanitizeCallsign(callsign || `Guest${Math.floor(100 + Math.random() * 899)}`),
    region: sanitizeRegion(region),
    xp: 0,
    wins: 0,
    losses: 0,
    streak: 0,
    bestStreak: 0,
    dailyCompletedDates: {},
    endlessBestScore: 0,
    endlessBestStreak: 0,
    updatedAt: Date.now(),
  };
  guestProfiles.set(id, profile);
  return profile;
}

// =========================================================================
// ROOMS, MATCHMAKING QUEUE & LIVE MATCHES
// =========================================================================

interface QueueEntry {
  playerId: string;
  mode: MatchMode;
  region: RegionCode;
  tier: number;
  joinedAt: number;
}

interface InternalRoom {
  code: string;
  mode: MatchMode;
  region: RegionCode;
  hostId: string;
  status: 'waiting' | 'in_match' | 'finished';
  isRankedQueue: boolean;
  isPublic: boolean;
  participants: MatchParticipant[];
}

interface PlayerAnswerRecord {
  typedText: string;
  answeredAtMs: number;
}

interface InternalMatch {
  matchId: string;
  code: string;
  mode: MatchMode;
  region: RegionCode;
  isRanked: boolean;
  difficultyTier: number;
  questions: Question[];
  roundNumber: number; // 1-indexed
  roundStartMs: number;
  roundDeadlineMs: number;
  sunDepth: number;
  sunGoalDepth: number;
  riverDepth: number;
  riverGoalDepth: number;
  participants: MatchParticipant[];
  answers: Map<string, PlayerAnswerRecord>;
  lastResolution: RoundResolution | null;
  roundTimer: ReturnType<typeof setTimeout> | null;
  advanceTimer: ReturnType<typeof setTimeout> | null;
  resolving: boolean;
}

const playerSockets = new Map<string, WebSocket>();
const socketToPlayer = new Map<WebSocket, string>();
const matchmakingQueue: QueueEntry[] = [];
const rooms = new Map<string, InternalRoom>();
const playerRoomCode = new Map<string, string>();
const activeMatches = new Map<string, InternalMatch>(); // keyed by matchId
const recentQuestionIds = new Map<string, string[]>(); // playerId -> recent static question ids
const disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();

interface InternalEndlessRun {
  runId: string;
  playerId: string;
  baseTier: number;
  currentTier: number;
  score: number;
  streak: number;
  depth: number;
  currentQuestion: Question;
  roundStartMs: number;
  roundDeadlineMs: number;
  usedQuestionIds: Set<string>;
}

const activeEndlessRuns = new Map<string, InternalEndlessRun>();

function sendToPlayer(playerId: string, msg: ServerWsMessage): void {
  const ws = playerSockets.get(playerId);
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastAll(msg: ServerWsMessage): void {
  const raw = JSON.stringify(msg);
  for (const ws of playerSockets.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
}

function getOpenRoomsSummary(): OpenRoomSummary[] {
  const list: OpenRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (room.status !== 'waiting' || !room.isPublic) continue;
    const capacity = room.mode === '2v2' ? 4 : 2;
    if (room.participants.length >= capacity) continue;
    const host = room.participants.find((p) => p.id === room.hostId) ?? room.participants[0];
    if (!host) continue;
    list.push({
      code: room.code,
      mode: room.mode,
      region: room.region,
      hostCallsign: host.callsign,
      hostTier: host.tier,
      playerCount: room.participants.length,
      capacity,
    });
  }
  return list;
}

function broadcastOpenRooms(): void {
  broadcastAll({ type: 'rooms:open_list', rooms: getOpenRoomsSummary() });
}

function broadcastPresence(): void {
  broadcastAll({ type: 'presence:count', playersOnline: playerSockets.size });
}

function broadcastToParticipants(participants: MatchParticipant[], msg: ServerWsMessage): void {
  for (const p of participants) {
    sendToPlayer(p.id, msg);
  }
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `SV${Date.now().toString().slice(-4)}`;
}

function profileToParticipant(profile: PlayerProfile, team: TeamSide, maxHp: number): MatchParticipant {
  const rank = getRankByXp(profile.xp);
  return {
    id: profile.id,
    callsign: profile.callsign,
    region: profile.region,
    xp: profile.xp,
    tier: rank.tier,
    animalId: rank.id,
    team,
    ready: true,
    connected: true,
    hp: maxHp,
    maxHp,
    streak: 0,
    score: 0,
    answeredRound: false,
    lastCorrect: null,
    lastDamageDealt: 0,
  };
}

function toClientQuestion(q: Question): ClientQuestion {
  return {
    id: q.id,
    subject: q.subject,
    tier: q.tier,
    prompt: q.prompt,
    inputHint: q.inputHint,
  };
}

function toClientMatchState(m: InternalMatch): ActiveMatchState {
  const currentQ = m.questions[m.roundNumber - 1] ?? m.questions[0];
  return {
    matchId: m.matchId,
    code: m.code,
    mode: m.mode,
    region: m.region,
    isRanked: m.isRanked,
    difficultyTier: m.difficultyTier,
    roundNumber: m.roundNumber,
    totalRounds: m.questions.length,
    roundDeadlineMs: m.roundDeadlineMs,
    roundDurationMs: ROUND_DURATION_MS,
    question: toClientQuestion(currentQ),
    sunDepth: m.sunDepth,
    sunGoalDepth: m.sunGoalDepth,
    riverDepth: m.riverDepth,
    riverGoalDepth: m.riverGoalDepth,
    participants: m.participants.map((p) => ({ ...p })),
    lastResolution: m.lastResolution,
  };
}

function clearMatchTimers(m: InternalMatch): void {
  if (m.roundTimer) {
    clearTimeout(m.roundTimer);
    m.roundTimer = null;
  }
  if (m.advanceTimer) {
    clearTimeout(m.advanceTimer);
    m.advanceTimer = null;
  }
}

function startMatchFromRoom(room: InternalRoom): void {
  room.status = 'in_match';
  const goalDepth = room.mode === '2v2' ? 160 : 100;
  for (const p of room.participants) {
    p.hp = 0;
    p.maxHp = goalDepth;
    p.score = 0;
    p.streak = 0;
    p.answeredRound = false;
    p.lastCorrect = null;
    p.lastDamageDealt = 0;
  }

  const humanTiers = room.participants.map((p) => p.tier);
  const avgTier =
    humanTiers.length > 0
      ? Math.round(humanTiers.reduce((acc, t) => acc + t, 0) / humanTiers.length)
      : 1;

  const excludeSet = new Set<string>();
  for (const p of room.participants) {
    const prev = recentQuestionIds.get(p.id) ?? [];
    for (const qid of prev) excludeSet.add(qid);
  }

  const questions = getQuestionsForMatch(avgTier, MAX_ROUNDS, excludeSet);

  for (const p of room.participants) {
    const prev = recentQuestionIds.get(p.id) ?? [];
    const nextRecent = [...prev, ...questions.map((q) => q.id)].slice(-150);
    recentQuestionIds.set(p.id, nextRecent);
  }
  const matchId = `m-${crypto.randomUUID().slice(0, 8)}`;
  const now = Date.now();

  const match: InternalMatch = {
    matchId,
    code: room.code,
    mode: room.mode,
    region: room.region,
    isRanked: room.isRankedQueue,
    difficultyTier: avgTier,
    questions,
    roundNumber: 1,
    roundStartMs: now,
    roundDeadlineMs: now + ROUND_DURATION_MS,
    sunDepth: 0,
    sunGoalDepth: goalDepth,
    riverDepth: 0,
    riverGoalDepth: goalDepth,
    participants: room.participants,
    answers: new Map(),
    lastResolution: null,
    roundTimer: null,
    advanceTimer: null,
    resolving: false,
  };

  activeMatches.set(matchId, match);
  broadcastOpenRooms();
  broadcastToParticipants(match.participants, {
    type: 'match:started',
    match: toClientMatchState(match),
  });
  scheduleRoundTimers(match);
}

function scheduleRoundTimers(match: InternalMatch): void {
  clearMatchTimers(match);
  match.resolving = false;

  match.roundTimer = setTimeout(() => {
    resolveCurrentRound(match);
  }, ROUND_DURATION_MS);
}

function handlePlayerAnswer(match: InternalMatch, playerId: string, answerText: string): void {
  if (match.resolving) return;
  if (match.answers.has(playerId)) return;
  const participant = match.participants.find((p) => p.id === playerId);
  if (!participant) return;

  const cleaned = autoCorrectPhrase(answerText.trim().slice(0, 80), false);
  match.answers.set(playerId, {
    typedText: cleaned,
    answeredAtMs: Date.now(),
  });
  participant.answeredRound = true;

  // Broadcast live answer indicator state
  broadcastToParticipants(match.participants, {
    type: 'match:state',
    match: toClientMatchState(match),
  });

  // If every participant has answered, resolve immediately after tiny 350ms beat
  const allAnswered = match.participants.every((p) => match.answers.has(p.id));
  if (allAnswered) {
    clearMatchTimers(match);
    match.roundTimer = setTimeout(() => {
      resolveCurrentRound(match);
    }, 350);
  }
}

function resolveCurrentRound(match: InternalMatch): void {
  if (match.resolving) return;
  match.resolving = true;
  clearMatchTimers(match);

  const q = match.questions[match.roundNumber - 1];
  const events: RoundResolution['events'] = [];
  let sunCorrectCount = 0;
  let riverCorrectCount = 0;

  for (const p of match.participants) {
    const rec = match.answers.get(p.id);
    const timedOut = !rec;
    const isCorrect = rec ? isTypedAnswerCorrect(rec.typedText, q) : false;
    const speedMs = rec ? Math.max(200, rec.answeredAtMs - match.roundStartMs) : ROUND_DURATION_MS;

    let descentDelta = 0;
    let speedBonus = 0;
    if (isCorrect) {
      p.streak += 1;
      const speedRatio = Math.max(0, 1 - speedMs / ROUND_DURATION_MS);
      speedBonus = Math.round(Math.pow(speedRatio, 1.15) * 24);
      const streakBonus = Math.min(6, (p.streak - 1) * 2);
      const baseDrop = 10;
      descentDelta = baseDrop + speedBonus + streakBonus;
      p.score += 100 + speedBonus * 10 + streakBonus * 10;
      if (p.team === 'sun') {
        sunCorrectCount += 1;
        match.sunDepth = Math.min(match.sunGoalDepth, match.sunDepth + descentDelta);
      } else {
        riverCorrectCount += 1;
        match.riverDepth = Math.min(match.riverGoalDepth, match.riverDepth + descentDelta);
      }
    } else {
      p.streak = 0;
      // Running out of time loses the question and slips 10m back up the tree
      if (timedOut) {
        descentDelta = -10;
        if (p.team === 'sun') {
          match.sunDepth = Math.max(0, match.sunDepth - 10);
        } else {
          match.riverDepth = Math.max(0, match.riverDepth - 10);
        }
      }
    }

    p.lastCorrect = isCorrect;
    p.lastDamageDealt = descentDelta;

    events.push({
      playerId: p.id,
      team: p.team,
      correct: isCorrect,
      submittedText: rec ? rec.typedText : '(Timed Out)',
      descentDelta,
      speedMs,
      speedBonus,
    });
  }

  // Collaborative 2v2 Synergy Descent if BOTH teammates answer correctly
  const sunSize = match.participants.filter((p) => p.team === 'sun').length;
  const riverSize = match.participants.filter((p) => p.team === 'river').length;
  const sunSynergy = match.mode === '2v2' && sunSize === 2 && sunCorrectCount === 2;
  const riverSynergy = match.mode === '2v2' && riverSize === 2 && riverCorrectCount === 2;

  if (sunSynergy) {
    match.sunDepth = Math.min(match.sunGoalDepth, match.sunDepth + 14);
  }
  if (riverSynergy) {
    match.riverDepth = Math.min(match.riverGoalDepth, match.riverDepth + 14);
  }

  const resolution: RoundResolution = {
    roundNumber: match.roundNumber,
    correctAnswer: q.answer,
    explanation: q.explanation,
    synergyTriggered: {
      sun: sunSynergy,
      river: riverSynergy,
    },
    events,
    sunDepth: match.sunDepth,
    riverDepth: match.riverDepth,
    sunGoalDepth: match.sunGoalDepth,
    riverGoalDepth: match.riverGoalDepth,
  };

  match.lastResolution = resolution;
  broadcastToParticipants(match.participants, {
    type: 'match:round_resolved',
    match: toClientMatchState(match),
    resolution,
  });

  const isGameOver =
    match.sunDepth >= match.sunGoalDepth ||
    match.riverDepth >= match.riverGoalDepth ||
    match.roundNumber >= match.questions.length;

  match.advanceTimer = setTimeout(() => {
    if (isGameOver) {
      finishMatch(match);
    } else {
      match.roundNumber += 1;
      match.answers.clear();
      match.roundStartMs = Date.now();
      match.roundDeadlineMs = match.roundStartMs + ROUND_DURATION_MS;
      for (const p of match.participants) {
        p.answeredRound = false;
        p.lastCorrect = null;
        p.lastDamageDealt = 0;
      }
      broadcastToParticipants(match.participants, {
        type: 'match:state',
        match: toClientMatchState(match),
      });
      scheduleRoundTimers(match);
    }
  }, 2400);
}

function finishMatch(match: InternalMatch, forfeitByTeam?: TeamSide): void {
  if (!activeMatches.has(match.matchId)) return;
  clearMatchTimers(match);
  activeMatches.delete(match.matchId);

  for (const p of match.participants) {
    const dt = disconnectTimers.get(p.id);
    if (dt) {
      clearTimeout(dt);
      disconnectTimers.delete(p.id);
    }
  }

  rooms.delete(match.code);
  broadcastOpenRooms();

  let winnerTeam: TeamSide | 'draw' = 'draw';
  if (forfeitByTeam) {
    winnerTeam = forfeitByTeam === 'sun' ? 'river' : 'sun';
  } else if (match.sunDepth > match.riverDepth) {
    winnerTeam = 'sun';
  } else if (match.riverDepth > match.sunDepth) {
    winnerTeam = 'river';
  } else {
    // Tie-break by higher team total score if both hit bottom on exact same round
    const sunScore = match.participants.filter((p) => p.team === 'sun').reduce((a, p) => a + p.score, 0);
    const riverScore = match.participants.filter((p) => p.team === 'river').reduce((a, p) => a + p.score, 0);
    if (sunScore > riverScore) winnerTeam = 'sun';
    else if (riverScore > sunScore) winnerTeam = 'river';
  }

  for (const p of match.participants) {
    playerRoomCode.delete(p.id);

    const profile = getAnyProfile(p.id);
    if (!profile) continue;

    const prevXp = profile.xp;
    const prevTier = getRankByXp(prevXp).tier;
    const didWin = winnerTeam === p.team;
    const isDraw = winnerTeam === 'draw';

    const baseXp = didWin ? 115 + match.difficultyTier * 10 : isDraw ? 70 : 45 + Math.round(p.score / 50);
    const rankedBonus = match.isRanked ? 25 : 0;
    let xpAwarded = baseXp + rankedBonus;
    let xpPenalty = 0;

    if (didWin) {
      profile.xp += xpAwarded;
      profile.wins += 1;
      profile.streak += 1;
      if (profile.streak > profile.bestStreak) {
        profile.bestStreak = profile.streak;
      }
    } else if (isDraw) {
      profile.xp += xpAwarded;
    } else {
      profile.losses += 1;
      profile.streak = 0;
      if (profile.losses % 3 === 0) {
        xpPenalty = prevTier >= 6 ? 200 : 175;
        profile.xp = Math.max(0, prevXp - xpPenalty);
        xpAwarded = profile.xp - prevXp;
      } else {
        profile.xp += xpAwarded;
      }
    }
    profile.updatedAt = Date.now();
    persistIfAccount(profile);

    const newTier = getRankByXp(profile.xp).tier;
    const summary: MatchEndSummary = {
      winnerTeam,
      mode: match.mode,
      isRanked: match.isRanked,
      xpAwarded,
      xpPenalty,
      lossCount: profile.losses,
      forfeitByTeam,
      previousXp: prevXp,
      newXp: profile.xp,
      previousTier: prevTier,
      newTier,
      didRankUp: newTier > prevTier,
      participants: match.participants.map((part) => ({ ...part })),
    };

    sendToPlayer(p.id, {
      type: 'match:ended',
      summary,
      profile,
    });
  }
}

function removeFromQueue(playerId: string): void {
  const idx = matchmakingQueue.findIndex((q) => q.playerId === playerId);
  if (idx !== -1) {
    matchmakingQueue.splice(idx, 1);
  }
}

function tryMatchmakeQueue(): void {
  const now = Date.now();
  for (const mode of ['1v1', '2v2'] as const) {
    const needed = mode === '1v1' ? 2 : 4;
    const candidates = matchmakingQueue
      .filter((q) => q.mode === mode)
      .sort((a, b) => a.joinedAt - b.joinedAt);

    if (candidates.length < needed) continue;

    // Pass 1: Same region + close rank tier (<= 2 tiers)
    for (const region of REGIONS) {
      const regional = candidates
        .filter((c) => c.region === region)
        .sort((a, b) => a.tier - b.tier);
      if (regional.length >= needed) {
        const picked = regional.slice(0, needed);
        const tierSpread = Math.max(...picked.map((p) => p.tier)) - Math.min(...picked.map((p) => p.tier));
        const oldestWait = now - Math.min(...picked.map((p) => p.joinedAt));
        if (tierSpread <= 2 || oldestWait >= 4000) {
          for (const entry of picked) removeFromQueue(entry.playerId);
          launchQueuedRoom(mode, region, picked);
          return;
        }
      }
    }

    // Pass 2: After 6s wait, match any real players across regions in close tiers (or any tier at 8s)
    const oldestGlobalWait = now - candidates[0].joinedAt;
    if (oldestGlobalWait >= 6000) {
      const byTier = [...candidates].sort((a, b) => a.tier - b.tier);
      const picked = byTier.slice(0, needed);
      const tierSpread = Math.max(...picked.map((p) => p.tier)) - Math.min(...picked.map((p) => p.tier));
      if (tierSpread <= 2 || oldestGlobalWait >= 8000) {
        for (const entry of picked) removeFromQueue(entry.playerId);
        launchQueuedRoom(mode, picked[0].region, picked);
        return;
      }
    }
  }
}

function launchQueuedRoom(mode: MatchMode, region: RegionCode, entries: QueueEntry[]): void {
  const code = generateRoomCode();
  const maxHp = mode === '2v2' ? 160 : 100;
  const participants: MatchParticipant[] = [];
  for (let idx = 0; idx < entries.length; idx++) {
    const profile = getAnyProfile(entries[idx].playerId);
    if (!profile) continue;
    const team: TeamSide = idx < (mode === '2v2' ? 2 : 1) ? 'sun' : 'river';
    participants.push(profileToParticipant(profile, team, maxHp));
  }
  if (participants.length < 2) return;

  const room: InternalRoom = {
    code,
    mode,
    region,
    hostId: participants[0].id,
    status: 'waiting',
    isRankedQueue: true,
    isPublic: false,
    participants,
  };
  rooms.set(code, room);
  for (const p of participants) {
    playerRoomCode.set(p.id, code);
  }
  startMatchFromRoom(room);
}

// Broadcast queue heartbeat every 1 second
setInterval(() => {
  tryMatchmakeQueue();
  const now = Date.now();
  const onlineCount = playerSockets.size;
  for (const entry of matchmakingQueue) {
    const sameModeCount = matchmakingQueue.filter((q) => q.mode === entry.mode).length;
    const waitSeconds = Math.floor((now - entry.joinedAt) / 1000);
    const minT = Math.max(1, entry.tier - 1);
    const maxT = Math.min(8, entry.tier + 1);
    const bracketLabel =
      waitSeconds >= 8
        ? 'All Regions · Any Rank'
        : waitSeconds >= 6
          ? `All Regions · Tier ${minT}–${maxT}`
          : `${entry.region} · Tier ${minT}–${maxT}`;

    sendToPlayer(entry.playerId, {
      type: 'queue:status',
      searching: true,
      mode: entry.mode,
      region: entry.region,
      rankBracket: bracketLabel,
      waitSeconds,
      playersInQueue: sameModeCount,
      playersOnline: onlineCount,
    });
  }
}, 1000);

function findPlayerMatch(playerId: string): InternalMatch | undefined {
  for (const match of activeMatches.values()) {
    if (match.participants.some((p) => p.id === playerId)) {
      return match;
    }
  }
  return undefined;
}

// =========================================================================
// EXPRESS + WEBSOCKET BOOTSTRAP
// =========================================================================

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, playersOnline: playerSockets.size });
  });

  app.post('/api/auth/register', (req, res) => {
    const { username, password, region } = req.body ?? {};
    if (typeof username !== 'string' || !/^[a-zA-Z0-9_-]{3,16}$/.test(username.trim())) {
      res.status(400).json({ error: 'Username must be 3–16 characters (letters, numbers, _ or -).' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }
    const displayName = username.trim();
    const norm = displayName.toLowerCase();
    db.accounts = db.accounts ?? {};
    if (db.accounts[norm]) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    const playerId = `acc-${crypto.randomUUID().slice(0, 10)}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);

    db.accounts[norm] = {
      username: norm,
      displayName,
      salt,
      passwordHash,
      playerId,
      createdAt: Date.now(),
    };

    const profile: PlayerProfile = {
      id: playerId,
      username: displayName,
      isGuest: false,
      callsign: displayName,
      region: sanitizeRegion(region),
      xp: 0,
      wins: 0,
      losses: 0,
      streak: 0,
      bestStreak: 0,
      dailyCompletedDates: {},
      endlessBestScore: 0,
      endlessBestStreak: 0,
      updatedAt: Date.now(),
    };
    db.profiles[playerId] = profile;
    saveDb(db);

    const token = signSessionToken(playerId, false);
    res.json({ token, profile });
  });

  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Enter both username and password.' });
      return;
    }
    const norm = username.trim().toLowerCase();
    const account = db.accounts?.[norm];
    if (!account || !verifyPassword(password, account.salt, account.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }
    const profile = db.profiles[account.playerId];
    if (!profile) {
      res.status(404).json({ error: 'Account profile missing.' });
      return;
    }
    profile.username = account.displayName;
    profile.isGuest = false;
    const token = signSessionToken(profile.id, false);
    res.json({ token, profile });
  });

  app.post('/api/auth/guest', (req, res) => {
    const { callsign, region } = req.body ?? {};
    const profile = createGuestProfile(
      typeof callsign === 'string' ? callsign : undefined,
      sanitizeRegion(region),
    );
    const token = signSessionToken(profile.id, true);
    res.json({ token, profile });
  });

  app.post('/api/auth/logout', (req, res) => {
    const auth = getBearerAuth(req);
    if (auth?.isGuest) {
      guestProfiles.delete(auth.playerId);
    }
    res.json({ ok: true });
  });

  app.patch('/api/profile', (req, res) => {
    const auth = getBearerAuth(req);
    if (!auth) {
      res.status(401).json({ error: 'Sign in or join as Guest first.' });
      return;
    }
    const profile = getAnyProfile(auth.playerId);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const { callsign, region } = req.body ?? {};
    if (typeof callsign === 'string') {
      profile.callsign = sanitizeCallsign(callsign);
    }
    if (typeof region === 'string') {
      profile.region = sanitizeRegion(region);
    }
    profile.updatedAt = Date.now();
    persistIfAccount(profile);
    res.json({ profile });
  });

  app.get('/api/leaderboard', (req, res) => {
    const regionFilter = typeof req.query.region === 'string' ? req.query.region : 'ALL';
    const currentId = typeof req.query.playerId === 'string' ? req.query.playerId : '';
    const accountPlayerIds = new Set(Object.values(db.accounts ?? {}).map((acc) => acc.playerId));

    const entries: LeaderboardEntry[] = Object.values(db.profiles)
      .filter((p) => accountPlayerIds.has(p.id) && !p.isGuest && (regionFilter === 'ALL' || p.region === regionFilter))
      .sort((a, b) => b.xp - a.xp || b.wins - a.wins)
      .slice(0, 50)
      .map((p) => {
        const rank = getRankByXp(p.xp);
        return {
          id: p.id,
          callsign: p.callsign,
          region: p.region,
          xp: p.xp,
          tier: rank.tier,
          animalId: rank.id,
          animalName: rank.name,
          wins: p.wins,
          losses: p.losses,
          isCurrentUser: p.id === currentId,
        };
      });

    res.json({ entries });
  });

  app.get('/api/daily', (req, res) => {
    const auth = getBearerAuth(req);
    const playerId = auth?.playerId ?? (typeof req.query.playerId === 'string' ? req.query.playerId : '');
    const profile = playerId ? getAnyProfile(playerId) ?? null : null;
    const tier = profile ? getRankByXp(profile.xp).tier : 1;
    const today = getTodayUtcDateKey();
    const completedIds = profile?.dailyCompletedDates?.[today] ?? [];
    const prevRecent = playerId ? recentQuestionIds.get(playerId) ?? [] : [];
    const excludeSet = new Set<string>(prevRecent);
    const challenges = buildDailyChallenges(today, tier, completedIds, excludeSet);
    if (playerId) {
      const servedIds = challenges.flatMap((c) => c.questions.map((q) => q.id));
      recentQuestionIds.set(playerId, [...prevRecent, ...servedIds].slice(-150));
    }
    res.json({ dateKey: today, challenges });
  });

  app.post('/api/daily/complete', (req, res) => {
    const auth = getBearerAuth(req);
    if (!auth) {
      res.status(401).json({ error: 'Sign in or join as Guest first.' });
      return;
    }
    const profile = getAnyProfile(auth.playerId);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const { challengeId, correctCount, totalCount } = req.body ?? {};
    if (challengeId !== 'math' && challengeId !== 'science' && challengeId !== 'history') {
      res.status(400).json({ error: 'Invalid challenge id' });
      return;
    }

    const today = getTodayUtcDateKey();
    if (!profile.dailyCompletedDates[today]) {
      profile.dailyCompletedDates[today] = [];
    }

    const alreadyDone = profile.dailyCompletedDates[today].includes(challengeId);
    const prevTier = getRankByXp(profile.xp).tier;
    const prevXp = profile.xp;

    let xpEarned = 0;
    if (!alreadyDone) {
      const scoreRatio = Math.max(0.2, Math.min(1, Number(correctCount || 0) / Math.max(1, Number(totalCount || 5))));
      const baseReward = 180 + prevTier * 15;
      xpEarned = Math.round(baseReward * scoreRatio);
      profile.xp += xpEarned;
      profile.dailyCompletedDates[today].push(challengeId);
      profile.updatedAt = Date.now();
      persistIfAccount(profile);
    }

    const newTier = getRankByXp(profile.xp).tier;
    res.json({
      profile,
      xpEarned,
      alreadyCompleted: alreadyDone,
      previousXp: prevXp,
      previousTier: prevTier,
      newTier,
      didRankUp: newTier > prevTier,
    });
  });

  app.get('/api/endless/leaderboard', (req, res) => {
    const regionFilter = typeof req.query.region === 'string' ? req.query.region : 'ALL';
    const currentId = typeof req.query.playerId === 'string' ? req.query.playerId : '';
    const accountPlayerIds = new Set(Object.values(db.accounts ?? {}).map((acc) => acc.playerId));

    const entries: EndlessLeaderboardEntry[] = Object.values(db.profiles)
      .filter(
        (p) =>
          accountPlayerIds.has(p.id) &&
          !p.isGuest &&
          (regionFilter === 'ALL' || p.region === regionFilter) &&
          (p.endlessBestScore ?? 0) > 0,
      )
      .sort(
        (a, b) =>
          (b.endlessBestScore ?? 0) - (a.endlessBestScore ?? 0) ||
          (b.endlessBestStreak ?? 0) - (a.endlessBestStreak ?? 0),
      )
      .slice(0, 50)
      .map((p) => {
        const rank = getRankByXp(p.xp);
        return {
          id: p.id,
          callsign: p.callsign,
          region: p.region,
          tier: rank.tier,
          animalId: rank.id,
          animalName: rank.name,
          bestScore: p.endlessBestScore ?? 0,
          bestStreak: p.endlessBestStreak ?? 0,
          isCurrentUser: p.id === currentId,
        };
      });

    res.json({ entries });
  });

  app.post('/api/endless/start', (req, res) => {
    const auth = getBearerAuth(req);
    if (!auth) {
      res.status(401).json({ error: 'Sign in or join as Guest first.' });
      return;
    }
    const profile = getAnyProfile(auth.playerId);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const baseTier = getRankByXp(profile.xp).tier;
    const prevRecent = recentQuestionIds.get(profile.id) ?? [];
    const usedQuestionIds = new Set<string>(prevRecent);
    const [firstQ] = getQuestionsForMatch(baseTier, 1, usedQuestionIds);
    usedQuestionIds.add(firstQ.id);
    recentQuestionIds.set(profile.id, [...prevRecent, firstQ.id].slice(-150));

    const runId = `end-${crypto.randomUUID().slice(0, 10)}`;
    const now = Date.now();
    const run: InternalEndlessRun = {
      runId,
      playerId: profile.id,
      baseTier,
      currentTier: baseTier,
      score: 0,
      streak: 0,
      depth: 0,
      currentQuestion: firstQ,
      roundStartMs: now,
      roundDeadlineMs: now + ROUND_DURATION_MS,
      usedQuestionIds,
    };
    activeEndlessRuns.set(runId, run);

    const payload: EndlessRunState = {
      runId,
      question: toClientQuestion(firstQ),
      score: 0,
      streak: 0,
      depth: 0,
      currentTier: baseTier,
      roundDeadlineMs: run.roundDeadlineMs,
      roundDurationMs: ROUND_DURATION_MS,
      bestScore: profile.endlessBestScore ?? 0,
      bestStreak: profile.endlessBestStreak ?? 0,
    };
    res.json(payload);
  });

  app.post('/api/endless/answer', (req, res) => {
    const auth = getBearerAuth(req);
    if (!auth) {
      res.status(401).json({ error: 'Sign in or join as Guest first.' });
      return;
    }
    const { runId, answerText, timedOut } = req.body ?? {};
    if (typeof runId !== 'string' || !activeEndlessRuns.has(runId)) {
      res.status(404).json({ error: 'Endless run not found or already ended' });
      return;
    }
    const run = activeEndlessRuns.get(runId)!;
    if (run.playerId !== auth.playerId) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const profile = getAnyProfile(run.playerId);
    if (!profile) {
      activeEndlessRuns.delete(runId);
      res.status(404).json({ error: 'Profile not found' });
      return;
    }

    const now = Date.now();
    const expired = Boolean(timedOut) || now > run.roundDeadlineMs + 800;
    const rawText = typeof answerText === 'string' ? answerText : '';
    const cleaned = expired ? '(Timed Out)' : autoCorrectPhrase(rawText.trim().slice(0, 80), false);
    const isCorrect = !expired && cleaned.length > 0 && isTypedAnswerCorrect(cleaned, run.currentQuestion);
    const speedMs = expired ? ROUND_DURATION_MS : Math.max(200, now - run.roundStartMs);

    if (isCorrect) {
      const speedRatio = Math.max(0, 1 - speedMs / ROUND_DURATION_MS);
      const speedBonus = Math.round(Math.pow(speedRatio, 1.15) * 24);
      const streakBonus = Math.min(6, run.streak * 2);
      const descentDelta = 10 + speedBonus + streakBonus;
      const pointsEarned = 100 + speedBonus * 10 + Math.min(120, run.streak * 15);

      run.streak += 1;
      run.score += pointsEarned;
      run.depth += descentDelta;
      run.currentTier = Math.min(8, Math.max(run.baseTier, run.baseTier + Math.floor(run.streak / 3)));

      const prevAnswer = run.currentQuestion.answer;
      const prevExplanation = run.currentQuestion.explanation;

      const [nextQ] = getQuestionsForMatch(run.currentTier, 1, run.usedQuestionIds);
      run.usedQuestionIds.add(nextQ.id);
      const prevRecent = recentQuestionIds.get(run.playerId) ?? [];
      recentQuestionIds.set(run.playerId, [...prevRecent, nextQ.id].slice(-150));

      const nextRoundDelayMs = 1150;
      run.currentQuestion = nextQ;
      run.roundStartMs = now + nextRoundDelayMs;
      run.roundDeadlineMs = run.roundStartMs + ROUND_DURATION_MS;

      const payload: EndlessAnswerResult = {
        ended: false,
        correct: true,
        timedOut: false,
        submittedText: cleaned,
        correctAnswer: prevAnswer,
        explanation: prevExplanation,
        pointsEarned,
        descentDelta,
        speedMs,
        speedBonus,
        score: run.score,
        streak: run.streak,
        depth: run.depth,
        currentTier: run.currentTier,
        bestScore: Math.max(profile.endlessBestScore ?? 0, run.score),
        bestStreak: Math.max(profile.endlessBestStreak ?? 0, run.streak),
        nextQuestion: toClientQuestion(nextQ),
        roundDeadlineMs: run.roundDeadlineMs,
        roundDurationMs: ROUND_DURATION_MS,
      };
      res.json(payload);
      return;
    }

    // Wrong answer or timeout: Endless run ends immediately!
    activeEndlessRuns.delete(runId);

    const prevBestScore = profile.endlessBestScore ?? 0;
    const prevBestStreak = profile.endlessBestStreak ?? 0;
    const isNewHighScore = run.score > prevBestScore && run.score > 0;

    if (run.score > prevBestScore) {
      profile.endlessBestScore = run.score;
    }
    if (run.streak > prevBestStreak) {
      profile.endlessBestStreak = run.streak;
    }

    const prevTier = getRankByXp(profile.xp).tier;
    const xpEarned = run.streak > 0 ? Math.min(350, Math.max(20, Math.round(run.score / 20))) : 0;
    profile.xp += xpEarned;
    profile.updatedAt = Date.now();
    persistIfAccount(profile);
    const newTier = getRankByXp(profile.xp).tier;

    const payload: EndlessAnswerResult = {
      ended: true,
      correct: false,
      timedOut: expired,
      submittedText: cleaned,
      correctAnswer: run.currentQuestion.answer,
      explanation: run.currentQuestion.explanation,
      pointsEarned: 0,
      descentDelta: 0,
      speedMs,
      speedBonus: 0,
      score: run.score,
      streak: run.streak,
      depth: run.depth,
      currentTier: run.currentTier,
      bestScore: profile.endlessBestScore ?? 0,
      bestStreak: profile.endlessBestStreak ?? 0,
      isNewHighScore,
      xpEarned,
      previousTier: prevTier,
      newTier,
      didRankUp: newTier > prevTier,
      profile,
    };
    res.json(payload);
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = data.type;
      if (type === 'ws:auth') {
        const verified = verifySessionToken(data.token);
        if (!verified) return;
        const profile = getAnyProfile(verified.playerId);
        if (!profile) return;
        const pendingDisconnect = disconnectTimers.get(profile.id);
        if (pendingDisconnect) {
          clearTimeout(pendingDisconnect);
          disconnectTimers.delete(profile.id);
        }
        playerSockets.set(profile.id, ws);
        socketToPlayer.set(ws, profile.id);
        sendToPlayer(profile.id, {
          type: 'ws:connected',
          playerId: profile.id,
          playersOnline: playerSockets.size,
        });
        sendToPlayer(profile.id, { type: 'rooms:open_list', rooms: getOpenRoomsSummary() });
        broadcastPresence();

        // Reconnect into active PvP match if player refreshed or dropped briefly
        const active = findPlayerMatch(profile.id);
        if (active) {
          const part = active.participants.find((p) => p.id === profile.id);
          if (part) {
            part.connected = true;
            broadcastToParticipants(active.participants, {
              type: 'match:state',
              match: toClientMatchState(active),
            });
            sendToPlayer(profile.id, {
              type: 'match:started',
              match: toClientMatchState(active),
            });
          }
        }
        return;
      }

      const playerId = socketToPlayer.get(ws);
      if (!playerId) return;
      const profile = getAnyProfile(playerId);
      if (!profile) return;

      if (type === 'queue:join') {
        const mode: MatchMode = data.mode === '2v2' ? '2v2' : '1v1';
        const region = sanitizeRegion(data.region ?? profile.region);
        removeFromQueue(playerId);
        const tier = getRankByXp(profile.xp).tier;
        matchmakingQueue.push({
          playerId,
          mode,
          region,
          tier,
          joinedAt: Date.now(),
        });
        sendToPlayer(playerId, {
          type: 'queue:status',
          searching: true,
          mode,
          region,
          rankBracket: `${region} · Tier ${Math.max(1, tier - 1)}–${Math.min(8, tier + 1)}`,
          waitSeconds: 0,
          playersInQueue: matchmakingQueue.filter((q) => q.mode === mode).length,
          playersOnline: playerSockets.size,
        });
        tryMatchmakeQueue();
        return;
      }

      if (type === 'queue:leave') {
        removeFromQueue(playerId);
        sendToPlayer(playerId, {
          type: 'queue:status',
          searching: false,
          mode: '1v1',
          region: profile.region,
          rankBracket: '',
          waitSeconds: 0,
          playersInQueue: 0,
          playersOnline: playerSockets.size,
        });
        return;
      }

      if (type === 'room:create') {
        const mode: MatchMode = data.mode === '2v2' ? '2v2' : '1v1';
        const region = sanitizeRegion(data.region ?? profile.region);
        const isPublic = data.isPublic !== false;
        removeFromQueue(playerId);

        const prevCode = playerRoomCode.get(playerId);
        if (prevCode) {
          leaveRoom(playerId, prevCode);
        }

        const code = generateRoomCode();
        const maxHp = mode === '2v2' ? 160 : 100;
        const room: InternalRoom = {
          code,
          mode,
          region,
          hostId: playerId,
          status: 'waiting',
          isRankedQueue: false,
          isPublic,
          participants: [profileToParticipant(profile, 'sun', maxHp)],
        };
        rooms.set(code, room);
        playerRoomCode.set(playerId, code);
        broadcastRoom(room);
        broadcastOpenRooms();
        return;
      }

      if (type === 'room:toggle_public') {
        const code = playerRoomCode.get(playerId);
        if (!code) return;
        const room = rooms.get(code);
        if (!room || room.status !== 'waiting' || room.hostId !== playerId) return;
        room.isPublic = !room.isPublic;
        broadcastRoom(room);
        broadcastOpenRooms();
        return;
      }

      if (type === 'room:join') {
        const rawCode = typeof data.code === 'string' ? data.code.trim().toUpperCase() : '';
        const room = rooms.get(rawCode);
        if (!room) {
          sendToPlayer(playerId, { type: 'room:error', message: `Code "${rawCode}" not found.` });
          return;
        }
        if (room.status !== 'waiting') {
          sendToPlayer(playerId, { type: 'room:error', message: 'That room has already started.' });
          return;
        }
        const capacity = room.mode === '2v2' ? 4 : 2;
        if (room.participants.some((p) => p.id === playerId)) {
          broadcastRoom(room);
          return;
        }
        if (room.participants.length >= capacity) {
          sendToPlayer(playerId, { type: 'room:error', message: 'Room is already full.' });
          return;
        }

        const prevCode = playerRoomCode.get(playerId);
        if (prevCode && prevCode !== rawCode) {
          leaveRoom(playerId, prevCode);
        }

        const sunCount = room.participants.filter((p) => p.team === 'sun').length;
        const riverCount = room.participants.filter((p) => p.team === 'river').length;
        const maxPerTeam = room.mode === '2v2' ? 2 : 1;
        const assignedTeam: TeamSide = riverCount < maxPerTeam && riverCount <= sunCount ? 'river' : sunCount < maxPerTeam ? 'sun' : 'river';
        const maxHp = room.mode === '2v2' ? 160 : 100;

        room.participants.push(profileToParticipant(profile, assignedTeam, maxHp));
        playerRoomCode.set(playerId, room.code);
        broadcastRoom(room);
        broadcastOpenRooms();
        return;
      }

      if (type === 'room:switch_team') {
        const code = playerRoomCode.get(playerId);
        if (!code) return;
        const room = rooms.get(code);
        if (!room || room.status !== 'waiting') return;
        const target = room.participants.find((p) => p.id === playerId);
        if (!target) return;
        const nextTeam: TeamSide = target.team === 'sun' ? 'river' : 'sun';
        const maxPerTeam = room.mode === '2v2' ? 2 : 1;
        const nextTeamCount = room.participants.filter((p) => p.team === nextTeam).length;
        if (nextTeamCount >= maxPerTeam) {
          sendToPlayer(playerId, { type: 'room:error', message: 'Target team is already full.' });
          return;
        }
        target.team = nextTeam;
        broadcastRoom(room);
        return;
      }

      if (type === 'room:leave') {
        const code = playerRoomCode.get(playerId);
        if (code) leaveRoom(playerId, code);
        return;
      }

      if (type === 'room:start') {
        const code = playerRoomCode.get(playerId);
        if (!code) return;
        const room = rooms.get(code);
        if (!room || room.status !== 'waiting' || room.hostId !== playerId) return;

        const sunCount = room.participants.filter((p) => p.team === 'sun').length;
        const riverCount = room.participants.filter((p) => p.team === 'river').length;
        if (sunCount < 1 || riverCount < 1) {
          sendToPlayer(playerId, {
            type: 'room:error',
            message: 'Waiting for at least 1 real player on both Sun Canopy and River Mist teams.',
          });
          return;
        }

        startMatchFromRoom(room);
        return;
      }

      if (type === 'match:answer') {
        const match = findPlayerMatch(playerId);
        if (!match) return;
        const answerText = typeof data.answerText === 'string' ? data.answerText : '';
        if (answerText.trim().length > 0) {
          handlePlayerAnswer(match, playerId, answerText);
        }
        return;
      }

      if (type === 'match:forfeit') {
        const match = findPlayerMatch(playerId);
        if (!match) return;
        const p = match.participants.find((part) => part.id === playerId);
        if (!p) return;
        p.connected = false;
        const teamStillActive = match.participants.some((m) => m.team === p.team && m.connected);
        if (!teamStillActive) {
          finishMatch(match, p.team);
        } else {
          broadcastToParticipants(match.participants, {
            type: 'match:state',
            match: toClientMatchState(match),
          });
        }
        return;
      }

      if (type === 'match:callout') {
        const match = findPlayerMatch(playerId);
        if (!match) return;
        const p = match.participants.find((part) => part.id === playerId);
        if (!p) return;
        const allowed = ['Math Ready!', 'Got Science!', 'History Lock!', 'Synergy Surge!'];
        const text = typeof data.text === 'string' && allowed.includes(data.text) ? data.text : 'Synergy Surge!';
        for (const mate of match.participants) {
          if (mate.team === p.team) {
            sendToPlayer(mate.id, {
              type: 'match:callout',
              senderId: p.id,
              senderCallsign: p.callsign,
              team: p.team,
              text,
            });
          }
        }
        return;
      }
    });

    ws.on('close', () => {
      const playerId = socketToPlayer.get(ws);
      socketToPlayer.delete(ws);
      if (playerId) {
        if (playerSockets.get(playerId) === ws) {
          playerSockets.delete(playerId);
        }
        broadcastPresence();
        removeFromQueue(playerId);
        const code = playerRoomCode.get(playerId);
        if (code) {
          const room = rooms.get(code);
          if (room && room.status === 'waiting') {
            leaveRoom(playerId, code);
          }
        }
        const active = findPlayerMatch(playerId);
        if (active) {
          const p = active.participants.find((part) => part.id === playerId);
          if (p) {
            p.connected = false;
            broadcastToParticipants(active.participants, {
              type: 'match:state',
              match: toClientMatchState(active),
            });
            const existingTimer = disconnectTimers.get(playerId);
            if (existingTimer) clearTimeout(existingTimer);
            const timer = setTimeout(() => {
              disconnectTimers.delete(playerId);
              if (!activeMatches.has(active.matchId)) return;
              const teamStillConnected = active.participants.some(
                (part) => part.team === p.team && part.connected,
              );
              if (!teamStillConnected) {
                finishMatch(active, p.team);
              }
            }, 10000);
            disconnectTimers.set(playerId, timer);
          }
        }
      }
    });
  });

  function broadcastRoom(room: InternalRoom): void {
    const payload: LobbyRoomState = {
      code: room.code,
      mode: room.mode,
      region: room.region,
      hostId: room.hostId,
      status: room.status,
      isRankedQueue: room.isRankedQueue,
      isPublic: room.isPublic,
      participants: room.participants.map((p) => ({ ...p })),
    };
    broadcastToParticipants(room.participants, { type: 'room:state', room: payload });
  }

  function leaveRoom(playerId: string, code: string): void {
    playerRoomCode.delete(playerId);
    const room = rooms.get(code);
    if (!room) return;
    room.participants = room.participants.filter((p) => p.id !== playerId);
    if (room.participants.length === 0) {
      rooms.delete(code);
      broadcastOpenRooms();
      return;
    }
    if (room.hostId === playerId) {
      const nextHost = room.participants[0];
      if (nextHost) room.hostId = nextHost.id;
    }
    broadcastRoom(room);
    broadcastOpenRooms();
  }

  // Vite dev middleware vs production static dist
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Under the Tree server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Under the Tree server:', err);
  process.exit(1);
});
