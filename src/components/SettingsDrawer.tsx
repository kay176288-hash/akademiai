import { signOut } from 'firebase/auth';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Crown,
  Globe,
  HardDrive,
  LogOut,
  Mic,
  Moon,
  Palette,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatBytes } from '../services/edgeApi';
import { auth } from '../services/firebase';
import { useCampusStore } from '../store/useCampusStore';
import { SUPPORTED_LANGUAGES, translate } from '../utils/i18n';
import { COLOR_PALETTES } from '../utils/palettes';

export function SettingsDrawer() {
  const {
    settingsOpen,
    setSettingsOpen,
    theme,
    setTheme,
    palette,
    setPalette,
    language,
    setLanguage,
    userProfile,
    authEmail,
    navigate,
    pushToast,
    storageUsage,
    openUpgradeModal,
  } = useCampusStore();

  const [langQuery, setLangQuery] = useState('');

  const filteredLanguages = useMemo(() => {
    const q = langQuery.trim().toLowerCase();
    if (!q) return SUPPORTED_LANGUAGES;
    return SUPPORTED_LANGUAGES.filter(
      (l) =>
        l.nativeName.toLowerCase().includes(q) ||
        l.englishName.toLowerCase().includes(q) ||
        l.countryCode.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [langQuery]);

  const handleSignOut = async () => {
    setSettingsOpen(false);
    await signOut(auth);
    pushToast({ title: 'Signed out', detail: 'See you next study session.', tone: 'info' });
  };

  return (
    <AnimatePresence>
      {settingsOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="no-print fixed inset-0 z-[60] flex justify-end bg-black/50"
          onClick={() => setSettingsOpen(false)}
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="flex h-full w-full max-w-md flex-col border-l border-subtle bg-surface shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-elevated text-primary">
                  <Settings className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-[15px] font-bold text-primary">
                    {translate(language, 'settings.title')}
                  </h2>
                  <p className="text-[11.5px] text-muted">
                    {translate(language, 'settings.subtitle')}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSettingsOpen(false)}
                className="rounded-lg p-1.5 text-secondary transition-colors hover:bg-elevated hover:text-primary"
                aria-label="Close Preferences"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-6 overflow-y-auto p-5">
              {/* Plan & Cloud Storage */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-secondary">
                    <HardDrive className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                    <span>Cloud Storage &amp; Plan</span>
                  </h3>
                  <span className="rounded-full bg-[var(--accent-cobalt-soft)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--accent-cobalt)]">
                    {storageUsage?.planLabel || 'Student Free'}
                  </span>
                </div>
                <div className="rounded-xl border border-subtle bg-canvas p-3.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-primary">
                      {formatBytes(storageUsage?.usedBytes ?? 0)} of{' '}
                      {formatBytes(storageUsage?.quotaBytes ?? 25 * 1024 * 1024)} used
                    </span>
                    <span className="font-mono text-[11px] text-muted">
                      Max {formatBytes(storageUsage?.maxFileBytes ?? 5 * 1024 * 1024)}/file
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-elevated">
                    <div
                      className="h-full rounded-full bg-[var(--accent-cobalt)] transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            storageUsage && storageUsage.usedBytes > 0 ? 4 : 0,
                            Math.round(
                              ((storageUsage?.usedBytes ?? 0) /
                                Math.max(1, storageUsage?.quotaBytes ?? 25 * 1024 * 1024)) *
                                100
                            )
                          )
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(false);
                        openUpgradeModal(null, 'plans');
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-cobalt)] px-3 py-1.5 text-[12px] font-semibold text-white transition-all hover:brightness-110"
                    >
                      <Crown className="h-3.5 w-3.5" />
                      <span>{storageUsage?.plan === 'pro' ? 'View Plan' : 'Increase Storage'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(false);
                        openUpgradeModal(null, 'files');
                      }}
                      className="rounded-lg border border-strong bg-surface px-3 py-1.5 text-[12px] font-semibold text-primary hover:bg-elevated"
                    >
                      Files ({storageUsage?.fileCount ?? 0})
                    </button>
                  </div>
                  {storageUsage?.isOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(false);
                        openUpgradeModal(null, 'owner');
                      }}
                      className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--accent-emerald)]/35 bg-[var(--accent-emerald-soft)] py-1.5 text-[12px] font-semibold text-[var(--accent-emerald)] hover:brightness-95"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Open Owner Billing Console</span>
                    </button>
                  )}
                </div>
              </section>

              {/* Appearance */}
              <section className="space-y-2.5 border-t border-subtle pt-5">
                <h3 className="text-[12px] font-semibold text-secondary">
                  {translate(language, 'settings.appearance')}
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => setTheme('light')}
                    className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition-all ${
                      theme === 'light'
                        ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                        : 'border-subtle bg-canvas text-primary hover:border-strong'
                    }`}
                  >
                    <Sun className="h-4 w-4 shrink-0" />
                    <div>
                      <div className="text-[13px] font-semibold">
                        {translate(language, 'settings.light')}
                      </div>
                      <div className="text-[11px] opacity-75">
                        {translate(language, 'settings.lightSub')}
                      </div>
                    </div>
                  </button>
                  <button
                    onClick={() => setTheme('dark')}
                    className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition-all ${
                      theme === 'dark'
                        ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                        : 'border-subtle bg-canvas text-primary hover:border-strong'
                    }`}
                  >
                    <Moon className="h-4 w-4 shrink-0" />
                    <div>
                      <div className="text-[13px] font-semibold">
                        {translate(language, 'settings.dark')}
                      </div>
                      <div className="text-[11px] opacity-75">
                        {translate(language, 'settings.darkSub')}
                      </div>
                    </div>
                  </button>
                </div>
              </section>

              {/* Language Picker (All 25 Languages Grid!) */}
              <section className="space-y-2.5 border-t border-subtle pt-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-secondary">
                    <Globe className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                    <span>{translate(language, 'settings.language')}</span>
                  </div>
                  <span className="text-[11px] text-muted">
                    {SUPPORTED_LANGUAGES.length} languages
                  </span>
                </div>
                <p className="text-[11.5px] text-muted">
                  {translate(language, 'settings.languageHint')}
                </p>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                  <input
                    value={langQuery}
                    onChange={(e) => setLangQuery(e.target.value)}
                    placeholder={translate(language, 'settings.filterLanguages')}
                    className="w-full rounded-xl border border-subtle bg-canvas py-1.5 pl-8 pr-3 text-[12px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
                  />
                </div>

                <div
                  data-no-translate="true"
                  className="grid max-h-[270px] grid-cols-2 gap-1.5 overflow-y-auto pr-1"
                >
                  {filteredLanguages.map((lang) => {
                    const selected = language === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => {
                          setLanguage(lang.code);
                          pushToast({
                            title: `Language: ${lang.nativeName}`,
                            detail: `UI & akademiai AI updated to ${lang.englishName}.`,
                            tone: 'success',
                          });
                        }}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition-all duration-150 ${
                          selected
                            ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)] shadow-2xs'
                            : 'border-subtle bg-canvas text-primary hover:border-[var(--accent-cobalt)]/50 hover:bg-elevated'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="text-[15px] leading-none">{lang.flag}</span>
                          <div className="min-w-0">
                            <div className="truncate text-[12px] font-semibold">
                              {lang.nativeName}
                            </div>
                            <div className="truncate font-mono text-[9.5px] opacity-65">
                              {lang.countryCode} · {lang.englishName}
                            </div>
                          </div>
                        </div>
                        {selected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-cobalt)]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Color Palette Picker */}
              <section className="space-y-2.5 border-t border-subtle pt-5">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-secondary">
                  <Palette className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                  <span>{translate(language, 'settings.palette')}</span>
                </div>
                <div className="space-y-2">
                  {COLOR_PALETTES.map((p) => {
                    const selected = palette === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPalette(p.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border p-2.5 text-left transition-all ${
                          selected
                            ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]'
                            : 'border-subtle bg-canvas hover:border-strong'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-surface font-mono text-[10.5px] font-bold text-primary shadow-xs">
                              {p.badge === '0' ? '★' : p.badge}
                            </span>
                            <span className="text-[12.5px] font-semibold text-primary">
                              {p.name}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-1.5">
                            {p.swatches.map((hex, i) => (
                              <span
                                key={i}
                                style={{ backgroundColor: hex }}
                                className="h-3.5 flex-1 rounded border border-black/10"
                                title={hex}
                              />
                            ))}
                          </div>
                        </div>
                        {selected && <Check className="h-4 w-4 shrink-0 text-[var(--accent-cobalt)]" />}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Voice Command Shortcut Info */}
              <section className="space-y-2.5 border-t border-subtle pt-5">
                <h3 className="text-[12px] font-semibold text-secondary">
                  {translate(language, 'settings.voice')}
                </h3>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-subtle bg-canvas p-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                      <Mic className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-[13px] font-semibold text-primary">
                        {translate(language, 'settings.pushToTalk')}
                      </div>
                      <div className="text-[11.5px] text-muted">
                        {translate(language, 'settings.pushToTalkHint')}
                      </div>
                    </div>
                  </div>
                  <kbd className="shrink-0 rounded-lg border border-subtle bg-surface px-2 py-1 font-mono text-[10.5px] font-bold text-primary shadow-2xs">
                    Ctrl+Shift+G
                  </kbd>
                </div>
              </section>

              {/* Account */}
              <section className="space-y-3 border-t border-subtle pt-5">
                <h3 className="text-[12px] font-semibold text-secondary">
                  {translate(language, 'settings.account')}
                </h3>
                <div className="rounded-xl border border-subtle bg-canvas p-3.5">
                  <div className="flex items-center gap-3">
                    {userProfile?.avatarUrl ? (
                      <img
                        src={userProfile.avatarUrl}
                        alt={userProfile.name}
                        className="h-10 w-10 rounded-full border border-subtle object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-elevated text-secondary">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                    <div data-no-translate="true" className="min-w-0">
                      <div className="truncate text-[13.5px] font-bold text-primary">
                        {userProfile?.name || 'Student'}
                      </div>
                      <div className="truncate text-[11.5px] text-muted">
                        @{userProfile?.handle || 'student'} · {authEmail}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setSettingsOpen(false);
                      navigate('profile');
                    }}
                    className="mt-3 w-full rounded-[10px] border border-strong bg-surface py-1.5 text-[12px] font-semibold text-primary hover:bg-elevated"
                  >
                    {translate(language, 'settings.editProfile')}
                  </button>
                </div>

                <button
                  onClick={() => void handleSignOut()}
                  className="flex w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--accent-rose)]/30 bg-[var(--accent-rose-soft)] py-2 text-[12.5px] font-semibold text-[var(--accent-rose)] hover:brightness-95"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{translate(language, 'topbar.signOut')}</span>
                </button>
              </section>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
