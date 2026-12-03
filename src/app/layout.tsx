import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '思鋒教育 Mindficient Education — Paper 3A 聆聽天書每日實戰',
  description: 'HKDSE Paper 3 Part A Daily Listening & GMP Diagnostic Drill (2012–2026)',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-HK">
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
