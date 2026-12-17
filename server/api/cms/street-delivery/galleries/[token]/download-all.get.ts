import { Readable } from "node:stream";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";

import { ZipArchive } from "archiver";

import { readStreetDeliveryGalleryByToken } from "~/server/utils/street-delivery";

// Each zip streams originals one at a time, so memory stays flat; this only bounds how
// many of those long-running downloads the server runs at once.
const MAX_CONCURRENT_ZIPS = 3;
let activeZips = 0;

function sanitizeFilename(value: string | null | undefined) {
  const cleaned = String(value || "")
    .replace(/[^\w.\- ]+/g, "-")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned || "street-delivery-photo";
}

function uniqueFilename(filename: string, used: Set<string>) {
  if (!used.has(filename)) {
    used.add(filename);
    return filename;
  }

  const extensionIndex = filename.lastIndexOf(".");
  const basename = extensionIndex > 0 ? filename.slice(0, extensionIndex) : filename;
  const extension = extensionIndex > 0 ? filename.slice(extensionIndex) : "";
  let counter = 2;

  while (used.has(`${basename}-${counter}${extension}`)) {
    counter += 1;
  }

  const nextFilename = `${basename}-${counter}${extension}`;
  used.add(nextFilename);
  return nextFilename;
}

export default defineEventHandler(async (event) => {
  const token = getRouterParam(event, "token");
  const config = useRuntimeConfig(event);
  const directusUrl = String(config.public.directusUrl || "").replace(/\/$/, "");

  if (!token) {
    throw createError({
      statusCode: 400,
      statusMessage: "Missing gallery token.",
    });
  }

  if (!directusUrl) {
    throw createError({
      statusCode: 503,
      statusMessage: "Directus is not configured.",
    });
  }

  const gallery = await readStreetDeliveryGalleryByToken(event, token);

  if (!gallery) {
    throw createError({
      statusCode: 404,
      statusMessage: "Gallery not found.",
    });
  }

  const usedFilenames = new Set<string>();
  const downloadableEntries = gallery.photos
    .filter((entry) => entry.photo.image?.id)
    .map((entry) => ({
      assetId: entry.photo.image?.id as string,
      filename: uniqueFilename(
        sanitizeFilename(entry.photo.image?.downloadFilename || `${entry.photo.slug || entry.photo.id}.jpg`),
        usedFilenames
      ),
    }));

  if (!downloadableEntries.length) {
    throw createError({
      statusCode: 404,
      statusMessage: "No downloadable photos found in this gallery.",
    });
  }

  if (activeZips >= MAX_CONCURRENT_ZIPS) {
    throw createError({
      statusCode: 429,
      statusMessage: "Too many downloads in progress. Please try again in a minute.",
    });
  }

  activeZips += 1;

  let released = false;
  const release = () => {
    if (!released) {
      released = true;
      activeZips -= 1;
    }
  };

  // Photos are already compressed, so store them as-is. ZIP64 kicks in automatically past 4 GB.
  const archive = new ZipArchive({ store: true });
  const response = event.node.res;
  let clientGone = false;

  archive.on("end", release);
  archive.on("error", release);
  response.on("close", () => {
    clientGone = !response.writableFinished;
    release();

    if (clientGone) {
      archive.abort();
    }
  });

  const writeEntries = async () => {
    for (const entry of downloadableEntries) {
      if (clientGone) {
        return;
      }

      const upstream = await fetch(`${directusUrl}/assets/${encodeURIComponent(entry.assetId)}`, {
        headers: config.directusToken
          ? {
              Authorization: `Bearer ${config.directusToken}`,
            }
          : undefined,
      });

      if (!upstream.ok || !upstream.body) {
        throw new Error(`Directus returned ${upstream.status} for asset ${entry.assetId}`);
      }

      const entryWritten = new Promise((resolve) => archive.once("entry", resolve));
      archive.append(Readable.fromWeb(upstream.body as NodeWebReadableStream), { name: entry.filename });
      await entryWritten;
    }

    await archive.finalize();
  };

  const filename = sanitizeFilename(`${gallery.session.code || "street-gallery"}-photos.zip`);

  setHeader(event, "content-type", "application/zip");
  setHeader(event, "content-disposition", `attachment; filename="${filename}"`);
  setHeader(event, "cache-control", "private, max-age=0, must-revalidate");

  writeEntries().catch((error) => {
    // Headers are already sent, so the only honest signal left is cutting the stream short.
    console.error("[street-delivery] zip download failed", error);
    archive.abort();
    response.destroy(error instanceof Error ? error : undefined);
  });

  return sendStream(event, archive);
});
