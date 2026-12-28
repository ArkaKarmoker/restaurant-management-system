import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronDown, ChevronRight, Sparkles, Utensils } from "lucide-react";
import { menuApi } from "../api/services";
import type { CategoryTreeNode } from "../types";
import { CategoryIcon } from "./CategoryIcon";

const IS_TEST_ENV = import.meta.env.MODE === "test";

function useNavbarCategoryTree(enabled: boolean) {
  return useQuery<CategoryTreeNode[]>({
    queryKey: ["category-tree"],
    queryFn: () => menuApi.getCategoryTree(),
    staleTime: 5 * 60_000,
    retry: false,
    enabled,
  });
}

interface DesktopNavbarCategoryMenuProps {
  overHero: boolean;
  navLinkClass: (props: { isActive: boolean }) => string;
}

/**
 * Modern e-commerce / restaurant split-button Mega-Dropdown for "Food Menu".
 * - Preserves direct `<NavLink to="/menu">` click navigation & active underline styling.
 * - Hover (with 150ms diagonal hover-intent grace) or clicking the chevron opens a
 *   3-column categorized mega-menu powered by Redis-cached DFS `/api/categories/tree/`.
 * - Full WAI-ARIA keyboard support (`Escape`, outside-click dismissal, `aria-expanded`).
 */
export const DesktopNavbarCategoryMenu: React.FC<DesktopNavbarCategoryMenuProps> = ({
  overHero,
  navLinkClass,
}) => {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const openRef = useRef<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const openedByHoverRef = useRef<boolean>(false);
  const pinnedByClickRef = useRef<boolean>(false);

  const setMenuOpen = useCallback((next: boolean) => {
    openRef.current = next;
    setOpen(next);
  }, []);

  const isAuthPage = location.pathname === "/login" || location.pathname === "/register";
  const shouldFetch = IS_TEST_ENV ? open : !isAuthPage || open;
  const { data: categoryTree = [], isLoading } = useNavbarCategoryTree(shouldFetch);

  const activeCategoryId = useMemo(() => {
    if (location.pathname !== "/menu") return "";
    return new URLSearchParams(location.search).get("category") || "";
  }, [location.pathname, location.search]);

  const isMenuRoute = location.pathname === "/menu" || location.pathname.startsWith("/menu/");
  const isHighlighted = isMenuRoute || open;

  const wrapperUnderlineClass = `group relative inline-flex items-center gap-1 py-1 transition-colors after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[2px] after:w-full after:rounded-full after:origin-left after:transition-transform after:duration-300 after:ease-out motion-reduce:after:transition-none ${
    overHero
      ? `after:bg-brand-400 ${
          isHighlighted
            ? "text-brand-400 after:scale-x-100"
            : "text-slate-200 hover:text-white after:scale-x-0 hover:after:scale-x-100 focus-within:after:scale-x-100"
        }`
      : `after:bg-brand-600 ${
          isHighlighted
            ? "text-brand-600 after:scale-x-100"
            : "text-slate-600 hover:text-slate-900 after:scale-x-0 hover:after:scale-x-100 focus-within:after:scale-x-100"
        }`
  }`;

  const splitMenuLinkClass = ({ isActive }: { isActive: boolean }) =>
    `${navLinkClass({ isActive })} !py-0 after:hidden`;

  const totalAvailableDishes = useMemo(
    () => categoryTree.reduce((sum, node) => sum + (node.total_available_food_count ?? 0), 0),
    [categoryTree]
  );

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openMenu = useCallback(() => {
    clearCloseTimer();
    if (!openRef.current) {
      openedByHoverRef.current = true;
      pinnedByClickRef.current = false;
      setMenuOpen(true);
    }
  }, [clearCloseTimer, setMenuOpen]);

  const scheduleClose = useCallback(() => {
    clearCloseTimer();
    if (pinnedByClickRef.current) return;
    closeTimerRef.current = window.setTimeout(() => {
      openedByHoverRef.current = false;
      pinnedByClickRef.current = false;
      setMenuOpen(false);
    }, 150);
  }, [clearCloseTimer, setMenuOpen]);

  const closeImmediately = useCallback(() => {
    clearCloseTimer();
    openedByHoverRef.current = false;
    pinnedByClickRef.current = false;
    setMenuOpen(false);
  }, [clearCloseTimer, setMenuOpen]);

  const handleToggleClick = useCallback(() => {
    clearCloseTimer();
    // If hover opened the panel and the user clicks the chevron to inspect/keep it,
    // pin the panel open instead of slamming it shut; clicking again closes it.
    if (openRef.current && openedByHoverRef.current && !pinnedByClickRef.current) {
      pinnedByClickRef.current = true;
      setMenuOpen(true);
      return;
    }
    const next = !openRef.current;
    openedByHoverRef.current = false;
    pinnedByClickRef.current = next;
    setMenuOpen(next);
  }, [clearCloseTimer, setMenuOpen]);

  useEffect(() => {
    closeImmediately();
  }, [location.pathname, location.search, closeImmediately]);

  useEffect(() => clearCloseTimer, [clearCloseTimer]);

  useEffect(() => {
    if (!open) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        closeImmediately();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeImmediately();
        toggleBtnRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, closeImmediately]);

  return (
    <div
      ref={containerRef}
      className="relative flex items-center"
      onMouseEnter={openMenu}
      onMouseLeave={scheduleClose}
    >
      <div className={wrapperUnderlineClass}>
        <NavLink to="/menu" className={splitMenuLinkClass} onClick={closeImmediately}>
          Food Menu
        </NavLink>
        <button
          ref={toggleBtnRef}
          type="button"
          aria-label="Browse food categories"
          aria-expanded={open}
          aria-haspopup="true"
          onClick={handleToggleClick}
          className={`inline-flex h-5 w-5 items-center justify-center rounded transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
            overHero
              ? isHighlighted
                ? "text-brand-400 hover:bg-white/15"
                : "text-slate-200 group-hover:text-white hover:bg-white/15"
              : isHighlighted
                ? "text-brand-600 hover:bg-brand-50"
                : "text-slate-500 group-hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Mega-Dropdown Panel (fixed dead-center beneath the 64px header with pt-3 hover bridge) */}
      {open && (
        <div
          role="region"
          aria-label="Food Menu Categories"
          className="fixed left-1/2 top-[56px] z-50 w-[760px] max-w-[calc(100vw-2rem)] -translate-x-1/2 pt-3"
        >
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl ring-1 ring-slate-900/10">
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 bg-slate-50 px-6 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
                  <Utensils className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                    Culinary Stations
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {totalAvailableDishes > 0
                      ? `${totalAvailableDishes} freshly prepared dishes across ${categoryTree.length} categories`
                      : "Explore categories & chef-curated sub-menus"}
                  </p>
                </div>
              </div>

              <Link
                to="/menu"
                onClick={closeImmediately}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-700 transition"
              >
                View Full Menu
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {/* 3-Column Category & Sub-Category Grid */}
            <div className="p-5">
              {isLoading ? (
                <div className="grid grid-cols-3 gap-4">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-28 rounded-2xl border border-slate-100 bg-slate-50 animate-pulse"
                    />
                  ))}
                </div>
              ) : categoryTree.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-8 text-center">
                  <p className="text-sm font-bold text-slate-700">Browse all dishes on the menu</p>
                  <Link
                    to="/menu"
                    onClick={closeImmediately}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
                  >
                    Open Food Menu <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {categoryTree.map((root) => {
                    const isRootActive = activeCategoryId === String(root.id);
                    return (
                      <div
                        key={root.id}
                        className="rounded-2xl border border-slate-200/70 bg-slate-50 p-3 hover:border-brand-300 hover:bg-white hover:shadow-sm transition"
                      >
                        {/* Parent Category Header Link */}
                        <Link
                          to={`/menu?category=${root.id}`}
                          onClick={closeImmediately}
                          className={`group flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 transition ${
                            isRootActive
                              ? "bg-brand-50 text-brand-700"
                              : "text-slate-900 hover:bg-brand-50/70 hover:text-brand-700"
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition ${
                                isRootActive
                                  ? "bg-brand-600 text-white"
                                  : "bg-brand-50 text-brand-600 group-hover:bg-brand-600 group-hover:text-white"
                              }`}
                            >
                              <CategoryIcon
                                icon={root.icon}
                                name={root.name}
                                className="h-3.5 w-3.5"
                              />
                            </span>
                            <span className="text-xs font-extrabold truncate">{root.name}</span>
                          </span>
                          <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-500 ring-1 ring-slate-200/80 tabular-nums">
                            {root.total_available_food_count}
                          </span>
                        </Link>

                        {/* Sub-Category Links */}
                        {root.children && root.children.length > 0 && (
                          <ul className="mt-1.5 space-y-0.5 pl-1.5">
                            {root.children.map((sub) => {
                              const isSubActive = activeCategoryId === String(sub.id);
                              return (
                                <li key={sub.id}>
                                  <Link
                                    to={`/menu?category=${sub.id}`}
                                    onClick={closeImmediately}
                                    className={`group flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition ${
                                      isSubActive
                                        ? "bg-brand-50 font-bold text-brand-700"
                                        : "font-medium text-slate-600 hover:bg-slate-100/90 hover:text-slate-900"
                                    }`}
                                  >
                                    <span className="inline-flex items-center gap-1 min-w-0">
                                      <ChevronRight
                                        className={`h-3 w-3 shrink-0 transition-transform ${
                                          isSubActive
                                            ? "text-brand-600 translate-x-0.5"
                                            : "text-slate-300 group-hover:text-brand-500 group-hover:translate-x-0.5"
                                        }`}
                                        aria-hidden="true"
                                      />
                                      <span className="truncate">{sub.name}</span>
                                    </span>
                                    <span className="shrink-0 text-[11px] font-semibold text-slate-500 tabular-nums">
                                      {sub.total_available_food_count}
                                    </span>
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer Hospitality Strip */}
            <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/80 px-6 py-2.5 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Sparkles className="h-3.5 w-3.5 text-brand-500" aria-hidden="true" />
                Wood-fired pizzas, Old Dhaka kacchi &amp; fresh desserts prepared to order
              </span>
              <Link
                to="/menu"
                onClick={closeImmediately}
                className="font-bold text-brand-600 hover:text-brand-700 shrink-0"
              >
                All Dishes &rarr;
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface MobileNavbarCategoryMenuProps {
  onNavigate: () => void;
}

/**
 * Collapsible mobile drawer category & sub-category explorer inside the hamburger menu.
 */
export const MobileNavbarCategoryMenu: React.FC<MobileNavbarCategoryMenuProps> = ({
  onNavigate,
}) => {
  const [expanded, setExpanded] = useState(false);
  const { data: categoryTree = [], isLoading } = useNavbarCategoryTree(expanded);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-1">
        <Link
          to="/menu"
          onClick={onNavigate}
          className="flex-1 rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Food Menu
        </Link>
        <button
          type="button"
          aria-label="Toggle food categories"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
        >
          Categories
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-200 ${
              expanded ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>
      </div>

      {expanded && (
        <div className="ml-2 space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3">
          {isLoading ? (
            <p className="text-xs text-slate-400 px-1">Loading categories...</p>
          ) : categoryTree.length === 0 ? (
            <Link
              to="/menu"
              onClick={onNavigate}
              className="block text-xs font-semibold text-brand-600 px-1"
            >
              Browse all dishes &rarr;
            </Link>
          ) : (
            categoryTree.map((root) => (
              <div key={root.id} className="space-y-1">
                <Link
                  to={`/menu?category=${root.id}`}
                  onClick={onNavigate}
                  className="flex items-center justify-between rounded-lg px-2 py-1 text-xs font-extrabold text-slate-800 hover:bg-white hover:text-brand-600"
                >
                  <span className="inline-flex items-center gap-2">
                    <CategoryIcon
                      icon={root.icon}
                      name={root.name}
                      className="h-3.5 w-3.5 text-brand-600"
                    />
                    {root.name}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">
                    {root.total_available_food_count}
                  </span>
                </Link>
                {root.children && root.children.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pl-6">
                    {root.children.map((sub) => (
                      <Link
                        key={sub.id}
                        to={`/menu?category=${sub.id}`}
                        onClick={onNavigate}
                        className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 hover:border-brand-300 hover:text-brand-700"
                      >
                        {sub.name} ({sub.total_available_food_count})
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
