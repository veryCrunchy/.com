<script setup lang="ts">
  import type { CmsAsset } from "~/types/directus";

  /**
   * A photo that always shows the best version it has.
   *
   *  - A small rendition comes first (a few dozen KB), the full one loads over it.
   *  - Switching to another version of the same frame (watermark on/off) keeps the current
   *    picture on screen until the new one is ready.
   *  - Full-size loads go through a shared queue that retries by itself, so a slow or failed
   *    request never ends in a dead frame: whatever already loaded stays visible.
   *
   * By default the first image is a plain <img>, so it is in the server-rendered HTML. With
   * `queued` (the viewer) even the first load waits its turn in the queue.
   */
  const props = withDefaults(
    defineProps<{
      image: CmsAsset | null;
      alt?: string | null;
      sizes?: string | null;
      loading?: "lazy" | "eager";
      fetchpriority?: "high" | "low" | "auto";
      queued?: boolean;
      /** Higher loads sooner; the photo being looked at should outrank its neighbours. */
      priority?: number;
    }>(),
    { alt: null, sizes: "100vw", loading: "eager", fetchpriority: "auto", queued: false, priority: 1 }
  );

  const { t } = useI18n();

  /** The asset in the full-size <img>. May lag behind `image` while the next one loads. */
  const shown = shallowRef<CmsAsset | null>(props.queued ? null : props.image);
  const fullLoaded = ref(false);
  const fullAttempt = ref(0);
  /** Bumped whenever a different photo takes over, so it gets its own <img> instead of inheriting the old picture. */
  const fullGeneration = ref(0);
  const lowLoaded = ref(false);
  const lowAttempt = ref(0);
  const failures = ref(0);
  const mounted = ref(false);
  const wantLow = ref(false);
  const settled = ref(false);
  const loadingNext = ref(false);

  let pending: PhotoLoad | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let lowTimer: ReturnType<typeof setTimeout> | null = null;
  let settleTimer: ReturnType<typeof setTimeout> | null = null;

  const ratioOf = (image: CmsAsset | null) => (image?.width && image?.height ? image.width / image.height : null);

  function sameShape(a: CmsAsset | null, b: CmsAsset | null) {
    const first = ratioOf(a);
    const second = ratioOf(b);
    return Boolean(first && second && Math.abs(first - second) < 0.01);
  }

  const isCurrent = computed(() => Boolean(shown.value && props.image && shown.value.url === props.image.url));

  /** Smallest entry of the srcset. */
  const lowSrc = computed(() => props.image?.srcset?.split(",")[0]?.trim().split(/\s+/)[0] || null);

  // The small version stays under the full one until that has faded in, then goes away.
  const showLow = computed(() => mounted.value && wantLow.value && Boolean(lowSrc.value) && !settled.value);

  const fullVisible = computed(() => Boolean(shown.value) && fullLoaded.value);
  const anythingVisible = computed(() => fullVisible.value || (showLow.value && lowLoaded.value));
  const busy = computed(() => loadingNext.value || (Boolean(shown.value) && !fullLoaded.value));
  const stalled = computed(() => failures.value >= 2 && !anythingVisible.value);

  function cancelPending() {
    pending?.cancel();
    pending = null;
    loadingNext.value = false;

    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  /** Loads `image` in the queue, then puts it in the <img> already downloaded and decoded. */
  function request(image: CmsAsset) {
    const load = loadPhoto(image, {
      sizes: props.sizes,
      priority: props.priority,
      onFailure: (count) => {
        if (pending === load) failures.value = count;
      },
    });

    pending = load;
    loadingNext.value = true;

    load.done.then(() => {
      if (pending !== load) return;
      pending = null;
      loadingNext.value = false;
      failures.value = 0;

      // A fresh <img> still has to report in; one that is already showing just changes picture.
      if (!shown.value) fullLoaded.value = false;
      shown.value = image;
    });
  }

  watch(
    () => props.image?.url,
    () => {
      cancelPending();
      failures.value = 0;
      lowAttempt.value = 0;
      lowLoaded.value = false;
      settled.value = false;
      wantLow.value = true;

      const next = props.image;

      if (!next) {
        shown.value = null;
        fullLoaded.value = false;
        return;
      }

      // Back to the version that is already on screen: nothing to load.
      if (fullVisible.value && shown.value?.url === next.url) {
        wantLow.value = false;
        return;
      }

      if (!import.meta.client) {
        shown.value = props.queued ? null : next;
        return;
      }

      // Same frame, another version: keep what is on screen until the new one is in.
      if (fullVisible.value && sameShape(shown.value, next)) {
        request(next);
        return;
      }

      fullGeneration.value += 1;

      if (props.queued) {
        shown.value = null;
        fullLoaded.value = false;
        request(next);
        return;
      }

      shown.value = next;
      fullLoaded.value = false;
      fullAttempt.value = 0;
    }
  );

  watch(
    () => props.priority,
    (priority) => pending?.setPriority(priority)
  );

  // Once the full version for the current image is in, give its fade a moment, then drop the small one.
  watch([isCurrent, fullLoaded], () => {
    if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = null;
    }

    if (isCurrent.value && fullLoaded.value) {
      settleTimer = setTimeout(() => {
        settled.value = true;
      }, 400);
    } else {
      settled.value = false;
    }
  });

  function retryDelay(count: number) {
    return Math.min(20_000, 800 * 2 ** (count - 1));
  }

  function onFullLoad() {
    fullLoaded.value = true;
    if (!pending) failures.value = 0;
  }

  /** The plain <img> failed: try again by itself, for as long as this photo is wanted. */
  function onFullError() {
    if (pending) return;
    failures.value += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      fullAttempt.value += 1;
    }, retryDelay(failures.value));
  }

  function onLowError() {
    if (lowAttempt.value >= 4) return;
    lowTimer = setTimeout(() => {
      lowTimer = null;
      lowAttempt.value += 1;
    }, retryDelay(lowAttempt.value + 1));
  }

  function retryNow() {
    if (pending) {
      pending.retryNow();
      return;
    }

    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    fullAttempt.value += 1;
  }

  // The browser can finish a cached image before Vue attaches the load listener.
  function onFullMount(element: unknown) {
    const img = element as HTMLImageElement | null;
    if (img?.complete && img.naturalWidth > 0) fullLoaded.value = true;
  }

  function onLowMount(element: unknown) {
    const img = element as HTMLImageElement | null;
    if (img?.complete && img.naturalWidth > 0) lowLoaded.value = true;
  }

  onMounted(() => {
    // Only fetch the small version if the full one isn't there already (e.g. from cache).
    wantLow.value = !fullLoaded.value;
    mounted.value = true;

    if (props.queued && props.image) request(props.image);
  });

  onBeforeUnmount(() => {
    cancelPending();
    if (lowTimer) clearTimeout(lowTimer);
    if (settleTimer) clearTimeout(settleTimer);
  });
</script>

<template>
  <div
    class="photo-image"
    :class="{ 'is-holding': fullVisible && !isCurrent }"
    :aria-busy="busy"
    :style="{ '--photo-ratio': ratioOf(image) || ratioOf(shown) || 1.5 }"
  >
    <div v-if="!anythingVisible" class="photo-image-shimmer" aria-hidden="true" />
    <img
      v-if="showLow"
      :ref="onLowMount"
      :key="`low:${lowSrc}:${lowAttempt}`"
      class="photo-image-low"
      :class="{ 'is-visible': lowLoaded }"
      :src="lowSrc || undefined"
      alt=""
      aria-hidden="true"
      draggable="false"
      decoding="async"
      @load="lowLoaded = true"
      @error="onLowError"
    />
    <img
      v-if="shown"
      :ref="onFullMount"
      :key="`full:${fullGeneration}:${fullAttempt}`"
      class="photo-image-full"
      :class="{ 'is-visible': fullLoaded }"
      :src="shown.url"
      :srcset="shown.srcset || undefined"
      :sizes="sizes || undefined"
      :width="shown.width || undefined"
      :height="shown.height || undefined"
      :alt="alt || shown.alt || ''"
      :loading="loading"
      :fetchpriority="fetchpriority"
      draggable="false"
      decoding="async"
      @load="onFullLoad"
      @error="onFullError"
    />
    <div v-if="busy && anythingVisible" class="photo-image-progress" aria-hidden="true" />
    <p v-if="stalled" class="photo-image-status" role="status">
      {{ t("photos.imageSlow") }}
      <button type="button" class="photo-image-retry" @click.stop="retryNow">{{ t("photos.imageRetry") }}</button>
    </p>
  </div>
</template>

<style scoped>
  /* Fills the box its parent gives it; the photo is contained inside, whatever its shape. */
  .photo-image {
    position: relative;
    width: 100%;
    height: 100%;
    container-type: size;
  }

  .photo-image img {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    opacity: 0;
    transition: opacity 0.25s ease;
    -webkit-user-drag: none;
  }

  .photo-image img.is-visible {
    opacity: 1;
  }

  /* While an older version is held on screen, the small new one sits on top of it. */
  .photo-image.is-holding .photo-image-low {
    z-index: 1;
  }

  /* A soft band of light in the shape the photo will take, until any version arrives. */
  .photo-image-shimmer {
    position: absolute;
    inset: 0;
    margin: auto;
    width: min(100cqw, 100cqh * var(--photo-ratio));
    height: auto;
    aspect-ratio: var(--photo-ratio);
    background: linear-gradient(110deg, rgba(236, 232, 225, 0.02) 8%, rgba(236, 232, 225, 0.07) 18%, rgba(236, 232, 225, 0.02) 33%);
    background-size: 200% 100%;
    animation: photo-image-shimmer 1.35s linear infinite;
  }

  /* Thin line along the top while a sharper or newer version is on its way. */
  .photo-image-progress {
    position: absolute;
    z-index: 2;
    top: 0;
    left: 0;
    width: 100%;
    height: 2px;
    background: linear-gradient(90deg, transparent, var(--color-marker), transparent);
    background-size: 40% 100%;
    background-repeat: no-repeat;
    animation: photo-image-progress 1s ease-in-out infinite;
  }

  .photo-image-status {
    position: absolute;
    inset: 0;
    z-index: 2;
    margin: 0;
    padding: 1.5rem;
    display: grid;
    gap: 0.5rem;
    place-content: center;
    justify-items: center;
    font-family: var(--font-mono);
    font-size: 0.8125rem;
    color: var(--color-muted);
    text-align: center;
  }

  .photo-image-retry {
    min-height: 2.75rem;
    padding: 0 0.5rem;
    border: 0;
    background: transparent;
    color: var(--color-paper);
    font: inherit;
    text-decoration: underline;
    text-underline-offset: 0.2em;
    cursor: pointer;
    pointer-events: auto;
  }

  @keyframes photo-image-shimmer {
    from { background-position: 200% 0; }
    to { background-position: -200% 0; }
  }

  @keyframes photo-image-progress {
    from { background-position: -40% 0; }
    to { background-position: 140% 0; }
  }

  @media (prefers-reduced-motion: reduce) {
    .photo-image-shimmer,
    .photo-image-progress {
      animation: none;
    }
  }
</style>
