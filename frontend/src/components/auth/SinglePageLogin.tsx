import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  User,
  Lock,
  Mail,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../services/api';
import { supabase } from '../../lib/supabase';
import { FeatureShowcase } from './showcase/FeatureShowcase';

export const SinglePageLogin: React.FC = () => {
  const { setActiveScreen, setUser } = useApp();
  const { showToast } = useToast();

  // Mode: 'login' | 'signup' | 'forgot'
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'forgot'>('login');

  // Form states (auth logic preserved unchanged)
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberMe, setRememberMe] = useState<boolean>(true);

  // Validation & status
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [successMessage, setSuccessMessage] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Respect system prefers-reduced-motion for mode transitions
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Password strength calculation (preserved unchanged)
  const passwordStrength = useMemo(() => {
    if (!password) return { score: 0, label: 'Empty', color: 'bg-white/15' };
    let score = 0;
    if (password.length >= 8) score += 1;
    if (/[A-Z]/.test(password)) score += 1;
    if (/[0-9]/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;

    if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-rose-400' };
    if (score === 2) return { score: 2, label: 'Medium', color: 'bg-amber-400' };
    if (score >= 3) return { score: 3, label: 'Strong', color: 'bg-[#80E6AE]' };
    return { score: 0, label: '', color: 'bg-white/15' };
  }, [password]);

  // Form submission handling (auth logic, token storage, errors, offline bypass preserved)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (authMode === 'forgot') {
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setErrorMessage('Please enter a valid email address');
        return;
      }
      setIsSubmitting(true);
      try {
        if (supabase) {
          const redirectUrl = `${window.location.origin}${window.location.pathname}`;
          const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
            redirectTo: redirectUrl,
          });
          if (error) throw new Error(error.message);
          const msg = 'Password reset link sent via Supabase Auth. Check your email.';
          setSuccessMessage(msg);
          showToast(msg, 'info', 3000);
        } else {
          const res = await apiClient.forgotPassword(email);
          const msg = res.message || 'Password reset link sent to your email.';
          setSuccessMessage(msg);
          showToast(msg, 'info', 3000);
        }
      } catch (err: any) {
        setErrorMessage(err.message || 'Failed to dispatch reset code.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (authMode === 'signup') {
      if (!fullName.trim()) {
        setErrorMessage('Please enter your full name');
        return;
      }
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setErrorMessage('Please enter a valid email address');
        return;
      }
      if (password.length < 6) {
        setErrorMessage('Password must be at least 6 characters');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match');
        return;
      }

      setIsSubmitting(true);
      try {
        if (supabase) {
          const redirectUrl = `${window.location.origin}${window.location.pathname}`;
          const { data, error } = await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              emailRedirectTo: redirectUrl,
              data: { full_name: fullName.trim() },
            },
          });
          if (error) throw new Error(error.message);
          if (data.session?.access_token) {
            localStorage.setItem('codebase_memory_token', data.session.access_token);
            setUser({ email: email.trim(), name: fullName.trim() });
            setSuccessMessage('Account registered via Supabase Auth! Redirecting...');
            showToast('Account registered. Opening workspace...', 'success', 2500);
            setTimeout(() => setActiveScreen('dashboard'), 800);
          } else {
            const msg = 'Check your email to confirm your Supabase account before signing in.';
            setSuccessMessage(msg);
            showToast(msg, 'info', 4000);
          }
          return;
        }
        const res = await apiClient.register({
          full_name: fullName.trim(),
          email: email.trim(),
          password,
        });
        localStorage.setItem('codebase_memory_token', res.access_token);
        setUser({
          email: res.user.email,
          name: res.user.full_name || fullName.trim(),
        });
        setSuccessMessage('Account registered successfully! Redirecting...');
        showToast('Account registered. Opening workspace...', 'success', 2500);
        setTimeout(() => setActiveScreen('dashboard'), 800);
      } catch (err: any) {
        if (err.message && err.message.toLowerCase().includes('failed to fetch')) {
          setUser({ email: email.trim(), name: fullName.trim() });
          setSuccessMessage('Backend offline: entering local offline session...');
          showToast('Backend offline: using local session.', 'warning', 3000);
          setTimeout(() => setActiveScreen('dashboard'), 800);
        } else {
          setErrorMessage(err.message || 'Registration failed. Please try again.');
        }
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Login mode
    if (!email.trim()) {
      setErrorMessage('Please enter your email address');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password');
      return;
    }

    setIsSubmitting(true);
    try {
      if (supabase) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw new Error(error.message);
        if (data.session?.access_token) {
          localStorage.setItem('codebase_memory_token', data.session.access_token);
        }
        const displayName = email.split('@')[0];
        setUser({ email: email.trim(), name: displayName });
        setSuccessMessage(`Signed in via Supabase Auth! Welcome, ${displayName}.`);
        showToast('Signed in successfully.', 'success', 2500);
        setTimeout(() => setActiveScreen('dashboard'), 700);
        return;
      }
      const res = await apiClient.login({ email: email.trim(), password });
      localStorage.setItem('codebase_memory_token', res.access_token);
      setUser({
        email: res.user.email,
        name: res.user.full_name || email.split('@')[0],
      });
      setSuccessMessage(`Signed in successfully! Welcome, ${res.user.full_name || email.split('@')[0]}.`);
      showToast('Signed in successfully.', 'success', 2500);
      setTimeout(() => setActiveScreen('dashboard'), 700);
    } catch (err: any) {
      if (err.message && err.message.toLowerCase().includes('failed to fetch')) {
        setUser({
          email: email.trim(),
          name: email.split('@')[0],
        });
        setSuccessMessage('Backend offline: entering local guest session...');
        showToast('Backend offline: entering local guest session.', 'warning', 3000);
        setTimeout(() => setActiveScreen('dashboard'), 700);
      } else {
        setErrorMessage(err.message || 'Invalid email or password. Please check your credentials.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLocalGuest = () => {
    setUser({ email: 'local@workspace.dev', name: 'Local Developer' });
    showToast('Entered Local Guest workspace.', 'info', 2500);
    setActiveScreen('dashboard');
  };

  const modeTransition = prefersReducedMotion ? { duration: 0 } : { duration: 0.16 };

  return (
    <div className="w-full min-h-screen flex flex-col lg:flex-row bg-[#000000] text-[#F1F5F9] font-sans overflow-x-clip">
      {/* LEFT COLUMN (~62%, pure black 3D floating code showcase; below 1024px follows auth card) */}
      <div className="order-2 lg:order-1 w-full lg:w-[62%] bg-[#000000] min-w-0">
        <FeatureShowcase reducedMotion={prefersReducedMotion} />
      </div>

      {/* RIGHT COLUMN (~38%, pure black with dark glass card & 1px glowing mint divider; first on mobile) */}
      <aside
        aria-label="Authentication"
        className="order-1 lg:order-2 relative w-full lg:w-[38%] lg:sticky lg:top-0 lg:h-screen bg-[#000000] flex flex-col justify-center px-6 py-10 sm:px-10 lg:px-10 xl:px-14 border-b lg:border-b-0 lg:border-l border-[#80E6AE]/15 min-w-0"
      >
        {/* Faint ambient glow behind dark glass card */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[380px] h-[380px] rounded-full blur-3xl opacity-30"
          style={{
            background: 'radial-gradient(circle, rgba(128,230,174,0.16) 0%, transparent 70%)',
          }}
        />

        {/* Dark glass auth card */}
        <div className="relative z-10 w-full max-w-sm mx-auto rounded-[4px] bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] backdrop-blur-2xl p-7 shadow-[0_24px_64px_rgba(0,0,0,0.8)] space-y-6">
          {/* Brand Header */}
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-[#F1F5F9]">
              <span className="w-8 h-8 rounded-lg bg-[#80E6AE]/15 border border-[#80E6AE]/30 text-[#80E6AE] flex items-center justify-center">
                <Terminal className="w-4 h-4" />
              </span>
              <span className="text-sm font-bold tracking-tight">Codebase Memory AI</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#F1F5F9] pt-2">
              {authMode === 'login'
                ? 'Welcome back'
                : authMode === 'signup'
                ? 'Create your account'
                : 'Reset password'}
            </h1>
            <p className="text-sm text-[#9CA3AF]">
              Your entire codebase, understood by AI.
            </p>
          </div>

          {/* Mode Switcher */}
          {authMode !== 'forgot' && (
            <div
              className="grid grid-cols-2 p-1 rounded-lg bg-white/[0.04] border border-[#1F2428] text-xs font-semibold"
              role="tablist"
              aria-label="Authentication mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'login'}
                onClick={() => {
                  setAuthMode('login');
                  setErrorMessage('');
                  setSuccessMessage('');
                }}
                className={`py-2 rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#80E6AE] ${
                  authMode === 'login'
                    ? 'bg-[#80E6AE]/15 text-[#80E6AE] border border-[#80E6AE]/30'
                    : 'text-[#9CA3AF] hover:text-[#F1F5F9] border border-transparent'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'signup'}
                onClick={() => {
                  setAuthMode('signup');
                  setErrorMessage('');
                  setSuccessMessage('');
                }}
                className={`py-2 rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#80E6AE] ${
                  authMode === 'signup'
                    ? 'bg-[#80E6AE]/15 text-[#80E6AE] border border-[#80E6AE]/30'
                    : 'text-[#9CA3AF] hover:text-[#F1F5F9] border border-transparent'
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          {/* Status Banners */}
          {successMessage && (
            <div
              role="status"
              className="p-3 rounded-lg bg-emerald-950/70 border border-[#80E6AE]/40 text-[#80E6AE] text-xs flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}
          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-950/70 border border-rose-400/40 text-rose-200 text-xs font-medium"
            >
              {errorMessage}
            </div>
          )}

          {/* Form */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.form
              key={authMode}
              onSubmit={handleSubmit}
              noValidate
              initial={prefersReducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0 }}
              transition={modeTransition}
              className="space-y-4"
            >
              {authMode === 'signup' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-full-name" className="text-xs font-medium text-[#E5E7EB] block">
                    Full Name
                  </label>
                  <div className="relative flex items-center">
                    <User className="absolute left-3 w-4 h-4 text-[#9CA3AF]" aria-hidden="true" />
                    <input
                      id="auth-full-name"
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your name"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-[#0A0C0E] border border-white/[0.12] text-sm text-[#F1F5F9] placeholder-[#6B7280] focus:outline-none focus:border-[#80E6AE] focus:ring-1 focus:ring-[#80E6AE]"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="text-xs font-medium text-[#E5E7EB] block">
                  Email Address
                </label>
                <div className="relative flex items-center">
                  <Mail className="absolute left-3 w-4 h-4 text-[#9CA3AF]" aria-hidden="true" />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-[#0A0C0E] border border-white/[0.12] text-sm text-[#F1F5F9] placeholder-[#6B7280] focus:outline-none focus:border-[#80E6AE] focus:ring-1 focus:ring-[#80E6AE]"
                  />
                </div>
              </div>

              {authMode !== 'forgot' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-password" className="text-xs font-medium text-[#E5E7EB] block">
                    Password
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="absolute left-3 w-4 h-4 text-[#9CA3AF]" aria-hidden="true" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-10 py-2.5 rounded-lg bg-[#0A0C0E] border border-white/[0.12] text-sm text-[#F1F5F9] placeholder-[#6B7280] focus:outline-none focus:border-[#80E6AE] focus:ring-1 focus:ring-[#80E6AE]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 text-[#9CA3AF] hover:text-[#F1F5F9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#80E6AE] rounded"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Password Strength Meter (Signup Mode) */}
                  {authMode === 'signup' && password && (
                    <div className="pt-1 flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden flex gap-1">
                        <div
                          className={`h-full flex-1 rounded-full ${
                            passwordStrength.score >= 1 ? passwordStrength.color : 'bg-transparent'
                          }`}
                        />
                        <div
                          className={`h-full flex-1 rounded-full ${
                            passwordStrength.score >= 2 ? passwordStrength.color : 'bg-transparent'
                          }`}
                        />
                        <div
                          className={`h-full flex-1 rounded-full ${
                            passwordStrength.score >= 3 ? passwordStrength.color : 'bg-transparent'
                          }`}
                        />
                      </div>
                      <span className="text-[11px] font-mono text-[#CBD5E1]">
                        {passwordStrength.label}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {authMode === 'signup' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-confirm-password" className="text-xs font-medium text-[#E5E7EB] block">
                    Confirm Password
                  </label>
                  <div className="relative flex items-center">
                    <ShieldCheck className="absolute left-3 w-4 h-4 text-[#9CA3AF]" aria-hidden="true" />
                    <input
                      id="auth-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-[#0A0C0E] border border-white/[0.12] text-sm text-[#F1F5F9] placeholder-[#6B7280] focus:outline-none focus:border-[#80E6AE] focus:ring-1 focus:ring-[#80E6AE]"
                    />
                  </div>
                </div>
              )}

              {authMode === 'login' && (
                <div className="flex items-center justify-between text-xs pt-0.5">
                  <label className="flex items-center gap-2 text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="rounded border-white/20 bg-[#0A0C0E] text-[#80E6AE] focus:ring-[#80E6AE]"
                    />
                    <span>Remember me</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('forgot');
                      setErrorMessage('');
                      setSuccessMessage('');
                    }}
                    className="font-medium text-[#80E6AE] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#80E6AE] rounded"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {authMode === 'forgot' && (
                <div className="text-right text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setErrorMessage('');
                      setSuccessMessage('');
                    }}
                    className="font-medium text-[#80E6AE] hover:underline"
                  >
                    Back to Sign In
                  </button>
                </div>
              )}

              {/* Primary Mint Action Button (#0B0D0F text on #80E6AE ≈ 13.7:1 contrast) */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-lg bg-[#80E6AE] hover:bg-[#6CD99D] text-[#0B0D0F] font-bold text-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#80E6AE] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000000]"
              >
                {isSubmitting ? (
                  <span
                    className="w-4 h-4 border-2 border-[#0B0D0F] border-t-transparent rounded-full animate-spin"
                    aria-label="Submitting"
                  />
                ) : authMode === 'login' ? (
                  'Sign In'
                ) : authMode === 'signup' ? (
                  'Create Account'
                ) : (
                  'Send Reset Link'
                )}
              </button>
            </motion.form>
          </AnimatePresence>

          {/* Ghost Secondary Local Guest Action */}
          <div className="pt-3 border-t border-[#1F2428]">
            <button
              type="button"
              onClick={handleLocalGuest}
              className="w-full py-2.5 px-4 rounded-lg bg-transparent hover:bg-white/[0.05] border border-white/[0.14] text-[#E5E7EB] font-medium text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#80E6AE]"
            >
              Continue as Local Guest
            </button>
          </div>

          <p className="text-center text-[11px] text-[#9CA3AF]">
            © {new Date().getFullYear()} Codebase Memory AI
          </p>
        </div>
      </aside>
    </div>
  );
};
