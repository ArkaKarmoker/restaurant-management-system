import React from "react";
import { AlertCircle, Inbox, RefreshCw } from "lucide-react";
import { GenericPageSkeleton } from "./ui/Skeleton";

export const LoadingState: React.FC<{ label?: string }> = ({ label = "Loading..." }) => (
  <GenericPageSkeleton label={label} />
);

export const ErrorState: React.FC<{
  title?: string;
  message?: string;
  onRetry?: () => void;
}> = ({
  title = "Unable to load data",
  message = "Please check your connection and try again.",
  onRetry,
}) => (
  <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-6 text-center max-w-lg mx-auto my-8">
    <AlertCircle className="h-10 w-10 text-rose-600 mx-auto mb-3" />
    <h3 className="text-base font-semibold text-rose-950">{title}</h3>
    <p className="text-sm text-rose-700 mt-1">{message}</p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition"
      >
        <RefreshCw className="h-4 w-4" />
        Try Again
      </button>
    )}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
    <Inbox className="h-11 w-11 text-slate-400 mx-auto mb-3" />
    <h3 className="text-base font-semibold text-slate-900">{title}</h3>
    <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
