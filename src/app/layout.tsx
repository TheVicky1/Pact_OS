import type { Metadata } from 'next';
import Script from 'next/script';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { GlobalErrorBoundary } from '@/components/ui';
import { ThemePreferenceSync } from '@/lib/theme/theme-preference-sync';
import { MotionPreferenceSync } from '@/lib/ui/motion-preference-sync';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'PACT – A System for Keeping Promises to Yourself',
  description:
    'Turn Intent Into Discipline. A personal operating system for structured commitments, time-blocking, and intentional productivity.',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.png', type: 'image/png', sizes: '32x32' },
      {
        url: '/brand/pact-logo-64.png',
        type: 'image/png',
        sizes: '64x64',
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <Script id="motion-preference-bootstrap" strategy="beforeInteractive">
          {`try {
            if (window.localStorage.getItem('pact.force-reduced-motion') === 'true') {
              document.documentElement.setAttribute('data-reduced-motion', '');
            }
          } catch {
            // Storage may be unavailable before hydration.
          }`}
        </Script>
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <ThemePreferenceSync />
        <MotionPreferenceSync />
        <GlobalErrorBoundary>
          {children}
        </GlobalErrorBoundary>
      </body>
    </html>
  );
}
