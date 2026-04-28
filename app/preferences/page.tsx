import { PageShell } from "@/components/ui/page-shell";
import { PanelCard } from "@/components/ui/panel-card";
import { SeedPlaylistPanel } from "@/features/music/components/seed-playlist-panel";

export default function PreferencesPage() {
  return (
    <PageShell
      eyebrow="偏好"
      title="我的推荐歌单"
      subtitle="维护 SkyMu 用来理解你听歌口味的 seed-playlist。"
    >
      <PanelCard>
        <SeedPlaylistPanel />
      </PanelCard>
    </PageShell>
  );
}
