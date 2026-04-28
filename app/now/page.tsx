import { PanelCard } from "@/components/ui/panel-card";
import { NowPlayingPanel } from "@/features/music/components/now-playing-panel";

export default function NowPlayingPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 pb-10 pt-5 sm:px-8 sm:pt-10">
      <PanelCard className="p-4 sm:p-6 md:p-7">
        <NowPlayingPanel />
      </PanelCard>
    </main>
  );
}
