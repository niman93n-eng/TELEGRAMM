'use client';

import { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ExternalLink, X } from 'lucide-react';

interface ImageLightboxProps {
  src: string | null;
  caption?: string | null;
  senderName?: string | null;
  onClose: () => void;
}

export function ImageLightbox({ src, caption, senderName, onClose }: ImageLightboxProps) {
  useEffect(() => {
    if (!src) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [src, onClose]);

  return (
    <AnimatePresence>
      {src && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label="نمایش تمام‌صفحه تصویر"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-0 bg-black/85 backdrop-blur-sm"
            onClick={onClose}
          />

          <div className="relative z-10 flex w-full max-w-5xl items-center justify-between gap-4 pb-4 text-white">
            <div className="min-w-0">
              {senderName && (
                <p className="truncate text-sm font-semibold text-white">{senderName}</p>
              )}
              {caption && (
                <p className="truncate text-xs text-white/75">{caption}</p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={src}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/20"
                title="باز کردن تصویر در تب جدید"
                aria-label="باز کردن تصویر در تب جدید"
              >
                <ExternalLink className="h-[18px] w-[18px]" />
              </a>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/20"
                aria-label="بستن"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <motion.img
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            src={src}
            alt={caption || 'تصویر پیوست‌شده'}
            referrerPolicy="no-referrer"
            className="relative z-10 max-h-[80vh] max-w-full rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </AnimatePresence>
  );
}
