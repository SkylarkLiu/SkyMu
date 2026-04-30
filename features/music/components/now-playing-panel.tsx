"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
  type RefObject,
} from "react";
import { SoftButton } from "@/components/ui/soft-button";
import type { RecommendationDebug, Track } from "@/features/music/provider";
import {
  addSeedPlaylistTrackRequest,
  analyzeSeedPlaylistTrackRequest,
  fetchSeedPlaylist,
} from "@/features/music/seed-playlist-client";
import { usePlayer } from "@/features/player/player-context";
import { MusicWaveWidget } from "./music-wave-widget";

const defaultCover = "/covers/default-cover.svg";

export function NowPlayingPanel() {
  return (
    <div data-testid="now-playing-panel" className="grid gap-5">
      <PlayerFocus />
      <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
        <TrackQueue />
        <RadioPanel />
      </div>
    </div>
  );
}

function PlayerFocus() {
  const player = usePlayer();
  const current = player.current;
  const title = current?.title ?? "Forever Young";
  const artist = current?.artist ?? "艾怡良";
  const reason = current?.reason ?? "克制的华语女声，像一束回头看的光。";
  const coverUrl = current?.albumArtUrl ?? defaultCover;

  return (
    <section className="grid gap-5 rounded-xl border border-white/45 bg-white/30 p-4 shadow-soft backdrop-blur-[var(--blur-panel)] sm:p-5 md:gap-6 xl:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="relative mx-auto aspect-square w-full max-w-[min(62vw,280px)] overflow-hidden rounded-xl border border-white/55 bg-white/30 shadow-soft sm:max-w-[310px] xl:max-w-[340px]">
          <Image
            src={coverUrl}
            alt={`${title} 封面`}
            fill
            priority
            sizes="(min-width: 1280px) 360px, 90vw"
            className="object-cover"
            unoptimized={coverUrl.startsWith("http")}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/14 via-transparent to-white/8" />
        </div>
        <MusicWaveWidget
          audioElement={player.musicAudioElement}
          isPlaying={player.isPlaying}
        />
      </div>

      <div className="flex min-w-0 flex-col justify-center">
        <p className="text-sm text-text-muted">
          {player.isLoading
            ? "正在读取房间状态"
            : player.isPlaying
              ? "正在播放"
              : "已暂停"}
        </p>
        <h2 className="mt-3 max-w-3xl text-3xl font-normal leading-tight text-text-primary sm:text-4xl md:mt-4 md:text-5xl">
          <span data-testid="current-track-title">{title}</span>
        </h2>
        <p className="mt-2 text-base text-text-secondary sm:text-lg">{artist}</p>
        <p className="mt-4 max-w-2xl leading-7 text-text-secondary md:mt-5">
          {reason}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-4 md:mt-7 md:flex-nowrap">
          <PlayerIconButton
            ariaLabel="上一首"
            data-testid="player-previous"
            disabled={player.isPending}
            icon="previous"
            onClick={() => player.runCommand("previous")}
          />
          <PlayerIconButton
            ariaLabel={
              player.needsUserGesture
                ? "继续播放"
                : player.isPlaying
                  ? "暂停"
                  : "继续"
            }
            data-testid="player-play-toggle"
            disabled={player.isPending}
            icon={player.isPlaying && !player.needsUserGesture ? "pause" : "play"}
            primary
            onClick={() =>
              player.needsUserGesture
                ? player.resumePlayback()
                : player.isPlaying
                ? player.runCommand("pause")
                : player.runCommand("resume")
            }
          />
          <PlayerIconButton
            ariaLabel="下一首"
            data-testid="player-next"
            disabled={player.isPending}
            icon="next"
            onClick={() => player.runCommand("next")}
          />
          <FavoriteSeedTrackButton />
          <CompactVolumeControl />
        </div>

        <ProgressControl />
      </div>
    </section>
  );
}

function PlayerIconButton({
  ariaLabel,
  disabled,
  icon,
  onClick,
  primary = false,
  ...props
}: {
  "data-testid": string;
  ariaLabel: string;
  disabled: boolean;
  icon: "previous" | "play" | "pause" | "next";
  onClick: () => void;
  primary?: boolean;
}) {
  return (
    <button
      {...props}
      aria-label={ariaLabel}
      className={`grid h-14 w-14 shrink-0 place-items-center rounded-full border transition duration-[var(--dur-base)] ease-soft hover:border-white/70 hover:bg-white/36 disabled:opacity-45 ${
        primary
          ? "border-white/55 bg-white/38 shadow-soft"
          : "border-line-soft/45 bg-white/18"
      }`}
      disabled={disabled}
      type="button"
      onClick={onClick}
    >
      <PlaybackGlyph type={icon} />
    </button>
  );
}

function FavoriteSeedTrackButton() {
  const player = usePlayer();
  const queryClient = useQueryClient();
  const current = player.current;
  const seedPlaylist = useQuery({
    queryKey: ["seed-playlist"],
    queryFn: fetchSeedPlaylist,
  });
  const isFavorite = useMemo(() => {
    if (!current || !seedPlaylist.data) {
      return false;
    }

    return seedPlaylist.data.tracks.some(
      (track) =>
        normalizeTrackIdentity(track.title, track.artist) ===
        normalizeTrackIdentity(current.title, current.artist),
    );
  }, [current, seedPlaylist.data]);
  const favorite = useMutation({
    mutationFn: async (track: Track) => {
      const metadata = await analyzeSeedPlaylistTrackRequest({
        title: track.title,
        artist: track.artist,
        album: inferTrackAlbum(track),
      });

      return addSeedPlaylistTrackRequest({
        title: track.title,
        artist: track.artist,
        album: inferTrackAlbum(track),
        notes: metadata.notes,
        moodTags: metadata.moodTags,
        sourceTags: metadata.sourceTags,
        vocalType: metadata.vocalType,
        energy: metadata.energy,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["seed-playlist"] });
      void queryClient.invalidateQueries({ queryKey: ["music", "current"] });
    },
  });

  const disabled = !current || isFavorite || favorite.isPending;

  return (
    <button
      aria-label={isFavorite ? "已在种子歌单" : "加入种子歌单"}
      aria-pressed={isFavorite}
      className={`grid h-14 w-14 shrink-0 place-items-center rounded-full border transition duration-[var(--dur-base)] ease-soft hover:border-white/70 hover:bg-white/36 disabled:cursor-default disabled:opacity-70 ${
        isFavorite
          ? "border-text-primary/20 bg-text-primary/12 text-text-primary shadow-soft"
          : "border-line-soft/45 bg-white/12 text-text-muted/65"
      }`}
      data-testid="seed-favorite-button"
      disabled={disabled}
      title={
        isFavorite
          ? "已在种子歌单"
          : favorite.isPending
            ? "正在分析并加入种子歌单"
            : "加入种子歌单"
      }
      type="button"
      onClick={() => {
        if (current) {
          favorite.mutate(current);
        }
      }}
    >
      <HeartGlyph filled={isFavorite} />
    </button>
  );
}

function HeartGlyph({ filled }: { filled: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="h-6 w-6"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
    >
      <path d="M20.8 4.6c-1.8-1.7-4.7-1.5-6.4.5L12 7.8 9.6 5.1C7.9 3.1 5 2.9 3.2 4.6 1.1 6.5 1 9.8 3 11.9l9 8.5 9-8.5c2-2.1 1.9-5.4-.2-7.3Z" />
    </svg>
  );
}

function PlaybackGlyph({ type }: { type: "previous" | "play" | "pause" | "next" }) {
  if (type === "pause") {
    return (
      <span className="flex h-5 w-5 items-center justify-center gap-1">
        <span className="h-5 w-1.5 rounded-full bg-text-primary/85" />
        <span className="h-5 w-1.5 rounded-full bg-text-primary/85" />
      </span>
    );
  }

  if (type === "previous" || type === "next") {
    return (
      <span
        className={`relative block h-6 w-7 ${
          type === "previous" ? "scale-x-[-1]" : ""
        }`}
      >
        <span className="absolute right-0 top-0 h-6 w-1 rounded-full bg-text-primary/85" />
        <span className="absolute left-0 top-1/2 h-0 w-0 -translate-y-1/2 border-y-[10px] border-l-[16px] border-y-transparent border-l-text-primary/85" />
      </span>
    );
  }

  return (
    <span className="ml-1 block h-0 w-0 border-y-[12px] border-l-[18px] border-y-transparent border-l-text-primary/85" />
  );
}

function TrackQueue() {
  const player = usePlayer();
  const activePlaylistId = player.playback?.playlist?.id ?? "seed";

  return (
    <aside
      data-testid="track-queue"
      className="min-w-0 self-start rounded-xl border border-line-soft/35 bg-white/20 p-4"
    >
      <p className="text-sm text-text-muted">播放队列</p>
      <p className="mt-1 text-xs text-text-muted">
        {player.playback?.playlist?.name ?? "当前歌单"} · 共 {player.queue.length} 首
      </p>
      <div
        data-testid="playlist-switcher"
        className="mt-4 grid grid-cols-2 rounded-full border border-white/35 bg-white/14 p-1"
      >
        <PlaylistSwitchButton
          active={activePlaylistId === "seed"}
          disabled={player.isLoadingPlaylist}
          label="种子歌单"
          onClick={() => player.loadPlaylist("seed")}
        />
        <PlaylistSwitchButton
          active={activePlaylistId === "recommended"}
          disabled={player.isLoadingPlaylist}
          label="推荐歌单"
          onClick={() => player.loadPlaylist("recommended")}
        />
      </div>
      <button
        data-testid="recommended-playlist-refresh"
        className="mt-3 w-full rounded-full border border-white/35 bg-white/14 px-3 py-2 text-xs text-text-muted transition duration-[var(--dur-base)] ease-soft hover:border-white/55 hover:bg-white/26 hover:text-text-secondary disabled:opacity-45"
        disabled={player.isLoadingPlaylist}
        type="button"
        onClick={() =>
          player.loadPlaylist("recommended", {
            forceRefresh: true,
          })
        }
      >
        {player.isLoadingPlaylist ? "正在刷新歌单" : "刷新推荐歌单"}
      </button>
      <div className="mt-4 grid max-h-[28rem] gap-2 overflow-y-auto pr-1">
        {player.queue.map((track, index) => (
          <QueueButton
            key={track.id}
            active={track.id === player.current?.id}
            disabled={player.isPending}
            index={index}
            track={track}
            onPlay={(trackId) => player.runCommand("play", trackId)}
          />
        ))}
      </div>
      <RecommendationDebugPanel debug={player.playback?.recommendationDebug} />
    </aside>
  );
}

function PlaylistSwitchButton({
  active,
  disabled,
  label,
  onClick,
}: {
  active: boolean;
  disabled: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className={`rounded-full px-3 py-2 text-xs transition duration-[var(--dur-base)] ease-soft disabled:opacity-45 ${
        active
          ? "border border-white/55 bg-white/48 text-text-primary shadow-soft"
          : "border border-transparent text-text-muted hover:border-white/40 hover:bg-white/22 hover:text-text-secondary"
      }`}
      disabled={disabled || active}
      type="button"
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function RecommendationDebugPanel({ debug }: { debug?: RecommendationDebug }) {
  const [open, setOpen] = useState(false);
  const summary = useMemo(() => {
    if (!debug) {
      return "等待推荐队列生成";
    }

    return `${debug.queued}/${debug.totalQueries} 入队 · ${debug.noResult} 无结果 · ${debug.filtered} 过滤`;
  }, [debug]);

  return (
    <div className="mt-5 rounded-lg border border-white/30 bg-white/14 p-3 text-xs text-text-muted">
      <button
        data-testid="recommendation-debug-toggle"
        className="flex w-full items-center justify-between gap-3 text-left transition duration-[var(--dur-base)] ease-soft hover:text-text-secondary"
        type="button"
        onClick={() => setOpen((value) => !value)}
      >
        <span>
          <span className="block text-sm text-text-secondary">推荐调试</span>
          <span className="mt-1 block">{summary}</span>
        </span>
        <span className="shrink-0 rounded-full border border-white/35 bg-white/18 px-2 py-1">
          {open ? "收起" : "展开"}
        </span>
      </button>

      {open ? (
        <div
          data-testid="recommendation-debug-panel"
          className="mt-4 max-h-72 overflow-y-auto pr-1"
        >
          {debug ? (
            <div className="grid gap-2">
              {debug.entries.map((entry, index) => (
                <div
                  key={`${entry.query}-${index}`}
                  className="rounded-md border border-white/25 bg-white/12 px-3 py-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 truncate text-text-secondary">
                      {entry.query}
                    </p>
                    <span className="shrink-0 rounded-full border border-white/30 bg-white/16 px-2 py-0.5">
                      {recommendationStatusLabel(entry.status)}
                    </span>
                  </div>
                  {entry.candidate ? (
                    <p className="mt-2 truncate text-text-muted">
                      命中：{entry.candidate.title} · {entry.candidate.artist}
                    </p>
                  ) : null}
                  <p className="mt-1 leading-5">{entry.reason}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="leading-5">
              当前还没有推荐调试信息。触发“按我的歌单推荐”或等待首页推荐队列刷新后会显示每条 seed query 的命中情况。
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

function recommendationStatusLabel(status: RecommendationDebug["entries"][number]["status"]) {
  switch (status) {
    case "queued":
      return "已入队";
    case "no_result":
      return "无结果";
    case "deduped_title":
      return "同名过滤";
    case "artist_limited":
      return "歌手限制";
    case "error":
      return "请求失败";
  }
}

function QueueButton({
  active,
  disabled,
  index,
  track,
  onPlay,
}: {
  active: boolean;
  disabled: boolean;
  index: number;
  track: Track;
  onPlay: (trackId: string) => void;
}) {
  return (
    <button
      data-testid={`queue-track-${track.id}`}
      className={`grid grid-cols-[2rem_minmax(0,1fr)_auto] gap-2 rounded-lg border px-3 py-3 text-left transition duration-[var(--dur-base)] ease-soft hover:border-white/65 hover:bg-white/34 ${
        active ? "border-white/80 bg-white/52 shadow-soft" : "border-transparent bg-white/10"
      }`}
      disabled={disabled}
      onClick={() => onPlay(track.id)}
    >
      <span className={`text-xs leading-6 ${active ? "text-text-secondary" : "text-text-muted"}`}>
        {String(index + 1).padStart(2, "0")}
      </span>
      <span className="min-w-0">
        <span className={`block truncate text-sm leading-6 ${active ? "text-text-primary" : "text-text-secondary"}`}>
          {track.title}
        </span>
        <span className="block truncate text-xs leading-5 text-text-muted">
          {track.artist}
        </span>
      </span>
      {active ? (
        <span className="self-start rounded-full border border-white/55 bg-white/40 px-2 py-1 text-[10px] leading-none text-text-secondary">
          正在播放
        </span>
      ) : null}
    </button>
  );
}

function RadioPanel() {
  const player = usePlayer();
  const [captionMode, setCaptionMode] = useState<"radio" | "lyrics">("radio");
  const captionItems =
    captionMode === "radio"
      ? player.radioSubtitles.map((subtitle) => ({
          key: `${subtitle.startMs}-${subtitle.text}`,
          text: subtitle.text,
        }))
      : player.lyricLines.map((line) => ({
          key: `${line.startMs}-${line.text}`,
          text: line.text,
        }));
  const activeCaptionIndex =
    captionMode === "radio" ? player.radioCaptionIndex : player.lyricLineIndex;

  useEffect(() => {
    if (
      captionMode !== "radio" ||
      !player.radioStatus.includes("电台文案已结束") ||
      player.lyricLines.length === 0
    ) {
      return;
    }

    const timer = window.setTimeout(() => setCaptionMode("lyrics"), 0);
    return () => window.clearTimeout(timer);
  }, [captionMode, player.lyricLines.length, player.radioStatus]);

  return (
    <section data-testid="radio-panel" className="min-w-0">
      <div className="grid gap-5">
        <div className="rounded-xl border border-line-soft/40 bg-white/24 p-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-text-muted">电台文案</p>
            <div className="flex flex-wrap items-center justify-end gap-3">
              <div
                aria-label="电台音色"
                className="flex rounded-full border border-white/35 bg-white/18 p-1"
              >
                {player.radioVoicePresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`radio-voice-${preset.id}`}
                    aria-pressed={player.radioVoicePresetId === preset.id}
                    className={`rounded-full px-3 py-1.5 text-xs transition duration-[var(--dur-base)] ease-soft ${
                      player.radioVoicePresetId === preset.id
                        ? "bg-white/60 text-text-primary shadow-soft"
                        : "text-text-muted hover:bg-white/28 hover:text-text-secondary"
                    }`}
                    onClick={() => player.setRadioVoicePresetId(preset.id)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <SoftButton
                data-testid="radio-render-button"
                disabled={player.isPending}
                onClick={player.renderCurrentRadio}
              >
                重新生成电台播报
              </SoftButton>
            </div>
          </div>
          <p
            data-testid="radio-script"
            className="mt-4 max-w-3xl leading-7 text-text-secondary"
          >
            {player.radioScript}
          </p>
          {player.radioEpisode?.scriptNotice ? (
            <p
              data-testid="radio-script-notice"
              className="mt-4 text-xs leading-5 text-text-muted"
            >
              {player.radioEpisode.scriptNotice}
            </p>
          ) : null}
          {player.radioEpisode?.scriptCacheHit ? (
            <p className="mt-4 text-xs leading-5 text-text-muted">
              已使用本地保存的电台文案。
            </p>
          ) : null}
          {player.preloadedNextEpisode ? (
            <p className="mt-4 text-xs leading-5 text-text-muted">
              已预载下一首电台文案：{player.preloadedNextEpisode.title}
            </p>
          ) : null}
          <div
            data-testid="radio-script-cache-debug"
            className="mt-4 rounded-lg border border-white/30 bg-white/14 px-4 py-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-text-muted">文案来源 / 缓存状态</p>
                <p className="mt-1 text-xs leading-5 text-text-secondary">
                  {player.radioCacheStatus}
                </p>
              </div>
              <button
                data-testid="radio-script-cache-clear"
                className="rounded-full border border-white/35 bg-white/16 px-3 py-2 text-xs text-text-secondary transition duration-[var(--dur-base)] ease-soft hover:border-white/60 hover:bg-white/28 disabled:opacity-45"
                disabled={player.isClearingRadioCache || !player.current}
                type="button"
                onClick={player.clearCurrentRadioScriptCache}
              >
                {player.isClearingRadioCache ? "清除中" : "清除本地文案"}
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-line-soft/40 bg-white/20 p-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                className={`rounded-full border px-3 py-1 text-xs transition duration-[var(--dur-base)] ${
                  captionMode === "radio"
                    ? "border-white/60 bg-white/44 text-text-secondary"
                    : "border-transparent bg-white/14 text-text-muted"
                }`}
                type="button"
                onClick={() => setCaptionMode("radio")}
              >
                电台字幕
              </button>
              <button
                className={`rounded-full border px-3 py-1 text-xs transition duration-[var(--dur-base)] ${
                  captionMode === "lyrics"
                    ? "border-white/60 bg-white/44 text-text-secondary"
                    : "border-transparent bg-white/14 text-text-muted"
                }`}
                type="button"
                onClick={() => setCaptionMode("lyrics")}
              >
                歌曲歌词
              </button>
            </div>
            <p className="text-xs text-text-muted">
              {player.radioStatus}
              {player.effectiveVolume < player.userVolume
                ? ` 音乐音量 ${Math.round(player.effectiveVolume * 100)}%。`
                : ""}
            </p>
          </div>
          <div className="mt-4 min-h-[6.25rem] rounded-lg border border-white/35 bg-white/22 px-5 py-4 transition duration-[var(--dur-slow)] ease-soft">
            {captionItems.length > 0 ? (
              <SyncedCaptionList
                activeIndex={activeCaptionIndex}
                items={captionItems}
              />
            ) : (
              <p
                data-testid="radio-caption"
                className="text-lg leading-8 text-text-secondary transition-opacity duration-[var(--dur-slow)]"
              >
                {captionMode === "lyrics" ? "暂无可显示歌词。" : player.radioCaption}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function SyncedCaptionList({
  activeIndex,
  items,
}: {
  activeIndex: number;
  items: Array<{ key: string; text: string }>;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLParagraphElement>(null);
  const autoFollowPausedUntilRef = useRef(0);
  const resumeTimerRef = useRef<number | undefined>(undefined);
  const programmaticScrollRef = useRef(false);

  useEffect(() => {
    if (Date.now() < autoFollowPausedUntilRef.current) {
      return;
    }

    scrollActiveCaptionIntoContainer({
      activeElement: activeRef.current,
      container: containerRef.current,
      programmaticScrollRef,
    });
  }, [activeIndex]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== undefined) {
        window.clearTimeout(resumeTimerRef.current);
      }
    };
  }, []);

  function handleUserScroll() {
    if (programmaticScrollRef.current) {
      return;
    }

    autoFollowPausedUntilRef.current = Date.now() + 3_000;

    if (resumeTimerRef.current !== undefined) {
      window.clearTimeout(resumeTimerRef.current);
    }

    resumeTimerRef.current = window.setTimeout(() => {
      autoFollowPausedUntilRef.current = 0;
      scrollActiveCaptionIntoContainer({
        activeElement: activeRef.current,
        container: containerRef.current,
        programmaticScrollRef,
      });
    }, 3_000);
  }

  return (
    <div
      ref={containerRef}
      className="relative max-h-48 overflow-y-auto pr-1"
      onScroll={handleUserScroll}
    >
      <div className="pointer-events-none sticky top-1/2 h-px -translate-y-1/2 border-t border-white/35" />
      <div className="grid gap-2 py-16">
        {items.map((item, index) => {
          const active = index === activeIndex;

          return (
            <CaptionLine
              key={item.key}
              active={active}
              lineRef={active ? activeRef : undefined}
              text={item.text}
            />
          );
        })}
      </div>
    </div>
  );
}

function scrollActiveCaptionIntoContainer({
  activeElement,
  container,
  programmaticScrollRef,
}: {
  activeElement: HTMLElement | null;
  container: HTMLElement | null;
  programmaticScrollRef: MutableRefObject<boolean>;
}) {
  if (!activeElement || !container) {
    return;
  }

  const targetTop =
    activeElement.offsetTop -
    container.clientHeight / 2 +
    activeElement.clientHeight / 2;

  programmaticScrollRef.current = true;
  container.scrollTo({
    top: Math.max(0, targetTop),
    behavior: "auto",
  });

  window.setTimeout(() => {
    programmaticScrollRef.current = false;
  }, 350);
}

function CaptionLine({
  active,
  lineRef,
  text,
}: {
  active: boolean;
  lineRef?: RefObject<HTMLParagraphElement | null>;
  text: string;
}) {
  return (
    <p
      ref={lineRef}
      data-testid={active ? "radio-caption" : undefined}
      className={`rounded-md px-3 py-2 text-center leading-7 transition duration-[var(--dur-slow)] ease-soft ${
        active
          ? "border border-white/65 bg-white/52 text-lg font-medium text-text-primary shadow-soft blur-0"
          : "text-sm text-text-muted opacity-35 blur-[0.45px]"
      }`}
    >
      {text}
    </p>
  );
}

function ProgressControl() {
  const player = usePlayer();
  const durationMs = Math.max(1, player.durationMs);
  const progress = Math.min(100, Math.max(0, (player.progressMs / durationMs) * 100));

  return (
    <div className="mt-6 flex h-[68px] flex-col justify-center rounded-xl border border-line-soft/35 bg-white/22 p-4 md:mt-7">
      <div className="flex items-center justify-between gap-4 text-xs text-text-muted">
        <span>{formatTime(player.progressMs)}</span>
        <span>{formatTime(player.durationMs)}</span>
      </div>
      <input
        data-testid="track-progress"
        aria-label="歌曲进度"
        className="skymu-range mt-4 w-full"
        max={durationMs}
        min={0}
        step={1_000}
        style={rangeProgressStyle(progress)}
        type="range"
        value={Math.min(player.progressMs, durationMs)}
        onChange={(event) => player.seekTo(Number(event.target.value))}
      />
    </div>
  );
}

function CompactVolumeControl() {
  const player = usePlayer();
  const volumeProgress = Math.min(100, Math.max(0, player.userVolume * 100));

  return (
    <div className="flex min-h-12 w-full max-w-[220px] items-center gap-3 rounded-full border border-line-soft/35 bg-white/18 px-4 py-2 md:w-[220px]">
      <span className="text-sm text-text-muted">音量</span>
      <input
        data-testid="volume-slider"
        aria-label="音量"
        className="skymu-range min-w-0 flex-1"
        max={1}
        min={0}
        step={0.01}
        style={rangeProgressStyle(volumeProgress)}
        type="range"
        value={player.userVolume}
        onChange={(event) => player.setUserVolume(Number(event.target.value))}
      />
      <span
        data-testid="volume-value"
        className="min-w-9 text-right text-xs text-text-muted"
      >
        {Math.round(player.userVolume * 100)}%
      </span>
    </div>
  );
}

function rangeProgressStyle(progress: number) {
  return {
    "--range-progress": `${progress}%`,
  } as CSSProperties;
}

function formatTime(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1_000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function normalizeTrackIdentity(title: string, artist: string) {
  return `${title}::${artist}`.trim().toLowerCase().replace(/\s+/g, " ");
}

function inferTrackAlbum(track: Track) {
  if (
    track.scene &&
    !track.scene.includes("playlist") &&
    !track.scene.includes("recommendation")
  ) {
    return track.scene;
  }

  return "";
}
