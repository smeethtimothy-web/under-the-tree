import { useEffect, useRef, useState } from 'react';
import {
  Flame,
  Infinity as InfinityIcon,
  LogIn,
  LogOut,
  Play,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { REGIONS } from '../shared/types.ts';
import type { PlayerProfile, RegionCode } from '../shared/types.ts';
import { getRankByXp } from '../shared/ranks.ts';
import { PixelAnimalSprite } from './PixelAnimalSprite.tsx';
import type { HubTab } from './LobbyHub.tsx';

type AuthMode = 'guest' | 'login' | 'register';

interface TitleScreenProps {
  profile: PlayerProfile | null;
  initialAuthMode?: AuthMode;
  muted: boolean;
  onToggleMute: () => void;
  onAuthSuccess: (token: string, profile: PlayerProfile, targetTab?: HubTab) => void;
  onContinue: (targetTab?: HubTab) => void;
  onSignOut: () => void;
}

export function TitleScreen({
  profile,
  initialAuthMode = 'guest',
  muted,
  onToggleMute,
  onAuthSuccess,
  onContinue,
  onSignOut,
}: TitleScreenProps) {
  const [authMode, setAuthMode] = useState<AuthMode>(initialAuthMode);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [guestName, setGuestName] = useState('');
  const [region, setRegion] = useState<RegionCode>(profile?.region ?? 'NA-East');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bgLoaded, setBgLoaded] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setAuthMode(initialAuthMode);
    setErrorMsg(null);
  }, [initialAuthMode]);

  useEffect(() => {
    if (profile) {
      setRegion(profile.region);
    }
  }, [profile]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let animId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const flies = Array.from({ length: 28 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 18,
      vy: -8 - Math.random() * 14,
      size: Math.random() > 0.5 ? 4 : 3,
      phase: Math.random() * Math.PI * 2,
    }));

    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const f of flies) {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.phase += dt * 2.4;
        if (f.y < -10) {
          f.y = canvas.height + 10;
          f.x = Math.random() * canvas.width;
        }
        if (f.x < -10) f.x = canvas.width + 10;
        if (f.x > canvas.width + 10) f.x = -10;

        const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(f.phase));
        ctx.fillStyle = `rgba(250, 204, 21, ${alpha.toFixed(2)})`;
        ctx.fillRect(Math.round(f.x), Math.round(f.y), f.size, f.size);
      }
      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const currentRank = getRankByXp(profile?.xp ?? 0);

  const launchGuest = async (targetTab: HubTab = 'arena') => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callsign: guestName.trim() || undefined,
          region,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.token || !data.profile) {
        setErrorMsg(data.error ?? 'Could not start guest session.');
        return;
      }
      onAuthSuccess(data.token, data.profile, targetTab);
    } catch {
      setErrorMsg('Network error starting guest session.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent, targetTab: HubTab = 'arena') => {
    e.preventDefault();
    if (authMode === 'guest') {
      await launchGuest(targetTab);
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        authMode === 'register'
          ? { username: username.trim(), password, region }
          : { username: username.trim(), password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.token || !data.profile) {
        setErrorMsg(data.error ?? 'Authentication failed.');
        return;
      }
      onAuthSuccess(data.token, data.profile, targetTab);
    } catch {
      setErrorMsg('Network error connecting to server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleShortcut = (targetTab: HubTab) => {
    if (profile) {
      onContinue(targetTab);
      return;
    }
    if (authMode === 'guest') {
      launchGuest(targetTab);
      return;
    }
    setErrorMsg('Sign in, create an account, or switch to Guest to enter.');
  };

  return (
    <div className="relative w-full min-h-screen overflow-y-auto bg-[#061812] flex flex-col justify-between select-none">
      {bgLoaded ? (
        <img
          src="/src/assets/images/title_amazon_canopy_1795843048201.jpg"
          alt="Pixel art Amazon rainforest canopy at golden twilight"
          referrerPolicy="no-referrer"
          onError={() => setBgLoaded(false)}
          className="absolute inset-0 w-full h-full object-cover pixelated"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(155deg, #062219 0%, #0b3a29 45%, #165b3d 78%, #3c4d24 100%)',
          }}
        />
      )}

      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(4,16,12,0.94) 0%, rgba(4,16,12,0.82) 52%, rgba(4,16,12,0.28) 100%)',
        }}
      />

      <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none" />

      <div className="relative z-10 flex items-center justify-end p-5">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pixel-btn bg-[#0d261d] text-emerald-200 px-3 py-2 text-xs font-pixel flex items-center gap-2 cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          <span>{muted ? 'Sound Off' : 'Sound On'}</span>
        </button>
      </div>

      <main className="relative z-10 flex-1 flex items-center px-6 md:px-14 lg:px-20 pb-6">
        <div className="w-full max-w-xl space-y-5">
          <div className="space-y-3">
            <svg
              viewBox="0 0 460 96"
              className="w-full max-w-[440px] h-auto drop-shadow-[0_6px_0_rgba(2,10,7,0.9)]"
              role="img"
              aria-label="Under the Tree"
            >
              <rect x="4" y="6" width="452" height="82" fill="#0A231A" stroke="#F5B82E" strokeWidth="4" />
              <rect x="10" y="12" width="440" height="70" fill="none" stroke="#22C55E" strokeWidth="2" />
              <rect x="12" y="14" width="6" height="6" fill="#F5B82E" />
              <rect x="442" y="14" width="6" height="6" fill="#F5B82E" />
              <rect x="12" y="74" width="6" height="6" fill="#F5B82E" />
              <rect x="442" y="74" width="6" height="6" fill="#F5B82E" />
              <text
                x="230"
                y="53"
                textAnchor="middle"
                fill="#FDE047"
                fontSize="32"
                fontFamily="Silkscreen, monospace"
                fontWeight="700"
                letterSpacing="2"
              >
                UNDER THE TREE
              </text>
              <text
                x="230"
                y="74"
                textAnchor="middle"
                fill="#6EE7B7"
                fontSize="11"
                fontFamily="Silkscreen, monospace"
                letterSpacing="2"
              >
                REAL-PLAYER AMAZON TRIVIA PvP
              </text>
            </svg>

            <p className="text-emerald-100/90 text-sm md:text-base max-w-md leading-relaxed">
              Race live players down the Amazon tree by typing fast Math, Science, and History
              answers. Create an account to save your progress, or jump in as a Guest.
            </p>
          </div>

          <div className="pixel-panel p-5 space-y-4">
            {profile ? (
              /* Signed-in / Active Guest Session Card */
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="pixel-panel-dark p-2 shrink-0">
                      <PixelAnimalSprite animalId={currentRank.id} size={52} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-mono-num text-emerald-300/85">
                        {profile.isGuest
                          ? 'Guest Mode · Progress Not Saved'
                          : `Saved Account · @${profile.username ?? profile.callsign}`}
                      </div>
                      <div className="font-pixel text-base text-amber-300 truncate">
                        {profile.callsign} · {currentRank.shortName}
                      </div>
                      <div className="text-xs font-mono-num text-emerald-200/80">
                        Tier {currentRank.tier} · {profile.xp.toLocaleString()} XP · {profile.wins}W / {profile.losses}L
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onSignOut}
                    className="pixel-btn bg-[#0d261d] text-emerald-200 px-3 py-2 text-xs font-pixel flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onContinue('arena')}
                  className="pixel-btn w-full h-12 bg-amber-400 text-[#132208] font-pixel text-base tracking-wide flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Enter Command Hub</span>
                </button>
              </div>
            ) : (
              /* Guest / Sign In / Create Account Selector */
              <form onSubmit={(e) => handleAuthSubmit(e, 'arena')} className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'guest', label: 'Guest', icon: UserCheck },
                      { id: 'register', label: 'Create Account', icon: UserPlus },
                      { id: 'login', label: 'Sign In', icon: LogIn },
                    ] as const
                  ).map((mode) => {
                    const Icon = mode.icon;
                    const active = authMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          setAuthMode(mode.id);
                          setErrorMsg(null);
                        }}
                        className={`h-10 px-2 text-xs font-pixel flex items-center justify-center gap-1.5 border-2 cursor-pointer transition-colors ${
                          active
                            ? 'bg-amber-400 text-[#132208] border-amber-200'
                            : 'bg-[#081a14] text-emerald-200 border-[#2b6e53] hover:border-emerald-400'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{mode.label}</span>
                      </button>
                    );
                  })}
                </div>

                {authMode === 'guest' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="block text-xs font-medium text-emerald-200">
                          Guest Display Name
                        </span>
                        <input
                          type="text"
                          maxLength={16}
                          value={guestName}
                          onChange={(e) => setGuestName(e.target.value)}
                          placeholder="GuestScout"
                          className="w-full h-11 px-3 bg-[#061812] border-2 border-[#2b6e53] text-emerald-50 text-sm font-medium focus:outline-none focus:border-amber-400"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="block text-xs font-medium text-emerald-200">Region</span>
                        <select
                          value={region}
                          onChange={(e) => setRegion(e.target.value as RegionCode)}
                          className="w-full h-11 px-3 bg-[#061812] border-2 border-[#2b6e53] text-emerald-50 text-sm font-medium focus:outline-none focus:border-amber-400"
                        >
                          {REGIONS.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <p className="text-xs text-amber-200/85">
                      Guest mode does not save your XP, rank, or high scores after you leave.
                    </p>
                  </div>
                )}

                {authMode === 'register' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="block text-xs font-medium text-emerald-200">Username</span>
                        <input
                          type="text"
                          required
                          minLength={3}
                          maxLength={16}
                          autoComplete="username"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="3–16 chars (letters/numbers)"
                          className="w-full h-11 px-3 bg-[#061812] border-2 border-[#2b6e53] text-emerald-50 text-sm font-medium focus:outline-none focus:border-amber-400"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="block text-xs font-medium text-emerald-200">Password</span>
                        <input
                          type="password"
                          required
                          minLength={6}
                          maxLength={128}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="At least 6 characters"
                          className="w-full h-11 px-3 bg-[#061812] border-2 border-[#2b6e53] text-emerald-50 text-sm font-medium focus:outline-none focus:border-amber-400"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="block text-xs font-medium text-emerald-200">Region</span>
                      <select
                        value={region}
                        onChange={(e) => setRegion(e.target.value as RegionCode)}
                        className="w-full h-11 px-3 bg-[#061812] border-2 border-[#2b6e53] text-emerald-50 text-sm font-medium focus:outline-none focus:border-amber-400"
                      >
                        {REGIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </label>

                    <p className="text-xs text-emerald-300/85">
                      Saves your XP, Amazon animal rank, win/loss stats, and Endless high scores.
                    </p>
                  </div>
                )}

                {authMode === 'login' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="block text-xs font-medium text-emerald-200">Username</span>
                      <input
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Your account username"
                        className="w-full h-11 px-3 bg-[#061812] border-2 border-[#2b6e53] text-emerald-50 text-sm font-medium focus:outline-none focus:border-amber-400"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="block text-xs font-medium text-emerald-200">Password</span>
                      <input
                        type="password"
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Your password"
                        className="w-full h-11 px-3 bg-[#061812] border-2 border-[#2b6e53] text-emerald-50 text-sm font-medium focus:outline-none focus:border-amber-400"
                      />
                    </label>
                  </div>
                )}

                {errorMsg && (
                  <div className="pixel-panel-dark border-rose-500 px-3 py-2 text-xs text-rose-300">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="pixel-btn w-full h-12 bg-amber-400 text-[#132208] font-pixel text-sm md:text-base tracking-wide flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {submitting
                      ? 'Connecting...'
                      : authMode === 'guest'
                        ? 'Play as Guest (No Save)'
                        : authMode === 'register'
                          ? 'Create Account & Save'
                          : 'Sign In & Play'}
                  </span>
                </button>
              </form>
            )}

            {/* One-Click Direct Section Shortcuts */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleShortcut('endless')}
                className="pixel-btn h-10 bg-[#0d261d] text-cyan-200 border-[#2b6e53] text-xs font-pixel flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <InfinityIcon className="w-3.5 h-3.5 text-cyan-300" />
                <span>Endless</span>
              </button>
              <button
                type="button"
                onClick={() => handleShortcut('daily')}
                className="pixel-btn h-10 bg-[#0d261d] text-emerald-100 border-[#2b6e53] text-xs font-pixel flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5 text-amber-300" />
                <span>Daily</span>
              </button>
              <button
                type="button"
                onClick={() => handleShortcut('leaderboard')}
                className="pixel-btn h-10 bg-[#0d261d] text-emerald-100 border-[#2b6e53] text-xs font-pixel flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5 text-amber-300" />
                <span>Scores</span>
              </button>
              <button
                type="button"
                onClick={() => handleShortcut('ranks')}
                className="pixel-btn h-10 bg-[#0d261d] text-emerald-100 border-[#2b6e53] text-xs font-pixel flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-emerald-300" />
                <span>Animals</span>
              </button>
            </div>
          </div>

          <div className="text-xs font-mono-num text-emerald-200/80">
            Real-Player PvP · Typed Autocorrect Answers · M Mute · Esc Pause
          </div>
        </div>
      </main>

      <div className="relative z-10 h-4" />
    </div>
  );
}
