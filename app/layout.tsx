import type { Metadata, Viewport } from 'next';
import { Vazirmatn, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';

const vazirmatn = Vazirmatn({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-vazirmatn',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'پیک | پیام‌رسان لحظه‌ای',
  description:
    'پیام‌رسان مدرن فارسی متصل به بک‌اند اختصاصی با پشتیبانی از گفتگوی مستقیم، گروهی و ارسال تصویر',
  openGraph: {
    title: 'پیک | پیام‌رسان لحظه‌ای',
    description:
      'پیام‌رسان مدرن فارسی متصل به بک‌اند اختصاصی با پشتیبانی از گفتگوی مستقیم، گروهی و ارسال تصویر',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'پیک | پیام‌رسان لحظه‌ای',
    description:
      'پیام‌رسان مدرن فارسی متصل به بک‌اند اختصاصی با پشتیبانی از گفتگوی مستقیم، گروهی و ارسال تصویر',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#141b19' },
  ],
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('peyk_theme');
    if (saved === 'dark') {
      document.documentElement.classList.add('dark');
    } else if (!saved && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="fa"
      dir="rtl"
      className={`${vazirmatn.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body
        className="font-sans bg-[var(--canvas)] text-[var(--ink)] antialiased overflow-x-hidden"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
