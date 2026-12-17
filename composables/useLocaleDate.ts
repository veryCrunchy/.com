const INTL_LOCALES: Record<string, string> = { en: "en-GB", nl: "nl-NL" };

/**
 * Date formatting that follows the visitor's language. Times are always shown in Amsterdam time
 * (Directus stores real UTC), pinned so server and browser render the same thing.
 */
export function useLocaleDate() {
  const { locale } = useI18n();
  const intlLocale = computed(() => INTL_LOCALES[locale.value] || "en-GB");

  function formatDate(value: string | number | Date | null | undefined, options: Intl.DateTimeFormatOptions) {
    if (value == null || value === "") return "";
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(intlLocale.value, { timeZone: "Europe/Amsterdam", ...options }).format(date);
  }

  return { intlLocale, formatDate };
}
