<script setup lang="ts">
  import { computed, onMounted, ref } from "vue";

  import type { CmsPhotoset, CmsPhotoSummary } from "~/types/directus";

  const route = useRoute();
  const slug = computed(() => String(route.params.slug || ""));
  const { t } = useI18n();
  const { formatDate, intlLocale } = useLocaleDate();
  const frameCaption = useFrameCaption();

  const cmsLocale = useCmsLocale();
  const { data, error } = await useAsyncData(
    () => `cms-photoset-${slug.value}-${cmsLocale.value}`,
    () => $fetch<{ photoset: CmsPhotoset | null }>(`/api/cms/photosets/${slug.value}`, { query: { locale: cmsLocale.value } })
  );

  // An unknown slug used to render an empty shell with a 200. Serve a real error page instead.
  if (error.value || !data.value?.photoset) {
    const statusCode = error.value?.statusCode && error.value.statusCode !== 404 ? error.value.statusCode : 404;

    throw createError({
      statusCode,
      statusMessage: statusCode === 404 ? t("set.notFound") : t("set.loadFailed"),
      fatal: true,
    });
  }

  const photoset = computed(() => data.value!.photoset!);
  const photos = computed(() => photoset.value.photos);

  useSeoMeta({
    title: computed(() => `${photoset.value.title || t("set.fallbackTitle")} | ${t("set.seoSection")} | veryCrunchy`),
    description: computed(() => photoset.value.description || t("set.seoDescription")),
    ogTitle: computed(() => photoset.value.title || t("set.fallbackTitle")),
    ogDescription: computed(() => photoset.value.description || ""),
    ogImage: computed(() => photoset.value.coverImage?.url || photoset.value.photos?.[0]?.image?.url || ""),
  });

  // ── Dates, pinned to one timezone so server and browser agree ──
  // Directus stores capture times as real UTC timestamps; show them in Amsterdam time
  // (useLocaleDate pins the zone and follows the visitor's language).
  const DAY_OPTIONS: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" };

  function formatDay(value: string | null) {
    return value ? formatDate(value, DAY_OPTIONS) : "";
  }

  function formatTime(value: string | null) {
    return value ? formatDate(value, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "";
  }

  const dateRange = computed(() => {
    const times = photos.value
      .map((photo) => photo.takenAt || photo.publishedAt)
      .filter((value): value is string => Boolean(value))
      .map((value) => new Date(value).getTime())
      .sort((left, right) => left - right);

    const first = times[0];
    const last = times[times.length - 1];

    if (first === undefined || last === undefined) {
      return formatDay(photoset.value.publishedAt);
    }

    // formatRange collapses shared parts: "10–13 April 2026", or one date when both fall on the same day.
    // useLocaleDate has no range helper, so build the same formatter for the active locale here.
    return new Intl.DateTimeFormat(intlLocale.value, { ...DAY_OPTIONS, timeZone: "Europe/Amsterdam" }).formatRange(
      new Date(first),
      new Date(last)
    );
  });

  function city(photo: CmsPhotoSummary) {
    return photo.locationMeta?.city || photo.location?.split(",")[0]?.trim() || "";
  }

  const places = computed(() => {
    const unique = Array.from(new Set(photos.value.map(city).filter(Boolean)));
    return unique.length > 3 ? t("photos.andMore", { places: unique.slice(0, 3).join(", ") }) : unique.join(", ");
  });

  const metaLine = computed(() => {
    const count = photos.value.length;

    return [t("photos.photoCount", count), places.value, dateRange.value]
      .filter(Boolean)
      .join(" · ")
      .toLowerCase();
  });

  // ── Contact-sheet layout ──
  // Frames keep their own aspect ratio. On wide screens each sits on a 12-column sheet:
  // landscapes span 7, portraits 4. Rows are filled in order, a leftover column becomes a gap
  // between frames, and rows with spare room alternate between hugging the left and right edge.
  const COLUMNS = 12;

  function ratioOf(photo: CmsPhotoSummary) {
    const width = photo.image?.width;
    const height = photo.image?.height;
    return width && height ? width / height : 3 / 2;
  }

  function orientationOf(photo: CmsPhotoSummary) {
    const ratio = ratioOf(photo);
    if (ratio > 1.1) return "landscape";
    if (ratio < 0.9) return "portrait";
    return "square";
  }

  const SPANS = { landscape: 7, square: 5, portrait: 4 } as const;

  const frames = computed(() => {
    const items = photos.value.map((photo, index) => {
      const orientation = orientationOf(photo);
      return {
        photo,
        index,
        orientation,
        span: SPANS[orientation],
        aspectRatio: photo.image?.width && photo.image?.height ? `${photo.image.width} / ${photo.image.height}` : "3 / 2",
        motionReady: photo.hasMotion && photo.motionFrames.some((frame) => frame.image),
        column: 1,
        row: 1,
        offset: false,
      };
    });

    const rows: (typeof items)[] = [];
    let current: typeof items = [];
    let used = 0;

    for (const item of items) {
      if (current.length && used + item.span > COLUMNS) {
        rows.push(current);
        current = [];
        used = 0;
      }
      used += item.span;
      current.push(item);
    }
    if (current.length) rows.push(current);

    rows.forEach((row, rowIndex) => {
      const total = row.reduce((sum, item) => sum + item.span, 0);
      const leftover = COLUMNS - total;
      const gap = row.length > 1 && leftover >= row.length - 1 ? 1 : 0;
      const spare = leftover - gap * (row.length - 1);
      let column = 1 + (rowIndex % 2 === 1 ? spare : 0);

      row.forEach((item, position) => {
        item.column = column;
        item.row = rowIndex + 1;
        item.offset = position > 0;
        column += item.span + gap;
      });
    });

    return items;
  });

  function frameSizes(orientation: string) {
    if (orientation === "landscape") return "(min-width: 77.5rem) 42rem, (min-width: 48rem) 56vw, 100vw";
    if (orientation === "square") return "(min-width: 77.5rem) 31rem, (min-width: 48rem) 40vw, 86vw";
    return "(min-width: 77.5rem) 24rem, (min-width: 48rem) 32vw, 78vw";
  }

  const frameNumber = (index: number) => String(index + 1).padStart(2, "0");
  const photoHref = (photo: CmsPhotoSummary) => `/photos/${photo.id}?from=${photoset.value.slug}`;

  // ── Viewer: one modal for the whole roll, so arrow keys step through the frames ──
  const viewerOpen = ref(false);
  const viewerIndex = ref(0);
  const viewerMode = ref<"still" | "motion">("still");

  const viewerGallery = computed(() =>
    photos.value.map((photo) => ({
      key: String(photo.id),
      label: photo.title || null,
      description: photo.description,
      image: photo.image,
      imageWatermarked: photo.imageWatermarked,
      href: photoHref(photo),
      motionFrames: photo.motionFrames,
    }))
  );

  function openViewer(index: number, mode: "still" | "motion" = "still") {
    viewerIndex.value = index;
    viewerMode.value = mode;
    viewerOpen.value = true;
  }

  // Motion frames play on hover, unless the visitor asked for less motion.
  const reduceMotion = ref(true);
  onMounted(() => {
    reduceMotion.value = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
</script>

<template>
  <main
    class="page photoset"
    data-directus-collection="photosets"
    :data-directus-item="photoset.id"
  >
    <header class="roll-head">
      <p class="label roll-crumb"><NuxtLink to="/photos">{{ t("set.crumbPhotos") }}</NuxtLink> / {{ t("set.crumbSets") }}</p>
      <h1 class="page-title" data-directus-field="title">{{ photoset.title }}</h1>
      <p class="section-meta roll-meta">{{ metaLine }}</p>
      <p v-if="photoset.description" class="prose roll-description" data-directus-field="description">
        {{ photoset.description }}
      </p>
    </header>

    <ol v-if="frames.length" class="sheet" data-directus-field="photos">
      <li
        v-for="frame in frames"
        :key="frame.photo.id"
        class="frame"
        :class="[
          `frame--${frame.orientation}`,
          { 'frame--offset': frame.offset, 'frame--end': frame.index % 2 === 1 },
        ]"
        :style="{ '--col': frame.column, '--span': frame.span, '--row': frame.row }"
      >
        <figure class="frame-figure">
          <button
            type="button"
            class="frame-open"
            :style="{ aspectRatio: frame.aspectRatio }"
            :aria-label="t('photos.openInViewer', { title: frame.photo.title || frameCaption(frameNumber(frame.index)) })"
            data-cursor="photo"
            @click="openViewer(frame.index)"
          >
            <MotionPhotoPlayer
              v-if="frame.motionReady && frame.photo.image"
              :final-image="frame.photo.image"
              :motion-frames="frame.photo.motionFrames"
              :alt="frame.photo.image.alt || frame.photo.title"
              :autoplay="false"
              :play-on-hover="!reduceMotion"
              :show-overlay-controls="false"
              fit="cover"
              source-kind="full"
            />
            <PhotoAsset
              v-else-if="frame.photo.image"
              :src="frame.photo.image.url"
              :srcset="frame.photo.image.srcset"
              :sizes="frameSizes(frame.orientation)"
              :fallback-src="frame.photo.image.fallbackUrl"
              :alt="frame.photo.image.alt || frame.photo.title"
              :aspect-ratio="frame.aspectRatio"
              :loading="frame.index < 2 ? 'eager' : 'lazy'"
              :fetchpriority="frame.index === 0 ? 'high' : 'auto'"
            />
          </button>

          <figcaption class="caption frame-caption">
            <NuxtLink :to="photoHref(frame.photo)" class="frame-link">
              {{ frameCaption(frameNumber(frame.index), frame.photo.title) }}
            </NuxtLink>
            <span v-if="frame.photo.takenAt" class="frame-time">{{ formatTime(frame.photo.takenAt) }}</span>
            <button
              v-if="frame.motionReady"
              type="button"
              class="frame-motion"
              @click="openViewer(frame.index, 'motion')"
            >
              {{ t("photos.playMotion", { count: frame.photo.motionFrameCount }) }}
            </button>
          </figcaption>
        </figure>
      </li>
    </ol>

    <p v-else class="section-meta">{{ t("set.empty") }}</p>

    <footer class="roll-end">
      <hr class="rule" />
      <p class="label roll-end-meta">
        <template v-if="photoset.tags.length">{{ t("set.tagged", { tags: photoset.tags.join(", ") }) }} · </template>
        <i18n-t keypath="set.published" scope="global">
          <template #date><span data-directus-field="published_at">{{ formatDay(photoset.publishedAt).toLowerCase() || t("photos.undated") }}</span></template>
        </i18n-t>
      </p>
      <i18n-t keypath="set.end" tag="p" class="roll-end-text" scope="global">
        <template #link><NuxtLink to="/photos">{{ t("photos.allPhotos") }}</NuxtLink></template>
      </i18n-t>
    </footer>

    <ClientOnly>
      <PhotoViewerModal
        v-model:open="viewerOpen"
        :gallery="viewerGallery"
        :initial-index="viewerIndex"
        :initial-mode="viewerMode"
      />
    </ClientOnly>
  </main>
</template>

<style scoped>
  /* ── Head ──────────────────────────────────────── */
  .roll-head {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    padding-bottom: clamp(3rem, 6vw, 5rem);
  }

  .roll-crumb a {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
  }

  .roll-crumb {
    margin-bottom: -0.5rem;
  }

  .roll-meta {
    margin-top: 0.5rem;
  }

  .roll-description {
    margin: 0;
  }

  /* ── Contact sheet ─────────────────────────────── */
  .sheet {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 2.5rem;
  }

  .frame-figure {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .frame-open {
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: zoom-in;
  }

  .frame-open :deep(.photo-asset),
  .frame-open :deep(.motion-photo-player) {
    width: 100%;
    height: 100%;
  }

  /* Phones: one column, every frame full width. */

  .frame-caption {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.9rem;
  }

  .frame-link,
  .frame-motion {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    color: var(--color-muted);
    text-decoration: none;
  }

  .frame-link {
    flex: 1 1 auto;
    min-width: 0;
  }

  .frame-link:hover,
  .frame-motion:hover {
    color: var(--color-paper);
  }

  .frame-time {
    color: var(--color-faint);
  }

  .frame-motion {
    padding: 0;
    border: 0;
    background: transparent;
    font: inherit;
    text-transform: inherit;
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.2em;
    cursor: pointer;
  }

  .frame-motion:hover {
    text-decoration-color: var(--color-marker);
  }

  @media (min-width: 48rem) {
    .sheet {
      grid-template-columns: repeat(12, minmax(0, 1fr));
      gap: clamp(2.5rem, 5vw, 4.5rem) 1.5rem;
      align-items: start;
    }

    .frame {
      grid-column: var(--col) / span var(--span);
      grid-row: var(--row);
    }

    .frame--portrait,
    .frame--square {
      width: auto;
    }

    .frame--portrait.frame--end,
    .frame--square.frame--end {
      justify-self: stretch;
    }

    /* The second and third frame in a row drop a little, like prints laid on a table. */
    .frame--offset {
      margin-top: clamp(2rem, 7vw, 6rem);
    }
  }

  /* ── End of roll ───────────────────────────────── */
  .roll-end {
    margin-top: clamp(4rem, 8vw, 6.5rem);
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .roll-end-meta {
    padding-top: 0.25rem;
  }

  .roll-end-text {
    margin: 0;
    max-width: 40ch;
    font-size: clamp(1.25rem, 2vw, 1.6rem);
    font-weight: 500;
    line-height: 1.3;
    letter-spacing: -0.01em;
  }
</style>
