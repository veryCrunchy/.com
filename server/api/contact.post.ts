import { createItem } from "@directus/sdk";
import { createError, getRequestIP, readBody } from "h3";

import { getDirectusClient } from "~/server/utils/directus";
import { assertContentLengthWithin } from "~/server/utils/request-limits";

const KINDS = new Set(["photos", "development", "other"]);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// A few messages per visitor is plenty; this only slows down someone hammering the form.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const recent = new Map<string, number[]>();

function tooManyRecent(ip: string) {
  const now = Date.now();
  const times = (recent.get(ip) || []).filter((time) => now - time < WINDOW_MS);
  times.push(now);
  recent.set(ip, times);
  return times.length > MAX_PER_WINDOW;
}

function field(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export default defineEventHandler(async (event) => {
  assertContentLengthWithin(event, 16 * 1024);

  const body = await readBody<Record<string, unknown>>(event);

  // Hidden "website" field: people never see it, bots fill it in. Pretend it worked.
  if (field(body?.website, 200)) {
    return { ok: true };
  }

  const name = field(body?.name, 120);
  const email = field(body?.email, 254);
  const kind = field(body?.kind, 20);
  const message = field(body?.message, 5000);

  if (!name || !EMAIL.test(email) || !KINDS.has(kind) || message.length < 10) {
    throw createError({ statusCode: 400, statusMessage: "Please fill in your name, a valid email and a message." });
  }

  if (tooManyRecent(getRequestIP(event, { xForwardedFor: true }) || "unknown")) {
    throw createError({ statusCode: 429, statusMessage: "That's a lot of messages. Try again in a few minutes." });
  }

  const client = getDirectusClient(event);
  if (!client || !useRuntimeConfig(event).directusToken) {
    throw createError({ statusCode: 503, statusMessage: "The contact form isn't set up right now." });
  }

  try {
    await client.request(
      createItem("contact_messages" as never, { status: "new", name, email, kind, message } as never)
    );
  } catch (error) {
    console.error("[contact] saving message failed:", error);
    throw createError({ statusCode: 502, statusMessage: "Your message couldn't be sent. Try again in a minute." });
  }

  return { ok: true };
});
