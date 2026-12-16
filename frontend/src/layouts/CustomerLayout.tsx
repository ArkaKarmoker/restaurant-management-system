import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  ShoppingCart,
  User as UserIcon,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cartApi } from "../api/services";
import { BrandMark } from "../components/icons/BrandMark";
import { RoleBadge } from "../components/StatusBadge";
import { SITE_INFO } from "../constants/site";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { useAuth } from "../context/AuthContext";

type HomeSection = "home" | "tables-preview" | "about-saffron-lounge" | "contact-us";

export const CustomerLayout: React.FC = () => {
  const { user, isAuthenticated, isAdmin, isStaff, isCustomer, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeHomeSection, setActiveHomeSection] = useState<HomeSection>("home");
  const programScrollUntilRef = useRef(0);

  const isHome = location.pathname === "/";
  const overHero = isHome && !isScrolled && !mobileOpen;

  useEffect(() => {
    if (!isHome) {
      setActiveHomeSection("home");
      return;
    }
    if (location.hash === "#contact-us") {
      programScrollUntilRef.current = Date.now() + 750;
      setActiveHomeSection("contact-us");
    } else if (location.hash === "#about-saffron-lounge") {
      programScrollUntilRef.current = Date.now() + 750;
      setActiveHomeSection("about-saffron-lounge");
    } else if (location.hash === "#tables-preview") {
      programScrollUntilRef.current = Date.now() + 750;
      setActiveHomeSection("tables-preview");
    } else if (window.scrollY <= 36) {
      setActiveHomeSection("home");
    }
  }, [isHome, location.hash]);

  useEffect(() => {
    const resolveHomeSection = (): HomeSection => {
      if (window.scrollY <= 36) return "home";
      const contactEl = document.getElementById("contact-us");
      const aboutEl = document.getElementById("about-saffron-lounge");
      const tablesEl = document.getElementById("tables-preview");
      const docHeight = document.documentElement.scrollHeight;
      const atBottom =
        docHeight > window.innerHeight &&
        window.innerHeight + window.scrollY >= docHeight - 40;

      if (contactEl && (contactEl.getBoundingClientRect().top <= 160 || atBottom)) {
        return "contact-us";
      }
      if (aboutEl && (aboutEl.getBoundingClientRect().top <= 160 || atBottom)) {
        return "about-saffron-lounge";
      }
      if (tablesEl && tablesEl.getBoundingClientRect().top <= 160) {
        return "tables-preview";
      }
      return "home";
    };

    const handleScroll = () => {
      setIsScrolled(window.scrollY > 36);
      if (isHome && Date.now() >= programScrollUntilRef.current) {
        setActiveHomeSection(resolveHomeSection());
      }
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [isHome]);

  const { data: cart } = useQuery({
    queryKey: ["cart"],
    queryFn: cartApi.getCart,
    enabled: isAuthenticated && isCustomer,
  });

  const handleLogout = async () => {
    await logout();
    toast.success("Signed out successfully");
    navigate("/login");
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `relative inline-block py-1 text-sm font-semibold transition-colors focus-visible:outline-none after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[2px] after:w-full after:rounded-full after:origin-left after:transition-transform after:duration-300 after:ease-out motion-reduce:after:transition-none ${
      overHero
        ? `after:bg-brand-400 ${isActive ? "text-brand-400 after:scale-x-100" : "text-slate-200 hover:text-white after:scale-x-0 hover:after:scale-x-100 focus-visible:after:scale-x-100"}`
        : `after:bg-brand-600 ${isActive ? "text-brand-600 after:scale-x-100" : "text-slate-600 hover:text-slate-900 after:scale-x-0 hover:after:scale-x-100 focus-visible:after:scale-x-100"}`
    }`;

  const handleHomeNav = () => {
    setMobileOpen(false);
    programScrollUntilRef.current = Date.now() + 750;
    setActiveHomeSection("home");
    if (isHome && window.scrollY > 0) {
      window.scrollTo?.({ top: 0, behavior: "smooth" });
    }
  };

  const handleSectionNav = (e: React.MouseEvent, sectionId: HomeSection) => {
    e.preventDefault();
    setMobileOpen(false);
    programScrollUntilRef.current = Date.now() + 750;
    setActiveHomeSection(sectionId);
    if (isHome) {
      navigate(`/#${sectionId}`, { replace: true });
      document.getElementById(sectionId)?.scrollIntoView?.({ behavior: "smooth" });
    } else {
      navigate(`/#${sectionId}`);
    }
  };

  const isSectionActive = (sectionId: HomeSection) =>
    isHome && activeHomeSection === sectionId;
  const isCenteredAuthRoute = location.pathname === "/login" || location.pathname === "/register";

  return (
    <div className="min-h-screen flex flex-col bg-[#faf8f5]">
      <header
        data-hero-overlay={overHero ? "true" : "false"}
        className={`${
          isHome ? "fixed top-0 inset-x-0" : "sticky top-0"
        } z-40 no-print`}
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-slate-950/80 via-slate-950/40 to-transparent transition-opacity duration-300 ${
            overHero ? "opacity-100" : "opacity-0"
          }`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 -z-10 border-b border-slate-200/80 bg-white/95 backdrop-blur-md shadow-sm transition-opacity duration-300 ${
            overHero ? "opacity-0" : "opacity-100"
          }`}
        />
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="shrink-0">
            <BrandMark inverted={overHero} hideSubtitleOnMobile />
          </Link>

          <nav className="hidden md:flex items-center gap-7">
            <NavLink
              to="/"
              end
              onClick={handleHomeNav}
              className={() => navLinkClass({ isActive: isHome && activeHomeSection === "home" })}
            >
              Home
            </NavLink>
            <NavLink to="/menu" className={navLinkClass}>
              Food Menu
            </NavLink>
            <a
              href="/#tables-preview"
              onClick={(e) => handleSectionNav(e, "tables-preview")}
              className={navLinkClass({ isActive: isSectionActive("tables-preview") })}
            >
              Dining
            </a>
            <a
              href="/#about-saffron-lounge"
              onClick={(e) => handleSectionNav(e, "about-saffron-lounge")}
              className={navLinkClass({ isActive: isSectionActive("about-saffron-lounge") })}
            >
              About
            </a>
            <a
              href="/#contact-us"
              onClick={(e) => handleSectionNav(e, "contact-us")}
              className={navLinkClass({ isActive: isSectionActive("contact-us") })}
            >
              Contact
            </a>
            {isAuthenticated && isCustomer && (
              <NavLink to="/orders" className={navLinkClass}>
                My Orders
              </NavLink>
            )}
            {(isAdmin || isStaff) && (
              <NavLink
                to={isAdmin ? "/admin" : "/admin/orders"}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  overHero
                    ? "bg-white/10 text-purple-200 ring-1 ring-purple-300/30 backdrop-blur-md hover:bg-white/20"
                    : "bg-purple-50 text-purple-700 ring-1 ring-purple-600/20 hover:bg-purple-100"
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                {isAdmin ? "Admin Dashboard" : "Staff Portal"}
              </NavLink>
            )}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            {isAuthenticated && isCustomer && (
              <Link
                to="/cart"
                aria-label="Shopping Cart"
                className={`relative inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                  overHero
                    ? "border-white/20 bg-white/10 text-white backdrop-blur-md hover:bg-white/20 hover:border-white/35"
                    : "border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:text-brand-600"
                }`}
              >
                <ShoppingCart className="h-4 w-4" />
                <span>Cart</span>
                {(cart?.total_items ?? 0) > 0 && (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-bold text-white">
                    {cart?.total_items}
                  </span>
                )}
              </Link>
            )}

            {isAuthenticated && user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className={`group inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-brand-500/20 ${
                      overHero
                        ? "border-white/20 bg-white/10 text-white backdrop-blur-md hover:bg-white/20 hover:border-white/35 data-[state=open]:border-brand-400"
                        : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 hover:border-slate-300 data-[state=open]:border-brand-500 data-[state=open]:ring-2 data-[state=open]:ring-brand-500/20"
                    }`}
                  >
                    <UserIcon
                      className={`h-4 w-4 ${overHero ? "text-brand-400" : "text-brand-600"}`}
                    />
                    <span>{user.first_name || user.username}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-150 group-data-[state=open]:rotate-180 ${
                        overHero ? "text-slate-300" : "text-slate-400"
                      }`}
                    />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        @{user.username}
                      </span>
                      <RoleBadge role={user.role} />
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{user.email}</p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem onSelect={() => navigate("/profile")}>
                      <UserIcon className="h-4 w-4 text-slate-500" />
                      <span>My Profile</span>
                    </DropdownMenuItem>
                    {isCustomer && (
                      <DropdownMenuItem onSelect={() => navigate("/orders")}>
                        <Receipt className="h-4 w-4 text-slate-500" />
                        <span>My Orders & Bills</span>
                      </DropdownMenuItem>
                    )}
                    {(isAdmin || isStaff) && (
                      <DropdownMenuItem
                        onSelect={() => navigate(isAdmin ? "/admin" : "/admin/orders")}
                      >
                        <LayoutDashboard className="h-4 w-4 text-purple-600" />
                        <span>{isAdmin ? "Admin Dashboard" : "Staff Portal"}</span>
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive onSelect={handleLogout}>
                    <LogOut className="h-4 w-4" />
                    <span>Sign Out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <div className="flex items-center gap-2.5">
                <Link
                  to="/login"
                  className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                    overHero
                      ? "text-slate-100 hover:bg-white/10 hover:text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-500 transition"
                >
                  Create Account
                </Link>
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileOpen(!mobileOpen)}
            className={`md:hidden rounded-xl p-2 transition ${
              overHero
                ? "text-white hover:bg-white/10"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
            <Link
              to="/"
              onClick={handleHomeNav}
              className="block rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Home
            </Link>
            <Link
              to="/menu"
              onClick={() => setMobileOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Food Menu
            </Link>
            <a
              href="/#tables-preview"
              onClick={(e) => handleSectionNav(e, "tables-preview")}
              className="block rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Dining
            </a>
            <a
              href="/#about-saffron-lounge"
              onClick={(e) => handleSectionNav(e, "about-saffron-lounge")}
              className="block rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              About
            </a>
            <a
              href="/#contact-us"
              onClick={(e) => handleSectionNav(e, "contact-us")}
              className="block rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Contact
            </a>
            {isAuthenticated && isCustomer && (
              <>
                <Link
                  to="/cart"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span>Shopping Cart</span>
                  <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs text-white">
                    {cart?.total_items ?? 0}
                  </span>
                </Link>
                <Link
                  to="/orders"
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  My Orders
                </Link>
              </>
            )}
            {(isAdmin || isStaff) && (
              <Link
                to={isAdmin ? "/admin" : "/admin/orders"}
                onClick={() => setMobileOpen(false)}
                className="block rounded-lg bg-purple-50 px-3 py-2 text-sm font-semibold text-purple-700"
              >
                {isAdmin ? "Admin Dashboard" : "Staff Order Queue"}
              </Link>
            )}
            <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
              {isAuthenticated ? (
                <>
                  <Link
                    to="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Profile ({user?.username})
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      handleLogout();
                    }}
                    className="text-left rounded-lg px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="text-center rounded-xl border border-slate-200 py-2 text-sm font-semibold text-slate-700"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="text-center rounded-xl bg-brand-600 py-2 text-sm font-semibold text-white"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <main className={isCenteredAuthRoute ? "flex-1 flex flex-col" : "flex-1"}>
        <Outlet />
      </main>

      <footer
        className={`border-t border-slate-200 bg-white ${
          isCenteredAuthRoute ? "" : "mt-12"
        } no-print`}
      >
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-slate-500">
          <p>&copy; {new Date().getFullYear()} {SITE_INFO.name}. All rights reserved.</p>
          <p>
            Developed by{" "}
            <a
              href={SITE_INFO.developerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-slate-800 hover:text-brand-600 transition-colors"
            >
              {SITE_INFO.developerName}
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
};
