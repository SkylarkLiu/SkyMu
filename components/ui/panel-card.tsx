import type { HTMLAttributes, ReactNode } from "react";

type PanelCardProps = HTMLAttributes<HTMLElement> & {
  children: ReactNode;
};

export function PanelCard({ children, className = "", ...props }: PanelCardProps) {
  return (
    <section
      className={`rounded-xl border border-white/45 bg-white/42 p-6 shadow-soft backdrop-blur-[var(--blur-panel)] transition duration-[var(--dur-base)] ease-soft hover:border-white/70 hover:bg-white/50 sm:p-7 ${className}`}
      {...props}
    >
      {children}
    </section>
  );
}
