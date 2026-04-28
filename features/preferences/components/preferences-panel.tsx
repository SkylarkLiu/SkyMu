"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { QuietInput } from "@/components/ui/quiet-input";
import { SoftButton } from "@/components/ui/soft-button";
import {
  createPreferenceRequest,
  deletePreferenceRequest,
  fetchPreferences,
  updatePreferenceRequest,
} from "@/features/preferences/client";
import type { Preference, PreferenceType } from "@/features/preferences/schema";

const preferenceTypes: PreferenceType[] = [
  "like",
  "dislike",
  "scene",
  "artist",
  "rule",
];

export function PreferencesPanel() {
  const queryClient = useQueryClient();
  const [label, setLabel] = useState("");
  const [type, setType] = useState<PreferenceType>("like");

  const preferences = useQuery({
    queryKey: ["preferences"],
    queryFn: fetchPreferences,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["preferences"] });
  };

  const createPreference = useMutation({
    mutationFn: createPreferenceRequest,
    onSuccess: () => {
      setLabel("");
      invalidate();
    },
  });

  const updatePreference = useMutation({
    mutationFn: ({ id, weight }: { id: string; weight: number }) =>
      updatePreferenceRequest(id, { weight }),
    onSuccess: invalidate,
  });

  const deletePreference = useMutation({
    mutationFn: deletePreferenceRequest,
    onSuccess: invalidate,
  });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = label.trim();
    if (!trimmed) {
      return;
    }

    createPreference.mutate({
      label: trimmed,
      type,
      weight: type === "dislike" ? -1 : 1,
      source: "user",
    });
  }

  return (
    <div data-testid="preferences-panel">
      <form
        data-testid="preference-form"
        className="grid gap-3 sm:grid-cols-[10rem_1fr_auto]"
        onSubmit={handleSubmit}
      >
        <select
          aria-label="Preference type"
          className="min-h-12 rounded-md border border-line-soft/55 bg-white/38 px-4 text-sm text-text-secondary outline-none transition duration-[var(--dur-fast)] ease-soft focus:border-white/80 focus:bg-white/58 focus:ring-2 focus:ring-accent-muted/70"
          value={type}
          onChange={(event) => setType(event.target.value as PreferenceType)}
        >
          {preferenceTypes.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <QuietInput
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="Add a private listening preference"
          aria-label="Preference label"
        />
        <SoftButton
          type="submit"
          tone="filled"
          disabled={createPreference.isPending}
        >
          Add
        </SoftButton>
      </form>

      <div className="mt-8 grid gap-3">
        {preferences.data?.map((preference) => (
          <PreferenceRow
            key={preference.id}
            preference={preference}
            onWeight={(weight) =>
              updatePreference.mutate({ id: preference.id, weight })
            }
            onDelete={() => deletePreference.mutate(preference.id)}
          />
        ))}
      </div>

      {preferences.isLoading ? (
        <p className="mt-6 text-sm text-text-muted">Reading saved labels.</p>
      ) : null}
      {preferences.isError ? (
        <p className="mt-6 text-sm text-text-muted">
          Preferences are quiet for the moment.
        </p>
      ) : null}
    </div>
  );
}

function PreferenceRow({
  preference,
  onWeight,
  onDelete,
}: {
  preference: Preference;
  onWeight: (weight: number) => void;
  onDelete: () => void;
}) {
  return (
    <article
      data-testid="preference-row"
      data-preference-label={preference.label}
      className="grid gap-3 rounded-lg border border-line-soft/40 bg-white/28 p-4 sm:grid-cols-[1fr_auto] sm:items-center"
    >
      <div>
        <p className="text-sm text-text-muted">
          {preference.type} · {preference.source} · weight {preference.weight}
        </p>
        <p className="mt-1 text-text-secondary">{preference.label}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <SoftButton onClick={() => onWeight(preference.weight - 1)}>
          Softer
        </SoftButton>
        <SoftButton onClick={() => onWeight(preference.weight + 1)}>
          Stronger
        </SoftButton>
        <SoftButton onClick={onDelete}>Remove</SoftButton>
      </div>
    </article>
  );
}
