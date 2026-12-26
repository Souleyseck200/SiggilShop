import { twMerge } from "tailwind-merge";
import type { ReactNode } from "react";

export function IconBtn({
  title,
  children,
  onClick,
  className = "",
}: {
  title: string;
  children: ReactNode;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={twMerge("circle bg-white/85 backdrop-blur-md", className)}
      title={title}
      aria-label={title}
    >
      {children}
    </button>
  );
}
