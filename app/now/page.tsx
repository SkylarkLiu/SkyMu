import { PanelCard } from "@/components/ui/panel-card";
import { NowPlayingPanel } from "@/features/music/components/now-playing-panel";

export default function NowPlayingPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[1440px] flex-col px-3 pb-6 pt-3 sm:px-5 sm:pt-5 2xl:max-w-[1560px]">
      <PanelCard className="p-3 sm:p-4 md:p-5">
        <NowPlayingPanel />
      </PanelCard>
    </main>
  );
}
