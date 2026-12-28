import React from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Armchair,
  ArrowRight,
  CheckCircle2,
  ChefHat,
  Clock,
  ExternalLink,
  Flame,
  Lock,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { menuApi, tablesApi } from "../../api/services";
import { CategoryIcon } from "../../components/CategoryIcon";
import { FoodCard } from "../../components/FoodCard";
import { DiningTableIcon } from "../../components/icons/DiningTableIcon";
import { buttonVariants } from "../../components/ui/Button";
import { InlineDivider } from "../../components/ui/InlineDivider";
import { MediaPlaybackButton } from "../../components/ui/MediaPlaybackButton";
import { SimpleTooltip } from "../../components/ui/tooltip";
import { SITE_INFO } from "../../constants/site";
import { selectBalancedFeaturedFoods } from "../../utils/featured";
import {
  CategoryGridSkeleton,
  FoodCardGridSkeleton,
  TableFloorSkeleton,
} from "../../components/ui/Skeleton";
import { TableStatusBadge } from "../../components/StatusBadge";

const HERO_VIDEO_SRC = "/videos/hero-ambience.mp4";
const ABOUT_VIDEO_SRC = "/videos/about-tour.mp4";

const ABOUT_GALLERY = [
  {
    id: "main-dining",
    tag: "Window & Brass Hall",
    title: "Main Dining Hall",
    description:
      "Rich dark walnut tables, tufted leather booths, warm brushed-brass domes, and twilight garden views.",
    imageSrc: "/images/about/main-dining.jpg",
  },
  {
    id: "open-kitchen",
    tag: "Live Culinary Craft",
    title: "Open Chef Kitchen & Wood-Fired Hearth",
    description:
      "Watch our culinary team hand-stretch 48-hour dough beside glowing hearth flames and plate signature dishes fresh to order.",
    imageSrc: "/images/about/open-kitchen.jpg",
  },
  {
    id: "garden-patio",
    tag: "Twilight Courtyard",
    title: "Serene Candlelit Garden Patio",
    description:
      "Dine beneath warm festoon lights and lush foliage around our central firebowl for relaxed evening gatherings.",
    imageSrc: "/images/about/garden-patio.jpg",
  },
  {
    id: "vip-lounge",
    tag: "Private Gatherings",
    title: "Private VIP Dining Lounge",
    description:
      "Wood-paneled intimacy with handcrafted citrus sparklers, flickering pillar candles, and dedicated table hospitality.",
    imageSrc: "/images/about/vip-lounge.jpg",
  },
];

function safePlayMedia(
  video: HTMLVideoElement | null,
  onBlocked?: () => void
) {
  if (!video) return;
  const playPromise = video.play?.();
  if (playPromise && typeof playPromise.catch === "function") {
    playPromise.catch(() => onBlocked?.());
  }
}

export const HomePage: React.FC = () => {
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const aboutVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const [isVideoPlaying, setIsVideoPlaying] = React.useState(!prefersReducedMotion);
  const [isAboutPlaying, setIsAboutPlaying] = React.useState(!prefersReducedMotion);
  const [isAboutMuted, setIsAboutMuted] = React.useState(true);

  React.useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.defaultMuted = true;
    video.muted = true;
    if (!prefersReducedMotion) {
      safePlayMedia(video, () => setIsVideoPlaying(false));
    }
  }, [prefersReducedMotion]);

  React.useEffect(() => {
    const aboutVideo = aboutVideoRef.current;
    if (!aboutVideo) return;
    aboutVideo.defaultMuted = true;
    aboutVideo.muted = isAboutMuted;
  }, [isAboutMuted]);

  React.useEffect(() => {
    const aboutVideo = aboutVideoRef.current;
    if (!aboutVideo || prefersReducedMotion || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          safePlayMedia(aboutVideo, () => setIsAboutPlaying(false));
          setIsAboutPlaying(true);
        } else {
          aboutVideo.pause?.();
          setIsAboutPlaying(false);
        }
      },
      { threshold: 0.35 }
    );
    observer.observe(aboutVideo);
    return () => observer.disconnect();
  }, [prefersReducedMotion]);

  const toggleMediaPlayback = (
    ref: React.RefObject<HTMLVideoElement | null>,
    currentlyPlaying: boolean,
    setPlaying: React.Dispatch<React.SetStateAction<boolean>>
  ) => {
    const media = ref.current;
    if (!media) return;
    if (currentlyPlaying) {
      media.pause?.();
      setPlaying(false);
    } else {
      safePlayMedia(media, () => setPlaying(false));
      setPlaying(true);
    }
  };

  const toggleAboutMute = () => {
    const aboutVideo = aboutVideoRef.current;
    const nextMuted = !isAboutMuted;
    if (aboutVideo) {
      aboutVideo.muted = nextMuted;
    }
    setIsAboutMuted(nextMuted);
  };

  const { data: categories = [], isLoading: categoriesLoading } = useQuery({
    queryKey: ["categories"],
    queryFn: () => menuApi.getCategories(),
  });

  const hasCategoryHierarchy = categories.some(
    (c) => Boolean(c.parent) || (c.subcategories_count ?? 0) > 0
  );

  const { data: categoryTree = [] } = useQuery({
    queryKey: ["category-tree"],
    queryFn: () => menuApi.getCategoryTree(),
    enabled: hasCategoryHierarchy,
  });

  const homeCategories = React.useMemo(() => {
    if (hasCategoryHierarchy && categoryTree.length > 0) {
      return categoryTree.map((node) => ({
        id: node.id,
        name: node.name,
        icon: node.icon,
        availableCount: node.total_available_food_count,
      }));
    }
    const roots = hasCategoryHierarchy
      ? categories.filter((c) => !c.parent)
      : categories;
    return roots.map((cat) => {
      const childSum = hasCategoryHierarchy
        ? categories
            .filter((c) => c.parent === cat.id)
            .reduce((sum, ch) => sum + ch.available_food_count, 0)
        : 0;
      return {
        id: cat.id,
        name: cat.name,
        icon: cat.icon,
        availableCount: cat.available_food_count + childSum,
      };
    });
  }, [categories, categoryTree, hasCategoryHierarchy]);

  const { data: foods = [], isLoading: foodsLoading } = useQuery({
    queryKey: ["foods", { featured: true }],
    queryFn: () => menuApi.getFoods(),
  });

  const { data: tables = [], isLoading: tablesLoading } = useQuery({
    queryKey: ["tables"],
    queryFn: () => tablesApi.getTables(),
  });

  const location = useLocation();

  React.useEffect(() => {
    if (!location.hash) return;
    const target = document.getElementById(location.hash.slice(1));
    target?.scrollIntoView?.({ behavior: "smooth" });
  }, [location.hash, tables.length]);

  const displayFoods = React.useMemo(
    () => selectBalancedFeaturedFoods(foods, categories, 9),
    [foods, categories]
  );
  const availableTables = tables.filter((t) => t.status === "Available").length;

  return (
    <div>
      {/* Hero Banner */}
      <section className="relative flex min-h-[620px] lg:min-h-[680px] items-center overflow-hidden bg-slate-950 text-white">
        {/* Fallback ambient radial gradient while video buffers or if playback fails */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-brand-700/35 via-slate-900 to-slate-950"
        />

        {/* Ambient hero background video */}
        <video
          ref={videoRef}
          src={HERO_VIDEO_SRC}
          autoPlay={!prefersReducedMotion}
          loop
          muted
          playsInline
          preload="auto"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full scale-[1.02] object-cover object-[72%_center] md:object-center"
        />

        {/* Subtle mobile-only legibility wash; desktop shows natural un-dimmed video */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-slate-950/35 md:hidden"
        />

        <div className="relative z-10 mx-auto w-full max-w-7xl px-4 pt-28 pb-24 sm:px-6 lg:px-8 lg:pt-32 lg:pb-28">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-500/20 px-3.5 py-1 text-xs font-semibold text-brand-200 ring-1 ring-brand-400/35 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5" /> Freshly Crafted Culinary Experience
            </span>
            <h1 className="mt-5 font-display text-4xl font-bold tracking-tight drop-shadow-sm sm:text-5xl lg:text-6xl">
              Order Artisan Dishes &{" "}
              <span className="text-brand-400">Dine Seamlessly.</span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-200 leading-relaxed drop-shadow-sm">
              Browse our chef-curated menu, pick an open dining table or order takeaway, track
              kitchen preparation live, and settle your bill effortlessly.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/menu"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-brand-600/30 hover:bg-brand-500 transition"
              >
                Explore Full Menu
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#tables-preview"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-slate-950/55 px-5 py-3.5 text-sm font-semibold text-slate-100 backdrop-blur-md hover:bg-slate-900/75 transition"
              >
                <Armchair className="h-4 w-4 text-emerald-400" />
                {tablesLoading ? (
                  <span
                    aria-hidden="true"
                    className="skeleton-shimmer inline-block h-4 w-28 rounded bg-white/20"
                  />
                ) : (
                  <>{availableTables} Tables Open Now</>
                )}
              </a>
            </div>
          </div>

          <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl">
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 backdrop-blur-md p-4 flex items-center gap-3.5 shadow-lg">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/20 text-brand-400">
                <ChefHat className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold">
                  {foodsLoading ? (
                    <span
                      aria-hidden="true"
                      className="skeleton-shimmer inline-block h-4 w-32 rounded bg-white/20 align-middle"
                    />
                  ) : (
                    <>{foods.length}+ Signature Dishes</>
                  )}
                </p>
                <p className="text-xs text-slate-300">Made fresh upon order</p>
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 backdrop-blur-md p-4 flex items-center gap-3.5 shadow-lg">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold">Live Order Tracking</p>
                <p className="text-xs text-slate-300">From kitchen to table</p>
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 backdrop-blur-md p-4 flex items-center gap-3.5 shadow-lg">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold">Instant Digital Billing</p>
                <p className="text-xs text-slate-300">Cash, Card & Mobile Banking</p>
              </div>
            </div>
          </div>
        </div>

        {/* Subtle ambient playback control for accessibility */}
        <MediaPlaybackButton
          isPlaying={isVideoPlaying}
          onToggle={() => toggleMediaPlayback(videoRef, isVideoPlaying, setIsVideoPlaying)}
          pauseAriaLabel="Pause background video"
          playAriaLabel="Play background video"
          pauseText="Pause Ambience"
          playText="Play Ambience"
          hideTextOnMobile
          className="absolute bottom-11 right-5 z-20"
        />
      </section>

      {/* Smooth architectural transition bridge into warm alabaster canvas */}
      <div className="relative z-20 -mt-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-16 rounded-t-[2rem] shadow-[0_-12px_32px_-12px_rgba(2,6,23,0.4)]"
        />
        <div className="relative rounded-t-[2rem] bg-[#faf8f5] pt-8 sm:pt-10">
        {/* Categories Section */}
        {(categoriesLoading || categories.length > 0) && (
          <section className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between mb-6">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                Browse by Category
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Filter dishes across our specialized kitchen stations
              </p>
            </div>
            <Link
              to="/menu"
              className="text-sm font-semibold text-brand-600 hover:text-brand-700"
            >
              View all &rarr;
            </Link>
          </div>
          {categoriesLoading ? (
            <CategoryGridSkeleton count={6} />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
              {homeCategories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/menu?category=${cat.id}`}
                  className="group rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm hover:border-brand-400 hover:shadow transition"
                >
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 group-hover:bg-brand-600 group-hover:text-white transition">
                    <CategoryIcon icon={cat.icon} name={cat.name} className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-900 group-hover:text-brand-600">
                    {cat.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {cat.availableCount} available
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Featured Dishes */}
      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Chef's Featured Dishes
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Guest favorites prepared fresh right now
            </p>
          </div>
          <Link
            to="/menu"
            className="text-sm font-semibold text-brand-600 hover:text-brand-700"
          >
            Full Menu &rarr;
          </Link>
        </div>

        {foodsLoading ? (
          <FoodCardGridSkeleton count={6} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayFoods.map((food) => (
              <FoodCard key={food.id} food={food} />
            ))}
          </div>
        )}
      </section>

      {/* Live Dining Floor Preview */}
      {(tablesLoading || tables.length > 0) && (
        <section
          id="tables-preview"
          className="scroll-mt-20 mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8"
        >
          {tablesLoading ? (
            <TableFloorSkeleton count={16} />
          ) : (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div className="flex items-start sm:items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-600/20">
                  <DiningTableIcon className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    Live Dining Room Availability
                  </h2>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Planning to dine in? Pick any available table during checkout.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-600/20 self-start">
                {availableTables} of {tables.length} Tables Available
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
              {tables.map((tbl) => (
                <div
                  key={tbl.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-center transition hover:bg-white hover:shadow-sm"
                >
                  <p className="text-sm font-extrabold text-slate-900">{tbl.table_number}</p>
                  <p className="text-xs text-slate-500">{tbl.seating_capacity} Seats</p>
                  <p className="mt-0.5 mb-2.5 truncate text-[11px] font-medium text-slate-400">
                    {tbl.location || "Main Dining"}
                  </p>
                  <TableStatusBadge status={tbl.status} />
                </div>
              ))}
            </div>
          </div>
          )}
        </section>
      )}

      {/* About Saffron Lounge & Ambience Showcase */}
      <section
        id="about-saffron-lounge"
        className="scroll-mt-20 mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-600/20">
              <Sparkles className="h-3.5 w-3.5" /> Inside Saffron Lounge
            </span>
            <h2 className="mt-3 font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Crafted Ambience, Culinary Theatre
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Step inside our walnut-and-brass dining room, open hearth kitchen, and twilight garden patio
            </p>
          </div>
          <Link
            to="/menu"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700 self-start sm:self-end"
          >
            Explore the Kitchen Menu
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Full Navbar-Width Cinema Tour Video Card */}
        <div className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-slate-950 shadow-xl">
          <video
            ref={aboutVideoRef}
            src={ABOUT_VIDEO_SRC}
            autoPlay={!prefersReducedMotion}
            loop
            muted={isAboutMuted}
            playsInline
            preload="metadata"
            aria-label="Saffron Lounge architectural dining tour video"
            className="aspect-video w-full object-cover"
          />

          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-slate-950/55 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />

          <div className="absolute top-4 left-4 sm:top-5 sm:left-6 pointer-events-none">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-slate-950/55 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md">
              <Flame className="h-3.5 w-3.5 text-brand-400" />
              <span>Architectural Tour</span>
              <InlineDivider tone="dark" size="xs" />
              <span>Dining &amp; Hearth</span>
            </span>
          </div>

          <div className="absolute bottom-4 right-4 sm:bottom-5 sm:right-6 flex items-center gap-2">
            <MediaPlaybackButton
              isPlaying={isAboutPlaying}
              onToggle={() =>
                toggleMediaPlayback(aboutVideoRef, isAboutPlaying, setIsAboutPlaying)
              }
              pauseAriaLabel="Pause tour video"
              playAriaLabel="Play tour video"
              pauseText="Pause Tour"
              playText="Play Tour"
            />

            <SimpleTooltip content={isAboutMuted ? "Unmute video" : "Mute video"} side="top">
              <button
                type="button"
                onClick={toggleAboutMute}
                aria-label={isAboutMuted ? "Unmute tour video" : "Mute tour video"}
                aria-pressed={!isAboutMuted}
                className="inline-flex items-center justify-center rounded-full border border-white/20 bg-slate-950/65 p-1.5 text-white backdrop-blur-md hover:bg-slate-900/85 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
              >
                {isAboutMuted ? (
                  <VolumeX className="h-4 w-4 text-slate-300" />
                ) : (
                  <Volume2 className="h-4 w-4 text-brand-400" />
                )}
              </button>
            </SimpleTooltip>
          </div>
        </div>

        {/* Curated Architectural Photo Gallery Grid */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          {ABOUT_GALLERY.map((item) => (
            <figure
              key={item.id}
              className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="aspect-[16/10] w-full overflow-hidden bg-slate-900">
                <img
                  src={item.imageSrc}
                  alt={item.title}
                  className="h-full w-full object-cover group-hover:scale-[1.03] transition duration-500"
                />
              </div>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent" />
              <figcaption className="absolute inset-x-0 bottom-0 p-5 sm:p-6 text-white">
                <span className="inline-block rounded-full bg-brand-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-brand-200 ring-1 ring-brand-400/35 backdrop-blur-sm">
                  {item.tag}
                </span>
                <h3 className="mt-2 font-display text-lg sm:text-xl font-bold tracking-tight">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-slate-200/90 leading-relaxed line-clamp-2">
                  {item.description}
                </p>
              </figcaption>
            </figure>
          ))}
        </div>

        {/* Editorial Story & Restaurant Highlights */}
        <div
          id="contact-us"
          className="scroll-mt-24 mt-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7">
              <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
                Our Story & Hospitality
              </p>
              <h3 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-900">
                From Flame-Blistered Hearth to Candlelit Table
              </h3>
              <div className="mt-4 space-y-3.5 font-editorial text-slate-600 text-[15px] sm:text-base leading-relaxed">
                <p>
                  At <strong className="font-semibold text-slate-900">Saffron Lounge</strong>, every evening begins with the aroma of glowing orchard wood, hand-pulled sourdough fermenting for 48 hours, and slow-simmered saffron infusions crafted in small batches inside our open marble kitchen.
                </p>
                <p>
                  Our culinary team focuses on vibrant, wholesome hospitality—preparing exclusively <strong className="font-semibold text-slate-800">char-grilled chicken, slow-braised mutton, pan-seared Atlantic salmon</strong>, artisan wood-fired pizzas, and jewel-toned mocktails designed for unhurried conversation in our main dining hall or twilight courtyard patio.
                </p>
              </div>
            </div>

            <div className="lg:col-span-5 lg:border-l lg:border-slate-100 lg:pl-8 space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">Four Distinct Dining Zones</p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Window Side
                    <InlineDivider size="xs" spaced />
                    Main Dining Hall
                    <InlineDivider size="xs" spaced />
                    Twilight Garden Patio
                    <InlineDivider size="xs" spaced />
                    Private VIP Lounge
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <ChefHat className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">Open-Kitchen Transparency</p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Wood-fired pizzas, sealed dum biryanis, and plated entrees made fresh upon order
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">{SITE_INFO.hours}</p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Dine-In, Takeaway & Doorstep Delivery with seamless digital billing
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                  <Phone className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">Reservations & Contact</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <a
                      href={SITE_INFO.phoneHref}
                      className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-brand-600 transition-colors"
                    >
                      {SITE_INFO.phone}
                    </a>
                    <InlineDivider size="xs" />
                    <a
                      href={SITE_INFO.emailHref}
                      className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-brand-600 transition-colors"
                    >
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      {SITE_INFO.email}
                    </a>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <Link
                  to="/menu"
                  className={buttonVariants({ variant: "dark", size: "lg", className: "px-5" })}
                >
                  Browse Full Menu & Order
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>

          {/* Embedded Google Map */}
          <div className="mt-8 border-t border-slate-100 pt-7">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-2 text-sm">
                <MapPin className="h-4 w-4 text-brand-600 shrink-0" />
                <span className="font-bold text-slate-900">Find Us</span>
                <InlineDivider size="sm" />
                <span className="text-slate-500">{SITE_INFO.address}</span>
              </div>
              <a
                href={SITE_INFO.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:text-brand-700 transition-colors self-start sm:self-auto"
              >
                Open in Google Maps
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-inner">
              <iframe
                title="Saffron Lounge location on Google Maps"
                src={SITE_INFO.mapsEmbedUrl}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
                className="h-64 sm:h-72 w-full border-0"
              />
            </div>
          </div>

          {/* Quick Links & Hospitality Policies */}
          <div className="mt-7 border-t border-slate-100 pt-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Quick Links
              </p>
              <nav aria-label="Quick links" className="mt-2.5 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-slate-600">
                <Link to="/menu" className="hover:text-brand-600 transition-colors">
                  Food Menu
                </Link>
                <a href="/#tables-preview" className="hover:text-brand-600 transition-colors">
                  Live Dining Tables
                </a>
                <Link to="/cart" className="hover:text-brand-600 transition-colors">
                  Shopping Cart
                </Link>
                <Link to="/orders" className="hover:text-brand-600 transition-colors">
                  My Orders
                </Link>
              </nav>
            </div>

            <div className="sm:text-right">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Policies &amp; Legal
              </p>
              <nav
                aria-label="Policies and legal links"
                className="mt-2.5 flex flex-wrap sm:justify-end gap-x-5 gap-y-2 text-xs font-semibold text-slate-600"
              >
                <Link to="/terms" className="hover:text-brand-600 transition-colors">
                  Terms of Service
                </Link>
                <Link to="/privacy" className="hover:text-brand-600 transition-colors">
                  Privacy Policy
                </Link>
                <Link to="/refund-policy" className="hover:text-brand-600 transition-colors">
                  Refund Policy
                </Link>
              </nav>
            </div>
          </div>

          {/* Accepted Payment Methods */}
          <div className="mt-6 border-t border-slate-100 pt-5 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <Lock className="h-3 w-3 text-emerald-600" aria-hidden="true" />
              Pay securely with
            </span>
            <div
              className="flex flex-wrap items-center justify-center gap-3"
              aria-label="Accepted payment methods"
            >
              {[
                { name: "Visa", src: "/images/payments/visa.png" },
                { name: "Mastercard", src: "/images/payments/mastercard.png" },
                { name: "American Express", src: "/images/payments/amex.png" },
                { name: "Apple Pay", src: "/images/payments/apple-pay.png" },
                { name: "Google Pay", src: "/images/payments/google-pay.png" },
                { name: "Stripe", src: "/images/payments/stripe.png" },
                { name: "bKash", src: "/images/payments/bkash.png" },
                { name: "SSLCommerz", src: "/images/payments/sslcommerz.png" },
                { name: "Diners Club", src: "/images/payments/dinersclub.png" },
                { name: "JCB", src: "/images/payments/jcb.png" },
                { name: "UnionPay", src: "/images/payments/unionpay.png" },
              ].map((method) => (
                <SimpleTooltip key={method.name} content={method.name} side="top">
                  <img
                    src={method.src}
                    alt={method.name}
                    className="h-6 w-auto object-contain cursor-default"
                    loading="lazy"
                  />
                </SimpleTooltip>
              ))}
            </div>
          </div>
        </div>
      </section>
        </div>
      </div>
    </div>
  );
};
