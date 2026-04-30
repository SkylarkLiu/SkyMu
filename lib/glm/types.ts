import type { AgentContext } from "@/features/agent/context";

export type GlmMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
};

export type GlmStructuredRequest = {
  message: string;
  context: AgentContext;
};

export type GlmPlaylistAnalysisRequest = {
  analysisPrompt: string;
  filledPrompt: string;
  playlistHash: string;
  requiredRules: string[];
};

export type GlmTrackMetadataRequest = {
  title: string;
  artist: string;
  album?: string;
};

export type GlmRecommendedPlaylistRequest = {
  seedPlaylist: {
    name: string;
    source: string;
    tracks: Array<{
      title: string;
      artist: string;
      album?: string;
      notes?: string;
      moodTags?: string[];
      sourceTags?: string[];
      vocalType?: "女声" | "男声" | "男女合唱" | "器乐";
      energy?: number;
    }>;
  };
  playlistAnalysis?: {
    tasteSummary: string;
    preferenceAxes: string[];
    searchDirections: string[];
    avoid: string[];
  };
  excludeTracks?: Array<{
    title: string;
    artist: string;
  }>;
  targetCount: number;
};

export type GlmRadioScriptRequest = {
  currentTrack: {
    title: string;
    artist: string;
    reason?: string;
    moodTags?: string[];
    sourceTags?: string[];
    vocalType?: "女声" | "男声" | "男女合唱" | "器乐";
    energy?: number;
  };
  queue?: Array<{
    title: string;
    artist: string;
    reason?: string;
    moodTags?: string[];
    sourceTags?: string[];
    vocalType?: "女声" | "男声" | "男女合唱" | "器乐";
    energy?: number;
  }>;
  tone: "late_night_dj" | "morning_radio" | "quiet_gallery";
  context: AgentContext;
};

export type GlmRadioScriptResponse = {
  script: string;
};

export type GlmProvider = {
  readonly kind: "brain" | "mock";
  completeStructured(request: GlmStructuredRequest): Promise<unknown>;
  completeRadioScript(request: GlmRadioScriptRequest): Promise<unknown>;
  completePlaylistAnalysis(request: GlmPlaylistAnalysisRequest): Promise<unknown>;
  completeTrackMetadata(request: GlmTrackMetadataRequest): Promise<unknown>;
  completeRecommendedPlaylist(
    request: GlmRecommendedPlaylistRequest,
  ): Promise<unknown>;
};
