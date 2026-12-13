import { cn } from "@/lib/utils";

/*
 * SplitCircle mark: a circle split into two halves on an indigo tile.
 * Geometry (64-unit grid) must stay in sync with scripts/generate-icons.mjs.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      className={cn("size-8 shrink-0", className)}
    >
      <rect width="64" height="64" rx="14" fill="#4F46E5" />
      <path d="M30 13.106A19 19 0 0 0 30 50.894Z" fill="#FFFFFF" />
      <path d="M34 13.106A19 19 0 0 1 34 50.894Z" fill="#F59E0B" />
    </svg>
  );
}

export function BrandLogo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <BrandMark />
      <span className="font-heading text-lg font-semibold tracking-tight">
        SplitCircle
      </span>
    </span>
  );
}
