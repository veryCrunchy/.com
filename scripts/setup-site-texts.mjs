#!/usr/bin/env node
// Site texts: the content copy of the site (intros, ledes, about text, download terms),
// editable in Directus instead of living in the code. Each row is one text, addressed by
// the key the page asks for (e.g. "home.intro"). "Value" is the English text; a
// translations row (e.g. "nl") holds the same text in another language.
// Needs the languages collection from setup-translations.mjs. Safe to run more than once.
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

if (!(await api("GET", "/collections/languages")).ok) {
  console.error("Run scripts/setup-translations.mjs first: the languages collection is missing.");
  process.exit(1);
}

if ((await api("GET", "/collections/site_texts")).ok) {
  console.log("  -  site_texts collection already exists");
} else {
  must(
    await api("POST", "/collections", {
      collection: "site_texts",
      meta: {
        icon: "notes",
        note: "The site's content copy. Keep placeholders like {name} as they are: the page fills them in.",
        display_template: "{{key}}",
        sort_field: null,
      },
      schema: {},
      fields: [
        { field: "id", type: "integer", meta: { hidden: true, readonly: true }, schema: { is_primary_key: true, has_auto_increment: true } },
        {
          field: "key",
          type: "string",
          meta: { interface: "input", width: "half", note: "Where the site uses this text. Changing it disconnects the text from the page.", options: { font: "monospace" } },
          schema: { is_nullable: false, is_unique: true },
        },
        { field: "note", type: "string", meta: { interface: "input", width: "half", note: "What this text is for, and which placeholders it uses." }, schema: {} },
        { field: "value", type: "text", meta: { interface: "input-multiline", note: "English text." }, schema: {} },
      ],
    }),
    "collection site_texts"
  );
}

if ((await api("GET", "/collections/site_texts_translations")).ok) {
  console.log("  -  site_texts_translations already exists");
} else {
  must(
    await api("POST", "/collections", {
      collection: "site_texts_translations",
      meta: { icon: "translate", hidden: true },
      schema: {},
      fields: [
        { field: "id", type: "integer", meta: { hidden: true }, schema: { is_primary_key: true, has_auto_increment: true } },
        { field: "site_texts_id", type: "integer", meta: { hidden: true }, schema: {} },
        { field: "languages_code", type: "string", meta: { hidden: true }, schema: { length: 8 } },
        { field: "value", type: "text", meta: { interface: "input-multiline" }, schema: {} },
      ],
    }),
    "collection site_texts_translations"
  );
}

if (!(await api("GET", "/relations/site_texts_translations/site_texts_id")).ok) {
  must(
    await api("POST", "/relations", {
      collection: "site_texts_translations",
      field: "site_texts_id",
      related_collection: "site_texts",
      meta: { one_field: "translations", junction_field: "languages_code", sort_field: null, one_deselect_action: "delete" },
      schema: { on_delete: "CASCADE" },
    }),
    "relation site_texts_translations.site_texts_id -> site_texts"
  );
}

if (!(await api("GET", "/relations/site_texts_translations/languages_code")).ok) {
  must(
    await api("POST", "/relations", {
      collection: "site_texts_translations",
      field: "languages_code",
      related_collection: "languages",
      meta: { one_field: null, junction_field: "site_texts_id", sort_field: null },
      schema: { on_delete: "CASCADE" },
    }),
    "relation site_texts_translations.languages_code -> languages"
  );
}

if ((await api("GET", "/fields/site_texts/translations")).ok) {
  console.log("  -  site_texts.translations already exists");
} else {
  must(
    await api("POST", "/fields/site_texts", {
      field: "translations",
      type: "alias",
      meta: {
        special: ["translations"],
        interface: "translations",
        options: { languageField: "name", defaultLanguage: "nl", userLanguage: false },
        note: "The same text in other languages. An empty one falls back to the English value.",
      },
    }),
    "alias site_texts.translations"
  );
}

console.log("\nDone.");
