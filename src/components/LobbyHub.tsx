import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Copy,
  Flame,
  Globe2,
  Infinity as InfinityIcon,
  KeyRound,
  Lock,
  LogOut,
  Play,
  Swords,
  Trophy,
  Unlock,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { REGIONS } from '../shared/types.ts';
import type {
  LobbyRoomState,
  MatchMode,
  OpenRoomSummary,
  PlayerProfile,
  RegionCode,
} from '../shared/types.ts';
import { getRankProgress } from '../shared/ranks.ts';
import { PixelAnimalSprite } from './PixelAnimalSprite.tsx';
import { DailyChallengeView } from './DailyChallengeView.tsx';
import { LeaderboardView } from './LeaderboardView.tsx';
import { RankLadderView } from './RankLadderView.tsx';
import { sound } from '../utils/sound.ts';

export type HubTab = 'arena' | 'endless' | 'daily' | 'leaderboard' | 'ranks';

interface LobbyHubProps {
  profile: PlayerProfile;
  authToken: string;
  initialTab?: HubTab;
  muted: boolean;
  playersOnline: number;
  openRooms: OpenRoomSummary[];
  queueStatus: {
    searching: boolean;
    mode: MatchMode;
    region: RegionCode;
    rankBracket: string;
    waitSeconds: number;
    playersInQueue: number;
    playersOnline: number;
  } | null;
  room: LobbyRoomState | null;
  roomError: string | null;
  onToggleMute: () => void;
  onBackToTitle: () => void;
  onSignOut: (openRegister?: boolean) => void;
  onChangeRegion: (region: RegionCode) => void;
  onJoinQueue: (mode: MatchMode, region: RegionCode) => void;
  onLeaveQueue: () => void;
  onStartEndless: () => void;
  onCreateRoom: (mode: MatchMode, region: RegionCode) => void;
  onJoinRoom: (code: string) => void;
  onSwitchTeam: () => void;
  onToggleRoomPublic: () => void;
  onLeaveRoom: () => void;
  onStartRoom: () => void;
  onProfileUpdated: (
    profile: PlayerProfile,
    reward?: { xpEarned: number; didRankUp: boolean; previousTier: number; newTier: number },
  ) => void;
}

export function LobbyHub({
  profile,
  authToken,
  initialTab = 'arena',
  muted,
  playersOnline,
  openRooms,
  queueStatus,
  room,
  roomError,
  onToggleMute,
  onBackToTitle,
  onSignOut,
  onChangeRegion,
  onJoinQueue,
  onLeaveQueue,
  onStartEndless,
  onCreateRoom,
  onJoinRoom,
  onSwitchTeam,
  onToggleRoomPublic,
  onLeaveRoom,
  onStartRoom,
  onProfileUpdated,
}: LobbyHubProps) {
  const [activeTab, setActiveTab] = useState<HubTab>(initialTab);
  const [selectedMode, setSelectedMode] = useState<MatchMode>('1v1');
  const [joinCode, setJoinCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const progress = getRankProgress(profile.xp);
  const isSearching = Boolean(queueStatus?.searching);

  const copyRoomCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    sound.playClick();
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1400);
  };

  const sunCount = room ? room.participants.filter((p) => p.team === 'sun').length : 0;
  const riverCount = room ? room.participants.filter((p) => p.team === 'river').length : 0;
  const canStartPvP = sunCount >= 1 && riverCount >= 1;

  return (
    <div className="min-h-screen bg-[#071913] text-emerald-50 flex flex-col">
      {/* Compact Game-World Header */}
      <header className="border-b-2 border-[#1f533f] bg-[#0a2119] px-4 md:px-8 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onBackToTitle();
              }}
              className="pixel-btn bg-[#0d261d] text-emerald-200 px-3 py-2 font-pixel text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>

            <div className="flex items-center gap-3">
              <div className="pixel-panel-dark p-1.5 shrink-0">
                <PixelAnimalSprite animalId={progress.current.id} size={36} anim="none" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-emerald-50 truncate">{profile.callsign}</span>
                  <span aria-hidden="true" className="text-emerald-400/60">·</span>
                  <span className="font-pixel text-amber-300 whitespace-nowrap">
                    {progress.current.shortName} (T{progress.current.tier})
                  </span>
                  <span aria-hidden="true" className="text-emerald-400/60">·</span>
                  <span
                    className={`font-mono-num text-[11px] whitespace-nowrap ${
                      profile.isGuest ? 'text-amber-200/80' : 'text-emerald-300'
                    }`}
                  >
                    {profile.isGuest ? 'Guest (Not Saved)' : `Saved (@${profile.username ?? profile.callsign})`}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <div className="w-28 md:w-36 h-2 bg-[#04100c] border border-[#2b6e53] overflow-hidden">
                    <div
                      className="h-full bg-amber-400 origin-left"
                      style={{ transform: `scaleX(${progress.percent / 100})` }}
                    />
                  </div>
                  <span className="text-[11px] font-mono-num text-emerald-200/80 whitespace-nowrap">
                    {progress.next
                      ? `${profile.xp} / ${progress.next.minXp} XP`
                      : `${profile.xp} XP · Apex`}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {profile.isGuest ? (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onSignOut(true);
                }}
                className="pixel-btn bg-amber-400 text-[#132208] h-10 px-3 text-xs font-pixel flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Create Account</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onSignOut(false);
                }}
                className="pixel-btn bg-[#0d261d] text-emerald-200 h-10 px-3 text-xs font-pixel flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}

            <label className="flex items-center gap-2 text-xs text-emerald-200 bg-[#071913] border-2 border-[#2b6e53] px-2.5 h-10">
              <Globe2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <select
                aria-label="Region"
                value={profile.region}
                onChange={(e) => {
                  sound.playClick();
                  onChangeRegion(e.target.value as RegionCode);
                }}
                className="bg-transparent text-emerald-50 font-mono-num text-xs focus:outline-none cursor-pointer"
              >
                {REGIONS.map((r) => (
                  <option key={r} value={r} className="bg-[#0a2119]">
                    {r}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="pixel-btn bg-[#0d261d] text-emerald-200 h-10 px-3 cursor-pointer shrink-0"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Primary Section Tabs */}
      <nav className="border-b-2 border-[#173f30] bg-[#081b14] px-4 md:px-8 py-2.5">
        <div className="max-w-6xl mx-auto grid grid-cols-2 sm:grid-cols-5 gap-2">
          {(
            [
              { id: 'arena', label: 'Play Match', icon: Swords },
              { id: 'endless', label: 'Endless', icon: InfinityIcon },
              { id: 'daily', label: 'Daily Trials', icon: Flame },
              { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
              { id: 'ranks', label: 'Amazon Ranks', icon: Users },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  sound.playClick();
                  setActiveTab(tab.id);
                }}
                className={`h-11 px-4 text-xs font-pixel flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer border-2 transition-colors ${
                  active
                    ? 'bg-amber-400 text-[#132208] border-amber-200'
                    : 'bg-[#0d261d] text-emerald-200 border-[#1f533f] hover:border-[#2b6e53]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Workspace */}
      <main className="flex-1 px-4 md:px-8 py-6">
        <div className="max-w-6xl mx-auto">
          {activeTab === 'arena' && (
            <div className="space-y-5">
              {room ? (
                /* Active Real-Player Room Lobby */
                <div className="pixel-panel p-6 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-mono-num text-emerald-300">
                        {room.mode.toUpperCase()} Real-Player Lobby · {room.region} ·{' '}
                        {room.isPublic ? 'Listed in Open Rooms' : 'Private Code Only'}
                      </div>
                      <div className="flex items-center gap-3 mt-1">
                        <span className="font-pixel text-2xl md:text-3xl text-amber-300 tracking-widest font-mono-num">
                          {room.code}
                        </span>
                        <button
                          type="button"
                          onClick={copyRoomCode}
                          className="pixel-btn bg-[#103326] text-emerald-100 px-3 py-1.5 text-xs font-pixel flex items-center gap-1.5 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {room.hostId === profile.id && (
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            onToggleRoomPublic();
                          }}
                          className="pixel-btn bg-[#103326] text-amber-200 px-3.5 py-2 text-xs font-pixel flex items-center gap-1.5 cursor-pointer"
                        >
                          {room.isPublic ? (
                            <Unlock className="w-3.5 h-3.5" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                          <span>{room.isPublic ? 'Public Room' : 'Private Code'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onSwitchTeam();
                        }}
                        className="pixel-btn bg-[#103326] text-cyan-200 px-3.5 py-2 text-xs font-pixel flex items-center gap-1.5 cursor-pointer"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        <span>Switch Team</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onLeaveRoom();
                        }}
                        className="pixel-btn bg-rose-900/70 text-rose-100 px-3.5 py-2 text-xs font-pixel cursor-pointer"
                      >
                        Leave Room
                      </button>
                    </div>
                  </div>

                  {roomError && (
                    <div className="pixel-panel-dark border-rose-500 px-4 py-2 text-xs text-rose-300">
                      {roomError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(['sun', 'river'] as const).map((side) => {
                      const teamMembers = room.participants.filter((p) => p.team === side);
                      const maxPerTeam = room.mode === '2v2' ? 2 : 1;
                      return (
                        <div key={side} className="pixel-panel-dark p-4 space-y-3">
                          <div className="flex items-center justify-between text-xs font-pixel">
                            <span className={side === 'sun' ? 'text-amber-300' : 'text-cyan-300'}>
                              {side === 'sun' ? 'Sun Canopy Team' : 'River Mist Team'}
                            </span>
                            <span className="font-mono-num text-emerald-300/80">
                              {teamMembers.length}/{maxPerTeam}
                            </span>
                          </div>

                          <div className="space-y-2">
                            {Array.from({ length: maxPerTeam }).map((_, slotIdx) => {
                              const member = teamMembers[slotIdx];
                              if (!member) {
                                return (
                                  <div
                                    key={slotIdx}
                                    className="border-2 border-dashed border-[#1f533f] px-3 py-3 text-xs text-emerald-300/60 font-mono-num"
                                  >
                                    Waiting for real player — Share code {room.code}
                                  </div>
                                );
                              }
                              return (
                                <div
                                  key={member.id}
                                  className="bg-[#0d261d] border-2 border-[#2b6e53] px-3 py-2 flex items-center justify-between gap-3"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <PixelAnimalSprite animalId={member.animalId} size={34} anim="none" />
                                    <div className="min-w-0">
                                      <div className="text-sm font-bold text-emerald-50 truncate">
                                        {member.callsign}
                                      </div>
                                      <div className="text-[11px] font-mono-num text-emerald-300/80">
                                        Tier {member.tier} · {member.region}
                                      </div>
                                    </div>
                                  </div>
                                  {member.id === room.hostId && (
                                    <span className="text-[11px] font-pixel text-amber-300">Host</span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {room.hostId === profile.id ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs font-mono-num text-emerald-300/85">
                        {canStartPvP
                          ? 'Both sides ready — launch live PvP match!'
                          : 'Waiting for at least 1 real opponent on River Mist Team.'}
                      </div>
                      <button
                        type="button"
                        disabled={!canStartPvP}
                        onClick={() => {
                          sound.playClick();
                          onStartRoom();
                        }}
                        className="pixel-btn bg-amber-400 text-[#132208] px-5 py-2.5 text-xs font-pixel flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <Swords className="w-4 h-4" />
                        <span>Start PvP Match</span>
                      </button>
                    </div>
                  ) : (
                    <div className="text-right text-xs font-mono-num text-emerald-300/80">
                      Waiting for room host to start the PvP tree race...
                    </div>
                  )}
                </div>
              ) : (
                /* Real-Player Matchmaking & Room Browser */
                <div className="space-y-5">
                  {profile.isGuest && (
                    <div className="pixel-panel-dark border-amber-400/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-amber-100/90">
                        <span className="font-pixel text-amber-300 mr-2">Guest Session:</span>
                        You are playing without an account. Progress is temporary and will not be saved.
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onSignOut(true);
                        }}
                        className="pixel-btn bg-amber-400 text-[#132208] px-3 py-1.5 text-xs font-pixel cursor-pointer shrink-0"
                      >
                        Save With Account
                      </button>
                    </div>
                  )}

                  {/* Step 1: Single Unified Mode Toggle */}
                  <div className="pixel-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-3">
                        <div className="font-pixel text-sm text-amber-300">1. Choose PvP Mode</div>
                        <span className="text-xs font-mono-num text-emerald-300">
                          {playersOnline} {playersOnline === 1 ? 'Explorer' : 'Explorers'} Online
                        </span>
                      </div>
                      <div className="text-xs text-emerald-200/80 mt-0.5">
                        100% live real-player duels from 0m canopy to the forest floor — zero bots.
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 shrink-0">
                      {(['1v1', '2v2'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          disabled={isSearching}
                          onClick={() => {
                            sound.playClick();
                            setSelectedMode(m);
                          }}
                          className={`pixel-btn px-5 py-2.5 text-xs font-pixel cursor-pointer ${
                            selectedMode === m
                              ? 'bg-amber-400 text-[#132208] border-amber-200'
                              : 'bg-[#081a14] text-emerald-100 border-[#2b6e53]'
                          }`}
                        >
                          {m === '1v1' ? '1v1 Duel (100m)' : '2v2 Team (160m)'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Step 2: Real Matchmaking & Room Code */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
                    {/* Option A: Live Ranked Queue */}
                    <section className="pixel-panel p-6 flex flex-col justify-between gap-5">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h2 className="font-pixel text-base text-amber-300">
                            2A. Ranked Matchmaking ({selectedMode.toUpperCase()})
                          </h2>
                          <span className="text-xs font-mono-num text-emerald-300">
                            {profile.region} · Tier {progress.current.tier}
                          </span>
                        </div>
                        <p className="text-sm text-emerald-200/85 leading-relaxed">
                          Pairs you strictly with real connected players. Searches your region and
                          rank first, then widens globally after 6 seconds.
                        </p>

                        {isSearching && queueStatus && (
                          <div className="pixel-panel-dark p-3.5 space-y-1.5 border-amber-400/60">
                            <div className="flex items-center justify-between text-xs font-mono-num">
                              <span className="font-pixel text-amber-300">
                                Searching Real {queueStatus.mode.toUpperCase()} Opponents...
                              </span>
                              <span>{queueStatus.waitSeconds}s</span>
                            </div>
                            <div className="text-xs text-emerald-300/85 font-mono-num">
                              {queueStatus.rankBracket} · Searching: {queueStatus.playersInQueue} · Online: {queueStatus.playersOnline}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2.5">
                        {!isSearching ? (
                          <button
                            type="button"
                            onClick={() => {
                              sound.playClick();
                              onJoinQueue(selectedMode, profile.region);
                            }}
                            className="pixel-btn w-full h-12 bg-amber-400 text-[#132208] font-pixel text-xs flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <Swords className="w-4 h-4" />
                            <span>Find Real Opponent ({selectedMode.toUpperCase()})</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              sound.playClick();
                              onLeaveQueue();
                            }}
                            className="pixel-btn w-full h-11 bg-rose-900/80 text-rose-100 font-pixel text-xs cursor-pointer"
                          >
                            Cancel Matchmaking
                          </button>
                        )}
                      </div>
                    </section>

                    {/* Option B: Private / Open Code Room */}
                    <section className="pixel-panel p-6 flex flex-col justify-between gap-5">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h2 className="font-pixel text-base text-cyan-300">
                            2B. Play With Friends ({selectedMode.toUpperCase()})
                          </h2>
                          <KeyRound className="w-4 h-4 text-cyan-300" />
                        </div>
                        <p className="text-sm text-emerald-200/85 leading-relaxed">
                          Host a lobby for friends or open explorers, or enter a 6-letter code to join directly.
                        </p>
                      </div>

                      <div className="space-y-3">
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            onCreateRoom(selectedMode, profile.region);
                          }}
                          className="pixel-btn w-full h-11 bg-cyan-400 text-[#051b24] font-pixel text-xs cursor-pointer"
                        >
                          Create {selectedMode.toUpperCase()} Room
                        </button>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={6}
                            value={joinCode}
                            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                            placeholder="Enter 6-letter code"
                            className="flex-1 h-11 px-3 bg-[#061812] border-2 border-[#2b6e53] text-amber-300 font-pixel tracking-widest text-sm uppercase focus:outline-none focus:border-cyan-400"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (joinCode.trim().length < 4) return;
                              sound.playClick();
                              onJoinRoom(joinCode.trim());
                            }}
                            className="pixel-btn h-11 px-5 bg-[#113528] text-emerald-50 border-[#2b6e53] font-pixel text-xs cursor-pointer shrink-0"
                          >
                            Join
                          </button>
                        </div>

                        {roomError && (
                          <div className="text-xs text-rose-300 font-medium">{roomError}</div>
                        )}
                      </div>
                    </section>
                  </div>

                  {/* Live Open Real-Player Rooms */}
                  {openRooms.length > 0 && (
                    <section className="pixel-panel p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-pixel text-sm text-emerald-200">
                          Open Real-Player Rooms ({openRooms.length})
                        </h3>
                        <span className="text-xs font-mono-num text-emerald-300/80">
                          Click Join to battle immediately
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {openRooms.map((r) => (
                          <div
                            key={r.code}
                            className="pixel-panel-dark px-4 py-3 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-emerald-50 truncate">
                                {r.hostCallsign} · Tier {r.hostTier}
                              </div>
                              <div className="text-xs font-mono-num text-emerald-300/80">
                                {r.mode.toUpperCase()} · {r.region} · {r.playerCount}/{r.capacity} Players · Code {r.code}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                sound.playClick();
                                onJoinRoom(r.code);
                              }}
                              className="pixel-btn bg-cyan-400 text-[#051b24] px-4 py-2 text-xs font-pixel cursor-pointer shrink-0"
                            >
                              Join
                            </button>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Quick Shortcut Bar to Daily XP Trials */}
                  <div className="pixel-panel-dark px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs md:text-sm text-emerald-200">
                      <span className="font-pixel text-amber-300 mr-2">Need XP?</span>
                      Complete today’s Math, Science & History trials to rank up faster.
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        setActiveTab('daily');
                      }}
                      className="pixel-btn bg-[#103326] text-amber-300 border-[#2b6e53] px-4 py-2 text-xs font-pixel flex items-center gap-2 cursor-pointer"
                    >
                      <Flame className="w-4 h-4" />
                      <span>Open Daily Trials</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'endless' && (
            <div className="space-y-6">
              <div className="pixel-panel p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="font-pixel text-xl text-amber-300">Endless Tree Survival</div>
                  <p className="text-sm text-emerald-200/85 leading-relaxed">
                    Keep answering Math, Science, and History questions back-to-back until you miss
                    one or run out of time (20s per question). Faster answers drop further and score
                    more points, with difficulty climbing every 3 answers!
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 shrink-0">
                  <div className="pixel-panel-dark px-4 py-2.5 text-center">
                    <div className="text-[10px] font-mono-num text-emerald-300/80">YOUR HIGH SCORE</div>
                    <div className="font-pixel text-lg text-cyan-300 font-mono-num">
                      {(profile.endlessBestScore ?? 0).toLocaleString()}
                    </div>
                  </div>
                  <div className="pixel-panel-dark px-4 py-2.5 text-center">
                    <div className="text-[10px] font-mono-num text-emerald-300/80">BEST STREAK</div>
                    <div className="font-pixel text-lg text-emerald-300 font-mono-num">
                      {profile.endlessBestStreak ?? 0} Qs
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onStartEndless();
                    }}
                    className="pixel-btn h-12 px-6 bg-amber-400 text-[#132208] font-pixel text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Start Endless Run</span>
                  </button>
                </div>
              </div>

              <LeaderboardView currentPlayerId={profile.id} initialBoard="endless" />
            </div>
          )}

          {activeTab === 'daily' && (
            <DailyChallengeView
              playerId={profile.id}
              authToken={authToken}
              onProfileUpdated={onProfileUpdated}
            />
          )}

          {activeTab === 'leaderboard' && <LeaderboardView currentPlayerId={profile.id} />}

          {activeTab === 'ranks' && (
            <RankLadderView currentXp={profile.xp} currentTier={progress.current.tier} />
          )}
        </div>
      </main>
    </div>
  );
}
