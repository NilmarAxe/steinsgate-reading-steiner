// =============================================================================
// src/lib/utils.ts
// Utility Functions — Future Gadget Lab
// Class merging, date helpers, string utilities, divergence formatters,
// validation helpers, API response builders and TypeScript guards.
// El Psy Kongroo.
// =============================================================================

import { type ClassValue, clsx } from "clsx";
import { twMerge }               from "tailwind-merge";
import { nanoid }                from "nanoid";
import { formatDistanceToNow, format, parseISO } from "date-fns";

import { DIVERGENCE }            from "@/constants";
import type { ApiResponse, PaginatedResponse } from "@/types";

// =============================================================================
// 1. TAILWIND / CLASS UTILITIES
// =============================================================================

/**
 * Merges Tailwind classes safely, resolving conflicts.
 * @example cn("px-2 py-1", condition && "bg-neon-500")
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

// =============================================================================
// 2. ID GENERATION
// =============================================================================

/**
 * Generate a URL-safe unique ID.
 * @param size — length in characters (default 12)
 */
export function generateId(size = 12): string {
  return nanoid(size);
}

/**
 * Generate a D-Mail transmission ID.
 */
export function generateDMailId(): string {
  return `dmail_${nanoid(16)}`;
}

// =============================================================================
// 3. DATE & TIME UTILITIES
// =============================================================================

/**
 * Format a date string or Date as "Jul 28, 2010 14:30"
 */
export function formatDateTime(date: string | Date): string {
  const d = typeof date === "string" ? parseISO(date) : date;
  return format(d, "MMM d, yyyy HH:mm");
}

/**
 * Format a date string as "2010-07-28"
 */
export function formatDate(date: string | Date): string {
  const d = typeof date === "string" ? parseISO(date) : date;
  return format(d, "yyyy-MM-dd");
}

/**
 * Format a time string as "14:30:00"
 */
export function formatTime(date: string | Date): string {
  const d = typeof date === "string" ? parseISO(date) : date;
  return format(d, "HH:mm:ss");
}

/**
 * Relative time — "3 minutes ago", "in 2 days"
 */
export function timeAgo(date: string | Date): string {
  const d = typeof date === "string" ? parseISO(date) : date;
  return formatDistanceToNow(d, { addSuffix: true });
}

/**
 * Format milliseconds as "MM:SS" or "HH:MM:SS"
 */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours        = Math.floor(totalSeconds / 3600);
  const minutes      = Math.floor((totalSeconds % 3600) / 60);
  const seconds      = totalSeconds % 60;

  if (hours > 0) {
    return [hours, minutes, seconds]
      .map((v) => String(v).padStart(2, "0"))
      .join(":");
  }
  return [minutes, seconds]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}

/**
 * Countdown until a future date — returns seconds remaining.
 */
export function secondsUntil(date: string | Date): number {
  const d   = typeof date === "string" ? parseISO(date) : date;
  const now = Date.now();
  return Math.max(0, Math.floor((d.getTime() - now) / 1000));
}

// =============================================================================
// 4. DIVERGENCE UTILITIES
// =============================================================================

/**
 * Format a divergence value to exactly 6 decimal places.
 * @example formatDivergence(1.048596) → "1.048596"
 */
export function formatDivergence(value: number): string {
  return value.toFixed(DIVERGENCE.PRECISION);
}

/**
 * Format divergence with % symbol.
 * @example formatDivergencePercent(1.048596) → "1.048596%"
 */
export function formatDivergencePercent(value: number): string {
  return `${formatDivergence(value)}%`;
}

/**
 * Clamp a divergence value to the valid range [MIN_SHIFT, MAX].
 */
export function clampDivergence(value: number): number {
  return Math.max(DIVERGENCE.MIN_SHIFT, Math.min(DIVERGENCE.MAX, value));
}

/**
 * Check if two divergence values are within epsilon of each other.
 * Used for Steins;Gate detection.
 */
export function divergenceEquals(
  a:       number,
  b:       number,
  epsilon: number = 0.000001
): boolean {
  return Math.abs(a - b) < epsilon;
}

/**
 * Calculate how many D-Mails are needed to reach Steins;Gate
 * from the current divergence value.
 */
export function dmailsToSteinsGate(
  current:    number,
  shiftPerMail: number = DIVERGENCE.DEFAULT_SHIFT
): number {
  const distance = Math.abs(DIVERGENCE.STEINS_GATE - current);
  return Math.ceil(distance / shiftPerMail);
}

/**
 * Interpolate between two divergence values.
 * t = 0 → from, t = 1 → to
 */
export function lerpDivergence(from: number, to: number, t: number): number {
  return parseFloat((from + (to - from) * t).toFixed(DIVERGENCE.PRECISION));
}

// =============================================================================
// 5. STRING UTILITIES
// =============================================================================

/**
 * Truncate a string to maxLength with ellipsis.
 */
export function truncate(str: string, maxLength: number, suffix = "…"): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - suffix.length) + suffix;
}

/**
 * Capitalize the first letter of a string.
 */
export function capitalize(str: string): string {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

/**
 * Convert snake_case or UPPER_CASE to "Title Case".
 * @example humanize("ALPHA_ATTRACTOR") → "Alpha Attractor"
 */
export function humanize(str: string): string {
  return str
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Pad a member number to 3 digits.
 * @example padMemberNumber(4) → "004"
 */
export function padMemberNumber(num: number): string {
  return String(num).padStart(3, "0");
}

/**
 * Slugify a string for use in URLs.
 */
export function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .trim();
}

/**
 * Mask sensitive content (e.g. encrypted D-Mails).
 */
export function maskContent(
  content: string,
  visibleChars = 8,
  maskChar     = "█"
): string {
  if (content.length <= visibleChars) return content;
  return content.slice(0, visibleChars) + maskChar.repeat(Math.min(content.length - visibleChars, 24));
}

/**
 * Count words in a string.
 */
export function wordCount(str: string): number {
  return str.trim().split(/\s+/).filter(Boolean).length;
}

// =============================================================================
// 6. NUMBER UTILITIES
// =============================================================================

/**
 * Clamp a number between min and max.
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Linear interpolation between two numbers.
 */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Map a value from one range to another.
 * @example mapRange(0.5, 0, 1, 0, 100) → 50
 */
export function mapRange(
  value:    number,
  inMin:    number,
  inMax:    number,
  outMin:   number,
  outMax:   number
): number {
  return outMin + ((value - inMin) / (inMax - inMin)) * (outMax - outMin);
}

/**
 * Round to N decimal places.
 */
export function roundTo(value: number, decimals: number): number {
  return parseFloat(value.toFixed(decimals));
}

/**
 * Format a large number with K/M suffixes.
 * @example compactNumber(1048596) → "1M"
 */
export function compactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

// =============================================================================
// 7. API RESPONSE BUILDERS
// =============================================================================

/**
 * Build a successful API response envelope.
 */
export function apiSuccess<T>(
  data:    T,
  message?: string
): ApiResponse<T> {
  return { success: true, data, message };
}

/**
 * Build an error API response envelope.
 */
export function apiError(
  error:  string,
  code?:  string
): ApiResponse {
  return { success: false, error, ...(code && { message: code }) };
}

/**
 * Build a paginated response envelope.
 */
export function paginatedResponse<T>(
  data:     T[],
  total:    number,
  page:     number,
  pageSize: number
): PaginatedResponse<T> {
  const totalPages = Math.ceil(total / pageSize);
  return {
    data,
    total,
    page,
    pageSize,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}

// =============================================================================
// 8. VALIDATION HELPERS
// =============================================================================

/**
 * Validate an email address format.
 */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Validate a Lab Member nickname.
 */
export function isValidNickname(nickname: string): boolean {
  return /^[a-zA-Z0-9_\-. ]{3,32}$/.test(nickname);
}

/**
 * Validate a divergence value string.
 */
export function isValidDivergence(value: string): boolean {
  return /^\d+\.\d{6}$/.test(value);
}

/**
 * Validate a hex color string.
 */
export function isValidHexColor(color: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(color);
}

// =============================================================================
// 9. TYPESCRIPT GUARDS
// =============================================================================

/**
 * Type guard — check if a value is a non-null object.
 */
export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Type guard — check if a value is a non-empty string.
 */
export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Assert that a value is defined (not null or undefined).
 * Throws in development, silently returns false in production.
 */
export function assertDefined<T>(
  value:   T | null | undefined,
  message: string
): asserts value is T {
  if (value === null || value === undefined) {
    if (process.env.NODE_ENV === "development") {
      throw new Error(`[Assert] ${message}`);
    }
  }
}

/**
 * Exhaustive check for switch/if-else exhaustiveness.
 */
export function exhaustiveCheck(value: never): never {
  throw new Error(`[exhaustiveCheck] Unhandled value: ${String(value)}`);
}

// =============================================================================
// 10. ASYNC UTILITIES
// =============================================================================

/**
 * Delay for N milliseconds.
 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry an async function up to maxAttempts times.
 */
export async function retry<T>(
  fn:           () => Promise<T>,
  maxAttempts:  number = 3,
  delayMs:      number = 500
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < maxAttempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (i < maxAttempts - 1) await delay(delayMs * (i + 1));
    }
  }
  throw lastError;
}

/**
 * Debounce an async function.
 */
export function debounce<T extends unknown[]>(
  fn:      (...args: T) => void,
  waitMs:  number
): (...args: T) => void {
  let timer: NodeJS.Timeout | null = null;
  return (...args: T) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), waitMs);
  };
}

/**
 * Throttle a function to fire at most once per intervalMs.
 */
export function throttle<T extends unknown[]>(
  fn:         (...args: T) => void,
  intervalMs: number
): (...args: T) => void {
  let lastRun = 0;
  return (...args: T) => {
    const now = Date.now();
    if (now - lastRun >= intervalMs) {
      lastRun = now;
      fn(...args);
    }
  };
}

// =============================================================================
// 11. BROWSER UTILITIES
// =============================================================================

/**
 * Copy text to the clipboard. Returns true on success.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for older browsers
    try {
      const el = document.createElement("textarea");
      el.value = text;
      el.style.position = "fixed";
      el.style.opacity  = "0";
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Download a string as a file.
 */
export function downloadAsFile(
  content:  string,
  filename: string,
  mimeType: string = "text/plain"
): void {
  const blob = new Blob([content], { type: mimeType });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Check if the current environment is a browser.
 */
export function isBrowser(): boolean {
  return typeof window !== "undefined";
}

/**
 * Check if the user prefers reduced motion.
 */
export function prefersReducedMotion(): boolean {
  if (!isBrowser()) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}