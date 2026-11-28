import { useEffect, useRef, useState } from 'react';
import { ArrowDown, Check, Pause, Send, ShieldAlert, Volume2, VolumeX, X, Zap } from 'lucide-react';
import type { ActiveMatchState, RoundResolution, TeamSide } from '../shared/types.ts';
import { AMAZON_RANKS } from '../shared/ranks.ts';
import { autoCorrectPhrase } from '../shared/questions.ts';
import { PixelAnimalSprite } from './PixelAnimalSprite.tsx';
import { sound } from '../utils/sound.ts';

interface BattleStageProps {
  match: ActiveMatchState;
  currentPlayerId: string;
  muted: boolean;
  calloutBanner: { sender: string; text: string; team: TeamSide } | null;
  onAnswer: (answerText: string) => void;
  onCallout: (text: string) => void;
  onToggleMute: () => void;
  onPause: () => void;
}

interface FloatingClimbNote {
  id: string;
  team: TeamSide;
  label: string;
  color: string;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export function BattleStage({
  match,
  currentPlayerId,
  muted,
  calloutBanner,
  onAnswer,
  onCallout,
  onToggleMute,
  onPause,
}: BattleStageProps) {
  const [typedInput, setTypedInput] = useState('');
  const [submittedAnswer, setSubmittedAnswer] = useState<string | null>(null);
  const [timeLeftMs, setTimeLeftMs] = useState(match.roundDurationMs);
  const [bgLoaded, setBgLoaded] = useState(true);
  const [shakeArena, setShakeArena] = useState(false);
  const [floatingNotes, setFloatingNotes] = useState<FloatingClimbNote[]>([]);
  const [animMap, setAnimMap] = useState<Record<string, 'idle' | 'attack-right' | 'attack-left' | 'hit'>>({});

  const inputRef = useRef<HTMLInputElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<BurstParticle[]>([]);
  const prevRoundRef = useRef<number>(match.roundNumber);
  const prevResolvedRoundRef = useRef<number>(0);

  const me = match.participants.find((p) => p.id === currentPlayerId);
  const myTeam: TeamSide = me?.team ?? 'sun';
  const sunPlayers = match.participants.filter((p) => p.team === 'sun');
  const riverPlayers = match.participants.filter((p) => p.team === 'river');

  // Reset typed input & refocus when round advances
  useEffect(() => {
    if (prevRoundRef.current !== match.roundNumber) {
      prevRoundRef.current = match.roundNumber;
      setTypedInput('');
      setSubmittedAnswer(null);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [match.roundNumber]);

  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 60);
  }, []);

  useEffect(() => {
    const updateTimer = () => {
      const rem = Math.max(0, match.roundDeadlineMs - Date.now());
      setTimeLeftMs(rem);
    };
    updateTimer();
    const id = setInterval(updateTimer, 80);
    return () => clearInterval(id);
  }, [match.roundDeadlineMs, match.roundNumber]);

  const isRoundResolved = match.lastResolution?.roundNumber === match.roundNumber;
  const timedOutLocally = timeLeftMs <= 0 && submittedAnswer === null && !isRoundResolved;
  const canAnswer = submittedAnswer === null && !isRoundResolved && timeLeftMs > 0;

  const lastWholeSecRef = useRef<number>(99);
  useEffect(() => {
    const sec = Math.ceil(timeLeftMs / 1000);
    if (sec <= 3 && sec >= 1 && sec !== lastWholeSecRef.current && submittedAnswer === null && !isRoundResolved) {
      lastWholeSecRef.current = sec;
      sound.playTick();
    }
    if (sec > 3) {
      lastWholeSecRef.current = 99;
    }
  }, [timeLeftMs, submittedAnswer, isRoundResolved]);

  useEffect(() => {
    const canvas = fxCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (rect) {
        canvas.width = rect.width;
        canvas.height = rect.height;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    let lastTs = performance.now();
    const loop = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const nextList: BurstParticle[] = [];
      for (const p of particlesRef.current) {
        p.life -= dt;
        if (p.life <= 0) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 320 * dt;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        nextList.push(p);
      }
      ctx.globalAlpha = 1;
      particlesRef.current = nextList;
      animId = requestAnimationFrame(loop);
    };
    animId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const sunPct = Math.max(0, Math.min(100, (match.sunDepth / match.sunGoalDepth) * 100));
  const riverPct = Math.max(0, Math.min(100, (match.riverDepth / match.riverGoalDepth) * 100));

  const spawnBurst = (side: TeamSide, color: string, pctY: number, count = 16) => {
    const canvas = fxCanvasRef.current;
    if (!canvas) return;
    const cx = side === 'sun' ? canvas.width * 0.25 : canvas.width * 0.75;
    const cy = canvas.height * (0.12 + (pctY / 100) * 0.72);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 170;
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: Math.random() > 0.4 ? 6 : 4,
        color,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
      });
    }
  };

  useEffect(() => {
    const res: RoundResolution | null = match.lastResolution;
    if (!res || res.roundNumber !== match.roundNumber || prevResolvedRoundRef.current === res.roundNumber) {
      return;
    }
    prevResolvedRoundRef.current = res.roundNumber;

    const nextAnims: Record<string, 'idle' | 'attack-right' | 'attack-left' | 'hit'> = {};
    const floats: FloatingClimbNote[] = [];
    let myResultCorrect: boolean | null = null;

    for (const ev of res.events) {
      if (ev.playerId === currentPlayerId) {
        myResultCorrect = ev.correct;
      }
      if (ev.correct && ev.descentDelta > 0) {
        nextAnims[ev.playerId] = ev.team === 'sun' ? 'attack-right' : 'attack-left';
        const secStr = `${(ev.speedMs / 1000).toFixed(1)}s`;
        floats.push({
          id: `${ev.playerId}-${res.roundNumber}`,
          team: ev.team,
          label: `↓ +${ev.descentDelta}m · ${secStr}`,
          color: ev.team === 'sun' ? '#FBBF24' : '#38BDF8',
        });
        spawnBurst(ev.team, ev.team === 'sun' ? '#FBBF24' : '#38BDF8', ev.team === 'sun' ? sunPct : riverPct, 16);
      } else if (ev.submittedText === '(Timed Out)') {
        nextAnims[ev.playerId] = 'hit';
        floats.push({
          id: `to-${ev.playerId}-${res.roundNumber}`,
          team: ev.team,
          label: 'SLIP ↑ -10m',
          color: '#FB7185',
        });
        spawnBurst(ev.team, '#FB7185', ev.team === 'sun' ? sunPct : riverPct, 14);
      }
    }

    if (res.synergyTriggered.sun) {
      floats.push({ id: `syn-sun-${res.roundNumber}`, team: 'sun', label: 'SYNERGY ↓ +14m!', color: '#4ADE80' });
      spawnBurst('sun', '#4ADE80', sunPct, 22);
    }
    if (res.synergyTriggered.river) {
      floats.push({ id: `syn-riv-${res.roundNumber}`, team: 'river', label: 'SYNERGY ↓ +14m!', color: '#4ADE80' });
      spawnBurst('river', '#4ADE80', riverPct, 22);
    }

    if (res.synergyTriggered.sun || res.synergyTriggered.river) {
      sound.playSynergy();
      setShakeArena(true);
    } else if (myResultCorrect === true) {
      sound.playAttack();
    } else if (myResultCorrect === false) {
      sound.playWrong();
      setShakeArena(true);
    }

    setAnimMap(nextAnims);
    setFloatingNotes(floats);

    const t1 = setTimeout(() => {
      setAnimMap({});
      setShakeArena(false);
    }, 450);
    const t2 = setTimeout(() => {
      setFloatingNotes([]);
    }, 1200);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [match.lastResolution, match.roundNumber, currentPlayerId, sunPct, riverPct]);

  const handleInputChange = (val: string) => {
    if (val.endsWith(' ')) {
      setTypedInput(autoCorrectPhrase(val, true));
    } else {
      setTypedInput(val);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAnswer) return;
    const raw = typedInput.trim();
    if (!raw) return;
    const corrected = autoCorrectPhrase(raw, false);
    setTypedInput(corrected);
    sound.playClick();
    setSubmittedAnswer(corrected);
    onAnswer(corrected);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onPause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onPause]);

  const timerPct = Math.max(0, Math.min(100, (timeLeftMs / match.roundDurationMs) * 100));
  const liveSpeedRatio = Math.max(0, Math.min(1, timeLeftMs / match.roundDurationMs));
  const liveSpeedBonus = Math.round(Math.pow(liveSpeedRatio, 1.15) * 24);
  const liveStreakBonus = me ? Math.min(6, me.streak * 2) : 0;
  const liveDropPotential = 10 + liveSpeedBonus + liveStreakBonus;
  const tierInfo = AMAZON_RANKS.find((r) => r.tier === match.difficultyTier) ?? AMAZON_RANKS[0];

  const myResolutionEvent = isRoundResolved
    ? match.lastResolution?.events.find((ev) => ev.playerId === currentPlayerId)
    : undefined;

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#061812] flex flex-col justify-between select-none">
      {/* Giant Pixel-Art Tree Backdrop */}
      {bgLoaded ? (
        <img
          src="/src/assets/images/battle_tree_backdrop_1795844248770.jpg"
          alt="Pixel art giant Amazon Kapok tree from canopy crown to mossy roots"
          referrerPolicy="no-referrer"
          onError={() => setBgLoaded(false)}
          className="absolute inset-0 w-full h-full object-cover pixelated"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background: 'linear-gradient(180deg, #0c2e22 0%, #114130 60%, #1c3123 100%)',
          }}
        />
      )}

      {/* Subtle readability scrim */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(4,16,12,0.84) 0%, rgba(4,16,12,0.28) 28%, rgba(4,16,12,0.32) 58%, rgba(4,16,12,0.93) 100%)',
        }}
      />

      {/* Top Perimeter HUD: Tree Descent Meters */}
      <header className="relative z-10 px-4 md:px-8 pt-3 pb-2 pointer-events-none">
        <div className="max-w-6xl mx-auto grid grid-cols-12 items-center gap-3">
          <div className="col-span-5 pixel-panel-dark px-3 py-2 pointer-events-auto">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-pixel text-amber-300 truncate">
                {match.mode === '2v2' ? 'Sun Canopy' : sunPlayers[0]?.callsign ?? 'Sun'}
              </span>
              <span className="font-mono-num text-emerald-100 font-bold">
                {match.sunDepth}m / {match.sunGoalDepth}m
              </span>
            </div>
            <div className="h-3 bg-[#04100c] border border-[#2b6e53] overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-transform duration-300 origin-left"
                style={{ transform: `scaleX(${sunPct / 100})` }}
              />
            </div>
          </div>

          <div className="col-span-2 flex flex-col items-center justify-center pointer-events-auto">
            <div className="pixel-panel-dark px-3 py-1.5 text-center w-full">
              <div className="font-pixel text-xs text-emerald-200 font-mono-num">
                R{match.roundNumber}/{match.totalRounds}
              </div>
              <div className="text-[11px] text-amber-300/90 font-mono-num truncate">
                Tier {match.difficultyTier} · {tierInfo.shortName}
              </div>
            </div>
          </div>

          <div className="col-span-5 flex items-center gap-2 pointer-events-auto">
            <div className="flex-1 pixel-panel-dark px-3 py-2">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-mono-num text-emerald-100 font-bold">
                  {match.riverDepth}m / {match.riverGoalDepth}m
                </span>
                <span className="font-pixel text-cyan-300 truncate">
                  {match.mode === '2v2' ? 'River Mist' : riverPlayers[0]?.callsign ?? 'River'}
                </span>
              </div>
              <div className="h-3 bg-[#04100c] border border-[#2b6e53] overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-transform duration-300 origin-right"
                  style={{ transform: `scaleX(${riverPct / 100})` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="pixel-btn bg-[#0d261d] text-emerald-200 p-2.5 cursor-pointer shrink-0"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onPause}
              aria-label="Pause match"
              className="pixel-btn bg-[#0d261d] text-emerald-200 p-2.5 cursor-pointer shrink-0"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Center Live Tree Descent Arena */}
      <div className={`relative z-10 flex-1 px-4 md:px-14 py-2 ${shakeArena ? 'anim-arena-shake' : ''}`}>
        <canvas ref={fxCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-20" />

        {calloutBanner && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 pixel-panel px-4 py-1.5 text-xs font-pixel text-amber-300 z-30">
            {calloutBanner.sender}: {calloutBanner.text}
          </div>
        )}

        <div className="relative max-w-4xl mx-auto h-full grid grid-cols-12 items-stretch gap-2">
          {/* Left Tree Climbing Lane: Sun Canopy */}
          <div className="col-span-5 relative flex justify-center">
            <div className="relative w-24 md:w-32 h-full flex flex-col justify-between py-2">
              {/* Canopy Top Marker */}
              <div className="bg-[#081a14]/85 border-2 border-amber-400 px-2 py-0.5 text-center text-[10px] font-pixel text-amber-300">
                TOP · 0m
              </div>

              {/* Subtle Vertical Vine Guide */}
              <div className="flex-1 mx-auto w-1 border-r-2 border-dashed border-amber-300/45 my-1" />

              {/* Forest Floor Finish Line */}
              <div className="bg-[#081a14]/90 border-2 border-amber-400 px-2 py-0.5 flex items-center justify-center text-[10px] font-pixel text-amber-300 gap-1">
                <ArrowDown className="w-3 h-3" />
                <span>FLOOR · {match.sunGoalDepth}m</span>
              </div>
            </div>

            {/* Sun Combatant Sprites Descending Down the Tree */}
            <div
              className="absolute left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 transition-all duration-500 ease-out"
              style={{ top: `calc(${Math.min(78, sunPct * 0.74)}% + 18px)` }}
            >
              {floatingNotes
                .filter((f) => f.team === 'sun')
                .map((f, idx) => (
                  <div
                    key={f.id}
                    className="absolute -top-9 left-1/2 -translate-x-1/2 font-pixel text-sm md:text-lg whitespace-nowrap anim-float-dmg pointer-events-none"
                    style={{ color: f.color, marginTop: `${idx * -20}px` }}
                  >
                    {f.label}
                  </div>
                ))}

              {sunPlayers.map((p) => (
                <div key={p.id} className="flex flex-col items-center">
                  <div className="text-[11px] font-mono-num bg-[#071913]/90 px-2 py-0.5 border border-amber-400/80 text-amber-200 whitespace-nowrap flex items-center gap-1">
                    <span>{p.callsign}</span>
                    {p.streak >= 2 && <span className="text-orange-400">×{p.streak}</span>}
                    {p.answeredRound && !isRoundResolved && <span className="text-emerald-400">✓</span>}
                  </div>
                  <PixelAnimalSprite
                    animalId={p.animalId}
                    size={match.mode === '2v2' ? 68 : 84}
                    anim={animMap[p.id] ?? 'idle'}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Center Vertical Depth Indicator */}
          <div className="col-span-2 flex flex-col items-center justify-between py-6 text-[11px] font-mono-num text-emerald-100">
            <div className="pixel-panel-dark px-2 py-1 text-amber-300 font-pixel">START</div>
            <div className="pixel-panel-dark px-2 py-1 text-center">
              <div className="text-[10px] text-emerald-300/80">RACE TO</div>
              <div className="text-amber-300 font-bold">BOTTOM</div>
            </div>
            <div className="pixel-panel-dark px-2 py-1 text-emerald-300 font-pixel">FINISH</div>
          </div>

          {/* Right Tree Climbing Lane: River Mist */}
          <div className="col-span-5 relative flex justify-center">
            <div className="relative w-24 md:w-32 h-full flex flex-col justify-between py-2">
              <div className="bg-[#081a14]/85 border-2 border-cyan-400 px-2 py-0.5 text-center text-[10px] font-pixel text-cyan-300">
                TOP · 0m
              </div>

              <div className="flex-1 mx-auto w-1 border-r-2 border-dashed border-cyan-300/45 my-1" />

              <div className="bg-[#081a14]/90 border-2 border-cyan-400 px-2 py-0.5 flex items-center justify-center text-[10px] font-pixel text-cyan-300 gap-1">
                <ArrowDown className="w-3 h-3" />
                <span>FLOOR · {match.riverGoalDepth}m</span>
              </div>
            </div>

            {/* River Combatant Sprites Descending Down the Tree */}
            <div
              className="absolute left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 transition-all duration-500 ease-out"
              style={{ top: `calc(${Math.min(78, riverPct * 0.74)}% + 18px)` }}
            >
              {floatingNotes
                .filter((f) => f.team === 'river')
                .map((f, idx) => (
                  <div
                    key={f.id}
                    className="absolute -top-9 left-1/2 -translate-x-1/2 font-pixel text-sm md:text-lg whitespace-nowrap anim-float-dmg pointer-events-none"
                    style={{ color: f.color, marginTop: `${idx * -20}px` }}
                  >
                    {f.label}
                  </div>
                ))}

              {riverPlayers.map((p) => (
                <div key={p.id} className="flex flex-col items-center">
                  <div className="text-[11px] font-mono-num bg-[#071913]/90 px-2 py-0.5 border border-cyan-400/80 text-cyan-200 whitespace-nowrap flex items-center gap-1">
                    <span>{p.callsign}</span>
                    {p.streak >= 2 && <span className="text-orange-400">×{p.streak}</span>}
                    {p.answeredRound && !isRoundResolved && <span className="text-emerald-400">✓</span>}
                  </div>
                  <PixelAnimalSprite
                    animalId={p.animalId}
                    size={match.mode === '2v2' ? 68 : 84}
                    flip
                    anim={animMap[p.id] ?? 'idle'}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Question & Typed-Answer Console */}
      <section className="relative z-10 px-4 md:px-8 pb-4">
        <div className="max-w-5xl mx-auto pixel-panel p-4 md:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
            <div className="flex items-center gap-2 text-emerald-200">
              <span className="font-bold text-amber-300">{match.question.subject}</span>
              <span aria-hidden="true">·</span>
              <span>Difficulty Tier {match.question.tier}</span>
              <span aria-hidden="true">·</span>
              <span>{match.mode.toUpperCase()}</span>
              {me && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Your Side: {myTeam === 'sun' ? 'Sun Canopy' : 'River Mist'}</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-3">
              {!isRoundResolved && !timedOutLocally && (
                <span className="text-emerald-300 font-bold">
                  Speed Drop: +{liveDropPotential}m
                </span>
              )}
              <div className={`font-bold ${timeLeftMs <= 5000 && !isRoundResolved ? 'text-rose-400' : 'text-amber-300'}`}>
                {isRoundResolved
                  ? 'Round Complete'
                  : timedOutLocally
                    ? 'Time Expired!'
                    : `${(timeLeftMs / 1000).toFixed(1)}s`}
              </div>
            </div>
          </div>

          <div className="h-2 bg-[#04100c] border border-[#1f533f] overflow-hidden">
            <div
              className={`h-full transition-transform duration-75 origin-left ${
                timerPct > 30 ? 'bg-emerald-400' : 'bg-rose-500'
              }`}
              style={{ transform: `scaleX(${isRoundResolved ? 0 : timerPct / 100})` }}
            />
          </div>

          <h2 className="text-base md:text-lg font-bold text-emerald-50 leading-snug">
            {match.question.prompt}
          </h2>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch gap-2.5">
            <input
              ref={inputRef}
              type="text"
              disabled={!canAnswer}
              value={typedInput}
              onChange={(e) => handleInputChange(e.target.value)}
              placeholder={
                timedOutLocally
                  ? 'Time ran out — lost question (-10m slip)'
                  : submittedAnswer !== null
                    ? `Submitted: ${submittedAnswer}`
                    : match.question.inputHint ?? 'Type your answer and press Enter...'
              }
              autoComplete="on"
              autoCorrect="on"
              spellCheck={true}
              className="flex-1 h-12 px-4 bg-[#061812] border-2 border-[#2b6e53] text-emerald-50 text-base font-semibold placeholder:text-emerald-300/45 focus:outline-none focus:border-amber-400 disabled:opacity-65"
            />
            <button
              type="submit"
              disabled={!canAnswer || typedInput.trim().length === 0}
              className="pixel-btn h-12 px-6 bg-amber-400 text-[#132208] font-pixel text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-default shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>{submittedAnswer !== null ? 'Locked In' : 'Climb Down'}</span>
            </button>
          </form>

          {isRoundResolved && match.lastResolution && (
            <div
              className={`pixel-panel-dark px-4 py-2.5 text-xs md:text-sm flex flex-wrap items-center justify-between gap-3 ${
                myResolutionEvent?.correct
                  ? 'border-emerald-400 text-emerald-100'
                  : 'border-rose-500 text-rose-100'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {myResolutionEvent?.correct ? (
                  <Check className="w-5 h-5 text-emerald-400 shrink-0" />
                ) : (
                  <X className="w-5 h-5 text-rose-400 shrink-0" />
                )}
                <div>
                  <span className="font-bold">
                    {myResolutionEvent?.correct
                      ? `Correct in ${(myResolutionEvent.speedMs / 1000).toFixed(1)}s! Descended +${myResolutionEvent.descentDelta}m${
                          typeof myResolutionEvent.speedBonus === 'number' && myResolutionEvent.speedBonus > 0
                            ? ` (+${myResolutionEvent.speedBonus}m speed boost)`
                            : ''
                        }`
                      : myResolutionEvent?.submittedText === '(Timed Out)'
                        ? 'Time Expired — Lost Question (-10m Slip)!'
                        : 'Incorrect! Held position'}
                  </span>{' '}
                  <span className="text-amber-300 font-bold">
                    Answer: {match.lastResolution.correctAnswer}
                  </span>{' '}
                  <span className="text-emerald-200/80">· {match.lastResolution.explanation}</span>
                </div>
              </div>

              {(match.lastResolution.synergyTriggered.sun || match.lastResolution.synergyTriggered.river) && (
                <span className="font-pixel text-amber-300 shrink-0 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5" />
                  Synergy +14m!
                </span>
              )}
            </div>
          )}

          {match.mode === '2v2' && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#1f533f]">
              <span className="text-xs text-emerald-300/80 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-300" />
                Team Synergy: Both teammates right triggers +14m bonus drop down the tree!
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {['Math Ready!', 'Got Science!', 'History Lock!', 'Synergy Surge!'].map((txt) => (
                  <button
                    key={txt}
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onCallout(txt);
                    }}
                    className="bg-[#081a14] hover:bg-[#13382b] border border-[#2b6e53] text-emerald-200 px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    {txt}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
