"use client";

// =============================================================================
// src/app/auth/page.tsx
// Authentication Page — Future Gadget Lab Access Terminal
// Login and registration for Lab Members.
// El Psy Kongroo.
// =============================================================================

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn, useSession }        from "next-auth/react";
import { motion, AnimatePresence }   from "framer-motion";
import { useForm }                   from "react-hook-form";
import { zodResolver }               from "@hookform/resolvers/zod";
import { z }                         from "zod";
import { Eye, EyeOff, Loader2, AlertTriangle, CheckCircle } from "lucide-react";

import { ROUTES, CANON_LAB_MEMBERS, REGEX, APP } from "@/constants";

// ---------------------------------------------------------------------------
// Validation schemas
// ---------------------------------------------------------------------------

const loginSchema = z.object({
  email:    z.string().email("Invalid email format"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const registerSchema = z.object({
  email:        z.string().email("Invalid email format"),
  password:     z.string().min(8, "Password must be at least 8 characters"),
  confirmPassword: z.string(),
  nickname:     z
    .string()
    .min(3, "Nickname must be at least 3 characters")
    .max(32, "Nickname must be at most 32 characters")
    .regex(REGEX.NICKNAME, "Only letters, numbers, spaces, - _ . allowed"),
  memberNumber: z
    .number({ invalid_type_error: "Select a member number" })
    .min(1)
    .max(99),
  catchphrase:  z.string().max(80).optional(),
}).refine((d) => d.password === d.confirmPassword, {
  message: "Passwords do not match",
  path:    ["confirmPassword"],
});

type LoginForm    = z.infer<typeof loginSchema>;
type RegisterForm = z.infer<typeof registerSchema>;

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------
type AuthTab = "login" | "register";

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function AuthContent() {
  const router                  = useRouter();
  const searchParams            = useSearchParams();
  const { status } = useSession();

  const [tab, setTab]           = useState<AuthTab>("login");
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  // -------------------------------------------------------------------------
  // Redirect if already authenticated
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (status === "authenticated") {
      router.replace(ROUTES.LAB);
    }
  }, [status, router]);

  // -------------------------------------------------------------------------
  // Show error from NextAuth redirect (e.g. ?error=CredentialsSignin)
  // -------------------------------------------------------------------------
  useEffect(() => {
    const error = searchParams.get("error");
    if (error) {
      setFeedback({
        type:    "error",
        message: error === "CredentialsSignin"
          ? "Invalid credentials — Access denied by SERN."
          : `Authentication error: ${error}`,
      });
    }
  }, [searchParams]);

  // -------------------------------------------------------------------------
  // Login form
  // -------------------------------------------------------------------------
  const loginForm = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onLogin = async (data: LoginForm) => {
    setIsSubmitting(true);
    setFeedback(null);

    try {
      const result = await signIn("credentials", {
        email:    data.email,
        password: data.password,
        redirect: false,
      });

      if (result?.error) {
        setFeedback({ type: "error", message: result.error });
      } else if (result?.ok) {
        setFeedback({ type: "success", message: "Identity confirmed. Entering the Lab..." });
        setTimeout(() => router.push(ROUTES.LAB), 1000);
      }
    } catch {
      setFeedback({ type: "error", message: "Temporal anomaly detected. Try again." });
    } finally {
      setIsSubmitting(false);
    }
  };

  // -------------------------------------------------------------------------
  // Register form
  // -------------------------------------------------------------------------
  const registerForm = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email:        "",
      password:     "",
      confirmPassword: "",
      nickname:     "",
      memberNumber: undefined,
      catchphrase:  "",
    },
  });

  const onRegister = async (data: RegisterForm) => {
    setIsSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/auth/register", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          email:        data.email,
          password:     data.password,
          nickname:     data.nickname,
          memberNumber: data.memberNumber,
          catchphrase:  data.catchphrase,
        }),
      });

      const body = await res.json() as { error?: string };

      if (!res.ok) {
        setFeedback({ type: "error", message: body.error ?? "Registration failed." });
        return;
      }

      // Auto sign-in after register
      const signInResult = await signIn("credentials", {
        email:    data.email,
        password: data.password,
        redirect: false,
      });

      if (signInResult?.ok) {
        setFeedback({ type: "success", message: `Welcome to the Lab, ${data.nickname}. El Psy Kongroo.` });
        setTimeout(() => router.push(ROUTES.LAB), 1200);
      }
    } catch {
      setFeedback({ type: "error", message: "Temporal paradox during registration. Try again." });
    } finally {
      setIsSubmitting(false);
    }
  };

  // -------------------------------------------------------------------------
  // Loading guard
  // -------------------------------------------------------------------------
  if (status === "loading" || status === "authenticated") {
    return (
      <div className="min-h-screen bg-lab-800 flex items-center justify-center">
        <p className="font-mono text-neon-500 animate-pulse">
          Reading Steiner...
        </p>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <main className="min-h-screen bg-lab-800 bg-neon-grid flex flex-col items-center justify-center px-4 py-12">

      {/* Header */}
      <motion.div
        className="text-center mb-8 space-y-2"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y:   0 }}
        transition={{ duration: 0.5 }}
      >
        <p className="font-pixel text-[10px] text-neon-700 tracking-[0.4em]">
          {APP.CODENAME}
        </p>
        <h1 className="font-pixel text-lg text-neon-500 text-glow-green">
          ACCESS TERMINAL
        </h1>
        <p className="font-mono text-sm text-crt-500">
          Identify yourself, Lab Member.
        </p>
      </motion.div>

      {/* Card */}
      <motion.div
        className="w-full max-w-md"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1  }}
        transition={{ duration: 0.4, delay: 0.15 }}
      >
        <div className="lab-card p-8 space-y-6">

          {/* Tabs */}
          <div className="flex border-b border-neon-900">
            {(["login", "register"] as AuthTab[]).map((t) => (
              <button
                key={t}
                onClick={() => { setTab(t); setFeedback(null); }}
                className={`
                  flex-1 py-2 font-pixel text-[10px] tracking-widest transition-all duration-200
                  ${tab === t
                    ? "text-neon-500 border-b-2 border-neon-500 text-glow-green -mb-px"
                    : "text-crt-600 hover:text-crt-400"}
                `}
              >
                {t === "login" ? "[ LOGIN ]" : "[ REGISTER ]"}
              </button>
            ))}
          </div>

          {/* Feedback */}
          <AnimatePresence mode="wait">
            {feedback && (
              <motion.div
                key={feedback.message}
                className={`
                  flex items-start gap-3 p-3 border font-mono text-sm
                  ${feedback.type === "error"
                    ? "border-sern-500/40 bg-sern-950/30 text-sern-400"
                    : "border-neon-700/40 bg-neon-950/20 text-neon-400"}
                `}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y:   0 }}
                exit={{    opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
              >
                {feedback.type === "error"
                  ? <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  : <CheckCircle  className="w-4 h-4 mt-0.5 shrink-0" />
                }
                <span>{feedback.message}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ----------------------------------------------------------------
              LOGIN FORM
              ---------------------------------------------------------------- */}
          <AnimatePresence mode="wait">
            {tab === "login" && (
              <motion.form
                key="login"
                onSubmit={loginForm.handleSubmit(onLogin)}
                className="space-y-5"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x:   0 }}
                exit={{    opacity: 0, x:  10 }}
                transition={{ duration: 0.2 }}
              >
                <Field
                  label="EMAIL"
                  error={loginForm.formState.errors.email?.message}
                >
                  <input
                    {...loginForm.register("email")}
                    type="email"
                    autoComplete="email"
                    placeholder="okabe@futuregadgetlab.jp"
                    className="input-lab w-full"
                    disabled={isSubmitting}
                  />
                </Field>

                <Field
                  label="PASSWORD"
                  error={loginForm.formState.errors.password?.message}
                >
                  <div className="relative">
                    <input
                      {...loginForm.register("password")}
                      type={showPass ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      className="input-lab w-full pr-10"
                      disabled={isSubmitting}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-crt-600 hover:text-neon-500 transition-colors"
                      tabIndex={-1}
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </Field>

                <SubmitButton loading={isSubmitting} label="AUTHENTICATE" />
              </motion.form>
            )}

            {/* ---------------------------------------------------------------
                REGISTER FORM
                --------------------------------------------------------------- */}
            {tab === "register" && (
              <motion.form
                key="register"
                onSubmit={registerForm.handleSubmit(onRegister)}
                className="space-y-4"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x:  0 }}
                exit={{    opacity: 0, x: -10 }}
                transition={{ duration: 0.2 }}
              >
                <Field
                  label="EMAIL"
                  error={registerForm.formState.errors.email?.message}
                >
                  <input
                    {...registerForm.register("email")}
                    type="email"
                    autoComplete="email"
                    placeholder="your@email.com"
                    className="input-lab w-full"
                    disabled={isSubmitting}
                  />
                </Field>

                <Field
                  label="NICKNAME"
                  error={registerForm.formState.errors.nickname?.message}
                >
                  <input
                    {...registerForm.register("nickname")}
                    type="text"
                    placeholder="Hououin Kyouma"
                    className="input-lab w-full"
                    disabled={isSubmitting}
                    maxLength={32}
                  />
                </Field>

                {/* Member Number */}
                <Field
                  label="LAB MEMBER NUMBER"
                  error={registerForm.formState.errors.memberNumber?.message}
                >
                  <select
                    {...registerForm.register("memberNumber", { valueAsNumber: true })}
                    className="input-lab w-full"
                    disabled={isSubmitting}
                  >
                    <option value="">-- Select your number --</option>
                    {Array.from({ length: 92 }, (_, i) => i + 9).map((n) => {
                      const canon = CANON_LAB_MEMBERS.find((m) => m.memberNumber === n);
                      return (
                        <option key={n} value={n} disabled={!!canon}>
                          #{String(n).padStart(3, "0")}
                          {canon ? ` — ${canon.nickname} (taken)` : ""}
                        </option>
                      );
                    })}
                  </select>
                  <p className="text-xs text-crt-600 mt-1">
                    Numbers 001–008 are reserved for canon Lab Members.
                  </p>
                </Field>

                {/* Catchphrase */}
                <Field
                  label="CATCHPHRASE (optional)"
                  error={registerForm.formState.errors.catchphrase?.message}
                >
                  <input
                    {...registerForm.register("catchphrase")}
                    type="text"
                    placeholder="El Psy Kongroo"
                    className="input-lab w-full"
                    disabled={isSubmitting}
                    maxLength={80}
                  />
                </Field>

                <Field
                  label="PASSWORD"
                  error={registerForm.formState.errors.password?.message}
                >
                  <div className="relative">
                    <input
                      {...registerForm.register("password")}
                      type={showPass ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="••••••••"
                      className="input-lab w-full pr-10"
                      disabled={isSubmitting}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-crt-600 hover:text-neon-500 transition-colors"
                      tabIndex={-1}
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </Field>

                <Field
                  label="CONFIRM PASSWORD"
                  error={registerForm.formState.errors.confirmPassword?.message}
                >
                  <div className="relative">
                    <input
                      {...registerForm.register("confirmPassword")}
                      type={showConfirm ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="••••••••"
                      className="input-lab w-full pr-10"
                      disabled={isSubmitting}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-crt-600 hover:text-neon-500 transition-colors"
                      tabIndex={-1}
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </Field>

                <SubmitButton loading={isSubmitting} label="JOIN THE LAB" />
              </motion.form>
            )}
          </AnimatePresence>

          {/* Back to home */}
          <div className="text-center pt-2">
            <button
              onClick={() => router.push(ROUTES.HOME)}
              className="font-mono text-xs text-crt-700 hover:text-crt-400 transition-colors"
            >
              ← Back to world line selection
            </button>
          </div>
        </div>
      </motion.div>

      {/* Footer */}
      <motion.p
        className="mt-8 font-pixel text-[9px] text-neon-900 tracking-[0.4em]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
      >
        EL PSY KONGROO
      </motion.p>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function Field({
  label,
  error,
  children,
}: {
  label:    string;
  error?:   string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block font-pixel text-[9px] text-neon-600 tracking-widest">
        {label}
      </label>
      {children}
      <AnimatePresence>
        {error && (
          <motion.p
            className="font-mono text-xs text-sern-400 flex items-center gap-1"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{    opacity: 0, height: 0 }}
          >
            <AlertTriangle className="w-3 h-3" />
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function SubmitButton({ loading, label }: { loading: boolean; label: string }) {
  return (
    <motion.button
      type="submit"
      disabled={loading}
      className="
        w-full py-3 mt-2
        font-pixel text-[10px] tracking-widest
        border border-neon-500 text-neon-500 bg-transparent
        hover:bg-neon-500 hover:text-lab-900
        disabled:opacity-40 disabled:cursor-not-allowed
        transition-all duration-200
        flex items-center justify-center gap-2
      "
      style={{ boxShadow: loading ? "none" : "0 0 10px rgba(0,255,0,0.2)" }}
      whileTap={loading ? {} : { scale: 0.98 }}
    >
      {loading && <Loader2 className="w-3 h-3 animate-spin" />}
      {loading ? "TRANSMITTING..." : label}
    </motion.button>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={null}>
      <AuthContent />
    </Suspense>
  );
}