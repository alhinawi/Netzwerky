import type { Metadata, Viewport } from 'next'
import './globals.css'
import PwaManager from '@/components/Pwa'
import SignInGate from '@/components/SignInGate'
import { firstPaintScript } from '@/lib/lang-default'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#ffffff',
  // the reader is a printed book: a phone that forces dark mode repaints the page
  // black and covers the scan with dark boxes, so the app declares one scheme only
  colorScheme: 'only light',
}

export const metadata: Metadata = {
  metadataBase: new URL('https://netzwerky.pages.dev'),
  title: 'Netzwerky · Netzwerk neu Kursbuch — مع هناوي',
  applicationName: 'Netzwerky',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-32.png', type: 'image/png', sizes: '32x32' },
      { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
  appleWebApp: { capable: true, title: 'Netzwerky', statusBarStyle: 'default' },
  description: 'Das interaktive Netzwerk-neu-Kursbuch: Buchseiten, Audio, Übungen und Fortschritt.',
  twitter: { card: 'summary_large_image', title: 'Netzwerky · Netzwerk neu Kursbuch', description: 'Buchseiten, Audio und Übungen zum Netzwerk-neu-Kursbuch.', images: ['/og.png'] },
  openGraph: {
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Netzwerky' }],
    title: 'Netzwerky · Netzwerk neu Kursbuch',
    description: 'Das interaktive Netzwerk-neu-Buch mit Audio und Übungen.',
    type: 'website',
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the head script below writes lang and data-nw-lang on
    // <html> before React runs, which is the point of it
    <html lang="de" suppressHydrationWarning>
      <body>
        {/* The page is a static export, so the HTML leaves the build in one language.
            This runs before the first paint and settles the visitor's language, so the
            document is not German for the seconds the bundle takes on a slow phone. */}
        <script dangerouslySetInnerHTML={{ __html: firstPaintScript() }} />
        <noscript>
          <style>{`.nw-i18n{visibility:visible!important}`}</style>
        </noscript>
        <PwaManager />
        <SignInGate />
        {children}
      </body>
    </html>
  )
}
