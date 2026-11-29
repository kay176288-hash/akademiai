import { useMemo, useState } from 'react';
import type { FocusLog } from '../types';

interface FocusHeatmapProps {
  logs: FocusLog[];
  compact?: boolean;
}

export function FocusHeatmap({ logs, compact = false }: FocusHeatmapProps) {
  const [hovered, setHovered] = useState<{ date: string; minutes: number; sessions: number } | null>(
    null
  );

  const weekCount = compact ? 18 : 52;

  const weeks = useMemo(() => {
    const map = new Map(logs.map((l) => [l.date, l]));
    const today = new Date();
    const totalDays = weekCount * 7;
    const startDate = new Date(today.getTime() - (totalDays - 1) * 86_400_000);
    const alignedStart = new Date(startDate.getTime() - startDate.getDay() * 86_400_000);

    const grid: Array<
      Array<{ date: string; minutes: number; sessions: number; level: number }>
    > = [];
    for (let w = 0; w < weekCount; w++) {
      const col: Array<{ date: string; minutes: number; sessions: number; level: number }> = [];
      for (let d = 0; d < 7; d++) {
        const cur = new Date(alignedStart.getTime() + (w * 7 + d) * 86_400_000);
        const y = cur.getFullYear();
        const m = String(cur.getMonth() + 1).padStart(2, '0');
        const day = String(cur.getDate()).padStart(2, '0');
        const iso = `${y}-${m}-${day}`;
        const found = map.get(iso);
        const minutes = found?.minutes ?? 0;
        const sessions = found?.sessions ?? 0;
        const level =
          minutes === 0 ? 0 : minutes < 25 ? 1 : minutes < 50 ? 2 : minutes < 95 ? 3 : 4;
        col.push({ date: iso, minutes, sessions, level });
      }
      grid.push(col);
    }
    return grid;
  }, [logs, weekCount]);

  const activeDays = logs.filter((l) => l.minutes > 0).length;
  const totalMins = logs.reduce((s, l) => s + l.minutes, 0);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
        <span className="text-secondary">
          {hovered ? (
            <span className="font-mono text-primary">
              {hovered.date}: {hovered.minutes}m ({hovered.sessions} session
              {hovered.sessions === 1 ? '' : 's'})
            </span>
          ) : (
            <span>
              <strong className="font-mono text-primary">{totalMins}m</strong> logged across{' '}
              <strong className="font-mono text-primary">{activeDays}</strong> active day
              {activeDays === 1 ? '' : 's'}
            </span>
          )}
        </span>
        <div className="flex items-center gap-1 font-mono text-[9.5px] text-muted">
          <span>0m</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <span
              key={lvl}
              className="h-2.5 w-2.5 rounded-[2.5px] border border-subtle"
              style={{
                backgroundColor:
                  lvl === 0
                    ? 'var(--bg-elevated)'
                    : lvl === 1
                      ? 'rgba(5, 150, 105, 0.25)'
                      : lvl === 2
                        ? 'rgba(5, 150, 105, 0.5)'
                        : lvl === 3
                          ? 'rgba(5, 150, 105, 0.78)'
                          : '#059669',
              }}
            />
          ))}
          <span>95m+</span>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-[3px]">
          {weeks.map((week, wIdx) => (
            <div key={wIdx} className="flex flex-col gap-[3px]">
              {week.map((day) => (
                <div
                  key={day.date}
                  onMouseEnter={() => setHovered(day)}
                  onMouseLeave={() => setHovered(null)}
                  title={`${day.date}: ${day.minutes} min`}
                  className={`${compact ? 'h-[10px] w-[10px]' : 'h-[11px] w-[11px]'} rounded-[2.5px] transition-transform hover:scale-125`}
                  style={{
                    backgroundColor:
                      day.level === 0
                        ? 'var(--bg-elevated)'
                        : day.level === 1
                          ? 'rgba(5, 150, 105, 0.28)'
                          : day.level === 2
                            ? 'rgba(5, 150, 105, 0.52)'
                            : day.level === 3
                              ? 'rgba(5, 150, 105, 0.78)'
                              : '#059669',
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
