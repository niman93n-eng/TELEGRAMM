'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertCircle, Check, Loader2, Search, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import type { RoomOut, UserOut } from '@/lib/types';
import { Avatar } from './Avatar';

export type RoomModalTab = 'direct' | 'group';

interface RoomModalProps {
  open: boolean;
  initialTab: RoomModalTab;
  token: string;
  currentUser: UserOut;
  onlineUserIds: Set<number>;
  onClose: () => void;
  onRoomSelected: (room: RoomOut) => void;
}

export function RoomModal({
  open,
  initialTab,
  token,
  currentUser,
  onlineUserIds,
  onClose,
  onRoomSelected,
}: RoomModalProps) {
  const [tab, setTab] = useState<RoomModalTab>(initialTab);
  const [users, setUsers] = useState<UserOut[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [search, setSearch] = useState('');
  const [groupName, setGroupName] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [startingDirectId, setStartingDirectId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    async function load() {
      setTab(initialTab);
      setError(null);
      setSearch('');
      setGroupName('');
      setSelectedIds([]);
      setLoadingUsers(true);
      try {
        const list = await api.listUsers(token);
        if (!cancelled) {
          setUsers(list.filter((u) => u.id !== currentUser.id));
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : 'دریافت فهرست کاربران ناموفق بود.'
          );
        }
      } finally {
        if (!cancelled) setLoadingUsers(false);
      }
    }

    queueMicrotask(() => {
      if (!cancelled) void load();
    });

    return () => {
      cancelled = true;
    };
  }, [open, initialTab, token, currentUser.id]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.display_name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q)
    );
  }, [users, search]);

  function toggleMember(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleStartDirect(userId: number) {
    setStartingDirectId(userId);
    setError(null);
    try {
      const room = await api.getOrCreateDirectRoom(token, userId);
      onRoomSelected(room);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'ساخت گفتگو ناموفق بود.');
    } finally {
      setStartingDirectId(null);
    }
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = groupName.trim();
    if (!trimmed) {
      setError('لطفاً نام گروه را وارد کنید.');
      return;
    }
    if (trimmed.length > 100) {
      setError('نام گروه نمی‌تواند بیشتر از ۱۰۰ کاراکتر باشد.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const room = await api.createGroupRoom(token, {
        name: trimmed,
        member_ids: selectedIds,
      });
      onRoomSelected(room);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'ساخت گروه ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="room-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={onClose}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex max-h-[85vh] w-full max-w-[460px] flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
              <h2 id="room-modal-title" className="text-base font-bold text-[var(--ink)]">
                {tab === 'direct' ? 'گفتگوی مستقیم جدید' : 'ساخت گروه جدید'}
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                aria-label="بستن"
              >
                <X className="h-[18px] w-[18px]" />
              </button>
            </div>

            <div className="px-5 pt-4">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface-subtle)] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setTab('direct');
                    setError(null);
                  }}
                  className={`h-9 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                    tab === 'direct'
                      ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  گفتگوی مستقیم
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('group');
                    setError(null);
                  }}
                  className={`h-9 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                    tab === 'group'
                      ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  گروه جدید
                </button>
              </div>
            </div>

            <form
              onSubmit={handleCreateGroup}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <div className="space-y-3 px-5 pt-4">
                {tab === 'group' && (
                  <div>
                    <label
                      htmlFor="group-name-input"
                      className="mb-1.5 block text-xs font-medium text-[var(--ink-muted)]"
                    >
                      نام گروه
                    </label>
                    <input
                      id="group-name-input"
                      type="text"
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      placeholder="مثلاً تیم طراحی محصول"
                      maxLength={100}
                      className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)]/70 focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20"
                    />
                  </div>
                )}

                <div className="relative">
                  <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="جستجوی کاربر با نام یا نام کاربری..."
                    className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] pl-3.5 pr-9 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)]/70 focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20"
                  />
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {tab === 'group' && selectedIds.length > 0 && (
                  <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                    {new Intl.NumberFormat('fa-IR').format(selectedIds.length)} نفر انتخاب شده
                  </p>
                )}
              </div>

              <div className="quiet-scroll mt-3 min-h-[200px] flex-1 overflow-y-auto px-3 pb-4">
                {loadingUsers ? (
                  <div className="space-y-2 p-2">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="flex items-center gap-3 px-2 py-2">
                        <div className="h-10 w-10 animate-pulse rounded-full bg-[var(--surface-subtle)]" />
                        <div className="flex-1 space-y-2">
                          <div className="h-3.5 w-32 animate-pulse rounded bg-[var(--surface-subtle)]" />
                          <div className="h-2.5 w-20 animate-pulse rounded bg-[var(--surface-subtle)]" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                    <p className="text-sm font-medium text-[var(--ink)]">
                      {users.length === 0 ? 'کاربر دیگری ثبت‌نام نکرده است' : 'کاربری با این نام یافت نشد'}
                    </p>
                    <p className="mt-1 text-xs text-[var(--ink-muted)]">
                      {users.length === 0
                        ? 'می‌توانید همین حالا یک گروه جدید بسازید.'
                        : 'عبارت جستجو را تغییر دهید.'}
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-1">
                    {filteredUsers.map((user) => {
                      const isSelected = selectedIds.includes(user.id);
                      const isOnline = onlineUserIds.has(user.id);
                      const isStarting = startingDirectId === user.id;

                      return (
                        <li key={user.id}>
                          <button
                            type="button"
                            disabled={startingDirectId !== null || submitting}
                            onClick={() =>
                              tab === 'direct'
                                ? handleStartDirect(user.id)
                                : toggleMember(user.id)
                            }
                            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right transition-colors duration-150 disabled:opacity-60 ${
                              tab === 'group' && isSelected
                                ? 'bg-[var(--surface-active)]'
                                : 'hover:bg-[var(--surface-subtle)]'
                            }`}
                          >
                            <Avatar
                              name={user.display_name || user.username}
                              seed={user.id}
                              size="md"
                              isOnline={isOnline}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-[var(--ink)]">
                                {user.display_name}
                              </p>
                              <p
                                dir="ltr"
                                className="truncate text-right font-mono text-xs text-[var(--ink-muted)]"
                              >
                                @{user.username}
                              </p>
                            </div>
                            {tab === 'direct' ? (
                              isStarting ? (
                                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--accent)]" />
                              ) : (
                                <span className="shrink-0 text-xs font-medium text-[var(--accent)] whitespace-nowrap">
                                  شروع گفتگو
                                </span>
                              )
                            ) : (
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                                  isSelected
                                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                    : 'border-[var(--border)] bg-[var(--surface)]'
                                }`}
                                aria-hidden="true"
                              >
                                {isSelected && <Check className="h-3.5 w-3.5" />}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {tab === 'group' && (
                <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-10 rounded-xl px-4 text-sm font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] whitespace-nowrap"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !groupName.trim()}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>ایجاد گروه</span>
                  </button>
                </div>
              )}
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
