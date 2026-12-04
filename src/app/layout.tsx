import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#0f172a',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export const metadata: Metadata = {
  title: '思鋒 P3A — 每日聆聽實戰',
  description: '思鋒教育 Mindficient Education HKDSE Paper 3A Daily GMP Drill',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: '思鋒 P3A',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-HK">
      <body>{children}</body>
    </html>
  );
}
