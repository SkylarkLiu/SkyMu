"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { QuietInput } from "@/components/ui/quiet-input";
import { SoftButton } from "@/components/ui/soft-button";
import type { AgentChatResponse } from "@/features/agent/schema";
import { isTrackList } from "@/features/music/client";
import { isRadioRenderResponse } from "@/features/radio/guards";
import type { RadioRenderResponse } from "@/features/radio/schema";

type ChatEntry = {
  id: string;
  role: "user" | "assistant";
  text: string;
  response?: AgentChatResponse;
};

const chatStorageKey = "skymu.agent.chat.entries.v1";
const welcomeEntry: ChatEntry = {
  id: "welcome",
  role: "assistant",
  text: "告诉我此刻的时间、房间，或者一种情绪。",
};

async function sendMessage(message: string): Promise<AgentChatResponse> {
  const response = await fetch("/api/agent/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });

  if (!response.ok) {
    throw new Error("Agent request failed");
  }

  return (await response.json()) as AgentChatResponse;
}

export function AgentChat() {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [entries, setEntries] = useState<ChatEntry[]>(() => readStoredEntries());

  useEffect(() => {
    window.localStorage.setItem(chatStorageKey, JSON.stringify(entries.slice(-40)));
  }, [entries]);

  const mutation = useMutation({
    mutationFn: sendMessage,
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: ["music", "current"] });
      setEntries((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: response.say,
          response,
        },
      ]);
    },
    onError: () => {
      setEntries((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: "房间刚刚安静了一秒。你可以再轻轻说一次。",
        },
      ]);
    },
  });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitMessage(message);
  }

  function submitMessage(nextMessage: string) {
    const trimmed = nextMessage.trim();
    if (!trimmed || mutation.isPending) {
      return;
    }

    setEntries((current) => [
      ...current,
      { id: crypto.randomUUID(), role: "user", text: trimmed },
    ]);
    setMessage("");
    mutation.mutate(trimmed);
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <div className="flex min-h-[360px] flex-col gap-5">
        {entries.map((entry) => (
          <article
            key={entry.id}
            data-testid={`chat-entry-${entry.role}`}
            className={`max-w-2xl rounded-xl border p-5 backdrop-blur-[var(--blur-panel)] ${
              entry.role === "user"
                ? "ml-auto border-white/48 bg-white/44"
                : "border-line-soft/45 bg-white/28"
            }`}
          >
            <p className="leading-7 text-text-secondary">{entry.text}</p>
            {entry.response ? (
              <div className="mt-5 rounded-lg border border-line-soft/35 bg-white/20 p-4 text-xs text-text-muted">
                {entry.response.toolResults.length > 0 ? (
                  <div className="mt-3 grid gap-3">
                    {entry.response.toolResults.map((toolResult, index) => (
                      <div
                        key={`${toolResult.action.type}-${index}`}
                        data-testid="agent-tool-result"
                        className="rounded-md border border-white/30 bg-white/20 p-3"
                      >
                        <p>已执行：{toolResult.action.type}</p>
                        {isTrackList(toolResult.result.data) ? (
                          <div className="mt-2 grid gap-1 text-[11px] leading-5">
                            {toolResult.result.data.slice(0, 3).map((track) => (
                              <p key={track.id}>
                                {track.title} · {track.artist}
                              </p>
                            ))}
                          </div>
                        ) : null}
                        {isRadioRenderResponse(toolResult.result.data) ? (
                          <RadioToolPreview episode={toolResult.result.data} />
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : entry.response.actions.length > 0 ? (
                  <p className="mt-3">这条动作暂时还没有可执行工具。</p>
                ) : null}
              </div>
            ) : null}
          </article>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        data-testid="agent-chat-form"
        className="sticky bottom-28 rounded-xl border border-white/45 bg-white/40 p-3 shadow-soft backdrop-blur-[var(--blur-panel)]"
      >
        <div className="mb-3 flex flex-wrap gap-2">
          <SoftButton
            data-testid="seed-playlist-recommend"
            className="min-h-9 px-3 text-xs"
            type="button"
            disabled={mutation.isPending}
            onClick={() => submitMessage("按我的歌单推荐")}
          >
            按我的歌单推荐
          </SoftButton>
        </div>
        <div className="sm:flex sm:gap-3">
          <QuietInput
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="按场景或情绪问 SkyMu"
            aria-label="给 SkyMu 发消息"
          />
          <SoftButton
            className="mt-3 w-full sm:mt-0 sm:w-auto"
            type="submit"
            tone="filled"
            disabled={mutation.isPending}
          >
            {mutation.isPending ? "聆听中" : "发送"}
          </SoftButton>
        </div>
      </form>
    </div>
  );
}

function readStoredEntries() {
  if (typeof window === "undefined") {
    return [welcomeEntry];
  }

  try {
    const raw = window.localStorage.getItem(chatStorageKey);
    if (!raw) {
      return [welcomeEntry];
    }

    const parsed = JSON.parse(raw) as ChatEntry[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [welcomeEntry];
  } catch {
    return [welcomeEntry];
  }
}

function RadioToolPreview({
  episode,
}: {
  episode: RadioRenderResponse;
}) {
  const [captionMs, setCaptionMs] = useState(0);
  const currentCaption = useMemo(
    () =>
      episode.subtitles.find(
        (subtitle) => captionMs >= subtitle.startMs && captionMs <= subtitle.endMs,
      ),
    [captionMs, episode.subtitles],
  );

  return (
    <div
      data-testid="agent-radio-preview"
      className="mt-3 grid gap-3 rounded-lg border border-white/35 bg-white/26 p-3"
    >
      <p className="text-[11px] leading-5 text-text-secondary">{episode.title}</p>
      <p className="line-clamp-3 text-[11px] leading-5 text-text-muted">
        {episode.script}
      </p>
      {episode.scriptNotice ? (
        <p
          data-testid="agent-radio-script-notice"
          className="text-[11px] leading-5 text-text-muted"
        >
          {episode.scriptNotice}
        </p>
      ) : null}
      {episode.audioUrl ? (
        <audio
          data-testid="agent-radio-audio"
          className="h-9 w-full"
          controls
          preload="none"
          src={episode.audioUrl}
          onTimeUpdate={(event) =>
            setCaptionMs(event.currentTarget.currentTime * 1_000)
          }
        />
      ) : (
        <p className="text-[11px] leading-5 text-text-muted">
          当前使用静音 mock，已生成文案和字幕。
        </p>
      )}
      <div className="min-h-12 rounded-md border border-white/30 bg-white/22 px-3 py-2">
        <p
          data-testid="agent-radio-caption"
          className="text-[11px] leading-5 text-text-secondary transition duration-[var(--dur-slow)]"
        >
          {currentCaption?.text ?? episode.subtitles[0]?.text ?? "等待播报开始。"}
        </p>
      </div>
      <Link
        data-testid="agent-radio-now-link"
        className="text-[11px] text-text-secondary underline decoration-line-soft underline-offset-4 transition duration-[var(--dur-base)] hover:text-text-primary"
        href="/now"
      >
        前往正在播放
      </Link>
    </div>
  );
}
