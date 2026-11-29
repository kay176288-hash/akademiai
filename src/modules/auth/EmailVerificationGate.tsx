import { sendEmailVerification, signOut } from 'firebase/auth';
import {
  CheckCircle2,
  Loader2,
  LogOut,
  MailCheck,
  RefreshCw,
  Send,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AxiomLogo, AxiomWordmark } from '../../components/AxiomLogo';
import { auth } from '../../services/firebase';
import { useCampusStore } from '../../store/useCampusStore';

export function EmailVerificationGate() {
  const { authEmail, setAuthEmailVerified, pushToast } = useCampusStore();
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Cooldown countdown timer for resend button
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => {
      setCooldown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const checkVerification = useCallback(
    async (silent = false) => {
      const user = auth.currentUser;
      if (!user) return;
      if (!silent) setChecking(true);
      try {
        await user.reload();
        if (user.emailVerified) {
          try {
            await user.getIdToken(true);
          } catch {
            // ignore token refresh error
          }
          setAuthEmailVerified(true);
          pushToast({
            title: 'Email verified!',
            detail: 'Welcome to akademiai.',
            tone: 'success',
          });
        } else if (!silent) {
          setStatusMessage(
            'Your email is not verified yet. Open the verification link in your inbox (or Spam folder), then click Continue.'
          );
        }
      } catch {
        if (!silent) {
          setStatusMessage('Could not check status right now. Please try again.');
        }
      } finally {
        if (!silent) setChecking(false);
      }
    },
    [setAuthEmailVerified, pushToast]
  );

  // Automatically unlock as soon as the user verifies in another tab, device, or returns
  useEffect(() => {
    const onFocus = () => void checkVerification(true);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void checkVerification(true);
    };
    const pollId = window.setInterval(() => {
      if (document.visibilityState === 'visible') void checkVerification(true);
    }, 4500);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(pollId);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [checkVerification]);

  const handleResend = async () => {
    const user = auth.currentUser;
    if (!user || cooldown > 0) return;
    setResending(true);
    setStatusMessage(null);
    try {
      try {
        await sendEmailVerification(user, {
          url: window.location.origin,
          handleCodeInApp: false,
        });
      } catch (innerErr) {
        const innerCode = (innerErr as { code?: string })?.code || '';
        if (
          innerCode === 'auth/unauthorized-continue-uri' ||
          innerCode === 'auth/invalid-continue-uri' ||
          innerCode === 'auth/missing-continue-uri'
        ) {
          await sendEmailVerification(user);
        } else {
          throw innerErr;
        }
      }
      setCooldown(60);
      pushToast({
        title: 'Verification email sent!',
        detail: `Check ${authEmail || 'your inbox'} (and Spam folder).`,
        tone: 'success',
      });
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      setStatusMessage(
        code === 'auth/too-many-requests'
          ? 'Please wait a minute before requesting another verification email.'
          : 'Could not send verification email right now. Please try again shortly.'
      );
    } finally {
      setResending(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="axiom-panel w-full max-w-md overflow-hidden">
        <div className="axiom-sidebar flex items-center gap-3 px-6 py-5">
          <AxiomLogo size={38} variant="on-brand" />
          <div className="flex flex-col items-start gap-1">
            <AxiomWordmark height={19} variant="on-brand" />
            <div className="text-[11px] text-white/70">Email Verification Required</div>
          </div>
        </div>

        <div className="space-y-4 p-6">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
            <MailCheck className="h-6 w-6" />
          </div>

          <div>
            <h1 className="font-display text-[20px] font-bold text-primary">
              Verify your email address
            </h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-secondary">
              We sent a real verification link to{' '}
              <strong className="text-primary">{authEmail || 'your email'}</strong>. Click the link
              in your inbox to activate your akademiai workspace.
            </p>
            <p className="mt-1.5 text-[12px] text-muted">
              Don&apos;t see it? Check your <strong>Spam</strong> or <strong>Promotions</strong>{' '}
              folder.
            </p>
          </div>

          {statusMessage && (
            <div className="rounded-xl border border-[var(--accent-amber)]/35 bg-[var(--accent-amber-soft)] p-3 text-[12.5px] text-[var(--accent-amber)]">
              {statusMessage}
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={checking}
              onClick={() => void checkVerification(false)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-cobalt)] px-4 py-2.5 text-[13px] font-semibold text-white shadow-xs hover:opacity-95 disabled:opacity-55"
            >
              {checking ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>I&apos;ve Verified My Email — Continue</span>
            </button>

            <button
              type="button"
              disabled={resending || cooldown > 0}
              onClick={() => void handleResend()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-strong bg-surface px-4 py-2.5 text-[12.5px] font-semibold text-primary hover:bg-elevated disabled:opacity-55"
            >
              {resending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : cooldown > 0 ? (
                <RefreshCw className="h-3.5 w-3.5" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>
                {cooldown > 0 ? `Resend available in ${cooldown}s` : 'Resend Verification Email'}
              </span>
            </button>
          </div>

          <div className="border-t border-subtle pt-3 text-center">
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-secondary hover:text-[var(--accent-rose)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out &amp; use a different email</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
