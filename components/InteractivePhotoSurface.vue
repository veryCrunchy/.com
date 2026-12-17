<script setup lang="ts">
  import type { CmsPhotoSummary } from "~/types/directus";

  const props = withDefaults(
    defineProps<{
      photo: CmsPhotoSummary;
      aspectRatio?: string | null;
      fit?: "cover" | "contain";
      detailHref?: string | null;
      showDetailButton?: boolean;
      motionButtonLabel?: string;
      viewButtonLabel?: string;
      sizes?: string;
    }>(),
    {
      aspectRatio: "4 / 3",
      fit: "cover",
      detailHref: null,
      showDetailButton: true,
      sizes: "(min-width: 1280px) 24rem, (min-width: 768px) 45vw, 100vw",
    }
  );

  const { t } = useI18n();
  // Labels fall back to the visitor's language when the caller doesn't pass its own.
  const motionLabel = computed(() => props.motionButtonLabel ?? t("motion.motionButton"));
  const viewLabel = computed(() => props.viewButtonLabel ?? t("motion.viewButton"));

  const viewerOpen = ref(false);
  const viewerMode = ref<"still" | "motion">("still");
  const motionReady = computed(
    () => props.photo.hasMotion && Array.isArray(props.photo.motionFrames) && props.photo.motionFrames.length > 0
  );
  const shotReady = computed(
    () => (props.photo.shotCount || 0) > 0
  );
  const metaLabel = computed(() => {
    const parts: string[] = [];

    if (motionReady.value) {
      parts.push(t("photos.frameCount", props.photo.motionFrameCount));
    }

    if (shotReady.value) {
      parts.push(t("motion.shotCount", props.photo.shotCount));
    }

    return parts.join(" · ");
  });
  const hasActions = computed(() => motionReady.value || Boolean(props.detailHref && props.showDetailButton));

  // The stage is a plain wrapper: the photo is its own <button>, and the
  // motion/page controls sit beside it rather than inside an element with
  // role=button, so Enter/Space reach whichever control has focus.
  function openViewer(mode: "still" | "motion" = "still") {
    viewerMode.value = mode;
    viewerOpen.value = true;
  }
</script>

<template>
  <div class="interactive-photo-surface">
    <div
      class="interactive-photo-stage"
      :class="{ 'interactive-photo-stage--motion': motionReady }"
      :style="aspectRatio ? { aspectRatio } : undefined"
    >
      <button
        type="button"
        class="interactive-photo-open"
        data-cursor="photo"
        :aria-label="`${viewLabel.toLowerCase()}: ${photo.title}`"
        @click="openViewer('still')"
      >
        <MotionPhotoPlayer
          v-if="motionReady && photo.image"
          :final-image="photo.image"
          :motion-frames="photo.motionFrames"
          :alt="photo.title"
          :autoplay="false"
          :play-on-hover="true"
          :show-overlay-controls="false"
          :fit="fit"
          source-kind="preview"
        />
        <PhotoAsset
          v-else-if="photo.image"
          :src="photo.image.previewUrl || photo.image.url"
          :srcset="photo.image.previewSrcset || photo.image.srcset"
          :sizes="sizes"
          :fallback-src="photo.image.fallbackUrl"
          :alt="photo.image.alt || photo.title"
          :aspect-ratio="aspectRatio"
          :fit="fit"
        />
        <span v-else class="interactive-photo-placeholder" />
      </button>

      <div v-if="hasActions || metaLabel" class="interactive-photo-actions">
        <span v-if="metaLabel" class="interactive-photo-meta">{{ metaLabel }}</span>
        <span class="interactive-photo-action-group">
          <button
            v-if="motionReady"
            type="button"
            class="interactive-photo-action"
            @click="openViewer('motion')"
          >
            {{ motionLabel.toLowerCase() }}
          </button>
          <NuxtLink
            v-if="detailHref && showDetailButton"
            :to="detailHref"
            class="interactive-photo-action"
          >
            {{ t("motion.page") }}
          </NuxtLink>
        </span>
      </div>
    </div>

    <slot />

    <ClientOnly>
      <PhotoViewerModal
        v-model:open="viewerOpen"
        :image="photo.image"
        :motion-frames="photo.motionFrames"
        :title="photo.title"
        :description="photo.description"
        :initial-mode="viewerMode"
      />
    </ClientOnly>
  </div>
</template>

<style scoped>
  .interactive-photo-surface {
    display: grid;
    gap: 0;
  }

  .interactive-photo-stage {
    position: relative;
    overflow: hidden;
    width: 100%;
    background: var(--color-ink-raised);
  }

  .interactive-photo-open {
    display: block;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: zoom-in;
  }

  .interactive-photo-open:focus-visible {
    outline-offset: -2px;
  }

  .interactive-photo-placeholder {
    display: block;
    width: 100%;
    height: 100%;
    background: var(--color-ink-raised);
  }

  /* Mono strip along the bottom edge. Shown on hover or keyboard focus;
     on touch screens it stays visible when there is motion to play. */
  .interactive-photo-actions {
    position: absolute;
    inset: auto 0 0 0;
    z-index: 3;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0 0.9rem;
    padding: 0 0.75rem;
    background: var(--color-scrim);
    font-family: var(--font-mono);
    font-size: 0.75rem;
    line-height: 1.4;
    color: var(--color-paper);
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.15s ease;
  }

  .interactive-photo-stage:hover .interactive-photo-actions,
  .interactive-photo-stage:focus-within .interactive-photo-actions {
    opacity: 1;
    pointer-events: auto;
  }

  /* Touch screens can't hover, so the strip (shot count, motion, page link) is always shown. */
  @media (hover: none) {
    .interactive-photo-actions {
      opacity: 1;
      pointer-events: auto;
    }
  }

  .interactive-photo-meta {
    color: var(--color-muted);
  }

  .interactive-photo-action-group {
    display: flex;
    gap: 0 1rem;
    margin-left: auto;
  }

  .interactive-photo-action {
    display: inline-flex;
    align-items: center;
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

  .interactive-photo-action:hover {
    text-decoration-color: var(--color-marker);
  }
</style>
