/**
 * Loads the site's content copy from Directus and merges it into the i18n messages, so pages
 * keep using t("home.intro") while the text itself is edited in the CMS. Button and label
 * strings stay in the locale files. Call once, from app.vue.
 */
export async function useCmsTexts() {
  const { mergeLocaleMessage } = useI18n({ useScope: "global" });
  const cmsLocale = useCmsLocale();

  const { data } = await useAsyncData(
    () => `cms-texts-${cmsLocale.value}`,
    () => $fetch<{ locale: string; texts: Record<string, unknown> }>("/api/cms/texts", { query: { locale: cmsLocale.value } })
  );

  watch(
    data,
    (payload) => {
      if (payload?.texts) mergeLocaleMessage(payload.locale, payload.texts);
    },
    { immediate: true }
  );
}
