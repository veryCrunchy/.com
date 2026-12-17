import {
  DEFAULT_CMS_SITE_SETTINGS,
  type CmsHomePayload,
} from "~/types/directus";

const DEFAULT_CMS_HOME_PAYLOAD: CmsHomePayload = {
  site: DEFAULT_CMS_SITE_SETTINGS,
  recentPosts: [],
  recentPhotos: [],
  highlights: [],
  projects: [],
  chapters: [],
};

export function useCmsShell() {
  const cmsLocale = useCmsLocale();

  return useAsyncData<CmsHomePayload>(
    () => `cms-shell-${cmsLocale.value}`,
    () => $fetch("/api/cms/home", { query: { locale: cmsLocale.value } }),
    {
      default: () => DEFAULT_CMS_HOME_PAYLOAD,
      server: true,
      lazy: false,
    }
  );
}
