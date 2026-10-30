"use client";

// =============================================================================
// src/hooks/useDMail.ts
// useDMail — D-Mail Operations Hook
// Manages inbox, sent items, pagination, real-time notifications,
// optimistic updates, recall and divergence tracking per D-Mail.
// El Psy Kongroo.
// =============================================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession }                               from "next-auth/react";
import { useSound }                                 from "use-sound";

import { getSocket, connectSocket }                 from "@/lib/socket";
import type { DMailNotificationPayload }            from "@/lib/socket";
import { DIVERGENCE, PAGINATION, RATE_LIMITS, SOUNDS } from "@/constants";
import type {
  DMail,
  DMailFilters,
  DMailStatus,
  PaginatedResponse,
  SendDMailInput,
}                                                   from "@/types";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type DMailBox = "inbox" | "sent" | "all";

export interface UseDMailOptions {
  /** Which mailbox to load on mount */
  defaultBox?:      DMailBox;
  /** Auto-load on mount (default: true) */
  autoLoad?:        boolean;
  /** Page size (default: 20) */
  pageSize?:        number;
  /** Subscribe to real-time D-Mail notifications */
  liveUpdates?:     boolean;
  /** Called when a new D-Mail is received */
  onReceived?:      (payload: DMailNotificationPayload) => void;
  /** Called when a D-Mail is sent successfully */
  onSent?:          (dmail: DMail) => void;
  /** Called when a D-Mail is recalled */
  onRecalled?:      (dmailId: string) => void;
}

export interface SendDMailOptions extends SendDMailInput {
  /** Optimistically add to sent list before API confirms */
  optimistic?: boolean;
}

export interface UseDMailReturn {
  // --- Data ---
  inbox:          DMail[];
  sent:           DMail[];
  /** Active mailbox contents */
  active:         DMail[];
  /** Current active box */
  activeBox:      DMailBox;
  /** Pagination metadata for active box */
  pagination:     Omit<PaginatedResponse<DMail>, "data"> | null;

  // --- Loading states ---
  loading:        boolean;
  sending:        boolean;
  recalling:      string | null; // dmailId being recalled

  // --- Error ---
  error:          string | null;

  // --- Rate limiting ---
  rateLimitRemaining: number;
  rateLimitReset:     number | null; // Unix timestamp

  // --- Actions ---
  /** Switch active mailbox */
  setActiveBox:   (box: DMailBox) => void;
  /** Load / reload the active mailbox */
  loadMailbox:    (box?: DMailBox, page?: number) => Promise<void>;
  /** Go to next page */
  nextPage:       () => Promise<void>;
  /** Go to previous page */
  prevPage:       () => Promise<void>;
  /** Send a new D-Mail */
  send:           (input: SendDMailOptions) => Promise<DMail | null>;
  /** Recall a sent D-Mail */
  recall:         (dmailId: string) => Promise<boolean>;
  /** Get a single D-Mail by ID */
  getById:        (dmailId: string) => Promise<DMail | null>;
  /** Filter the active mailbox */
  filter:         (filters: DMailFilters) => Promise<void>;
  /** Clear errors */
  clearError:     () => void;
  /** Refresh inbox */
  refreshInbox:   () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useDMail(options: UseDMailOptions = {}): UseDMailReturn {
  const {
    defaultBox   = "inbox",
    autoLoad     = true,
    pageSize     = PAGINATION.DEFAULT_PAGE_SIZE,
    liveUpdates  = true,
    onReceived,
    onSent,
    onRecalled,
  } = options;

  const { data: session, status: authStatus } = useSession();

  const [inbox, setInbox]       = useState<DMail[]>([]);
  const [sent, setSent]         = useState<DMail[]>([]);
  const [activeBox, setActiveBox] = useState<DMailBox>(defaultBox);
  const [pagination, setPagination] = useState<Omit<PaginatedResponse<DMail>, "data"> | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [activeFilters, setActiveFilters] = useState<DMailFilters>({});

  const [loading, setLoading]   = useState(false);
  const [sending, setSending]   = useState(false);
  const [recalling, setRecalling] = useState<string | null>(null);
  const [error, setError]       = useState<string | null>(null);

  const [rateLimitRemaining, setRateLimitRemaining] = useState<number>(RATE_LIMITS.DMAIL_PER_HOUR);
  const [rateLimitReset, setRateLimitReset]         = useState<number | null>(null);

  const sendingRef = useRef(false);

  const [playReceive] = useSound(SOUNDS.DMAIL_RECEIVE, { volume: 0.5 });
  const [playSend]    = useSound(SOUNDS.DMAIL_SEND,    { volume: 0.6 });
  const [playRecall]  = useSound(SOUNDS.DIVERGENCE_SHIFT, { volume: 0.4 });

  // -------------------------------------------------------------------------
  // Derived active list
  // -------------------------------------------------------------------------

  const active = activeBox === "inbox" ? inbox
               : activeBox === "sent"  ? sent
               : [...inbox, ...sent].sort(
                   (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
                 );

  // -------------------------------------------------------------------------
  // Load mailbox
  // -------------------------------------------------------------------------

  const loadMailbox = useCallback(async (
    box:  DMailBox = activeBox,
    page: number   = 1,
    filters: DMailFilters = activeFilters
  ) => {
    if (authStatus !== "authenticated") return;

    setLoading(true);
    setError(null);

    const params = new URLSearchParams({
      type:     box === "inbox" ? "received" : box === "sent" ? "sent" : "all",
      page:     String(page),
      pageSize: String(pageSize),
      sort:     "desc",
      ...(filters.status      && { status:      filters.status }),
      ...(filters.worldLineId && { worldLineId: filters.worldLineId }),
    });

    try {
      const res  = await fetch(`/api/dmail?${params.toString()}`);
      const data = await res.json() as {
        data: PaginatedResponse<DMail>;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error ?? "Failed to load D-Mails");
        return;
      }

      const { data: dmails, ...meta } = data.data;

      if (box === "inbox") {
        setInbox(page === 1 ? dmails : (prev) => [...prev, ...dmails]);
      } else if (box === "sent") {
        setSent(page === 1 ? dmails : (prev) => [...prev, ...dmails]);
      }

      setPagination(meta);
      setCurrentPage(page);
    } catch {
      setError("Temporal anomaly — failed to retrieve D-Mails");
    } finally {
      setLoading(false);
    }
  }, [authStatus, activeBox, activeFilters, pageSize]);

  // -------------------------------------------------------------------------
  // Auto-load on mount
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (autoLoad && authStatus === "authenticated") {
      void loadMailbox(defaultBox, 1);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authStatus, autoLoad]);

  // -------------------------------------------------------------------------
  // Pagination helpers
  // -------------------------------------------------------------------------

  const nextPage = useCallback(async () => {
    if (!pagination?.hasNext) return;
    await loadMailbox(activeBox, currentPage + 1);
  }, [pagination, activeBox, currentPage, loadMailbox]);

  const prevPage = useCallback(async () => {
    if (!pagination?.hasPrev) return;
    await loadMailbox(activeBox, currentPage - 1);
  }, [pagination, activeBox, currentPage, loadMailbox]);

  // -------------------------------------------------------------------------
  // Filter
  // -------------------------------------------------------------------------

  const filter = useCallback(async (filters: DMailFilters) => {
    setActiveFilters(filters);
    await loadMailbox(activeBox, 1, filters);
  }, [activeBox, loadMailbox]);

  // -------------------------------------------------------------------------
  // Send D-Mail
  // -------------------------------------------------------------------------

  const send = useCallback(async (
    input: SendDMailOptions
  ): Promise<DMail | null> => {
    if (sendingRef.current) return null;
    sendingRef.current = true;
    setSending(true);
    setError(null);

    // Optimistic update
    let optimisticId: string | null = null;
    if (input.optimistic) {
      optimisticId = `optimistic-${Date.now()}`;
      const optimisticDMail: DMail = {
        id:              optimisticId,
        subject:         input.subject,
        content:         input.content,
        status:          "PENDING",
        sentAt:          null,
        deliveredAt:     null,
        targetTimestamp: input.targetTimestamp ?? null,
        divergenceShift: DIVERGENCE.DEFAULT_SHIFT,
        isEncrypted:     input.isEncrypted ?? false,
        selfDestructs:   input.selfDestructs ?? false,
        destructAt:      input.destructAt ?? null,
        senderId:        session?.user.memberId ?? "",
        sender: {
          id:           session?.user.memberId ?? "",
          memberNumber: session?.user.memberNumber ?? 0,
          nickname:     session?.user.nickname ?? "",
          title:        session?.user.title ?? "",
          avatarUrl:    session?.user.image ?? null,
          isOnline:     true,
          role:         session?.user.role ?? "LAB_MEMBER",
        },
        recipientId:     input.recipientId ?? null,
        recipient:       null,
        worldLineId:     "",
        recalledById:    null,
        createdAt:       new Date().toISOString(),
        updatedAt:       new Date().toISOString(),
      };
      setSent((prev) => [optimisticDMail, ...prev]);
    }

    try {
      const res = await fetch("/api/dmail", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          subject:         input.subject,
          content:         input.content,
          recipientId:     input.recipientId,
          targetTimestamp: input.targetTimestamp,
          isEncrypted:     input.isEncrypted,
          selfDestructs:   input.selfDestructs,
          destructAt:      input.destructAt,
        }),
      });

      // Extract rate limit headers
      const limitHeader     = res.headers.get("X-RateLimit-Remaining");
      const resetHeader     = res.headers.get("X-RateLimit-Reset");
      if (limitHeader) setRateLimitRemaining(Number(limitHeader));
      if (resetHeader) setRateLimitReset(Number(resetHeader));

      const body = await res.json() as {
        data?:  { dmail: DMail; newDivergence: number };
        error?: string;
      };

      if (!res.ok) {
        // Remove optimistic entry on failure
        if (optimisticId) {
          setSent((prev) => prev.filter((d) => d.id !== optimisticId));
        }
        setError(body.error ?? "D-Mail transmission failed");
        return null;
      }

      playSend();
      const confirmedDMail = body.data!.dmail;

      // Replace optimistic entry with confirmed
      if (optimisticId) {
        setSent((prev) =>
          prev.map((d) => d.id === optimisticId ? confirmedDMail : d)
        );
      } else {
        setSent((prev) => [confirmedDMail, ...prev]);
      }

      setRateLimitRemaining((v) => Math.max(0, v - 1));
      onSent?.(confirmedDMail);
      return confirmedDMail;

    } catch {
      if (optimisticId) {
        setSent((prev) => prev.filter((d) => d.id !== optimisticId));
      }
      setError("Temporal paradox — transmission aborted");
      return null;
    } finally {
      setSending(false);
      sendingRef.current = false;
    }
  }, [session, playSend, onSent]);

  // -------------------------------------------------------------------------
  // Recall D-Mail
  // -------------------------------------------------------------------------

  const recall = useCallback(async (dmailId: string): Promise<boolean> => {
    setRecalling(dmailId);
    setError(null);

    try {
      const res = await fetch(`/api/dmail/${dmailId}/recall`, { method: "POST" });
      const body = await res.json() as { error?: string };

      if (!res.ok) {
        setError(body.error ?? "Recall failed");
        return false;
      }

      // Update local state
      const updateStatus = (list: DMail[]): DMail[] =>
        list.map((d) =>
          d.id === dmailId ? { ...d, status: "RECALLED" as DMailStatus } : d
        );

      setSent(updateStatus);
      setInbox(updateStatus);

      playRecall();

      // Emit recall event via Socket.io
      if (session) {
        getSocket().emit("dmail:recall", dmailId);
      }

      onRecalled?.(dmailId);
      return true;

    } catch {
      setError("Timeline locked — recall impossible");
      return false;
    } finally {
      setRecalling(null);
    }
  }, [session, playRecall, onRecalled]);

  // -------------------------------------------------------------------------
  // Get single D-Mail by ID
  // -------------------------------------------------------------------------

  const getById = useCallback(async (dmailId: string): Promise<DMail | null> => {
    // Check local cache first
    const cached = [...inbox, ...sent].find((d) => d.id === dmailId);
    if (cached) return cached;

    try {
      const res  = await fetch(`/api/dmail/${dmailId}`);
      const data = await res.json() as { data: DMail; error?: string };
      if (!res.ok) return null;
      return data.data;
    } catch {
      return null;
    }
  }, [inbox, sent]);

  // -------------------------------------------------------------------------
  // Real-time D-Mail notifications
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (!liveUpdates || authStatus !== "authenticated" || !session) return;

    const socket = connectSocket(session.user.memberId);

    const handleReceived = (payload: DMailNotificationPayload) => {
      playReceive();
      onReceived?.(payload);

      // Refresh inbox to include new D-Mail
      void loadMailbox("inbox", 1);
    };

    const handleRecalled = (dmailId: string) => {
      const update = (list: DMail[]): DMail[] =>
        list.map((d) => d.id === dmailId ? { ...d, status: "RECALLED" as DMailStatus } : d);
      setSent(update);
      setInbox(update);
      onRecalled?.(dmailId);
    };

    socket.on("dmail:received", handleReceived);
    socket.on("dmail:recalled", handleRecalled);

    return () => {
      socket.off("dmail:received", handleReceived);
      socket.off("dmail:recalled", handleRecalled);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveUpdates, authStatus, session]);

  // -------------------------------------------------------------------------
  // Refresh inbox
  // -------------------------------------------------------------------------

  const refreshInbox = useCallback(async () => {
    await loadMailbox("inbox", 1);
  }, [loadMailbox]);

  // -------------------------------------------------------------------------
  // Switch active box
  // -------------------------------------------------------------------------

  const handleSetActiveBox = useCallback((box: DMailBox) => {
    setActiveBox(box);
    setCurrentPage(1);
    void loadMailbox(box, 1);
  }, [loadMailbox]);

  // -------------------------------------------------------------------------
  // Return
  // -------------------------------------------------------------------------

  return {
    inbox,
    sent,
    active,
    activeBox,
    pagination,

    loading,
    sending,
    recalling,
    error,

    rateLimitRemaining,
    rateLimitReset,

    setActiveBox:  handleSetActiveBox,
    loadMailbox,
    nextPage,
    prevPage,
    send,
    recall,
    getById,
    filter,
    clearError:    () => setError(null),
    refreshInbox,
  };
}

// ---------------------------------------------------------------------------
// Simplified hook — just send and rate limit
// ---------------------------------------------------------------------------

export function useSendDMail(): {
  send:               (input: SendDMailInput) => Promise<DMail | null>;
  sending:            boolean;
  error:              string | null;
  rateLimitRemaining: number;
} {
  const { send, sending, error, rateLimitRemaining } = useDMail({
    autoLoad:    false,
    liveUpdates: false,
  });
  return { send, sending, error, rateLimitRemaining };
}

export default useDMail;