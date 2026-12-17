<script setup lang="ts">
  import { computed } from "vue";

  import { DEFAULT_CMS_SITE_SETTINGS } from "~/types/directus";

  const { data: shell } = await useCmsShell();
  const { data, error } = await useAsyncData(
    "cms-posts",
    () => $fetch("/api/cms/posts"),
    {
      default: () => ({
        posts: [],
      }),
    }
  );

  useLoadFailure(error, "Couldn't load the posts");

  const site = computed(() => shell.value?.site || DEFAULT_CMS_SITE_SETTINGS);
  const posts = computed(() => data.value.posts);

  const { t } = useI18n();
  const { formatDate: formatLocaleDate } = useLocaleDate();

  useSeoMeta({
    title: () => `${t("blog.seoTitle")} | ${site.value.siteName}`,
    description: () => t("blog.seoDescription"),
  });

  function formatDate(value: string | null) {
    return formatLocaleDate(value, { day: "numeric", month: "short", year: "numeric" }).toLowerCase();
  }
</script>

<template>
  <main class="page">
    <header class="blog-head">
      <h1 class="page-title" data-directus-collection="site_settings" data-directus-item="1">{{ t("blog.title") }}</h1>
      <p class="page-lede muted">{{ t("blog.lede") }}</p>
    </header>

    <ul v-if="posts.length" class="index">
      <li v-for="post in posts" :key="post.id" class="index-row">
        <NuxtLink :to="`/blog/${post.slug}`" class="index-link">
          <span class="index-title">{{ post.title }}</span>
          <span class="index-leader" aria-hidden="true" />
          <span v-if="post.publishedAt" class="index-kind">
            <time :datetime="post.publishedAt">{{ formatDate(post.publishedAt) }}</time>
          </span>
        </NuxtLink>
        <p v-if="post.excerpt" class="index-desc">{{ post.excerpt }}</p>
        <p v-if="post.tags.length" class="label">{{ post.tags.join(", ") }}</p>
      </li>
    </ul>

    <p v-else class="blog-empty">{{ t("blog.empty") }}</p>
  </main>
</template>

<style scoped>
  .blog-head {
    display: flex;
    flex-direction: column;
    gap: clamp(1.25rem, 2.5vw, 2rem);
    margin-bottom: clamp(3rem, 7vw, 5.5rem);
  }

  /* The empty state sits where the first row will go, between the same hairlines. */
  .blog-empty {
    margin: 0;
    padding: 1.4rem 0 1.6rem;
    border-top: 1px solid var(--color-rule);
    border-bottom: 1px solid var(--color-rule);
    font-weight: 600;
    font-size: clamp(1.35rem, 2.4vw, 1.875rem);
    line-height: 1.2;
    letter-spacing: -0.025em;
    color: var(--color-muted);
  }
</style>
