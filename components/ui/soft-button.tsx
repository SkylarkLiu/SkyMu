import type { ButtonHTMLAttributes, ReactNode } from "react";

type SoftButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  tone?: "quiet" | "filled";
};

export function SoftButton({
  children,
  tone = "quiet",
  className = "",
  ...props
}: SoftButtonProps) {
  const toneClass =
    tone === "filled"
      ? "border-white/65 bg-white/58 text-text-primary shadow-soft"
      : "border-line-soft/55 bg-white/24 text-text-secondary";

  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center rounded-md border px-4 text-sm transition duration-[var(--dur-fast)] ease-soft hover:border-white/80 hover:bg-white/50 focus:outline-none focus:ring-2 focus:ring-accent-muted/70 disabled:cursor-not-allowed disabled:opacity-55 ${toneClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
