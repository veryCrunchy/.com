<script setup lang="ts">
  import { computed } from "vue";

  const cmsLocale = useCmsLocale();
  const { data, pending, error } = await useAsyncData(
    () => `cms-photos-timeline-${cmsLocale.value}`,
    () => $fetch("/api/cms/photos-timeline", { query: { locale: cmsLocale.value } }),
    {
      lazy: true,
      default: () => ({ photos: [] }),
    }
  );

  const { t } = useI18n();
  const { formatDate } = useLocaleDate();
  const frameCaption = useFrameCaption();

  useLoadFailure(error, t("photos.loadFailed"));

  const photos = computed(() => data.value.photos || []);
  type TimelinePhoto = (typeof photos.value)[number];

  // Directus stores capture times as real UTC timestamps, so every date shows in Amsterdam time,
  // pinned so server and browser render the same thing. The day key stays locale-independent
  // (yyyy-mm-dd); only the labels follow the visitor's language.
  const keyFormat = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Europe/Amsterdam",
  });

  function captureMoment(photo: TimelinePhoto): Date | null {
    if (photo.takenAt) return new Date(photo.takenAt);
    if (photo.publishedAt) return new Date(photo.publishedAt);
    return null;
  }

  function city(photo: TimelinePhoto) {
    return photo.locationMeta?.city || photo.location?.split(",")[0]?.trim() || "";
  }

  function formatTime(photo: TimelinePhoto) {
    return photo.takenAt ? formatDate(photo.takenAt, { hour: "2-digit", minute: "2-digit" }) : "";
  }

  const timelineGroups = computed(() => {
    const groups = new Map<
      string,
      {
        key: string;
        label: string;
        place: string;
        items: TimelinePhoto[];
      }
    >();

    for (const photo of photos.value) {
      const moment = captureMoment(photo);
      // en-CA gives yyyy-mm-dd, a sortable key.
      const key = moment ? keyFormat.format(moment) : "undated";
      const label = moment
        ? formatDate(moment, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).toLowerCase()
        : t("photos.undated");
      const group = groups.get(key) || { key, label, place: "", items: [] as TimelinePhoto[] };
      group.items.push(photo);
      group.place ||= city(photo).toLowerCase();
      groups.set(key, group);
    }

    return [...groups.values()];
  });

  const dayCount = computed(() => timelineGroups.value.filter((group) => group.key !== "undated").length);


  const frameNumber = (index: number) => String(index).padStart(2, "0");

  useSeoMeta({
    title: () => `${t("byDay.seoTitle")} | veryCrunchy`,
    description: () => t("byDay.seoDescription"),
  });
</script>

<template>
  <main class="page">
    <header class="timeline-head">
      <h1 class="page-title">{{ t("byDay.title") }}</h1>
      <p class="page-lede">
        {{ t("byDay.lede") }}
      </p>
      <p class="section-meta">
        <template v-if="pending && !photos.length">{{ t("photos.loading") }}</template>
        <template v-else>{{ t("byDay.summary", { photos: t("photos.photoCount", photos.length), days: t("photos.dayCount", dayCount) }) }}</template>
        — <NuxtLink to="/photos">{{ t("photos.allPhotos") }}</NuxtLink>
      </p>
    </header>

    <p v-if="pending && !photos.length" class="section-meta" aria-live="polite">{{ t("photos.loadingArchive") }}</p>

    <p v-else-if="!photos.length" class="section-meta">{{ t("photos.empty") }}</p>

    <template v-else>
    <section
      v-for="group in timelineGroups"
      :key="group.key"
      class="day"
      :aria-labelledby="`day-${group.key}`"
    >
      <h2 :id="`day-${group.key}`" class="day-head">
        <span>{{ group.label }}</span>
        <span class="day-head-meta">
          <template v-if="group.place">{{ group.place }} · </template>{{ t("photos.frameCount", group.items.length) }}
        </span>
      </h2>

      <ol class="day-sheet">
        <li v-for="(photo, index) in group.items" :key="photo.id" class="day-frame">
          <InteractivePhotoSurface
            :photo="photo"
            aspect-ratio="1 / 1"
            fit="cover"
            :detail-href="`/photos/${photo.id}`"
            :show-detail-button="false"
            sizes="(min-width: 72rem) 12rem, (min-width: 48rem) 22vw, 46vw"
          />
          <p class="day-caption">
            <NuxtLink :to="`/photos/${photo.id}`" class="caption day-caption-link">{{ frameCaption(frameNumber(index + 1), photo.title) }}</NuxtLink>
            <span class="caption">
              <template v-if="formatTime(photo)">{{ formatTime(photo) }}</template>
              <template v-if="photo.sets?.[0]?.title"> · {{ photo.sets[0].title }}</template>
              <template v-if="photo.hasMotion"> · {{ t("photos.moves") }}</template>
            </span>
          </p>
        </li>
      </ol>
    </section>
    </template>
  </main>
</template>

<style scoped>
  .timeline-head {
    display: grid;
    gap: 1.5rem;
    padding-bottom: clamp(3.5rem, 7vw, 5.5rem);
  }

  .day + .day {
    margin-top: clamp(3rem, 6vw, 4.5rem);
  }

  /* Mono date header sitting on a hairline. */
  .day-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.25rem 1.5rem;
    margin: 0 0 1.25rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--color-rule);
    font-family: var(--font-mono);
    font-size: 0.8125rem;
    font-weight: 400;
    line-height: 1.5;
    color: var(--color-paper);
  }

  .day-head-meta {
    color: var(--color-faint);
  }

  /* Square cells, like a medium-format contact sheet. Open one for the full frame. */
  .day-sheet {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1.5rem 0.75rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .day-frame {
    display: grid;
    align-content: start;
    gap: 0.5rem;
    min-width: 0;
  }

  .day-caption {
    display: grid;
    gap: 0.1rem;
    margin: 0;
  }

  .day-caption-link {
    color: var(--color-muted);
    text-decoration: none;
    overflow-wrap: anywhere;
  }

  .day-caption-link:hover {
    color: var(--color-paper);
    text-decoration: underline;
    text-decoration-color: var(--color-marker);
  }

  @media (min-width: 48rem) {
    .day-sheet {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 2rem 1rem;
    }
  }

  @media (min-width: 72rem) {
    .day-sheet {
      grid-template-columns: repeat(6, minmax(0, 1fr));
    }
  }
</style>
