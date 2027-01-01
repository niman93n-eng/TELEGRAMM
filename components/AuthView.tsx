'use client';

import { useState } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';
import { AlertCircle, Eye, EyeOff, Loader2, ArrowLeft } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import type { TokenOut } from '@/lib/types';
import { ThemeToggle } from './ThemeToggle';
import authArtwork from '@/public/images/peyk_auth_artwork.jpg';

interface AuthViewProps {
  onAuthenticated: (token: TokenOut) => void;
}

type AuthMode = 'login' | 'register';

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function switchMode(next: AuthMode) {
    setMode(next);
    setError(null);
  }

  function validate(): string | null {
    const trimmedUser = username.trim();
    if (!trimmedUser) return 'لطفاً نام کاربری را وارد کنید.';
    if (mode === 'register') {
      if (trimmedUser.length < 3 || trimmedUser.length > 50) {
        return 'نام کاربری باید بین ۳ تا ۵۰ کاراکتر باشد.';
      }
      const trimmedName = displayName.trim();
      if (!trimmedName || trimmedName.length > 100) {
        return 'نام نمایشی باید بین ۱ تا ۱۰۰ کاراکتر باشد.';
      }
      if (password.length < 6 || password.length > 128) {
        return 'رمز عبور باید حداقل ۶ کاراکتر باشد.';
      }
    } else if (!password) {
      return 'لطفاً رمز عبور را وارد کنید.';
    }
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const result =
        mode === 'login'
          ? await api.login({ username: username.trim(), password })
          : await api.register({
              username: username.trim(),
              display_name: displayName.trim(),
              password,
            });
      onAuthenticated(result);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('خطایی غیرمنتظره رخ داد. لطفاً دوباره تلاش کنید.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-[var(--canvas)] text-[var(--ink)] flex flex-col lg:grid lg:grid-cols-[1.08fr_0.92fr] lg:items-stretch">
      {/* Right side (RTL start): Editorial visual panel */}
      <div className="relative hidden lg:flex lg:flex-col lg:justify-between overflow-hidden bg-[#123a33] min-h-[640px]">
        <Image
          src={authArtwork}
          alt="نمای معماری مدرن با کاشی‌های فیروزه‌ای تیره و دیوار سنگ تراورتن"
          fill
          priority
          sizes="55vw"
          className="object-cover"
          referrerPolicy="no-referrer"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0b1f1b]/90 via-[#0d2420]/35 to-[#0b1f1b]/30"
          aria-hidden="true"
        />

        <div className="relative z-10 p-10">
          <span className="text-2xl font-bold tracking-tight text-white">پیک</span>
        </div>

        <div className="relative z-10 p-10 max-w-xl">
          <h1 className="text-[clamp(2rem,3.2vw,3rem)] font-bold leading-[1.3] text-white [text-wrap:balance]">
            گفتگوهای روشن، سریع و بی‌وقفه در یک فضای آرام
          </h1>
          <p className="mt-4 text-base leading-[1.8] text-white/85">
            اتاق‌های گروهی بسازید، با همکاران و دوستان خود به‌صورت مستقیم گفتگو کنید و تصاویرتان را در لحظه به اشتراک بگذارید.
          </p>
          <div className="mt-8 flex items-center gap-3 text-sm text-white/75">
            <span>گفتگوی مستقیم و گروهی</span>
            <span aria-hidden="true">·</span>
            <span>ارسال تصویر</span>
            <span aria-hidden="true">·</span>
            <span>همگام‌سازی لحظه‌ای</span>
          </div>
        </div>
      </div>

      {/* Left side (RTL end): Auth form */}
      <div className="relative flex min-h-screen flex-col justify-between bg-[var(--surface)] px-6 py-8 sm:px-12 lg:px-16">
        <header className="flex items-center justify-between gap-4">
          <div className="lg:hidden">
            <span className="text-xl font-bold tracking-tight text-[var(--ink)] whitespace-nowrap">
              پیک
            </span>
          </div>
          <div className="hidden lg:block" />
          <ThemeToggle />
        </header>

        <main className="mx-auto w-full max-w-[420px] py-10">
          <div className="mb-8">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-[28px]">
              {mode === 'login' ? 'ورود به حساب کاربری' : 'ساخت حساب جدید'}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">
              {mode === 'login'
                ? 'برای ادامه گفتگوها، نام کاربری و رمز عبور خود را وارد کنید.'
                : 'چند ثانیه زمان می‌برد تا به پیام‌رسان پیک بپیوندید.'}
            </p>
          </div>

          {/* Segmented mode switch */}
          <div
            className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface-subtle)] p-1"
            role="tablist"
            aria-label="حالت احراز هویت"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`h-10 rounded-lg text-sm font-medium transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                mode === 'login'
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              ورود
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`h-10 rounded-lg text-sm font-medium transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                mode === 'register'
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              ثبت‌نام
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="auth-username"
                className="mb-1.5 block text-sm font-medium text-[var(--ink)]"
              >
                نام کاربری
              </label>
              <input
                id="auth-username"
                name="username"
                type="text"
                dir="ltr"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="ali_mohammadi"
                disabled={submitting}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-4 text-left font-mono text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)]/65 transition-colors focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20 disabled:opacity-60"
              />
            </div>

            <AnimatePresence initial={false}>
              {mode === 'register' && (
                <motion.div
                  key="display-name-field"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  <label
                    htmlFor="auth-display-name"
                    className="mb-1.5 block text-sm font-medium text-[var(--ink)]"
                  >
                    نام نمایشی
                  </label>
                  <input
                    id="auth-display-name"
                    name="display_name"
                    type="text"
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="علی محمدی"
                    disabled={submitting}
                    className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-4 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)]/65 transition-colors focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20 disabled:opacity-60"
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-sm font-medium text-[var(--ink)]"
              >
                رمز عبور
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'حداقل ۶ کاراکتر' : '••••••••'}
                  disabled={submitting}
                  className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] pl-11 pr-4 text-left font-mono text-sm text-[var(--ink)] placeholder:font-sans placeholder:text-right placeholder:text-[var(--ink-muted)]/65 transition-colors focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20 disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 left-0 flex w-11 items-center justify-center text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)] focus-visible:outline-none"
                  aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm leading-relaxed text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] transition-colors duration-150 hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>در حال اتصال...</span>
                </>
              ) : (
                <>
                  <span>{mode === 'login' ? 'ورود به پیک' : 'ایجاد حساب و ورود'}</span>
                  <ArrowLeft className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </main>

        <footer className="text-center text-xs text-[var(--ink-muted)] lg:text-right">
          <span>پیام‌رسان پیک</span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span>ارتباط امن و لحظه‌ای</span>
        </footer>
      </div>
    </div>
  );
}
