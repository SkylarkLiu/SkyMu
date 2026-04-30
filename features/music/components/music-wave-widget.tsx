"use client";

import {
  useEffect,
  useState,
  type CSSProperties,
} from "react";

const BAR_COUNT = 18;
const MIN_BAR_HEIGHT = 8;
const MAX_BAR_HEIGHT = 46;
const pausedBars = [12, 16, 14, 20, 18, 24, 21, 26, 23, 25, 20, 22, 18, 19, 15, 17, 13, 14];
const waveFrames = [
  [10, 15, 20, 28, 35, 42, 38, 32, 26, 30, 34, 29, 24, 19, 16, 14, 12, 10],
  [12, 18, 25, 34, 42, 38, 31, 27, 35, 40, 36, 28, 22, 18, 20, 16, 13, 11],
  [9, 14, 19, 25, 31, 36, 44, 40, 33, 29, 25, 30, 34, 27, 21, 17, 14, 12],
  [11, 16, 22, 30, 39, 45, 41, 35, 30, 24, 28, 33, 31, 25, 19, 15, 13, 10],
  [10, 13, 17, 23, 29, 34, 39, 44, 37, 31, 27, 22, 25, 29, 24, 18, 14, 11],
];

type AudioGraph = {
  analyser: AnalyserNode;
  context: AudioContext;
  data: Uint8Array<ArrayBuffer>;
};

const audioGraphs = new WeakMap<HTMLAudioElement, AudioGraph>();

export function MusicWaveWidget({
  audioElement,
  isPlaying,
}: {
  audioElement: HTMLAudioElement | null;
  isPlaying: boolean;
}) {
  const [bars, setBars] = useState(pausedBars);
  const displayBars = isPlaying ? bars : pausedBars;

  useEffect(() => {
    if (!isPlaying) {
      return;
    }

    let animationFrame = 0;
    let fallbackTimer: number | undefined;
    let fallbackIndex = 0;
    let zeroFrameCount = 0;
    const graph = audioElement ? getAudioGraph(audioElement) : null;

    function drawFallbackFrame() {
      setBars(waveFrames[fallbackIndex % waveFrames.length]);
      fallbackIndex += 1;
    }

    function startFallback() {
      drawFallbackFrame();
      fallbackTimer = window.setInterval(drawFallbackFrame, 180);
    }

    if (!graph) {
      startFallback();
      return () => {
        if (fallbackTimer !== undefined) {
          window.clearInterval(fallbackTimer);
        }
      };
    }

    const activeGraph = graph;
    void activeGraph.context.resume().catch(() => undefined);

    function drawSpectrum() {
      activeGraph.analyser.getByteFrequencyData(activeGraph.data);
      const nextBars = compressFrequencyData(activeGraph.data);
      const average =
        nextBars.reduce((total, value) => total + value, 0) / nextBars.length;

      if (average <= MIN_BAR_HEIGHT + 2) {
        zeroFrameCount += 1;
      } else {
        zeroFrameCount = 0;
      }

      if (zeroFrameCount > 10) {
        setBars(waveFrames[fallbackIndex % waveFrames.length]);
        fallbackIndex += 1;
      } else {
        setBars(nextBars);
      }

      animationFrame = window.requestAnimationFrame(drawSpectrum);
    }

    animationFrame = window.requestAnimationFrame(drawSpectrum);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      if (fallbackTimer !== undefined) {
        window.clearInterval(fallbackTimer);
      }
    };
  }, [audioElement, isPlaying]);

  return (
    <div
      aria-hidden="true"
      className={`mx-auto mt-5 flex h-[68px] w-full max-w-[min(62vw,280px)] flex-col items-center justify-center rounded-xl border border-white/45 bg-white/24 px-8 py-3 shadow-soft backdrop-blur-[var(--blur-panel)] transition duration-[var(--dur-slow)] ease-soft sm:max-w-[310px] xl:max-w-[340px] ${
        isPlaying ? "opacity-90" : "opacity-55"
      }`}
      data-testid="music-wave-widget"
    >
      <div className="flex h-9 w-full items-end justify-between">
        {displayBars.map((height, index) => (
          <span
            key={index}
            className="skymu-wave-bar block w-1.5 rounded-full bg-text-muted/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] sm:w-2"
            style={{ "--wave-height": `${height}px` } as CSSProperties}
          />
        ))}
      </div>
      <p className="mt-2 whitespace-nowrap text-[10px] uppercase tracking-[0.22em] text-text-muted/70">
        SKYMU Radio
      </p>
    </div>
  );
}

function getAudioGraph(audioElement: HTMLAudioElement) {
  const existing = audioGraphs.get(audioElement);
  if (existing) {
    return existing;
  }

  try {
    const audioUrl = audioElement.currentSrc || audioElement.src;
    if (audioUrl && new URL(audioUrl, window.location.href).origin !== window.location.origin) {
      return null;
    }

    const AudioContextCtor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioContextCtor) {
      return null;
    }

    const context = new AudioContextCtor();
    const analyser = context.createAnalyser();
    const source = context.createMediaElementSource(audioElement);
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.84;
    source.connect(analyser);
    analyser.connect(context.destination);

    const graph = {
      analyser,
      context,
      data: new Uint8Array(analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>,
    };
    audioGraphs.set(audioElement, graph);
    return graph;
  } catch {
    return null;
  }
}

function compressFrequencyData(data: Uint8Array) {
  const usableBins = Math.max(1, Math.floor(data.length * 0.72));

  return Array.from({ length: BAR_COUNT }, (_, index) => {
    const startRatio = index / BAR_COUNT;
    const endRatio = (index + 1) / BAR_COUNT;
    const start = Math.floor(Math.pow(startRatio, 1.45) * usableBins);
    const end = Math.max(
      start + 1,
      Math.floor(Math.pow(endRatio, 1.45) * usableBins),
    );
    const slice = data.slice(start, end);
    const average =
      slice.reduce((total, value) => total + value, 0) / Math.max(1, slice.length);
    const tapered = average * (1 - Math.abs(index - BAR_COUNT * 0.42) / BAR_COUNT);
    const normalized = Math.min(1, tapered / 140);

    return Math.round(
      MIN_BAR_HEIGHT + normalized * (MAX_BAR_HEIGHT - MIN_BAR_HEIGHT),
    );
  });
}
