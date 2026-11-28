import { useEffect, useState } from 'react';
import { REGIONS } from '../shared/types.ts';
import type { EndlessLeaderboardEntry, LeaderboardEntry } from '../shared/types.ts';
import { PixelAnimalSprite } from './PixelAnimalSprite.tsx';
import { sound } from '../utils/sound.ts';

interface LeaderboardViewProps {
  currentPlayerId: string;
  initialBoard?: 'xp' | 'endless';
}

export function LeaderboardView({ currentPlayerId, initialBoard = 'xp' }: LeaderboardViewProps) {
  const [boardType, setBoardType] = useState<'xp' | 'endless'>(initialBoard);
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [endlessEntries, setEndlessEntries] = useState<EndlessLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        if (boardType === 'xp') {
          const res = await fetch(
            `/api/leaderboard?region=${encodeURIComponent(regionFilter)}&playerId=${encodeURIComponent(currentPlayerId)}`,
          );
          const data = await res.json();
          if (active) setEntries(data.entries ?? []);
        } else {
          const res = await fetch(
            `/api/endless/leaderboard?region=${encodeURIComponent(regionFilter)}&playerId=${encodeURIComponent(currentPlayerId)}`,
          );
          const data = await res.json();
          if (active) setEndlessEntries(data.entries ?? []);
        }
      } catch {
        // ignore transient error
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [boardType, regionFilter, currentPlayerId]);

  const filterTabs = ['ALL', ...REGIONS];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-pixel text-xl text-amber-300">
            {boardType === 'xp' ? 'Ranked Leaderboards' : 'Endless High Scores'}
          </h2>
          <p className="text-sm text-emerald-200/80">
            {boardType === 'xp'
              ? 'Registered account standings from Leafcutter Ant to Apex Jaguar.'
              : 'Top Endless survival scores and streaks by registered accounts.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-[#081a14] p-1 border-2 border-[#1f533f]">
            {(
              [
                { id: 'xp', label: 'Ranked XP' },
                { id: 'endless', label: 'Endless High Scores' },
              ] as const
            ).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  sound.playClick();
                  setBoardType(b.id);
                }}
                className={`px-3 py-1.5 text-xs font-pixel whitespace-nowrap cursor-pointer transition-colors ${
                  boardType === b.id
                    ? 'bg-cyan-400 text-[#051b24]'
                    : 'text-emerald-200/80 hover:text-emerald-50'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-[#081a14] p-1 border-2 border-[#1f533f]">
            {filterTabs.map((tab) => {
              const active = regionFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setRegionFilter(tab);
                  }}
                  className={`px-3 py-1.5 text-xs font-mono-num whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-amber-400 text-[#132208] font-bold'
                      : 'text-emerald-200/80 hover:text-emerald-50'
                  }`}
                >
                  {tab === 'ALL' ? 'Global' : tab}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="pixel-panel overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-emerald-200/80">
            Loading regional standings...
          </div>
        ) : boardType === 'xp' ? (
          entries.length === 0 ? (
            <div className="p-8 text-center text-sm text-emerald-200/80">
              No account holders ranked in this region yet. Create an account to save your XP and claim #1!
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-[#1f533f] bg-[#081a14] text-xs font-mono-num text-emerald-300/80">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">Explorer</th>
                  <th className="py-3 px-4">Amazon Rank</th>
                  <th className="py-3 px-4">Region</th>
                  <th className="py-3 px-4 text-right">Wins</th>
                  <th className="py-3 px-4 text-right">XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#173f30] text-sm">
                {entries.map((e, idx) => (
                  <tr
                    key={e.id}
                    className={
                      e.isCurrentUser
                        ? 'bg-[#174635] text-amber-200 font-semibold'
                        : 'hover:bg-[#103024]'
                    }
                  >
                    <td className="py-2.5 px-4 font-mono-num font-bold">{idx + 1}</td>
                    <td className="py-2.5 px-4">
                      <span>{e.callsign}</span>
                      {e.isCurrentUser && (
                        <span className="ml-2 text-xs text-amber-300 font-mono-num">(You)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <PixelAnimalSprite animalId={e.animalId} size={28} anim="none" />
                        <span>{e.animalName}</span>
                        <span className="text-xs text-emerald-300/75 font-mono-num">T{e.tier}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono-num text-xs text-emerald-200/85">
                      {e.region}
                    </td>
                    <td className="py-2.5 px-4 font-mono-num text-right">
                      {e.wins}W / {e.losses}L
                    </td>
                    <td className="py-2.5 px-4 font-mono-num text-right font-bold text-amber-300">
                      {e.xp.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : endlessEntries.length === 0 ? (
          <div className="p-8 text-center text-sm text-emerald-200/80">
            No account Endless high scores in this region yet. Create an account and play Endless Descent to set the record!
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-[#1f533f] bg-[#081a14] text-xs font-mono-num text-emerald-300/80">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Explorer</th>
                <th className="py-3 px-4">Amazon Rank</th>
                <th className="py-3 px-4">Region</th>
                <th className="py-3 px-4 text-right">Best Streak</th>
                <th className="py-3 px-4 text-right">High Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#173f30] text-sm">
              {endlessEntries.map((e, idx) => (
                <tr
                  key={e.id}
                  className={
                    e.isCurrentUser
                      ? 'bg-[#174635] text-amber-200 font-semibold'
                      : 'hover:bg-[#103024]'
                  }
                >
                  <td className="py-2.5 px-4 font-mono-num font-bold">{idx + 1}</td>
                  <td className="py-2.5 px-4">
                    <span>{e.callsign}</span>
                    {e.isCurrentUser && (
                      <span className="ml-2 text-xs text-amber-300 font-mono-num">(You)</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <PixelAnimalSprite animalId={e.animalId} size={28} anim="none" />
                      <span>{e.animalName}</span>
                      <span className="text-xs text-emerald-300/75 font-mono-num">T{e.tier}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-4 font-mono-num text-xs text-emerald-200/85">
                    {e.region}
                  </td>
                  <td className="py-2.5 px-4 font-mono-num text-right text-emerald-300">
                    {e.bestStreak} Qs
                  </td>
                  <td className="py-2.5 px-4 font-mono-num text-right font-bold text-amber-300">
                    {e.bestScore.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
