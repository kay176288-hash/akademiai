import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useCampusStore } from '../store/useCampusStore';

export function ToastStack() {
  const { toasts, dismissToast } = useCampusStore();

  return (
    <div className="no-print pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2">
      <AnimatePresence>
        {toasts.map((t) => {
          const Icon =
            t.tone === 'success'
              ? CheckCircle2
              : t.tone === 'warning'
                ? AlertTriangle
                : t.tone === 'error'
                  ? XCircle
                  : Info;
          const color =
            t.tone === 'success'
              ? 'text-[var(--accent-emerald)]'
              : t.tone === 'warning'
                ? 'text-[var(--accent-amber)]'
                : t.tone === 'error'
                  ? 'text-[var(--accent-rose)]'
                  : 'text-[var(--accent-cobalt)]';

          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              className="axiom-panel pointer-events-auto flex items-start gap-2.5 p-3.5"
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold text-primary">{t.title}</div>
                {t.detail && <div className="mt-0.5 text-[12px] text-secondary">{t.detail}</div>}
              </div>
              <button
                onClick={() => dismissToast(t.id)}
                className="rounded p-0.5 text-muted hover:text-primary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
