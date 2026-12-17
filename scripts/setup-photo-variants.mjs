#!/usr/bin/env node
// Adds watermarked versions and alternate crops to photos:
//   photos.image_watermarked  the same frame with the watermark burned in
//   photos_crops              other crops of the same frame (each with its own watermarked file)
// Safe to run more than once.
import { existsSync, readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dir = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  const envPath = join(__dir, "../.env");
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const match = line.match(/^([A-Z_][A-Z0-9_]*)=["']?(.+?)["']?\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
  }
}

loadEnv();

const BASE = process.env.NUXT_PUBLIC_DIRECTUS_URL?.replace(/\/$/, "");
const TOKEN = process.env.DIRECTUS_TOKEN;

if (!BASE || !TOKEN) {
  console.error("Missing NUXT_PUBLIC_DIRECTUS_URL or DIRECTUS_TOKEN in .env");
  process.exit(1);
}

const H = { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" };

async function api(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: H,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  try { return { ok: res.ok, status: res.status, data: JSON.parse(text) }; }
  catch { return { ok: res.ok, status: res.status, data: text }; }
}

function must(result, label) {
  if (!result.ok) {
    console.error(`  x  ${label}:`, JSON.stringify(result.data).slice(0, 400));
    process.exit(1);
  }
  console.log(`  +  ${label}`);
}

async function fieldExists(collection, field) {
  return (await api("GET", `/fields/${collection}/${field}`)).ok;
}

async function relationExists(collection, field) {
  return (await api("GET", `/relations/${collection}/${field}`)).ok;
}

function fileField(field, note, extra = {}) {
  return {
    field,
    type: "uuid",
    meta: { interface: "file-image", display: "image", special: ["file"], note, ...extra },
    schema: { is_nullable: true },
  };
}

async function ensureFileRelation(collection, field) {
  if (await relationExists(collection, field)) return;
  must(
    await api("POST", "/relations", {
      collection,
      field,
      related_collection: "directus_files",
      schema: { on_delete: "SET NULL" },
    }),
    `relation ${collection}.${field} -> directus_files`
  );
}

// ── photos.image_watermarked ─────────────────────────────────────────────
if (await fieldExists("photos", "image_watermarked")) {
  console.log("  -  photos.image_watermarked already exists");
} else {
  must(
    await api(
      "POST",
      "/fields/photos",
      fileField("image_watermarked", "Same frame as Image, with the watermark. Offered as a free download.", { width: "half" })
    ),
    "field photos.image_watermarked"
  );
}
await ensureFileRelation("photos", "image_watermarked");

// ── photos_crops ─────────────────────────────────────────────────────────
if ((await api("GET", "/collections/photos_crops")).ok) {
  console.log("  -  photos_crops collection already exists");
} else {
  must(
    await api("POST", "/collections", {
      collection: "photos_crops",
      meta: {
        icon: "crop",
        hidden: true,
        note: "Other crops of a photo's frame.",
        sort_field: "sort",
        display_template: "{{aspect}}",
      },
      schema: {},
      fields: [
        { field: "id", type: "integer", meta: { hidden: true, readonly: true }, schema: { is_primary_key: true, has_auto_increment: true } },
        { field: "photos_id", type: "integer", meta: { hidden: true }, schema: { is_nullable: false } },
        { field: "sort", type: "integer", meta: { hidden: true }, schema: {} },
        {
          field: "aspect",
          type: "string",
          meta: { interface: "input", width: "half", note: "Aspect ratio of this crop, e.g. 3:2 or 4:5.", options: { placeholder: "4:5" } },
          schema: {},
        },
        fileField("image", "The crop without watermark.", { width: "half" }),
        fileField("image_watermarked", "The same crop with the watermark.", { width: "half" }),
      ],
    }),
    "collection photos_crops"
  );
}

if (!(await relationExists("photos_crops", "photos_id"))) {
  must(
    await api("POST", "/relations", {
      collection: "photos_crops",
      field: "photos_id",
      related_collection: "photos",
      meta: { one_field: "crops", sort_field: "sort", one_deselect_action: "delete" },
      schema: { on_delete: "CASCADE" },
    }),
    "relation photos_crops.photos_id -> photos"
  );
}
await ensureFileRelation("photos_crops", "image");
await ensureFileRelation("photos_crops", "image_watermarked");

if (await fieldExists("photos", "crops")) {
  console.log("  -  photos.crops already exists");
} else {
  must(
    await api("POST", "/fields/photos", {
      field: "crops",
      type: "alias",
      meta: {
        special: ["o2m"],
        interface: "list-o2m",
        note: "Other crops of this frame. Shown next to the photo and downloadable.",
        options: { template: "{{aspect}}" },
      },
    }),
    "alias photos.crops"
  );
}

console.log("\nDone.");
