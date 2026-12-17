#!/usr/bin/env node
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
  console.error("❌  Missing NUXT_PUBLIC_DIRECTUS_URL or DIRECTUS_TOKEN in .env");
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

// Messages from the /contact form. Written only by the site server with DIRECTUS_TOKEN;
// no public permissions are created, so submissions are only readable in the admin.
if ((await api("GET", "/collections/contact_messages")).ok) {
  console.log("  –  contact_messages collection already exists");
} else {
  const r = await api("POST", "/collections", {
    collection: "contact_messages",
    meta: {
      icon: "mail",
      note: "Messages sent through the contact form on the site.",
      display_template: "{{name}} — {{kind}}",
      sort_field: null,
      archive_field: "status",
      archive_value: "archived",
      unarchive_value: "new",
    },
    schema: {},
    fields: [
      { field: "id", type: "integer", meta: { hidden: true, readonly: true }, schema: { is_primary_key: true, has_auto_increment: true } },
      {
        field: "status",
        type: "string",
        meta: {
          interface: "select-dropdown",
          display: "labels",
          width: "half",
          options: { choices: [{ text: "New", value: "new" }, { text: "Read", value: "read" }, { text: "Replied", value: "replied" }, { text: "Archived", value: "archived" }] },
        },
        schema: { default_value: "new", is_nullable: false },
      },
      { field: "date_created", type: "timestamp", meta: { special: ["date-created"], interface: "datetime", readonly: true, width: "half", display: "datetime", display_options: { relative: true } }, schema: {} },
      { field: "name", type: "string", meta: { interface: "input", width: "half", readonly: true }, schema: { is_nullable: false } },
      { field: "email", type: "string", meta: { interface: "input", width: "half", readonly: true }, schema: { is_nullable: false } },
      {
        field: "kind",
        type: "string",
        meta: {
          interface: "select-dropdown",
          display: "labels",
          width: "half",
          readonly: true,
          options: { choices: [{ text: "Photos", value: "photos" }, { text: "Website or app", value: "development" }, { text: "Something else", value: "other" }] },
        },
        schema: {},
      },
      { field: "message", type: "text", meta: { interface: "input-multiline", width: "full", readonly: true }, schema: { is_nullable: false } },
    ],
  });
  if (r.ok) console.log("  ✔  created collection: contact_messages");
  else {
    console.error("  ❌  contact_messages:", JSON.stringify(r.data));
    process.exit(1);
  }
}

console.log("\nDone. New messages show up under contact_messages in Directus.");
