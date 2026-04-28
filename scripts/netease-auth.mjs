#!/usr/bin/env node
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const api = require("NeteaseCloudMusicApi");

const envPath = process.env.NETEASE_AUTH_ENV_PATH ?? join(process.cwd(), ".env.local");
const qrHtmlPath =
  process.env.NETEASE_AUTH_QR_HTML_PATH ??
  join(process.cwd(), ".skymu", "netease-login.html");
const pollIntervalMs = Number(process.env.NETEASE_AUTH_POLL_INTERVAL_MS ?? 3000);
const timeoutMs = Number(process.env.NETEASE_AUTH_TIMEOUT_MS ?? 180000);
const shouldWriteEnv = process.env.NETEASE_AUTH_WRITE_ENV !== "0";

async function main() {
  const currentCookie = process.env.NETEASE_COOKIE;

  if (currentCookie) {
    const status = await readLoginStatus(currentCookie);
    print("status", status);

    if (status.loggedIn) {
      const refreshedCookie = await refreshCookie(currentCookie);
      const nextCookie = refreshedCookie ?? currentCookie;

      if (shouldWriteEnv) {
        await writeEnvCookie(nextCookie);
      }

      print("ok", {
        message: refreshedCookie
          ? "NETEASE_COOKIE is valid and has been refreshed."
          : "NETEASE_COOKIE is valid. login_refresh did not return a new cookie.",
        envPath: shouldWriteEnv ? envPath : null,
      });
      return;
    }
  } else {
    print("status", {
      cookieProvided: false,
      loggedIn: false,
      message: "NETEASE_COOKIE is empty; QR login will start.",
    });
  }

  const cookie = await loginByQr();

  if (shouldWriteEnv) {
    await writeEnvCookie(cookie);
  }

  print("ok", {
    message: "QR login succeeded. NETEASE_COOKIE has been updated.",
    envPath: shouldWriteEnv ? envPath : null,
  });
}

async function readLoginStatus(cookie) {
  if (typeof api.login_status !== "function") {
    return {
      checked: false,
      loggedIn: false,
      message: "login_status is not available in this NeteaseCloudMusicApi build.",
    };
  }

  try {
    const result = await api.login_status({
      cookie,
      timestamp: Date.now(),
    });
    const profile = result.body?.data?.profile ?? result.body?.profile;

    return {
      checked: true,
      loggedIn: Boolean(profile),
      nickname: profile?.nickname ?? null,
      userId: profile?.userId ?? null,
    };
  } catch (error) {
    return {
      checked: true,
      loggedIn: false,
      message:
        error instanceof Error ? error.message : "login_status failed unexpectedly.",
    };
  }
}

async function refreshCookie(cookie) {
  if (typeof api.login_refresh !== "function") {
    return null;
  }

  const result = await api.login_refresh({
    cookie,
    timestamp: Date.now(),
  });

  return extractCookie(result);
}

async function loginByQr() {
  const keyResult = await api.login_qr_key({
    timestamp: Date.now(),
  });
  const key = keyResult.body?.data?.unikey;

  if (!key) {
    throw new Error("Netease did not return a QR login key.");
  }

  const qrResult = await api.login_qr_create({
    key,
    qrimg: true,
    timestamp: Date.now(),
  });
  const qrimg = qrResult.body?.data?.qrimg;
  const qrurl = qrResult.body?.data?.qrurl;

  await writeQrHtml(qrimg, qrurl);
  print("qr", {
    message: "Open the QR HTML file, scan it with Netease Cloud Music, then confirm login on your phone.",
    qrHtmlPath,
    qrurl,
  });

  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    await sleep(pollIntervalMs);

    const check = await api.login_qr_check({
      key,
      timestamp: Date.now(),
    });
    const code = check.body?.code;

    print("poll", {
      code,
      message: check.body?.message,
    });

    if (code === 803) {
      const cookie = check.body?.cookie ?? extractCookie(check);
      if (!cookie) {
        throw new Error("QR login succeeded but no cookie was returned.");
      }
      return cookie;
    }

    if (code === 800) {
      throw new Error("QR code expired. Run pnpm netease:auth again.");
    }
  }

  throw new Error("QR login timed out. Run pnpm netease:auth again.");
}

async function writeQrHtml(qrimg, qrurl) {
  await mkdir(dirname(qrHtmlPath), { recursive: true });
  await writeFile(
    qrHtmlPath,
    [
      "<!doctype html>",
      '<meta charset="utf-8" />',
      "<title>SkyMu Netease Login</title>",
      '<body style="font-family: system-ui; padding: 32px; background: #f2eee8; color: #40454b;">',
      "<h1>SkyMu Netease Login</h1>",
      "<p>使用网易云音乐 App 扫码，并在手机上确认登录。</p>",
      qrimg
        ? `<img alt="Netease QR Login" src="${qrimg}" style="width: 260px; height: 260px;" />`
        : `<p><a href="${qrurl}">${qrurl}</a></p>`,
      "<p>扫码后保持这个终端窗口打开，脚本会自动轮询登录结果。</p>",
      "</body>",
    ].join("\n"),
    "utf8",
  );
}

async function writeEnvCookie(cookie) {
  const existing = await readFile(envPath, "utf8").catch(() => "");
  const line = `NETEASE_COOKIE=${quoteEnv(cookie)}`;
  const next = existing.match(/^NETEASE_COOKIE=/m)
    ? existing.replace(/^NETEASE_COOKIE=.*$/m, line)
    : `${existing.trimEnd()}\n${line}\n`;

  await mkdir(dirname(envPath), { recursive: true });
  await writeFile(envPath, next.startsWith("\n") ? next.slice(1) : next, "utf8");
}

function extractCookie(result) {
  if (result.body?.cookie) {
    return result.body.cookie;
  }

  if (Array.isArray(result.cookie) && result.cookie.length > 0) {
    return result.cookie.join("; ");
  }

  return null;
}

function quoteEnv(value) {
  return JSON.stringify(value);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function print(label, value) {
  console.log(`[netease-auth] ${label}`);
  console.log(JSON.stringify(value, null, 2));
}

main().catch((error) => {
  console.error(
    `[netease-auth] failed: ${
      error instanceof Error ? error.message : "Unknown auth failure."
    }`,
  );
  process.exit(1);
});
