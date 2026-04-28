"use client";

import { PageShell } from "@/components/ui/page-shell";
import { PanelCard } from "@/components/ui/panel-card";
import { SoftButton } from "@/components/ui/soft-button";

export default function Error({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <PageShell
      eyebrow="SkyMu"
      title="The room lost its thread."
      subtitle="Nothing dramatic. Reset the surface and continue quietly."
    >
      <PanelCard>
        <SoftButton tone="filled" onClick={reset}>
          Reset
        </SoftButton>
      </PanelCard>
    </PageShell>
  );
}
