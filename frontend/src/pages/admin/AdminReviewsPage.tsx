import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  ChefHat,
  Eye,
  EyeOff,
  ExternalLink,
  MessageSquareReply,
  Star,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { reviewsApi } from "../../api/services";
import { EmptyState } from "../../components/StateViews";
import { AdminPageHeader } from "../../components/ui/AdminPageHeader";
import { Button } from "../../components/ui/Button";
import { FormField, Textarea } from "../../components/ui/FormControls";
import { ConfirmDialog, Modal } from "../../components/ui/Modal";
import { RowActionButton } from "../../components/ui/RowActionButton";
import { AdminTableSkeleton } from "../../components/ui/Skeleton";
import { StarRating } from "../../components/ui/StarRating";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/Table";
import { TablePagination } from "../../components/ui/TablePagination";
import { TableToolbar } from "../../components/ui/TableToolbar";
import { usePagination } from "../../hooks/usePagination";
import { useTableSort } from "../../hooks/useTableSort";
import type { FoodReview } from "../../types";
import { downloadTableCsv, type CsvColumn } from "../../utils/csv";
import { formatDate, formatDateTime } from "../../utils/format";

const REVIEW_CSV_COLUMNS: CsvColumn<FoodReview>[] = [
  { header: "ID", value: (r) => r.id },
  { header: "Dish", value: (r) => r.food_name },
  { header: "Customer", value: (r) => r.user_name },
  { header: "Rating", value: (r) => r.rating },
  { header: "Headline", value: (r) => r.title },
  { header: "Comment", value: (r) => r.comment },
  { header: "Verified Order", value: (r) => (r.is_verified_purchase ? "Yes" : "No") },
  { header: "Visibility", value: (r) => (r.is_approved ? "Published" : "Hidden") },
  { header: "Kitchen Reply", value: (r) => r.admin_reply },
  { header: "Helpful Votes", value: (r) => r.helpful_count },
  { header: "Submitted At", value: (r) => formatDateTime(r.created_at) },
];

const REVIEW_SORT_ACCESSORS = {
  dish: (r: FoodReview) => r.food_name,
  reviewer: (r: FoodReview) => r.user_name,
  rating: (r: FoodReview) => r.rating,
  helpful: (r: FoodReview) => r.helpful_count,
  status: (r: FoodReview) => (r.is_approved ? "Published" : "Hidden"),
  date: (r: FoodReview) => r.created_at,
};

export const AdminReviewsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [ratingFilter, setRatingFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [replyFilter, setReplyFilter] = useState("");
  const [replyTarget, setReplyTarget] = useState<FoodReview | null>(null);
  const [replyText, setReplyText] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<FoodReview | null>(null);

  const { data: allReviews = [], isLoading } = useQuery({
    queryKey: ["admin-reviews"],
    queryFn: () => reviewsApi.listReviews(),
  });

  const filteredReviews = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allReviews.filter((r) => {
      if (ratingFilter && r.rating !== Number(ratingFilter)) return false;
      if (statusFilter === "published" && !r.is_approved) return false;
      if (statusFilter === "hidden" && r.is_approved) return false;
      if (replyFilter === "replied" && !r.admin_reply) return false;
      if (replyFilter === "unreplied" && Boolean(r.admin_reply)) return false;
      if (!q) return true;
      return (
        r.food_name.toLowerCase().includes(q) ||
        r.user_name.toLowerCase().includes(q) ||
        r.user_username.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q)
      );
    });
  }, [allReviews, search, ratingFilter, statusFilter, replyFilter]);

  const {
    sortedItems: sortedReviews,
    sortResetKey,
    getSortProps,
  } = useTableSort(filteredReviews, REVIEW_SORT_ACCESSORS);

  const { paginatedItems: pagedReviews, paginationProps } = usePagination(sortedReviews, {
    resetDeps: [search, ratingFilter, statusFilter, replyFilter, sortResetKey],
  });

  const kpis = useMemo(() => {
    const total = allReviews.length;
    const published = allReviews.filter((r) => r.is_approved);
    const avg =
      published.length > 0
        ? published.reduce((sum, r) => sum + r.rating, 0) / published.length
        : 0;
    const awaitingReply = published.filter((r) => !r.admin_reply).length;
    return {
      total,
      publishedCount: published.length,
      hiddenCount: total - published.length,
      avg,
      awaitingReply,
    };
  }, [allReviews]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-reviews"] });
    queryClient.invalidateQueries({ queryKey: ["food-reviews"] });
    queryClient.invalidateQueries({ queryKey: ["foods"] });
  };

  const moderateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: { is_approved?: boolean; admin_reply?: string };
    }) => reviewsApi.updateReview(id, payload),
    onSuccess: (updated, vars) => {
      invalidateAll();
      if ("admin_reply" in vars.payload) {
        setReplyTarget(null);
        setReplyText("");
        toast.success(
          updated.admin_reply
            ? "Kitchen reply published"
            : "Kitchen reply removed"
        );
      } else {
        toast.success(updated.is_approved ? "Review published" : "Review hidden from storefront");
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => reviewsApi.deleteReview(id),
    onSuccess: () => {
      invalidateAll();
      setDeleteTarget(null);
      toast.success("Review deleted");
    },
  });

  const openReplyModal = (review: FoodReview) => {
    setReplyTarget(review);
    setReplyText(review.admin_reply || "");
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Customer Reviews & Moderation"
        description="Monitor dish ratings, publish or hide reviews, and respond as Saffron Lounge Kitchen"
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
            Average Rating
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {kpis.publishedCount > 0 ? kpis.avg.toFixed(1) : "—"}
            </span>
            <StarRating value={kpis.avg} size="sm" />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Total Reviews
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
            {kpis.total}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
            Published / Hidden
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-800 tabular-nums">
            {kpis.publishedCount}{" "}
            <span className="text-sm font-semibold text-slate-500">/ {kpis.hiddenCount} hidden</span>
          </p>
        </div>
        <div className="rounded-2xl border border-brand-200 bg-brand-50/50 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-brand-800">
            Awaiting Reply
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-brand-700 tabular-nums">
            {kpis.awaitingReply}
          </p>
        </div>
      </div>

      <TableToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search dish, guest, or review..."
        filters={[
          {
            id: "rating",
            value: ratingFilter,
            onValueChange: setRatingFilter,
            ariaLabel: "Filter by star rating",
            className: "min-w-[140px]",
            options: [
              { value: "", label: "All Ratings" },
              { value: "5", label: "5 Stars" },
              { value: "4", label: "4 Stars" },
              { value: "3", label: "3 Stars" },
              { value: "2", label: "2 Stars" },
              { value: "1", label: "1 Star" },
            ],
          },
          {
            id: "status",
            value: statusFilter,
            onValueChange: setStatusFilter,
            ariaLabel: "Filter by visibility",
            className: "min-w-[140px]",
            options: [
              { value: "", label: "All Visibility" },
              { value: "published", label: "Published" },
              { value: "hidden", label: "Hidden" },
            ],
          },
          {
            id: "reply",
            value: replyFilter,
            onValueChange: setReplyFilter,
            ariaLabel: "Filter by reply status",
            className: "min-w-[150px]",
            options: [
              { value: "", label: "All Replies" },
              { value: "replied", label: "Replied" },
              { value: "unreplied", label: "Needs Reply" },
            ],
          },
        ]}
      />

      {isLoading ? (
        <AdminTableSkeleton
          label="Loading customer reviews"
          columns={[
            { header: "Dish", kind: "stack" },
            { header: "Reviewer", kind: "stack" },
            { header: "Rating", kind: "pill" },
            { header: "Review", kind: "stack" },
            { header: "Visibility", kind: "pill", align: "center" },
            { header: "Actions", kind: "action", align: "right" },
          ]}
        />
      ) : sortedReviews.length === 0 ? (
        <EmptyState
          title="No reviews found"
          description="Try adjusting your search or filter criteria."
        />
      ) : (
        <TableContainer
          footer={
            <TablePagination
              {...paginationProps}
              onExportCsv={() =>
                downloadTableCsv({
                  filename: "saffron-lounge-reviews.csv",
                  columns: REVIEW_CSV_COLUMNS,
                  rows: sortedReviews,
                })
              }
            />
          }
        >
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead {...getSortProps("dish")}>Dish</TableHead>
                <TableHead {...getSortProps("reviewer")}>Guest</TableHead>
                <TableHead {...getSortProps("rating")}>Rating</TableHead>
                <TableHead>Review &amp; Reply</TableHead>
                <TableHead className="text-center" {...getSortProps("status")}>
                  Visibility
                </TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedReviews.map((review) => (
                <TableRow key={review.id}>
                  <TableCell>
                    <Link
                      to={`/menu/${review.food_item}#reviews`}
                      className="inline-flex items-center gap-1 font-bold text-slate-900 hover:text-brand-600 transition max-w-[180px]"
                    >
                      <span className="truncate">{review.food_name}</span>
                      <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                    </Link>
                    <p className="text-xs text-slate-400 mt-0.5">{formatDate(review.created_at)}</p>
                  </TableCell>
                  <TableCell>
                    <p className="font-semibold text-slate-900 truncate max-w-[140px]">
                      {review.user_name}
                    </p>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span className="text-xs text-slate-500">@{review.user_username}</span>
                      {review.is_verified_purchase && (
                        <span
                          title="Verified Order"
                          className="inline-flex items-center text-emerald-600"
                        >
                          <BadgeCheck className="h-3.5 w-3.5" aria-label="Verified Order" />
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                      <span className="font-extrabold text-slate-900 tabular-nums">
                        {review.rating}.0
                      </span>
                    </div>
                    {review.helpful_count > 0 && (
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                        {review.helpful_count} helpful
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[340px]">
                    {review.title && (
                      <p className="text-xs font-bold text-slate-900 line-clamp-1">{review.title}</p>
                    )}
                    <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">{review.comment}</p>
                    {review.admin_reply && (
                      <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 max-w-full">
                        <ChefHat className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">Replied: {review.admin_reply}</span>
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-center whitespace-nowrap">
                    <Button
                      variant={review.is_approved ? "successSoft" : "dangerSoft"}
                      size="xs"
                      disabled={moderateMutation.isPending}
                      onClick={() =>
                        moderateMutation.mutate({
                          id: review.id,
                          payload: { is_approved: !review.is_approved },
                        })
                      }
                    >
                      {review.is_approved ? (
                        <>
                          <Eye className="h-3.5 w-3.5" /> Published
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5" /> Hidden
                        </>
                      )}
                    </Button>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <RowActionButton
                        label={review.admin_reply ? "Edit Kitchen Reply" : "Reply to Review"}
                        ariaLabel={`Reply to review by ${review.user_name}`}
                        onClick={() => openReplyModal(review)}
                      >
                        <MessageSquareReply className="h-4 w-4" />
                      </RowActionButton>
                      <RowActionButton
                        label="Delete Review"
                        ariaLabel={`Delete review by ${review.user_name}`}
                        variant="danger"
                        disabled={deleteMutation.isPending}
                        onClick={() => setDeleteTarget(review)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </RowActionButton>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Official Restaurant Reply Modal */}
      <Modal
        open={Boolean(replyTarget)}
        onOpenChange={(open) => !open && !moderateMutation.isPending && setReplyTarget(null)}
        title="Official Kitchen Reply"
        description={
          replyTarget
            ? `Respond publicly as Saffron Lounge Kitchen to ${replyTarget.user_name}'s review`
            : undefined
        }
        maxWidthClassName="max-w-lg"
      >
        {replyTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              moderateMutation.mutate({
                id: replyTarget.id,
                payload: { admin_reply: replyText.trim() },
              });
            }}
            className="space-y-4"
          >
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-900">{replyTarget.food_name}</p>
                <StarRating value={replyTarget.rating} size="xs" />
              </div>
              {replyTarget.title && (
                <p className="text-xs font-bold text-slate-800">{replyTarget.title}</p>
              )}
              <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                {replyTarget.comment}
              </p>
              <p className="text-[11px] text-slate-400">
                — {replyTarget.user_name} ({formatDate(replyTarget.created_at)})
              </p>
            </div>

            <FormField
              label="Saffron Lounge Response"
              htmlFor="admin-review-reply-textarea"
            >
              <Textarea
                id="admin-review-reply-textarea"
                rows={4}
                maxLength={1500}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Thank the guest or address their feedback professionally... (leave blank to clear reply)"
              />
            </FormField>

            <div className="flex justify-end gap-2.5 pt-1">
              <Button
                variant="secondary"
                size="md"
                disabled={moderateMutation.isPending}
                onClick={() => setReplyTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={moderateMutation.isPending}
              >
                <ChefHat className="h-4 w-4" aria-hidden="true" />
                {moderateMutation.isPending ? "Saving..." : "Save Reply"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Review Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Customer Review"
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.user_name}'s ${deleteTarget.rating}-star review on "${deleteTarget.food_name}"? This action cannot be undone.`
            : ""
        }
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
};
