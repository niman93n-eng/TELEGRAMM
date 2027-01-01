'use client';

import { useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, Check, Clock, Image as ImageIcon } from 'lucide-react';
import { resolveMediaUrl } from '@/lib/api';
import { formatTime } from '@/lib/format';
import type { MessageOut } from '@/lib/types';
import { Avatar } from './Avatar';

interface ChatMessageItemProps {
  message: MessageOut;
  isOwn: boolean;
  isGroup: boolean;
  showSenderHeader: boolean;
  onPreviewImage: (src: string, caption?: string | null, senderName?: string | null) => void;
}

export function ChatMessageItem({
  message,
  isOwn,
  isGroup,
  showSenderHeader,
  onPreviewImage,
}: ChatMessageItemProps) {
  const [imageError, setImageError] = useState(false);
  const mediaUrl = resolveMediaUrl(message.image_url);
  const senderName =
    message.sender_display_name || message.sender_username || 'کاربر';
  const hasText = Boolean(message.content && message.content.trim());

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className={`flex items-end gap-2.5 ${
        isOwn ? 'justify-end' : 'justify-start'
      }`}
    >
      {/* Avatar column for incoming messages in group rooms */}
      {!isOwn && isGroup && (
        <div className="w-8 shrink-0">
          {showSenderHeader && (
            <Avatar name={senderName} seed={message.sender_id} size="sm" />
          )}
        </div>
      )}

      <div
        className={`group relative max-w-[82%] sm:max-w-[68%] lg:max-w-[62%] overflow-hidden ${
          mediaUrl ? 'p-1.5' : 'px-4 py-2.5'
        } ${
          isOwn
            ? 'rounded-2xl rounded-bl-md bg-[var(--bubble-out)] text-[var(--bubble-out-ink)] shadow-sm'
            : 'rounded-2xl rounded-br-md border border-[var(--border)] bg-[var(--bubble-in)] text-[var(--ink)]'
        }`}
      >
        {!isOwn && isGroup && showSenderHeader && (
          <p
            className={`text-xs font-semibold text-[var(--accent)] ${
              mediaUrl ? 'px-2.5 pt-1.5 pb-1.5' : 'mb-1'
            }`}
          >
            {senderName}
          </p>
        )}

        {mediaUrl && (
          <div className="overflow-hidden rounded-xl bg-black/5 dark:bg-black/20">
            {imageError ? (
              <div className="flex h-44 w-64 max-w-full flex-col items-center justify-center gap-2 px-4 text-center">
                <ImageIcon className="h-6 w-6 opacity-60" />
                <span className="text-xs opacity-75">تصویر قابل بارگذاری نیست</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onPreviewImage(mediaUrl, message.content, senderName)}
                className="block w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                aria-label="مشاهده تصویر در اندازه کامل"
              >
                <img
                  src={mediaUrl}
                  alt={message.content || 'تصویر پیوست‌شده'}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  onError={() => setImageError(true)}
                  className="max-h-[340px] w-full min-w-[180px] object-cover transition-transform duration-200 hover:scale-[1.015]"
                />
              </button>
            )}
          </div>
        )}

        {hasText && (
          <p
            dir="auto"
            className={`whitespace-pre-wrap break-words text-[14.5px] leading-[1.7] ${
              mediaUrl ? 'px-2.5 pt-2' : ''
            }`}
          >
            {message.content}
          </p>
        )}

        <div
          className={`mt-1 flex items-center justify-end gap-1.5 text-[11px] tabular-nums ${
            mediaUrl ? 'px-2.5 pb-1' : ''
          } ${isOwn ? 'text-white/75' : 'text-[var(--ink-muted)]'}`}
        >
          {message._failed ? (
            <span className="inline-flex items-center gap-1 text-red-200">
              <AlertCircle className="h-3 w-3" />
              <span>ناموفق</span>
            </span>
          ) : message._pending ? (
            <Clock className="h-3 w-3 opacity-80" aria-label="در حال ارسال" />
          ) : isOwn ? (
            <Check className="h-3 w-3 opacity-85" aria-label="ارسال‌شده" />
          ) : null}
          <span>{formatTime(message.created_at)}</span>
        </div>
      </div>
    </motion.div>
  );
}
