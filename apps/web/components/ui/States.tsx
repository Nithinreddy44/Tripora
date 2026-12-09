import React from "react";
import { AlertCircle, Compass } from "lucide-react";

export function LoadingState({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading content" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-72 rounded-2xl border border-[#F5F3EC]/10 bg-[#0c1e1a] animate-pulse"
        />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0c1e1a] p-10 text-center">
      <Compass className="mx-auto h-8 w-8 text-[#E9B86A] mb-3" aria-hidden="true" />
      <h3 className="text-lg font-semibold text-[#F5F3EC]">{title}</h3>
      <p className="mt-2 text-sm text-[#A8B8B0] max-w-md mx-auto">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Unable to load content",
  description = "Please check your connection and try again.",
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className="rounded-2xl border border-red-400/30 bg-red-950/30 p-8 text-center">
      <AlertCircle className="mx-auto h-8 w-8 text-red-400 mb-3" aria-hidden="true" />
      <h3 className="text-lg font-semibold text-[#F5F3EC]">{title}</h3>
      <p className="mt-1.5 text-sm text-[#A8B8B0]">{description}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-lg bg-[#E9B86A] px-5 py-2 text-sm font-semibold text-[#071411]"
        >
          Retry
        </button>
      )}
    </div>
  );
}
