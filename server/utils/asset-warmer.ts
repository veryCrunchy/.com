/**
 * Prepares resized photos ahead of visitors.
 *
 * Directus resizes an image the first time a size is asked for (one to two seconds for a
 * full-resolution original) and keeps the result. Left to visitors, the first person to open a
 * set pays for every size of every photo at once, and requests start timing out. So whenever
 * the site hands out image URLs, it also asks Directus for each of them once, in the
 * background and two at a time. After that they are stored and served straight away.
 */

const CONCURRENCY = 2;
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_ATTEMPTS = 3;

const seen = new Set<string>();
const queue: Array<{ url: string; attempt: number }> = [];
let running = 0;

async function warmOne(entry: { url: string; attempt: number }) {
  try {
    const response = await fetch(entry.url, {
      headers: { accept: "image/webp,image/*" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    // The resize is done once the headers are in; the picture itself isn't needed here.
    await response.body?.cancel();

    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch (error) {
    if (entry.attempt < MAX_ATTEMPTS) {
      queue.push({ url: entry.url, attempt: entry.attempt + 1 });
    } else {
      // Let a later request for this URL try again.
      seen.delete(entry.url);
      console.warn(`[assets] could not prepare ${entry.url}:`, error instanceof Error ? error.message : error);
    }
  }
}

function pump() {
  while (running < CONCURRENCY && queue.length) {
    const entry = queue.shift()!;
    running += 1;
    warmOne(entry).finally(() => {
      running -= 1;
      pump();
    });
  }
}

function srcsetUrls(srcset: unknown) {
  if (typeof srcset !== "string") return [];
  return srcset
    .split(",")
    .map((candidate) => candidate.trim().split(/\s+/)[0])
    .filter((url): url is string => Boolean(url));
}

/** Every image URL a visitor's browser may ask for, found anywhere in an API payload. */
function collectUrls(value: unknown, urls: string[]) {
  if (!value || typeof value !== "object") return;

  if (Array.isArray(value)) {
    for (const item of value) collectUrls(item, urls);
    return;
  }

  const record = value as Record<string, unknown>;

  // An image as the API hands it out: { url, srcset, previewUrl, previewSrcset, … }.
  if (typeof record.url === "string" && "srcset" in record && "previewUrl" in record) {
    // Smallest first: those are the ones a page needs before anything else.
    urls.push(...srcsetUrls(record.srcset), ...srcsetUrls(record.previewSrcset).slice(0, 2));
    return;
  }

  for (const child of Object.values(record)) collectUrls(child, urls);
}

/** Queues every image in `payload` that hasn't been prepared since this server started. */
export function warmAssets(payload: unknown) {
  const urls: string[] = [];
  collectUrls(payload, urls);

  for (const url of urls) {
    if (seen.has(url)) continue;
    seen.add(url);
    queue.push({ url, attempt: 1 });
  }

  pump();
}
