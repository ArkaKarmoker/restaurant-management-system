import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  ChefHat,
  Edit2,
  MessageSquarePlus,
  Star,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { reviewsApi } from "../api/services";
import { useAuth } from "../context/AuthContext";
import type { FoodReview, ReviewSortOption } from "../types";
import { formatDate } from "../utils/format";
import { Button, buttonVariants } from "./ui/Button";
import { FormField, Input, Textarea } from "./ui/FormControls";
import { InlineDivider } from "./ui/InlineDivider";
import { ConfirmDialog } from "./ui/Modal";
import { SelectDropdown } from "./ui/select";
import { StarRating, StarRatingInput } from "./ui/StarRating";

interface FoodReviewsSectionProps {
  foodId: number;
  foodName: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const FoodReviewsSection: React.FC<FoodReviewsSectionProps> = ({
  foodId,
  foodName,
}) => {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [verifiedOnly, setVerifiedOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<ReviewSortOption>("newest");

  const [composerOpen, setComposerOpen] = useState<boolean>(false);
  const [editingReview, setEditingReview] = useState<FoodReview | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FoodReview | null>(null);
  const [formRating, setFormRating] = useState<number>(5);
  const [formTitle, setFormTitle] = useState<string>("");
  const [formComment, setFormComment] = useState<string>("");

  const { data, isLoading } = useQuery({
    queryKey: ["food-reviews", foodId, { starFilter, verifiedOnly, sortBy }],
    queryFn: () =>
      reviewsApi.getFoodReviews(foodId, {
        rating: starFilter ?? undefined,
        verified: verifiedOnly || undefined,
        sort: sortBy,
      }),
    enabled: Boolean(foodId),
  });

  const invalidateReviewQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["food-reviews", foodId] });
    queryClient.invalidateQueries({ queryKey: ["food", String(foodId)] });
    queryClient.invalidateQueries({ queryKey: ["foods"] });
    queryClient.invalidateQueries({ queryKey: ["admin-reviews"] });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      reviewsApi.createFoodReview(foodId, {
        rating: formRating,
        title: formTitle.trim(),
        comment: formComment.trim(),
      }),
    onSuccess: () => {
      invalidateReviewQueries();
      setComposerOpen(false);
      setFormRating(5);
      setFormTitle("");
      setFormComment("");
      toast.success("Thank you! Your review has been published.");
    },
  });

  const updateMutation = useMutation({
    mutationFn: (id: number) =>
      reviewsApi.updateReview(id, {
        rating: formRating,
        title: formTitle.trim(),
        comment: formComment.trim(),
      }),
    onSuccess: () => {
      invalidateReviewQueries();
      setComposerOpen(false);
      setEditingReview(null);
      setFormRating(5);
      setFormTitle("");
      setFormComment("");
      toast.success("Your review has been updated.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => reviewsApi.deleteReview(id),
    onSuccess: () => {
      invalidateReviewQueries();
      setDeleteTarget(null);
      toast.success("Your review was deleted.");
    },
  });

  const helpfulMutation = useMutation({
    mutationFn: (id: number) => reviewsApi.toggleHelpful(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["food-reviews", foodId] });
    },
  });

  const openNewComposer = () => {
    setEditingReview(null);
    setFormRating(5);
    setFormTitle("");
    setFormComment("");
    setComposerOpen(true);
  };

  const openEditComposer = (review: FoodReview) => {
    setEditingReview(review);
    setFormRating(review.rating);
    setFormTitle(review.title || "");
    setFormComment(review.comment || "");
    setComposerOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (formComment.trim().length < 5) {
      toast.error("Please write at least 5 characters in your review.");
      return;
    }
    if (editingReview) {
      updateMutation.mutate(editingReview.id);
    } else {
      createMutation.mutate();
    }
  };

  const averageRating = data?.average_rating ?? null;
  const reviewCount = data?.review_count ?? 0;
  const breakdown = data?.rating_breakdown ?? { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 };
  const reviews = data?.reviews ?? [];
  const myReview = data?.my_review ?? null;
  const canReview = data?.can_review ?? false;
  const hasVerifiedPurchase = data?.has_verified_purchase ?? false;
  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  return (
    <section
      id="reviews"
      aria-label="Customer reviews and ratings"
      className="mt-12 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-100">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Customer Reviews &amp; Ratings
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Honest feedback from guests who dined on {foodName}
          </p>
        </div>

        {isAuthenticated ? (
          canReview && !composerOpen ? (
            <Button variant="primary" size="md" onClick={openNewComposer}>
              <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
              Write a Review
            </Button>
          ) : myReview && !composerOpen ? (
            <Button variant="secondary" size="md" onClick={() => openEditComposer(myReview)}>
              <Edit2 className="h-4 w-4" aria-hidden="true" />
              Edit My Review
            </Button>
          ) : null
        ) : (
          <Link
            to="/login"
            state={{ from: `/menu/${foodId}` }}
            className={buttonVariants({ variant: "secondary", size: "md" })}
          >
            Sign in to Write a Review
          </Link>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Rating Summary & Clickable 5-to-1 Histogram */}
        <aside className="lg:col-span-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-5">
          <div className="flex items-center gap-4">
            <div className="text-center min-w-[76px]">
              <p className="text-4xl font-extrabold text-slate-900 tabular-nums leading-none">
                {averageRating != null ? averageRating.toFixed(1) : "—"}
              </p>
              <div className="mt-2 flex justify-center">
                <StarRating value={averageRating ?? 0} size="sm" />
              </div>
              <p className="mt-1.5 text-xs font-medium text-slate-500">
                {reviewCount} {reviewCount === 1 ? "review" : "reviews"}
              </p>
            </div>

            <div className="flex-1 space-y-2 border-l border-slate-200 pl-4">
              {(["5", "4", "3", "2", "1"] as const).map((starKey) => {
                const count = breakdown[starKey] ?? 0;
                const pct = reviewCount > 0 ? Math.round((count / reviewCount) * 100) : 0;
                const starNum = Number(starKey);
                const isActive = starFilter === starNum;

                return (
                  <button
                    key={starKey}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setStarFilter((prev) => (prev === starNum ? null : starNum))}
                    className={`group flex w-full items-center gap-2 rounded-lg px-1.5 py-0.5 text-xs transition ${
                      isActive ? "bg-amber-100/80 ring-1 ring-amber-400/50" : "hover:bg-slate-200/60"
                    }`}
                  >
                    <span className="inline-flex w-8 items-center justify-end gap-0.5 font-bold text-slate-700 tabular-nums">
                      {starKey}
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                    </span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                      <span
                        className="block h-full rounded-full bg-amber-400 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </span>
                    <span className="w-7 text-right font-semibold text-slate-500 tabular-nums">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Click any star row above to filter reviews by rating.{" "}
            <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> Verified Order
            </span>{" "}
            badges are automatically awarded to guests who ordered this dish.
          </p>
        </aside>

        {/* Right: Composer + Filter Toolbar + Review Feed */}
        <div className="lg:col-span-8 space-y-5">
          {/* Write / Edit Review Form */}
          {composerOpen && (
            <form
              onSubmit={handleSubmit}
              className="rounded-2xl border border-brand-200 bg-brand-50/30 p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {editingReview ? "Update Your Review" : `Rate ${foodName}`}
                  </h3>
                  {hasVerifiedPurchase && (
                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Your review will carry a Verified Order badge
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Close review form"
                  onClick={() => {
                    setComposerOpen(false);
                    setEditingReview(null);
                  }}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-600 transition"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  Your Rating <span className="text-rose-500">*</span>
                </span>
                <StarRatingInput
                  value={formRating}
                  onChange={setFormRating}
                  disabled={isSubmitting}
                />
              </div>

              <FormField label="Headline (Optional)" htmlFor="review-title-input">
                <Input
                  id="review-title-input"
                  value={formTitle}
                  maxLength={120}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Summarize your experience in a few words..."
                />
              </FormField>

              <FormField label="Your Review" htmlFor="review-comment-input" required>
                <Textarea
                  id="review-comment-input"
                  rows={3}
                  required
                  minLength={5}
                  maxLength={2000}
                  value={formComment}
                  onChange={(e) => setFormComment(e.target.value)}
                  placeholder="How were the flavor, freshness, portion size, and spice level?"
                />
              </FormField>

              <div className="flex justify-end gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={isSubmitting}
                  onClick={() => {
                    setComposerOpen(false);
                    setEditingReview(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={isSubmitting || formComment.trim().length < 5}
                >
                  {isSubmitting
                    ? "Saving..."
                    : editingReview
                      ? "Save Changes"
                      : "Publish Review"}
                </Button>
              </div>
            </form>
          )}

          {/* Filter & Sort Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setStarFilter(null);
                  setVerifiedOnly(false);
                }}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  starFilter === null && !verifiedOnly
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                All ({reviewCount})
              </button>
              <button
                type="button"
                aria-pressed={verifiedOnly}
                onClick={() => setVerifiedOnly((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  verifiedOnly
                    ? "bg-emerald-600 text-white"
                    : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                }`}
              >
                <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Verified Orders
              </button>
              {starFilter !== null && (
                <button
                  type="button"
                  onClick={() => setStarFilter(null)}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-200 transition"
                >
                  {starFilter} ★ Only
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>

            <SelectDropdown
              value={sortBy}
              onValueChange={(v) => setSortBy(v as ReviewSortOption)}
              ariaLabel="Sort reviews"
              size="sm"
              className="w-44"
              options={[
                { value: "newest", label: "Most Recent" },
                { value: "helpful", label: "Most Helpful" },
                { value: "highest", label: "Highest Rated" },
                { value: "lowest", label: "Lowest Rated" },
              ]}
            />
          </div>

          {/* Reviews Feed */}
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 2 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-32 rounded-2xl border border-slate-200 bg-slate-50 animate-pulse"
                />
              ))}
            </div>
          ) : reviews.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-10 px-4 text-center">
              <Star className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
              <p className="mt-2 text-sm font-bold text-slate-700">
                {starFilter !== null || verifiedOnly
                  ? "No reviews match this filter"
                  : "No reviews yet for this dish"}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {starFilter !== null || verifiedOnly
                  ? "Try clearing the active filter to view all guest reviews."
                  : "Be the first guest to share your tasting notes!"}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {reviews.map((review) => (
                <article
                  key={review.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-extrabold text-brand-700">
                        {getInitials(review.user_name)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {review.user_name}
                          </p>
                          {review.is_verified_purchase && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                              <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                              Verified Order
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <StarRating value={review.rating} size="xs" />
                          <span className="text-xs text-slate-400">
                            {formatDate(review.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {review.is_owner && (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditComposer(review)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition"
                        >
                          <Edit2 className="h-3 w-3" aria-hidden="true" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(review)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-100 transition"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" /> Delete
                        </button>
                      </div>
                    )}
                  </div>

                  {review.title && (
                    <h4 className="mt-3 text-sm font-extrabold text-slate-900">{review.title}</h4>
                  )}
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 whitespace-pre-line">
                    {review.comment}
                  </p>

                  {/* Official Restaurant Owner Reply */}
                  {review.admin_reply && (
                    <div className="mt-4 rounded-xl border border-brand-100 bg-brand-50/50 p-3.5">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-brand-800">
                        <ChefHat className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
                        <span>Saffron Lounge Kitchen</span>
                        {review.admin_replied_at && (
                          <>
                            <InlineDivider size="xs" />
                            <span className="font-normal text-slate-400">
                              {formatDate(review.admin_replied_at)}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                        {review.admin_reply}
                      </p>
                    </div>
                  )}

                  {/* Helpful Upvote Row */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <button
                      type="button"
                      disabled={review.is_owner || helpfulMutation.isPending}
                      aria-pressed={review.is_helpful}
                      onClick={() => {
                        if (!isAuthenticated) {
                          toast.info("Please sign in to mark reviews as helpful.");
                          return;
                        }
                        helpfulMutation.mutate(review.id);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50 disabled:cursor-default ${
                        review.is_helpful
                          ? "bg-brand-50 text-brand-700 ring-1 ring-brand-500/30"
                          : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      }`}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                      Helpful{review.helpful_count > 0 ? ` (${review.helpful_count})` : ""}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Delete Own Review Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Your Review"
        description="Are you sure you want to remove your review for this dish? You can always post a new review later."
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </section>
  );
};
