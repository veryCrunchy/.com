<script setup lang="ts">
  import { computed } from "vue";

  import type { CmsPhotoSummary } from "~/types/directus";
  import { DEFAULT_CMS_SITE_SETTINGS } from "~/types/directus";

  const { t } = useI18n();
  const { formatDate } = useLocaleDate();
  const frameCaption = useFrameCaption();

  const cmsLocale = useCmsLocale();
  const { data: shell } = await useCmsShell();
  const { data, pending: photosPending, error: photosError } = await useAsyncData(
    () => `cms-photos-${cmsLocale.value}`,
    () => $fetch("/api/cms/photos", { query: { locale: cmsLocale.value } }),
    {
      lazy: true,
      default: () => ({
        photos: [],
      }),
    }
  );
  useLoadFailure(photosError, t("photos.loadFailed"));

  const { data: setsData, pending: setsPending } = await useAsyncData(
    () => `cms-photosets-${cmsLocale.value}`,
    () => $fetch("/api/cms/photosets", { query: { locale: cmsLocale.value } }),
    {
      lazy: true,
      default: () => ({ photosets: [] }),
    }
  );
  const { data: timelinesData, pending: timelinesPending } = await useAsyncData(
    () => `cms-timelines-${cmsLocale.value}`,
    () => $fetch("/api/cms/timelines", { query: { locale: cmsLocale.value } }),
    {
      lazy: true,
      default: () => ({ timelines: [] }),
    }
  );

  const site = computed(() => shell.value?.site || DEFAULT_CMS_SITE_SETTINGS);
  const photos = computed(() => data.value.photos);
  const photosets = computed(() => setsData.value.photosets);
  const timelines = computed(() => timelinesData.value.timelines);
  const config = useRuntimeConfig();
  const showIngestStudio = computed(() => config.public.env === "development");
  const isArchiveLoading = computed(
    () => (photosPending.value || setsPending.value || timelinesPending.value) && !photos.value.length && !photosets.value.length && !timelines.value.length
  );
  const photoCount = computed(() => photos.value.length);
  const setCount = computed(() => photosets.value.length);
  const timelineCount = computed(() => timelines.value.length);

  useSeoMeta({
    title: computed(() => `${t("nav.photos")} | ${site.value.siteName}`),
    description: computed(() => site.value.siteDescription),
  });

  // ─── Dates ───────────────────────────────────────────────────────────────
  // Directus stores capture times as real UTC timestamps, so every date shows in Amsterdam time,
  // pinned so server and browser render the same thing. Grouping keys stay locale-independent
  // (yyyy-mm-dd); only the labels follow the visitor's language.
  const keyFormat = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Europe/Amsterdam",
  });
  const yearFormat = new Intl.DateTimeFormat("en-CA", { year: "numeric", timeZone: "Europe/Amsterdam" });

  function captureMoment(photo: CmsPhotoSummary): Date | null {
    if (photo.takenAt) return new Date(photo.takenAt);
    if (photo.publishedAt) return new Date(photo.publishedAt);
    return null;
  }

  function city(photo: CmsPhotoSummary) {
    return photo.locationMeta?.city || photo.location?.split(",")[0]?.trim() || "";
  }


  // ─── Rolls: one per shooting day, newest first ────────────────────────────
  type Roll = {
    key: string;
    sortTime: number;
    title: string;
    meta: string;
    photos: CmsPhotoSummary[];
  };

  const rolls = computed<Roll[]>(() => {
    const groups = new Map<string, { moment: Date | null; photos: CmsPhotoSummary[] }>();

    for (const photo of photos.value) {
      const moment = captureMoment(photo);
      // en-CA gives yyyy-mm-dd, so keys sort as dates.
      const key = moment ? keyFormat.format(moment) : "undated";
      const group = groups.get(key) || { moment, photos: [] };
      group.photos.push(photo);
      groups.set(key, group);
    }

    const currentYear = yearFormat.format(new Date());

    return [...groups.entries()]
      .map(([key, group]) => {
        const moment = group.moment;
        const place = group.photos.map(city).find(Boolean) || "";
        const sameYear = moment ? yearFormat.format(moment) === currentYear : false;
        const title = moment
          ? formatDate(moment, sameYear ? { day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" }).toLowerCase()
          : t("photos.undated");
        const when = moment ? formatDate(moment, { month: "long", year: "numeric" }) : "";
        const meta = [[place, when].filter(Boolean).join(", "), t("photos.frameCount", group.photos.length)]
          .filter(Boolean)
          .join(" — ")
          .toLowerCase();

        return {
          key,
          sortTime: moment ? moment.getTime() : -Infinity,
          title: place ? `${place.toLowerCase()}, ${title}` : title,
          meta,
          photos: group.photos,
        };
      })
      .sort((left, right) => right.sortTime - left.sortTime);
  });

  const latestRoll = computed(() => rolls.value[0] ?? null);
  /** The first five frames of the newest roll are laid out like prints, the rest as a sheet. */
  const latestSpread = computed(() => latestRoll.value?.photos.slice(0, 5) ?? []);
  const latestRest = computed(() => latestRoll.value?.photos.slice(5) ?? []);
  const earlierRolls = computed(() => rolls.value.slice(1));

  /** Sets and timelines share one dotted-leader index. */
  const series = computed(() => [
    ...photosets.value.map((set) => ({
      key: `set-${set.id}`,
      to: `/photosets/${set.slug}`,
      title: set.title,
      kind: t("photos.seriesSet", { count: t("photos.photoCount", set.photoCount) }),
      description: set.description,
    })),
    ...timelines.value.map((timeline) => ({
      key: `timeline-${timeline.id}`,
      to: `/timelines/${timeline.slug}`,
      title: timeline.title,
      kind: t("photos.seriesTimeline", { count: t("photos.stepCount", timeline.photoCount) }),
      description: timeline.description || timeline.story,
    })),
  ]);
  const seriesPending = computed(() => (setsPending.value || timelinesPending.value) && !series.value.length);
  const seriesTitle = computed(() =>
    t(timelineCount.value && setCount.value ? "photos.seriesTitle.both" : timelineCount.value ? "photos.seriesTitle.timelines" : "photos.seriesTitle.sets")
  );

  function ratio(photo: CmsPhotoSummary) {
    const { width, height } = photo.image ?? {};
    return width && height ? `${width} / ${height}` : "4 / 5";
  }

  const frameNumber = (index: number) => String(index).padStart(2, "0");
</script>

<template>
  <main class="page">
    <header class="photos-head">
      <h1 class="page-title">{{ t("nav.photos") }}</h1>
      <p class="page-lede photos-lede">
        {{ t("photos.lede") }}
      </p>
      <p class="section-meta photos-meta">
        <template v-if="isArchiveLoading">{{ t("photos.loadingArchive") }}</template>
        <template v-else>
          {{ t("photos.summary", { photos: t("photos.photoCount", photoCount), rolls: t("photos.rollCount", rolls.length) }) }}<template v-if="setCount"> · {{ t("photos.setCount", setCount) }}</template><template v-if="timelineCount"> · {{ t("photos.timelineCount", timelineCount) }}</template>
        </template>
        — <NuxtLink to="/photos/timeline">{{ t("photos.everythingByDay") }}</NuxtLink>
        <template v-if="showIngestStudio"> · <NuxtLink to="/photos/upload">{{ t("photos.ingestStudio") }}</NuxtLink></template>
      </p>
    </header>

    <p v-if="!photos.length && isArchiveLoading" class="section section-meta" aria-live="polite">{{ t("photos.loadingArchive") }}</p>
    <p v-else-if="!photos.length" class="section section-meta">{{ t("photos.empty") }}</p>

    <!-- Newest roll: one big print and four smaller ones staggered beside it, like the home page. -->
    <section v-if="latestRoll" class="section roll-section" aria-labelledby="latest-roll-title">
      <div class="section-head">
        <h2 id="latest-roll-title" class="section-title">{{ t("photos.latestRoll") }}</h2>
        <p class="section-meta">{{ latestRoll.meta }}</p>
      </div>

      <ol class="roll">
        <li v-for="(photo, index) in latestSpread" :key="photo.id" class="roll-frame">
          <NuxtLink :to="`/photos/${photo.id}`" class="frame-link" data-cursor="photo">
            <PhotoAsset
              v-if="photo.image"
              :src="photo.image.url"
              :srcset="photo.image.srcset"
              :fallback-src="photo.image.fallbackUrl"
              :blur-preview="photo.image.previewUrl"
              :sizes="index === 0 ? '(min-width: 48rem) 36rem, 92vw' : '(min-width: 64rem) 20rem, (min-width: 48rem) 25vw, 46vw'"
              :alt="photo.image.alt || photo.title"
              :aspect-ratio="ratio(photo)"
              :loading="index < 3 ? 'eager' : 'lazy'"
              :fetchpriority="index === 0 ? 'high' : 'auto'"
            />
            <span class="caption">{{ frameCaption(frameNumber(index + 1), photo.title) }}<template v-if="photo.hasMotion"> · {{ t("photos.moves") }}</template></span>
          </NuxtLink>
        </li>
      </ol>

      <ol v-if="latestRest.length" class="sheet sheet--loose">
        <li v-for="(photo, index) in latestRest" :key="photo.id">
          <NuxtLink :to="`/photos/${photo.id}`" class="frame-link" data-cursor="photo">
            <PhotoAsset
              v-if="photo.image"
              :src="photo.image.url"
              :srcset="photo.image.srcset"
              :fallback-src="photo.image.fallbackUrl"
              :blur-preview="photo.image.previewUrl"
              sizes="(min-width: 72rem) 18rem, (min-width: 48rem) 30vw, 46vw"
              :alt="photo.image.alt || photo.title"
              :aspect-ratio="ratio(photo)"
            />
            <span class="caption">{{ frameCaption(frameNumber(index + 6), photo.title) }}<template v-if="photo.hasMotion"> · {{ t("photos.moves") }}</template></span>
          </NuxtLink>
        </li>
      </ol>
    </section>

    <section v-if="seriesPending || series.length" class="section" aria-labelledby="series-title">
      <h2 id="series-title" class="section-title">{{ seriesTitle }}</h2>
      <p v-if="seriesPending" class="section-meta">{{ t("photos.loadingSets") }}</p>
      <ul v-else class="index">
        <li v-for="item in series" :key="item.key" class="index-row">
          <NuxtLink :to="item.to" class="index-link">
            <span class="index-title">{{ item.title }}</span>
            <span class="index-leader" aria-hidden="true" />
            <span class="index-kind">{{ item.kind }}</span>
          </NuxtLink>
          <p v-if="item.description" class="index-desc series-desc">{{ item.description }}</p>
        </li>
      </ul>
    </section>

    <!-- Older rolls as tighter contact sheets, so the page stays readable as rolls pile up. -->
    <section
      v-for="roll in earlierRolls"
      :key="roll.key"
      class="section roll-section roll-section--earlier"
      :aria-labelledby="`roll-${roll.key}`"
    >
      <div class="section-head">
        <h2 :id="`roll-${roll.key}`" class="section-title roll-title">{{ roll.title }}</h2>
        <p class="section-meta">{{ roll.meta }}</p>
      </div>

      <ol class="sheet">
        <li v-for="(photo, index) in roll.photos" :key="photo.id">
          <NuxtLink :to="`/photos/${photo.id}`" class="frame-link" data-cursor="photo">
            <PhotoAsset
              v-if="photo.image"
              :src="photo.image.url"
              :srcset="photo.image.srcset"
              :fallback-src="photo.image.fallbackUrl"
              :blur-preview="photo.image.previewUrl"
              sizes="(min-width: 72rem) 12rem, (min-width: 48rem) 22vw, 30vw"
              :alt="photo.image.alt || photo.title"
              :aspect-ratio="ratio(photo)"
            />
            <span class="caption">{{ frameCaption(frameNumber(index + 1), photo.title) }}<template v-if="photo.hasMotion"> · {{ t("photos.moves") }}</template></span>
          </NuxtLink>
        </li>
      </ol>
    </section>
  </main>
</template>

<style scoped>
  .photos-head {
    display: grid;
    gap: 1.75rem;
    padding-bottom: clamp(4rem, 8vw, 6.5rem);
  }

  .photos-lede {
    max-width: 34ch;
  }

  .photos-meta a {
    display: inline-block;
    padding-block: 0.6rem;
  }

  .series-desc {
    display: -webkit-box;
    line-clamp: 2;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  /* Hairline between rolls. */
  .roll-section--earlier {
    padding-top: clamp(2.5rem, 5vw, 4rem);
    border-top: 1px solid var(--color-rule);
  }

  .roll-title {
    font-size: clamp(2rem, 4vw, 3.5rem);
  }

  .frame-link {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    color: var(--color-paper);
    text-decoration: none;
  }

  .frame-link .caption {
    overflow-wrap: anywhere;
  }

  .frame-link:hover .caption {
    color: var(--color-paper);
  }

  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  /* ── Latest roll: same composition as .roll on the home page ── */
  .roll {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 2rem 1rem;
  }

  .roll-frame:nth-child(1) {
    grid-column: 1 / -1;
  }

  @media (min-width: 48rem) {
    .roll {
      grid-template-columns: repeat(12, minmax(0, 1fr));
      gap: 2.5rem 1.5rem;
      align-items: start;
    }

    .roll-frame:nth-child(1) { grid-column: 1 / 7; grid-row: 1 / 3; }
    .roll-frame:nth-child(2) { grid-column: 8 / 11; grid-row: 1; }
    .roll-frame:nth-child(3) { grid-column: 11 / 13; grid-row: 1; margin-top: clamp(3rem, 8vw, 7rem); }
    .roll-frame:nth-child(4) { grid-column: 8 / 10; grid-row: 2; }
    .roll-frame:nth-child(5) { grid-column: 10 / 13; grid-row: 2; margin-top: clamp(1rem, 3vw, 2.5rem); }
  }

  /* ── Contact sheets: one column width and gap for every frame, each at its
     own aspect ratio, bottoms aligned so a row's captions share a line. ── */
  .sheet {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.75rem 0.75rem;
    align-items: end;
  }

  .sheet--loose {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 2rem 1rem;
    margin-top: clamp(3rem, 6vw, 5rem);
  }

  @media (min-width: 48rem) {
    .sheet {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 2rem 1rem;
    }

    .sheet--loose {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 2.5rem 1.5rem;
    }
  }

  @media (min-width: 72rem) {
    .sheet {
      grid-template-columns: repeat(6, minmax(0, 1fr));
    }

    .sheet--loose {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
</style>
