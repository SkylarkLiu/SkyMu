"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import {
  fetchLyrics,
  fetchPlaybackState,
  loadMusicPlaylist,
  sendMusicControl,
} from "@/features/music/client";
import type {
  LyricLine,
  MusicPlaylistId,
  PlaybackState,
  Track,
} from "@/features/music/provider";
import {
  clearRadioScriptCache,
  renderRadioEpisode,
} from "@/features/radio/client";
import type { RadioRenderResponse } from "@/features/radio/schema";
import type { TtsSegment } from "@/features/voice/tts";
import {
  getVoicePreset,
  voicePresets,
  type VoicePresetId,
} from "@/features/voice/voice-presets";

type PlayerCommand = "play" | "pause" | "resume" | "previous" | "next";
type PreparedPlayback = {
  track: Track;
  episode?: RadioRenderResponse;
};
type QueueView = Pick<
  PlaybackState,
  "playlist" | "queue" | "recommendationDebug"
>;

type PlayerContextValue = {
  playback?: PlaybackState;
  current?: Track;
  queue: Track[];
  isLoading: boolean;
  isPlaying: boolean;
  isPending: boolean;
  isLoadingPlaylist: boolean;
  radioEpisode?: RadioRenderResponse;
  preloadedNextEpisode?: RadioRenderResponse;
  radioStatus: string;
  radioCaption: string;
  radioCaptionIndex: number;
  radioSubtitles: TtsSegment[];
  lyricLines: LyricLine[];
  lyricLineIndex: number;
  radioScript: string;
  radioCacheStatus: string;
  isClearingRadioCache: boolean;
  userVolume: number;
  effectiveVolume: number;
  progressMs: number;
  durationMs: number;
  needsUserGesture: boolean;
  musicAudioElement: HTMLAudioElement | null;
  radioVoicePresetId: VoicePresetId;
  radioVoicePresets: typeof voicePresets;
  setRadioVoicePresetId: (presetId: VoicePresetId) => void;
  setUserVolume: (volume: number) => void;
  seekTo: (nextMs: number) => void;
  resumePlayback: () => void;
  runCommand: (command: PlayerCommand, trackId?: string) => void;
  loadPlaylist: (
    playlistId: MusicPlaylistId,
    options?: { forceRefresh?: boolean },
  ) => void;
  renderCurrentRadio: () => void;
  clearCurrentRadioScriptCache: () => void;
};

const PlayerContext = createContext<PlayerContextValue | undefined>(undefined);
const SILENT_AUDIO_URL =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=";

export function PlayerProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const musicAudioRef = useRef<HTMLAudioElement>(null);
  const radioAudioRef = useRef<HTMLAudioElement>(null);
  const duckingTimerRef = useRef<number | undefined>(undefined);
  const captionFrameRef = useRef<number | undefined>(undefined);
  const [radioEpisode, setRadioEpisode] = useState<RadioRenderResponse>();
  const [preloadedNextEpisode, setPreloadedNextEpisode] =
    useState<RadioRenderResponse>();
  const [captionMs, setCaptionMs] = useState(0);
  const [radioStatus, setRadioStatus] = useState("等待播报开始。");
  const [userVolume, setUserVolumeState] = useState(0.82);
  const [duckedVolume, setDuckedVolume] = useState(0.82);
  const [progressMs, setProgressMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [needsUserGesture, setNeedsUserGesture] = useState(false);
  const [radioCacheStatus, setRadioCacheStatus] = useState("等待电台文案生成。");
  const [isClearingRadioCache, setIsClearingRadioCache] = useState(false);
  const [isPreparingPlayback, setIsPreparingPlayback] = useState(false);
  const [queueView, setQueueView] = useState<QueueView>();
  const [activeStage, setActiveStage] = useState<"idle" | "radio" | "music">("idle");
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [musicAudioElement, setMusicAudioElement] =
    useState<HTMLAudioElement | null>(null);
  const [radioVoicePresetId, setRadioVoicePresetId] =
    useState<VoicePresetId>("luoli");
  const lastPreparedTrackIdRef = useRef<string | undefined>(undefined);
  const activeRadioEpisodeRef = useRef<RadioRenderResponse | undefined>(undefined);

  const { data, isLoading } = useQuery({
    queryKey: ["music", "current"],
    queryFn: fetchPlaybackState,
  });

  const control = useMutation({
    mutationFn: ({
      command,
      trackId,
    }: {
      command: PlayerCommand;
      trackId?: string;
    }) => sendMusicControl(command, trackId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["music", "current"] });
    },
  });

  const playlistLoad = useMutation({
    mutationFn: ({
      playlistId,
      options,
    }: {
      playlistId: MusicPlaylistId;
      options?: { forceRefresh?: boolean };
    }) => loadMusicPlaylist(playlistId, options),
    onSuccess: (playback) => {
      setQueueView({
        playlist: playback.playlist,
        queue: playback.queue,
        recommendationDebug: playback.recommendationDebug,
      });
      setRadioStatus(
        playback.playlist?.id === "recommended"
          ? "已载入推荐歌单，当前歌曲会继续播放。"
          : "已载入种子歌单，当前歌曲会继续播放。",
      );
    },
  });

  const current = data?.current;
  const queue = useMemo(
    () => queueView?.queue ?? data?.queue ?? [],
    [data?.queue, queueView?.queue],
  );
  const playback = useMemo<PlaybackState | undefined>(() => {
    if (!data) {
      return undefined;
    }

    if (!queueView) {
      return data;
    }

    return {
      ...data,
      queue: queueView.queue,
      playlist: queueView.playlist,
      recommendationDebug: queueView.recommendationDebug,
    };
  }, [data, queueView]);
  const isPlaying = data?.isPlaying ?? false;
  const effectiveVolume = Math.min(userVolume, duckedVolume);
  const currentCaption = useMemo(
    () => findCurrentSubtitle(radioEpisode?.subtitles ?? [], captionMs),
    [captionMs, radioEpisode?.subtitles],
  );
  const currentCaptionIndex = useMemo(
    () => findCurrentSubtitleIndex(radioEpisode?.subtitles ?? [], captionMs),
    [captionMs, radioEpisode?.subtitles],
  );
  const {
    data: lyricLines = [],
  } = useQuery({
    queryKey: ["music", "lyrics", current?.id],
    queryFn: () => fetchLyrics(current?.id ?? ""),
    enabled: Boolean(current?.id),
    retry: false,
  });
  const lyricLineIndex = useMemo(
    () => findCurrentLyricIndex(lyricLines, progressMs),
    [lyricLines, progressMs],
  );
  const radioScript = radioEpisode?.script ?? buildFallbackScript(current);

  const unlockAudio = useCallback(async () => {
    if (audioUnlocked) {
      return;
    }

    const radioAudio = radioAudioRef.current;
    const musicAudio = musicAudioRef.current;
    if (radioAudio) {
      const previousSrc = radioAudio.getAttribute("src");
      const previousMuted = radioAudio.muted;
      if (!previousSrc) {
        radioAudio.src = SILENT_AUDIO_URL;
      }
      radioAudio.muted = true;
      await radioAudio
        .play()
        .then(() => {
          radioAudio.pause();
          radioAudio.currentTime = 0;
        })
        .catch(() => undefined);
      radioAudio.muted = previousMuted;
      if (!previousSrc) {
        radioAudio.removeAttribute("src");
        radioAudio.load();
      }
    }
    musicAudio?.load();
    setAudioUnlocked(true);
  }, [audioUnlocked]);

  const selectRadioVoicePreset = useCallback((presetId: VoicePresetId) => {
    setRadioVoicePresetId(presetId);
    setPreloadedNextEpisode(undefined);
  }, []);

  const preloadNextRadio = useCallback(
    async (track: Track, playbackQueue: Track[]) => {
      const nextTrack = getNextTrack(track, playbackQueue);
      if (!nextTrack) {
        setPreloadedNextEpisode(undefined);
        return;
      }

      const episode = await renderRadioEpisode({
        currentTrack: toRadioTrack(nextTrack),
        queue: playbackQueue.map(toRadioTrack),
        tone: "quiet_gallery",
        voicePrompt: getVoicePreset(radioVoicePresetId).prompt,
      });
      setPreloadedNextEpisode(episode);
    },
    [radioVoicePresetId],
  );

  const startSong = useCallback((track = current) => {
    const audio = musicAudioRef.current;
    if (!audio || !track?.streamUrl) {
      setRadioStatus(
        track?.source === "lx"
          ? "已交给 LX Music 本地播放器播放。"
          : track?.playbackIssue?.message ?? "当前歌曲没有可播放音频。",
      );
      return Promise.resolve(false);
    }

    if (audio.getAttribute("src") !== track.streamUrl) {
      audio.src = track.streamUrl;
      audio.load();
    }
    audio.volume = effectiveVolume;
    setActiveStage("music");
    return audio
      .play()
      .then(() => true)
      .catch(() => {
        setNeedsUserGesture(true);
        setRadioStatus("浏览器暂未允许播放歌曲，请再点一次播放。");
        return false;
      });
  }, [
    current,
    effectiveVolume,
  ]);

  const loadRadioAudio = useCallback((episode: RadioRenderResponse | undefined) => {
    const radioAudio = radioAudioRef.current;
    if (!episode?.audioUrl || !radioAudio) {
      return Promise.resolve(false);
    }

    setRadioStatus("正在加载电台声音。");
    radioAudio.src = episode.audioUrl;
    radioAudio.currentTime = 0;
    radioAudio.preload = "auto";
    radioAudio.load();

    if (radioAudio.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      return Promise.resolve(true);
    }

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ready: boolean) => {
        if (settled) {
          return;
        }
        settled = true;
        window.clearTimeout(timeout);
        radioAudio.removeEventListener("canplay", onCanPlay);
        radioAudio.removeEventListener("loadeddata", onCanPlay);
        radioAudio.removeEventListener("error", onError);
        resolve(ready);
      };
      const onCanPlay = () => finish(true);
      const onError = () => finish(false);
      const timeout = window.setTimeout(() => finish(true), 4_000);

      radioAudio.addEventListener("canplay", onCanPlay, { once: true });
      radioAudio.addEventListener("loadeddata", onCanPlay, { once: true });
      radioAudio.addEventListener("error", onError, { once: true });
    });
  }, []);

  const playEpisodeOverPrelude = useCallback(
    async (episode: RadioRenderResponse | undefined, track = current) => {
      await unlockAudio();
      activeRadioEpisodeRef.current = episode;
      setRadioEpisode(episode);
      setCaptionMs(0);

      if (!episode?.audioUrl || !radioAudioRef.current) {
        await startSong(track);
        return;
      }

      const radioAudio = radioAudioRef.current;
      if (radioAudio.getAttribute("src") !== episode.audioUrl) {
        radioAudio.src = episode.audioUrl;
        radioAudio.load();
      }
      radioAudio.currentTime = 0;
      setActiveStage("radio");
      applyDuckingPlan({
        episode,
        userVolume,
        setDuckedVolume,
        timerRef: duckingTimerRef,
      });
      const radioStarted = await radioAudio.play().then(() => true).catch(() => {
        setNeedsUserGesture(true);
        setRadioStatus("当前文案未被播放。请再点一次播放。");
        return false;
      });
      if (!radioStarted) {
        musicAudioRef.current?.pause();
        restoreMusicVolume({
          episode,
          targetVolume: userVolume,
          setDuckedVolume,
          timerRef: duckingTimerRef,
        });
        return;
      }
      await startSong(track);
    },
    [current, startSong, unlockAudio, userVolume],
  );

  const resumePlayback = useCallback(() => {
    if (radioEpisode?.trackId === current?.id && radioEpisode?.audioUrl) {
      void playEpisodeOverPrelude(radioEpisode, current);
      return;
    }

    void startSong();
  }, [current, playEpisodeOverPrelude, radioEpisode, startSong]);

  const prepareTrackIntro = useCallback(
    async (
      track: Track,
      playbackQueue: Track[],
      options?: { forceRefresh?: boolean },
    ) => {
      setRadioStatus("正在准备电台文案与声音。");
      lastPreparedTrackIdRef.current = track.id;

      const episode =
        !options?.forceRefresh && preloadedNextEpisode?.trackId === track.id
          ? preloadedNextEpisode
          : await renderRadioEpisode({
              currentTrack: toRadioTrack(track),
              queue: playbackQueue.map(toRadioTrack),
              tone: "quiet_gallery",
              voicePrompt: getVoicePreset(radioVoicePresetId).prompt,
            }, options);
      setPreloadedNextEpisode(undefined);
      setRadioCacheStatus(formatRadioCacheStatus(episode));
      await loadRadioAudio(episode);
      return episode;
    },
    [loadRadioAudio, preloadedNextEpisode, radioVoicePresetId],
  );

  const preparePlayback = useCallback(
    async (
      track: Track,
      playbackQueue: Track[],
      options?: { forceRefresh?: boolean },
    ): Promise<PreparedPlayback> => {
      const episode = await prepareTrackIntro(track, playbackQueue, options);
      return { track, episode };
    },
    [prepareTrackIntro],
  );

  const startPreparedPlayback = useCallback(
    async ({ track, episode }: PreparedPlayback) => {
      lastPreparedTrackIdRef.current = track.id;
      await playEpisodeOverPrelude(episode, track);
      void preloadNextRadio(track, queue);
    },
    [
      playEpisodeOverPrelude,
      preloadNextRadio,
      queue,
    ],
  );

  const runPreparedCommand = useCallback(
    async (command: Exclude<PlayerCommand, "pause">, trackId?: string) => {
      if (isPreparingPlayback) {
        return;
      }

      setIsPreparingPlayback(true);
      await unlockAudio();
      try {
        const targetTrack = resolveCommandTrack(command, trackId, current, queue);
        if (!targetTrack) {
          const result = await control.mutateAsync({ command, trackId });
          if (isPlaybackState(result)) {
            setQueueView(undefined);
            queryClient.setQueryData(["music", "current"], result);
          }
          return;
        }

        const prepared = await preparePlayback(targetTrack, queue);
        const controlCommand = resolveProviderCommand(command, targetTrack, current, queue);
        const result = await control.mutateAsync(controlCommand);
        const playbackTrack = isPlaybackState(result) ? result.current : targetTrack;

        if (isPlaybackState(result)) {
          setQueueView(undefined);
          queryClient.setQueryData(["music", "current"], result);
        }

        await startPreparedPlayback({
          track: playbackTrack,
          episode: prepared.episode,
        });
      } finally {
        setIsPreparingPlayback(false);
      }
    },
    [
      control,
      current,
      isPreparingPlayback,
      preparePlayback,
      queryClient,
      queue,
      startPreparedPlayback,
      unlockAudio,
    ],
  );

  const renderCurrentRadio = useCallback(() => {
    if (!current) {
      return;
    }
    void preparePlayback(current, queue, { forceRefresh: true })
      .then(startPreparedPlayback)
      .catch((error) => {
        setRadioStatus(
          error instanceof Error ? error.message : "电台播报生成失败。",
        );
      });
  }, [current, preparePlayback, queue, startPreparedPlayback]);

  const clearCurrentRadioScriptCache = useCallback(() => {
    if (!current) {
      return;
    }

    setIsClearingRadioCache(true);
    void clearRadioScriptCache({
      currentTrack: toRadioTrack(current),
      tone: "quiet_gallery",
    })
      .then((result) => {
        setRadioCacheStatus(
          result.deleted
            ? "已清除当前歌曲的本地电台文案。"
            : "当前歌曲没有本地电台文案缓存。",
        );
      })
      .catch((error) => {
        setRadioCacheStatus(
          error instanceof Error ? error.message : "清除电台文案缓存失败。",
        );
      })
      .finally(() => setIsClearingRadioCache(false));
  }, [current]);

  const runCommand = useCallback(
    (command: PlayerCommand, trackId?: string) => {
      if (command === "pause") {
        control.mutate({ command, trackId });
        return;
      }

      void runPreparedCommand(command, trackId).catch((error) => {
        setRadioStatus(
          error instanceof Error ? error.message : "播放准备失败。",
        );
      });
    },
    [
      control,
      runPreparedCommand,
    ],
  );

  const loadPlaylist = useCallback(
    (playlistId: MusicPlaylistId, options?: { forceRefresh?: boolean }) => {
      void unlockAudio();
      playlistLoad.mutate({ playlistId, options });
    },
    [playlistLoad, unlockAudio],
  );

  const setMusicAudioRef = useCallback((element: HTMLAudioElement | null) => {
    musicAudioRef.current = element;
    setMusicAudioElement(element);
  }, []);

  const seekTo = useCallback((nextMs: number) => {
    const audio = musicAudioRef.current;
    if (!audio) {
      return;
    }

    const nextSeconds = Math.max(0, nextMs / 1_000);
    audio.currentTime = nextSeconds;
    setProgressMs(nextSeconds * 1_000);
  }, []);

  useEffect(() => {
    if (!current || !isPlaying) {
      return;
    }

    if (lastPreparedTrackIdRef.current === current.id) {
      return;
    }

    void preparePlayback(current, queue)
      .then(startPreparedPlayback)
      .catch((error) => {
        setRadioStatus(
          error instanceof Error ? error.message : "电台播报生成失败。",
        );
      });
  }, [current, isPlaying, preparePlayback, queue, startPreparedPlayback]);

  useEffect(() => {
    if (!current || isPlaying || radioEpisode?.trackId === current.id) {
      return;
    }

    let cancelled = false;
    void renderRadioEpisode({
      currentTrack: toRadioTrack(current),
      queue: queue.map(toRadioTrack),
      tone: "quiet_gallery",
      voicePrompt: getVoicePreset(radioVoicePresetId).prompt,
    }).then((episode) => {
      if (!cancelled) {
        setRadioEpisode(episode);
        setRadioCacheStatus(formatRadioCacheStatus(episode));
      }
    }).catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [current, isPlaying, queue, radioEpisode?.trackId, radioVoicePresetId]);

  useEffect(() => {
    const audio = musicAudioRef.current;
    if (audio) {
      audio.volume = effectiveVolume;
    }

    if (current?.source === "lx") {
      void fetch("/api/music/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: "volume", volume: effectiveVolume }),
      }).catch(() => undefined);
    }
  }, [current?.source, effectiveVolume]);

  useEffect(() => {
    if (!isPlaying) {
      musicAudioRef.current?.pause();
      radioAudioRef.current?.pause();
    }
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      clearDuckingTimer(duckingTimerRef);
      stopCaptionFrame(captionFrameRef);
    };
  }, []);

  const value = useMemo<PlayerContextValue>(
    () => ({
      playback,
      current,
      queue,
      isLoading,
      isPlaying,
      isPending: control.isPending || isPreparingPlayback,
      isLoadingPlaylist: playlistLoad.isPending,
      radioEpisode,
      preloadedNextEpisode,
      radioStatus,
      radioCaption: currentCaption?.text ?? "等待播报开始。",
      radioCaptionIndex: currentCaptionIndex,
      radioSubtitles: radioEpisode?.subtitles ?? [],
      lyricLines,
      lyricLineIndex,
      radioScript,
      radioCacheStatus,
      isClearingRadioCache,
      userVolume,
      effectiveVolume,
      progressMs,
      durationMs: durationMs || (current?.durationSeconds ?? 0) * 1_000,
      needsUserGesture,
      musicAudioElement,
      radioVoicePresetId,
      radioVoicePresets: voicePresets,
      setRadioVoicePresetId: selectRadioVoicePreset,
      setUserVolume: (volume) => {
        const nextVolume = clampVolume(volume);
        setUserVolumeState(nextVolume);
        setDuckedVolume((currentVolume) =>
          currentVolume >= userVolume ? nextVolume : Math.min(currentVolume, nextVolume),
        );
      },
      seekTo,
      resumePlayback,
      runCommand,
      loadPlaylist,
      renderCurrentRadio,
      clearCurrentRadioScriptCache,
    }),
    [
      playback,
      current,
      queue,
      isLoading,
      isPlaying,
      control.isPending,
      isPreparingPlayback,
      playlistLoad.isPending,
      radioEpisode,
      preloadedNextEpisode,
      radioStatus,
      currentCaption?.text,
      currentCaptionIndex,
      lyricLineIndex,
      lyricLines,
      radioScript,
      radioCacheStatus,
      isClearingRadioCache,
      userVolume,
      effectiveVolume,
      progressMs,
      durationMs,
      needsUserGesture,
      musicAudioElement,
      radioVoicePresetId,
      selectRadioVoicePreset,
      seekTo,
      resumePlayback,
      runCommand,
      loadPlaylist,
      renderCurrentRadio,
      clearCurrentRadioScriptCache,
    ],
  );

  return (
    <PlayerContext.Provider value={value}>
      {children}
      <audio
        ref={radioAudioRef}
        data-testid="radio-audio"
        src={radioEpisode?.audioUrl || undefined}
        className="hidden"
        onEnded={() => {
          stopCaptionFrame(captionFrameRef);
          const episode = activeRadioEpisodeRef.current;
          restoreMusicVolume({
            episode,
            targetVolume: userVolume,
            setDuckedVolume,
            timerRef: duckingTimerRef,
          });
          setRadioStatus("电台文案已结束，歌曲继续播放。");
          setActiveStage("music");
        }}
        onPause={() => {
          stopCaptionFrame(captionFrameRef);
          const episode = activeRadioEpisodeRef.current;
          restoreMusicVolume({
            episode,
            targetVolume: userVolume,
            setDuckedVolume,
            timerRef: duckingTimerRef,
          });
        }}
        onPlay={() => {
          setActiveStage("radio");
          setNeedsUserGesture(false);
          startCaptionFrame(
            radioAudioRef,
            activeRadioEpisodeRef,
            setCaptionMs,
            captionFrameRef,
          );
          const episode = activeRadioEpisodeRef.current ?? radioEpisode;
          applyDuckingPlan({
            episode,
            userVolume,
            setDuckedVolume,
            timerRef: duckingTimerRef,
          });
          setRadioStatus("正在播放电台文案。");
        }}
        onTimeUpdate={(event) => {
          setCaptionMs(
            getSyncedCaptionMs(event.currentTarget, activeRadioEpisodeRef.current),
          );
        }}
      />
      <audio
        ref={setMusicAudioRef}
        data-testid="music-audio"
        src={current?.streamUrl}
        className="hidden"
        preload="auto"
        onDurationChange={(event) => {
          const duration = event.currentTarget.duration;
          setDurationMs(Number.isFinite(duration) ? duration * 1_000 : 0);
        }}
        onEnded={() => {
          setProgressMs(0);
          setActiveStage("idle");
          lastPreparedTrackIdRef.current = undefined;
          runCommand("next");
        }}
        onTimeUpdate={(event) => {
          if (activeStage === "music") {
            setNeedsUserGesture(false);
          }
          setProgressMs(event.currentTarget.currentTime * 1_000);
        }}
      />
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const context = useContext(PlayerContext);

  if (!context) {
    throw new Error("usePlayer must be used inside PlayerProvider");
  }

  return context;
}

function toRadioTrack(track: Track) {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    reason: track.reason,
    moodTags: track.moodTags,
    sourceTags: track.sourceTags,
    vocalType: track.vocalType,
    energy: track.energy,
  };
}

function getNextTrack(current: Track, queue: Track[]) {
  if (queue.length === 0) {
    return undefined;
  }

  const index = queue.findIndex((track) => track.id === current.id);
  if (index < 0) {
    return queue[0];
  }

  return queue[(index + 1 + queue.length) % queue.length];
}

function getPreviousTrack(current: Track, queue: Track[]) {
  if (queue.length === 0) {
    return undefined;
  }

  const index = queue.findIndex((track) => track.id === current.id);
  if (index < 0) {
    return queue[queue.length - 1];
  }

  return queue[(index - 1 + queue.length) % queue.length];
}

function resolveProviderCommand(
  command: Exclude<PlayerCommand, "pause">,
  targetTrack: Track,
  current: Track | undefined,
  queue: Track[],
) {
  const currentIsInQueue = Boolean(
    current && queue.some((track) => track.id === current.id),
  );

  if ((command === "next" || command === "previous") && !currentIsInQueue) {
    return {
      command: "play" as const,
      trackId: targetTrack.id,
    };
  }

  return {
    command,
    trackId: command === "play" ? targetTrack.id : undefined,
  };
}

function resolveCommandTrack(
  command: Exclude<PlayerCommand, "pause">,
  trackId: string | undefined,
  current: Track | undefined,
  queue: Track[],
) {
  if (command === "play" && trackId) {
    return queue.find((track) => track.id === trackId) ?? current;
  }

  if (command === "next" && current) {
    return getNextTrack(current, queue);
  }

  if (command === "previous" && current) {
    return getPreviousTrack(current, queue);
  }

  return current;
}

function isPlaybackState(
  value: PlaybackState | { paused: true },
): value is PlaybackState {
  return "current" in value && "queue" in value;
}

function startCaptionFrame(
  audioRef: MutableRefObject<HTMLAudioElement | null>,
  episodeRef: MutableRefObject<RadioRenderResponse | undefined>,
  setCaptionMs: (value: number) => void,
  frameRef: MutableRefObject<number | undefined>,
) {
  stopCaptionFrame(frameRef);

  const tick = () => {
    const audio = audioRef.current;
    if (!audio || audio.paused || audio.ended) {
      frameRef.current = undefined;
      return;
    }

    setCaptionMs(getSyncedCaptionMs(audio, episodeRef.current));
    frameRef.current = window.requestAnimationFrame(tick);
  };

  frameRef.current = window.requestAnimationFrame(tick);
}

function getSyncedCaptionMs(
  audio: HTMLAudioElement,
  episode: RadioRenderResponse | undefined,
) {
  const rawMs = audio.currentTime * 1_000;
  const audioDurationMs = Number.isFinite(audio.duration) ? audio.duration * 1_000 : 0;

  if (!episode?.durationMs || !audioDurationMs) {
    return rawMs;
  }

  return rawMs * (episode.durationMs / audioDurationMs);
}

function stopCaptionFrame(frameRef: MutableRefObject<number | undefined>) {
  if (frameRef.current !== undefined) {
    window.cancelAnimationFrame(frameRef.current);
    frameRef.current = undefined;
  }
}

function buildFallbackScript(track?: Track) {
  if (!track) {
    return "这里是 SkyMu。等待一首歌进入房间。";
  }

  const reason = (track.reason ?? "声音会保持轻一点").replace(/[。！？!?]+$/, "");
  return `这里是 SkyMu 电台。接下来停在 ${track.artist} 的《${track.title}》。${reason}。`;
}

function formatRadioCacheStatus(episode: RadioRenderResponse) {
  const ttsStatus = episode.ttsCacheKey
    ? episode.ttsCacheHit
      ? "声音来自本地缓存。"
      : "声音已生成并写入本地缓存。"
    : "声音缓存状态未知。";

  if (episode.scriptCacheHit) {
    return `当前文案来自本地缓存，${ttsStatus}`;
  }

  if (episode.scriptSource === "brain") {
    return `当前文案来自 LLM 生成，已写入本地缓存，${ttsStatus}`;
  }

  return `当前文案为系统 fallback，未写入缓存，${ttsStatus}`;
}

function findCurrentSubtitle(subtitles: TtsSegment[], currentMs: number) {
  return subtitles.find(
    (subtitle) => currentMs >= subtitle.startMs && currentMs <= subtitle.endMs,
  );
}

function findCurrentSubtitleIndex(subtitles: TtsSegment[], currentMs: number) {
  return subtitles.findIndex(
    (subtitle) => currentMs >= subtitle.startMs && currentMs <= subtitle.endMs,
  );
}

function findCurrentLyricIndex(lines: LyricLine[], currentMs: number) {
  if (lines.length === 0) {
    return -1;
  }

  const index = lines.findIndex((line, lineIndex) => {
    const nextLine = lines[lineIndex + 1];
    return currentMs >= line.startMs && (!nextLine || currentMs < nextLine.startMs);
  });

  return index;
}

function clampVolume(volume: number) {
  return Math.min(1, Math.max(0, volume));
}

function applyDuckingPlan({
  episode,
  userVolume,
  setDuckedVolume,
  timerRef,
}: {
  episode: RadioRenderResponse | undefined;
  userVolume: number;
  setDuckedVolume: (volume: number) => void;
  timerRef: MutableRefObject<number | undefined>;
}) {
  if (!episode?.ducking.enabled) {
    return;
  }

  fadeVolume({
    from: userVolume,
    to: Math.min(userVolume, episode.ducking.targetMusicVolume),
    durationMs: episode.ducking.fadeMs,
    setVolume: setDuckedVolume,
    timerRef,
  });
}

function restoreMusicVolume({
  episode,
  targetVolume,
  setDuckedVolume,
  timerRef,
}: {
  episode: RadioRenderResponse | undefined;
  targetVolume: number;
  setDuckedVolume: (volume: number) => void;
  timerRef: MutableRefObject<number | undefined>;
}) {
  fadeVolume({
    from: episode?.ducking.targetMusicVolume ?? targetVolume,
    to: targetVolume,
    durationMs: episode?.ducking.releaseMs ?? 1_000,
    setVolume: setDuckedVolume,
    timerRef,
  });
}

function fadeVolume({
  from,
  to,
  durationMs,
  setVolume,
  timerRef,
}: {
  from: number;
  to: number;
  durationMs: number;
  setVolume: (volume: number) => void;
  timerRef: MutableRefObject<number | undefined>;
}) {
  clearDuckingTimer(timerRef);
  const startedAt = performance.now();

  timerRef.current = window.setInterval(() => {
    const progress = Math.min(1, (performance.now() - startedAt) / durationMs);
    setVolume(Number((from + (to - from) * progress).toFixed(2)));

    if (progress >= 1) {
      clearDuckingTimer(timerRef);
    }
  }, 80);
}

function clearDuckingTimer(timerRef: MutableRefObject<number | undefined>) {
  if (timerRef.current !== undefined) {
    window.clearInterval(timerRef.current);
    timerRef.current = undefined;
  }
}
