import { defineConfig, devices } from "@playwright/test";

const e2eDbPath = "./tests/e2e/.tmp/skymu-e2e.sqlite";
const e2ePort = 3100;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  use: {
    baseURL: `http://127.0.0.1:${e2ePort}`,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `SKYMU_BRAIN_PROVIDER=deepseek DEEPSEEK_API_KEY= SKYMU_MUSIC_PROVIDER=mock VOICE_PROVIDER=mock SKYMU_DB_PATH=${e2eDbPath} SKYMU_MOCK_STREAM_URL=/audio/e2e-stream.mp3 pnpm exec next start --port ${e2ePort}`,
    url: `http://127.0.0.1:${e2ePort}`,
    reuseExistingServer: false,
  },
});
