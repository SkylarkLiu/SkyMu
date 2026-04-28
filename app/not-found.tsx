import Link from "next/link";
import { PageShell } from "@/components/ui/page-shell";
import { PanelCard } from "@/components/ui/panel-card";
import { SoftButton } from "@/components/ui/soft-button";

export default function NotFound() {
  return (
    <PageShell
      eyebrow="SkyMu"
      title="This room is not here."
      subtitle="The app is still intact. Step back to the main space."
    >
      <PanelCard>
        <Link href="/now">
          <SoftButton tone="filled">正在播放</SoftButton>
        </Link>
      </PanelCard>
    </PageShell>
  );
}
