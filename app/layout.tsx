import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { BottomNav } from "@/components/navigation/bottom-nav";
import { PwaRegister } from "@/components/pwa-register";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "SkyMu",
  description: "A quiet personal music agent powered by a configurable brain provider.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "SkyMu",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#F2EEE8",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <div className="relative z-10 min-h-dvh pb-28">
            {children}
            <BottomNav />
          </div>
          <PwaRegister />
        </Providers>
      </body>
    </html>
  );
}
