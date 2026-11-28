import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Flame, Send, X } from 'lucide-react';
import type { DailyChallengeInfo, PlayerProfile } from '../shared/types.ts';
import { autoCorrectPhrase, isTypedAnswerCorrect } from '../shared/questions.ts';
import { sound } from '../utils/sound.ts';

interface DailyChallengeViewProps {
  playerId: string;
  authToken: string;
  onProfileUpdated: (
    profile: PlayerProfile,
    reward?: { xpEarned: number; didRankUp: boolean; previousTier: number; newTier: number },
  ) => void;
}

const DAILY_QUESTION_SECONDS = 20;

export function DailyChallengeView({ playerId, authToken, onProfileUpdated }: DailyChallengeViewProps) {
  const [challenges, setChallenges] = useState<DailyChallengeInfo[]>([]);
  const [dateKey, setDateKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeChallenge, setActiveChallenge] = useState<DailyChallengeInfo | null>(null);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [typedInput, setTypedInput] = useState('');
  const [roundOutcome, setRoundOutcome] = useState<'correct' | 'wrong' | 'timeout' | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [timeLeftMs, setTimeLeftMs] = useState(DAILY_QUESTION_SECONDS * 1000);
  const deadlineRef = useRef<number>(Date.now() + DAILY_QUESTION_SECONDS * 1000);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const loadChallenges = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/daily?playerId=${encodeURIComponent(playerId)}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      setChallenges(data.challenges ?? []);
      setDateKey(data.dateKey ?? '');
    } catch {
      // keep existing state on transient error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadChallenges();
  }, [playerId]);

  const startChallenge = (c: DailyChallengeInfo) => {
    sound.playClick();
    setActiveChallenge(c);
    setQuestionIdx(0);
    setTypedInput('');
    setRoundOutcome(null);
    setCorrectCount(0);
    deadlineRef.current = Date.now() + DAILY_QUESTION_SECONDS * 1000;
    setTimeLeftMs(DAILY_QUESTION_SECONDS * 1000);
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  const advanceOrFinish = async (nextCorrect: number) => {
    if (!activeChallenge) return;
    if (questionIdx + 1 < activeChallenge.questions.length) {
      setQuestionIdx((i) => i + 1);
      setTypedInput('');
      setRoundOutcome(null);
      deadlineRef.current = Date.now() + DAILY_QUESTION_SECONDS * 1000;
      setTimeLeftMs(DAILY_QUESTION_SECONDS * 1000);
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setSubmitting(true);
      try {
        const res = await fetch('/api/daily/complete', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            challengeId: activeChallenge.id,
            correctCount: nextCorrect,
            totalCount: activeChallenge.questions.length,
          }),
        });
        const data = await res.json();
        if (data.profile) {
          onProfileUpdated(data.profile, {
            xpEarned: data.xpEarned ?? 0,
            didRankUp: Boolean(data.didRankUp),
            previousTier: data.previousTier ?? 1,
            newTier: data.newTier ?? 1,
          });
        }
        await loadChallenges();
      } finally {
        setSubmitting(false);
        setActiveChallenge(null);
        setRoundOutcome(null);
        setTypedInput('');
      }
    }
  };

  const resolveQuestion = (submittedText: string, timedOut: boolean) => {
    if (!activeChallenge || roundOutcome !== null) return;
    const currentQ = activeChallenge.questions[questionIdx];
    const isCorrect = !timedOut && isTypedAnswerCorrect(submittedText, currentQ);

    setRoundOutcome(timedOut ? 'timeout' : isCorrect ? 'correct' : 'wrong');
    const nextCorrect = isCorrect ? correctCount + 1 : correctCount;
    setCorrectCount(nextCorrect);

    if (isCorrect) sound.playAttack();
    else sound.playWrong();

    setTimeout(() => {
      advanceOrFinish(nextCorrect);
    }, 1500);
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
    if (roundOutcome !== null || submitting) return;
    const raw = typedInput.trim();
    if (!raw) return;
    const corrected = autoCorrectPhrase(raw, false);
    setTypedInput(corrected);
    resolveQuestion(corrected, false);
  };

  // 20-second countdown per question: running out of time loses the question
  useEffect(() => {
    if (!activeChallenge || roundOutcome !== null) return;
    const id = setInterval(() => {
      const rem = Math.max(0, deadlineRef.current - Date.now());
      setTimeLeftMs(rem);
      if (rem <= 0) {
        clearInterval(id);
        resolveQuestion('', true);
      }
    }, 80);
    return () => clearInterval(id);
  });

  if (activeChallenge) {
    const q = activeChallenge.questions[questionIdx];
    const timerPct = Math.max(0, Math.min(100, (timeLeftMs / (DAILY_QUESTION_SECONDS * 1000)) * 100));

    return (
      <div className="pixel-panel p-6 space-y-4 max-w-3xl mx-auto">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setActiveChallenge(null);
            }}
            className="pixel-btn bg-[#081a14] text-emerald-200 px-3 py-1.5 text-xs font-pixel flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <div className="text-xs font-mono-num text-amber-300">
            {activeChallenge.subject} Trial · Question {questionIdx + 1}/{activeChallenge.questions.length} · Tier {q.tier} · {(timeLeftMs / 1000).toFixed(1)}s
          </div>
        </div>

        <div className="h-2 bg-[#04100c] border border-[#1f533f] overflow-hidden">
          <div
            className={`h-full transition-transform duration-75 origin-left ${
              timerPct > 30 ? 'bg-emerald-400' : 'bg-rose-500'
            }`}
            style={{ transform: `scaleX(${roundOutcome !== null ? 0 : timerPct / 100})` }}
          />
        </div>

        <h3 className="text-lg md:text-xl font-bold text-emerald-50 leading-snug">{q.prompt}</h3>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch gap-2.5">
          <input
            ref={inputRef}
            type="text"
            disabled={roundOutcome !== null || submitting}
            value={typedInput}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder={q.inputHint ?? 'Type your answer and press Enter...'}
            autoComplete="on"
            autoCorrect="on"
            spellCheck={true}
            className="flex-1 h-12 px-4 bg-[#061812] border-2 border-[#2b6e53] text-emerald-50 text-base font-semibold placeholder:text-emerald-300/45 focus:outline-none focus:border-amber-400 disabled:opacity-65"
          />
          <button
            type="submit"
            disabled={roundOutcome !== null || submitting || typedInput.trim().length === 0}
            className="pixel-btn h-12 px-6 bg-amber-400 text-[#132208] font-pixel text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-default shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>Submit</span>
          </button>
        </form>

        {roundOutcome !== null && (
          <div
            className={`pixel-panel-dark px-4 py-3 text-xs md:text-sm flex items-center gap-2.5 ${
              roundOutcome === 'correct'
                ? 'border-emerald-400 text-emerald-100'
                : 'border-rose-500 text-rose-100'
            }`}
          >
            {roundOutcome === 'correct' ? (
              <Check className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <X className="w-5 h-5 text-rose-400 shrink-0" />
            )}
            <div>
              <span className="font-bold">
                {roundOutcome === 'correct'
                  ? 'Correct!'
                  : roundOutcome === 'timeout'
                    ? 'Time Expired — Question Lost!'
                    : 'Incorrect!'}
              </span>{' '}
              <span className="text-amber-300 font-bold">Answer: {q.answer}</span>{' '}
              <span className="text-emerald-200/80">· {q.explanation}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-pixel text-xl text-amber-300">Daily Canopy Trials</h2>
          <p className="text-sm text-emerald-200/80">
            Type answers to subject gauntlets synced to {dateKey || 'today'} (20s per question) to earn bonus rank XP.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="pixel-panel p-8 text-center text-sm text-emerald-200/80">
          Loading daily rainforest trials...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {challenges.map((c) => (
            <div key={c.id} className="pixel-panel p-5 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono-num">
                  <span className="text-amber-300 font-bold">{c.subject}</span>
                  <span className="text-emerald-300">+{c.xpReward} XP</span>
                </div>
                <h3 className="font-pixel text-base text-emerald-50">{c.title}</h3>
                <p className="text-xs text-emerald-200/75 leading-relaxed">{c.subtitle}</p>
              </div>

              <button
                type="button"
                onClick={() => startChallenge(c)}
                className={`pixel-btn w-full h-11 font-pixel text-xs flex items-center justify-center gap-2 cursor-pointer ${
                  c.completed
                    ? 'bg-[#103326] text-emerald-300 border-[#2b6e53]'
                    : 'bg-amber-400 text-[#132208] border-amber-200'
                }`}
              >
                <Flame className="w-4 h-4" />
                <span>{c.completed ? 'Replay Practice' : 'Start Trial'}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
