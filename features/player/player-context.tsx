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

export function PlayerProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const musicAudioRef = useRef<HTMLAudioElement>(null);
  const radioAudioRef = useRef<HTMLAudioElement>(null);
  const duckingTimerRef = useRef<number | undefined>(undefined);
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
  const [activeStage, setActiveStage] = useState<"idle" | "radio" | "music">("idle");
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [musicAudioElement, setMusicAudioElement] =
    useState<HTMLAudioElement | null>(null);
  const [radioVoicePresetId, setRadioVoicePresetId] =
    useState<VoicePresetId>("yujie");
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
      lastPreparedTrackIdRef.current = undefined;
      activeRadioEpisodeRef.current = undefined;
      setRadioEpisode(undefined);
      setPreloadedNextEpisode(undefined);
      setCaptionMs(0);
      setProgressMs(0);
      setDurationMs(0);
      setRadioStatus(
        playback.playlist?.id === "recommended"
          ? "已切换到推荐歌单，等待播报开始。"
          : "已切换到种子歌单，等待播报开始。",
      );
      queryClient.setQueryData(["music", "current"], playback);
      void queryClient.invalidateQueries({ queryKey: ["music", "current"] });
    },
  });

  const current = data?.current;
  const queue = useMemo(() => data?.queue ?? [], [data?.queue]);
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

  const unlockAudio = useCallback(() => {
    if (audioUnlocked) {
      return;
    }

    const radioAudio = radioAudioRef.current;
    const musicAudio = musicAudioRef.current;
    radioAudio?.load();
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

  const startSong = useCallback(() => {
    const audio = musicAudioRef.current;
    if (!audio || !current?.streamUrl) {
      setRadioStatus(
        current?.source === "lx"
          ? "已交给 LX Music 本地播放器播放。"
          : current?.playbackIssue?.message ?? "当前歌曲没有可播放音频。",
      );
      return;
    }

    audio.volume = effectiveVolume;
    setActiveStage("music");
    void audio.play().catch(() => {
      setNeedsUserGesture(true);
      setRadioStatus("浏览器暂未允许播放歌曲，请再点一次播放。");
    });
  }, [
    current?.playbackIssue?.message,
    current?.source,
    current?.streamUrl,
    effectiveVolume,
  ]);

  const playEpisodeOverPrelude = useCallback(
    (episode: RadioRenderResponse | undefined) => {
      unlockAudio();
      activeRadioEpisodeRef.current = episode;
      setRadioEpisode(episode);
      setCaptionMs(0);
      startSong();

      if (!episode?.audioUrl || !radioAudioRef.current) {
        return;
      }

      const radioAudio = radioAudioRef.current;
      radioAudio.src = episode.audioUrl;
      radioAudio.currentTime = 0;
      setActiveStage("radio");
      applyDuckingPlan({
        episode,
        userVolume,
        setDuckedVolume,
        timerRef: duckingTimerRef,
      });
      void radioAudio.play().catch(() => {
        setNeedsUserGesture(true);
        setRadioStatus("当前文案未被播放。歌曲会先继续播放。");
      });
    },
    [startSong, unlockAudio, userVolume],
  );

  const playPreloadedEpisodeForTrack = useCallback(
    (trackId: string) => {
      const episode =
        preloadedNextEpisode?.trackId === trackId ? preloadedNextEpisode : undefined;

      if (!episode?.audioUrl || !radioAudioRef.current) {
        return false;
      }

      unlockAudio();
      activeRadioEpisodeRef.current = episode;
      lastPreparedTrackIdRef.current = trackId;
      setRadioEpisode(episode);
      setPreloadedNextEpisode(undefined);
      setCaptionMs(0);

      const radioAudio = radioAudioRef.current;
      radioAudio.src = episode.audioUrl;
      radioAudio.currentTime = 0;
      setActiveStage("radio");
      applyDuckingPlan({
        episode,
        userVolume,
        setDuckedVolume,
        timerRef: duckingTimerRef,
      });
      void radioAudio.play().catch(() => {
        setNeedsUserGesture(true);
        setRadioStatus("当前文案未被播放。浏览器没有允许这段电台音频自动开始。");
      });
      return true;
    },
    [preloadedNextEpisode, unlockAudio, userVolume],
  );

  const resumePlayback = useCallback(() => {
    if (radioEpisode?.trackId === current?.id && radioEpisode?.audioUrl) {
      playEpisodeOverPrelude(radioEpisode);
      return;
    }

    startSong();
  }, [current?.id, playEpisodeOverPrelude, radioEpisode, startSong]);

  const prepareTrackIntro = useCallback(
    async (
      track: Track,
      playbackQueue: Track[],
      options?: { forceRefresh?: boolean },
    ) => {
      setRadioStatus("正在生成电台文案。");
      lastPreparedTrackIdRef.current = track.id;

      if (preloadedNextEpisode?.trackId !== track.id) {
        startSong();
      }

      const episode =
        preloadedNextEpisode?.trackId === track.id
          ? preloadedNextEpisode
          : await renderRadioEpisode({
              currentTrack: toRadioTrack(track),
              queue: playbackQueue.map(toRadioTrack),
              tone: "quiet_gallery",
              voicePrompt: getVoicePreset(radioVoicePresetId).prompt,
            }, options);
      setPreloadedNextEpisode(undefined);
      setRadioCacheStatus(formatRadioCacheStatus(episode));
      playEpisodeOverPrelude(episode);
      void preloadNextRadio(track, playbackQueue);
    },
    [
      playEpisodeOverPrelude,
      preloadedNextEpisode,
      preloadNextRadio,
      radioVoicePresetId,
      startSong,
    ],
  );

  const renderCurrentRadio = useCallback(() => {
    if (!current) {
      return;
    }
    void prepareTrackIntro(current, queue, { forceRefresh: true });
  }, [current, prepareTrackIntro, queue]);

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
      unlockAudio();

      if (command === "resume" && current && radioEpisode?.trackId === current.id) {
        playEpisodeOverPrelude(radioEpisode);
      }

      if (command === "next" && current) {
        const nextTrack = getNextTrack(current, queue);
        if (nextTrack) {
          playPreloadedEpisodeForTrack(nextTrack.id);
        }
      }

      if (command === "play" && trackId) {
        playPreloadedEpisodeForTrack(trackId);
      }

      control.mutate({ command, trackId });
    },
    [
      control,
      current,
      playEpisodeOverPrelude,
      playPreloadedEpisodeForTrack,
      queue,
      radioEpisode,
      unlockAudio,
    ],
  );

  const loadPlaylist = useCallback(
    (playlistId: MusicPlaylistId, options?: { forceRefresh?: boolean }) => {
      unlockAudio();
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
      startSong();
      return;
    }

    void prepareTrackIntro(current, queue);
  }, [current, isPlaying, prepareTrackIntro, queue, startSong]);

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
    return () => clearDuckingTimer(duckingTimerRef);
  }, []);

  const value = useMemo<PlayerContextValue>(
    () => ({
      playback: data,
      current,
      queue,
      isLoading,
      isPlaying,
      isPending: control.isPending,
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
      data,
      current,
      queue,
      isLoading,
      isPlaying,
      control.isPending,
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
          setCaptionMs(event.currentTarget.currentTime * 1_000);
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
  return queue[(index + 1 + queue.length) % queue.length];
}

function buildFallbackScript(track?: Track) {
  if (!track) {
    return "这里是 SkyMu。等待一首歌进入房间。";
  }

  const reason = (track.reason ?? "声音会保持轻一点").replace(/[。！？!?]+$/, "");
  return `这里是 SkyMu 电台。接下来停在 ${track.artist} 的《${track.title}》。${reason}。`;
}

function formatRadioCacheStatus(episode: RadioRenderResponse) {
  if (episode.scriptCacheHit) {
    return "当前文案来自本地缓存。";
  }

  if (episode.scriptSource === "brain") {
    return "当前文案来自 LLM 生成，已写入本地缓存。";
  }

  return "当前文案为系统 fallback，未写入缓存。";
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
