"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/now", label: "正在播放" },
  { href: "/chat", label: "助手" },
  { href: "/preferences", label: "偏好" },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-5 z-20 mx-auto flex w-[calc(100%-2rem)] max-w-xl items-center justify-between rounded-xl border border-white/50 bg-white/44 p-2 shadow-soft backdrop-blur-[var(--blur-panel)]">
      {items.map((item) => {
        const active =
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-lg px-3 py-2 text-xs transition duration-[var(--dur-fast)] ease-soft sm:text-sm ${
              active
                ? "bg-white/58 text-text-primary"
                : "text-text-muted hover:bg-white/32 hover:text-text-secondary"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
