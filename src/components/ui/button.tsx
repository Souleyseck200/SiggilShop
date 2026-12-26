import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
import type { ComponentProps } from "react";

const variants = cva(
  "inline-flex items-center justify-center gap-2 font-medium text-sm rounded-full min-h-12 px-5 transition-colors disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      variant: {
        default: "bg-[#222] text-white hover:bg-black",
        secondary: "bg-mist text-ink hover:bg-neutral-200",
        outline: "bg-white text-ink border border-neutral-200",
        danger: "text-danger bg-red-50",
      },
    },
  },
);

export function Button({
  variant = "default",
  asChild,
  className,
  ...rest
}: ComponentProps<"button"> & {
  asChild?: boolean;
  variant?: "default" | "outline" | "secondary" | "danger";
}) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={twMerge(variants({ variant }), className)} {...rest} />;
}
