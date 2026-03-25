import { chromium, type BrowserContext } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getBrowserProviderAdapter } from './browser-provider.adapters';
import type { BrowserChallengeType } from './broker.types';

const API_BASE_URL =
  process.env.ANYAUTH_WORKER_API_URL ?? 'http://127.0.0.1:4001';
const API_TOKEN = process.env.ANYAUTH_API_TOKEN ?? 'dev-local-token';
const WORKER_ID =
  process.env.ANYAUTH_BROWSER_WORKER_ID ?? `local-worker-${process.pid}`;
const POLL_INTERVAL_MS = Number(
  process.env.ANYAUTH_BROWSER_WORKER_POLL_MS ?? 2000,
);
const WORKER_MODE = process.env.ANYAUTH_BROWSER_WORKER_MODE ?? 'demo';
const HEADLESS = process.env.ANYAUTH_BROWSER_WORKER_HEADLESS !== 'false';
const CAPTURE_TIMEOUT_MS = Number(
  process.env.ANYAUTH_BROWSER_WORKER_CAPTURE_TIMEOUT_MS ?? 120000,
);
const HEARTBEAT_INTERVAL_MS = Number(
  process.env.ANYAUTH_BROWSER_WORKER_HEARTBEAT_MS ?? 5000,
);
const SCREENSHOT_DIR =
  process.env.ANYAUTH_BROWSER_WORKER_SCREENSHOT_DIR ?? 'data/browser-worker';

type BrowserJob = {
  id: string;
  sessionToken: string;
  providerId: string;
  loginUrl?: string;
  captureMode: 'cookie-session' | 'otp-assisted' | 'manual-review';
  status: 'pending' | 'in-progress' | 'captured' | 'failed';
  logs?: string[];
  artifacts?: Array<{
    type: 'screenshot' | 'html-snapshot' | 'log';
    path?: string;
    label: string;
    createdAt: string;
  }>;
};

async function ensureScreenshotDir() {
  await mkdir(SCREENSHOT_DIR, { recursive: true });
}

async function writeArtifactFile(filename: string, contents: string) {
  await ensureScreenshotDir();
  const path = join(SCREENSHOT_DIR, filename);
  await writeFile(path, contents, 'utf-8');
  return path;
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${API_TOKEN}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  if (!response.ok) {
    throw new Error(
      `Worker request failed: ${response.status} ${await response.text()}`,
    );
  }

  return response.json() as Promise<T>;
}

async function claimJob() {
  return apiFetch<BrowserJob | null>('/api/worker/browser-jobs/claim', {
    method: 'POST',
    body: JSON.stringify({
      workerId: WORKER_ID,
      note: 'Polling for browser capture work',
    }),
  });
}

async function updateJob(
  jobId: string,
  payload: {
    status?: string;
    note?: string;
    error?: string;
    challengeType?: BrowserChallengeType;
    challengeDetectedAt?: string;
    artifacts?: Array<{
      type: 'screenshot' | 'html-snapshot' | 'log';
      path?: string;
      label: string;
      createdAt: string;
    }>;
  },
) {
  return apiFetch(`/api/worker/browser-jobs/${jobId}`, {
    method: 'POST',
    body: JSON.stringify({
      workerId: WORKER_ID,
      ...payload,
    }),
  });
}

async function recordChallenge(
  jobId: string,
  challengeType: BrowserChallengeType,
  note: string,
) {
  return updateJob(jobId, {
    status: 'in-progress',
    challengeType,
    challengeDetectedAt: new Date().toISOString(),
    note: `[challenge:${challengeType}] ${note}`,
  });
}

async function completeJob(
  job: BrowserJob,
  payload?: { browserSessionId?: string; cookies?: string[] },
) {
  const browserSessionId = payload?.browserSessionId ?? `worker_${job.id}`;
  return apiFetch(
    `/api/sessions/${job.sessionToken}/browser-jobs/${job.id}/complete`,
    {
      method: 'POST',
      headers: {},
      body: JSON.stringify({
        browserSessionId,
        cookies: payload?.cookies ?? [
          `anyauth_worker_session=${browserSessionId}`,
          `anyauth_provider=${job.providerId}`,
        ],
      }),
    },
  );
}

function formatCookie(cookie: {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: number;
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'Strict' | 'Lax' | 'None';
}) {
  const parts = [
    `${cookie.name}=${cookie.value}`,
    `Domain=${cookie.domain}`,
    `Path=${cookie.path}`,
  ];
  if (cookie.expires > 0) {
    parts.push(`Expires=${new Date(cookie.expires * 1000).toUTCString()}`);
  }
  if (cookie.httpOnly) {
    parts.push('HttpOnly');
  }
  if (cookie.secure) {
    parts.push('Secure');
  }
  if (cookie.sameSite) {
    parts.push(`SameSite=${cookie.sameSite}`);
  }
  return parts.join('; ');
}

async function handlePlaywrightJob(job: BrowserJob) {
  const adapter = getBrowserProviderAdapter(job.providerId, job.loginUrl);
  if (!adapter.loginUrl) {
    throw new Error('Playwright worker cannot run without a loginUrl');
  }

  const browser = await chromium.launch({ headless: HEADLESS });
  const context = await browser.newContext();

  try {
    const page = await context.newPage();
    await updateJob(job.id, {
      status: 'in-progress',
      note: `Launching Chromium and opening ${adapter.loginUrl} using provider adapter ${adapter.providerId}`,
    });
    await page.goto(adapter.loginUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });

    await updateJob(job.id, {
      status: 'in-progress',
      note: `Watching for success URLs/selectors on ${adapter.allowedDomains.join(', ')}`,
    });

    const { cookies, artifacts } = await waitForLoginSuccess(
      page,
      context,
      job,
      adapter,
    );
    const browserSessionId = `playwright_${job.id}_${Date.now()}`;
    await completeJob(job, { browserSessionId, cookies });
    await updateJob(job.id, {
      status: 'captured',
      artifacts,
      note: `Playwright worker captured ${cookies.length} cookie(s) for ${job.providerId}`,
    });
  } finally {
    await context.close();
    await browser.close();
  }
}

async function waitForLoginSuccess(
  page: Awaited<ReturnType<BrowserContext['newPage']>>,
  context: BrowserContext,
  job: BrowserJob,
  adapter: ReturnType<typeof getBrowserProviderAdapter>,
) {
  const deadline =
    Date.now() + Math.min(CAPTURE_TIMEOUT_MS, adapter.loginSettledTimeoutMs);
  let nextHeartbeat = 0;
  let screenshotTaken = false;
  let challengeRecorded: BrowserChallengeType | null = null;
  let successArtifacts: Array<{
    type: 'screenshot' | 'html-snapshot' | 'log';
    path?: string;
    label: string;
    createdAt: string;
  }> | null = null;

  while (Date.now() < deadline) {
    const currentUrl = page.url();
    const matchedUrl = adapter.successUrlPatterns.some((pattern) =>
      pattern.test(currentUrl),
    );
    const matchedSelector = await hasAnySelector(
      page,
      adapter.successSelectors,
    );
    const cookies = await waitForCookiesSnapshot(context, adapter);
    const storageSnapshot = await captureStorageSnapshot(page, adapter);
    const challengeType = await detectChallenge(
      page,
      adapter.challengeSelectors,
    );
    const hasStrongCookieSignal = hasSessionCookieSignal(
      cookies,
      adapter.sessionCookieNames,
    );
    const hasStorageSignal = hasStorageSignalMatch(
      storageSnapshot,
      adapter.storageKeyHints,
    );

    if (
      (matchedUrl ||
        matchedSelector ||
        hasStrongCookieSignal ||
        hasStorageSignal) &&
      cookies.length > 0
    ) {
      if (!successArtifacts) {
        successArtifacts = await captureSuccessArtifacts(
          page,
          job,
          adapter,
          storageSnapshot,
        );
      }
      return { cookies, artifacts: successArtifacts };
    }

    if (!screenshotTaken && (matchedUrl || matchedSelector)) {
      await ensureScreenshotDir();
      await page.screenshot({
        path: join(SCREENSHOT_DIR, `${job.id}-post-login.png`),
        fullPage: true,
      });
      screenshotTaken = true;
      await updateJob(job.id, {
        status: 'in-progress',
        note: `Saved post-login screenshot for ${adapter.providerId}`,
      });
    }

    if (challengeType && challengeRecorded !== challengeType) {
      challengeRecorded = challengeType;
      await recordChallenge(
        job.id,
        challengeType,
        `Detected ${challengeType} step while waiting for ${adapter.providerId} login to settle.`,
      );
      await ensureScreenshotDir();
      const challengeShotPath = join(
        SCREENSHOT_DIR,
        `${job.id}-${challengeType}-${Date.now()}.png`,
      );
      await page.screenshot({
        path: challengeShotPath,
        fullPage: true,
      });
      await updateJob(job.id, {
        status: 'in-progress',
        artifacts: [
          {
            type: 'screenshot',
            path: challengeShotPath,
            label: `${challengeType} challenge screenshot`,
            createdAt: new Date().toISOString(),
          },
        ],
        note: `Saved ${challengeType} screenshot artifact at ${challengeShotPath}`,
      });
    }

    if (Date.now() >= nextHeartbeat) {
      await updateJob(job.id, {
        status: 'in-progress',
        note: challengeType
          ? `Waiting for user verification on ${adapter.providerId}. Detected ${challengeType} challenge.`
          : `Waiting for post-login signals on ${adapter.providerId}. Current URL: ${currentUrl}`,
      });
      nextHeartbeat = Date.now() + HEARTBEAT_INTERVAL_MS;
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error(
    `Timed out waiting for login success for provider ${adapter.providerId}`,
  );
}

async function waitForCookiesSnapshot(
  context: BrowserContext,
  adapter: ReturnType<typeof getBrowserProviderAdapter>,
) {
  const cookies = await context.cookies();
  const matchingCookies = cookies.filter((cookie) => {
    const cookieDomain = cookie.domain.replace(/^\./, '');
    return adapter.cookieDomainHints.some(
      (hint) => hint === cookieDomain || cookieDomain.endsWith(`.${hint}`),
    );
  });
  return matchingCookies.map(formatCookie);
}

function hasSessionCookieSignal(cookies: string[], cookieHints: string[]) {
  const normalizedHints = cookieHints.map((hint) => hint.toLowerCase());
  return cookies.some((cookie) => {
    const cookieName = cookie.split('=')[0]?.toLowerCase() ?? '';
    return normalizedHints.some((hint) => cookieName.includes(hint));
  });
}

function hasStorageSignalMatch(
  storageSnapshot: Record<string, string>,
  storageKeyHints: string[],
) {
  const keys = Object.keys(storageSnapshot).map((key) => key.toLowerCase());
  const normalizedHints = storageKeyHints.map((hint) => hint.toLowerCase());
  return keys.some((key) => normalizedHints.some((hint) => key.includes(hint)));
}

async function captureStorageSnapshot(
  page: Awaited<ReturnType<BrowserContext['newPage']>>,
  adapter: ReturnType<typeof getBrowserProviderAdapter>,
) {
  return page.evaluate((keyHints) => {
    const entries: Record<string, string> = {};
    const normalizedHints = keyHints.map((hint) => hint.toLowerCase());
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (!key) {
        continue;
      }
      if (!normalizedHints.some((hint) => key.toLowerCase().includes(hint))) {
        continue;
      }
      entries[`localStorage:${key}`] = window.localStorage.getItem(key) ?? '';
    }
    for (let index = 0; index < window.sessionStorage.length; index += 1) {
      const key = window.sessionStorage.key(index);
      if (!key) {
        continue;
      }
      if (!normalizedHints.some((hint) => key.toLowerCase().includes(hint))) {
        continue;
      }
      entries[`sessionStorage:${key}`] =
        window.sessionStorage.getItem(key) ?? '';
    }
    return entries;
  }, adapter.storageKeyHints);
}

async function captureSuccessArtifacts(
  page: Awaited<ReturnType<BrowserContext['newPage']>>,
  job: BrowserJob,
  adapter: ReturnType<typeof getBrowserProviderAdapter>,
  storageSnapshot: Record<string, string>,
) {
  await ensureScreenshotDir();
  const createdAt = new Date().toISOString();
  const screenshotPath = join(SCREENSHOT_DIR, `${job.id}-success.png`);
  await page.screenshot({
    path: screenshotPath,
    fullPage: true,
  });

  const htmlPath = await writeArtifactFile(
    `${job.id}-success.html`,
    await page.content(),
  );
  const storagePath = await writeArtifactFile(
    `${job.id}-storage.json`,
    JSON.stringify(
      {
        providerId: adapter.providerId,
        storageSnapshot,
      },
      null,
      2,
    ),
  );

  return [
    {
      type: 'screenshot' as const,
      path: screenshotPath,
      label: 'post-login success screenshot',
      createdAt,
    },
    {
      type: 'html-snapshot' as const,
      path: htmlPath,
      label: 'post-login html snapshot',
      createdAt,
    },
    {
      type: 'log' as const,
      path: storagePath,
      label: 'captured storage snapshot',
      createdAt,
    },
  ];
}

async function hasAnySelector(
  page: Awaited<ReturnType<BrowserContext['newPage']>>,
  selectors: string[],
) {
  for (const selector of selectors) {
    const handle = await page.$(selector);
    if (handle) {
      await handle.dispose();
      return true;
    }
  }
  return false;
}

async function detectChallenge(
  page: Awaited<ReturnType<BrowserContext['newPage']>>,
  selectorsByType: Record<BrowserChallengeType, string[]>,
) {
  const orderedTypes: BrowserChallengeType[] = [
    'captcha',
    'otp',
    'manual-review',
  ];
  for (const type of orderedTypes) {
    if (await hasAnySelector(page, selectorsByType[type])) {
      return type;
    }
  }
  return null;
}

async function handleDemoJob(job: BrowserJob) {
  await updateJob(job.id, {
    status: 'in-progress',
    note: `Opening ${job.loginUrl ?? 'provider login page'} in ${job.captureMode} mode`,
  });

  await new Promise((resolve) => setTimeout(resolve, 500));
  await completeJob(job);
  await updateJob(job.id, {
    status: 'captured',
    note: 'Demo worker completed capture and handed cookies back to AnyAuth',
  });
}

async function handleJob(job: BrowserJob) {
  if (WORKER_MODE === 'playwright') {
    await handlePlaywrightJob(job);
    return;
  }

  await handleDemoJob(job);
}

async function main() {
  console.log(
    `[browser-worker] starting worker ${WORKER_ID} in ${WORKER_MODE} mode against ${API_BASE_URL}`,
  );

  while (true) {
    try {
      const job = await claimJob();
      if (job) {
        await handleJob(job);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[browser-worker] ${message}`);
    }

    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

void main();
