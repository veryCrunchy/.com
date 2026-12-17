<script setup lang="ts">
  import { computed } from "vue";

  const route = useRoute();
  const slug = computed(() => String(route.params.slug || ""));

  const { data, error } = await useAsyncData(
    () => `cms-post-${slug.value}`,
    () => $fetch(`/api/cms/posts/${slug.value}`)
  );

  // Unknown slugs used to render an empty page with a 200. Make them real 404s.
  if (error.value && error.value.statusCode !== 404) {
    throw createError({
      statusCode: error.value.statusCode || 500,
      statusMessage: "Couldn't load this post",
      fatal: true,
    });
  }

  if (!data.value?.post?.id) {
    throw createError({ statusCode: 404, statusMessage: "Post not found", fatal: true });
  }

  const post = computed(() => data.value?.post ?? null);

  const { t } = useI18n();
  const { formatDate } = useLocaleDate();

  useSeoMeta({
    title: computed(() => `${post.value?.title ?? ""} | veryCrunchy`),
    description: computed(
      () => post.value?.excerpt || t("blog.seoDescription")
    ),
    ogTitle: computed(() => post.value?.title ?? ""),
    ogDescription: computed(
      () => post.value?.excerpt || t("blog.seoDescription")
    ),
    ogImage: computed(() => post.value?.coverImage?.url || ""),
  });


  const publishedLabel = computed(() =>
    formatDate(post.value?.publishedAt, {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).toLowerCase()
  );

  const readingTime = computed(() => {
    const text = (post.value?.content ?? "").replace(/<[^>]+>/g, " ").trim();
    if (!text) return "";

    const words = text.split(/\s+/).length;
    return t("blog.readingTime", { n: Math.max(1, Math.round(words / 220)) });
  });

  const cover = computed(() => post.value?.coverImage ?? null);
  const coverIsPortrait = computed(() =>
    Boolean(cover.value?.width && cover.value?.height && cover.value.height > cover.value.width)
  );
  const coverRatio = computed(() =>
    cover.value?.width && cover.value?.height ? `${cover.value.width} / ${cover.value.height}` : "3 / 2"
  );
</script>

<template>
  <main class="page">
    <article
      v-if="post"
      class="post"
      data-directus-collection="posts"
      :data-directus-item="post.id"
    >
      <header class="post-head">
        <h1 class="post-title" data-directus-field="title">{{ post.title }}</h1>
        <p v-if="publishedLabel || readingTime || post.tags.length" class="section-meta post-meta">
          <time
            v-if="post.publishedAt"
            :datetime="post.publishedAt"
            data-directus-field="published_at"
          >{{ publishedLabel }}</time>
          <span v-if="readingTime">{{ readingTime }}</span>
          <span v-if="post.tags.length" data-directus-field="tags">{{ post.tags.join(", ") }}</span>
        </p>
        <p v-if="post.excerpt" class="page-lede muted" data-directus-field="excerpt">{{ post.excerpt }}</p>
      </header>

      <figure
        v-if="cover"
        class="post-cover"
        :class="{ 'post-cover--portrait': coverIsPortrait }"
        data-directus-field="cover_image"
      >
        <PhotoAsset
          :src="cover.url"
          :srcset="cover.srcset"
          :sizes="coverIsPortrait ? '(min-width: 44rem) 40rem, 92vw' : '(min-width: 77.5rem) 70.5rem, 92vw'"
          :fallback-src="cover.fallbackUrl"
          :blur-preview="cover.previewUrl"
          :alt="cover.alt || post.title"
          :aspect-ratio="coverRatio"
          loading="eager"
          fetchpriority="high"
        />
        <figcaption v-if="cover.alt" class="caption">{{ cover.alt }}</figcaption>
      </figure>

      <div
        class="prose post-body"
        data-directus-field="content"
        v-html="post.content || ''"
      ></div>

      <footer class="post-foot">
        <hr class="rule" />
        <NuxtLink to="/blog" class="text-link post-back">{{ t("blog.back") }}</NuxtLink>
      </footer>
    </article>
  </main>
</template>

<style scoped>
  .post-head {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    margin-bottom: clamp(2.5rem, 5vw, 4rem);
  }

  /* Big, but a step below the home page name and the index page titles. */
  .post-title {
    margin: 0;
    max-width: 18ch;
    font-weight: 800;
    font-size: clamp(2.5rem, 6.4vw, 5.5rem);
    line-height: 0.92;
    letter-spacing: -0.045em;
    overflow-wrap: anywhere;
  }

  .post-meta > * + *::before {
    content: " · ";
  }

  .post-cover {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    margin: 0 0 clamp(2.5rem, 5vw, 4rem);
  }

  .post-cover--portrait {
    max-width: 40rem;
  }

  /* Same measure as .prose so the closing hairline ends where the text does. */
  .post-foot {
    max-width: 66ch;
    font-size: 1.1875rem;
    margin-top: clamp(3.5rem, 7vw, 5.5rem);
  }

  .post-back {
    display: inline-block;
    padding: 0.75rem 0;
    margin-top: 0.75rem;
    font-family: var(--font-mono);
    font-size: 0.875rem;
  }

  /* ── Rich text from the CMS ──
     Tailwind's preflight strips list bullets and heading sizes,
     and the kit's .prose only restores some of them. Fill in the rest here. */
  .post-body :deep(ul) {
    list-style: disc;
  }

  .post-body :deep(ol) {
    list-style: decimal;
  }

  .post-body :deep(li + li),
  .post-body :deep(li > ul),
  .post-body :deep(li > ol) {
    margin-top: 0.4em;
  }

  .post-body :deep(h1),
  .post-body :deep(h4) {
    margin-top: 2em;
    color: var(--color-paper);
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.15;
  }

  .post-body :deep(h1) {
    font-size: 2rem;
  }

  .post-body :deep(h4) {
    font-size: 1.2rem;
  }

  .post-body :deep(h2 + *),
  .post-body :deep(h3 + *),
  .post-body :deep(h4 + *) {
    margin-top: 0.6em;
  }

  .post-body :deep(pre) {
    color: var(--color-paper);
  }

  .post-body :deep(img),
  .post-body :deep(video),
  .post-body :deep(iframe) {
    max-width: 100%;
  }

  .post-body :deep(table) {
    display: block;
    overflow-x: auto;
    border-collapse: collapse;
    font-size: 0.95rem;
  }

  .post-body :deep(th),
  .post-body :deep(td) {
    padding: 0.5rem 1rem 0.5rem 0;
    border-bottom: 1px solid var(--color-rule);
    text-align: left;
    vertical-align: top;
  }

  .post-body :deep(th) {
    font-family: var(--font-mono);
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--color-faint);
  }
</style>
