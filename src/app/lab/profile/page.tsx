"use client";

// =============================================================================
// src/app/profile/page.tsx
// Lab Member Profile — Identity & Achievements
// Stats, achievements, D-Mail history, divergence XP and profile editing.
// El Psy Kongroo.
// =============================================================================

import { useEffect, useState, useCallback } from "react";
import { useSession }                        from "next-auth/react";
import { motion, AnimatePresence }           from "framer-motion";
import { useForm }                           from "react-hook-form";
import { zodResolver }                       from "@hookform/resolvers/zod";
import { z }                                 from "zod";
import {
  User,
  Star,
  Mail,
  GitBranch,
  Activity,
  Edit3,
  Save,
  X,
  Lock,
  CheckCircle,
  Eye,
  Loader2,
  AlertTriangle,
}                                            from "lucide-react";

import { DIVERGENCE, REGEX }                 from "@/constants";
import { getDivergenceColor }                from "@/constants";
import type {
  LabMemberProfile,
  MemberAchievement,
  DMailSummary,
  AchievementCategory,
}                                            from "@/types";

// ---------------------------------------------------------------------------
// Edit schema
// ---------------------------------------------------------------------------

const editSchema = z.object({
  nickname:   z.string().min(3).max(32).regex(REGEX.NICKNAME, "Invalid characters"),
  title:      z.string().min(2).max(60),
  bio:        z.string().max(300).optional(),
  catchphrase:z.string().max(80).optional(),
});

type EditForm = z.infer<typeof editSchema>;

// ---------------------------------------------------------------------------
// Category colors
// ---------------------------------------------------------------------------

const CATEGORY_COLORS: Record<AchievementCategory, string> = {
  DMAIL:       "#00ff00",
  WORLDLINE:   "#3b82f6",
  SOCIAL:      "#ffcc00",
  EXPLORATION: "#a855f7",
  TEMPORAL:    "#f97316",
  LEGEND:      "#c8102e",
};

const CATEGORY_LABELS: Record<AchievementCategory, string> = {
  DMAIL:       "D-Mail",
  WORLDLINE:   "World Line",
  SOCIAL:      "Social",
  EXPLORATION: "Exploration",
  TEMPORAL:    "Temporal",
  LEGEND:      "Legend",
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ProfilePage() {
  const { data: session, update } = useSession();
  const memberId = session?.user.memberId;

  const [profile, setProfile]               = useState<LabMemberProfile | null>(null);
  const [achievements, setAchievements]     = useState<MemberAchievement[]>([]);
  const [recentDMails, setRecentDMails]     = useState<DMailSummary[]>([]);
  const [currentDiv, setCurrentDiv]         = useState<number>(DIVERGENCE.INITIAL);
  const [loading, setLoading]               = useState(true);
  const [editing, setEditing]               = useState(false);
  const [saving, setSaving]                 = useState(false);
  const [feedback, setFeedback]             = useState<{ type: "error" | "success"; message: string } | null>(null);
  const [activeTab, setActiveTab]           = useState<"stats" | "achievements" | "dmails">("stats");
  const [filterCategory, setFilterCategory] = useState<AchievementCategory | "ALL">("ALL");

  // -------------------------------------------------------------------------
  // Form
  // -------------------------------------------------------------------------

  const form = useForm<EditForm>({
    resolver: zodResolver(editSchema),
  });

  // -------------------------------------------------------------------------
  // Fetch data
  // -------------------------------------------------------------------------

  const fetchProfile = useCallback(async () => {
    if (!memberId) return;
    try {
      const [profileRes, achRes, dmailRes, divRes] = await Promise.all([
        fetch(`/api/members/${memberId}`),
        fetch(`/api/members/${memberId}/achievements`),
        fetch("/api/dmail?pageSize=10&sort=desc"),
        fetch("/api/divergence"),
      ]);

      const [profileData, achData, dmailData, divData] = await Promise.all([
        profileRes.ok ? profileRes.json() : null,
        achRes.ok     ? achRes.json()     : null,
        dmailRes.ok   ? dmailRes.json()   : null,
        divRes.ok     ? divRes.json()     : null,
      ]) as [
        { data: LabMemberProfile }             | null,
        { data: MemberAchievement[] }          | null,
        { data: { data: DMailSummary[] } }     | null,
        { data: { value: number } }            | null,
      ];

      if (profileData) {
        setProfile(profileData.data);
        form.reset({
          nickname:    profileData.data.nickname,
          title:       profileData.data.title,
          bio:         profileData.data.bio    ?? "",
          catchphrase: profileData.data.catchphrase ?? "",
        });
      }
      if (achData)   setAchievements(achData.data);
      if (dmailData) setRecentDMails(dmailData.data.data);
      if (divData)   setCurrentDiv(divData.data.value);
    } catch (err) {
      console.error("[Profile] Fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, [memberId, form]);

  useEffect(() => { void fetchProfile(); }, [fetchProfile]);

  // -------------------------------------------------------------------------
  // Save profile
  // -------------------------------------------------------------------------

  const onSave = async (data: EditForm) => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/members/${memberId}`, {
        method:  "PATCH",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify(data),
      });

      const body = await res.json() as { error?: string; data?: LabMemberProfile };

      if (!res.ok) {
        setFeedback({ type: "error", message: body.error ?? "Update failed." });
        return;
      }

      setProfile(body.data!);
      setEditing(false);
      setFeedback({ type: "success", message: "Profile updated. El Psy Kongroo." });

      // Update session
      await update({ nickname: data.nickname, title: data.title });
    } catch {
      setFeedback({ type: "error", message: "Temporal anomaly during save." });
    } finally {
      setSaving(false);
    }
  };

  // -------------------------------------------------------------------------
  // Derived
  // -------------------------------------------------------------------------

  const divColor      = getDivergenceColor(currentDiv);
  const totalPoints   = achievements.reduce((acc, a) => acc + a.achievement.points, 0);
  const xpProgress    = Math.min(((profile?.divergenceExperience ?? 0) % 1000) / 10, 100);
  const xpLevel       = Math.floor((profile?.divergenceExperience ?? 0) / 1000);

  // The API may send the registration date as `joinedAt` or `createdAt`
  const rawProfile    = profile as unknown as { joinedAt?: string; createdAt?: string } | null;
  const joinedRaw     = rawProfile?.joinedAt ?? rawProfile?.createdAt;
  const joinedDate    = joinedRaw ? new Date(joinedRaw) : null;
  const joinedLabel   = joinedDate && !Number.isNaN(joinedDate.getTime())
    ? joinedDate.toLocaleDateString("en-US", {
        year: "numeric", month: "long", day: "numeric",
      })
    : "an unknown date";

  const filteredAchievements = filterCategory === "ALL"
    ? achievements
    : achievements.filter((a) => a.achievement.category === filterCategory);

  // -------------------------------------------------------------------------
  // Loading skeleton
  // -------------------------------------------------------------------------

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 animate-pulse">
        <div className="h-32 bg-neon-950/20 border border-neon-900/20" />
        <div className="h-48 bg-neon-950/20 border border-neon-900/20" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-4xl mx-auto flex flex-col items-center py-20 gap-4">
        <User className="w-12 h-12 text-neon-900" />
        <p className="font-mono text-sm text-crt-600">Lab Member profile not found.</p>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="max-w-4xl mx-auto space-y-6">

      {/* ------------------------------------------------------------------ */}
      {/* Profile card                                                        */}
      {/* ------------------------------------------------------------------ */}
      <motion.div
        className="lab-card p-6"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y:  0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="flex flex-col sm:flex-row gap-5">

          {/* Avatar / member number */}
          <div className="flex flex-col items-center gap-2 shrink-0">
            <div
              className="w-20 h-20 border-2 flex items-center justify-center bg-lab-800"
              style={{ borderColor: divColor, boxShadow: `0 0 16px ${divColor}33` }}
            >
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.nickname}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span
                  className="font-pixel text-2xl"
                  style={{ color: divColor }}
                >
                  {String(profile.memberNumber).padStart(3, "0")}
                </span>
              )}
            </div>
            <span className="member-badge">
              LAB #{String(profile.memberNumber).padStart(3, "0")}
            </span>
            <span
              className="font-mono text-[9px] tracking-widest px-2 py-0.5 border"
              style={{ color: divColor, borderColor: `${divColor}44` }}
            >
              {profile.role}
            </span>
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0 space-y-3">
            {editing ? (
              // Edit form
              <form onSubmit={form.handleSubmit(onSave)} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-pixel text-[9px] text-neon-700 tracking-widest mb-1">
                      NICKNAME
                    </label>
                    <input {...form.register("nickname")} className="input-lab w-full" />
                    {form.formState.errors.nickname && (
                      <p className="font-mono text-xs text-sern-400 mt-1">
                        {form.formState.errors.nickname.message}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block font-pixel text-[9px] text-neon-700 tracking-widest mb-1">
                      TITLE
                    </label>
                    <input {...form.register("title")} className="input-lab w-full" />
                    {form.formState.errors.title && (
                      <p className="font-mono text-xs text-sern-400 mt-1">
                        {form.formState.errors.title.message}
                      </p>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block font-pixel text-[9px] text-neon-700 tracking-widest mb-1">
                    CATCHPHRASE
                  </label>
                  <input
                    {...form.register("catchphrase")}
                    placeholder="El Psy Kongroo"
                    className="input-lab w-full"
                  />
                </div>
                <div>
                  <label className="block font-pixel text-[9px] text-neon-700 tracking-widest mb-1">
                    BIO
                  </label>
                  <textarea
                    {...form.register("bio")}
                    rows={3}
                    maxLength={300}
                    className="input-lab w-full resize-none"
                    placeholder="Future Gadget Lab associate. Mad scientist in training."
                  />
                </div>
                <div className="flex gap-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center gap-2 px-4 py-2 border border-neon-600/50
                      text-neon-500 font-mono text-xs hover:bg-neon-500 hover:text-lab-900
                      disabled:opacity-40 transition-all"
                  >
                    {saving
                      ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      : <Save    className="w-3.5 h-3.5" />
                    }
                    {saving ? "SAVING..." : "SAVE"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setEditing(false); form.reset(); }}
                    className="flex items-center gap-2 px-4 py-2 border border-crt-800
                      text-crt-600 font-mono text-xs hover:border-crt-600 transition-all"
                  >
                    <X className="w-3.5 h-3.5" /> CANCEL
                  </button>
                </div>
              </form>
            ) : (
              // Display mode
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h1 className="font-pixel text-lg text-neon-500 text-glow-green leading-tight">
                      {profile.nickname}
                    </h1>
                    <p className="font-mono text-sm text-crt-400 mt-0.5">{profile.title}</p>
                  </div>
                  <button
                    onClick={() => setEditing(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 border border-crt-800
                      text-crt-600 font-mono text-xs hover:border-neon-900 hover:text-neon-600
                      transition-all shrink-0"
                  >
                    <Edit3 className="w-3 h-3" /> EDIT
                  </button>
                </div>

                {profile.catchphrase && (
                  <p className="font-mono text-sm text-amber-500 italic">
                    "{profile.catchphrase}"
                  </p>
                )}

                {profile.bio && (
                  <p className="font-mono text-xs text-crt-500 leading-relaxed">
                    {profile.bio}
                  </p>
                )}

                <p className="font-mono text-[10px] text-crt-700">
                  Lab Member since {joinedLabel}
                </p>
              </>
            )}
          </div>
        </div>

        {/* Feedback */}
        <AnimatePresence>
          {feedback && (
            <motion.div
              className={`flex items-center gap-2 mt-4 p-3 border font-mono text-sm
                ${feedback.type === "error"
                  ? "border-sern-500/40 text-sern-400"
                  : "border-neon-700/40 text-neon-400"}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{    opacity: 0 }}
            >
              {feedback.type === "error"
                ? <AlertTriangle className="w-4 h-4 shrink-0" />
                : <CheckCircle   className="w-4 h-4 shrink-0" />
              }
              {feedback.message}
            </motion.div>
          )}
        </AnimatePresence>

        {/* XP bar */}
        <div className="mt-5 pt-4 border-t border-neon-900/30 space-y-1.5">
          <div className="flex items-center justify-between">
            <p className="font-pixel text-[9px] text-neon-700 tracking-widest">
              DIVERGENCE XP — LEVEL {xpLevel}
            </p>
            <p className="font-mono text-xs text-crt-600">
              {(profile.divergenceExperience ?? 0).toFixed(2)} / {(xpLevel + 1) * 1000}
            </p>
          </div>
          <div className="h-2 bg-lab-700 border border-neon-900/30 overflow-hidden">
            <motion.div
              className="h-full bg-neon-500"
              style={{ boxShadow: "0 0 8px #00ff0066" }}
              initial={{ width: 0 }}
              animate={{ width: `${xpProgress}%` }}
              transition={{ duration: 0.8, ease: "easeOut" }}
            />
          </div>
          <p className="font-mono text-[10px] text-crt-700">
            {totalPoints} achievement points · {achievements.length} achievements unlocked
          </p>
        </div>
      </motion.div>

      {/* ------------------------------------------------------------------ */}
      {/* Tabs                                                                */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex border-b border-neon-900/50">
        {([
          { key: "stats",        label: "STATS",        icon: <Activity className="w-3 h-3" /> },
          { key: "achievements", label: "ACHIEVEMENTS", icon: <Star     className="w-3 h-3" /> },
          { key: "dmails",       label: "D-MAILS",      icon: <Mail     className="w-3 h-3" /> },
        ] as { key: typeof activeTab; label: string; icon: React.ReactNode }[]).map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={`
              px-5 py-2.5 font-pixel text-[9px] tracking-widest transition-all duration-200
              flex items-center gap-2
              ${activeTab === t.key
                ? "text-neon-500 border-b-2 border-neon-500 -mb-px"
                : "text-crt-600 hover:text-crt-400"}
            `}
          >
            {t.icon}{t.label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">

        {/* ---------------------------------------------------------------- */}
        {/* Stats tab                                                         */}
        {/* ---------------------------------------------------------------- */}
        {activeTab === "stats" && (
          <motion.div
            key="stats"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{    opacity: 0 }}
            className="grid grid-cols-2 sm:grid-cols-3 gap-4"
          >
            {[
              { label: "D-Mails Sent",      value: (profile.dMailsSent ?? 0),           icon: <Mail      className="w-4 h-4" />, color: "#00ff00" },
              { label: "D-Mails Received",  value: (profile.dMailsReceived ?? 0),       icon: <Mail      className="w-4 h-4" />, color: "#3b82f6" },
              { label: "World Lines",        value: (profile.worldLinesVisited ?? 0),    icon: <GitBranch className="w-4 h-4" />, color: "#3b82f6" },
              { label: "Reading Steiners",  value: (profile.readingSteinerCount ?? 0),  icon: <Eye       className="w-4 h-4" />, color: "#ffcc00" },
              { label: "Divergence XP",     value: (profile.divergenceExperience ?? 0).toFixed(2), icon: <Activity className="w-4 h-4" />, color: divColor },
              { label: "Achievements",      value: achievements.length,          icon: <Star      className="w-4 h-4" />, color: "#c8102e" },
            ].map((stat) => (
              <div
                key={stat.label}
                className="lab-card p-4"
                style={{ borderColor: `${stat.color}22` }}
              >
                <div className="flex items-center gap-2 mb-2" style={{ color: stat.color }}>
                  {stat.icon}
                </div>
                <p className="font-diverge text-2xl tabular-nums" style={{ color: stat.color }}>
                  {stat.value}
                </p>
                <p className="font-mono text-[10px] text-crt-600 tracking-widest mt-1">
                  {stat.label.toUpperCase()}
                </p>
              </div>
            ))}
          </motion.div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Achievements tab                                                  */}
        {/* ---------------------------------------------------------------- */}
        {activeTab === "achievements" && (
          <motion.div
            key="achievements"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{    opacity: 0 }}
            className="space-y-4"
          >
            {/* Category filter */}
            <div className="flex flex-wrap gap-2">
              {(["ALL", "DMAIL", "WORLDLINE", "SOCIAL", "EXPLORATION", "TEMPORAL", "LEGEND"] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setFilterCategory(cat)}
                  className="px-3 py-1 font-mono text-[10px] border transition-all duration-150"
                  style={{
                    borderColor: filterCategory === cat
                      ? (cat === "ALL" ? "#00ff0066" : `${CATEGORY_COLORS[cat as AchievementCategory]}66`)
                      : "#1a1a1a",
                    color: filterCategory === cat
                      ? (cat === "ALL" ? "#00ff00" : CATEGORY_COLORS[cat as AchievementCategory])
                      : "#555",
                  }}
                >
                  {cat === "ALL" ? "ALL" : CATEGORY_LABELS[cat as AchievementCategory]}
                </button>
              ))}
            </div>

            {/* Grid */}
            {filteredAchievements.length === 0 ? (
              <div className="flex flex-col items-center py-12 gap-3">
                <Lock className="w-8 h-8 text-neon-900" />
                <p className="font-mono text-sm text-crt-600">
                  No achievements unlocked in this category.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredAchievements.map((ma, i) => {
                  const cat   = ma.achievement.category;
                  const color = CATEGORY_COLORS[cat];
                  return (
                    <motion.div
                      key={ma.id}
                      className="flex items-start gap-4 p-4 border"
                      style={{ borderColor: `${color}33`, background: `${color}05` }}
                      initial={{ opacity: 0, scale: 0.97 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: i * 0.04 }}
                    >
                      <div
                        className="w-10 h-10 border flex items-center justify-center shrink-0 text-lg"
                        style={{ borderColor: `${color}44`, color }}
                      >
                        {ma.achievement.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <p className="font-mono text-sm" style={{ color }}>
                            {ma.achievement.title}
                          </p>
                          {ma.achievement.isLegacy && (
                            <span className="font-pixel text-[8px] text-amber-600 border border-amber-900/50 px-1">
                              CANON
                            </span>
                          )}
                          {ma.achievement.isSecret && (
                            <span className="font-pixel text-[8px] text-sern-600 border border-sern-900/50 px-1">
                              SECRET
                            </span>
                          )}
                        </div>
                        <p className="font-mono text-xs text-crt-600 leading-relaxed">
                          {ma.achievement.description}
                        </p>
                        <div className="flex items-center justify-between mt-2">
                          <span
                            className="font-pixel text-[8px] tracking-widest px-1.5 py-0.5 border"
                            style={{ color, borderColor: `${color}44` }}
                          >
                            {CATEGORY_LABELS[cat]}
                          </span>
                          <span className="font-mono text-[10px] text-crt-700">
                            +{ma.achievement.points} XP · {new Date(ma.unlockedAt).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* D-Mails tab                                                       */}
        {/* ---------------------------------------------------------------- */}
        {activeTab === "dmails" && (
          <motion.div
            key="dmails"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{    opacity: 0 }}
            className="space-y-2"
          >
            {recentDMails.length === 0 ? (
              <div className="flex flex-col items-center py-12 gap-3">
                <Mail className="w-8 h-8 text-neon-900" />
                <p className="font-mono text-sm text-crt-600">
                  No D-Mails in this timeline.
                </p>
              </div>
            ) : (
              recentDMails.map((dmail) => {
                const statusColors: Record<string, string> = {
                  PENDING:  "#ffcc00",
                  SENT:     "#00ff00",
                  RECEIVED: "#3b82f6",
                  FAILED:   "#c8102e",
                  RECALLED: "#555555",
                };
                const color = statusColors[dmail.status] ?? "#555";
                return (
                  <div
                    key={dmail.id}
                    className="flex items-center gap-4 p-3 border border-neon-900/20
                      hover:border-neon-800/40 transition-colors"
                  >
                    <span
                      className="font-mono text-[9px] tracking-widest px-2 py-1 border shrink-0"
                      style={{ color, borderColor: `${color}44` }}
                    >
                      {dmail.status}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="font-mono text-sm text-neon-500 truncate">
                        {dmail.subject}
                      </p>
                      <p className="font-mono text-[10px] text-crt-600">
                        {dmail.sender.nickname}
                        {dmail.recipient && ` → ${dmail.recipient.nickname}`}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-[10px] text-crt-700">
                        {dmail.sentAt
                          ? new Date(dmail.sentAt).toLocaleDateString()
                          : "Pending"}
                      </p>
                      <p className="font-mono text-[10px]" style={{ color }}>
                        +{dmail.divergenceShift.toFixed(6)}%
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}