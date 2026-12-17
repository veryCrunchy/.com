<script setup lang="ts">
  import { computed, onMounted, ref } from "vue";

  import type { CmsPhotoSummary, CmsTimeline, CmsTimelineEntry } from "~/types/directus";

  const route = useRoute();
  const slug = computed(() => String(route.params.slug || ""));
  const { t } = useI18n();
  const { formatDate, intlLocale } = useLocaleDate();
  const frameCaption = useFrameCaption();

  const cmsLocale = useCmsLocale();
  const { data, error } = await useAsyncData(
    () => `cms-timeline-${slug.value}-${cmsLocale.value}`,
    () => $fetch<{ timeline: CmsTimeline | null }>(`/api/cms/timelines/${slug.value}`, { query: { locale: cmsLocale.value } })
  );

  // An unknown slug used to render an empty shell with a 200. Serve a real error page instead.
  if (error.value || !data.value?.timeline) {
    const statusCode = error.value?.statusCode && error.value.statusCode !== 404 ? error.value.statusCode : 404;

    throw createError({
      statusCode,
      statusMessage: statusCode === 404 ? t("timeline.notFound") : t("timeline.loadFailed"),
      fatal: true,
    });
  }

  const timeline = computed(() => data.value!.timeline!);

  useSeoMeta({
    title: computed(() => `${timeline.value.title || t("timeline.fallbackTitle")} | veryCrunchy`),
    description: computed(() => timeline.value.description || timeline.value.story || t("timeline.seoDescription")),
  });

  // ── Dates, pinned to one timezone so server and browser agree ──
  // Directus stores capture times as real UTC timestamps; show them in Amsterdam time.
  // Labels go through useLocaleDate so they follow the visitor's language; the day key stays
  // locale-independent.
  const TIME_ZONE = "Europe/Amsterdam";
  const DAY_OPTIONS: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" };
  const dayKeyFormat = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: TIME_ZONE,
  });

  const shotTimes = computed(() =>
    timeline.value.entries
      .map((entry) => entry.photo?.takenAt)
      .filter((value): value is string => Boolean(value))
      .map((value) => new Date(value))
  );

  // When every step happened on one day, a step label only needs the time.
  const singleDay = computed(() => new Set(shotTimes.value.map((date) => dayKeyFormat.format(date))).size <= 1);

  const dateRange = computed(() => {
    const sorted = [...shotTimes.value].sort((left, right) => left.getTime() - right.getTime());
    const first = sorted[0];
    const last = sorted[sorted.length - 1];

    if (!first || !last) {
      return timeline.value.publishedAt ? formatDate(timeline.value.publishedAt, DAY_OPTIONS) : "";
    }

    // useLocaleDate has no range helper, so build the same formatter for the active locale here.
    return new Intl.DateTimeFormat(intlLocale.value, { ...DAY_OPTIONS, timeZone: TIME_ZONE }).formatRange(first, last);
  });

  function city(photo: CmsPhotoSummary | null) {
    return photo?.locationMeta?.city || photo?.location?.split(",")[0]?.trim() || "";
  }

  const places = computed(() => {
    const unique = Array.from(new Set(timeline.value.entries.map((entry) => city(entry.photo)).filter(Boolean)));
    return unique.length > 3 ? t("photos.andMore", { places: unique.slice(0, 3).join(", ") }) : unique.join(", ");
  });

  const metaLine = computed(() => {
    const count = timeline.value.entries.length;

    return [t("photos.stepCount", count), places.value, dateRange.value]
      .filter(Boolean)
      .join(" · ")
      .toLowerCase();
  });

  // ── Steps, grouped into chapters ──
  // A chapter title starts a new chapter; untitled steps belong to the one before them.
  // Without any chapter titles, every step is its own chapter.
  type Step = {
    entry: CmsTimelineEntry;
    photo: CmsPhotoSummary | null;
    index: number;
    viewerIndex: number;
    label: string;
    text: string;
    portrait: boolean;
    aspectRatio: string;
    motionReady: boolean;
  };

  function stepLabel(index: number, photo: CmsPhotoSummary | null) {
    const number = t("timeline.step", { number: String(index + 1).padStart(2, "0") });
    const takenAt = photo?.takenAt ? new Date(photo.takenAt) : null;

    if (!takenAt) return number;

    const time = formatDate(takenAt, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    return singleDay.value
      ? `${number} · ${time}`
      : `${number} · ${formatDate(takenAt, { day: "numeric", month: "short" }).toLowerCase()}, ${time}`;
  }

  const steps = computed<Step[]>(() => {
    let viewerIndex = 0;

    return timeline.value.entries.map((entry, index) => {
      const photo = entry.photo;
      const width = photo?.image?.width;
      const height = photo?.image?.height;

      return {
        entry,
        photo,
        index,
        viewerIndex: photo?.image ? viewerIndex++ : -1,
        label: stepLabel(index, photo),
        text: entry.storyText || photo?.description || "",
        portrait: Boolean(width && height && height > width * 1.1),
        aspectRatio: width && height ? `${width} / ${height}` : "3 / 2",
        motionReady: Boolean(photo?.hasMotion && photo.motionFrames.some((frame) => frame.image)),
      };
    });
  });

  const hasChapterTitles = computed(() => steps.value.some((step) => step.entry.chapterTitle));

  const chapters = computed(() => {
    const groups: { key: string; title: string | null; steps: Step[] }[] = [];

    for (const step of steps.value) {
      const startsChapter = !hasChapterTitles.value || Boolean(step.entry.chapterTitle) || !groups.length;

      if (startsChapter) {
        groups.push({ key: `chapter-${step.entry.id}`, title: step.entry.chapterTitle, steps: [step] });
      } else {
        groups[groups.length - 1]!.steps.push(step);
      }
    }

    return groups;
  });

  function photoSizes(portrait: boolean) {
    return portrait
      ? "(min-width: 77.5rem) 26rem, (min-width: 56rem) 36vw, 82vw"
      : "(min-width: 77.5rem) 44rem, (min-width: 56rem) 58vw, 100vw";
  }

  // ── Viewer: one modal for the whole story, arrow keys step through it ──
  const viewerOpen = ref(false);
  const viewerIndex = ref(0);
  const viewerMode = ref<"still" | "motion">("still");

  const viewerGallery = computed(() =>
    steps.value
      .filter((step) => step.photo?.image)
      .map((step) => ({
        key: String(step.entry.id),
        label: step.photo!.title,
        description: step.text || null,
        image: step.photo!.image,
        motionFrames: step.photo!.motionFrames,
      }))
  );

  function openViewer(index: number, mode: "still" | "motion" = "still") {
    if (index < 0) return;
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
  <main class="page story">
    <header class="story-head">
      <p class="label story-crumb"><NuxtLink to="/timelines">{{ t("timeline.crumb") }}</NuxtLink></p>
      <h1 class="page-title">{{ timeline.title }}</h1>
      <p class="section-meta story-meta">{{ metaLine }}</p>
      <p v-if="timeline.description" class="page-lede">{{ timeline.description }}</p>
      <div v-if="timeline.story" class="prose story-intro">{{ timeline.story }}</div>
    </header>

    <div v-if="chapters.length" class="chapters">
      <section v-for="chapter in chapters" :key="chapter.key" class="chapter">
        <hr class="rule" />

        <article
          v-for="step in chapter.steps"
          :key="step.entry.id"
          class="step"
          :class="{ 'step--flip': step.index % 2 === 1, 'step--portrait': step.portrait }"
        >
          <figure v-if="step.photo" class="step-figure">
            <button
              v-if="step.photo.image"
              type="button"
              class="step-open"
              :style="{ aspectRatio: step.aspectRatio }"
              :aria-label="t('photos.openInViewer', { title: step.photo.title })"
              data-cursor="photo"
              @click="openViewer(step.viewerIndex)"
            >
              <MotionPhotoPlayer
                v-if="step.motionReady"
                :final-image="step.photo.image"
                :motion-frames="step.photo.motionFrames"
                :alt="step.photo.image.alt || step.photo.title"
                :autoplay="false"
                :play-on-hover="!reduceMotion"
                :show-overlay-controls="false"
                fit="cover"
                source-kind="full"
              />
              <PhotoAsset
                v-else
                :src="step.photo.image.url"
                :srcset="step.photo.image.srcset"
                :sizes="photoSizes(step.portrait)"
                :fallback-src="step.photo.image.fallbackUrl"
                :alt="step.photo.image.alt || step.photo.title"
                :aspect-ratio="step.aspectRatio"
                :loading="step.index === 0 ? 'eager' : 'lazy'"
                :fetchpriority="step.index === 0 ? 'high' : 'auto'"
              />
            </button>

            <figcaption class="caption step-caption">
              <NuxtLink :to="`/photos/${step.photo.id}`" class="step-link">
                {{ frameCaption(String(step.index + 1).padStart(2, "0"), step.photo.title) }}
              </NuxtLink>
              <button
                v-if="step.motionReady"
                type="button"
                class="step-motion"
                @click="openViewer(step.viewerIndex, 'motion')"
              >
                {{ t("photos.playMotion", { count: step.photo.motionFrameCount }) }}
              </button>
            </figcaption>
          </figure>

          <div class="step-copy">
            <p class="label">{{ step.label }}</p>
            <h2 v-if="step.entry.chapterTitle" class="step-chapter">{{ step.entry.chapterTitle }}</h2>
            <p v-if="step.text" class="prose step-text">{{ step.text }}</p>
          </div>
        </article>
      </section>

      <hr class="rule" />
    </div>

    <p v-else class="section-meta">{{ t("timeline.empty") }}</p>

    <i18n-t keypath="timeline.end" tag="p" class="story-end" scope="global">
      <template #timelines><NuxtLink to="/timelines">{{ t("timeline.timelinesLink") }}</NuxtLink></template>
      <template #photos><NuxtLink to="/photos">{{ t("photos.allPhotos") }}</NuxtLink></template>
    </i18n-t>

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
  .story-head {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    padding-bottom: clamp(3rem, 6vw, 5rem);
  }

  .story-crumb {
    margin-bottom: -0.5rem;
  }

  .story-crumb a {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
  }

  .story-meta {
    margin-top: 0.5rem;
  }

  .story-intro {
    margin: 0.5rem 0 0;
    white-space: pre-line;
  }

  /* ── Chapters and steps ────────────────────────── */
  .chapter {
    display: flex;
    flex-direction: column;
    gap: clamp(3rem, 6vw, 5rem);
    padding-bottom: clamp(3rem, 6vw, 5rem);
  }

  .step {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1.5rem;
  }

  .step-figure {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  /* Upright photos sit narrower on phones so the text that follows stays in view. */
  .step--portrait .step-figure {
    width: 82%;
  }

  .step--portrait.step--flip .step-figure {
    justify-self: end;
  }

  .step-open {
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: zoom-in;
  }

  .step-open :deep(.photo-asset),
  .step-open :deep(.motion-photo-player) {
    width: 100%;
    height: 100%;
  }

  .step-caption {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.9rem;
  }

  .step-link,
  .step-motion {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    color: var(--color-muted);
    text-decoration: none;
  }

  .step-link:hover,
  .step-motion:hover {
    color: var(--color-paper);
  }

  .step-motion {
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

  .step-motion:hover {
    text-decoration-color: var(--color-marker);
  }

  .step-copy {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .step-chapter {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 800;
    font-size: clamp(1.75rem, 3.2vw, 2.75rem);
    line-height: 1.02;
    letter-spacing: -0.035em;
  }

  .step-text {
    margin: 0;
    white-space: pre-line;
  }

  /* Wide screens: photo on one side, its text on the other, swapping sides each step. */
  @media (min-width: 56rem) {
    .step {
      grid-template-columns: repeat(12, minmax(0, 1fr));
      column-gap: 1.5rem;
      align-items: start;
    }

    .step-figure {
      grid-column: 1 / span 7;
      grid-row: 1;
    }

    .step-copy {
      grid-column: 9 / -1;
      grid-row: 1;
      padding-top: clamp(1rem, 4vw, 3.5rem);
    }

    .step--portrait .step-figure {
      width: auto;
      grid-column: 2 / span 5;
    }

    .step--portrait .step-copy {
      grid-column: 8 / -1;
    }

    .step--flip .step-figure {
      grid-column: 6 / -1;
    }

    .step--flip .step-copy {
      grid-column: 1 / span 4;
    }

    .step--portrait.step--flip .step-figure {
      grid-column: 7 / span 5;
      justify-self: stretch;
    }

    .step--portrait.step--flip .step-copy {
      grid-column: 1 / span 5;
    }

    .step-copy .prose {
      font-size: 1.125rem;
    }
  }

  .story-end {
    margin: clamp(3rem, 6vw, 5rem) 0 0;
    max-width: 40ch;
    font-size: clamp(1.25rem, 2vw, 1.6rem);
    font-weight: 500;
    line-height: 1.3;
    letter-spacing: -0.01em;
  }
</style>
