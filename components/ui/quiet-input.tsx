import type { InputHTMLAttributes } from "react";

export function QuietInput({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`min-h-12 w-full rounded-md border border-line-soft/55 bg-white/38 px-4 text-sm text-text-primary outline-none transition duration-[var(--dur-fast)] ease-soft placeholder:text-text-muted/70 focus:border-white/80 focus:bg-white/58 focus:ring-2 focus:ring-accent-muted/70 ${className}`}
      {...props}
    />
  );
}
