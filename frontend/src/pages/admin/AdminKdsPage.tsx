import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Armchair,
  Bell,
  Check,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flame,
  Maximize2,
  MessageSquare,
  Minimize2,
  RefreshCw,
  Rows2,
  Rows3,
  Search,
  ShoppingBag,
  Truck,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ordersApi } from "../../api/services";
import { AdminPageHeader } from "../../components/ui/AdminPageHeader";
import { Button } from "../../components/ui/Button";
import { SimpleTooltip } from "../../components/ui/tooltip";
import type { Order, OrderStatus, OrderType } from "../../types";

const KDS_SOUND_STORAGE_KEY = "saffron_kds_sound_enabled";
const KDS_COMPACT_STORAGE_KEY = "saffron_kds_compact_mode";
const MOBILE_BATCH_SIZE = 5;

type KdsColumnKey = "queued" | "preparing" | "ready";

/**
 * Synthesizes a clean two-tone restaurant kitchen service bell (C6 -> E6)
 * using Web Audio API with zero external audio asset dependencies.
 */
export function playKitchenBellChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 1046.5, start: 0, duration: 0.28 },
      { freq: 1318.5, start: 0.14, duration: 0.45 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.22, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }

    setTimeout(() => {
      ctx.close().catch(() => undefined);
    }, 900);
  } catch {
    // Ignore autoplay policy or non-audio test environment errors
  }
}

function formatElapsed(createdAtIso: string, nowMs: number): { label: string; minutes: number } {
  const createdMs = Date.parse(createdAtIso);
  if (Number.isNaN(createdMs)) return { label: "00:00", minutes: 0 };
  const totalSec = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return {
    label: hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`,
    minutes: Math.floor(totalSec / 60),
  };
}

const ORDER_TYPE_META: Record<
  OrderType,
  { icon: React.ReactNode; badgeClass: string }
> = {
  "Dine-In": {
    icon: <Armchair className="h-3 w-3" />,
    badgeClass: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  },
  Takeaway: {
    icon: <ShoppingBag className="h-3 w-3" />,
    badgeClass: "bg-amber-50 text-amber-800 ring-amber-600/20",
  },
  Delivery: {
    icon: <Truck className="h-3 w-3" />,
    badgeClass: "bg-sky-50 text-sky-700 ring-sky-600/20",
  },
};

export const AdminKdsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [modeFilter, setModeFilter] = useState<"ALL" | OrderType>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [compactMode, setCompactMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(KDS_COMPACT_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return true;
    }
    return window.matchMedia("(min-width: 1024px)").matches;
  });
  const [mobileVisibleCounts, setMobileVisibleCounts] = useState<Record<KdsColumnKey, number>>({
    queued: MOBILE_BATCH_SIZE,
    preparing: MOBILE_BATCH_SIZE,
    ready: MOBILE_BATCH_SIZE,
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(KDS_SOUND_STORAGE_KEY) !== "false";
    } catch {
      return true;
    }
  });

  const seenOrderIdsRef = useRef<Set<number> | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const handleChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener?.("change", handleChange);
    return () => mq.removeEventListener?.("change", handleChange);
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const toggleCompactMode = useCallback(() => {
    setCompactMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(KDS_COMPACT_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframes / test environments
    }
  }, []);

  const toggleItemChecked = useCallback((orderId: number, itemId: number) => {
    const key = `${orderId}:${itemId}`;
    setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(KDS_SOUND_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      if (next) {
        playKitchenBellChime();
        toast.success("Kitchen audio alert enabled");
      } else {
        toast.info("Kitchen audio alert muted");
      }
      return next;
    });
  }, []);

  const {
    data: orders = [],
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["kds-orders"],
    queryFn: () => ordersApi.getOrders(),
    refetchInterval: 8_000,
  });

  const activeKitchenOrders = useMemo(() => {
    const activeStatuses: OrderStatus[] = ["Pending", "Confirmed", "Preparing", "Ready"];
    return orders
      .filter((o) => activeStatuses.includes(o.status))
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  }, [orders]);

  // Chime & notify when a brand-new active kitchen ticket arrives after initial load
  useEffect(() => {
    if (isLoading) return;
    const currentIds = new Set(activeKitchenOrders.map((o) => o.id));
    if (seenOrderIdsRef.current === null) {
      seenOrderIdsRef.current = currentIds;
      return;
    }
    const newTickets = activeKitchenOrders.filter(
      (o) => !seenOrderIdsRef.current!.has(o.id)
    );
    if (newTickets.length > 0) {
      if (soundEnabled) {
        playKitchenBellChime();
      }
      toast.info(
        newTickets.length === 1
          ? `New kitchen ticket: ${newTickets[0].order_number}`
          : `${newTickets.length} new kitchen tickets arrived!`
      );
    }
    seenOrderIdsRef.current = currentIds;
  }, [activeKitchenOrders, isLoading, soundEnabled]);

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const searchMatchedOrders = useMemo(() => {
    if (!normalizedSearch) return activeKitchenOrders;
    return activeKitchenOrders.filter((o) => {
      if (o.order_number.toLowerCase().includes(normalizedSearch)) return true;
      if ((o.customer_name || o.customer_username || "").toLowerCase().includes(normalizedSearch)) {
        return true;
      }
      if (
        o.table_number &&
        `table ${o.table_number}`.toLowerCase().includes(normalizedSearch)
      ) {
        return true;
      }
      return o.items.some((item) =>
        item.food_name.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [activeKitchenOrders, normalizedSearch]);

  const filteredOrders = useMemo(
    () =>
      modeFilter === "ALL"
        ? searchMatchedOrders
        : searchMatchedOrders.filter((o) => o.order_type === modeFilter),
    [searchMatchedOrders, modeFilter]
  );

  const queuedOrders = useMemo(
    () => filteredOrders.filter((o) => o.status === "Pending" || o.status === "Confirmed"),
    [filteredOrders]
  );
  const preparingOrders = useMemo(
    () => filteredOrders.filter((o) => o.status === "Preparing"),
    [filteredOrders]
  );
  const readyOrders = useMemo(
    () => filteredOrders.filter((o) => o.status === "Ready"),
    [filteredOrders]
  );

  const advanceMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: OrderStatus }) =>
      ordersApi.updateOrderStatus(id, status),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["kds-orders"] });
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      queryClient.invalidateQueries({ queryKey: ["pos-tables"] });
      queryClient.invalidateQueries({ queryKey: ["admin-tables"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(`${updated.order_number} moved to ${updated.status}`);
    },
  });

  const renderTicketCard = (
    order: Order,
    config: {
      nextStatus: OrderStatus;
      actionLabel: string;
      actionClassName: string;
      prevStatus?: OrderStatus;
      prevLabel?: string;
    }
  ) => {
    const elapsed = formatElapsed(order.created_at, nowMs);
    const isOverdue = elapsed.minutes >= 20 && order.status !== "Ready";
    const isWarn = !isOverdue && elapsed.minutes >= 12 && order.status !== "Ready";
    const typeMeta = ORDER_TYPE_META[order.order_type];
    const totalLines = order.items.length;
    const preppedLines = order.items.filter(
      (item) => checkedItems[`${order.id}:${item.id}`]
    ).length;

    return (
      <article
        key={order.id}
        className={`flex flex-col justify-between rounded-2xl border bg-white shadow-sm transition ${
          compactMode ? "p-3" : "p-4"
        } ${
          isOverdue
            ? "border-rose-300 ring-1 ring-rose-500/20"
            : isWarn
              ? "border-amber-300"
              : "border-slate-200"
        }`}
      >
        <div className={compactMode ? "space-y-2" : "space-y-3"}>
          {/* Header Row: Single-line non-wrapping Order ID + Elapsed Timer */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Link
                to={`/orders/${order.id}`}
                className={`font-mono font-extrabold text-slate-900 hover:text-brand-600 inline-flex items-center gap-1 whitespace-nowrap ${
                  compactMode ? "text-xs" : "text-sm"
                }`}
              >
                <span>{order.order_number}</span>
                <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
              </Link>
              <p
                className={`font-medium text-slate-500 truncate ${
                  compactMode ? "text-[11px]" : "text-xs mt-0.5"
                }`}
              >
                {order.customer_name || order.customer_username}
              </p>
            </div>

            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full font-mono font-extrabold tabular-nums ${
                compactMode ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
              } ${
                isOverdue
                  ? "bg-rose-100 text-rose-700 animate-pulse"
                  : isWarn
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-100 text-slate-700"
              }`}
            >
              {isOverdue ? (
                <AlertTriangle className="h-3 w-3" />
              ) : (
                <Clock className="h-3 w-3" />
              )}
              {elapsed.label}
            </span>
          </div>

          {/* Service Mode, Table & Unconfirmed Badges (keeps header clean & single-line) */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${typeMeta.badgeClass}`}
              >
                {typeMeta.icon}
                {order.order_type}
              </span>
              {order.table_number && (
                <span className="inline-flex items-center rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-extrabold text-white">
                  Table {order.table_number}
                </span>
              )}
              {order.status === "Pending" && (
                <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                  Unconfirmed
                </span>
              )}
            </div>

            {preppedLines > 0 && (
              <span className="text-[11px] font-bold text-emerald-700 tabular-nums">
                {preppedLines}/{totalLines} prepped
              </span>
            )}
          </div>

          {/* Interactive Tap-to-Check Kitchen Prep List */}
          <ul
            className={`divide-y divide-slate-100 border-t border-b border-slate-100 ${
              compactMode ? "py-0.5" : "py-1"
            }`}
          >
            {order.items.map((item) => {
              const isChecked = Boolean(checkedItems[`${order.id}:${item.id}`]);
              return (
                <li key={item.id} className={compactMode ? "py-0.5" : "py-1"}>
                  <button
                    type="button"
                    aria-pressed={isChecked}
                    onClick={() => toggleItemChecked(order.id, item.id)}
                    className={`w-full flex items-start gap-2 rounded-xl text-left transition ${
                      compactMode ? "px-1 py-1" : "px-1.5 py-1.5 gap-2.5"
                    } ${isChecked ? "bg-emerald-50/70" : "hover:bg-slate-50"}`}
                  >
                    <span
                      className={`inline-flex shrink-0 items-center justify-center rounded-lg font-extrabold ring-1 tabular-nums transition ${
                        compactMode ? "h-5 min-w-5 px-1 text-[11px]" : "h-6 min-w-6 px-1.5 text-xs"
                      } ${
                        isChecked
                          ? "bg-emerald-600 text-white ring-emerald-600"
                          : "bg-brand-50 text-brand-700 ring-brand-600/15"
                      }`}
                    >
                      {isChecked ? <Check className="h-3 w-3" /> : `${item.quantity}×`}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`font-bold leading-snug transition ${
                          compactMode ? "text-xs" : "text-sm"
                        } ${isChecked ? "text-slate-400 line-through" : "text-slate-900"}`}
                      >
                        {isChecked ? `${item.quantity}× ` : ""}
                        {item.food_name}
                      </p>
                      {item.variation_name && (
                        <span
                          className={`mt-0.5 inline-flex items-center rounded-md px-1.5 py-0.5 font-extrabold ${
                            compactMode ? "text-[10px]" : "text-[11px]"
                          } ${
                            isChecked
                              ? "bg-slate-100 text-slate-400 line-through"
                              : "bg-slate-900 text-white"
                          }`}
                        >
                          {item.variation_name}
                        </span>
                      )}
                      {item.addons_snapshot && item.addons_snapshot.length > 0 && (
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          {item.addons_snapshot.map((addon, idx) => (
                            <span
                              key={`${addon.id}-${idx}`}
                              className={`rounded px-1.5 py-0.5 font-semibold ${
                                compactMode ? "text-[10px]" : "text-[11px]"
                              } ${
                                isChecked
                                  ? "bg-slate-100 text-slate-400 line-through"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              + {addon.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Special Kitchen Notes */}
          {order.notes && (
            <div
              className={`flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 text-amber-900 ${
                compactMode ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-2 text-xs"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5 shrink-0 text-amber-600 mt-0.5" />
              <p className="font-semibold leading-snug whitespace-pre-line">{order.notes}</p>
            </div>
          )}
        </div>

        {/* Action Row: Primary Solid Stage CTA + Optional Undo Step-Back */}
        <div className={`${compactMode ? "mt-2.5" : "mt-4 pt-1"} flex items-center gap-2`}>
          {config.prevStatus && (
            <SimpleTooltip content={config.prevLabel || "Move back"} side="top">
              <button
                type="button"
                aria-label={`Undo ${order.order_number} back to ${config.prevStatus}`}
                disabled={advanceMutation.isPending}
                onClick={() =>
                  advanceMutation.mutate({ id: order.id, status: config.prevStatus! })
                }
                className={`inline-flex shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 transition ${
                  compactMode ? "h-8 w-8" : "h-10 w-10"
                }`}
              >
                <Undo2 className={compactMode ? "h-3.5 w-3.5" : "h-4 w-4"} />
              </button>
            </SimpleTooltip>
          )}
          <button
            type="button"
            disabled={advanceMutation.isPending}
            onClick={() =>
              advanceMutation.mutate({ id: order.id, status: config.nextStatus })
            }
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 font-bold shadow-sm transition disabled:opacity-50 ${
              compactMode ? "h-8 text-xs" : "h-10 text-sm gap-2 px-4"
            } ${config.actionClassName}`}
          >
            <CheckCircle2 className={compactMode ? "h-3.5 w-3.5" : "h-4 w-4"} />
            {config.actionLabel}
          </button>
        </div>
      </article>
    );
  };

  const renderColumn = (spec: {
    key: KdsColumnKey;
    ariaLabel: string;
    title: string;
    icon: React.ReactNode;
    accentBorderClass: string;
    iconBgClass: string;
    countBadgeClass: string;
    emptyText: string;
    trackOverdue?: boolean;
    columnOrders: Order[];
    cardConfig: {
      nextStatus: OrderStatus;
      actionLabel: string;
      actionClassName: string;
      prevStatus?: OrderStatus;
      prevLabel?: string;
    };
  }) => {
    const overdueCount = spec.trackOverdue
      ? spec.columnOrders.filter((o) => formatElapsed(o.created_at, nowMs).minutes >= 20).length
      : 0;
    const mobileLimit = mobileVisibleCounts[spec.key];
    const visibleOrders = isDesktop
      ? spec.columnOrders
      : spec.columnOrders.slice(0, mobileLimit);
    const hiddenOnMobile = !isDesktop ? Math.max(0, spec.columnOrders.length - mobileLimit) : 0;

    return (
      <section
        aria-label={spec.ariaLabel}
        className={`flex flex-col min-h-0 lg:h-full rounded-3xl border border-slate-200/90 border-t-4 ${spec.accentBorderClass} bg-white/80 shadow-xs overflow-hidden`}
      >
        {/* Sticky / Pinned Column Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-100 bg-white/95 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${spec.iconBgClass}`}
            >
              {spec.icon}
            </span>
            <h2 className="text-sm font-extrabold text-slate-900 truncate">{spec.title}</h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {overdueCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-extrabold text-rose-700 tabular-nums">
                <AlertTriangle className="h-3 w-3" />
                {overdueCount} late
              </span>
            )}
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold tabular-nums ${spec.countBadgeClass}`}
            >
              {spec.columnOrders.length}
            </span>
          </div>
        </div>

        {/* Independent Scrollable Ticket List (Desktop) / Batched Stack (Mobile) */}
        <div
          className={`flex-1 min-h-0 lg:overflow-y-auto overscroll-contain p-3.5 ${
            compactMode ? "space-y-2.5" : "space-y-3"
          }`}
        >
          {visibleOrders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-10 text-center text-xs text-slate-400">
              {normalizedSearch ? "No matching tickets in this stage" : spec.emptyText}
            </div>
          ) : (
            visibleOrders.map((o) => renderTicketCard(o, spec.cardConfig))
          )}

          {/* Smart Mobile Fallback Pagination (hidden on desktop independent-scroll layout) */}
          {!isDesktop && spec.columnOrders.length > MOBILE_BATCH_SIZE && (
            <div className="flex items-center justify-center gap-2 pt-1">
              {hiddenOnMobile > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setMobileVisibleCounts((prev) => ({
                        ...prev,
                        [spec.key]: prev[spec.key] + MOBILE_BATCH_SIZE,
                      }))
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                    Show {Math.min(MOBILE_BATCH_SIZE, hiddenOnMobile)} More ({hiddenOnMobile} waiting)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMobileVisibleCounts((prev) => ({
                        ...prev,
                        [spec.key]: spec.columnOrders.length,
                      }))
                    }
                    className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                  >
                    Show All
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setMobileVisibleCounts((prev) => ({
                      ...prev,
                      [spec.key]: MOBILE_BATCH_SIZE,
                    }))
                  }
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                  Show Less
                </button>
              )}
            </div>
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100vh-8rem)] lg:overflow-hidden">
      <div className="shrink-0">
        <AdminPageHeader
          title="Kitchen Display System (KDS)"
          description="Live FIFO kitchen prep board with independent column scroll, tap-to-check items, and new-order alerts"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <SimpleTooltip content="Play test kitchen bell" side="bottom">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  aria-label="Test kitchen bell"
                  onClick={playKitchenBellChime}
                >
                  <Bell className="h-4 w-4" />
                </Button>
              </SimpleTooltip>

              <SimpleTooltip
                content={isFullscreen ? "Exit fullscreen mode" : "Fullscreen kitchen display"}
                side="bottom"
              >
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  aria-label={isFullscreen ? "Exit fullscreen mode" : "Enter fullscreen mode"}
                  onClick={toggleFullscreen}
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </Button>
              </SimpleTooltip>

              <Button
                type="button"
                variant={soundEnabled ? "primary" : "secondary"}
                size="md"
                onClick={toggleSound}
              >
                {soundEnabled ? (
                  <>
                    <Volume2 className="h-4 w-4" /> Sound Alert On
                  </>
                ) : (
                  <>
                    <VolumeX className="h-4 w-4" /> Sound Muted
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={isFetching}
                onClick={() => refetch()}
              >
                <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> Refresh
              </Button>
            </div>
          }
        />
      </div>

      {/* Filter, Quick Search & Density Toolbar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {(["ALL", "Dine-In", "Takeaway", "Delivery"] as const).map((mode) => {
            const active = modeFilter === mode;
            const count =
              mode === "ALL"
                ? searchMatchedOrders.length
                : searchMatchedOrders.filter((o) => o.order_type === mode).length;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setModeFilter(mode)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {mode === "ALL" ? "All Active Tickets" : mode} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          {/* Quick Search Input */}
          <div className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order, table, dish..."
              aria-label="Search kitchen tickets"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-1.5 pl-8 pr-7 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear ticket search"
                onClick={() => setSearchQuery("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Comfortable / Compact Density Toggle */}
          <SimpleTooltip
            content={compactMode ? "Switch to comfortable cards" : "Switch to compact rush-hour view"}
            side="bottom"
          >
            <button
              type="button"
              aria-pressed={compactMode}
              onClick={toggleCompactMode}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                compactMode
                  ? "border-brand-500 bg-brand-50 text-brand-700"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              {compactMode ? <Rows3 className="h-3.5 w-3.5" /> : <Rows2 className="h-3.5 w-3.5" />}
              {compactMode ? "Compact" : "Comfortable"}
            </button>
          </SimpleTooltip>

          <span className="hidden xl:inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            Live 8s
          </span>
        </div>
      </div>

      {/* 3-Column Independent-Scroll Kitchen Board */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        {renderColumn({
          key: "queued",
          ariaLabel: "New and Confirmed orders",
          title: "New / Queued",
          icon: <ChefHat className="h-4 w-4" />,
          accentBorderClass: "border-t-amber-400",
          iconBgClass: "bg-amber-100 text-amber-700",
          countBadgeClass: "bg-amber-100 text-amber-800",
          emptyText: "No queued tickets waiting",
          trackOverdue: true,
          columnOrders: queuedOrders,
          cardConfig: {
            nextStatus: "Preparing",
            actionLabel: "Start Preparing",
            actionClassName: "bg-brand-600 text-white hover:bg-brand-700",
          },
        })}

        {renderColumn({
          key: "preparing",
          ariaLabel: "Preparing orders",
          title: "Cooking / Preparing",
          icon: <Flame className="h-4 w-4" />,
          accentBorderClass: "border-t-brand-500",
          iconBgClass: "bg-brand-100 text-brand-700",
          countBadgeClass: "bg-brand-100 text-brand-700",
          emptyText: "No dishes currently on the stove",
          trackOverdue: true,
          columnOrders: preparingOrders,
          cardConfig: {
            nextStatus: "Ready",
            actionLabel: "Mark Ready to Serve",
            actionClassName: "bg-slate-900 text-white hover:bg-slate-800",
            prevStatus: "Confirmed",
            prevLabel: "Move back to New / Queued",
          },
        })}

        {renderColumn({
          key: "ready",
          ariaLabel: "Ready orders",
          title: "Ready for Pickup / Serve",
          icon: <CheckCircle2 className="h-4 w-4" />,
          accentBorderClass: "border-t-emerald-500",
          iconBgClass: "bg-emerald-100 text-emerald-700",
          countBadgeClass: "bg-emerald-100 text-emerald-800",
          emptyText: "No orders waiting at the pass",
          columnOrders: readyOrders,
          cardConfig: {
            nextStatus: "Completed",
            actionLabel: "Complete & Hand Off",
            actionClassName: "bg-emerald-600 text-white hover:bg-emerald-700",
            prevStatus: "Preparing",
            prevLabel: "Move back to Cooking / Preparing",
          },
        })}
      </div>
    </div>
  );
};
