import type { ReactNode } from "react";

type PageShellProps = {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
};

export function PageShell({
  eyebrow = "SkyMu",
  title,
  subtitle,
  children,
}: PageShellProps) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-5 pb-10 pt-12 sm:px-8 sm:pt-16">
      <header className="mb-12 max-w-2xl">
        <p className="mb-4 text-xs uppercase tracking-[0.24em] text-text-muted">
          {eyebrow}
        </p>
        <h1 className="text-4xl font-normal leading-tight tracking-normal text-text-primary sm:text-5xl">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-5 max-w-xl text-base leading-7 text-text-secondary">
            {subtitle}
          </p>
        ) : null}
      </header>
      <div className="flex flex-1 flex-col gap-6">{children}</div>
    </main>
  );
}
