<script setup lang="ts">
  import { computed, reactive, ref, watch } from "vue";

  import { DEFAULT_CMS_SITE_SETTINGS } from "~/types/directus";
  import type { CmsStreetDeliveryGallery } from "~/types/directus";

  definePageMeta({
    layout: false,
  });

  const route = useRoute();
  const { data: shell } = await useCmsShell();

  const site = computed(() => shell.value?.site || DEFAULT_CMS_SITE_SETTINGS);
  const token = computed(() => String(route.params.token || "").trim());

  const { data: galleryResponse, pending } = await useAsyncData(
    `street-delivery-gallery-${token.value}`,
    async () => {
      try {
        const gallery = await $fetch<CmsStreetDeliveryGallery>(
          `/api/cms/street-delivery/galleries/${encodeURIComponent(token.value)}`
        );

        return { gallery };
      } catch (error: unknown) {
        const statusCode = typeof error === "object" && error && "statusCode" in error
          ? Number((error as { statusCode?: number }).statusCode)
          : 500;

        if (statusCode === 404) {
          return { gallery: null };
        }

        throw error;
      }
    },
    {
      default: () => ({
        gallery: null as CmsStreetDeliveryGallery | null,
      }),
    }
  );
  const consentBusy = reactive<Record<number, boolean>>({});
  const consentError = ref("");
  const consentMessage = ref("");
  const activePreviewIndex = ref(0);
  const touchStartX = ref(0);
  const touchStartY = ref(0);
  const gallery = computed(() => galleryResponse.value.gallery);
  const downloadablePhotos = computed(() => gallery.value?.photos.filter((entry) => entry.photo.image?.id) || []);
  const activePreviewEntry = computed(() => downloadablePhotos.value[activePreviewIndex.value] || downloadablePhotos.value[0] || null);
  // Resized renditions for viewing; the full-resolution original is only used by the download links.
  const activePreviewImage = computed(() => activePreviewEntry.value?.photo.image || null);
  const previewEl = ref<HTMLElement | null>(null);

  const formattedDate = computed(() => {
    if (!gallery.value?.session.photographedAt) {
      return null;
    }

    return new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/Amsterdam",
    }).format(new Date(gallery.value.session.photographedAt));
  });

  // Pinned to one timezone so server and browser render the same capture time.
  const takenAtFormat = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Amsterdam",
  });

  function formatTakenAt(value: string | null | undefined) {
    return value ? takenAtFormat.format(new Date(value)).toLowerCase() : "";
  }

  function aspectRatio(image: { width: number | null; height: number | null } | null | undefined) {
    return image?.width && image.height ? `${image.width} / ${image.height}` : "4 / 5";
  }

  const frameNumber = (index: number) => String(index + 1).padStart(2, "0");

  /** Grid photo clicked: show it in the preview and bring the preview into view. */
  function openInPreview(linkId: number) {
    const index = downloadablePhotos.value.findIndex((item) => item.linkId === linkId);
    if (index < 0) return;

    setPreviewIndex(index);

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    previewEl.value?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    previewEl.value?.focus({ preventScroll: true });
  }

  function downloadUrl(assetId: string | null | undefined) {
    if (!assetId) {
      return "#";
    }

    return `/api/cms/street-delivery/galleries/${encodeURIComponent(token.value)}/download/${encodeURIComponent(assetId)}`;
  }

  const downloadAllUrl = computed(() => `/api/cms/street-delivery/galleries/${encodeURIComponent(token.value)}/download-all`);

  function setPreviewIndex(index: number) {
    const count = downloadablePhotos.value.length;

    if (!count) {
      activePreviewIndex.value = 0;
      return;
    }

    activePreviewIndex.value = (index + count) % count;
  }

  function showPreviousPhoto() {
    setPreviewIndex(activePreviewIndex.value - 1);
  }

  function showNextPhoto() {
    setPreviewIndex(activePreviewIndex.value + 1);
  }

  function handlePreviewTouchStart(event: TouchEvent) {
    const touch = event.touches[0];

    touchStartX.value = touch?.clientX || 0;
    touchStartY.value = touch?.clientY || 0;
  }

  function handlePreviewTouchEnd(event: TouchEvent) {
    const touch = event.changedTouches[0];

    if (!touch) {
      return;
    }

    const deltaX = touch.clientX - touchStartX.value;
    const deltaY = touch.clientY - touchStartY.value;

    if (Math.abs(deltaX) < 44 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) {
      return;
    }

    if (deltaX > 0) {
      showPreviousPhoto();
    } else {
      showNextPhoto();
    }
  }

  watch(downloadablePhotos, (photos) => {
    if (activePreviewIndex.value >= photos.length) {
      activePreviewIndex.value = Math.max(photos.length - 1, 0);
    }
  });

  async function updatePhotoConsent(linkId: number, consentPublish: boolean) {
    if (!gallery.value) {
      return;
    }

    consentBusy[linkId] = true;
    consentError.value = "";
    consentMessage.value = "";

    try {
      const nextGallery = await $fetch<CmsStreetDeliveryGallery>(
        `/api/cms/street-delivery/galleries/${encodeURIComponent(token.value)}/consent`,
        {
          method: "PATCH",
          body: {
            linkId,
            consentPublish,
          },
        }
      );

      galleryResponse.value = { gallery: nextGallery };
      consentMessage.value = "Sharing preference updated.";
    } catch (error: unknown) {
      consentError.value =
        typeof error === "object" && error && "statusMessage" in error
          ? String((error as { statusMessage?: string }).statusMessage || "Could not update sharing preference.")
          : "Could not update sharing preference.";
    } finally {
      consentBusy[linkId] = false;
    }
  }

  useSeoMeta({
    title: () => `Your photos | ${site.value.siteName}`,
    description: () => "Street photo delivery gallery.",
    robots: "noindex, nofollow",
  });
</script>

<template>
  <main class="page gallery">
    <header class="gallery-top">
      <p class="label">{{ site.siteName }} — private gallery</p>
    </header>

    <div class="gallery-intro">
      <h1 class="page-title gallery-title">your photos</h1>
      <div class="gallery-intro-text">
        <p class="page-lede">
          Download the images below. If you need anything removed, message
          <a href="https://instagram.com/verycrunchy" target="_blank" rel="noopener">@verycrunchy</a>.
        </p>
        <p class="gallery-note">
          You can choose public sharing permission separately for each photo below.
        </p>
        <p v-if="gallery" class="section-meta">
          code {{ gallery.session.code }}<template v-if="gallery.session.location"> · {{ gallery.session.location }}</template><template v-if="formattedDate"> · {{ formattedDate }}</template>
        </p>
      </div>
    </div>

    <div v-if="pending" class="gallery-state" role="status">
      <h2 class="gallery-heading">Loading gallery…</h2>
    </div>

    <div v-else-if="!gallery" class="gallery-state">
      <h2 class="gallery-heading">Gallery not found</h2>
      <p>This link isn’t active right now.</p>
    </div>

    <div v-else-if="!gallery.photos.length" class="gallery-state">
      <h2 class="gallery-heading">Photos aren’t assigned yet</h2>
      <p>The gallery link exists, but no photos have been attached to it yet.</p>
    </div>

    <template v-else>
      <section
        v-if="activePreviewEntry"
        ref="previewEl"
        class="gallery-preview"
        tabindex="0"
        aria-label="Photo preview"
        @keydown.left.prevent="showPreviousPhoto"
        @keydown.right.prevent="showNextPhoto"
      >
        <div
          class="gallery-stage"
          @touchstart.passive="handlePreviewTouchStart"
          @touchend.passive="handlePreviewTouchEnd"
        >
          <PhotoAsset
            v-if="activePreviewImage"
            :src="activePreviewImage.url"
            :srcset="activePreviewImage.srcset"
            sizes="(min-width: 77.5rem) 70rem, 100vw"
            :blur-preview="activePreviewImage.previewUrl"
            :alt="activePreviewImage.alt || activePreviewEntry.photo.title"
            fit="contain"
            loading="eager"
          />
        </div>

        <div class="gallery-bar">
          <div class="gallery-bar-copy">
            <p class="label">{{ activePreviewIndex + 1 }} / {{ downloadablePhotos.length }}</p>
            <h2 class="gallery-heading">{{ activePreviewEntry.photo.title }}</h2>
          </div>
          <div class="gallery-controls">
            <button class="button" type="button" aria-label="Previous photo" @click="showPreviousPhoto">
              ‹ previous
            </button>
            <button class="button" type="button" aria-label="Next photo" @click="showNextPhoto">
              next ›
            </button>
          </div>
          <div class="gallery-controls gallery-downloads">
            <a
              class="button button--marker"
              :href="downloadAllUrl"
              :download="`${gallery.session.code || 'street-gallery'}-photos.zip`"
            >
              Download all
            </a>
            <a
              class="button"
              :href="downloadUrl(activePreviewEntry.photo.image?.id)"
              :download="activePreviewEntry.photo.image?.downloadFilename || activePreviewEntry.photo.title || undefined"
            >
              Download photo
            </a>
          </div>
        </div>

        <div class="gallery-strip" role="group" aria-label="Choose photo">
          <button
            v-for="(entry, index) in downloadablePhotos"
            :key="entry.linkId"
            class="gallery-thumb"
            type="button"
            :aria-label="`Preview ${entry.photo.title}`"
            :aria-pressed="index === activePreviewIndex ? 'true' : 'false'"
            @click="setPreviewIndex(index)"
          >
            <img
              :src="entry.photo.image?.previewUrl || entry.photo.image?.url || undefined"
              :srcset="entry.photo.image?.previewSrcset || undefined"
              sizes="88px"
              :alt="entry.photo.image?.alt || entry.photo.title"
              width="88"
              height="88"
              loading="lazy"
              decoding="async"
            >
          </button>
        </div>
      </section>

      <p
        class="gallery-message"
        :class="{ 'is-error': consentError }"
        aria-live="polite"
      >
        {{ consentError || consentMessage }}
      </p>

      <ul class="gallery-grid">
        <li
          v-for="(entry, index) in gallery.photos"
          :key="entry.linkId"
          class="gallery-item"
        >
          <button
            v-if="entry.photo.image"
            class="gallery-item-photo"
            type="button"
            :aria-label="`Show ${entry.photo.title} in the preview`"
            @click="openInPreview(entry.linkId)"
          >
            <PhotoAsset
              :src="entry.photo.image.url"
              :srcset="entry.photo.image.srcset"
              sizes="(min-width: 72rem) 24rem, (min-width: 48rem) 45vw, 92vw"
              :blur-preview="entry.photo.image.previewUrl"
              :alt="entry.photo.image.alt || entry.photo.title"
              :aspect-ratio="aspectRatio(entry.photo.image)"
            />
          </button>
          <div class="gallery-item-copy">
            <p class="caption">
              fr. {{ frameNumber(index) }}<template v-if="entry.photo.takenAt"> — {{ formatTakenAt(entry.photo.takenAt) }}</template>
            </p>
            <h2 class="gallery-item-title">{{ entry.photo.title }}</h2>
            <p v-if="entry.photo.description" class="gallery-item-desc">{{ entry.photo.description }}</p>
            <label class="gallery-consent">
              <input
                :checked="entry.consentPublish"
                :disabled="consentBusy[entry.linkId]"
                type="checkbox"
                @change="updatePhotoConsent(entry.linkId, ($event.target as HTMLInputElement).checked)"
              >
              <span>You may publish this photo publicly</span>
            </label>
            <p class="gallery-item-actions">
              <a
                class="button"
                :href="downloadUrl(entry.photo.image?.id)"
                :download="entry.photo.image?.downloadFilename || entry.photo.title || undefined"
              >
                Download
              </a>
            </p>
          </div>
        </li>
      </ul>
    </template>
  </main>
</template>

<style scoped>
  /* No site header on this page (layout: false), so the kit's header clearance is dropped. */
  .gallery {
    padding-top: clamp(1.5rem, 4vw, 2.5rem);
    min-height: 100dvh;
    color-scheme: dark;
  }

  .gallery-top {
    padding-bottom: 0.75rem;
    margin-bottom: clamp(2.5rem, 6vw, 4.5rem);
    border-bottom: 1px solid var(--color-rule);
  }

  .gallery-top .label {
    min-height: 2.75rem;
    display: flex;
    align-items: center;
  }

  .gallery-intro {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 1.5rem clamp(2rem, 5vw, 4.5rem);
    margin-bottom: clamp(3rem, 6vw, 4.5rem);
  }

  .gallery-title {
    flex: 0 1 auto;
  }

  .gallery-intro-text {
    flex: 1 1 22rem;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .gallery-note {
    margin: 0;
    color: var(--color-muted);
  }

  .gallery-state {
    padding-top: 1.5rem;
    border-top: 1px solid var(--color-rule);
  }

  .gallery-heading {
    margin: 0;
    font-weight: 800;
    font-size: clamp(1.5rem, 2.6vw, 2.1rem);
    line-height: 1.05;
    letter-spacing: -0.035em;
    overflow-wrap: anywhere;
  }

  .gallery-state p {
    margin: 0.6rem 0 0;
    color: var(--color-muted);
  }

  /* ── Preview ───────────────────────────────────── */
  .gallery-preview {
    display: grid;
    gap: 1.25rem;
    padding-bottom: clamp(3rem, 6vw, 4.5rem);
  }

  .gallery-preview:focus {
    outline: none;
  }

  .gallery-preview:focus-visible .gallery-stage {
    outline: 2px solid var(--color-marker);
    outline-offset: 3px;
  }

  .gallery-stage {
    height: min(72dvh, 46rem);
    touch-action: pan-y;
  }

  .gallery-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem 2rem;
    padding-top: 1rem;
    border-top: 1px solid var(--color-rule);
  }

  .gallery-bar-copy {
    flex: 1 1 16rem;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .gallery-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  .gallery-strip {
    display: flex;
    gap: 0.5rem;
    overflow-x: auto;
    padding: 0.25rem 0.25rem 0.5rem;
    margin: 0 -0.25rem;
  }

  .gallery-thumb {
    flex: 0 0 auto;
    width: 5.5rem;
    aspect-ratio: 1;
    padding: 0;
    border: 0;
    background: var(--color-rule);
    cursor: pointer;
    opacity: 0.55;
    transition: opacity 0.15s ease;
  }

  .gallery-thumb:hover,
  .gallery-thumb[aria-pressed="true"] {
    opacity: 1;
  }

  .gallery-thumb[aria-pressed="true"] {
    outline: 2px solid var(--color-paper);
    outline-offset: 2px;
  }

  .gallery-thumb:focus-visible {
    outline-color: var(--color-marker);
  }

  .gallery-thumb img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .gallery-message {
    margin: 0 0 1.25rem;
    font-family: var(--font-mono);
    font-size: 0.8125rem;
    color: var(--color-muted);
  }

  .gallery-message:empty {
    margin: 0;
  }

  .gallery-message.is-error {
    color: var(--color-error);
  }

  /* ── Grid ──────────────────────────────────────── */
  .gallery-grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 3rem 1.5rem;
    align-items: start;
  }

  @media (min-width: 48rem) {
    .gallery-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (min-width: 72rem) {
    .gallery-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  .gallery-item {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .gallery-item-photo {
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    cursor: zoom-in;
  }

  .gallery-item-copy {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .gallery-item-copy .caption {
    margin: 0;
  }

  .gallery-item-title {
    margin: 0;
    font-weight: 700;
    font-size: 1.35rem;
    line-height: 1.15;
    letter-spacing: -0.025em;
  }

  .gallery-item-desc {
    margin: 0;
    color: var(--color-muted);
  }

  .gallery-consent {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
    min-height: 2.75rem;
    margin-top: 0.4rem;
    line-height: 1.45;
    cursor: pointer;
  }

  .gallery-consent input {
    flex: none;
    width: 1.25rem;
    height: 1.25rem;
    margin: 0.1rem 0 0;
    accent-color: var(--color-marker);
    cursor: pointer;
  }

  .gallery-consent input:disabled {
    cursor: wait;
  }

  .gallery-item-actions {
    margin: 0;
  }

  @media (max-width: 40rem) {
    .gallery-stage {
      height: min(62dvh, 32rem);
      margin-inline: calc(-1 * clamp(1.25rem, 4vw, 3.5rem));
    }

    .gallery-controls .button {
      flex: 1 1 auto;
    }

    .gallery-thumb {
      width: 4.5rem;
    }
  }
</style>
