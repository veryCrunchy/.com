import { warmAssets } from "~/server/utils/asset-warmer";
import {
  readDirectusPhotos,
  readDirectusPosts,
  readDirectusSiteSettings,
  readDirectusProjects,
  readDirectusChapters,
} from "~/server/utils/directus";

export default defineEventHandler(async (event) => {
  const [site, recentPosts, recentPhotos, highlights, projects, chapters] = await Promise.all([
    readDirectusSiteSettings(event),
    readDirectusPosts(event, { limit: 3 }),
    readDirectusPhotos(event, { limit: 6 }),
    // Photos marked "featured" in Directus are the handpicked homepage highlights.
    readDirectusPhotos(event, { featured: true, limit: 9 }),
    readDirectusProjects(event),
    readDirectusChapters(event),
  ]);

  warmAssets([highlights, recentPhotos]);

  return {
    site,
    recentPosts,
    recentPhotos,
    highlights,
    projects,
    chapters,
  };
});
