<script setup lang="ts">
  import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

  import type { CmsAsset, CmsMotionFrame } from "~/types/directus";

  const props = withDefaults(
    defineProps<{
      finalImage: CmsAsset | null;
      motionFrames?: CmsMotionFrame[];
      alt?: string | null;
      fit?: "cover" | "contain";
      sourceKind?: "full" | "preview";
      intervalMs?: number;
      transitionMs?: number;
      finalFrameHoldMs?: number;
      frameDurationsMs?: number[];
      autoplay?: boolean;
      playOnHover?: boolean;
      showOverlayControls?: boolean;
      /** "eager" preloads the motion frames on mount; "lazy" waits until the player is in view or hovered. */
      loading?: "lazy" | "eager";
    }>(),
    {
      motionFrames: () => [],
      alt: null,
      fit: "contain",
      sourceKind: "full",
      intervalMs: 130,
      transitionMs: 55,
      finalFrameHoldMs: 1400,
      frameDurationsMs: () => [],
      autoplay: true,
      playOnHover: false,
      showOverlayControls: true,
      loading: "lazy",
    }
  );

  const { t } = useI18n();

  // ─── Derived ─────────────────────────────────────────────────────────────────

  const frames = computed(() => {
    const motion = (props.motionFrames || [])
      .map((frame) => frame.image)
      .filter((image): image is CmsAsset => Boolean(image));

    return props.finalImage ? [...motion, props.finalImage] : motion;
  });

  const hasMotion = computed(() => frames.value.length > 1);

  // ─── Refs ────────────────────────────────────────────────────────────────────

  const rootEl = ref<HTMLElement | null>(null);

  // Starts on the final frame on both server and client, so hydration matches.
  const activeIndex = ref(Math.max(0, frames.value.length - 1));
  const isPlaying = ref(false);
  const timer = ref<ReturnType<typeof setTimeout> | null>(null);
  const transitionTimer = ref<ReturnType<typeof setTimeout> | null>(null);
  const previousFrameIndex = ref<number | null>(null);
  const isTransitioning = ref(false);

  // Preload tracking. Everything here that affects rendering starts in the same
  // state on server and client and only changes after mount.
  const framesReady = ref(!hasMotion.value);
  const isPreloading = ref(false);
  const pendingPlay = ref(false);
  const preloadArmed = ref(false);
  const failedSourceIndexes = ref<Record<string, number>>({});
  const prefersReducedMotion = ref(false);
  let preloadGeneration = 0;
  let observer: IntersectionObserver | null = null;

  const currentFrame = computed(() => frames.value[activeIndex.value] || props.finalImage);
  const previousFrame = computed(() => {
    if (previousFrameIndex.value === null) return null;
    return frames.value[previousFrameIndex.value] || null;
  });

  const playbackDurations = computed(() => {
    const lastIndex = frames.value.length - 1;
    const lastMotionIndex = Math.max(0, lastIndex - 1);

    return frames.value.map((_, index) => {
      const explicit = Number(props.frameDurationsMs?.[index]);

      if (Number.isFinite(explicit) && explicit > 0) {
        return explicit;
      }

      if (index === lastIndex) {
        return props.finalFrameHoldMs;
      }

      if (index === lastMotionIndex) {
        return Math.max(props.intervalMs + 50, 160);
      }

      return props.intervalMs;
    });
  });

  const transitionStyle = computed(() => ({
    "--motion-transition-ms": `${props.transitionMs}ms`,
  }));

  const frameNumber = (value: number) => String(value).padStart(2, "0");

  function getFrameSources(frame: CmsAsset | null | undefined) {
    if (!frame) return [];

    const ordered = props.sourceKind === "preview"
      ? [frame.previewUrl, frame.url, frame.fallbackUrl]
      : [frame.url, frame.previewUrl, frame.fallbackUrl];

    return Array.from(new Set(ordered.filter(Boolean))) as string[];
  }

  function getFrameSrc(frame: CmsAsset | null | undefined) {
    if (!frame) return null;

    const sources = getFrameSources(frame);
    const index = failedSourceIndexes.value[frame.id] || 0;
    return sources[index] || sources[0] || null;
  }

  function handleFrameError(frame: CmsAsset | null | undefined) {
    if (!frame) return;

    const sources = getFrameSources(frame);
    const index = failedSourceIndexes.value[frame.id] || 0;

    if (index >= sources.length - 1) {
      return;
    }

    failedSourceIndexes.value = {
      ...failedSourceIndexes.value,
      [frame.id]: index + 1,
    };
  }

  // ─── Playback helpers ─────────────────────────────────────────────────────────

  function clearTimer() {
    if (timer.value) {
      clearTimeout(timer.value);
      timer.value = null;
    }
  }

  function clearTransitionTimer() {
    if (transitionTimer.value) {
      clearTimeout(transitionTimer.value);
      transitionTimer.value = null;
    }
  }

  function finishTransition() {
    clearTransitionTimer();
    previousFrameIndex.value = null;
    isTransitioning.value = false;
  }

  function advanceFrame(nextIndex: number) {
    clearTransitionTimer();
    previousFrameIndex.value = activeIndex.value;
    activeIndex.value = nextIndex;
    isTransitioning.value = true;

    transitionTimer.value = setTimeout(finishTransition, props.transitionMs);
  }

  function stepPlayback() {
    clearTimer();

    const lastIndex = frames.value.length - 1;

    if (lastIndex < 0) {
      isPlaying.value = false;
      return;
    }

    if (activeIndex.value >= lastIndex) {
      timer.value = setTimeout(() => {
        isPlaying.value = false;
        timer.value = null;
      }, playbackDurations.value[lastIndex] || props.finalFrameHoldMs);
      return;
    }

    timer.value = setTimeout(() => {
      advanceFrame(activeIndex.value + 1);
      stepPlayback();
    }, playbackDurations.value[activeIndex.value] || props.intervalMs);
  }

  function playSequence() {
    if (!hasMotion.value) return;

    // An explicit play before the frames are in: load them, then play.
    if (!framesReady.value) {
      pendingPlay.value = true;
      armPreload();
      return;
    }

    clearTimer();
    finishTransition();
    isPlaying.value = true;
    activeIndex.value = 0;
    stepPlayback();
  }

  function jumpToFinalFrame() {
    clearTimer();
    finishTransition();
    isPlaying.value = false;
    activeIndex.value = Math.max(0, frames.value.length - 1);
  }

  // ─── Preloading ───────────────────────────────────────────────────────────────

  function decodeImage(url: string): Promise<void> {
    return new Promise<void>((resolve) => {
      const img = new window.Image();
      img.src = url;
      img.decode()
        .then(() => resolve())
        .catch(() => resolve()); // don't block on errors
    });
  }

  async function preloadAllFrames(): Promise<void> {
    if (!import.meta.client || !hasMotion.value || framesReady.value || isPreloading.value) {
      return;
    }

    const generation = ++preloadGeneration;
    isPreloading.value = true;

    try {
      await Promise.all(
        frames.value.map((frame) => {
          const src = getFrameSrc(frame);
          return src ? decodeImage(src) : Promise.resolve();
        })
      );
    } finally {
      // The frames changed while this batch was loading; the newer batch owns the state.
      if (generation === preloadGeneration) {
        framesReady.value = true;
        isPreloading.value = false;

        if (pendingPlay.value) {
          pendingPlay.value = false;
          playSequence();
        }
      }
    }
  }

  /** Marks the player as wanted (in view, hovered, eager) and loads its frames once. */
  function armPreload() {
    preloadArmed.value = true;
    stopObserving();
    void preloadAllFrames();
  }

  function stopObserving() {
    observer?.disconnect();
    observer = null;
  }

  function observeVisibility() {
    if (!rootEl.value || preloadArmed.value || !hasMotion.value) return;

    if (typeof IntersectionObserver === "undefined") {
      armPreload();
      return;
    }

    stopObserving();
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          armPreload();
        }
      },
      { rootMargin: "200px 0px" }
    );
    observer.observe(rootEl.value);
  }

  // ─── Hover ────────────────────────────────────────────────────────────────────

  function handleMouseEnter() {
    if (!props.playOnHover || !hasMotion.value || prefersReducedMotion.value) return;

    if (framesReady.value) {
      playSequence();
    } else {
      pendingPlay.value = true;
      armPreload();
    }
  }

  function handleMouseLeave() {
    if (!props.playOnHover || !hasMotion.value) return;

    pendingPlay.value = false;
    jumpToFinalFrame();
  }

  defineExpose({ playSequence, jumpToFinalFrame });

  // ─── Lifecycle ────────────────────────────────────────────────────────────────

  function startForCurrentFrames() {
    if (!hasMotion.value) {
      framesReady.value = true;
      return;
    }

    if (props.autoplay && !prefersReducedMotion.value) {
      pendingPlay.value = true;
    }

    if (props.loading === "eager" || props.autoplay || preloadArmed.value) {
      armPreload();
    } else {
      observeVisibility();
    }
  }

  onMounted(() => {
    prefersReducedMotion.value = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    startForCurrentFrames();
  });

  watch(
    () => frames.value.map((frame) => frame.id).join(","),
    () => {
      preloadGeneration += 1;
      failedSourceIndexes.value = {};
      framesReady.value = false;
      isPreloading.value = false;
      pendingPlay.value = false;
      jumpToFinalFrame();
      startForCurrentFrames();
    }
  );

  onBeforeUnmount(() => {
    stopObserving();
    clearTimer();
    clearTransitionTimer();
  });
</script>

<template>
  <div
    ref="rootEl"
    class="motion-photo-player"
    :class="{
      'motion-photo-player--active': hasMotion,
      'motion-photo-player--cover': fit === 'cover',
      'motion-photo-player--contain': fit === 'contain',
    }"
    :style="transitionStyle"
    @mouseenter="handleMouseEnter"
    @mouseleave="handleMouseLeave"
  >
    <div class="motion-photo-player-stage">
      <img
        v-if="currentFrame"
        class="motion-photo-player-image"
        :src="getFrameSrc(currentFrame) || undefined"
        :alt="alt || currentFrame.alt || ''"
        :loading="loading"
        decoding="async"
        :fetchpriority="loading === 'eager' ? 'high' : 'auto'"
        @error="handleFrameError(currentFrame)"
      />

      <img
        v-if="previousFrame"
        class="motion-photo-player-image motion-photo-player-image--previous"
        :class="{ 'motion-photo-player-image--fading': isTransitioning }"
        :src="getFrameSrc(previousFrame) || undefined"
        alt=""
        decoding="async"
        aria-hidden="true"
        @error="handleFrameError(previousFrame)"
      />
    </div>

    <div v-if="hasMotion && showOverlayControls" class="motion-photo-player-overlay">
      <span class="motion-photo-player-status" aria-live="off">
        <template v-if="isPlaying">{{ t("viewer.count", { current: frameNumber(activeIndex + 1), total: frameNumber(frames.length) }) }}</template>
        <template v-else>{{ t("motion.status", frames.length - 1) }}</template>
      </span>
      <button
        type="button"
        class="motion-photo-player-button"
        :disabled="isPreloading"
        @click="playSequence"
      >
        {{ isPreloading ? t("motion.loading") : isPlaying ? t("motion.replay") : t("motion.play") }}
      </button>
    </div>
  </div>
</template>

<style scoped>
  .motion-photo-player {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: var(--color-ink-raised);
  }

  .motion-photo-player-stage {
    position: relative;
    height: 100%;
  }

  .motion-photo-player-image {
    width: 100%;
    height: 100%;
    display: block;
  }

  .motion-photo-player--contain .motion-photo-player-image {
    object-fit: contain;
  }

  .motion-photo-player--cover .motion-photo-player-image {
    object-fit: cover;
  }

  .motion-photo-player-image--previous {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    opacity: 1;
    transition: opacity var(--motion-transition-ms) cubic-bezier(0.22, 1, 0.36, 1);
    will-change: opacity;
  }

  .motion-photo-player-image--fading {
    opacity: 0;
  }

  /* A plain mono strip along the bottom edge of the frame. */
  .motion-photo-player-overlay {
    position: absolute;
    inset: auto 0 0 0;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0 1rem;
    padding: 0 0.85rem;
    background: var(--color-scrim);
    font-family: var(--font-mono);
    font-size: 0.75rem;
    line-height: 1.4;
    color: var(--color-paper);
  }

  .motion-photo-player-status {
    padding: 0.6rem 0;
    color: var(--color-muted);
  }

  .motion-photo-player-button {
    min-height: 2.75rem;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--color-paper);
    font: inherit;
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.2em;
    cursor: pointer;
  }

  .motion-photo-player-button:hover {
    text-decoration-color: var(--color-marker);
  }

  .motion-photo-player-button:disabled {
    color: var(--color-faint);
    text-decoration: none;
    cursor: default;
  }
</style>
