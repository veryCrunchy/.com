<script setup lang="ts">
  import { computed } from "vue";

  import type { CmsPhotoSummary, CmsProject } from "~/types/directus";
  import { DEFAULT_CMS_SITE_SETTINGS } from "~/types/directus";

  // Shares the layout's cached /api/cms/home request instead of fetching it twice.
  const { data: cmsHome } = await useCmsShell();

  const site = computed(() => cmsHome.value?.site ?? DEFAULT_CMS_SITE_SETTINGS);

  const { t } = useI18n();
  const { formatDate } = useLocaleDate();

  useSeoMeta({
    title: () => t("home.seoTitle", { name: site.value.siteName }),
    description: () => site.value.siteDescription,
    ogTitle: () => site.value.siteName,
    ogDescription: () => site.value.siteDescription,
  });

  /** Projects in chapter order, keeping only ones that link somewhere and dropping duplicates. */
  const projects = computed<CmsProject[]>(() => {
    const byId = new Map((cmsHome.value?.projects ?? []).map((project) => [project.id, project]));
    const seenLinks = new Set<string>();
    const ordered: CmsProject[] = [];

    for (const chapter of cmsHome.value?.chapters ?? []) {
      for (const item of chapter.items) {
        const project = item.type === "project" && item.projectId ? byId.get(item.projectId) : null;

        if (!project?.linkHref || seenLinks.has(project.linkHref)) continue;

        seenLinks.add(project.linkHref);
        ordered.push(project);
      }
    }

    return ordered;
  });

  // Handpicked highlights ("featured" in Directus) lead the page; without any, the latest roll does.
  const highlights = computed(() => cmsHome.value?.highlights ?? []);
  const showingHighlights = computed(() => highlights.value.length > 0);
  const photoSource = computed(() => (showingHighlights.value ? highlights.value : cmsHome.value?.recentPhotos ?? []));
  const heroPhoto = computed<CmsPhotoSummary | null>(() => photoSource.value[0] ?? null);
  const roll = computed(() => photoSource.value.slice(1, showingHighlights.value ? undefined : 6));
  const posts = computed(() => cmsHome.value?.recentPosts ?? []);

  function formatDay(value: string | null) {
    return formatDate(value, { day: "numeric", month: "short", year: "numeric" });
  }

  function city(photo: CmsPhotoSummary | null) {
    return photo?.locationMeta?.city || photo?.location?.split(",")[0]?.trim() || "";
  }

  function plainText(html: string | null) {
    return (html ?? "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  }

  function isExternal(href: string) {
    return /^https?:\/\//.test(href);
  }

  const rollLabel = computed(() => {
    if (showingHighlights.value) return t("home.handpicked", { count: highlights.value.length });

    const first = roll.value[0];
    if (!first) return "";

    return [city(first), formatDate(first.takenAt, { month: "long", year: "numeric" })]
      .filter(Boolean)
      .join(", ");
  });

  const frameNumber = (index: number) => String(index).padStart(2, "0");
</script>

<template>
  <main class="home">

    <section id="top" class="hero">
      <h1 class="hero-name" data-directus-collection="site_settings" data-directus-item="1">
        <span data-directus-field="site_name">{{ site.siteName }}</span>
      </h1>

      <NuxtLink
        v-if="heroPhoto?.image"
        :to="`/photos/${heroPhoto.slug}`"
        class="hero-photo"
        data-cursor="photo"
      >
        <PhotoAsset
          :src="heroPhoto.image.url"
          :srcset="heroPhoto.image.srcset"
          :fallback-src="heroPhoto.image.fallbackUrl"
          :blur-preview="heroPhoto.image.previewUrl"
          sizes="(min-width: 75rem) 30rem, (min-width: 56rem) 40vw, 78vw"
          :alt="heroPhoto.image.alt || heroPhoto.title"
          aspect-ratio="4 / 5"
          loading="eager"
          fetchpriority="high"
        />
        <span class="caption">
          {{ t("home.frameCaption", { number: "01", title: heroPhoto.title }) }}.
          <template v-if="city(heroPhoto)">{{ city(heroPhoto) }}, </template>{{ formatDay(heroPhoto.takenAt) }}.
        </span>
      </NuxtLink>

      <div class="hero-text">
        <i18n-t keypath="home.intro" tag="p" class="intro" scope="global">
          <template #exist><span class="marker">{{ t("home.introMarked") }}</span></template>
        </i18n-t>
        <i18n-t :keypath="site.availabilityActive ? 'home.ledeAvailable' : 'home.lede'" tag="p" class="lede" scope="global">
          <template #github><a :href="site.githubUrl" target="_blank" rel="noopener">{{ t("home.onGithub") }}</a></template>
          <template #obiente><a href="https://github.com/Obiente" target="_blank" rel="noopener">Obiente</a></template>
        </i18n-t>
      </div>

    </section>

    <section id="work" class="section">
      <h2 class="section-title">{{ t("home.workTitle") }}</h2>

      <ul class="index">
        <li v-for="project in projects" :key="project.id" class="index-row">
          <a
            :href="project.linkHref!"
            :target="isExternal(project.linkHref!) ? '_blank' : undefined"
            :rel="isExternal(project.linkHref!) ? 'noopener' : undefined"
            class="index-link"
          >
            <span class="index-title">{{ project.title }}</span>
            <span class="index-leader" aria-hidden="true" />
            <span v-if="project.eyebrow" class="index-kind">{{ project.eyebrow.toLowerCase() }}</span>
          </a>
          <p class="index-desc">
            {{ plainText(project.description) }}
            <span v-if="project.footerLabel" class="index-meta">{{ project.footerLabel }}</span>
          </p>
        </li>
      </ul>

      <i18n-t keypath="home.obiente" tag="p" class="aside-paragraph" scope="global">
        <template #obiente><a href="https://github.com/Obiente" target="_blank" rel="noopener">Obiente</a></template>
      </i18n-t>
    </section>

    <section v-if="roll.length" id="photos" class="section">
      <div class="section-head">
        <h2 class="section-title">{{ showingHighlights ? t("home.selectedFrames") : t("home.latestRoll") }}</h2>
        <p class="section-meta">
          <template v-if="rollLabel">{{ rollLabel.toLowerCase() }} — </template>
          <NuxtLink to="/photos">{{ t("home.allPhotos") }}</NuxtLink>
        </p>
      </div>

      <div class="roll">
        <NuxtLink
          v-for="(photo, index) in roll"
          :key="photo.id"
          :to="`/photos/${photo.slug}`"
          class="roll-frame"
          data-cursor="photo"
        >
          <PhotoAsset
            v-if="photo.image"
            :src="photo.image.url"
            :srcset="photo.image.srcset"
            :fallback-src="photo.image.fallbackUrl"
            :blur-preview="photo.image.previewUrl"
            sizes="(min-width: 64rem) 26rem, (min-width: 40rem) 45vw, 50vw"
            :alt="photo.image.alt || photo.title"
            aspect-ratio="4 / 5"
          />
          <span class="caption">{{ t("home.frameCaption", { number: frameNumber(index + 2), title: photo.title }) }}</span>
        </NuxtLink>
      </div>
    </section>

    <section id="about" class="section about">
      <i18n-t keypath="home.aboutQuote" tag="p" class="about-quote" scope="global">
        <template #marked><span class="marker about-quote-mark">{{ t("home.aboutQuoteMarked") }}</span></template>
      </i18n-t>
      <div class="about-body">
        <p>{{ t("home.about1") }}</p>
        <p>{{ t("home.about2") }}</p>
        <p class="about-muted">{{ t("home.about3") }}</p>
      </div>
    </section>

    <section id="writing" class="writing">
      <h2 class="writing-title">{{ t("home.writingTitle") }}</h2>
      <ul v-if="posts.length" class="writing-list">
        <li v-for="post in posts" :key="post.id">
          <NuxtLink :to="`/blog/${post.slug}`" class="index-link">
            <span class="writing-post">{{ post.title }}</span>
            <span class="index-leader" aria-hidden="true" />
            <span class="index-kind">{{ formatDay(post.publishedAt).toLowerCase() }}</span>
          </NuxtLink>
        </li>
      </ul>
      <p v-else class="section-meta">{{ t("home.noPosts") }}</p>
    </section>

    <section id="support" class="support">
      <i18n-t keypath="home.support" tag="p" class="support-text" scope="global">
        <template #coffee><a :href="site.supportUrl" target="_blank" rel="noopener" class="marker">{{ t("home.coffee") }}</a></template>
        <template #sponsor><a href="https://github.com/sponsors/verycrunchy" target="_blank" rel="noopener" class="support-link">{{ t("home.sponsor") }}</a></template>
      </i18n-t>
    </section>
  </main>
</template>

<style scoped>
  .home {
    max-width: 77.5rem;
    margin: 0 auto;
    padding: 0 clamp(1.25rem, 4vw, 3.5rem) 0;
    font-family: var(--font-display);
    font-size: 1.125rem;
    line-height: 1.55;
    color: var(--color-paper);
  }

  .home a {
    color: var(--color-paper);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.18em;
  }

  .home a.marker,
  .home .roll-frame,
  .home .hero-photo,
  .home .index-link {
    text-decoration: none;
  }

  .home a.marker {
    color: var(--color-ink);
  }

  section {
    scroll-margin-top: 1.5rem;
  }

  /* ── Hero ──────────────────────────────────────── */
  /* The name runs full width in front; the photo tucks its top edge behind the end of it. */
  .hero {
    --name-size: clamp(3.5rem, 13.4vw, 12.25rem);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    column-gap: clamp(2rem, 5vw, 4.5rem);
    padding: clamp(2rem, 5vw, 4rem) 0 clamp(3.5rem, 9vw, 8rem);
  }

  .hero-name {
    position: relative;
    z-index: 2;
    margin: 0;
    font-weight: 800;
    font-size: var(--name-size);
    line-height: 0.8;
    letter-spacing: -0.055em;
    pointer-events: none;
  }

  /* Phones: the photo sits full width under the name. The overlap is a desktop move. */
  .hero-photo {
    position: relative;
    z-index: 1;
    width: 100%;
    margin-top: 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  .hero-text {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
    margin-top: 2.5rem;
  }


  /* The header only sticks from tablet width up; anchors clear it there. */
  @media (min-width: 48rem) {
    section {
      scroll-margin-top: 4.5rem;
    }
  }

  @media (min-width: 56rem) {
    .hero {
      grid-template-columns: minmax(0, 1fr) clamp(18rem, 40%, 30rem);
      grid-template-rows: auto auto 1fr;
    }

    .hero-name { grid-column: 1 / -1; grid-row: 1; }
    .hero-photo { grid-column: 2; grid-row: 2 / span 2; width: 100%; justify-self: end; margin-top: calc(var(--name-size) * -0.3); }
    .hero-photo .caption { text-align: right; }
    .hero-text { grid-column: 1; grid-row: 2; margin-top: clamp(2rem, 4vw, 3.5rem); }
  }

  .intro {
    margin: 0;
    max-width: 30ch;
    font-size: clamp(1.3rem, 2.7vw, 2.25rem);
    line-height: 1.22;
    font-weight: 500;
    letter-spacing: -0.015em;
  }

  .lede {
    margin: 0;
    max-width: 54ch;
    color: var(--color-muted);
  }




  .aside-paragraph {
    margin: 2rem 0 0;
    max-width: 58ch;
    font-size: clamp(1.2rem, 1.6vw, 1.375rem);
    line-height: 1.45;
  }

  /* ── Latest roll ───────────────────────────────── */
  /* Laid out like prints on a table: one big frame, four smaller ones staggered beside it. */
  .roll {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 2rem 1rem;
  }

  .roll-frame {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .roll-frame:nth-child(1) {
    grid-column: 1 / -1;
  }

  /* On phones the first frame spans both columns, so an even-numbered last frame would sit alone. */
  @media (max-width: 47.99rem) {
    .roll-frame:nth-child(even):last-child {
      grid-column: 1 / -1;
    }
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

  /* ── About ─────────────────────────────────────── */
  .about {
    display: flex;
    flex-wrap: wrap;
    gap: 2.5rem 4.5rem;
  }

  .about-quote {
    flex: 1 1 26rem;
    margin: 0;
    font-weight: 800;
    font-size: clamp(2.75rem, 5.2vw, 5rem);
    line-height: 0.95;
    letter-spacing: -0.05em;
  }

  .about-quote-mark {
    white-space: nowrap;
  }

  .about-body {
    flex: 1 1 27.5rem;
    max-width: 58ch;
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
    color: var(--color-paper-soft);
  }

  .about-body p {
    margin: 0;
  }

  .about-muted {
    color: var(--color-muted);
  }

  /* ── Writing ───────────────────────────────────── */
  .writing {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.5rem 1.5rem;
    padding: 1.4rem 0;
    margin-bottom: clamp(3.5rem, 9vw, 8rem);
    border-top: 1px solid var(--color-rule);
    border-bottom: 1px solid var(--color-rule);
  }

  .writing-title {
    margin: 0;
    font-weight: 800;
    font-size: 1.75rem;
    letter-spacing: -0.035em;
  }

  .writing-list {
    flex: 1 1 100%;
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .writing-post {
    font-size: 1.25rem;
    font-weight: 600;
  }

  /* ── Support ───────────────────────────────────── */
  .support {
    padding-bottom: clamp(4rem, 8vw, 6.5rem);
  }

  .support-text {
    margin: 0;
    max-width: 24ch;
    font-weight: 700;
    font-size: clamp(1.55rem, 4.4vw, 3.75rem);
    line-height: 1.04;
    letter-spacing: -0.04em;
  }

  .home .support-link {
    text-decoration-color: var(--color-marker);
    text-decoration-thickness: 3px;
  }
</style>
