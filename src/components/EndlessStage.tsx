import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, Check, Crown, Flame, RotateCcw, Send, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import type {
  EndlessAnswerResult,
  EndlessLeaderboardEntry,
  EndlessRunState,
  PlayerProfile,
} from '../shared/types.ts';
import { AMAZON_RANKS, getRankByXp } from '../shared/ranks.ts';
import { autoCorrectPhrase } from '../shared/questions.ts';
import { PixelAnimalSprite } from './PixelAnimalSprite.tsx';
import { sound } from '../utils/sound.ts';

interface EndlessStageProps {
  profile: PlayerProfile;
  authToken: string;
  muted: boolean;
  onToggleMute: () => void;
  onExit: () => void;
  onProfileUpdated: (profile: PlayerProfile) => void;
}

export function EndlessStage({
  profile,
  authToken,
  muted,
  onToggleMute,
  onExit,
  onProfileUpdated,
}: EndlessStageProps) {
  const [run, setRun] = useState<EndlessRunState | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [typedInput, setTypedInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<EndlessAnswerResult | null>(null);
  const [gameOverResult, setGameOverResult] = useState<EndlessAnswerResult | null>(null);
  const [highScores, setHighScores] = useState<EndlessLeaderboardEntry[]>([]);
  const [timeLeftMs, setTimeLeftMs] = useState(20000);
  const [bgLoaded, setBgLoaded] = useState(true);
  const [animalAnim, setAnimalAnim] = useState<'idle' | 'attack-right' | 'hit'>('idle');

  const inputRef = useRef<HTMLInputElement | null>(null);
  const timeoutTriggeredRef = useRef<boolean>(false);
  const lastWholeSecRef = useRef<number>(99);

  const startNewRun = async () => {
    setLoading(true);
    setErrorMsg(null);
    setFeedback(null);
    setGameOverResult(null);
    setTypedInput('');
    timeoutTriggeredRef.current = false;
    lastWholeSecRef.current = 99;

    try {
      const res = await fetch('/api/endless/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as EndlessRunState & { error?: string };
      if (!res.ok || data.error) {
        setErrorMsg(data.error ?? 'Could not start Endless Descent.');
        return;
      }
      setRun(data);
      setTimeLeftMs(data.roundDurationMs);
      setTimeout(() => inputRef.current?.focus(), 60);
    } catch {
      setErrorMsg('Network error starting Endless Descent.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    startNewRun();
  }, []);

  // Fetch top Endless high scores whenever Game Over occurs
  useEffect(() => {
    if (!gameOverResult) return;
    fetch(`/api/endless/leaderboard?region=ALL&playerId=${encodeURIComponent(profile.id)}`)
      .then((r) => r.json())
      .then((d) => setHighScores((d.entries ?? []).slice(0, 5)))
      .catch(() => {});
  }, [gameOverResult, profile.id]);

  // 20-second live countdown per question
  useEffect(() => {
    if (!run || gameOverResult || feedback) return;

    const tick = () => {
      const rem = Math.max(0, run.roundDeadlineMs - Date.now());
      setTimeLeftMs(rem);

      const sec = Math.ceil(rem / 1000);
      if (sec <= 3 && sec >= 1 && sec !== lastWholeSecRef.current) {
        lastWholeSecRef.current = sec;
        sound.playTick();
      }
      if (sec > 3) {
        lastWholeSecRef.current = 99;
      }

      if (rem <= 0 && !timeoutTriggeredRef.current && !submitting) {
        timeoutTriggeredRef.current = true;
        submitAnswer('', true);
      }
    };

    tick();
    const id = setInterval(tick, 80);
    return () => clearInterval(id);
  }, [run, gameOverResult, feedback, submitting]);

  const submitAnswer = async (answerText: string, timedOut = false) => {
    if (!run || submitting || gameOverResult || feedback) return;
    setSubmitting(true);

    try {
      const res = await fetch('/api/endless/answer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          runId: run.runId,
          answerText,
          timedOut,
        }),
      });
      const result = (await res.json()) as EndlessAnswerResult;

      if (result.ended) {
        sound.playWrong();
        setAnimalAnim('hit');
        setTimeout(() => setAnimalAnim('idle'), 500);
        if (result.profile) {
          onProfileUpdated(result.profile);
        }
        setGameOverResult(result);
      } else if (result.nextQuestion && result.roundDeadlineMs) {
        sound.playAttack();
        setAnimalAnim('attack-right');
        setFeedback(result);

        setTimeout(() => {
          setAnimalAnim('idle');
          setFeedback(null);
          setTypedInput('');
          timeoutTriggeredRef.current = false;
          lastWholeSecRef.current = 99;
          setRun((prev) =>
            prev
              ? {
                  ...prev,
                  question: result.nextQuestion!,
                  score: result.score,
                  streak: result.streak,
                  depth: result.depth,
                  currentTier: result.currentTier,
                  roundDeadlineMs: result.roundDeadlineMs!,
                  roundDurationMs: result.roundDurationMs ?? prev.roundDurationMs,
                  bestScore: result.bestScore,
                  bestStreak: result.bestStreak,
                }
              : prev,
          );
          setTimeLeftMs(result.roundDurationMs ?? 20000);
          setTimeout(() => inputRef.current?.focus(), 40);
        }, 1100);
      }
    } catch {
      setErrorMsg('Connection interrupted.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleInputChange = (val: string) => {
    if (val.endsWith(' ')) {
      setTypedInput(autoCorrectPhrase(val, true));
    } else {
      setTypedInput(val);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!run || submitting || feedback || gameOverResult) return;
    const raw = typedInput.trim();
    if (!raw) return;
    const corrected = autoCorrectPhrase(raw, false);
    setTypedInput(corrected);
    sound.playClick();
    submitAnswer(corrected, false);
  };

  const rank = getRankByXp(profile.xp);
  const tierInfo = AMAZON_RANKS.find((r) => r.tier === (run?.currentTier ?? rank.tier)) ?? AMAZON_RANKS[0];
  const segmentDepth = run ? run.depth % 100 : 0;
  const segmentPct = Math.max(0, Math.min(100, segmentDepth));
  const timerPct = run ? Math.max(0, Math.min(100, (timeLeftMs / run.roundDurationMs) * 100)) : 100;
  const liveSpeedRatio = run ? Math.max(0, Math.min(1, timeLeftMs / run.roundDurationMs)) : 1;
  const liveSpeedBonus = Math.round(Math.pow(liveSpeedRatio, 1.15) * 24);
  const liveStreakBonus = run ? Math.min(6, run.streak * 2) : 0;
  const liveDropPotential = 10 + liveSpeedBonus + liveStreakBonus;
  const livePointPotential = 100 + liveSpeedBonus * 10 + (run ? Math.min(120, run.streak * 15) : 0);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#061812] flex flex-col justify-between select-none">
      {/* Giant Pixel-Art Tree Backdrop */}
      {bgLoaded ? (
        <img
          src="/src/assets/images/battle_tree_backdrop_1795844248770.jpg"
          alt="Pixel art giant Amazon Kapok tree"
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

      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(4,16,12,0.88) 0%, rgba(4,16,12,0.3) 28%, rgba(4,16,12,0.34) 58%, rgba(4,16,12,0.94) 100%)',
        }}
      />

      {/* Top HUD */}
      <header className="relative z-10 px-4 md:px-8 pt-3 pb-2">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onExit();
              }}
              className="pixel-btn bg-[#0d261d] text-emerald-200 px-3 py-2 text-xs font-pixel flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Hub</span>
            </button>

            <div className="pixel-panel-dark px-3.5 py-2 flex items-center gap-4">
              <div>
                <div className="text-[10px] font-mono-num text-emerald-300/80">SCORE</div>
                <div className="font-pixel text-base text-amber-300 font-mono-num">
                  {(run?.score ?? 0).toLocaleString()}
                </div>
              </div>
              <div className="h-7 w-px bg-[#1f533f]" />
              <div>
                <div className="text-[10px] font-mono-num text-emerald-300/80">HIGH SCORE</div>
                <div className="font-pixel text-sm text-cyan-300 font-mono-num">
                  {(run?.bestScore ?? profile.endlessBestScore ?? 0).toLocaleString()}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="pixel-panel-dark px-3.5 py-2 flex items-center gap-4">
              <div>
                <div className="text-[10px] font-mono-num text-emerald-300/80">STREAK</div>
                <div className="font-pixel text-base text-emerald-300 font-mono-num flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-orange-400" />
                  <span>{run?.streak ?? 0}</span>
                </div>
              </div>
              <div className="h-7 w-px bg-[#1f533f]" />
              <div>
                <div className="text-[10px] font-mono-num text-emerald-300/80">TREE DEPTH</div>
                <div className="font-pixel text-sm text-amber-200 font-mono-num">
                  {run?.depth ?? 0}m
                </div>
              </div>
              <div className="h-7 w-px bg-[#1f533f] hidden sm:block" />
              <div className="hidden sm:block">
                <div className="text-[10px] font-mono-num text-emerald-300/80">DIFFICULTY</div>
                <div className="font-pixel text-xs text-emerald-100 font-mono-num">
                  T{run?.currentTier ?? rank.tier} · {tierInfo.shortName}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="pixel-btn bg-[#0d261d] text-emerald-200 p-2.5 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Center Tree Descent Track */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-2">
        <div className="relative w-40 h-full flex flex-col items-center justify-between py-2">
          <div className="bg-[#081a14]/90 border-2 border-amber-400 px-2.5 py-0.5 text-[10px] font-pixel text-amber-300">
            {Math.floor((run?.depth ?? 0) / 100) * 100}m CANOPY
          </div>

          <div className="flex-1 w-1 border-r-2 border-dashed border-amber-300/50 my-1" />

          <div className="bg-[#081a14]/90 border-2 border-emerald-400 px-2.5 py-0.5 text-[10px] font-pixel text-emerald-300 flex items-center gap-1">
            <ArrowDown className="w-3 h-3" />
            <span>{(Math.floor((run?.depth ?? 0) / 100) + 1) * 100}m MARK</span>
          </div>

          {/* Descending Player Sprite */}
          <div
            className="absolute left-1/2 -translate-x-1/2 z-10 flex flex-col items-center transition-all duration-500 ease-out"
            style={{ top: `calc(${Math.min(76, segmentPct * 0.72)}% + 18px)` }}
          >
            {feedback && (
              <div className="absolute -top-9 left-1/2 -translate-x-1/2 font-pixel text-sm md:text-base text-amber-300 whitespace-nowrap anim-float-dmg">
                ↓ +{feedback.descentDelta}m · +{feedback.pointsEarned} pts
              </div>
            )}

            <div className="text-[11px] font-mono-num bg-[#071913]/90 px-2 py-0.5 border border-amber-400/80 text-amber-200 whitespace-nowrap">
              {profile.callsign} · {run?.depth ?? 0}m
            </div>
            <PixelAnimalSprite animalId={rank.id} size={86} anim={animalAnim} />
          </div>
        </div>
      </div>

      {/* Bottom Question & Typed-Answer Console */}
      <section className="relative z-10 px-4 md:px-8 pb-4">
        <div className="max-w-4xl mx-auto pixel-panel p-4 md:p-5 space-y-3">
          {loading ? (
            <div className="py-6 text-center text-sm text-emerald-200/80">
              Preparing Endless Descent...
            </div>
          ) : errorMsg ? (
            <div className="py-4 text-center space-y-3">
              <div className="text-sm text-rose-300">{errorMsg}</div>
              <button
                type="button"
                onClick={startNewRun}
                className="pixel-btn px-5 py-2 bg-amber-400 text-[#132208] font-pixel text-xs cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : run ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
                <div className="flex items-center gap-2 text-emerald-200">
                  <span className="font-bold text-amber-300">{run.question.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span>Tier {run.question.tier}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-rose-300 font-semibold">1 Mistake Ends Run</span>
                </div>
                <div className="flex items-center gap-3">
                  {!feedback && !gameOverResult && (
                    <span className="text-emerald-300 font-bold">
                      +{liveDropPotential}m / +{livePointPotential} pts
                    </span>
                  )}
                  <div className={`font-bold ${timeLeftMs <= 5000 ? 'text-rose-400' : 'text-amber-300'}`}>
                    {feedback ? 'Nice!' : `${(timeLeftMs / 1000).toFixed(1)}s`}
                  </div>
                </div>
              </div>

              <div className="h-2 bg-[#04100c] border border-[#1f533f] overflow-hidden">
                <div
                  className={`h-full transition-transform duration-75 origin-left ${
                    timerPct > 30 ? 'bg-emerald-400' : 'bg-rose-500'
                  }`}
                  style={{ transform: `scaleX(${feedback || gameOverResult ? 0 : timerPct / 100})` }}
                />
              </div>

              <h2 className="text-base md:text-lg font-bold text-emerald-50 leading-snug">
                {run.question.prompt}
              </h2>

              <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch gap-2.5">
                <input
                  ref={inputRef}
                  type="text"
                  disabled={submitting || Boolean(feedback) || Boolean(gameOverResult)}
                  value={typedInput}
                  onChange={(e) => handleInputChange(e.target.value)}
                  placeholder={run.question.inputHint ?? 'Type your answer and press Enter...'}
                  autoComplete="on"
                  autoCorrect="on"
                  spellCheck={true}
                  className="flex-1 h-12 px-4 bg-[#061812] border-2 border-[#2b6e53] text-emerald-50 text-base font-semibold placeholder:text-emerald-300/45 focus:outline-none focus:border-amber-400 disabled:opacity-65"
                />
                <button
                  type="submit"
                  disabled={submitting || Boolean(feedback) || Boolean(gameOverResult) || typedInput.trim().length === 0}
                  className="pixel-btn h-12 px-6 bg-amber-400 text-[#132208] font-pixel text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-default shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span>Keep Climbing</span>
                </button>
              </form>

              {feedback && (
                <div className="pixel-panel-dark border-emerald-400 px-4 py-2.5 text-xs md:text-sm flex items-center gap-2.5 text-emerald-100">
                  <Check className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <span className="font-bold">
                      Correct in {(feedback.speedMs / 1000).toFixed(1)}s! +{feedback.pointsEarned} pts
                    </span>{' '}
                    <span className="text-amber-300 font-bold">({feedback.correctAnswer})</span>{' '}
                    <span className="text-emerald-200/80">· {feedback.explanation}</span>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </section>

      {/* Endless Game Over & High Score Modal */}
      {gameOverResult && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          <div className="pixel-panel p-6 max-w-lg w-full space-y-5 my-auto">
            <div className="text-center space-y-2">
              {gameOverResult.isNewHighScore && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-400 text-[#132208] font-pixel text-xs">
                  <Crown className="w-3.5 h-3.5" />
                  <span>NEW PERSONAL HIGH SCORE!</span>
                </div>
              )}
              <h2 className="font-pixel text-2xl text-amber-300">
                {gameOverResult.timedOut ? 'Time Expired!' : 'Run Ended!'}
              </h2>
              <p className="text-xs text-emerald-200/85">
                {gameOverResult.timedOut
                  ? 'You ran out of time on that question.'
                  : `You answered "${gameOverResult.submittedText}".`}
              </p>
            </div>

            <div className="pixel-panel-dark border-rose-500/80 p-3.5 text-xs space-y-1">
              <div className="flex items-center gap-2 text-rose-300 font-bold">
                <X className="w-4 h-4 shrink-0" />
                <span>Correct Answer: {gameOverResult.correctAnswer}</span>
              </div>
              <p className="text-emerald-200/80 leading-relaxed">{gameOverResult.explanation}</p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="pixel-panel-dark p-3">
                <div className="text-[10px] font-mono-num text-emerald-300/80">FINAL SCORE</div>
                <div className="font-pixel text-lg text-amber-300 font-mono-num">
                  {gameOverResult.score.toLocaleString()}
                </div>
              </div>
              <div className="pixel-panel-dark p-3">
                <div className="text-[10px] font-mono-num text-emerald-300/80">STREAK</div>
                <div className="font-pixel text-lg text-emerald-300 font-mono-num">
                  {gameOverResult.streak}
                </div>
              </div>
              <div className="pixel-panel-dark p-3">
                <div className="text-[10px] font-mono-num text-emerald-300/80">BEST SCORE</div>
                <div className="font-pixel text-lg text-cyan-300 font-mono-num">
                  {gameOverResult.bestScore.toLocaleString()}
                </div>
              </div>
            </div>

            {(gameOverResult.xpEarned ?? 0) > 0 && (
              <div className="text-center text-xs font-mono-num text-emerald-200">
                +{gameOverResult.xpEarned} Rank XP Earned
                {gameOverResult.didRankUp && (
                  <span className="ml-2 text-amber-300 font-bold">
                    · Ranked Up to Tier {gameOverResult.newTier}!
                  </span>
                )}
              </div>
            )}

            {highScores.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-pixel text-amber-300">
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Top Endless High Scores</span>
                </div>
                <div className="space-y-1.5">
                  {highScores.map((entry, idx) => (
                    <div
                      key={entry.id}
                      className={`pixel-panel-dark px-3 py-1.5 flex items-center justify-between text-xs font-mono-num ${
                        entry.isCurrentUser ? 'border-amber-400 text-amber-200' : 'text-emerald-100'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-amber-300 w-5">#{idx + 1}</span>
                        <PixelAnimalSprite animalId={entry.animalId} size={22} anim="none" />
                        <span className="truncate">{entry.callsign}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-emerald-300/80">{entry.bestStreak} streak</span>
                        <span className="font-bold text-amber-300">
                          {entry.bestScore.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onExit();
                }}
                className="pixel-btn h-11 bg-[#113528] text-emerald-100 font-pixel text-xs cursor-pointer"
              >
                Command Hub
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  startNewRun();
                }}
                className="pixel-btn h-11 bg-amber-400 text-[#132208] font-pixel text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Try Again</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
