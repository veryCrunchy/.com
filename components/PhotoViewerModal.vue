<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";

  import type { CmsAsset, CmsMotionFrame } from "~/types/directus";

  type ViewerItem = {
    key: string;
    label?: string | null;
    description?: string | null;
    image: CmsAsset | null;
    motionFrames?: CmsMotionFrame[];
  };

  const props = withDefaults(
    defineProps<{
      open: boolean;
      gallery?: ViewerItem[];
      initialIndex?: number;
      initialMode?: "still" | "motion";
      // Legacy single-item fallback
      image?: CmsAsset | null;
      motionFrames?: CmsMotionFrame[];
      title?: string | null;
      description?: string | null;
    }>(),
    {
      gallery: () => [],
      initialIndex: 0,
      motionFrames: () => [],
      title: null,
      description: null,
      initialMode: "still",
      image: null,
    }
  );

  const emit = defineEmits<{
    (event: "update:open", value: boolean): void;
  }>();

  const { t } = useI18n();

  const currentIndex = ref(0);
  const mode = ref<"still" | "motion">("still");
  const canUseDom = import.meta.client;

  const dialogEl = ref<HTMLElement | null>(null);
  const closeButton = ref<HTMLButtonElement | null>(null);
  let opener: HTMLElement | null = null;
  let wasOpen = false;

  const effectiveGallery = computed<ViewerItem[]>(() => {
    if (props.gallery && props.gallery.length > 0) {
      return props.gallery;
    }

    return [{
      key: "single",
      label: props.title,
      description: props.description,
      image: props.image,
      motionFrames: props.motionFrames || [],
    }];
  });

  const currentItem = computed(() => effectiveGallery.value[currentIndex.value] || effectiveGallery.value[0]);
  const hasMultiple = computed(() => effectiveGallery.value.length > 1);
  const hasPrev = computed(() => currentIndex.value > 0);
  const hasNext = computed(() => currentIndex.value < effectiveGallery.value.length - 1);

  const hasMotion = computed(() => (currentItem.value?.motionFrames || []).some((frame) => frame.image));

  const dialogLabel = computed(() =>
    currentItem.value?.label ? t("viewer.labelWithTitle", { title: currentItem.value.label }) : t("viewer.label")
  );

  const frameNumber = (value: number) => String(value).padStart(2, "0");

  const imageRatio = computed(() => {
    const img = currentItem.value?.image;

    if (!img?.width || !img?.height) {
      return null;
    }

    return img.width / img.height;
  });

  const mediaStyle = computed(() => {
    const img = currentItem.value?.image;
    const ratio = imageRatio.value;

    if (!img?.width || !img?.height || !ratio) {
      return undefined;
    }

    return {
      aspectRatio: `${img.width} / ${img.height}`,
      "--photo-viewer-ratio": `${ratio}`,
    };
  });

  function closeViewer() {
    emit("update:open", false);
  }

  function goTo(index: number) {
    currentIndex.value = Math.max(0, Math.min(index, effectiveGallery.value.length - 1));

    if (!hasMotion.value) {
      mode.value = "still";
    }
  }

  const FOCUSABLE = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
  ].join(",");

  /** Keeps Tab and Shift+Tab cycling inside the dialog. */
  function trapTab(event: KeyboardEvent) {
    const root = dialogEl.value;
    if (!root) return;

    const focusables = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (element) => element.offsetParent !== null || element === document.activeElement
    );

    if (!focusables.length) {
      event.preventDefault();
      root.focus();
      return;
    }

    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement as HTMLElement | null;
    const outside = !active || !root.contains(active);

    if (event.shiftKey && (outside || active === first || active === root)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (outside || active === last)) {
      event.preventDefault();
      first.focus();
    }
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeViewer();
    } else if (event.key === "Tab") {
      trapTab(event);
    } else if (event.key === "ArrowLeft" && hasPrev.value) {
      goTo(currentIndex.value - 1);
    } else if (event.key === "ArrowRight" && hasNext.value) {
      goTo(currentIndex.value + 1);
    }
  }

  function syncViewerSideEffects(isOpen: boolean) {
    if (!canUseDom) {
      return;
    }

    if (isOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", onKeydown);
      return;
    }

    document.body.style.overflow = "";
    window.removeEventListener("keydown", onKeydown);
  }

  function restoreFocus() {
    const target = opener;
    opener = null;

    if (target && target.isConnected && typeof target.focus === "function") {
      target.focus({ preventScroll: true });
    }
  }

  watch(
    () => props.open,
    (isOpen) => {
      if (isOpen) {
        currentIndex.value = props.initialIndex ?? 0;
        const itemHasMotion = (effectiveGallery.value[currentIndex.value]?.motionFrames || []).some((f) => f.image);
        mode.value = props.initialMode === "motion" && itemHasMotion ? "motion" : "still";

        if (canUseDom) {
          opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          nextTick(() => {
            (closeButton.value || dialogEl.value)?.focus();
          });
        }
      }

      syncViewerSideEffects(isOpen);

      if (!isOpen && wasOpen && canUseDom) {
        nextTick(restoreFocus);
      }

      wasOpen = isOpen;
    },
    { immediate: true }
  );

  onBeforeUnmount(() => {
    syncViewerSideEffects(false);

    if (wasOpen) {
      restoreFocus();
    }
  });
</script>

<template>
  <Teleport to="body">
    <Transition name="photo-viewer-fade">
      <div
        v-if="open"
        ref="dialogEl"
        class="photo-viewer"
        role="dialog"
        aria-modal="true"
        :aria-label="dialogLabel"
        tabindex="-1"
      >
        <div class="photo-viewer-bar">
          <h2 class="photo-viewer-caption">
            <span v-if="hasMultiple" class="photo-viewer-count">{{ t("viewer.count", { current: frameNumber(currentIndex + 1), total: frameNumber(effectiveGallery.length) }) }}</span>
            <span v-if="hasMultiple && currentItem?.label" aria-hidden="true"> — </span>
            <span v-if="currentItem?.label">{{ currentItem.label }}</span>
          </h2>

          <div class="photo-viewer-controls">
            <template v-if="hasMotion">
              <button
                type="button"
                class="photo-viewer-control"
                :aria-pressed="mode === 'still'"
                @click="mode = 'still'"
              >{{ t("viewer.still") }}</button>
              <button
                type="button"
                class="photo-viewer-control"
                :aria-pressed="mode === 'motion'"
                @click="mode = 'motion'"
              >{{ t("viewer.motion") }}</button>
            </template>
            <template v-if="hasMultiple">
              <button
                type="button"
                class="photo-viewer-control"
                :disabled="!hasPrev"
                :aria-label="t('viewer.prevLabel')"
                @click="goTo(currentIndex - 1)"
              >{{ t("viewer.prev") }}</button>
              <button
                type="button"
                class="photo-viewer-control"
                :disabled="!hasNext"
                :aria-label="t('viewer.nextLabel')"
                @click="goTo(currentIndex + 1)"
              >{{ t("viewer.next") }}</button>
            </template>
            <button
              ref="closeButton"
              type="button"
              class="photo-viewer-control"
              @click="closeViewer"
            >{{ t("viewer.close") }}</button>
          </div>
        </div>

        <div class="photo-viewer-stage" @click.self="closeViewer">
          <div class="photo-viewer-media" :style="mediaStyle">
            <MotionPhotoPlayer
              v-if="currentItem?.image && mode === 'motion' && hasMotion"
              :key="`motion-${currentItem.image.id}`"
              :final-image="currentItem.image"
              :motion-frames="currentItem.motionFrames || []"
              :alt="currentItem.label || ''"
              :autoplay="true"
              :show-overlay-controls="true"
              fit="contain"
              loading="eager"
            />
            <PhotoAsset
              v-else-if="currentItem?.image"
              :src="currentItem.image.url"
              :srcset="currentItem.image.srcset"
              sizes="(min-width: 1600px) 1200px, (min-width: 1024px) 85vw, 95vw"
              :fallback-src="currentItem.image.fallbackUrl"
              :alt="currentItem.image.alt || currentItem.label || ''"
              fit="contain"
              loading="eager"
            />
          </div>
        </div>

        <div v-if="currentItem?.description || hasMultiple" class="photo-viewer-foot">
          <p v-if="currentItem?.description" class="photo-viewer-description">{{ currentItem.description }}</p>

          <div v-if="hasMultiple" class="photo-viewer-strip">
            <button
              v-for="(item, i) in effectiveGallery"
              :key="item.key"
              type="button"
              class="photo-viewer-strip-thumb"
              :class="{ 'is-active': i === currentIndex }"
              :aria-label="item.label || t('viewer.frame', { number: i + 1 })"
              :aria-current="i === currentIndex ? 'true' : undefined"
              @click="goTo(i)"
            >
              <PhotoAsset
                :src="item.image?.previewUrl || item.image?.url"
                :srcset="item.image?.previewSrcset || item.image?.srcset"
                sizes="77px"
                :fallback-src="item.image?.fallbackUrl"
                :alt="item.image?.alt || item.label || ''"
                aspect-ratio="1 / 1"
              />
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
  /* Full-bleed ink: the photo on the table, nothing around it but a caption. */
  .photo-viewer {
    position: fixed;
    inset: 0;
    z-index: 200;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    background: var(--color-ink);
    color: var(--color-paper);
    font-family: var(--font-mono);
    font-size: 0.8125rem;
    line-height: 1.5;
  }

  .photo-viewer:focus {
    outline: none;
  }

  .photo-viewer-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0 1.5rem;
    padding: 0 clamp(1rem, 3vw, 2rem);
    border-bottom: 1px solid var(--color-rule);
  }

  .photo-viewer-caption {
    margin: 0;
    padding: 0.75rem 0;
    font: inherit;
    color: var(--color-paper);
    overflow-wrap: anywhere;
  }

  .photo-viewer-count {
    color: var(--color-faint);
  }

  .photo-viewer-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.25rem;
    margin-left: auto;
  }

  .photo-viewer-control {
    min-height: 2.75rem;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--color-muted);
    font: inherit;
    cursor: pointer;
  }

  .photo-viewer-control:hover,
  .photo-viewer-control[aria-pressed="true"] {
    color: var(--color-paper);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.25em;
  }

  .photo-viewer-control[aria-pressed="true"] {
    text-decoration-color: var(--color-marker);
  }

  .photo-viewer-control:disabled {
    color: var(--color-faint);
    text-decoration: none;
    cursor: default;
  }

  .photo-viewer-stage {
    min-height: 0;
    display: grid;
    place-items: center;
    padding: clamp(0.75rem, 2.5vw, 2rem);
    overflow: hidden;
  }

  .photo-viewer-media {
    width: min(100%, calc(min(78dvh, 60rem) * var(--photo-viewer-ratio, 1)));
    max-height: min(78dvh, 60rem);
  }

  .photo-viewer-media :deep(.photo-asset),
  .photo-viewer-media :deep(.motion-photo-player) {
    width: 100%;
    height: 100%;
    background: transparent;
  }

  .photo-viewer-media :deep(.photo-asset img) {
    background: transparent;
  }

  .photo-viewer-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    justify-content: space-between;
    gap: 0.75rem 2rem;
    padding: 0.75rem clamp(1rem, 3vw, 2rem) 1rem;
    border-top: 1px solid var(--color-rule);
  }

  .photo-viewer-description {
    flex: 1 1 24rem;
    margin: 0;
    max-width: 72ch;
    max-height: 4.5em;
    overflow-y: auto;
    font-family: var(--font-display);
    font-size: 0.95rem;
    line-height: 1.5;
    color: var(--color-paper-soft);
  }

  .photo-viewer-strip {
    display: flex;
    gap: 0.4rem;
    overflow-x: auto;
    max-width: 100%;
  }

  .photo-viewer-strip-thumb {
    flex: 0 0 auto;
    width: 2.75rem;
    height: 2.75rem;
    padding: 0;
    border: 1px solid transparent;
    background: transparent;
    opacity: 0.5;
    cursor: pointer;
  }

  .photo-viewer-strip-thumb:hover {
    opacity: 0.85;
  }

  .photo-viewer-strip-thumb.is-active {
    opacity: 1;
    border-color: var(--color-paper);
  }

  .photo-viewer-strip-thumb :deep(.photo-asset) {
    width: 100%;
    height: 100%;
  }

  .photo-viewer-fade-enter-active,
  .photo-viewer-fade-leave-active {
    transition: opacity 0.18s ease;
  }

  .photo-viewer-fade-enter-from,
  .photo-viewer-fade-leave-to {
    opacity: 0;
  }
</style>
