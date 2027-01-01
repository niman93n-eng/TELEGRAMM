'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Image as ImageIcon, MessageSquare, X } from 'lucide-react';
import { resolveMediaUrl } from '@/lib/api';
import {
  formatFullDate,
  formatMemberCount,
  getDirectPeer,
  getRoomTitle,
} from '@/lib/format';
import type { MessageOut, RoomOut, UserOut } from '@/lib/types';
import { Avatar } from './Avatar';

interface InfoDrawerProps {
  open: boolean;
  room: RoomOut | null;
  messages: MessageOut[];
  currentUser: UserOut;
  onlineUserIds: Set<number>;
  onClose: () => void;
  onStartDirect: (userId: number) => void;
  onPreviewImage: (src: string, caption?: string | null, senderName?: string | null) => void;
}

export function InfoDrawer({
  open,
  room,
  messages,
  currentUser,
  onlineUserIds,
  onClose,
  onStartDirect,
  onPreviewImage,
}: InfoDrawerProps) {
  const [brokenImages, setBrokenImages] = useState<Set<number>>(new Set());

  const sharedImages = messages.filter((m) => Boolean(resolveMediaUrl(m.image_url)));
  const title = room ? getRoomTitle(room, currentUser.id) : '';
  const peer = room ? getDirectPeer(room, currentUser.id) : null;

  return (
    <AnimatePresence>
      {open && room && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
            className="fixed inset-0 z-30 bg-black/30 lg:hidden"
          />
          <motion.aside
            initial={{ x: '-100%', opacity: 0.8 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '-100%', opacity: 0.8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-y-0 left-0 z-40 flex w-[300px] max-w-[85vw] flex-col border-r border-[var(--border)] bg-[var(--surface)] lg:static lg:z-auto lg:w-[300px] lg:shrink-0"
            aria-label="جزئیات گفتگو"
          >
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--border)] px-5">
              <h2 className="text-sm font-bold text-[var(--ink)]">
                {room.is_direct ? 'اطلاعات گفتگو' : 'اطلاعات گروه'}
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                aria-label="بستن جزئیات"
              >
                <X className="h-[18px] w-[18px]" />
              </button>
            </div>

            <div className="quiet-scroll flex-1 overflow-y-auto px-5 py-6 space-y-7">
              <div className="flex flex-col items-center text-center">
                <Avatar
                  name={title}
                  seed={room.is_direct && peer ? peer.id : room.id}
                  isGroup={!room.is_direct}
                  isOnline={room.is_direct && peer ? onlineUserIds.has(peer.id) : false}
                  size="xl"
                />
                <h3 className="mt-3.5 text-base font-bold text-[var(--ink)]">{title}</h3>
                {room.is_direct && peer ? (
                  <p dir="ltr" className="mt-1 font-mono text-xs text-[var(--ink-muted)]">
                    @{peer.username}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-[var(--ink-muted)] tabular-nums">
                    {formatMemberCount(room.members.length)}
                  </p>
                )}
                <p className="mt-2 text-xs text-[var(--ink-muted)]">
                  ایجادشده در {formatFullDate(room.created_at)}
                </p>
              </div>

              {!room.is_direct && (
                <section>
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-[var(--ink-muted)]">اعضای گروه</h4>
                    <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                      {new Intl.NumberFormat('fa-IR').format(room.members.length)}
                    </span>
                  </div>
                  <ul className="space-y-1">
                    {room.members.map((member) => {
                      const isMe = member.id === currentUser.id;
                      const isOnline = onlineUserIds.has(member.id);
                      return (
                        <li
                          key={member.id}
                          className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-[var(--surface-subtle)]"
                        >
                          <Avatar
                            name={member.display_name || member.username}
                            seed={member.id}
                            size="sm"
                            isOnline={isOnline}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-[var(--ink)]">
                              {member.display_name}
                              {isMe && (
                                <span className="mr-1.5 text-xs font-normal text-[var(--ink-muted)]">
                                  (شما)
                                </span>
                              )}
                            </p>
                            <p
                              dir="ltr"
                              className="truncate text-right font-mono text-[11px] text-[var(--ink-muted)]"
                            >
                              @{member.username}
                            </p>
                          </div>
                          {!isMe && (
                            <button
                              type="button"
                              onClick={() => onStartDirect(member.id)}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--accent)]"
                              title="گفتگوی مستقیم"
                              aria-label={`گفتگوی مستقیم با ${member.display_name}`}
                            >
                              <MessageSquare className="h-4 w-4" />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              <section className="border-t border-[var(--border)] pt-6">
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-[var(--ink-muted)]">
                    تصاویر به اشتراک گذاشته‌شده
                  </h4>
                  <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                    {new Intl.NumberFormat('fa-IR').format(sharedImages.length)}
                  </span>
                </div>
                {sharedImages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl bg-[var(--canvas)] px-4 py-8 text-center">
                    <ImageIcon className="h-5 w-5 text-[var(--ink-muted)]" />
                    <p className="mt-2 text-xs text-[var(--ink-muted)]">
                      هنوز تصویری ارسال نشده است
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {sharedImages.map((msg) => {
                      const url = resolveMediaUrl(msg.image_url);
                      if (!url) return null;
                      const isBroken = brokenImages.has(msg.id);
                      return (
                        <button
                          key={msg.id}
                          type="button"
                          onClick={() =>
                            !isBroken &&
                            onPreviewImage(
                              url,
                              msg.content,
                              msg.sender_display_name || msg.sender_username
                            )
                          }
                          className="group relative aspect-square overflow-hidden rounded-lg bg-[var(--surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                        >
                          {isBroken ? (
                            <div className="flex h-full w-full items-center justify-center text-[var(--ink-muted)]">
                              <ImageIcon className="h-4 w-4" />
                            </div>
                          ) : (
                            <img
                              src={url}
                              alt={msg.content || 'تصویر ارسالی'}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenImages((prev) => new Set(prev).add(msg.id))
                              }
                              className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-105"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
