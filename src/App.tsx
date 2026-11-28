import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActiveMatchState,
  LobbyRoomState,
  MatchEndSummary,
  MatchMode,
  OpenRoomSummary,
  PlayerProfile,
  RegionCode,
  ServerWsMessage,
  TeamSide,
} from './shared/types.ts';
import { AMAZON_RANKS } from './shared/ranks.ts';
import { TitleScreen } from './components/TitleScreen.tsx';
import { LobbyHub } from './components/LobbyHub.tsx';
import type { HubTab } from './components/LobbyHub.tsx';
import { BattleStage } from './components/BattleStage.tsx';
import { EndlessStage } from './components/EndlessStage.tsx';
import { PixelAnimalSprite } from './components/PixelAnimalSprite.tsx';
import { sound } from './utils/sound.ts';

type GameShellScreen = 'TITLE_MENU' | 'HUB' | 'PLAYING' | 'ENDLESS';

interface BannerNotification {
  title: string;
  subtitle: string;
  didRankUp?: boolean;
  newTier?: number;
}

export default function App() {
  const [screen, setScreen] = useState<GameShellScreen>('TITLE_MENU');
  const [hubTab, setHubTab] = useState<HubTab>('arena');
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [authToken, setAuthToken] = useState<string>('');
  const [initialAuthMode, setInitialAuthMode] = useState<'guest' | 'login' | 'register'>('guest');
  const [muted, setMuted] = useState<boolean>(sound.isMuted());

  const [playersOnline, setPlayersOnline] = useState<number>(1);
  const [openRooms, setOpenRooms] = useState<OpenRoomSummary[]>([]);
  const [queueStatus, setQueueStatus] = useState<{
    searching: boolean;
    mode: MatchMode;
    region: RegionCode;
    rankBracket: string;
    waitSeconds: number;
    playersInQueue: number;
    playersOnline: number;
  } | null>(null);

  const [room, setRoom] = useState<LobbyRoomState | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [activeMatch, setActiveMatch] = useState<ActiveMatchState | null>(null);
  const [matchSummary, setMatchSummary] = useState<MatchEndSummary | null>(null);
  const [paused, setPaused] = useState(false);
  const [calloutBanner, setCalloutBanner] = useState<{
    sender: string;
    text: string;
    team: TeamSide;
  } | null>(null);
  const [xpBanner, setXpBanner] = useState<BannerNotification | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const authTokenRef = useRef<string>('');
  authTokenRef.current = authToken;

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  // Establish authenticated WebSocket connection once session token exists
  useEffect(() => {
    if (!profile?.id || !authToken) return;

    let closedByCleanup = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        const token = authTokenRef.current;
        if (token) {
          ws.send(JSON.stringify({ type: 'ws:auth', token }));
        }
      };

      ws.onmessage = (event) => {
        let msg: ServerWsMessage;
        try {
          msg = JSON.parse(event.data) as ServerWsMessage;
        } catch {
          return;
        }

        if (msg.type === 'ws:connected') {
          setPlayersOnline(msg.playersOnline);
        } else if (msg.type === 'presence:count') {
          setPlayersOnline(msg.playersOnline);
        } else if (msg.type === 'rooms:open_list') {
          setOpenRooms(msg.rooms);
        } else if (msg.type === 'queue:status') {
          setPlayersOnline(msg.playersOnline);
          setQueueStatus(msg.searching ? msg : null);
        } else if (msg.type === 'room:state') {
          setRoomError(null);
          setRoom(msg.room);
        } else if (msg.type === 'room:error') {
          setRoomError(msg.message);
        } else if (msg.type === 'match:started') {
          setQueueStatus(null);
          setRoom(null);
          setMatchSummary(null);
          setPaused(false);
          setActiveMatch(msg.match);
          setScreen('PLAYING');
        } else if (msg.type === 'match:state') {
          setActiveMatch(msg.match);
        } else if (msg.type === 'match:round_resolved') {
          setActiveMatch(msg.match);
        } else if (msg.type === 'match:callout') {
          setCalloutBanner({
            sender: msg.senderCallsign,
            text: msg.text,
            team: msg.team,
          });
          setTimeout(() => {
            setCalloutBanner(null);
          }, 2200);
        } else if (msg.type === 'match:ended') {
          setProfile(msg.profile);
          setMatchSummary(msg.summary);
          if (msg.summary.didRankUp) {
            sound.playRankUp();
          } else {
            const me = msg.summary.participants.find((p) => p.id === msg.profile.id);
            if (me && msg.summary.winnerTeam === me.team) {
              sound.playVictory();
            }
          }
        }
      };

      ws.onclose = () => {
        if (!closedByCleanup) {
          reconnectTimer = setTimeout(connect, 1500);
        }
      };
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [profile?.id, authToken]);

  // Global mute key shortcut 'M' (outside text inputs)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'm' || e.key === 'M') {
        setMuted(sound.toggleMute());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleToggleMute = () => {
    setMuted(sound.toggleMute());
  };

  const handleAuthSuccess = (
    token: string,
    nextProfile: PlayerProfile,
    targetTab: HubTab = 'arena',
  ) => {
    sound.playClick();
    setAuthToken(token);
    setProfile(nextProfile);
    setHubTab(targetTab);
    setScreen('HUB');
  };

  const handleContinueFromTitle = (targetTab: HubTab = 'arena') => {
    sound.playClick();
    setHubTab(targetTab);
    setScreen('HUB');
  };

  const handleSignOut = async (openRegister = false) => {
    sound.playClick();
    const token = authTokenRef.current;
    if (token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    wsRef.current?.close();
    wsRef.current = null;
    setAuthToken('');
    setProfile(null);
    setQueueStatus(null);
    setRoom(null);
    setRoomError(null);
    setActiveMatch(null);
    setMatchSummary(null);
    setPaused(false);
    setInitialAuthMode(openRegister ? 'register' : 'guest');
    setScreen('TITLE_MENU');
  };

  const handleChangeRegion = async (region: RegionCode) => {
    if (!profile || !authToken) return;
    setProfile({ ...profile, region });
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ region }),
      });
      const data = await res.json();
      if (data.profile) setProfile(data.profile);
    } catch {
      // ignore
    }
  };

  const handleDailyUpdated = (
    updatedProfile: PlayerProfile,
    reward?: { xpEarned: number; didRankUp: boolean; previousTier: number; newTier: number },
  ) => {
    setProfile(updatedProfile);
    if (reward && reward.xpEarned > 0) {
      if (reward.didRankUp) sound.playRankUp();
      else sound.playVictory();
      const newRank = AMAZON_RANKS.find((r) => r.tier === reward.newTier);
      setXpBanner({
        title: reward.didRankUp && newRank ? `Promoted to ${newRank.name}!` : `Daily Trial Complete!`,
        subtitle: `+${reward.xpEarned} XP earned toward your Amazon climb.`,
        didRankUp: reward.didRankUp,
        newTier: reward.newTier,
      });
    }
  };

  return (
    <>
      {screen === 'TITLE_MENU' && (
        <TitleScreen
          profile={profile}
          initialAuthMode={initialAuthMode}
          muted={muted}
          onToggleMute={handleToggleMute}
          onAuthSuccess={handleAuthSuccess}
          onContinue={handleContinueFromTitle}
          onSignOut={() => handleSignOut(false)}
        />
      )}

      {screen === 'HUB' && profile && (
        <LobbyHub
          profile={profile}
          authToken={authToken}
          initialTab={hubTab}
          muted={muted}
          playersOnline={playersOnline}
          openRooms={openRooms}
          queueStatus={queueStatus}
          room={room}
          roomError={roomError}
          onToggleMute={handleToggleMute}
          onBackToTitle={() => setScreen('TITLE_MENU')}
          onSignOut={handleSignOut}
          onChangeRegion={handleChangeRegion}
          onJoinQueue={(mode, region) => sendWs({ type: 'queue:join', mode, region })}
          onLeaveQueue={() => sendWs({ type: 'queue:leave' })}
          onStartEndless={() => setScreen('ENDLESS')}
          onCreateRoom={(mode, region) => {
            setRoomError(null);
            sendWs({ type: 'room:create', mode, region, isPublic: true });
          }}
          onJoinRoom={(code) => {
            setRoomError(null);
            sendWs({ type: 'room:join', code });
          }}
          onSwitchTeam={() => sendWs({ type: 'room:switch_team' })}
          onToggleRoomPublic={() => sendWs({ type: 'room:toggle_public' })}
          onLeaveRoom={() => {
            setRoom(null);
            sendWs({ type: 'room:leave' });
          }}
          onStartRoom={() => sendWs({ type: 'room:start' })}
          onProfileUpdated={handleDailyUpdated}
        />
      )}

      {screen === 'ENDLESS' && profile && (
        <EndlessStage
          profile={profile}
          authToken={authToken}
          muted={muted}
          onToggleMute={handleToggleMute}
          onExit={() => {
            setHubTab('endless');
            setScreen('HUB');
          }}
          onProfileUpdated={(updated) => setProfile(updated)}
        />
      )}

      {screen === 'PLAYING' && activeMatch && profile && (
        <BattleStage
          match={activeMatch}
          currentPlayerId={profile.id}
          muted={muted}
          calloutBanner={calloutBanner}
          onAnswer={(answerText) => sendWs({ type: 'match:answer', answerText })}
          onCallout={(text) => sendWs({ type: 'match:callout', text })}
          onToggleMute={handleToggleMute}
          onPause={() => setPaused((p) => !p)}
        />
      )}

      {/* Pause Modal */}
      {screen === 'PLAYING' && paused && !matchSummary && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="pixel-panel p-6 max-w-sm w-full space-y-4 text-center">
            <h2 className="font-pixel text-xl text-amber-300">Match Paused</h2>
            <p className="text-xs text-emerald-200/80">
              Live server timers remain active during multiplayer battles.
            </p>
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setPaused(false);
                }}
                className="pixel-btn w-full h-11 bg-amber-400 text-[#132208] font-pixel text-xs cursor-pointer"
              >
                Resume Battle
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  sendWs({ type: 'match:forfeit' });
                  setPaused(false);
                  setActiveMatch(null);
                  setScreen('HUB');
                }}
                className="pixel-btn w-full h-11 bg-[#103326] text-emerald-100 font-pixel text-xs cursor-pointer"
              >
                Forfeit & Return to Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Match Victory / Defeat & Rank-Up Summary Modal */}
      {screen === 'PLAYING' && matchSummary && profile && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="pixel-panel p-6 max-w-lg w-full space-y-5">
            {(() => {
              const myPart = matchSummary.participants.find((p) => p.id === profile.id);
              const didWin = myPart && matchSummary.winnerTeam === myPart.team;
              const isDraw = matchSummary.winnerTeam === 'draw';
              const newRank =
                AMAZON_RANKS.find((r) => r.tier === matchSummary.newTier) ?? AMAZON_RANKS[0];

              return (
                <>
                  <div className="text-center space-y-2">
                    <div className="font-pixel text-2xl text-amber-300">
                      {isDraw ? 'Canopy Draw!' : didWin ? 'Victory!' : 'Defeated'}
                    </div>
                    {matchSummary.forfeitByTeam && (
                      <div className="text-xs font-mono-num text-cyan-300">
                        {myPart && matchSummary.forfeitByTeam !== myPart.team
                          ? 'Opponent left the match — victory awarded!'
                          : 'Match forfeited.'}
                      </div>
                    )}
                    <div
                      className={`text-sm font-mono-num ${
                        matchSummary.xpPenalty || matchSummary.xpAwarded < 0
                          ? 'text-rose-400 font-bold'
                          : 'text-emerald-200'
                      }`}
                    >
                      {matchSummary.xpPenalty
                        ? `${matchSummary.xpAwarded} XP (3-Loss Penalty)`
                        : `+${matchSummary.xpAwarded} XP Earned`}{' '}
                      · Total {matchSummary.newXp.toLocaleString()} XP
                    </div>
                    {!didWin && !isDraw && (
                      <div className="text-xs font-mono-num text-emerald-300/80">
                        {matchSummary.xpPenalty
                          ? `Every 3rd match loss deducts -${matchSummary.xpPenalty} XP${
                              matchSummary.previousTier >= 6 ? ' (Capybara+ Tier)' : ''
                            }.`
                          : `Loss ${(matchSummary.lossCount ?? 1) % 3}/3 · Next 3rd loss deducts -${
                              matchSummary.previousTier >= 6 ? 200 : 175
                            } XP`}
                      </div>
                    )}
                  </div>

                  {matchSummary.didRankUp && (
                    <div className="pixel-panel-dark border-amber-400 p-4 flex items-center gap-4">
                      <PixelAnimalSprite animalId={newRank.id} size={56} />
                      <div>
                        <div className="font-pixel text-sm text-amber-300">
                          Rank Up! Tier {newRank.tier}
                        </div>
                        <div className="font-bold text-emerald-50">{newRank.name}</div>
                        <div className="text-xs text-emerald-200/80">
                          Questions now scale to {newRank.difficultyLabel}.
                        </div>
                      </div>
                    </div>
                  )}

                  {matchSummary.newTier < matchSummary.previousTier && (
                    <div className="pixel-panel-dark border-rose-500 p-4 flex items-center gap-4">
                      <PixelAnimalSprite animalId={newRank.id} size={56} anim="none" />
                      <div>
                        <div className="font-pixel text-sm text-rose-400">
                          Rank Dropped · Tier {newRank.tier}
                        </div>
                        <div className="font-bold text-emerald-50">{newRank.name}</div>
                        <div className="text-xs text-emerald-200/80">
                          Win matches or Daily Trials to reclaim your rank.
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    {matchSummary.participants.map((p) => (
                      <div
                        key={p.id}
                        className="pixel-panel-dark px-3 py-2 flex items-center justify-between text-xs font-mono-num"
                      >
                        <div className="flex items-center gap-2.5">
                          <PixelAnimalSprite animalId={p.animalId} size={28} anim="none" />
                          <span className="font-semibold text-emerald-50">{p.callsign}</span>
                          <span className={p.team === 'sun' ? 'text-amber-300' : 'text-cyan-300'}>
                            {p.team === 'sun' ? 'Sun' : 'River'}
                          </span>
                        </div>
                        <span className="text-emerald-200">{p.score} pts</span>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        setMatchSummary(null);
                        setActiveMatch(null);
                        setScreen('HUB');
                      }}
                      className="pixel-btn h-11 bg-[#113528] text-emerald-100 font-pixel text-xs cursor-pointer"
                    >
                      Command Hub
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        setMatchSummary(null);
                        setActiveMatch(null);
                        setHubTab('arena');
                        setScreen('HUB');
                        sendWs({
                          type: 'queue:join',
                          mode: matchSummary.mode,
                          region: profile.region,
                        });
                      }}
                      className="pixel-btn h-11 bg-amber-400 text-[#132208] font-pixel text-xs cursor-pointer"
                    >
                      Find Next Match
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Daily Challenge XP / Rank Up Modal */}
      {xpBanner && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="pixel-panel p-6 max-w-sm w-full text-center space-y-4">
            {xpBanner.didRankUp && xpBanner.newTier && (
              <div className="flex justify-center">
                <PixelAnimalSprite
                  animalId={
                    (AMAZON_RANKS.find((r) => r.tier === xpBanner.newTier) ?? AMAZON_RANKS[0]).id
                  }
                  size={68}
                />
              </div>
            )}
            <h2 className="font-pixel text-lg text-amber-300">{xpBanner.title}</h2>
            <p className="text-sm text-emerald-200/90">{xpBanner.subtitle}</p>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setXpBanner(null);
              }}
              className="pixel-btn w-full h-11 bg-amber-400 text-[#132208] font-pixel text-xs cursor-pointer"
            >
              Continue
            </button>
          </div>
        </div>
      )}
    </>
  );
}
