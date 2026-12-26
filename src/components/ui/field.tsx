import type { ComponentProps } from "react";

export function Field({
  title,
  ...rest
}: ComponentProps<"input"> & { title: string }) {
  return (
    <label className="block text-sm font-medium min-w-0">
      {title}
      <input {...rest} className="field mt-1 font-normal" />
    </label>
  );
}
