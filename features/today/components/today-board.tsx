"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PanelCard } from "@/components/ui/panel-card";
import { SoftButton } from "@/components/ui/soft-button";
import { fetchTodayPlan, runSchedule, speakText } from "@/features/today/client";

const scheduleSlotBySection = {
  morning: "morning-focus",
  afternoon: "morning-focus",
  evening: "night-soften",
  night: "night-soften",
} as const;

export function TodayBoard() {
  const [voiceStatus, setVoiceStatus] = useState<string>();
  const [scheduleStatus, setScheduleStatus] = useState<string>();
  const today = useQuery({
    queryKey: ["today"],
    queryFn: fetchTodayPlan,
  });

  const schedule = useMutation({
    mutationFn: runSchedule,
    onSuccess: (run) => {
      setScheduleStatus(`Triggered: ${run.slot.label}`);
    },
  });

  const voice = useMutation({
    mutationFn: speakText,
    onSuccess: (result) => {
      setVoiceStatus(`Speaking: ${result.cacheKey}`);
    },
  });

  if (today.isLoading) {
    return <PanelCard>Reading the room for today.</PanelCard>;
  }

  if (!today.data) {
    return <PanelCard>Today is quiet for the moment.</PanelCard>;
  }

  return (
    <div data-testid="today-board" className="grid gap-4">
      <PanelCard className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <p className="text-sm text-text-muted">Context</p>
        <div className="text-sm leading-7 text-text-secondary">
          <p>
            {today.data.context.now.localTime} · {today.data.context.now.timezone}
          </p>
          <p>
            {today.data.context.weather.condition},{" "}
            {today.data.context.weather.temperatureC}C · mock weather
          </p>
          {voiceStatus ? (
            <p data-testid="today-voice-status">{voiceStatus}</p>
          ) : null}
          {scheduleStatus ? (
            <p data-testid="today-schedule-status">{scheduleStatus}</p>
          ) : null}
        </div>
      </PanelCard>

      {today.data.sections.map((section) => (
        <PanelCard
          key={section.id}
          data-testid={`today-section-${section.id}`}
          className={`grid gap-4 sm:grid-cols-[10rem_1fr] ${
            section.active ? "border-white/80 bg-white/56" : ""
          }`}
        >
          <div>
            <p className="text-sm text-text-muted">{section.label}</p>
            {section.active ? (
              <p className="mt-2 text-xs uppercase tracking-[0.18em] text-text-muted">
                Now
              </p>
            ) : null}
          </div>
          <div>
            <p className="leading-7 text-text-secondary">{section.suggestion}</p>
            <p className="mt-3 text-sm leading-6 text-text-muted">
              {section.reason}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <SoftButton
                data-testid={`today-speak-${section.id}`}
                disabled={voice.isPending}
                onClick={() => voice.mutate(section.suggestion)}
              >
                Speak
              </SoftButton>
              <SoftButton
                data-testid={`today-trigger-${section.id}`}
                disabled={schedule.isPending}
                onClick={() =>
                  schedule.mutate(scheduleSlotBySection[section.id])
                }
              >
                Trigger
              </SoftButton>
            </div>
          </div>
        </PanelCard>
      ))}
    </div>
  );
}
