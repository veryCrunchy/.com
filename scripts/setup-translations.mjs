#!/usr/bin/env node
// Translations for photos and photosets, using Directus' translations interface.
// The regular title/description fields stay the English text; a translations row
// (e.g. "nl") overrides them for that language. Safe to run more than once.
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

const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "nl", name: "Nederlands" },
];

// ── languages ────────────────────────────────────────────────────────────
if ((await api("GET", "/collections/languages")).ok) {
  console.log("  -  languages collection already exists");
} else {
  must(
    await api("POST", "/collections", {
      collection: "languages",
      meta: { icon: "translate", hidden: true, note: "Languages content can be translated into." },
      schema: {},
      fields: [
        { field: "code", type: "string", meta: { interface: "input", width: "half" }, schema: { is_primary_key: true, length: 8 } },
        { field: "name", type: "string", meta: { interface: "input", width: "half" }, schema: {} },
      ],
    }),
    "collection languages"
  );
}

for (const language of LANGUAGES) {
  if ((await api("GET", `/items/languages/${language.code}`)).ok) continue;
  must(await api("POST", "/items/languages", language), `language ${language.code}`);
}

// ── <collection>_translations ────────────────────────────────────────────
async function setupTranslations(parent, fields) {
  const junction = `${parent}_translations`;
  const parentKey = `${parent}_id`;

  if ((await api("GET", `/collections/${junction}`)).ok) {
    console.log(`  -  ${junction} already exists`);
  } else {
    must(
      await api("POST", "/collections", {
        collection: junction,
        meta: { icon: "translate", hidden: true },
        schema: {},
        fields: [
          { field: "id", type: "integer", meta: { hidden: true }, schema: { is_primary_key: true, has_auto_increment: true } },
          { field: parentKey, type: "integer", meta: { hidden: true }, schema: {} },
          { field: "languages_code", type: "string", meta: { hidden: true }, schema: { length: 8 } },
          ...fields,
        ],
      }),
      `collection ${junction}`
    );
  }

  if (!(await api("GET", `/relations/${junction}/${parentKey}`)).ok) {
    must(
      await api("POST", "/relations", {
        collection: junction,
        field: parentKey,
        related_collection: parent,
        meta: { one_field: "translations", junction_field: "languages_code", sort_field: null, one_deselect_action: "delete" },
        schema: { on_delete: "CASCADE" },
      }),
      `relation ${junction}.${parentKey} -> ${parent}`
    );
  }

  if (!(await api("GET", `/relations/${junction}/languages_code`)).ok) {
    must(
      await api("POST", "/relations", {
        collection: junction,
        field: "languages_code",
        related_collection: "languages",
        meta: { one_field: null, junction_field: parentKey, sort_field: null },
        schema: { on_delete: "CASCADE" },
      }),
      `relation ${junction}.languages_code -> languages`
    );
  }

  if ((await api("GET", `/fields/${parent}/translations`)).ok) {
    console.log(`  -  ${parent}.translations already exists`);
  } else {
    must(
      await api("POST", `/fields/${parent}`, {
        field: "translations",
        type: "alias",
        meta: {
          special: ["translations"],
          interface: "translations",
          options: { languageField: "name", defaultLanguage: "nl", userLanguage: false },
          note: "Title and description per language. Empty fields fall back to the English ones above.",
        },
      }),
      `alias ${parent}.translations`
    );
  }
}

const TEXT_FIELDS = [
  { field: "title", type: "string", meta: { interface: "input" }, schema: {} },
  { field: "description", type: "text", meta: { interface: "input-multiline" }, schema: {} },
];

await setupTranslations("photos", TEXT_FIELDS);
await setupTranslations("photosets", TEXT_FIELDS);

console.log("\nDone.");
