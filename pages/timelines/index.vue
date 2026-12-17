<script setup lang="ts">
  import { computed } from "vue";

  import type { CmsTimelineSummary } from "~/types/directus";

  const cmsLocale = useCmsLocale();
  const { data, pending, error } = await useAsyncData(
    () => `cms-timelines-${cmsLocale.value}`,
    () => $fetch<{ timelines: CmsTimelineSummary[] }>("/api/cms/timelines", { query: { locale: cmsLocale.value } }),
    {
      lazy: true,
      default: () => ({ timelines: [] as CmsTimelineSummary[] }),
    }
  );

  const { t } = useI18n();

  useLoadFailure(error, t("timelines.loadFailed"));

  const timelines = computed(() => data.value.timelines || []);

  useSeoMeta({
    title: () => `${t("timelines.seoTitle")} | veryCrunchy`,
    description: () => t("timelines.seoDescription"),
  });

  function summary(timeline: CmsTimelineSummary) {
    return (timeline.description || timeline.story || "").replace(/\s+/g, " ").trim();
  }

  const stepCount = (count: number) => t("photos.stepCount", count);
</script>

<template>
  <main class="page timelines">
    <header class="timelines-head">
      <h1 class="page-title">{{ t("timelines.title") }}</h1>
      <p class="page-lede">
        {{ t("timelines.lede") }}
      </p>
    </header>

    <p v-if="pending && !timelines.length" class="section-meta" aria-live="polite">{{ t("photos.loading") }}</p>

    <ul v-else-if="timelines.length" class="index">
      <li v-for="timeline in timelines" :key="timeline.id" class="index-row">
        <NuxtLink :to="`/timelines/${timeline.slug}`" class="index-link">
          <span class="index-title">{{ timeline.title }}</span>
          <span class="index-leader" aria-hidden="true" />
          <span class="index-kind">{{ stepCount(timeline.photoCount) }}</span>
        </NuxtLink>
        <p v-if="summary(timeline)" class="index-desc timelines-desc">{{ summary(timeline) }}</p>
      </li>
    </ul>

    <i18n-t v-else keypath="timelines.empty" tag="p" class="timelines-empty" scope="global">
      <template #link><NuxtLink to="/photos">{{ t("timelines.archiveLink") }}</NuxtLink></template>
    </i18n-t>
  </main>
</template>

<style scoped>
  .timelines-head {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
    padding-bottom: clamp(3rem, 6vw, 5rem);
  }

  /* One line of description per timeline; the full story lives on its own page. */
  .timelines-desc {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }

  .timelines-empty {
    margin: 0;
    padding-top: 1.4rem;
    border-top: 1px solid var(--color-rule);
    max-width: 44ch;
    color: var(--color-muted);
  }
</style>
