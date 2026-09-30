import './globals.css';

import type { Metadata } from 'next';
import Link from 'next/link';

import { DrawingSession } from '@/components/drawing/drawing-session';

export const metadata: Metadata = {
  title: '建築図面 AI Analyzer',
  description: '建築図面を読み取り、人の目で確認するワークスペース',
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja">
      <body>
        <DrawingSession>
          <header className="app-header">
            <Link href="/" className="brand">
              <span className="brand-mark">⌑</span> 建築図面 <strong>AI Analyzer</strong>
            </Link>
            <span className="badge">RESEARCH PREVIEW</span>
          </header>
          {children}
        </DrawingSession>
      </body>
    </html>
  );
}
