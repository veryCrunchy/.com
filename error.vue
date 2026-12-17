<script setup lang="ts">
  import { computed } from "vue";

  import type { NuxtError } from "#app";

  const props = defineProps<{ error: NuxtError }>();

  const status = computed(() => Number(props.error?.statusCode) || 500);
  const isNotFound = computed(() => status.value === 404);
  const isServerError = computed(() => status.value >= 500);
  // The raw message only helps while developing; visitors get the plain line.
  const showDetail = import.meta.dev;

  const { t } = useI18n();

  const line = computed(() => {
    if (isNotFound.value) return t("error.notFound");
    if (isServerError.value) return t("error.server");
    return t("error.other");
  });

  useSeoMeta({
    title: () => (isNotFound.value ? t("error.titleNotFound") : t("error.titleBroken")),
    robots: "noindex",
  });

  const links = computed(() => [
    { to: "/", label: t("error.home") },
    { to: "/photos", label: t("error.photos") },
    { to: "/blog", label: t("error.writing") },
  ]);

  function leave(to: string) {
    clearError({ redirect: to });
  }
</script>

<template>
  <NuxtLayout name="default">
    <main class="page error-page">
      <h1 class="page-title error-status">{{ status }}</h1>
      <p class="page-lede error-line">{{ line }}</p>
      <p v-if="showDetail && isServerError && error?.statusMessage" class="section-meta error-detail">
        {{ error.statusMessage.toLowerCase() }}
      </p>
      <p class="error-links">
        {{ t("error.try") }}
        <template v-for="(link, index) in links" :key="link.to">
          <a :href="link.to" @click.prevent="leave(link.to)">{{ link.label }}</a><template v-if="index < links.length - 2">, </template><template v-else-if="index === links.length - 2"> {{ t("error.or") }} </template>
        </template>.
      </p>
    </main>
  </NuxtLayout>
</template>

<style scoped>
  .error-page {
    min-height: 70dvh;
  }

  .error-status {
    font-size: clamp(6rem, 22vw, 16rem);
  }

  .error-line {
    margin-top: clamp(1.5rem, 3vw, 2.5rem);
  }

  .error-detail {
    margin-top: 1rem;
  }

  .error-links {
    margin: 2rem 0 0;
    font-size: clamp(1.2rem, 1.6vw, 1.375rem);
  }
</style>
