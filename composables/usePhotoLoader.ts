/**
 * Loads full-size photos a few at a time and never gives up on one.
 *
 * Every full-size rendition is a resize job on the image server the first time it is asked for,
 * so a viewer that requests the current photo, both neighbours and their watermarked versions at
 * once can time them all out. The queue lets a few through at a time, highest priority first,
 * and puts a failed one back with a growing delay until it loads or is no longer wanted.
 */

export interface PhotoSource {
  url: string;
  srcset?: string | null;
}

export interface PhotoLoad {
  /** Resolves once the image is downloaded and decoded; never rejects. */
  done: Promise<void>;
  cancel: () => void;
  setPriority: (priority: number) => void;
  /** Skips the wait before the next attempt. */
  retryNow: () => void;
}

interface Job {
  source: PhotoSource;
  sizes: string;
  priority: number;
  order: number;
  failures: number;
  state: "waiting" | "loading" | "backoff" | "done" | "cancelled";
  image: HTMLImageElement | null;
  timer: ReturnType<typeof setTimeout> | null;
  resolve: () => void;
  onFailure?: (failures: number) => void;
}

const MAX_ACTIVE = 3;
const MAX_DELAY = 20_000;

const jobs = new Set<Job>();
let active = 0;
let sequence = 0;
let listening = false;

function delayFor(failures: number) {
  const base = Math.min(MAX_DELAY, 800 * 2 ** (failures - 1));
  // A little jitter so a batch that failed together doesn't come back together.
  return base * (0.75 + Math.random() * 0.5);
}

function pump() {
  while (active < MAX_ACTIVE) {
    let next: Job | null = null;

    for (const job of jobs) {
      if (job.state !== "waiting") continue;
      // Highest priority first; among equals, the most recently asked for.
      if (!next || job.priority > next.priority || (job.priority === next.priority && job.order > next.order)) {
        next = job;
      }
    }

    if (!next) return;
    start(next);
  }
}

function finish(job: Job) {
  if (job.image) {
    job.image.onload = null;
    job.image.onerror = null;
    job.image = null;
  }
}

function start(job: Job) {
  const image = new Image();
  job.image = image;
  job.state = "loading";
  active += 1;

  image.onload = () => {
    // Decode before handing it over, so putting it on screen doesn't flash.
    const ready = typeof image.decode === "function" ? image.decode().catch(() => undefined) : Promise.resolve();

    ready.then(() => {
      if (job.state !== "loading") return;
      finish(job);
      active -= 1;
      job.state = "done";
      jobs.delete(job);
      job.resolve();
      pump();
    });
  };

  image.onerror = () => {
    if (job.state !== "loading") return;
    finish(job);
    active -= 1;
    job.failures += 1;
    job.state = "backoff";
    job.onFailure?.(job.failures);
    job.timer = setTimeout(() => {
      job.timer = null;
      if (job.state === "backoff") {
        job.state = "waiting";
        pump();
      }
    }, delayFor(job.failures));
    pump();
  };

  image.sizes = job.sizes;
  if (job.source.srcset) image.srcset = job.source.srcset;
  image.src = job.source.url;
}

function retryAll() {
  for (const job of jobs) {
    if (job.state !== "backoff") continue;
    if (job.timer) clearTimeout(job.timer);
    job.timer = null;
    job.state = "waiting";
  }
  pump();
}

/** Back online, or back on the tab: no reason to sit out the rest of a retry delay. */
function listen() {
  if (listening || !import.meta.client) return;
  listening = true;
  window.addEventListener("online", retryAll);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") retryAll();
  });
}

export function loadPhoto(
  source: PhotoSource,
  options: { sizes?: string | null; priority?: number; onFailure?: (failures: number) => void } = {}
): PhotoLoad {
  listen();

  let resolve!: () => void;
  const done = new Promise<void>((settle) => {
    resolve = settle;
  });

  const job: Job = {
    source,
    sizes: options.sizes || "100vw",
    priority: options.priority ?? 1,
    order: (sequence += 1),
    failures: 0,
    state: "waiting",
    image: null,
    timer: null,
    resolve,
    onFailure: options.onFailure,
  };

  jobs.add(job);
  pump();

  return {
    done,
    cancel() {
      if (job.state === "done" || job.state === "cancelled") return;

      if (job.state === "loading") {
        const image = job.image;
        finish(job);
        // Dropping the source lets the browser abandon the download.
        if (image) image.src = "";
        active -= 1;
      }

      if (job.timer) clearTimeout(job.timer);
      job.timer = null;
      job.state = "cancelled";
      jobs.delete(job);
      pump();
    },
    setPriority(priority: number) {
      job.priority = priority;
      job.order = sequence += 1;
    },
    retryNow() {
      if (job.state !== "backoff") return;
      if (job.timer) clearTimeout(job.timer);
      job.timer = null;
      job.state = "waiting";
      pump();
    },
  };
}
