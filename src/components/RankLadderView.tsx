import { AMAZON_RANKS } from '../shared/ranks.ts';
import { PixelAnimalSprite } from './PixelAnimalSprite.tsx';

interface RankLadderViewProps {
  currentXp: number;
  currentTier: number;
}

export function RankLadderView({ currentXp, currentTier }: RankLadderViewProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-pixel text-xl text-amber-300">Amazon Rainforest Ranks</h2>
          <p className="text-sm text-emerald-200/80">
            Every tier unlocks tougher Math, Science, and History duels from forest floor to apex canopy.
          </p>
        </div>
        <div className="text-xs font-mono-num text-emerald-200">
          Your XP: <span className="text-amber-300 font-bold">{currentXp.toLocaleString()}</span>
        </div>
      </div>

      {/* Featured Bookends: Tier 1 Ant & Tier 8 Jaguar pixel art portraits */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[AMAZON_RANKS[0], AMAZON_RANKS[7]].map((r) => (
          <div key={r.id} className="pixel-panel p-4 flex items-center gap-4">
            <img
              src={r.imageUrl}
              alt={`${r.name} pixel art crest`}
              referrerPolicy="no-referrer"
              className="w-20 h-20 object-cover border-2 border-[#2b6e53] pixelated shrink-0"
            />
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-mono-num text-amber-300">
                Tier {r.tier} · {r.minXp.toLocaleString()} XP
              </div>
              <div className="font-pixel text-base text-emerald-50">{r.name}</div>
              <p className="text-xs text-emerald-200/80 leading-relaxed">{r.habitatNote}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Full 8-Tier Progression Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {AMAZON_RANKS.map((rank) => {
          const unlocked = currentTier >= rank.tier;
          const isCurrent = currentTier === rank.tier;
          return (
            <div
              key={rank.id}
              className={`pixel-panel p-4 flex flex-col justify-between gap-3 ${
                isCurrent ? 'border-amber-400 bg-[#133b2d]' : unlocked ? '' : 'opacity-70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-mono-num text-emerald-300/85">
                  Tier {rank.tier}
                </div>
                <div className="text-xs font-mono-num text-amber-300 font-bold">
                  {rank.minXp.toLocaleString()} XP
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="pixel-panel-dark p-1.5 shrink-0">
                  <PixelAnimalSprite animalId={rank.id} size={48} anim={isCurrent ? 'idle' : 'none'} />
                </div>
                <div className="min-w-0">
                  <div className="font-pixel text-sm text-emerald-50 truncate">{rank.name}</div>
                  <div className="text-xs text-emerald-300/80">{rank.difficultyLabel}</div>
                </div>
              </div>

              <p className="text-xs text-emerald-200/75 leading-relaxed">{rank.habitatNote}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
