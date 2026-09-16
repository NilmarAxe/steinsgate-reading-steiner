import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { AuthSessionProvider } from "@/components/providers/SessionProvider";

import "@/app/globals.css";

// ---------------------------------------------------------------------------
// Fonts
// ---------------------------------------------------------------------------

const inter = Inter({
  subsets:  ["latin"],
  variable: "--font-inter",
  display:  "swap",
});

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
  ],

  authors: [{ name: "Okabe Rintaro / Hououin Kyouma" }],

  openGraph: {
    type:        "website",
    locale:      "en_US",
    title:       "Steins;Gate: Reading Steiner",
    description: "Send D-Mails. Shift world lines. Reach the Steins;Gate.",
    siteName:    "Steins;Gate: Reading Steiner",
  },

  icons: {
    icon: "/favicon.ico",
  },
};

// ---------------------------------------------------------------------------
// Viewport
// ---------------------------------------------------------------------------

export const viewport: Viewport = {
  themeColor:  "#0a0a0a",
  colorScheme: "dark",
  width:       "device-width",
  initialScale: 1,
};

// ---------------------------------------------------------------------------
// Root Layout
// ---------------------------------------------------------------------------

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`dark ${inter.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <style dangerouslySetInnerHTML={{ __html: `
         :root {
           --font-vt323: VT323, monospace;
           --font-press-start: "Press Start 2P", monospace;
           --font-share-tech: "Share Tech Mono", monospace;
         }
       ` }} />
      </head>

      <body className="bg-lab-800 text-neon-500 font-mono antialiased overflow-x-hidden">
        <AuthSessionProvider>

          {/* CRT overlays */}
          <div
            aria-hidden="true"
            className="crt-scanlines"
            style={{ zIndex: 9998 }}
          />
          <div
            aria-hidden="true"
            className="crt-vignette"
            style={{ zIndex: 9997 }}
          />

          {/* Main content */}
          <div className="relative z-10 min-h-screen">
            {children}
          </div>

        </AuthSessionProvider>
      </body>
    </html>
  );
}