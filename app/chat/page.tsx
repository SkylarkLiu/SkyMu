import { AgentChat } from "@/features/agent/components/agent-chat";
import { PageShell } from "@/components/ui/page-shell";
import { PanelCard } from "@/components/ui/panel-card";

export default function AgentChatPage() {
  return (
    <PageShell
      eyebrow="Agent Chat"
      title="Low voice, structured action."
      subtitle="The first GLM loop returns schema-checked intent, say text, and executable action objects."
    >
      <PanelCard>
        <AgentChat />
      </PanelCard>
    </PageShell>
  );
}
