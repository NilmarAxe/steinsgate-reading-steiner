import type { Config } from "tailwindcss";
import { fontFamily } from "tailwindcss/defaultTheme";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],

  theme: {
    extend: {
      /* ---------------------------------------------------------------- */
      /*  Color Palette — Future Gadget Lab                               */
      /* ---------------------------------------------------------------- */
      colors: {
        /* Primary — CRT Phosphor Green */
        neon: {
          50:  "#f0fff0",
          100: "#ccffcc",
          200: "#99ff99",
          300: "#66ff66",
          400: "#39ff14", // El Psy Kongroo green
          500: "#00ff00", // Primary CRT green
          600: "#00cc00",
          700: "#009900",
          800: "#006600",
          900: "#003300",
          950: "#001a00",
        },

        /* Background — Deep Lab Black */
        lab: {
          50:  "#f0f0f0",
          100: "#d0d0d0",
          200: "#a0a0a0",
          300: "#707070",
          400: "#404040",
          500: "#1a1a1a",
          600: "#141414",
          700: "#0f0f0f",
          800: "#0a0a0a", // Primary background
          900: "#050505",
          950: "#020202",
        },

        /* Danger — SERN Blood Red */
        sern: {
          50:  "#fff0f0",
          100: "#ffd0d0",
          200: "#ff9999",
          300: "#ff6666",
          400: "#ff3333",
          500: "#c8102e", // Primary danger
          600: "#a00d25",
          700: "#780a1b",
          800: "#500712",
          900: "#280309",
          950: "#140105",
        },

        /* Warning — Time Leap Amber */
        amber: {
          50:  "#fffbeb",
          100: "#fef3c7",
          200: "#fde68a",
          300: "#fcd34d",
          400: "#fbbf24",
          500: "#ffcc00", // Primary warning / SERN alert
          600: "#d97706",
          700: "#b45309",
          800: "#92400e",
          900: "#78350f",
          950: "#451a03",
        },

        /* CRT Gray — Monitor tones */
        crt: {
          50:  "#f8f8f8",
          100: "#e8e8e8",
          200: "#d0d0d0",
          300: "#b0b0b0", // Primary CRT gray
          400: "#909090",
          500: "#707070",
          600: "#555555", // Secondary CRT gray
          700: "#404040",
          800: "#2a2a2a",
          900: "#1a1a1a",
          950: "#0d0d0d",
        },

        /* Divergence — World Line Blue (rare convergence moments) */
        diverge: {
          50:  "#eff6ff",
          100: "#dbeafe",
          200: "#bfdbfe",
          300: "#93c5fd",
          400: "#60a5fa",
          500: "#3b82f6",
          600: "#2563eb",
          700: "#1d4ed8",
          800: "#1e40af",
          900: "#1e3a8a",
          950: "#172554",
        },

        /* Semantic aliases */
        background: "var(--background)",
        foreground: "var(--foreground)",
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
        },
        secondary: {
          DEFAULT: "var(--secondary)",
          foreground: "var(--secondary-foreground)",
        },
        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        accent: {
          DEFAULT: "var(--accent)",
          foreground: "var(--accent-foreground)",
        },
        destructive: {
          DEFAULT: "var(--destructive)",
          foreground: "var(--destructive-foreground)",
        },
        border: "var(--border)",
        input: "var(--input)",
        ring: "var(--ring)",
        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
        popover: {
          DEFAULT: "var(--popover)",
          foreground: "var(--popover-foreground)",
        },
      },

      /* ---------------------------------------------------------------- */
      /*  Typography — CRT & Terminal Fonts                               */
      /* ---------------------------------------------------------------- */
      fontFamily: {
        /* Monospace terminal — primary UI font */
        mono: ["var(--font-vt323)", "VT323", ...fontFamily.mono],

        /* Pixel display — headings and divergence meter */
        pixel: ["var(--font-press-start)", "Press Start 2P", ...fontFamily.mono],

        /* Clean sans — body text and descriptions */
        sans: ["var(--font-inter)", "Inter", ...fontFamily.sans],

        /* Share Tech Mono — secondary terminal */
        terminal: ["var(--font-share-tech)", "Share Tech Mono", ...fontFamily.mono],
      },

      fontSize: {
        "2xs": ["0.625rem", { lineHeight: "0.875rem" }],
        xs:   ["0.75rem",  { lineHeight: "1rem" }],
        sm:   ["0.875rem", { lineHeight: "1.25rem" }],
        base: ["1rem",     { lineHeight: "1.5rem" }],
        lg:   ["1.125rem", { lineHeight: "1.75rem" }],
        xl:   ["1.25rem",  { lineHeight: "1.75rem" }],
        "2xl": ["1.5rem",  { lineHeight: "2rem" }],
        "3xl": ["1.875rem",{ lineHeight: "2.25rem" }],
        "4xl": ["2.25rem", { lineHeight: "2.5rem" }],
        "5xl": ["3rem",    { lineHeight: "1" }],
        "6xl": ["3.75rem", { lineHeight: "1" }],
        "7xl": ["4.5rem",  { lineHeight: "1" }],
        "8xl": ["6rem",    { lineHeight: "1" }],
        "9xl": ["8rem",    { lineHeight: "1" }],

        /* Divergence Meter — oversized display */
        "diverge-sm": ["2rem",  { lineHeight: "1", letterSpacing: "0.2em" }],
        "diverge-md": ["3rem",  { lineHeight: "1", letterSpacing: "0.3em" }],
        "diverge-lg": ["4.5rem",{ lineHeight: "1", letterSpacing: "0.4em" }],
        "diverge-xl": ["6rem",  { lineHeight: "1", letterSpacing: "0.5em" }],
      },

      /* ---------------------------------------------------------------- */
      /*  Spacing & Layout                                                 */
      /* ---------------------------------------------------------------- */
      spacing: {
        "18": "4.5rem",
        "22": "5.5rem",
        "26": "6.5rem",
        "30": "7.5rem",
        "34": "8.5rem",
        "38": "9.5rem",
        "42": "10.5rem",
        "46": "11.5rem",
        "50": "12.5rem",
        "54": "13.5rem",
        "58": "14.5rem",
        "62": "15.5rem",
        "66": "16.5rem",
        "70": "17.5rem",
        "74": "18.5rem",
        "78": "19.5rem",
        "82": "20.5rem",
        "86": "21.5rem",
        "90": "22.5rem",
        "94": "23.5rem",
        "98": "24.5rem",
      },

      maxWidth: {
        "8xl": "88rem",
        "9xl": "96rem",
      },

      borderRadius: {
        "4xl": "2rem",
        "5xl": "2.5rem",
      },

      /* ---------------------------------------------------------------- */
      /*  Box Shadows — Neon Glow Effects                                 */
      /* ---------------------------------------------------------------- */
      boxShadow: {
        /* CRT green glow */
        "neon-sm":  "0 0 5px #00ff00, 0 0 10px #00ff0066",
        "neon-md":  "0 0 10px #00ff00, 0 0 20px #00ff0066, 0 0 40px #00ff0033",
        "neon-lg":  "0 0 20px #00ff00, 0 0 40px #00ff0066, 0 0 80px #00ff0033",
        "neon-xl":  "0 0 40px #00ff00, 0 0 80px #00ff0066, 0 0 120px #00ff0033",

        /* SERN red glow */
        "sern-sm":  "0 0 5px #c8102e, 0 0 10px #c8102e66",
        "sern-md":  "0 0 10px #c8102e, 0 0 20px #c8102e66, 0 0 40px #c8102e33",
        "sern-lg":  "0 0 20px #c8102e, 0 0 40px #c8102e66, 0 0 80px #c8102e33",

        /* Amber / warning glow */
        "amber-sm": "0 0 5px #ffcc00, 0 0 10px #ffcc0066",
        "amber-md": "0 0 10px #ffcc00, 0 0 20px #ffcc0066, 0 0 40px #ffcc0033",

        /* Divergence blue glow */
        "diverge-sm": "0 0 5px #3b82f6, 0 0 10px #3b82f666",
        "diverge-md": "0 0 10px #3b82f6, 0 0 20px #3b82f666, 0 0 40px #3b82f633",

        /* CRT monitor inner glow */
        "crt-inner": "inset 0 0 30px rgba(0,255,0,0.05), inset 0 0 60px rgba(0,0,0,0.5)",
      },

      /* ---------------------------------------------------------------- */
      /*  Animations                                                       */
      /* ---------------------------------------------------------------- */
      keyframes: {
        /* CRT scanline flicker */
        flicker: {
          "0%, 100%": { opacity: "1" },
          "92%":      { opacity: "1" },
          "93%":      { opacity: "0.8" },
          "94%":      { opacity: "1" },
          "96%":      { opacity: "0.6" },
          "97%":      { opacity: "1" },
        },

        /* Neon text pulse */
        "neon-pulse": {
          "0%, 100%": {
            textShadow: "0 0 10px #00ff00, 0 0 20px #00ff00, 0 0 40px #00ff00",
          },
          "50%": {
            textShadow: "0 0 5px #00ff00, 0 0 10px #00ff00",
          },
        },

        /* Glitch distortion */
        glitch: {
          "0%":   { transform: "translate(0)" },
          "20%":  { transform: "translate(-2px, 2px)" },
          "40%":  { transform: "translate(-2px, -2px)" },
          "60%":  { transform: "translate(2px, 2px)" },
          "80%":  { transform: "translate(2px, -2px)" },
          "100%": { transform: "translate(0)" },
        },

        /* Glitch color shift */
        "glitch-color": {
          "0%":   { filter: "none" },
          "20%":  { filter: "hue-rotate(90deg) saturate(2)" },
          "40%":  { filter: "hue-rotate(180deg) saturate(2)" },
          "60%":  { filter: "hue-rotate(270deg) saturate(2)" },
          "80%":  { filter: "hue-rotate(360deg) saturate(2)" },
          "100%": { filter: "none" },
        },

        /* CRT turn on */
        "crt-on": {
          "0%":   { transform: "scaleY(0.01) scaleX(1)", opacity: "0.8" },
          "30%":  { transform: "scaleY(0.01) scaleX(1)", opacity: "1" },
          "60%":  { transform: "scaleY(1) scaleX(1.1)", opacity: "1" },
          "100%": { transform: "scaleY(1) scaleX(1)", opacity: "1" },
        },

        /* Divergence meter digit roll */
        "digit-roll": {
          "0%":   { transform: "translateY(0%)" },
          "100%": { transform: "translateY(-900%)" },
        },

        /* World line shift */
        "worldline-shift": {
          "0%":   { backgroundPosition: "0% 50%" },
          "50%":  { backgroundPosition: "100% 50%" },
          "100%": { backgroundPosition: "0% 50%" },
        },

        /* Scanline scroll */
        scanline: {
          "0%":   { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100vh)" },
        },

        /* Terminal cursor blink */
        blink: {
          "0%, 100%": { opacity: "1" },
          "50%":      { opacity: "0" },
        },

        /* Type-in effect */
        typewriter: {
          from: { width: "0" },
          to:   { width: "100%" },
        },

        /* D-Mail sending warp */
        "time-send": {
          "0%":   { transform: "scale(1) rotate(0deg)",   opacity: "1" },
          "50%":  { transform: "scale(1.1) rotate(5deg)", opacity: "0.7" },
          "100%": { transform: "scale(0) rotate(720deg)", opacity: "0" },
        },

        /* Microwave rotation */
        "microwave-spin": {
          from: { transform: "rotate(0deg)" },
          to:   { transform: "rotate(360deg)" },
        },

        /* SERN alert pulse */
        "sern-alert": {
          "0%, 100%": { boxShadow: "0 0 5px #c8102e, 0 0 10px #c8102e" },
          "50%":      { boxShadow: "0 0 20px #c8102e, 0 0 40px #c8102e, 0 0 80px #c8102e" },
        },

        /* Float up (for notifications) */
        "float-up": {
          "0%":   { transform: "translateY(0)",    opacity: "1" },
          "100%": { transform: "translateY(-20px)", opacity: "0" },
        },

        /* Shake — error state */
        shake: {
          "0%, 100%":                     { transform: "translateX(0)" },
          "10%, 30%, 50%, 70%, 90%":      { transform: "translateX(-4px)" },
          "20%, 40%, 60%, 80%":           { transform: "translateX(4px)" },
        },
      },

      animation: {
        flicker:          "flicker 4s infinite",
        "neon-pulse":     "neon-pulse 2s ease-in-out infinite",
        "neon-pulse-fast":"neon-pulse 0.8s ease-in-out infinite",
        glitch:           "glitch 0.3s infinite",
        "glitch-slow":    "glitch 1s infinite",
        "glitch-color":   "glitch-color 0.3s infinite",
        "crt-on":         "crt-on 0.6s ease-out forwards",
        "digit-roll":     "digit-roll 0.5s ease-in-out forwards",
        "worldline-shift":"worldline-shift 8s ease infinite",
        scanline:         "scanline 8s linear infinite",
        blink:            "blink 1s step-end infinite",
        typewriter:       "typewriter 2s steps(40, end)",
        "time-send":      "time-send 0.8s ease-in forwards",
        "microwave-spin": "microwave-spin 3s linear infinite",
        "sern-alert":     "sern-alert 1.5s ease-in-out infinite",
        "float-up":       "float-up 2s ease-out forwards",
        shake:            "shake 0.5s ease-in-out",
      },

      /* ---------------------------------------------------------------- */
      /*  Transitions                                                      */
      /* ---------------------------------------------------------------- */
      transitionTimingFunction: {
        "time-leap": "cubic-bezier(0.16, 1, 0.3, 1)",
        "diverge":   "cubic-bezier(0.76, 0, 0.24, 1)",
      },

      transitionDuration: {
        "400": "400ms",
        "600": "600ms",
        "800": "800ms",
        "900": "900ms",
        "1200": "1200ms",
        "1500": "1500ms",
        "2000": "2000ms",
      },

      /* ---------------------------------------------------------------- */
      /*  Background — CRT patterns & gradients                          */
      /* ---------------------------------------------------------------- */
      backgroundImage: {
        /* CRT scanlines overlay */
        "scanlines": "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.3) 2px, rgba(0,0,0,0.3) 4px)",

        /* Neon grid (hacker aesthetic) */
        "neon-grid": "linear-gradient(rgba(0,255,0,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(0,255,0,0.05) 1px, transparent 1px)",

        /* World line gradient */
        "worldline": "linear-gradient(135deg, #0a0a0a 0%, #001a00 50%, #0a0a0a 100%)",

        /* SERN alert gradient */
        "sern-gradient": "linear-gradient(135deg, #0a0a0a 0%, #1a0005 50%, #0a0a0a 100%)",

        /* Lab background vignette */
        "lab-vignette": "radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,0.8) 100%)",

        /* D-Mail time warp */
        "time-warp": "conic-gradient(from 0deg, #00ff00, #003300, #00ff00)",

        /* Amber warning */
        "amber-gradient": "linear-gradient(135deg, #0a0a0a 0%, #1a1000 50%, #0a0a0a 100%)",
      },

      backgroundSize: {
        "neon-grid-sm": "20px 20px",
        "neon-grid-md": "40px 40px",
        "neon-grid-lg": "60px 60px",
      },

      /* ---------------------------------------------------------------- */
      /*  Z-Index scale                                                    */
      /* ---------------------------------------------------------------- */
      zIndex: {
        "60":  "60",
        "70":  "70",
        "80":  "80",
        "90":  "90",
        "100": "100",
      },

      /* ---------------------------------------------------------------- */
      /*  Screens                                                          */
      /* ---------------------------------------------------------------- */
      screens: {
        "xs": "480px",
        "3xl": "1920px",
      },
    },
  },

  plugins: [],
};

export default config;