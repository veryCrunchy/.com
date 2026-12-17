import { readDirectusPhotosets } from "~/server/utils/directus";

export default defineEventHandler(async (event) => {
  const photosets = await readDirectusPhotosets(event);
  // Set after the read so a failed request never goes out with public cache headers.
  setResponseHeader(event, "Cache-Control", "public, max-age=300, stale-while-revalidate=3600");
  return { photosets };
});
