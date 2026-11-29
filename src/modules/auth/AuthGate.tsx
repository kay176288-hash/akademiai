import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAdditionalUserInfo,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { auth, googleProvider } from '../../services/firebase';
import { useCampusStore } from '../../store/useCampusStore';

function formatAuthError(err: unknown, mode: 'signin' | 'signup'): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return mode === 'signin'
        ? 'No matching account or incorrect password. Double-check your details or switch to Create account.'
        : 'Could not create account with those credentials.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Login instead.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in window was closed before completing.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is currently unavailable. Please try another option.';
    case 'auth/configuration-not-found':
      return 'Sign-in service is temporarily unavailable. Please try again shortly.';
    case 'auth/unauthorized-domain':
      return 'Sign-in is not enabled on this address yet. Please open the official app URL.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

interface AuthGateProps {
  initialMode?: 'signin' | 'signup';
  onBack?: () => void;
}

const SHUTTER_SPRING = {
  type: 'spring' as const,
  stiffness: 205,
  damping: 27,
  mass: 0.92,
};

const CONTENT_EASE = [0.22, 1, 0.36, 1] as const;

function GoogleGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.8c2.2-2.1 3.6-5.1 3.6-8.8z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 8-2.9l-3.8-3c-1.1.7-2.5 1.2-4.2 1.2-3.2 0-6-2.2-6.9-5.2H1.1v3.1C3.1 21.2 7.2 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.1 14.1c-.2-.7-.4-1.4-.4-2.1s.1-1.4.4-2.1V6.8H1.1C.4 8.3 0 10.1 0 12s.4 3.7 1.1 5.2l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.2 0 3.1 2.8 1.1 6.8l4 3.1c.9-3 3.7-5.1 6.9-5.1z"
      />
    </svg>
  );
}

export function AuthGate({ initialMode = 'signin', onBack }: AuthGateProps) {
  const { setAuthCheckInProgress } = useCampusStore();
  const prefersReducedMotion = useReducedMotion();

  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [agreedTerms, setAgreedTerms] = useState(true);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true
  );
  const [pointerOffset, setPointerOffset] = useState({ x: 0, y: 0 });
  const [pulseCount, setPulseCount] = useState(0);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isSignUp = mode === 'signup';

  const switchMode = (next: 'signin' | 'signup') => {
    if (next === mode) return;
    setMode(next);
    setError(null);
    setNotice(null);
    setPassword('');
    setShowPassword(false);
    setPulseCount((c) => c + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }

    if (mode === 'signup') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }
      if (!agreedTerms) {
        setError('Please accept the terms & data policy to create your account.');
        return;
      }
    } else if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    setAuthCheckInProgress(true);
    try {
      try {
        await setPersistence(
          auth,
          mode === 'signin' && !rememberMe ? browserSessionPersistence : browserLocalPersistence
        );
      } catch {
        // Ignore persistence fallback issues in restricted storage contexts
      }

      if (mode === 'signin') {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await updateProfile(cred.user, { displayName: fullName.trim() });
        try {
          await sendEmailVerification(cred.user, {
            url: window.location.origin,
            handleCodeInApp: false,
          });
        } catch {
          try {
            await sendEmailVerification(cred.user);
          } catch {
            // Verification screen also provides a 1-click Resend button if throttled
          }
        }
      }
    } catch (err) {
      setError(formatAuthError(err, mode));
    } finally {
      setLoading(false);
      setAuthCheckInProgress(false);
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setNotice(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your email address above first, then click "Forgot password?".');
      return;
    }
    setResetSending(true);
    try {
      try {
        await sendPasswordResetEmail(auth, trimmedEmail, {
          url: window.location.origin,
          handleCodeInApp: false,
        });
      } catch (innerErr) {
        const innerCode = (innerErr as { code?: string })?.code || '';
        if (
          innerCode === 'auth/unauthorized-continue-uri' ||
          innerCode === 'auth/invalid-continue-uri'
        ) {
          await sendPasswordResetEmail(auth, trimmedEmail);
        } else {
          throw innerErr;
        }
      }
      setNotice(
        `Password reset email sent to ${trimmedEmail}. Check your inbox and Spam folder.`
      );
    } catch (err) {
      setError(formatAuthError(err, 'signin'));
    } finally {
      setResetSending(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setGoogleLoading(true);
    setAuthCheckInProgress(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const info = getAdditionalUserInfo(cred);

      if (mode === 'signin' && info?.isNewUser) {
        try {
          await cred.user.delete();
        } catch {
          await signOut(auth);
        }
        setError(
          'No akademiai account exists for that Google email yet. Switch to "Create account" to sign up.'
        );
        return;
      }

      if (mode === 'signup' && info && !info.isNewUser) {
        await signOut(auth);
        setError(
          'An account with this Google email already exists. Switch to "Login" instead.'
        );
        return;
      }
    } catch (err) {
      setError(formatAuthError(err, mode));
    } finally {
      setGoogleLoading(false);
      setAuthCheckInProgress(false);
    }
  };

  const handleArtworkMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setPointerOffset({ x: nx, y: ny });
  };

  const handleArtworkMouseLeave = () => {
    setPointerOffset({ x: 0, y: 0 });
  };

  const slideDir = isSignUp ? 1 : -1;

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#F5F7FC] px-4 py-8 text-[#13173A] sm:px-6 sm:py-10">
      {/* Architectural Orbital Arcs Background (subtle editorial line work matching design) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none fixed inset-0 h-full w-full"
      >
        <circle
          cx="350"
          cy="240"
          r="390"
          stroke="#DCE3F5"
          strokeWidth="1.25"
          opacity="0.8"
        />
        <circle
          cx="180"
          cy="820"
          r="340"
          stroke="#DCE3F5"
          strokeWidth="1.25"
          opacity="0.7"
        />
        <circle
          cx="1210"
          cy="190"
          r="330"
          stroke="#E1E7F6"
          strokeWidth="1.25"
          opacity="0.75"
        />
        <line
          x1="1120"
          y1="0"
          x2="1440"
          y2="620"
          stroke="#E4E9F7"
          strokeWidth="1.25"
          opacity="0.65"
        />
        <line
          x1="0"
          y1="690"
          x2="260"
          y2="900"
          stroke="#E4E9F7"
          strokeWidth="1.25"
          opacity="0.65"
        />
      </svg>

      {/* Soft Ambient Indigo Aura Behind Card */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-1/2 top-1/2 h-[620px] w-[960px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-60 blur-[110px]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(79,70,229,0.14) 0%, rgba(61,103,234,0.06) 48%, transparent 74%)',
        }}
      />

      {/* Quiet Back Link */}
      {onBack && (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: CONTENT_EASE }}
          className="relative z-10 mb-4 flex w-full max-w-[1040px] justify-start"
        >
          <button
            type="button"
            onClick={onBack}
            className="group inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium text-[#525D7A] transition-colors hover:bg-white/80 hover:text-[#13173A]"
          >
            <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-x-0.5" />
            <span>Back to akademiai</span>
          </button>
        </motion.div>
      )}

      {/* Main Split-Shutter Card */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 20, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.55, ease: CONTENT_EASE }}
        className="relative z-10 w-full max-w-[1040px] overflow-hidden rounded-[24px] border-[4px] border-[#151A42] bg-white shadow-[0_32px_90px_-24px_rgba(19,25,66,0.28),0_12px_32px_-14px_rgba(19,25,66,0.14)] md:min-h-[636px]"
      >
        {/* Mobile Top Atmospheric Header Banner (< md only) */}
        <div className="relative h-[168px] w-full overflow-hidden bg-[#151D46] md:hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`mobile-art-${mode}`}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1.06 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1.03 }}
              transition={{ duration: 0.45, ease: CONTENT_EASE }}
              className="absolute inset-0"
            >
              <img
                src={isSignUp ? '/auth-courtyard.jpg' : '/auth-library.jpg'}
                alt=""
                aria-hidden="true"
                className="h-full w-full object-cover object-center"
                draggable={false}
              />
              {isSignUp && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <img
                    src="/axiom-logo.png"
                    alt=""
                    aria-hidden="true"
                    className="axiom-logo-on-brand h-[72px] w-auto opacity-65 drop-shadow-[0_0_20px_rgba(255,255,255,0.45)]"
                    draggable={false}
                  />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#10163A]/70 via-[#10163A]/15 to-transparent" />
            </motion.div>
          </AnimatePresence>

          {/* Mobile quick mode toggle pill */}
          <div className="absolute bottom-3 left-4 right-4 z-10 flex items-center justify-between">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11.5px] font-medium text-white backdrop-blur-md ring-1 ring-white/25">
              <span>{isSignUp ? '02 / Create Account' : '01 / Welcome Back'}</span>
            </div>
            <button
              type="button"
              onClick={() => switchMode(isSignUp ? 'signin' : 'signup')}
              className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11.5px] font-semibold text-[#151A42] shadow-md transition-transform active:scale-95"
            >
              <span>{isSignUp ? 'Login' : 'Create account'}</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Desktop Split Track Container */}
        <div className="relative flex w-full flex-col md:min-h-[636px] md:flex-row">
          {/* ================================================================
              WHITE FORM PANEL (slides smoothly LEFT <-> RIGHT on desktop)
             ================================================================ */}
          <motion.div
            animate={
              isDesktop
                ? { x: isSignUp ? '100%' : '0%' }
                : { x: '0%' }
            }
            transition={prefersReducedMotion ? { duration: 0.15 } : SHUTTER_SPRING}
            className="relative z-10 flex w-full flex-col justify-between bg-white px-6 py-7 sm:px-11 sm:py-9 md:w-1/2 md:px-12 md:py-10"
          >
            {/* Top Brand Lockup */}
            <div className="flex items-center gap-2.5">
              <img
                src="/axiom-logo.png"
                alt=""
                aria-hidden="true"
                className="h-[25px] w-auto shrink-0 select-none object-contain"
                draggable={false}
              />
              <img
                src="/akademiai-wordmark.png"
                alt="akademiai"
                className="mt-[1px] h-[19px] w-auto shrink-0 select-none object-contain"
                draggable={false}
              />
            </div>

            {/* Animated Form Body */}
            <div className="my-auto py-5 md:py-4">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={mode}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, x: slideDir * 22, filter: 'blur(4px)' }
                  }
                  animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, x: slideDir * -18, filter: 'blur(3px)' }
                  }
                  transition={{ duration: 0.34, ease: CONTENT_EASE }}
                >
                  <h1 className="font-display text-[29px] font-extrabold leading-[1.15] tracking-[-0.025em] text-[#151A42] sm:text-[32px]">
                    {isSignUp ? 'Create Account' : 'Welcome Back!'}
                  </h1>
                  <p className="mt-1.5 text-[14px] font-normal text-[#6B7490]">
                    {isSignUp
                      ? 'Please enter your details to sign up.'
                      : 'Please log in to your account.'}
                  </p>

                  {/* Animated Error & Notice Alerts */}
                  <AnimatePresence initial={false}>
                    {error && (
                      <motion.div
                        key="auth-error"
                        initial={{ opacity: 0, y: -6, scale: 0.98 }}
                        animate={{
                          opacity: 1,
                          y: 0,
                          scale: 1,
                          x: prefersReducedMotion ? 0 : [0, -5, 5, -3, 2, 0],
                        }}
                        exit={{ opacity: 0, y: -4, scale: 0.98 }}
                        transition={{ duration: 0.32, ease: CONTENT_EASE }}
                        role="alert"
                        className="mt-4 flex items-start gap-2 rounded-[10px] border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-[12.5px] font-medium text-[#BE123C]"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{error}</span>
                      </motion.div>
                    )}

                    {notice && (
                      <motion.div
                        key="auth-notice"
                        initial={{ opacity: 0, y: -6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4, scale: 0.98 }}
                        transition={{ duration: 0.25, ease: CONTENT_EASE }}
                        role="status"
                        className="mt-4 flex items-start gap-2 rounded-[10px] border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-[12.5px] font-medium text-[#047857]"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{notice}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Form Fields */}
                  <form onSubmit={handleSubmit} className="mt-6 space-y-3.5" noValidate>
                    {isSignUp && (
                      <motion.div
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.28, delay: 0.03, ease: CONTENT_EASE }}
                        className="group rounded-[10px] border border-[#DFE4F2] bg-[#FAFBFE] px-3.5 py-2 transition-all duration-200 focus-within:border-[#4942E4] focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(73,66,228,0.12)]"
                      >
                        <label
                          htmlFor="auth-fullname"
                          className="block text-[11px] font-medium text-[#7C85A2] transition-colors group-focus-within:text-[#4942E4]"
                        >
                          Full Name
                        </label>
                        <input
                          id="auth-fullname"
                          type="text"
                          required
                          autoComplete="name"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Alex Mercer"
                          className="mt-0.5 w-full bg-transparent text-[14px] font-medium text-[#151A42] placeholder:font-normal placeholder:text-[#A0A9C2] focus:outline-none"
                        />
                      </motion.div>
                    )}

                    <motion.div
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, delay: isSignUp ? 0.07 : 0.03, ease: CONTENT_EASE }}
                      className="group rounded-[10px] border border-[#DFE4F2] bg-[#FAFBFE] px-3.5 py-2 transition-all duration-200 focus-within:border-[#4942E4] focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(73,66,228,0.12)]"
                    >
                      <label
                        htmlFor="auth-email"
                        className="block text-[11px] font-medium text-[#7C85A2] transition-colors group-focus-within:text-[#4942E4]"
                      >
                        Email Address
                      </label>
                      <input
                        id="auth-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="alex@akademiai.com"
                        className="mt-0.5 w-full bg-transparent text-[14px] font-medium text-[#151A42] placeholder:font-normal placeholder:text-[#A0A9C2] focus:outline-none"
                      />
                    </motion.div>

                    <motion.div
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, delay: isSignUp ? 0.11 : 0.07, ease: CONTENT_EASE }}
                      className="group relative rounded-[10px] border border-[#DFE4F2] bg-[#FAFBFE] px-3.5 py-2 pr-11 transition-all duration-200 focus-within:border-[#4942E4] focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(73,66,228,0.12)]"
                    >
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="auth-password"
                          className="block text-[11px] font-medium text-[#7C85A2] transition-colors group-focus-within:text-[#4942E4]"
                        >
                          Password
                        </label>
                        {isSignUp && password.length > 0 && (
                          <span
                            className={`text-[10.5px] font-semibold transition-colors ${
                              password.length >= 6 ? 'text-[#0F9F6E]' : 'text-[#8B95B2]'
                            }`}
                          >
                            {password.length >= 6 ? 'Strong enough' : `${password.length}/6 min`}
                          </span>
                        )}
                      </div>
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete={isSignUp ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className="mt-0.5 w-full bg-transparent text-[14px] font-medium text-[#151A42] placeholder:tracking-widest placeholder:text-[#A0A9C2] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#8892B0] transition-colors hover:bg-[#EEF1FA] hover:text-[#151A42]"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </motion.div>

                    {/* Remember Me + Forgot Password / Terms Checkbox */}
                    <motion.div
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: 0.13, ease: CONTENT_EASE }}
                      className="flex items-center justify-between pt-0.5 text-[12.5px]"
                    >
                      {!isSignUp ? (
                        <>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={rememberMe}
                            onClick={() => setRememberMe((v) => !v)}
                            className="inline-flex cursor-pointer select-none items-center gap-2 font-medium text-[#2A3154] focus-visible:rounded-md"
                          >
                            <span
                              className={`flex h-[17px] w-[17px] items-center justify-center rounded-[5px] border transition-all duration-150 ${
                                rememberMe
                                  ? 'border-[#4942E4] bg-[#4942E4] text-white shadow-[0_2px_8px_rgba(73,66,228,0.35)]'
                                  : 'border-[#CBD3E8] bg-white hover:border-[#4942E4]'
                              }`}
                            >
                              {rememberMe && <Check className="h-3 w-3" strokeWidth={3} />}
                            </span>
                            <span>Remember me</span>
                          </button>

                          <button
                            type="button"
                            disabled={resetSending}
                            onClick={() => void handleForgotPassword()}
                            className="font-semibold text-[#4942E4] transition-colors hover:text-[#3730C8] hover:underline disabled:opacity-50"
                          >
                            {resetSending ? 'Sending...' : 'Forgot password?'}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={agreedTerms}
                          onClick={() => setAgreedTerms((v) => !v)}
                          className="inline-flex cursor-pointer select-none items-center gap-2 font-medium text-[#2A3154] focus-visible:rounded-md"
                        >
                          <span
                            className={`flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-[5px] border transition-all duration-150 ${
                              agreedTerms
                                ? 'border-[#4942E4] bg-[#4942E4] text-white shadow-[0_2px_8px_rgba(73,66,228,0.35)]'
                                : 'border-[#CBD3E8] bg-white hover:border-[#4942E4]'
                            }`}
                          >
                            {agreedTerms && <Check className="h-3 w-3" strokeWidth={3} />}
                          </span>
                          <span>I agree to the terms &amp; data policy</span>
                        </button>
                      )}
                    </motion.div>

                    {/* Side-by-Side Primary & Switch Action Buttons (matching both designs) */}
                    <motion.div
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, delay: 0.16, ease: CONTENT_EASE }}
                      className="grid grid-cols-2 gap-3 pt-2"
                    >
                      <motion.button
                        type="submit"
                        disabled={loading || googleLoading}
                        whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.975 }}
                        className="flex h-[44px] items-center justify-center gap-2 rounded-[10px] bg-gradient-to-r from-[#4942E4] to-[#3F51E8] px-4 text-[13.5px] font-semibold text-white shadow-[0_10px_24px_-8px_rgba(73,66,228,0.68)] transition-all duration-150 hover:from-[#4038D8] hover:to-[#3647DC] hover:shadow-[0_14px_28px_-8px_rgba(73,66,228,0.75)] disabled:opacity-55"
                      >
                        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                        <span>{isSignUp ? 'Create account' : 'Login'}</span>
                      </motion.button>

                      <motion.button
                        type="button"
                        disabled={loading || googleLoading}
                        whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.975 }}
                        onClick={() => switchMode(isSignUp ? 'signin' : 'signup')}
                        className="flex h-[44px] items-center justify-center rounded-[10px] border border-[#5B5B9A]/55 bg-white px-4 text-[13.5px] font-semibold text-[#1E2450] transition-all duration-150 hover:border-[#4942E4] hover:bg-[#F5F6FF] hover:text-[#4942E4] disabled:opacity-55"
                      >
                        <span>{isSignUp ? 'Login' : 'Create account'}</span>
                      </motion.button>
                    </motion.div>

                    {/* Clean Compact Google Auth Continuation */}
                    <motion.div
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, delay: 0.2, ease: CONTENT_EASE }}
                      className="pt-2"
                    >
                      <div className="mb-3 flex items-center gap-3 text-[11px] font-medium text-[#959EB8]">
                        <span className="h-[1px] flex-1 bg-[#E8ECF6]" />
                        <span>or continue with</span>
                        <span className="h-[1px] flex-1 bg-[#E8ECF6]" />
                      </div>

                      <motion.button
                        type="button"
                        onClick={() => void handleGoogle()}
                        disabled={googleLoading || loading}
                        whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                        className="flex h-[42px] w-full items-center justify-center gap-2.5 rounded-[10px] border border-[#DFE4F2] bg-white px-4 text-[13px] font-semibold text-[#232A52] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 hover:border-[#C2CBE4] hover:bg-[#F8FAFF] disabled:opacity-55"
                      >
                        {googleLoading ? (
                          <Loader2 className="h-4 w-4 animate-spin text-[#4942E4]" />
                        ) : (
                          <GoogleGlyph />
                        )}
                        <span>
                          {isSignUp ? 'Sign up with Google' : 'Sign in with Google'}
                        </span>
                      </motion.button>
                    </motion.div>
                  </form>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Quiet Legal Footer Note */}
            <p className="text-[11.5px] leading-[1.5] text-[#8E97B2]">
              {isSignUp
                ? 'By signing up you agree to our terms and that you have read our data policy.'
                : 'By signing in you agree to our terms and that you have read our data policy.'}
            </p>
          </motion.div>

          {/* ================================================================
              ILLUSTRATED ARCHITECTURAL SHUTTER PANEL (glides RIGHT <-> LEFT)
             ================================================================ */}
          <motion.div
            animate={isDesktop ? { x: isSignUp ? '0%' : '100%' } : { x: '0%' }}
            transition={prefersReducedMotion ? { duration: 0.15 } : SHUTTER_SPRING}
            onMouseMove={handleArtworkMouseMove}
            onMouseLeave={handleArtworkMouseLeave}
            className="absolute bottom-0 left-0 top-0 z-20 hidden w-1/2 overflow-hidden bg-[#161D46] md:block"
          >
            {/* Cross-fading Parallax Architectural Scenes */}
            <AnimatePresence mode="sync" initial={false}>
              <motion.div
                key={`desktop-scene-${mode}`}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 1.09, x: isSignUp ? -26 : 26 }
                }
                animate={{
                  opacity: 1,
                  scale: 1.02,
                  x: prefersReducedMotion ? 0 : pointerOffset.x * -14,
                  y: prefersReducedMotion ? 0 : pointerOffset.y * -10,
                }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 1.05, x: isSignUp ? 22 : -22 }
                }
                transition={{
                  opacity: { duration: 0.55, ease: CONTENT_EASE },
                  scale: { duration: 0.72, ease: CONTENT_EASE },
                  x: { type: 'spring', stiffness: 130, damping: 24 },
                  y: { type: 'spring', stiffness: 130, damping: 24 },
                }}
                className="absolute -inset-3"
              >
                <img
                  src={isSignUp ? '/auth-courtyard.jpg' : '/auth-library.jpg'}
                  alt={
                    isSignUp
                      ? 'Twilight akademiai campus courtyard and reading conservatory'
                      : 'Indigo twilight akademiai grand university library'
                  }
                  className="h-full w-full select-none object-cover object-center"
                  draggable={false}
                />
              </motion.div>
            </AnimatePresence>

            {/* Luminous Floating akademiai Watermark Overlay on Courtyard (depth-layered parallax) */}
            <AnimatePresence>
              {isSignUp && (
                <motion.div
                  key="courtyard-watermark"
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.9, y: 12 }
                  }
                  animate={{
                    opacity: 0.72,
                    scale: 1,
                    x: prefersReducedMotion ? 0 : pointerOffset.x * 16,
                    y: prefersReducedMotion ? 0 : pointerOffset.y * 12,
                  }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{
                    opacity: { duration: 0.55, ease: CONTENT_EASE },
                    scale: { duration: 0.65, ease: CONTENT_EASE },
                    x: { type: 'spring', stiffness: 120, damping: 22 },
                    y: { type: 'spring', stiffness: 120, damping: 22 },
                  }}
                  className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-10 pb-8"
                >
                  <img
                    src="/axiom-logo.png"
                    alt=""
                    aria-hidden="true"
                    className="axiom-logo-on-brand w-[78%] max-w-[360px] select-none object-contain drop-shadow-[0_0_26px_rgba(220,232,255,0.65)]"
                    draggable={false}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Atmospheric Indigo Edge Vignette for Depth & Button Contrast */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                background:
                  'linear-gradient(180deg, rgba(16,22,58,0.16) 0%, rgba(16,22,58,0.02) 48%, rgba(12,17,48,0.58) 100%)',
              }}
            />

            {/* Subtle Diagonal Glass Shimmer Sweep on Mode Change */}
            {!prefersReducedMotion && (
              <motion.div
                key={`shimmer-${pulseCount}`}
                initial={{ x: '-130%', opacity: 0.35 }}
                animate={{ x: '160%', opacity: 0 }}
                transition={{ duration: 0.85, ease: CONTENT_EASE }}
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 z-20 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
              />
            )}

            {/* Bottom Corner Interactive Switch Control (matches Image 1 bottom-right & Image 2 bottom-left) */}
            <div
              className={`absolute bottom-5 z-20 flex items-center gap-2.5 ${
                isSignUp ? 'left-5' : 'right-5'
              }`}
            >
              {!isSignUp ? (
                <>
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    aria-label="Preview Create Account"
                    className="flex h-9 w-9 items-center justify-center rounded-[10px] text-white/80 transition-colors hover:bg-white/12 hover:text-white"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <motion.button
                    type="button"
                    onClick={() => switchMode('signup')}
                    whileHover={prefersReducedMotion ? undefined : { scale: 1.06 }}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                    aria-label="Switch to Create Account"
                    title="Switch to Create Account"
                    className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-white text-[#151A42] shadow-[0_10px_24px_rgba(9,13,38,0.38)] transition-colors hover:bg-[#F2F4FF]"
                  >
                    <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
                  </motion.button>
                </>
              ) : (
                <>
                  <motion.button
                    type="button"
                    onClick={() => switchMode('signin')}
                    whileHover={prefersReducedMotion ? undefined : { scale: 1.06 }}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                    aria-label="Switch back to Login"
                    title="Switch back to Login"
                    className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-white font-display text-[14px] font-bold text-[#151A42] shadow-[0_10px_24px_rgba(9,13,38,0.38)] transition-colors hover:bg-[#F2F4FF]"
                  >
                    2
                  </motion.button>
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    aria-label="Return to Login"
                    className="flex h-9 w-9 items-center justify-center rounded-[10px] text-white/85 transition-colors hover:bg-white/12 hover:text-white"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
          </motion.div>

          {/* ================================================================
              FLOATING CENTER SEAM TOGGLE BUTTON (▶ / ◀ with spring 180° flip)
             ================================================================ */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-30 hidden -translate-x-1/2 -translate-y-1/2 md:block">
            <motion.button
              type="button"
              onClick={() => switchMode(isSignUp ? 'signin' : 'signup')}
              aria-label={isSignUp ? 'Switch to Login' : 'Switch to Create Account'}
              title={isSignUp ? 'Switch to Login' : 'Switch to Create Account'}
              whileHover={prefersReducedMotion ? undefined : { scale: 1.1 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 420, damping: 22 }}
              className="pointer-events-auto relative flex h-[48px] w-[48px] items-center justify-center rounded-full bg-gradient-to-br from-[#4F46E5] to-[#4338CA] text-white shadow-[0_12px_30px_rgba(67,56,202,0.52)] ring-[4px] ring-white/25 transition-shadow hover:shadow-[0_14px_34px_rgba(67,56,202,0.66)]"
            >
              {/* Soft Expanding Ripple Ring when Toggled */}
              {!prefersReducedMotion && pulseCount > 0 && (
                <motion.span
                  key={`ripple-${pulseCount}`}
                  initial={{ scale: 1, opacity: 0.55 }}
                  animate={{ scale: 1.85, opacity: 0 }}
                  transition={{ duration: 0.58, ease: CONTENT_EASE }}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#6366F1]"
                />
              )}

              <motion.svg
                width="14"
                height="14"
                viewBox="0 0 14 14"
                fill="currentColor"
                aria-hidden="true"
                animate={{ rotate: isSignUp ? 180 : 0 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0.1 }
                    : { type: 'spring', stiffness: 320, damping: 20 }
                }
              >
                <path d="M4.2 2.4a.85.85 0 0 1 1.3-.72l6.1 4.1a.85.85 0 0 1 0 1.44l-6.1 4.1a.85.85 0 0 1-1.3-.72V2.4Z" />
              </motion.svg>
            </motion.button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
