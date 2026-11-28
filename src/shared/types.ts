export type RegionCode = 'NA-East' | 'NA-West' | 'SA-Amazon' | 'EU-West' | 'APAC';

export const REGIONS: readonly RegionCode[] = [
  'NA-East',
  'NA-West',
  'SA-Amazon',
  'EU-West',
  'APAC',
] as const;

export type Subject = 'Math' | 'Science' | 'History';

export const SUBJECTS: readonly Subject[] = ['Math', 'Science', 'History'] as const;

export type MatchMode = '1v1' | '2v2';

export type TeamSide = 'sun' | 'river';

export type AnimalId =
  | 'ant'
  | 'frog'
  | 'boa'
  | 'toucan'
  | 'otter'
  | 'capybara'
  | 'eagle'
  | 'jaguar';

export interface RankTier {
  tier: number; // 1 to 8
  id: AnimalId;
  name: string;
  shortName: string;
  minXp: number;
  accentHex: string;
  badgeBgHex: string;
  difficultyLabel: string;
  habitatNote: string;
  imageUrl?: string;
}

export interface Question {
  id: string;
  subject: Subject;
  tier: number; // 1 (Ant) .. 8 (Jaguar)
  prompt: string;
  answer: string;
  acceptedAnswers: string[];
  inputHint?: string;
  explanation: string;
}

export interface ClientQuestion {
  id: string;
  subject: Subject;
  tier: number;
  prompt: string;
  inputHint?: string;
}

export interface PlayerProfile {
  id: string;
  username?: string;
  isGuest?: boolean;
  callsign: string;
  region: RegionCode;
  xp: number;
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  dailyCompletedDates: Record<string, string[]>; // 'YYYY-MM-DD' -> ['math' | 'science' | 'history']
  endlessBestScore?: number;
  endlessBestStreak?: number;
  updatedAt: number;
}

export interface LeaderboardEntry {
  id: string;
  callsign: string;
  region: RegionCode;
  xp: number;
  tier: number;
  animalId: AnimalId;
  animalName: string;
  wins: number;
  losses: number;
  isCurrentUser?: boolean;
}

export interface EndlessLeaderboardEntry {
  id: string;
  callsign: string;
  region: RegionCode;
  tier: number;
  animalId: AnimalId;
  animalName: string;
  bestScore: number;
  bestStreak: number;
  isCurrentUser?: boolean;
}

export interface EndlessRunState {
  runId: string;
  question: ClientQuestion;
  score: number;
  streak: number;
  depth: number;
  currentTier: number;
  roundDeadlineMs: number;
  roundDurationMs: number;
  bestScore: number;
  bestStreak: number;
}

export interface EndlessAnswerResult {
  ended: boolean;
  correct: boolean;
  timedOut: boolean;
  submittedText: string;
  correctAnswer: string;
  explanation: string;
  pointsEarned: number;
  descentDelta: number;
  speedMs: number;
  speedBonus: number;
  score: number;
  streak: number;
  depth: number;
  currentTier: number;
  bestScore: number;
  bestStreak: number;
  isNewHighScore?: boolean;
  xpEarned?: number;
  previousTier?: number;
  newTier?: number;
  didRankUp?: boolean;
  profile?: PlayerProfile;
  nextQuestion?: ClientQuestion;
  roundDeadlineMs?: number;
  roundDurationMs?: number;
}

export interface DailyChallengeInfo {
  id: 'math' | 'science' | 'history';
  subject: Subject;
  title: string;
  subtitle: string;
  xpReward: number;
  completed: boolean;
  questions: Question[];
}

export interface MatchParticipant {
  id: string;
  callsign: string;
  region: RegionCode;
  xp: number;
  tier: number;
  animalId: AnimalId;
  team: TeamSide;
  ready: boolean;
  connected: boolean;
  hp: number;
  maxHp: number;
  streak: number;
  score: number;
  answeredRound: boolean;
  lastCorrect: boolean | null;
  lastDamageDealt: number;
}

export interface LobbyRoomState {
  code: string;
  mode: MatchMode;
  region: RegionCode;
  hostId: string;
  status: 'waiting' | 'in_match' | 'finished';
  isRankedQueue: boolean;
  isPublic: boolean;
  participants: MatchParticipant[];
}

export interface OpenRoomSummary {
  code: string;
  mode: MatchMode;
  region: RegionCode;
  hostCallsign: string;
  hostTier: number;
  playerCount: number;
  capacity: number;
}

export interface RoundResolution {
  roundNumber: number;
  correctAnswer: string;
  explanation: string;
  synergyTriggered: {
    sun: boolean;
    river: boolean;
  };
  events: Array<{
    playerId: string;
    team: TeamSide;
    correct: boolean;
    submittedText: string;
    descentDelta: number; // positive = moved down toward bottom, negative = slipped up
    speedMs: number;
    speedBonus?: number;
  }>;
  sunDepth: number;
  riverDepth: number;
  sunGoalDepth: number;
  riverGoalDepth: number;
}

export interface MatchEndSummary {
  winnerTeam: TeamSide | 'draw';
  mode: MatchMode;
  isRanked: boolean;
  xpAwarded: number;
  xpPenalty?: number;
  lossCount?: number;
  forfeitByTeam?: TeamSide;
  previousXp: number;
  newXp: number;
  previousTier: number;
  newTier: number;
  didRankUp: boolean;
  participants: MatchParticipant[];
}

export interface ActiveMatchState {
  matchId: string;
  code: string;
  mode: MatchMode;
  region: RegionCode;
  isRanked: boolean;
  difficultyTier: number;
  roundNumber: number;
  totalRounds: number;
  roundDeadlineMs: number;
  roundDurationMs: number;
  question: ClientQuestion;
  sunDepth: number;
  sunGoalDepth: number;
  riverDepth: number;
  riverGoalDepth: number;
  participants: MatchParticipant[];
  lastResolution: RoundResolution | null;
}

export type ServerWsMessage =
  | { type: 'ws:connected'; playerId: string; playersOnline: number }
  | { type: 'presence:count'; playersOnline: number }
  | {
      type: 'queue:status';
      searching: boolean;
      mode: MatchMode;
      region: RegionCode;
      rankBracket: string;
      waitSeconds: number;
      playersInQueue: number;
      playersOnline: number;
    }
  | { type: 'rooms:open_list'; rooms: OpenRoomSummary[] }
  | { type: 'room:state'; room: LobbyRoomState }
  | { type: 'room:error'; message: string }
  | { type: 'match:started'; match: ActiveMatchState }
  | { type: 'match:state'; match: ActiveMatchState }
  | { type: 'match:round_resolved'; match: ActiveMatchState; resolution: RoundResolution }
  | { type: 'match:callout'; senderId: string; senderCallsign: string; team: TeamSide; text: string }
  | { type: 'match:ended'; summary: MatchEndSummary; profile: PlayerProfile };
