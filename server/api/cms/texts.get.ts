import { getCmsLocale, readDirectusSiteTexts } from "~/server/utils/directus";

export default defineEventHandler(async (event) => {
  const texts = await readDirectusSiteTexts(event);
  // The language travels with the texts so the client never merges them into the wrong one.
  return { locale: getCmsLocale(event), texts };
});
