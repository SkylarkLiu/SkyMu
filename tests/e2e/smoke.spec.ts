import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test } from "@playwright/test";

const e2eDbPath = join(process.cwd(), "tests/e2e/.tmp/skymu-e2e.sqlite");

test.beforeAll(() => {
  mkdirSync(dirname(e2eDbPath), { recursive: true });
  rmSync(e2eDbPath, { force: true });
  rmSync(`${e2eDbPath}-shm`, { force: true });
  rmSync(`${e2eDbPath}-wal`, { force: true });
});

test("root redirects to now playing", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/now$/);
  await expect(page.getByTestId("now-playing-panel")).toBeVisible();
});

test("agent recommendation updates the player", async ({ page }) => {
  await page.goto("/chat");

  await page.getByLabel("给 SkyMu 发消息").fill("来点适合凌晨写字的歌");
  await page.getByRole("button", { name: "发送" }).click();

  await expect(page.getByTestId("agent-tool-result")).toContainText(
    "music.recommend",
  );

  await page.goto("/now");
  await expect(page.getByTestId("now-playing-panel")).toBeVisible();
  await expect(page.getByTestId("current-track-title")).toContainText(
    "Forever Young",
  );

  await page.getByTestId("player-next").click();
  await expect(page.getByTestId("current-track-title")).toContainText(
    "哀と悲",
  );
});

test("chat seed playlist shortcut triggers recommendation flow", async ({ page }) => {
  await page.goto("/chat");

  await page.getByTestId("seed-playlist-recommend").click();

  await expect(page.getByTestId("chat-entry-user")).toContainText(
    "按我的歌单推荐",
  );
  await expect(page.getByTestId("agent-tool-result")).toContainText(
    "music.recommend",
  );

  await page.goto("/now");
  await expect(page.getByTestId("now-playing-panel")).toBeVisible();
  await expect(page.getByTestId("current-track-title")).toBeVisible();
});

test("now playing binds streamUrl into the music audio element", async ({
  page,
}) => {
  await page.goto("/now");
  await expect(page.getByTestId("now-playing-panel")).toBeVisible();

  const musicAudio = page.getByTestId("music-audio");
  await expect(musicAudio).toHaveAttribute("src", /\/audio\/e2e-stream\.mp3$/);

  await page.getByTestId("player-play-toggle").click();
  await expect(page.getByTestId("music-audio")).toHaveAttribute(
    "src",
    /\/audio\/e2e-stream\.mp3$/,
  );
});

test("mobile now playing keeps the player as the first-screen focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/now");
  await expect(page.getByTestId("now-playing-panel")).toBeVisible();
  await expect(page.getByTestId("current-track-title")).toBeVisible();
  await expect(page.getByTestId("track-progress")).toBeVisible();

  await expect(page).toHaveScreenshot("now-mobile-first-screen.png", {
    fullPage: false,
    maxDiffPixelRatio: 0.03,
  });
});

test("preferences surface reads persisted context", async ({ page }) => {
  await page.goto("/preferences");
  await expect(page.getByTestId("preferences-panel")).toBeVisible();
  await expect(page.getByTestId("preference-row").first()).toContainText(
    "late night ambient",
  );
});

test("chat can save a memory preference", async ({ page }) => {
  const label = `e2e memory ${Date.now()}`;

  await page.goto("/chat");
  await page.getByLabel("给 SkyMu 发消息").fill(`记住我喜欢${label}`);
  await page.getByRole("button", { name: "发送" }).click();

  await expect(page.getByTestId("agent-tool-result")).toContainText(
    "memory.save",
  );

  await page.goto("/preferences");
  await expect(page.locator(`[data-preference-label="${label}"]`)).toBeVisible();
});

test("chat radio render shows a lightweight player and now link", async ({
  page,
}) => {
  await page.goto("/chat");
  await page.getByLabel("给 SkyMu 发消息").fill("请生成一段电台播报");
  await page.getByRole("button", { name: "发送" }).click();

  await expect(page.getByTestId("agent-tool-result")).toContainText(
    "radio.render",
  );
  await expect(page.getByTestId("agent-radio-preview")).toContainText(
    "SkyMu 电台",
  );
  await expect(page.getByTestId("agent-radio-caption")).toBeVisible();

  await page.getByTestId("agent-radio-now-link").click();
  await expect(page).toHaveURL(/\/now$/);
  await expect(page.getByTestId("now-playing-panel")).toBeVisible();
});

test("preferences can be created, weighted, and removed in isolated e2e db", async ({
  page,
}) => {
  const label = `e2e focus ${Date.now()}`;

  await page.goto("/preferences");
  await page.getByLabel("Preference label").fill(label);
  await page.getByRole("button", { name: "Add" }).click();

  const row = page.locator(`[data-preference-label="${label}"]`);
  await expect(row).toBeVisible();
  await expect(row).toContainText("weight 1");

  await row.getByRole("button", { name: "Stronger" }).click();
  await expect(row).toContainText("weight 2");

  await row.getByRole("button", { name: "Remove" }).click();
  await expect(row).toHaveCount(0);
});
