import { createError, readMultipartFormData } from "h3";

import { assertContentLengthWithin, MB } from "~/server/utils/request-limits";
import {
  assertStreetDeliveryAdminSignedIn,
  uploadStreetDeliveryAdminPhotos,
} from "~/server/utils/street-delivery";

// The studio uploads one photo per request; 30 MB per photo plus multipart overhead.
const MAX_UPLOAD_BYTES = 31 * MB;

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, "id"));

  assertContentLengthWithin(event, MAX_UPLOAD_BYTES);
  await assertStreetDeliveryAdminSignedIn(event);

  const parts = await readMultipartFormData(event);

  if (!parts) {
    throw createError({
      statusCode: 400,
      statusMessage: "Missing upload payload.",
    });
  }

  return {
    session: await uploadStreetDeliveryAdminPhotos(event, id, {
      files: parts
        .filter((entry) => entry.filename && entry.data?.length)
        .map((entry) => ({
          filename: entry.filename,
          type: entry.type,
          data: entry.data,
        })),
    }),
  };
});
