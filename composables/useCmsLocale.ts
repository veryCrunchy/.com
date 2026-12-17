/**
 * The language CMS content is requested in. Pass it as ?locale= and put it in the
 * useAsyncData key, so switching language refetches and each language caches separately.
 */
export function useCmsLocale() {
  const { locale } = useI18n();
  return computed<"en" | "nl">(() => (locale.value === "nl" ? "nl" : "en"));
}
