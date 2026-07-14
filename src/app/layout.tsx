// =============================================================================
// src/app/layout.tsx
// Root Layout — Future Gadget Lab
// Fonts, metadata, CRT overlay, auth session and global providers.
// El Psy Kongroo.
// =============================================================================

import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import localFont from "next/font/local";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

import "@/app/globals.css";

// ---------------------------------------------------------------------------
// Fonts
// ---------------------------------------------------------------------------

const inter = Inter({
  subsets:  ["latin"],
  variable: "--font-inter",
  display:  "swap",
});

// VT323, Press Start 2P and Share Tech Mono are loaded via @import in
// globals.css (Google Fonts CDN). We declare them here as CSS variables
// so Tailwind's font-family utilities resolve correctly.
const fontVariables = {
  vt323:      "--font-vt323",
  pressStart: "--font-press-start",
  shareTech:  "--font-share-tech",
} as const;

// ---------------------------------------------------------------------------
// Metadata
// ---------------------------------------------------------------------------

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
  ),

  title: {
    default:  "Steins;Gate: Reading Steiner",
    template: "%s | Reading Steiner",
  },

  description:
    "An immersive Full Stack simulation of the Future Gadget Lab. Send D-Mails, shift world lines and reach the Steins;Gate.",

  keywords: [
    "Steins;Gate",
    "Future Gadget Lab",
    "D-Mail",
    "Reading Steiner",
    "World Line",
    "Divergence Meter",
    "El Psy Kongroo",
    "Okabe Rintaro",
    "anime",
    "time travel",
    "portfolio",
  ],

  authors: [{ name: "Okabe Rintaro / Hououin Kyouma" }],

  creator: "Future Gadget Lab #8",

  openGraph: {
    type:        "website",
    locale:      "en_US",
    url:         process.env.NEXT_PUBLIC_APP_URL,
    title:       "Steins;Gate: Reading Steiner",
    description: "Send D-Mails. Shift world lines. Reach the Steins;Gate.",
    siteName:    "Steins;Gate: Reading Steiner",
    images: [
      {
        url:    "/og-image.png",
        width:  1200,
        height: 630,
        alt:    "Steins;Gate: Reading Steiner — Future Gadget Lab",
      },
    ],
  },

  twitter: {
    card:        "summary_large_image",
    title:       "Steins;Gate: Reading Steiner",
    description: "Send D-Mails. Shift world lines. Reach the Steins;Gate.",
    images:      ["/og-image.png"],
  },

  robots: {
    index:          true,
    follow:         true,
    googleBot: {
      index:            true,
      follow:           true,
      "max-video-preview":  -1,
      "max-image-preview": "large",
      "max-snippet":        -1,
    },
  },

  icons: {
    icon: [
      { url: "/favicon.ico",               sizes: "any" },
      { url: "/icons/icon-16.png",         sizes: "16x16",  type: "image/png" },
      { url: "/icons/icon-32.png",         sizes: "32x32",  type: "image/png" },
      { url: "/icons/icon-192.png",        sizes: "192x192",type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },

  manifest: "/manifest.json",
};

// ---------------------------------------------------------------------------
// Viewport
// ---------------------------------------------------------------------------

export const viewport: Viewport = {
  themeColor:        "#0a0a0a",
  colorScheme:       "dark",
  width:             "device-width",
  initialScale:      1,
  maximumScale:      1,
};

// ---------------------------------------------------------------------------
// Root Layout
// ---------------------------------------------------------------------------

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  return (
    <html
      lang="en"
      className={`dark ${inter.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Preconnect to Google Fonts (loaded in globals.css) */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />

        {/* Expose CSS font variables so Tailwind resolves them */}
        <style>{`
          :root {
            ${fontVariables.vt323}:      'VT323', monospace;
            ${fontVariables.pressStart}: 'Press Start 2P', monospace;
            ${fontVariables.shareTech}:  'Share Tech Mono', monospace;
          }
        `}</style>
      </head>

      <body className="bg-lab-800 text-neon-500 font-mono antialiased overflow-x-hidden">

        {/* ----------------------------------------------------------------
            Session Provider wrapper (client component boundary)
            Imported lazily to keep this Server Component lean.
            ---------------------------------------------------------------- */}
        <SessionProviderWrapper session={session}>

          {/* CRT Visual Effects — fixed overlays, pointer-events: none */}
          <CRTLayer />

          {/* Main content */}
          <div className="relative z-10 min-h-screen">
            {children}
          </div>

          {/* Toast notifications portal */}
          <ToastPortal />

        </SessionProviderWrapper>
      </body>
    </html>
  );
}

// ---------------------------------------------------------------------------
// Sub-components (lazy-loaded to keep root layout as a Server Component)
// ---------------------------------------------------------------------------

/**
 * SessionProviderWrapper — client boundary for NextAuth SessionProvider.
 * Keeps the root layout as a pure Server Component.
 */
async function SessionProviderWrapper({
  children,
  session,
}: {
  children: React.ReactNode;
  session: Awaited<ReturnType<typeof getServerSession>>;
}) {
  // Dynamic import keeps this off the server bundle for pages that don't need it
  const { SessionProvider } = await import("next-auth/react");
  return <SessionProvider session={session}>{children}</SessionProvider>;
}

/**
 * CRTLayer — fixed scanlines + vignette overlay.
 * Only renders when CRT effects are enabled (default: true).
 * The actual toggle is handled client-side via the UI store.
 */
function CRTLayer() {
  return (
    <>
      {/* Scanlines */}
      <div
        aria-hidden="true"
        className="crt-scanlines"
        style={{ zIndex: 9998 }}
      />

      {/* Vignette */}
      <div
        aria-hidden="true"
        className="crt-vignette"
        style={{ zIndex: 9997 }}
      />
    </>
  );
}

/**
 * ToastPortal — Radix Toast viewport anchor.
 * Actual toasts are triggered from anywhere in the tree.
 */
async function ToastPortal() {
  const { ToastViewport } = await import("@radix-ui/react-toast");
  return (
    <ToastViewport className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm" />
  );
}