<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";

  import type { CmsAsset, CmsMotionFrame } from "~/types/directus";

  type ViewerItem = {
    key: string;
    label?: string | null;
    description?: string | null;
    image: CmsAsset | null;
    /** The same frame with the watermark; enables the watermark toggle. */
    imageWatermarked?: CmsAsset | null;
    motionFrames?: CmsMotionFrame[];
    /** The photo's own page; adds a "details" link. */
    href?: string | null;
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
  /** Shared with the page when it binds v-model:watermark, so both show the same version. */
  const showWatermark = defineModel<boolean>("watermark", { default: false });
  const chromeHidden = ref(false);
  const canUseDom = import.meta.client;

  const dialogEl = ref<HTMLElement | null>(null);
  const stageEl = ref<HTMLElement | null>(null);
  const stripEl = ref<HTMLElement | null>(null);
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
  const anyWatermarked = computed(() => effectiveGallery.value.some((item) => item.imageWatermarked));

  function displayImage(item: ViewerItem | undefined) {
    if (!item) return null;
    return showWatermark.value && item.imageWatermarked ? item.imageWatermarked : item.image;
  }

  const dialogLabel = computed(() =>
    currentItem.value?.label ? t("viewer.labelWithTitle", { title: currentItem.value.label }) : t("viewer.label")
  );

  const frameNumber = (value: number) => String(value).padStart(2, "0");

  /** The current frame plus its neighbours, so a swipe reveals an image that is already loaded. */
  const slides = computed(() => {
    const result: Array<{ offset: number; index: number; item: ViewerItem }> = [];

    for (const offset of [-1, 0, 1]) {
      const index = currentIndex.value + offset;
      const item = effectiveGallery.value[index];
      if (item) result.push({ offset, index, item });
    }

    return result;
  });

  // ─── Gesture state ──────────────────────────────────────────────────────
  // One stage handles everything with pointer events: swipe between frames, swipe down to
  // close, pinch / double-tap / wheel to zoom, drag to pan while zoomed, tap to hide the chrome.
  const MAX_SCALE = 4;
  const DOUBLE_TAP_SCALE = 2.5;

  const dragX = ref(0);
  const dragY = ref(0);
  const scale = ref(1);
  const panX = ref(0);
  const panY = ref(0);
  const settling = ref(false);

  const pointers = new Map<number, { x: number; y: number }>();
  let gesture: "none" | "pending" | "swipe" | "dismiss" | "pan" | "pinch" = "none";
  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let startPanX = 0;
  let startPanY = 0;
  let pinchStartDistance = 0;
  let pinchStartScale = 1;
  let pinchAnchor = { x: 0, y: 0 };
  let lastTap = { time: 0, x: 0, y: 0 };
  let tapTimer: ReturnType<typeof setTimeout> | null = null;
  let lastMoves: Array<{ x: number; y: number; time: number }> = [];

  const isZoomed = computed(() => scale.value > 1.01);

  function stageRect() {
    return stageEl.value?.getBoundingClientRect() ?? null;
  }

  /** Point relative to the stage centre, the origin the zoom transform uses. */
  function fromCentre(x: number, y: number) {
    const rect = stageRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: x - rect.left - rect.width / 2, y: y - rect.top - rect.height / 2 };
  }

  /** How far the zoomed image may move before its edge leaves the stage edge. */
  function panLimits(atScale = scale.value) {
    const rect = stageRect();
    const image = displayImage(currentItem.value);
    if (!rect || !image?.width || !image?.height) return { x: 0, y: 0 };

    const fit = Math.min(rect.width / image.width, rect.height / image.height);
    const width = image.width * fit * atScale;
    const height = image.height * fit * atScale;

    return {
      x: Math.max(0, (width - rect.width) / 2),
      y: Math.max(0, (height - rect.height) / 2),
    };
  }

  /** Is the point on the photo itself (not the dark area the contained image leaves around it)? */
  function isOnImage(clientX: number, clientY: number) {
    const rect = stageRect();
    const image = displayImage(currentItem.value);
    if (!rect || !image?.width || !image?.height) return true;

    const fit = Math.min(rect.width / image.width, rect.height / image.height);
    const halfWidth = (image.width * fit * scale.value) / 2;
    const halfHeight = (image.height * fit * scale.value) / 2;
    const point = fromCentre(clientX, clientY);

    return Math.abs(point.x - panX.value) <= halfWidth && Math.abs(point.y - panY.value) <= halfHeight;
  }

  function clampPan(atScale = scale.value) {
    const limits = panLimits(atScale);
    panX.value = Math.max(-limits.x, Math.min(limits.x, panX.value));
    panY.value = Math.max(-limits.y, Math.min(limits.y, panY.value));
  }

  /** Zooms so the image point under (clientX, clientY) stays under it. */
  function zoomAt(clientX: number, clientY: number, nextScale: number, fromScale = scale.value, fromPan = { x: panX.value, y: panY.value }) {
    const point = fromCentre(clientX, clientY);
    const target = Math.max(1, Math.min(MAX_SCALE, nextScale));
    const contentX = (point.x - fromPan.x) / fromScale;
    const contentY = (point.y - fromPan.y) / fromScale;

    scale.value = target;
    panX.value = point.x - contentX * target;
    panY.value = point.y - contentY * target;

    if (target <= 1.01) {
      scale.value = 1;
      panX.value = 0;
      panY.value = 0;
    } else {
      clampPan(target);
    }
  }

  function resetZoom() {
    scale.value = 1;
    panX.value = 0;
    panY.value = 0;
  }

  function settle(callback?: () => void) {
    settling.value = true;
    callback?.();
    window.setTimeout(() => {
      settling.value = false;
    }, 280);
  }

  function velocity() {
    if (lastMoves.length < 2) return { x: 0, y: 0 };
    const first = lastMoves[0]!;
    const last = lastMoves[lastMoves.length - 1]!;
    const elapsed = Math.max(1, last.time - first.time);
    return { x: (last.x - first.x) / elapsed, y: (last.y - first.y) / elapsed };
  }

  function onPointerDown(event: PointerEvent) {
    // Buttons inside the stage (the motion player's controls) keep their own clicks.
    if ((event.target as HTMLElement).closest("button, a")) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    stageEl.value?.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    settling.value = false;

    if (pointers.size === 2 && mode.value === "still") {
      const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      gesture = "pinch";
      dragX.value = 0;
      dragY.value = 0;
      pinchStartDistance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      pinchStartScale = scale.value;
      startPanX = panX.value;
      startPanY = panY.value;
      pinchAnchor = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      return;
    }

    if (pointers.size > 1) return;

    gesture = isZoomed.value ? "pan" : "pending";
    startX = event.clientX;
    startY = event.clientY;
    startTime = performance.now();
    startPanX = panX.value;
    startPanY = panY.value;
    lastMoves = [{ x: event.clientX, y: event.clientY, time: startTime }];
  }

  function onPointerMove(event: PointerEvent) {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (gesture === "pinch" && pointers.size >= 2) {
      const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      // Zoom around where the pinch started, then follow the fingers as they move.
      zoomAt(pinchAnchor.x, pinchAnchor.y, pinchStartScale * (distance / pinchStartDistance), pinchStartScale, { x: startPanX, y: startPanY });
      panX.value += centre.x - pinchAnchor.x;
      panY.value += centre.y - pinchAnchor.y;
      clampPan();
      return;
    }

    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    lastMoves.push({ x: event.clientX, y: event.clientY, time: performance.now() });
    if (lastMoves.length > 6) lastMoves.shift();

    if (gesture === "pan") {
      panX.value = startPanX + dx;
      panY.value = startPanY + dy;
      clampPan();
      return;
    }

    if (gesture === "pending" && Math.hypot(dx, dy) > 8) {
      gesture = Math.abs(dx) > Math.abs(dy) ? (hasMultiple.value ? "swipe" : "none") : dy > 0 ? "dismiss" : "none";
    }

    if (gesture === "swipe") {
      // Resist past the first and last frame.
      const atEdge = (dx > 0 && !hasPrev.value) || (dx < 0 && !hasNext.value);
      dragX.value = atEdge ? dx * 0.3 : dx;
    } else if (gesture === "dismiss") {
      dragY.value = Math.max(0, dy);
    }
  }

  function onPointerUp(event: PointerEvent) {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);

    if (gesture === "pinch") {
      if (pointers.size === 1) {
        // One finger left: carry on panning from here.
        const [remaining] = [...pointers.values()] as [{ x: number; y: number }];
        gesture = isZoomed.value ? "pan" : "none";
        startX = remaining.x;
        startY = remaining.y;
        startPanX = panX.value;
        startPanY = panY.value;
      } else if (pointers.size === 0) {
        gesture = "none";
        if (scale.value < 1.05) settle(resetZoom);
      }
      return;
    }

    if (pointers.size > 0) return;

    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    const moved = Math.hypot(dx, dy);
    const { x: vx, y: vy } = velocity();
    const width = stageRect()?.width ?? window.innerWidth;
    const finished = gesture;
    gesture = "none";

    if (finished === "swipe") {
      const direction = dx < 0 ? 1 : -1;
      const far = Math.abs(dx) > width * 0.2 || Math.abs(vx) > 0.45;
      const target = currentIndex.value + direction;

      if (far && target >= 0 && target < effectiveGallery.value.length) {
        slideTo(target, direction, width);
      } else {
        settle(() => (dragX.value = 0));
      }
      return;
    }

    if (finished === "dismiss") {
      if (dy > 110 || vy > 0.6) {
        closeViewer();
      } else {
        settle(() => (dragY.value = 0));
      }
      return;
    }

    if (moved < 8 && performance.now() - startTime < 350) {
      handleTap(event);
    }
  }

  function onPointerCancel(event: PointerEvent) {
    pointers.delete(event.pointerId);
    if (pointers.size === 0) {
      gesture = "none";
      settle(() => {
        dragX.value = 0;
        dragY.value = 0;
      });
    }
  }

  function handleTap(event: PointerEvent) {
    const now = performance.now();
    const isDouble = now - lastTap.time < 300 && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 40;

    if (tapTimer) {
      clearTimeout(tapTimer);
      tapTimer = null;
    }

    if (isDouble && mode.value === "still") {
      lastTap = { time: 0, x: 0, y: 0 };
      settle(() => {
        if (isZoomed.value) {
          resetZoom();
        } else {
          zoomAt(event.clientX, event.clientY, DOUBLE_TAP_SCALE);
        }
      });
      return;
    }

    lastTap = { time: now, x: event.clientX, y: event.clientY };
    const onImage = isOnImage(event.clientX, event.clientY);
    const isMouse = event.pointerType === "mouse";

    // Wait a moment so a double tap doesn't also count as a single tap.
    tapTimer = setTimeout(() => {
      tapTimer = null;
      if (isMouse) {
        // With a mouse, clicking the dark area around the photo closes the viewer.
        if (!onImage && !isZoomed.value) closeViewer();
      } else {
        chromeHidden.value = !chromeHidden.value;
      }
    }, 300);
  }

  function onWheel(event: WheelEvent) {
    if (mode.value !== "still") return;
    event.preventDefault();
    zoomAt(event.clientX, event.clientY, scale.value * Math.exp(-event.deltaY * 0.0025));
  }

  /** Moves to another frame, continuing from wherever the finger left the track. */
  function slideTo(index: number, direction: number, width: number) {
    settle(() => {
      dragX.value = -direction * width;
    });

    window.setTimeout(() => {
      settling.value = false;
      goTo(index);
      dragX.value = 0;
    }, 260);
  }

  function step(direction: 1 | -1) {
    const target = currentIndex.value + direction;
    if (target < 0 || target >= effectiveGallery.value.length) return;
    const width = stageRect()?.width ?? window.innerWidth;
    slideTo(target, direction, width);
  }

  const trackStyle = computed(() => ({
    transform: `translate3d(${dragX.value}px, ${dragY.value}px, 0) scale(${1 - Math.min(dragY.value, 400) / 1600})`,
  }));

  const zoomStyle = computed(() => ({
    transform: `translate3d(${panX.value}px, ${panY.value}px, 0) scale(${scale.value})`,
  }));

  const backdropOpacity = computed(() => 1 - Math.min(dragY.value, 300) / 450);

  // ─── Navigation, focus and keyboard ─────────────────────────────────────
  function closeViewer() {
    emit("update:open", false);
  }

  function goTo(index: number) {
    currentIndex.value = Math.max(0, Math.min(index, effectiveGallery.value.length - 1));
  }

  watch(currentIndex, () => {
    resetZoom();
    if (!hasMotion.value) mode.value = "still";

    // Keep the active thumbnail in view.
    nextTick(() => {
      stripEl.value
        ?.querySelector<HTMLElement>(".is-active")
        ?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    });
  });

  watch(mode, resetZoom);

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
      if (isZoomed.value) settle(resetZoom);
      else closeViewer();
    } else if (event.key === "Tab") {
      trapTab(event);
    } else if (event.key === "ArrowLeft" && hasPrev.value) {
      step(-1);
    } else if (event.key === "ArrowRight" && hasNext.value) {
      step(1);
    } else if ((event.key === "+" || event.key === "=") && mode.value === "still") {
      const rect = stageRect();
      if (rect) settle(() => zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, scale.value * 1.5));
    } else if (event.key === "-" && mode.value === "still") {
      const rect = stageRect();
      if (rect) settle(() => zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, scale.value / 1.5));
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
        chromeHidden.value = false;
        dragX.value = 0;
        dragY.value = 0;
        resetZoom();

        if (canUseDom) {
          opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          nextTick(() => {
            (closeButton.value || dialogEl.value)?.focus({ preventScroll: true });
          });
        }
      } else if (tapTimer) {
        clearTimeout(tapTimer);
        tapTimer = null;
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
    if (tapTimer) clearTimeout(tapTimer);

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
        :class="{ 'is-chrome-hidden': chromeHidden }"
        :style="{ '--viewer-backdrop': backdropOpacity }"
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
            <button
              v-if="anyWatermarked"
              type="button"
              class="photo-viewer-control"
              :aria-pressed="showWatermark"
              @click="showWatermark = !showWatermark"
            >{{ t("viewer.watermark") }}</button>
            <NuxtLink
              v-if="currentItem?.href"
              :to="currentItem.href"
              class="photo-viewer-control photo-viewer-control--link"
              @click="closeViewer"
            >{{ t("viewer.details") }}</NuxtLink>
            <template v-if="hasMultiple">
              <button
                type="button"
                class="photo-viewer-control photo-viewer-control--step"
                :disabled="!hasPrev"
                :aria-label="t('viewer.prevLabel')"
                @click="step(-1)"
              >{{ t("viewer.prev") }}</button>
              <button
                type="button"
                class="photo-viewer-control photo-viewer-control--step"
                :disabled="!hasNext"
                :aria-label="t('viewer.nextLabel')"
                @click="step(1)"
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

        <div
          ref="stageEl"
          class="photo-viewer-stage"
          :class="{ 'is-zoomed': isZoomed }"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerCancel"
          @wheel="onWheel"
        >
          <div class="photo-viewer-track" :class="{ 'is-settling': settling }" :style="trackStyle">
            <div
              v-for="slide in slides"
              :key="slide.item.key"
              class="photo-viewer-slide"
              :style="{ transform: `translate3d(${slide.offset * 100}%, 0, 0)` }"
              :aria-hidden="slide.offset !== 0 ? 'true' : undefined"
            >
              <div
                class="photo-viewer-zoom"
                :class="{ 'is-settling': settling && slide.offset === 0 }"
                :style="slide.offset === 0 ? zoomStyle : undefined"
              >
                <MotionPhotoPlayer
                  v-if="slide.offset === 0 && mode === 'motion' && hasMotion && slide.item.image"
                  :key="`motion-${slide.item.image.id}`"
                  :final-image="slide.item.image"
                  :motion-frames="slide.item.motionFrames || []"
                  :alt="slide.item.label || ''"
                  :autoplay="true"
                  :show-overlay-controls="true"
                  fit="contain"
                  loading="eager"
                />
                <PhotoImage
                  v-else-if="displayImage(slide.item)"
                  class="photo-viewer-image"
                  :image="displayImage(slide.item)"
                  :alt="displayImage(slide.item)!.alt || slide.item.label || ''"
                  sizes="100vw"
                  queued
                  :priority="slide.offset === 0 ? 3 : 1"
                />
              </div>
            </div>
          </div>
        </div>

        <div v-if="currentItem?.description || hasMultiple" class="photo-viewer-foot">
          <p v-if="currentItem?.description" class="photo-viewer-description">{{ currentItem.description }}</p>

          <div v-if="hasMultiple" ref="stripEl" class="photo-viewer-strip">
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
    /* minmax(0, …) keeps the long thumbnail strip from stretching the column past the screen. */
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr) auto;
    width: 100vw;
    max-width: 100%;
    height: 100dvh;
    overflow: hidden;
    color: var(--color-paper);
    font-family: var(--font-mono);
    font-size: 0.8125rem;
    line-height: 1.5;
    overscroll-behavior: contain;
  }

  /* The ink sits on its own layer so swiping down can fade it without touching the photo. */
  .photo-viewer::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    background: var(--color-ink);
    opacity: var(--viewer-backdrop, 1);
  }

  .photo-viewer:focus {
    outline: none;
  }

  .photo-viewer-bar,
  .photo-viewer-foot {
    position: relative;
    z-index: 2;
    background: var(--color-ink);
    transition: opacity 0.2s ease, transform 0.2s ease;
  }

  /* Tapping the photo on a touch screen hides the chrome; the photo keeps its place. */
  .is-chrome-hidden .photo-viewer-bar,
  .is-chrome-hidden .photo-viewer-foot {
    opacity: 0;
    pointer-events: none;
  }

  .is-chrome-hidden .photo-viewer-bar {
    transform: translateY(-0.5rem);
  }

  .is-chrome-hidden .photo-viewer-foot {
    transform: translateY(0.5rem);
  }

  .photo-viewer-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0 1.5rem;
    padding: env(safe-area-inset-top, 0) clamp(1rem, 3vw, 2rem) 0;
    border-bottom: 1px solid var(--color-rule);
  }

  .photo-viewer-caption {
    flex: 1 1 12rem;
    min-width: 0;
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

  .photo-viewer-control--link {
    display: inline-flex;
    align-items: center;
    text-decoration: none;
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

  /* Touch screens swipe between frames; the prev / next words are for mouse and keyboard. */
  @media (hover: none) and (pointer: coarse) {
    .photo-viewer-control--step {
      display: none;
    }
  }

  /* ── Stage: every slide fills it and the photo is contained, whatever its shape ── */
  .photo-viewer-stage {
    position: relative;
    min-height: 0;
    overflow: hidden;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    cursor: zoom-in;
  }

  .photo-viewer-stage.is-zoomed {
    cursor: grab;
  }

  .photo-viewer-stage.is-zoomed:active {
    cursor: grabbing;
  }

  .photo-viewer-track {
    position: absolute;
    inset: 0;
    will-change: transform;
  }

  .photo-viewer-slide {
    position: absolute;
    inset: 0;
    padding: clamp(0.5rem, 2vw, 1.5rem);
  }

  .photo-viewer-zoom {
    width: 100%;
    height: 100%;
    transform-origin: center;
    will-change: transform;
  }

  .photo-viewer-track.is-settling,
  .photo-viewer-zoom.is-settling {
    transition: transform 0.26s cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  .photo-viewer-image {
    pointer-events: none;
  }

  .photo-viewer-zoom :deep(.motion-photo-player) {
    width: 100%;
    height: 100%;
    background: transparent;
    pointer-events: auto;
  }

  .photo-viewer-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    justify-content: space-between;
    gap: 0.75rem 2rem;
    min-width: 0;
    padding: 0.75rem clamp(1rem, 3vw, 2rem) calc(1rem + env(safe-area-inset-bottom, 0px));
    border-top: 1px solid var(--color-rule);
  }

  .photo-viewer-description {
    flex: 1 1 24rem;
    min-width: 0;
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
    min-width: 0;
    max-width: 100%;
    scrollbar-width: none;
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

  @media (prefers-reduced-motion: reduce) {
    .photo-viewer-track.is-settling,
    .photo-viewer-zoom.is-settling {
      transition: none;
    }
  }
</style>
