"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { fetchPlaybackState } from "@/features/music/client";
import { SoftButton } from "@/components/ui/soft-button";

export function HomeRecommendations() {
  const { data } = useQuery({
    queryKey: ["music", "current"],
    queryFn: fetchPlaybackState,
  });

  const current = data?.current;

  return (
    <>
      <p className="text-sm text-text-muted">Current suggestion</p>
      <h2 className="mt-5 text-2xl font-normal text-text-primary">
        {current?.title ?? "Soft focus, low tempo, a little distance."}
      </h2>
      <p className="mt-4 max-w-xl leading-7 text-text-secondary">
        {current?.reason ??
          "Ask SkyMu for a scene, and the mock music provider will shape a first queue."}
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/chat">
          <SoftButton tone="filled">Talk to SkyMu</SoftButton>
        </Link>
        <Link href="/now">
          <SoftButton>Open player</SoftButton>
        </Link>
      </div>
    </>
  );
}
