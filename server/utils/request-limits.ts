import { createError, getHeader, type H3Event } from "h3";

export const MB = 1024 * 1024;

/**
 * Reject a request body before it is buffered. Node's HTTP parser never reads past the
 * declared Content-Length, so checking the header is enough to bound memory use.
 */
export function assertContentLengthWithin(event: H3Event, maxBytes: number) {
  const declared = Number(getHeader(event, "content-length"));

  if (!Number.isFinite(declared) || declared <= 0) {
    throw createError({
      statusCode: 411,
      statusMessage: "A Content-Length header is required for uploads.",
    });
  }

  if (declared > maxBytes) {
    throw createError({
      statusCode: 413,
      statusMessage: `Upload is too large (max ${Math.floor(maxBytes / MB)} MB).`,
    });
  }
}

// SVG is excluded on purpose: uploads are served back from Directus and SVG can carry script.
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/tiff",
]);

export function assertAllowedImageType(type: string | undefined) {
  if (!type || !ALLOWED_IMAGE_TYPES.has(type.toLowerCase())) {
    throw createError({
      statusCode: 415,
      statusMessage: "Only JPEG, PNG, WebP, AVIF, GIF, HEIC or TIFF images are accepted.",
    });
  }
}
