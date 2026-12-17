<script setup lang="ts">
  import { computed } from "vue";

  import { DEFAULT_CMS_SITE_SETTINGS } from "~/types/directus";

  const route = useRoute();
  const { data: cmsShell } = await useCmsShell();

  const site = computed(() => cmsShell.value?.site || DEFAULT_CMS_SITE_SETTINGS);

  function isActive(path: string) {
    return route.path === path || route.path.startsWith(`${path}/`);
  }

  const { t, locale } = useI18n();
  useHead({ htmlAttrs: { lang: locale } });

  // Admin tools keep the system cursor; everywhere else gets the spring cursor.
  const showSiteCursor = computed(() => !route.path.startsWith("/studio") && route.path !== "/photos/upload");
</script>

<template>
  <div class="site">
    <a href="#content" class="skip-link">{{ t("skipToContent") }}</a>
    <SiteCursor v-if="showSiteCursor" />

    <header
      class="site-header"
      data-directus-collection="site_settings"
      data-directus-item="1"
    >
      <div class="site-header-inner">
        <NuxtLink to="/" class="site-name"><SiteMonogram /><span data-directus-field="site_name">{{ site.siteName }}</span></NuxtLink>
        <nav :aria-label="t('nav.label')" class="site-nav">
          <NuxtLink to="/#work" class="site-nav-link site-nav-link--anchor">{{ t("nav.work") }}</NuxtLink>
          <NuxtLink
            to="/photos"
            class="site-nav-link"
            :class="{ 'is-active': isActive('/photos') || isActive('/photosets') || isActive('/timelines') }"
          >
            {{ t("nav.photos") }}
          </NuxtLink>
          <NuxtLink to="/blog" class="site-nav-link" :class="{ 'is-active': isActive('/blog') }">
            {{ t("nav.blog") }}
          </NuxtLink>
          <NuxtLink to="/#about" class="site-nav-link site-nav-link--anchor">{{ t("nav.about") }}</NuxtLink>
          <NuxtLink to="/contact" class="site-nav-link" :class="{ 'is-active': isActive('/contact') }">{{ t("nav.contact") }}</NuxtLink>
          <a
            :href="site.navCtaUrl || site.supportUrl"
            target="_blank"
            rel="noopener"
            class="site-nav-link site-nav-support"
          >{{ t("nav.support") }}</a>
        </nav>
        <LanguagePicker class="site-language" />
      </div>
    </header>

    <div id="content">
      <slot />
    </div>

    <footer class="colophon">
      <p class="colophon-text">
        {{ t("colophon.text") }}
        <a href="https://github.com/verycrunchy/.com" target="_blank" rel="noopener">{{ t("colophon.source") }}</a>.
        © {{ new Date().getFullYear() }} {{ site.siteName }}.
      </p>
      <p class="colophon-links">
        <a :href="site.githubUrl" target="_blank" rel="noopener">github</a>
        <a href="https://github.com/Obiente" target="_blank" rel="noopener">obiente</a>
        <a :href="site.supportUrl" target="_blank" rel="noopener">ko-fi</a>
      </p>
    </footer>
  </div>
</template>

<style scoped>
  .site {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    background: var(--color-ink);
  }

  #content {
    flex: 1 0 auto;
  }

  .skip-link {
    position: absolute;
    left: 1rem;
    top: -4rem;
    z-index: 60;
    padding: 0.6rem 0.9rem;
    background: var(--color-marker);
    color: var(--color-ink);
    font-family: var(--font-mono);
    font-size: 0.85rem;
  }

  .skip-link:focus {
    top: 0.75rem;
  }

  /* Sticky rather than fixed: it stays in the flow, so content starts below it at any height
     (the nav wraps to a second line on phones). */
  .site-header {
    position: relative;
    z-index: 40;
    background: var(--color-ink);
    border-bottom: 1px solid var(--color-rule);
  }

  .site-header-inner {
    max-width: 77.5rem;
    margin: 0 auto;
    padding: 0 clamp(1.25rem, 4vw, 3.5rem);
    min-height: 3.5rem;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0 2rem;
  }

  .site-name {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    font-family: var(--font-display);
    font-weight: 800;
    font-size: 1.3rem;
    letter-spacing: -0.03em;
    color: var(--color-paper);
    padding: 0.5rem 0;
  }

  .site-name :deep(.monogram) {
    width: 1.35rem;
    height: 1.35rem;
    flex: none;
  }

  /* Desktop: name, nav, picker on one row. Phones: name and picker share the first row,
     the nav takes the full second row. */
  .site-language {
    order: 3;
  }

  @media (max-width: 47.99rem) {
    .site-language {
      order: 1;
      margin-left: auto;
    }

    .site-nav {
      order: 2;
      flex-basis: 100%;
    }
  }

  @media (min-width: 48rem) {
    .site-header {
      position: sticky;
      top: 0;
    }

    .site-nav {
      margin-left: auto;
    }
  }

  .site-nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 1.35rem;
    font-family: var(--font-mono);
    font-size: 0.875rem;
  }

  .site-nav-link {
    color: var(--color-muted);
    padding: 0.7rem 0;
  }

  .site-nav-link:hover,
  .site-nav-link.is-active {
    color: var(--color-paper);
  }

  .site-nav-support,
  .site-nav-support:hover {
    color: var(--color-ink);
    /* Full-height hit area, shorter lime fill. */
    background: linear-gradient(
      to bottom,
      transparent 0.4rem,
      var(--color-marker) 0.4rem,
      var(--color-marker) calc(100% - 0.4rem),
      transparent calc(100% - 0.4rem)
    );
    padding: 0.7rem 0.55rem;
  }

  /* Keep the fixed header to one line on phones; the in-page anchors are a scroll away. */
  @media (max-width: 30rem) {
    .site-nav-link--anchor {
      display: none;
    }
  }

  .colophon {
    max-width: 77.5rem;
    width: 100%;
    margin: 0 auto;
    box-sizing: border-box;
    padding: 1.5rem clamp(1.25rem, 4vw, 3.5rem) 2.5rem;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-start;
    gap: 1rem 3rem;
    font-family: var(--font-mono);
    font-size: 0.75rem;
    line-height: 1.7;
    color: var(--color-faint);
  }

  .colophon::before {
    content: "";
    flex: 1 0 100%;
    border-top: 1px solid var(--color-rule);
    margin-bottom: 0.5rem;
  }

  .colophon-text {
    margin: 0;
    flex: 1 1 26rem;
    max-width: 70ch;
  }

  .colophon-links {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.25rem;
  }

  /* Full-height tap targets for thumbs; the text itself stays small. */
  .colophon-links a {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
  }

  .colophon a {
    color: var(--color-muted);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .colophon a:hover {
    color: var(--color-paper);
  }
</style>
