import { warmAssets } from "~/server/utils/asset-warmer";
import { readDirectusPhotos } from "~/server/utils/directus";

export default defineEventHandler(async (event) => {
  const photos = await readDirectusPhotos(event);
  // Set after the read so a failed request never goes out with public cache headers.
  setResponseHeader(event, "Cache-Control", "public, max-age=300, stale-while-revalidate=3600");

  warmAssets(photos);

  return {
    photos,
  };
});
