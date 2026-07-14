"use client";

// =============================================================================
// src/components/ui/NeonButton.tsx
// Neon Button — Future Gadget Lab UI Component
// Reusable button with neon glow variants, loading states,
// icon support, sound feedback and CRT aesthetic.
// El Psy Kongroo.
// =============================================================================

import { forwardRef, useCallback }    from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import { Loader2 }                    from "lucide-react";
import { useSound }                   from "use-sound";

import { SOUNDS }                     from "@/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ButtonVariant =
  | "neon"       // Primary — green glow
  | "sern"       // Danger — red glow
  | "amber"      // Warning — amber glow
  | "diverge"    // Info — blue glow
  | "ghost"      // Subtle — no background
  | "outline"    // Border only
  | "terminal";  // Monospace terminal style

export type ButtonSize = "xs" | "sm" | "md" | "lg" | "xl";

export interface NeonButtonProps
  extends Omit<HTMLMotionProps<"button">, "children"> {
  children:     React.ReactNode;
  variant?:     ButtonVariant;
  size?:        ButtonSize;
  loading?:     boolean;
  loadingText?: string;
  leftIcon?:    React.ReactNode;
  rightIcon?:   React.ReactNode;
  fullWidth?:   boolean;
  /** Play a click sound on press */
  sound?:       boolean;
  /** Disable neon glow animation */
  noGlow?:      boolean;
  /** Pixel font (Press Start 2P) instead of VT323 */
  pixelFont?:   boolean;
}

// ---------------------------------------------------------------------------
// Variant styles
// ---------------------------------------------------------------------------

const VARIANT_STYLES: Record<ButtonVariant, {
  base:    string;
  hover:   string;
  border:  string;
  color:   string;
  glow:    string;
  active:  string;
}> = {
  neon: {
    base:   "bg-transparent text-neon-500 border-neon-600",
    hover:  "hover:bg-neon-500 hover:text-lab-900 hover:border-neon-500",
    border: "border-neon-600/60",
    color:  "#00ff00",
    glow:   "0 0 10px rgba(0,255,0,0.3), 0 0 20px rgba(0,255,0,0.15)",
    active: "active:bg-neon-600 active:text-lab-900",
  },
  sern: {
    base:   "bg-transparent text-sern-400 border-sern-700",
    hover:  "hover:bg-sern-500 hover:text-white hover:border-sern-500",
    border: "border-sern-700/60",
    color:  "#c8102e",
    glow:   "0 0 10px rgba(200,16,46,0.3), 0 0 20px rgba(200,16,46,0.15)",
    active: "active:bg-sern-600",
  },
  amber: {
    base:   "bg-transparent text-amber-500 border-amber-700",
    hover:  "hover:bg-amber-500 hover:text-lab-900 hover:border-amber-500",
    border: "border-amber-700/60",
    color:  "#ffcc00",
    glow:   "0 0 10px rgba(255,204,0,0.3), 0 0 20px rgba(255,204,0,0.15)",
    active: "active:bg-amber-600",
  },
  diverge: {
    base:   "bg-transparent text-diverge-400 border-diverge-700",
    hover:  "hover:bg-diverge-500 hover:text-white hover:border-diverge-500",
    border: "border-diverge-700/60",
    color:  "#3b82f6",
    glow:   "0 0 10px rgba(59,130,246,0.3), 0 0 20px rgba(59,130,246,0.15)",
    active: "active:bg-diverge-600",
  },
  ghost: {
    base:   "bg-transparent text-crt-400 border-transparent",
    hover:  "hover:text-neon-500 hover:border-neon-900/50",
    border: "border-transparent",
    color:  "#a0a0a0",
    glow:   "none",
    active: "active:text-neon-400",
  },
  outline: {
    base:   "bg-transparent text-crt-300 border-crt-700",
    hover:  "hover:border-crt-500 hover:text-crt-100",
    border: "border-crt-700",
    color:  "#b0b0b0",
    glow:   "none",
    active: "active:border-crt-400",
  },
  terminal: {
    base:   "bg-lab-900 text-neon-500 border-neon-900",
    hover:  "hover:border-neon-700 hover:text-neon-300",
    border: "border-neon-900",
    color:  "#00ff00",
    glow:   "none",
    active: "active:bg-lab-800",
  },
};

// ---------------------------------------------------------------------------
// Size styles
// ---------------------------------------------------------------------------

const SIZE_STYLES: Record<ButtonSize, {
  padding:   string;
  text:      string;
  iconSize:  string;
  gap:       string;
  minWidth:  string;
}> = {
  xs: {
    padding:  "px-2.5 py-1",
    text:     "text-[9px]",
    iconSize: "w-3 h-3",
    gap:      "gap-1",
    minWidth: "min-w-[60px]",
  },
  sm: {
    padding:  "px-3 py-1.5",
    text:     "text-xs",
    iconSize: "w-3.5 h-3.5",
    gap:      "gap-1.5",
    minWidth: "min-w-[80px]",
  },
  md: {
    padding:  "px-4 py-2.5",
    text:     "text-sm",
    iconSize: "w-4 h-4",
    gap:      "gap-2",
    minWidth: "min-w-[100px]",
  },
  lg: {
    padding:  "px-6 py-3",
    text:     "text-base",
    iconSize: "w-4 h-4",
    gap:      "gap-2",
    minWidth: "min-w-[120px]",
  },
  xl: {
    padding:  "px-8 py-4",
    text:     "text-lg",
    iconSize: "w-5 h-5",
    gap:      "gap-3",
    minWidth: "min-w-[160px]",
  },
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const NeonButton = forwardRef<HTMLButtonElement, NeonButtonProps>(
  function NeonButton(
    {
      children,
      variant    = "neon",
      size       = "md",
      loading    = false,
      loadingText,
      leftIcon,
      rightIcon,
      fullWidth  = false,
      sound      = true,
      noGlow     = false,
      pixelFont  = false,
      disabled,
      onClick,
      className  = "",
      ...rest
    },
    ref
  ) {
    const v = VARIANT_STYLES[variant];
    const s = SIZE_STYLES[size];

    const [playClick] = useSound(SOUNDS.TERMINAL_BEEP, { volume: 0.2 });

    const handleClick = useCallback(
      (e: React.MouseEvent<HTMLButtonElement>) => {
        if (disabled || loading) return;
        if (sound) playClick();
        onClick?.(e);
      },
      [disabled, loading, sound, playClick, onClick]
    );

    const isDisabled = disabled || loading;

    return (
      <motion.button
        ref={ref}
        type="button"
        disabled={isDisabled}
        onClick={handleClick}
        className={`
          relative inline-flex items-center justify-center
          border font-mono tracking-widest
          transition-all duration-200 cursor-pointer
          select-none overflow-hidden
          ${pixelFont ? "font-pixel" : "font-mono"}
          ${s.padding}
          ${s.text}
          ${s.gap}
          ${fullWidth ? "w-full" : s.minWidth}
          ${v.base}
          ${v.hover}
          ${v.active}
          ${isDisabled
            ? "opacity-40 cursor-not-allowed pointer-events-none"
            : ""}
          ${className}
        `}
        style={{
          borderColor: v.border.replace("border-", ""),
          boxShadow:   noGlow || isDisabled ? "none" : v.glow,
        }}
        whileTap={isDisabled ? {} : { scale: 0.97 }}
        whileHover={isDisabled || noGlow ? {} : {
          boxShadow: v.glow.replace("0.3)", "0.5)").replace("0.15)", "0.3)"),
        }}
        transition={{ duration: 0.15 }}
        {...rest}
      >
        {/* Scan line shimmer on hover */}
        {!isDisabled && variant !== "ghost" && variant !== "outline" && (
          <motion.span
            className="absolute inset-0 pointer-events-none"
            style={{
              background: `linear-gradient(
                90deg,
                transparent 0%,
                ${v.color}08 50%,
                transparent 100%
              )`,
              backgroundSize: "200% 100%",
            }}
            initial={{ backgroundPosition: "200% 0" }}
            whileHover={{ backgroundPosition: "-200% 0" }}
            transition={{ duration: 0.8, ease: "linear" }}
          />
        )}

        {/* Corner decorations */}
        {variant !== "ghost" && variant !== "outline" && (
          <>
            <span
              className="absolute top-0 left-0 w-1.5 h-1.5 border-t border-l pointer-events-none"
              style={{ borderColor: v.color, opacity: 0.6 }}
            />
            <span
              className="absolute top-0 right-0 w-1.5 h-1.5 border-t border-r pointer-events-none"
              style={{ borderColor: v.color, opacity: 0.6 }}
            />
            <span
              className="absolute bottom-0 left-0 w-1.5 h-1.5 border-b border-l pointer-events-none"
              style={{ borderColor: v.color, opacity: 0.6 }}
            />
            <span
              className="absolute bottom-0 right-0 w-1.5 h-1.5 border-b border-r pointer-events-none"
              style={{ borderColor: v.color, opacity: 0.6 }}
            />
          </>
        )}

        {/* Content */}
        <span className={`relative z-10 flex items-center justify-center ${s.gap}`}>
          {/* Left icon / spinner */}
          {loading ? (
            <Loader2 className={`${s.iconSize} animate-spin shrink-0`} />
          ) : leftIcon ? (
            <span className={`${s.iconSize} shrink-0 flex items-center`}>
              {leftIcon}
            </span>
          ) : null}

          {/* Label */}
          <span className="truncate">
            {loading && loadingText ? loadingText : children}
          </span>

          {/* Right icon */}
          {!loading && rightIcon && (
            <span className={`${s.iconSize} shrink-0 flex items-center`}>
              {rightIcon}
            </span>
          )}
        </span>
      </motion.button>
    );
  }
);

// ---------------------------------------------------------------------------
// Icon-only button variant
// ---------------------------------------------------------------------------

export interface IconButtonProps extends Omit<NeonButtonProps, "children" | "fullWidth"> {
  icon:       React.ReactNode;
  "aria-label": string;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton({ icon, size = "md", className = "", ...rest }, ref) {
    const s = SIZE_STYLES[size];

    return (
      <NeonButton
        ref={ref}
        size={size}
        className={`!px-0 aspect-square ${s.minWidth.replace("min-w", "w")} ${className}`}
        leftIcon={icon}
        noGlow
        {...rest}
      >
        {""}
      </NeonButton>
    );
  }
);

// ---------------------------------------------------------------------------
// Preset convenience components
// ---------------------------------------------------------------------------

/** Primary action — green neon */
export function PrimaryButton(props: Omit<NeonButtonProps, "variant">) {
  return <NeonButton variant="neon" {...props} />;
}

/** Danger / destructive action — SERN red */
export function DangerButton(props: Omit<NeonButtonProps, "variant">) {
  return <NeonButton variant="sern" {...props} />;
}

/** Warning action — amber */
export function WarningButton(props: Omit<NeonButtonProps, "variant">) {
  return <NeonButton variant="amber" {...props} />;
}

/** Pixel-font labelled button — for headings and CTAs */
export function PixelButton(props: Omit<NeonButtonProps, "pixelFont">) {
  return <NeonButton pixelFont {...props} />;
}

/** Terminal-style command button */
export function TerminalButton(props: Omit<NeonButtonProps, "variant">) {
  return <NeonButton variant="terminal" noGlow {...props} />;
}

export default NeonButton;