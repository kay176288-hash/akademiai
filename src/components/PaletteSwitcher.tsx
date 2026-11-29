import { Check, Moon, Palette, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useCampusStore } from '../store/useCampusStore';
import { COLOR_PALETTES, getPaletteById } from '../utils/palettes';

interface PaletteSwitcherProps {
  compact?: boolean;
}

export function PaletteSwitcher({ compact = false }: PaletteSwitcherProps) {
  const { palette, setPalette, theme, toggleTheme } = useCampusStore();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  const active = getPaletteById(palette);

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 items-center gap-2 rounded-xl border border-subtle bg-surface px-2.5 text-[12px] font-semibold text-primary shadow-xs transition-colors hover:border-strong hover:bg-elevated"
        title="Switch Color Palette"
        aria-label="Switch Color Palette"
      >
        <Palette className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
        <span className="flex items-center -space-x-1">
          {active.swatches.map((hex, i) => (
            <span
              key={i}
              style={{ backgroundColor: hex }}
              className="h-3.5 w-3.5 rounded-full ring-1 ring-white dark:ring-[#141A29]"
            />
          ))}
        </span>
        {!compact && (
          <span className="hidden xl:inline text-[12px] font-semibold text-secondary">
            #{active.badge === '0' ? 'Indigo' : active.badge}
          </span>
        )}
      </button>

      {open && (
        <div className="axiom-panel absolute right-0 z-50 mt-2 w-80 p-3">
          <div className="mb-2 flex items-center justify-between px-1">
            <div>
              <div className="font-display text-[13px] font-bold text-primary">Color Palettes</div>
              <div className="text-[11px] text-muted">Click any palette to preview live</div>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex items-center gap-1 rounded-lg border border-subtle bg-canvas px-2 py-1 text-[11px] font-semibold text-secondary hover:border-strong hover:text-primary"
            >
              {theme === 'light' ? <Moon className="h-3 w-3" /> : <Sun className="h-3 w-3" />}
              <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
            </button>
          </div>

          <div className="space-y-1.5">
            {COLOR_PALETTES.map((p) => {
              const isSelected = palette === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPalette(p.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-2.5 text-left transition-all ${
                    isSelected
                      ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]'
                      : 'border-subtle bg-canvas/70 hover:border-strong hover:bg-elevated'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-surface font-mono text-[10.5px] font-bold text-primary shadow-xs">
                        {p.badge === '0' ? '★' : p.badge}
                      </span>
                      <span className="truncate text-[13px] font-semibold text-primary">
                        {p.name}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      {p.swatches.map((hex, i) => (
                        <span
                          key={i}
                          style={{ backgroundColor: hex }}
                          title={hex}
                          className="h-4 flex-1 rounded-md border border-black/10"
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex h-5 w-5 shrink-0 items-center justify-center">
                    {isSelected && <Check className="h-4 w-4 text-[var(--accent-cobalt)]" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
