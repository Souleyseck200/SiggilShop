import type { HTMLAttributes } from "react";
import { twMerge } from "tailwind-merge";

export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={twMerge("animate-pulse rounded-xl bg-neutral-200/75", className)} {...props} />;
}

export function CatalogSkeleton({ label }: { label: string }) {
  return (
    <section role="status" aria-label={label} className="mx-auto w-full max-w-7xl px-4 py-5 md:px-8">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-8 w-32" />
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="overflow-hidden rounded-2xl bg-white p-2">
            <Skeleton className="aspect-[4/5] w-full rounded-xl" />
            <Skeleton className="mt-3 h-4 w-3/4" />
            <Skeleton className="mt-2 h-3 w-1/2" />
          </div>
        ))}
      </div>
    </section>
  );
}
