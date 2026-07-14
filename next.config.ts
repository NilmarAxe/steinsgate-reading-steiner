import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* ------------------------------------------------------------------ */
  /*  Core                                                                */
  /* ------------------------------------------------------------------ */
  reactStrictMode: true,

  /* ------------------------------------------------------------------ */
  /*  TypeScript & ESLint                                                 */
  /* ------------------------------------------------------------------ */
  typescript: {
    // Hard-fail the build on type errors — no shortcuts in the Lab
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: false,
    dirs: ["src"],
  },

  /* ------------------------------------------------------------------ */
  /*  Images                                                              */
  /* ------------------------------------------------------------------ */
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
    ],
    formats: ["image/avif", "image/webp"],
    dangerouslyAllowSVG: false,
  },

  /* ------------------------------------------------------------------ */
  /*  Experimental                                                        */
  /* ------------------------------------------------------------------ */
  experimental: {
    // Server Actions are stable in Next.js 14 — no flag needed,
    // but we keep optimizations explicitly enabled.
    optimizePackageImports: [
      "framer-motion",
      "lucide-react",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-toast",
      "@radix-ui/react-tooltip",
      "@radix-ui/react-progress",
      "@radix-ui/react-tabs",
      "@radix-ui/react-scroll-area",
      "@radix-ui/react-avatar",
    ],
  },

  /* ------------------------------------------------------------------ */
  /*  Headers — Security & CORS                                           */
  /* ------------------------------------------------------------------ */
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-eval' 'unsafe-inline'", // Next.js requires unsafe-eval in dev
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' data: blob: https:",
              "connect-src 'self' ws: wss: https:",
              "media-src 'self' blob:",
              "worker-src 'self' blob:",
            ].join("; "),
          },
        ],
      },
      // Socket.io polling route — allow WebSocket upgrade
      {
        source: "/api/socket/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          {
            key: "Access-Control-Allow-Methods",
            value: "GET, POST, OPTIONS",
          },
          {
            key: "Access-Control-Allow-Headers",
            value: "Content-Type, Authorization",
          },
        ],
      },
    ];
  },

  /* ------------------------------------------------------------------ */
  /*  Rewrites — Socket.io                                                */
  /* ------------------------------------------------------------------ */
  async rewrites() {
    return [
      {
        source: "/socket.io/:path*",
        destination: "/api/socket/:path*",
      },
    ];
  },

  /* ------------------------------------------------------------------ */
  /*  Webpack — custom extensions for sounds & shaders                   */
  /* ------------------------------------------------------------------ */
  webpack(config) {
    // Support audio files for D-Mail / El Psy Kongroo SFX
    config.module.rules.push({
      test: /\.(mp3|wav|ogg|flac)$/i,
      type: "asset/resource",
      generator: {
        filename: "static/media/[name].[hash][ext]",
      },
    });

    // Support GLSL shaders for future CRT effects
    config.module.rules.push({
      test: /\.(glsl|vert|frag)$/i,
      type: "asset/source",
    });

    return config;
  },

  /* ------------------------------------------------------------------ */
  /*  Environment Variables exposed to the browser                       */
  /* ------------------------------------------------------------------ */
  env: {
    NEXT_PUBLIC_APP_NAME: "Steins;Gate: Reading Steiner",
    NEXT_PUBLIC_APP_VERSION: "0.1.0",
    NEXT_PUBLIC_LAB_CODENAME: "Future Gadget Lab #8",
  },
};

export default nextConfig;