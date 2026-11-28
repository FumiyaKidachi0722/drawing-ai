import './globals.css';

import type { Metadata } from 'next';
import Link from 'next/link';

import { DrawingSession } from '@/components/drawing/drawing-session';
import { ProviderBadge, ProviderStatusProvider } from '@/components/provider/provider-status';

export const metadata: Metadata = {
  title: '建築図面 AI Analyzer',
  description: '建築図面を読み取り、人の目で確認するワークスペース',
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja">
      <body>
        <ProviderStatusProvider>
          <DrawingSession>
            <header className="app-header">
              <Link href="/" className="brand">
                <span className="brand-mark">⌑</span> 建築図面 <strong>AI Analyzer</strong>
              </Link>
              <div className="header-badges">
                <ProviderBadge />
                <span className="badge">RESEARCH PREVIEW</span>
              </div>
            </header>
            {children}
          </DrawingSession>
        </ProviderStatusProvider>
      </body>
    </html>
  );
}
