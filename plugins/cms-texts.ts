/**
 * Fetches the site copy for a language before the switch to it happens, so the page never
 * shows a moment of missing text. useCmsTexts keeps it in sync afterwards.
 */
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook("i18n:beforeLocaleSwitch", async ({ newLocale }) => {
    try {
      const payload = await $fetch<{ locale: string; texts: Record<string, unknown> }>("/api/cms/texts", {
        query: { locale: newLocale },
      });
      const i18n = nuxtApp.$i18n as { mergeLocaleMessage: (locale: string, messages: Record<string, unknown>) => void };
      i18n.mergeLocaleMessage(payload.locale, payload.texts);
    } catch {
      // The switch still goes ahead; useCmsTexts retries the fetch for the new language.
    }
  });
});
