import { watch, type Ref } from "vue";

type FetchError = { statusCode?: number } | null | undefined;

/**
 * Turn a failed content fetch into Nuxt's error page instead of an empty-looking page.
 * Throws during setup when the fetch has already failed (SSR and hydration), and shows the
 * error page if a lazy client-side fetch fails later.
 */
export function useLoadFailure(error: Ref<FetchError>, statusMessage: string) {
  const failure = () =>
    error.value
      ? createError({ statusCode: error.value.statusCode || 502, statusMessage, fatal: true })
      : null;

  const immediate = failure();
  if (immediate) throw immediate;

  if (import.meta.client) {
    watch(error, () => {
      const later = failure();
      if (later) showError(later);
    });
  }
}
