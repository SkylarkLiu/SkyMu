"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { QuietInput } from "@/components/ui/quiet-input";
import { SoftButton } from "@/components/ui/soft-button";
import {
  addSeedPlaylistTrackRequest,
  analyzeSeedPlaylistTrackRequest,
  deleteSeedPlaylistTrackRequest,
  fetchSeedPlaylist,
  searchNeteaseSeedTracks,
  updateSeedPlaylistTrackRequest,
} from "@/features/music/seed-playlist-client";
import type { SeedPlaylistTrack } from "@/features/music/seed-playlist";

const vocalTypes: SeedPlaylistTrack["vocalType"][] = [
  "女声",
  "男声",
  "男女合唱",
  "器乐",
];

export function SeedPlaylistPanel() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [selectedTrack, setSelectedTrack] = useState<SeedPlaylistTrack | null>(
    null,
  );

  const playlist = useQuery({
    queryKey: ["seed-playlist"],
    queryFn: fetchSeedPlaylist,
  });
  const search = useMutation({
    mutationFn: searchNeteaseSeedTracks,
    onSuccess: (tracks) => setSelectedTrack(tracks[0] ?? null),
  });
  const invalidatePlaylist = () => {
    void queryClient.invalidateQueries({ queryKey: ["seed-playlist"] });
  };
  const addTrack = useMutation({
    mutationFn: addSeedPlaylistTrackRequest,
    onSuccess: () => {
      setTitle("");
      setArtist("");
      setSelectedTrack(null);
      invalidatePlaylist();
      void queryClient.invalidateQueries({ queryKey: ["music", "current"] });
    },
  });
  const deleteTrack = useMutation({
    mutationFn: deleteSeedPlaylistTrackRequest,
    onSuccess: () => {
      invalidatePlaylist();
      void queryClient.invalidateQueries({ queryKey: ["music", "current"] });
    },
  });
  const updateTrack = useMutation({
    mutationFn: updateSeedPlaylistTrackRequest,
    onSuccess: () => {
      invalidatePlaylist();
      void queryClient.invalidateQueries({ queryKey: ["music", "current"] });
    },
  });

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!title.trim() && !artist.trim()) {
      return;
    }

    search.mutate({
      title,
      artist,
    });
  }

  return (
    <div data-testid="preferences-panel" className="grid gap-8">
      <section className="grid gap-4">
        <div>
          <p className="text-sm text-text-muted">当前种子歌单</p>
          <h2 className="mt-2 text-2xl font-normal text-text-primary">
            {playlist.data?.name ?? "SkyMu 初始歌单"}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-text-muted">
            这里维护的是推荐链路读取的 seed-playlist。修改后，Chat 的“按我的歌单推荐”和 Now Playing 的推荐队列会读取同一份歌单文件。
          </p>
        </div>

        <div className="grid gap-3">
          {playlist.data?.tracks.map((track, index) => (
            <SeedTrackRow
              key={`${track.title}-${track.artist}-${index}`}
              index={index}
              isDeleting={deleteTrack.isPending}
              isSaving={updateTrack.isPending}
              track={track}
              onDelete={() => deleteTrack.mutate(index)}
              onSave={(nextTrack) =>
                updateTrack.mutate({
                  index,
                  track: nextTrack,
                })
              }
            />
          ))}
        </div>

        {playlist.isLoading ? (
          <p className="text-sm text-text-muted">正在读取种子歌单。</p>
        ) : null}
        {playlist.isError ? (
          <p className="text-sm text-text-muted">种子歌单暂时无法读取。</p>
        ) : null}
      </section>

      <section className="rounded-xl border border-line-soft/35 bg-white/18 p-4">
        <div className="mb-4">
          <p className="text-sm text-text-muted">从网易云添加歌曲</p>
          <p className="mt-1 text-xs leading-5 text-text-muted">
            可只填歌名、只填歌手，或同时填写；查询方式与网易云搜索关键词保持一致。
          </p>
        </div>
        <form
          data-testid="seed-playlist-search-form"
          className="grid gap-3 lg:grid-cols-[1fr_1fr_auto]"
          onSubmit={handleSearch}
        >
          <QuietInput
            aria-label="歌名"
            placeholder="歌名"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <QuietInput
            aria-label="歌手名"
            placeholder="歌手名"
            value={artist}
            onChange={(event) => setArtist(event.target.value)}
          />
          <SoftButton disabled={search.isPending} tone="filled" type="submit">
            搜索
          </SoftButton>
        </form>

        {search.isError ? (
          <p className="mt-4 text-sm text-text-muted">
            网易云搜索暂时不可用，请稍后再试。
          </p>
        ) : null}

        {search.data && search.data.length > 0 ? (
          <div className="mt-5 grid gap-2">
            {search.data.map((track, index) => {
              const selected =
                selectedTrack &&
                selectedTrack.title === track.title &&
                selectedTrack.artist === track.artist;

              return (
                <button
                  key={`${track.title}-${track.artist}-${index}`}
                  className={`rounded-lg border px-4 py-3 text-left transition duration-[var(--dur-base)] ease-soft hover:border-white/60 hover:bg-white/30 ${
                    selected
                      ? "border-white/65 bg-white/42"
                      : "border-line-soft/30 bg-white/12"
                  }`}
                  type="button"
                  onClick={() => setSelectedTrack(track)}
                >
                  <span className="block text-sm text-text-secondary">
                    {track.title}
                  </span>
                  <span className="mt-1 block text-xs text-text-muted">
                    {track.artist}
                    {track.album ? ` · ${track.album}` : ""}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}

        {selectedTrack ? (
          <div className="mt-5 rounded-lg border border-white/30 bg-white/16 p-4">
            <p className="text-xs text-text-muted">将添加</p>
            <p className="mt-1 text-sm text-text-secondary">
              {selectedTrack.title} · {selectedTrack.artist}
            </p>
            <SoftButton
              className="mt-4"
              disabled={addTrack.isPending}
              onClick={() => addTrack.mutate(selectedTrack)}
            >
              加入种子歌单
            </SoftButton>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function SeedTrackRow({
  index,
  isDeleting,
  isSaving,
  track,
  onDelete,
  onSave,
}: {
  index: number;
  isDeleting: boolean;
  isSaving: boolean;
  track: SeedPlaylistTrack;
  onDelete: () => void;
  onSave: (track: SeedPlaylistTrack) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState(track.notes);
  const [moodTags, setMoodTags] = useState(track.moodTags.join("，"));
  const [sourceTags, setSourceTags] = useState(track.sourceTags.join("，"));
  const [vocalType, setVocalType] =
    useState<SeedPlaylistTrack["vocalType"]>(track.vocalType);
  const [energy, setEnergy] = useState(track.energy);
  const analyzeTrack = useMutation({
    mutationFn: analyzeSeedPlaylistTrackRequest,
    onSuccess: (metadata) => {
      setNotes(metadata.notes);
      setMoodTags(metadata.moodTags.join("，"));
      setSourceTags(metadata.sourceTags.join("，"));
      setVocalType(metadata.vocalType);
      setEnergy(metadata.energy);
      onSave({
        ...track,
        ...metadata,
      });
      setEditing(false);
    },
  });

  function handleSave() {
    onSave({
      ...track,
      notes: notes.trim(),
      moodTags: parseTagInput(moodTags),
      sourceTags: parseTagInput(sourceTags),
      vocalType,
      energy,
    });
    setEditing(false);
  }

  return (
    <article
      data-testid="seed-playlist-track"
      className="rounded-lg border border-line-soft/35 bg-white/22 p-4"
    >
      <div className="grid gap-4 md:grid-cols-[2.5rem_minmax(0,1fr)_auto] md:items-start">
        <span className="text-sm text-text-muted">
          {String(index + 1).padStart(2, "0")}
        </span>
        <div className="min-w-0">
          <p className="truncate text-base text-text-primary">{track.title}</p>
          <p className="mt-1 truncate text-sm text-text-secondary">
            {track.artist}
            {track.album ? ` · ${track.album}` : ""}
          </p>
          <p className="mt-3 text-sm leading-6 text-text-muted">
            {track.notes || "暂无备注"}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[...track.moodTags, ...track.sourceTags].slice(0, 6).map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-white/35 bg-white/18 px-2 py-1 text-xs text-text-muted"
              >
                {tag}
              </span>
            ))}
            <span className="rounded-full border border-white/35 bg-white/18 px-2 py-1 text-xs text-text-muted">
              {track.vocalType} · 能量 {track.energy}/5
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 md:justify-end">
          <SoftButton onClick={() => setEditing((value) => !value)}>
            {editing ? "收起" : "编辑元数据"}
          </SoftButton>
          <SoftButton disabled={isDeleting} onClick={onDelete}>
            删除
          </SoftButton>
        </div>
      </div>

      {editing ? (
        <div
          data-testid="seed-track-metadata-editor"
          className="mt-5 grid gap-4 rounded-lg border border-white/30 bg-white/14 p-4"
        >
          <label className="grid gap-2 text-xs text-text-muted">
            备注
            <QuietInput
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="例如：华语女声，克制但有情绪张力"
            />
          </label>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="grid gap-2 text-xs text-text-muted">
              情绪标签
              <QuietInput
                value={moodTags}
                onChange={(event) => setMoodTags(event.target.value)}
                placeholder="克制，回望，不舍"
              />
            </label>
            <label className="grid gap-2 text-xs text-text-muted">
              来源标签
              <QuietInput
                value={sourceTags}
                onChange={(event) => setSourceTags(event.target.value)}
                placeholder="华语流行，女声抒情"
              />
            </label>
          </div>

          <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
            <label className="grid gap-2 text-xs text-text-muted">
              人声类型
              <select
                className="min-h-12 rounded-md border border-line-soft/55 bg-white/38 px-4 text-sm text-text-secondary outline-none transition duration-[var(--dur-fast)] ease-soft focus:border-white/80 focus:bg-white/58 focus:ring-2 focus:ring-accent-muted/70"
                value={vocalType}
                onChange={(event) =>
                  setVocalType(event.target.value as SeedPlaylistTrack["vocalType"])
                }
              >
                {vocalTypes.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-xs text-text-muted">
              能量 {energy}/5
              <input
                className="skymu-range mt-2 w-full"
                max={5}
                min={1}
                step={1}
                type="range"
                value={energy}
                onChange={(event) => setEnergy(Number(event.target.value))}
              />
            </label>
            <SoftButton disabled={isSaving} tone="filled" onClick={handleSave}>
              保存元数据
            </SoftButton>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <SoftButton
              disabled={analyzeTrack.isPending || isSaving}
              onClick={() =>
                analyzeTrack.mutate({
                  title: track.title,
                  artist: track.artist,
                  album: track.album,
                })
              }
            >
              {analyzeTrack.isPending ? "分析中" : "自动分析这首歌"}
            </SoftButton>
            {analyzeTrack.isError ? (
              <p className="text-xs text-text-muted">
                自动分析暂时不可用，可以先手动填写。
              </p>
            ) : null}
          </div>
          <p className="text-xs leading-5 text-text-muted">
            多个标签可用中文逗号、英文逗号或空格分隔。保存后，LLM 推荐和电台文案都会读取这些新线索。
          </p>
        </div>
      ) : null}
    </article>
  );
}

function parseTagInput(value: string) {
  return Array.from(
    new Set(
      value
        .split(/[,\s，、]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}
