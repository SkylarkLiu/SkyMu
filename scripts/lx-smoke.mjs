#!/usr/bin/env node
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const baseUrl = process.env.LX_MUSIC_API_BASE_URL ?? "http://127.0.0.1:23330";
const query = process.env.LX_SMOKE_QUERY ?? "最初的记忆 - 徐佳莹";
const volume = Number(process.env.LX_SMOKE_VOLUME ?? 50);
const timeoutMs = Number(process.env.LX_SMOKE_TIMEOUT_MS ?? 8_000);

const checks = [];

async function main() {
  console.log(`SkyMu LX smoke test`);
  console.log(`- API base: ${baseUrl}`);
  console.log(`- Scheme query: ${query}`);

  await checkStatus();
  await checkLyric();
  await checkVolume();
  await checkScheme();

  const failed = checks.filter((check) => !check.ok);
  console.log("");
  for (const check of checks) {
    console.log(`${check.ok ? "OK" : "FAIL"} ${check.name}: ${check.message}`);
  }

  if (failed.length > 0) {
    console.log("");
    console.log(
      "LX smoke failed. 请确认 LX Music 桌面端已运行，并在设置里开启 Open API 服务。",
    );
    process.exitCode = 1;
  }
}

async function checkStatus() {
  try {
    const response = await fetchWithTimeout(`${baseUrl}/status`);
    const json = await response.json();
    checks.push({
      name: "/status",
      ok: response.ok,
      message: response.ok
        ? `${json.status ?? "unknown"} ${json.name ?? ""} ${json.singer ?? ""}`.trim()
        : `HTTP ${response.status}`,
    });
  } catch (error) {
    checks.push({
      name: "/status",
      ok: false,
      message: toErrorMessage(error),
    });
  }
}

async function checkLyric() {
  try {
    const response = await fetchWithTimeout(`${baseUrl}/lyric`);
    const text = await response.text();
    checks.push({
      name: "/lyric",
      ok: response.ok,
      message: response.ok
        ? text.trim()
          ? `received ${text.length} chars`
          : "reachable, current track has no lyric text"
        : `HTTP ${response.status}`,
    });
  } catch (error) {
    checks.push({
      name: "/lyric",
      ok: false,
      message: toErrorMessage(error),
    });
  }
}

async function checkVolume() {
  try {
    const safeVolume = Math.min(100, Math.max(0, Math.round(volume)));
    const response = await fetchWithTimeout(`${baseUrl}/volume?volume=${safeVolume}`);
    checks.push({
      name: "/volume",
      ok: response.ok,
      message: response.ok ? `set to ${safeVolume}` : `HTTP ${response.status}`,
    });
  } catch (error) {
    checks.push({
      name: "/volume",
      ok: false,
      message: toErrorMessage(error),
    });
  }
}

async function checkScheme() {
  const url = `lxmusic://music/searchPlay/${encodeURIComponent(query)}`;
  const command = process.platform === "darwin" ? "open" : "xdg-open";

  try {
    await execFileAsync(command, [url], { timeout: timeoutMs });
    checks.push({
      name: "scheme",
      ok: true,
      message: `opened ${url}`,
    });
  } catch (error) {
    checks.push({
      name: "scheme",
      ok: false,
      message: toErrorMessage(error),
    });
  }
}

async function fetchWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function toErrorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

void main();
