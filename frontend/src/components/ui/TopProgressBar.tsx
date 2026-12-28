import React, { useEffect, useRef, useState } from "react";
import { useIsFetching } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";

type ProgressPhase = "idle" | "loading" | "fading";

/**
 * Global NProgress-style top navigation & data-loading bar.
 * Tracks React Router route transitions and pending initial TanStack Query fetches
 * (ignoring silent background refetches) with smooth trickle easing and auto fade-out.
 */
export const TopProgressBar: React.FC = () => {
  const { pathname, search } = useLocation();
  const routeKey = `${pathname}${search}`;

  // Only track cold/pending page queries so background polling and silent navbar/settings
  // prefetching never flicker the top navigation loading bar.
  const pendingFetches = useIsFetching({
    predicate: (query) =>
      query.state.status === "pending" &&
      query.queryKey[0] !== "category-tree" &&
      query.queryKey[0] !== "restaurant-settings",
  });

  const [phase, setPhase] = useState<ProgressPhase>("idle");
  const [progress, setProgress] = useState(0);

  const mountedRef = useRef(false);
  const activeRef = useRef(false);
  const minDelayDoneRef = useRef(false);
  const pendingFetchesRef = useRef(pendingFetches);

  const trickleTimerRef = useRef<number | null>(null);
  const minTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (trickleTimerRef.current !== null) {
      window.clearInterval(trickleTimerRef.current);
      trickleTimerRef.current = null;
    }
    if (minTimerRef.current !== null) {
      window.clearTimeout(minTimerRef.current);
      minTimerRef.current = null;
    }
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  };

  const finishProgress = () => {
    clearTimers();
    activeRef.current = false;
    setProgress(100);
    holdTimerRef.current = window.setTimeout(() => {
      setPhase("fading");
      resetTimerRef.current = window.setTimeout(() => {
        setPhase("idle");
        setProgress(0);
      }, 220);
    }, 160);
  };

  const maybeFinish = () => {
    if (activeRef.current && minDelayDoneRef.current && pendingFetchesRef.current === 0) {
      finishProgress();
    }
  };

  const startProgress = (withMinSweep: boolean) => {
    clearTimers();
    activeRef.current = true;
    minDelayDoneRef.current = !withMinSweep;

    setPhase("loading");
    setProgress((prev) => (prev > 18 && prev < 90 ? prev : 18));

    trickleTimerRef.current = window.setInterval(() => {
      setProgress((prev) =>
        prev >= 90 ? 90 : Number((prev + (90 - prev) * 0.22).toFixed(1))
      );
    }, 140);

    if (withMinSweep) {
      minTimerRef.current = window.setTimeout(() => {
        minDelayDoneRef.current = true;
        maybeFinish();
      }, 180);
    }

    safetyTimerRef.current = window.setTimeout(() => {
      if (activeRef.current) {
        finishProgress();
      }
    }, 8000);
  };

  useEffect(() => {
    pendingFetchesRef.current = pendingFetches;
    if (pendingFetches > 0) {
      if (!activeRef.current) {
        startProgress(false);
      }
    } else {
      maybeFinish();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFetches]);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    startProgress(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  useEffect(() => clearTimers, []);

  if (phase === "idle") {
    return null;
  }

  return (
    <div
      role="progressbar"
      aria-label="Page loading progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress)}
      className={`pointer-events-none fixed inset-x-0 top-0 z-[70] h-[3px] overflow-hidden transition-opacity duration-200 motion-reduce:transition-none no-print ${
        phase === "fading" ? "opacity-0" : "opacity-100"
      }`}
    >
      <div
        className="relative h-full bg-gradient-to-r from-brand-500 via-brand-600 to-amber-500 transition-[width] duration-200 ease-out motion-reduce:transition-none shadow-[0_0_8px_rgba(234,88,12,0.55)]"
        style={{ width: `${progress}%` }}
      >
        <span
          aria-hidden="true"
          className="absolute right-0 top-0 h-full w-20 bg-gradient-to-r from-transparent to-white/40"
        />
      </div>
    </div>
  );
};
