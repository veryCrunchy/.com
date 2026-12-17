import tailwindcss from "@tailwindcss/vite";

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2026-04-13",
  devtools: { enabled: false },
  hooks: {
    // The /proto cursor experiments ship global styles that dev mode injects into every page,
    // so they are left out of routing entirely. The files stay in pages/proto for reference.
    "pages:extend"(pages) {
      pages.splice(0, pages.length, ...pages.filter((page) => !page.path.startsWith("/proto")));
    },
  },
  css: ["@/global.css"],
  modules: ["@nuxtjs/google-fonts", "nuxt-build-cache", "@nuxt/image", "@nuxtjs/i18n"],
  i18n: {
    // Same URLs in both languages. The server picks the visitor's language from the cookie,
    // or on a first visit from their browser's Accept-Language, so the first paint is right.
    strategy: "no_prefix",
    defaultLocale: "en",
    locales: [
      { code: "en", language: "en-GB", name: "English", files: ["en/common.json", "en/home.json", "en/photos.json", "en/pages.json", "en/extras.json"] },
      { code: "nl", language: "nl-NL", name: "Nederlands", files: ["nl/common.json", "nl/home.json", "nl/photos.json", "nl/pages.json", "nl/extras.json"] },
    ],
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: "vc_lang",
      cookieCrossOrigin: false,
      cookieSecure: false,
      redirectOn: "all",
      alwaysRedirect: false,
      fallbackLocale: "en",
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
  $development: {
    // Lets the dev server answer on the private NetBird hostname when run with --host.
    vite: {
      server: {
        allowedHosts: [".intra.obiente.cloud"],
      },
    },
  },
  googleFonts: {
    families: {
      // Bricolage for everything set in type, Plex Mono for captions and labels.
      "Bricolage Grotesque": [400, 500, 600, 700, 800],
      "IBM Plex Mono": { wght: [400, 500], ital: [400] },
    },
    display: "swap",
    preload: true,
  },
  // Preconnect to Directus so image fetches start faster
  app: {
    head: {
      link: [
        { rel: "icon", type: "image/svg+xml", href: "/monogram.svg" },
        ...(process.env.NUXT_PUBLIC_DIRECTUS_URL
        ? [
            { rel: "preconnect", href: process.env.NUXT_PUBLIC_DIRECTUS_URL },
            { rel: "dns-prefetch", href: process.env.NUXT_PUBLIC_DIRECTUS_URL },
          ]
        : []),
      ],
    },
  },
  // Server-side SWR caching for CMS API routes
  routeRules: {
    "/api/cms/home": { cache: { maxAge: 300, swr: true } },
    "/api/cms/texts": { cache: { maxAge: 300, swr: true } },
    "/api/cms/photos": { cache: { maxAge: 300, swr: true } },
    "/api/cms/photos-timeline": { cache: { maxAge: 600, swr: true } },
    "/api/cms/photos/**": { cache: { maxAge: 600, swr: true } },
    "/api/cms/photosets": { cache: { maxAge: 600, swr: true } },
    "/api/cms/photosets/**": { cache: { maxAge: 600, swr: true } },
    "/api/cms/timelines": { cache: { maxAge: 600, swr: true } },
    "/api/cms/timelines/**": { cache: { maxAge: 600, swr: true } },
    "/api/cms/posts": { cache: { maxAge: 300, swr: true } },
    "/api/cms/posts/**": { cache: { maxAge: 600, swr: true } },
    "/api/cms/sponsors/**": { cache: { maxAge: 1800, swr: true } },
  },
  // Allow @nuxt/image to reference Directus assets if NuxtImg/NuxtPicture is used in future
  image: {
    domains: process.env.NUXT_PUBLIC_DIRECTUS_URL
      ? [process.env.NUXT_PUBLIC_DIRECTUS_URL.replace(/^https?:\/\//, "").split("/")[0] ?? ""]
      : [],
  },
  runtimeConfig: {
    // Server-only Directus token. Optional for public read-only pages, but required
    // for local schema scripts and write-backed server routes such as street delivery intake.
    directusToken: process.env.DIRECTUS_TOKEN || "",
    photoIngestAiApiKey: process.env.PHOTO_INGEST_AI_API_KEY || "",
    photoIngestAiBaseUrl: process.env.PHOTO_INGEST_AI_BASE_URL || "",
    photoIngestAiModel: process.env.PHOTO_INGEST_AI_MODEL || "",
    public: {
      directusUrl: process.env.NUXT_PUBLIC_DIRECTUS_URL || "",
      siteUrlDisplay: process.env.NUXT_PUBLIC_SITE_URL_DISPLAY || "",
      env: process.env.NODE_ENV || "development",
    },
  },
});
