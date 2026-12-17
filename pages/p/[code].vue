<script setup lang="ts">
  import { computed, onMounted, ref, watch } from "vue";

  import { DEFAULT_CMS_SITE_SETTINGS } from "~/types/directus";
  import type {
    CmsStreetDeliveryContactMethod,
    CmsStreetDeliverySessionPublic,
    CmsStreetDeliverySubmissionResult,
  } from "~/types/directus";

  type StreetLocale = "en" | "nl";

  definePageMeta({
    layout: false,
  });

  const route = useRoute();
  const { data: shell } = await useCmsShell();

  const site = computed(() => shell.value?.site || DEFAULT_CMS_SITE_SETTINGS);
  const sessionCode = computed(() => String(route.params.code || "").trim().toUpperCase());

  const copy = {
    en: {
      languageLabel: "Language",
      languageOptionEn: "English",
      languageOptionNl: "Nederlands",
      kicker: "private photo delivery",
      title: "I photographed you recently.",
      intro:
        "Use this short form so I can match the right photos to the right person and send you a private download link once everything is ready.",
      loadingTitle: "Loading session…",
      loadingBody: "Checking your link now.",
      notFoundTitle: "This link is not active",
      notFoundBody:
        "That code does not seem to be available right now. If the link is fresh, try again in a moment or message",
      successTitle: "You’re all set.",
      successBody:
        "I’ve received your details. Once I finish sorting the photos, I’ll send you a private link where you can view and download them in full quality.",
      successReadyBody:
        "I’ve received your details. Your private gallery is ready now, and you can open it below.",
      successNote: "No spam. Just your photos.",
      viewGallery: "Open gallery",
      formTitle: "A few details",
      formIntro:
        "Everything below is just to help me identify your photos properly. The sharing preference here is only your default, and you’ll be able to review it per photo later.",
      matchedFormTitle: "Just the essentials",
      matchedFormIntro:
        "Your photos have already been matched, so I only need a contact detail and your default sharing preference. You’ll still be able to review each photo individually later.",
      unlockedAfterForm: "Fill in the form to unlock your private gallery link.",
      methodLabel: "How should I contact you?",
      valueEmail: "Email address",
      valueInstagram: "Instagram",
      valuePhone: "Phone number",
      nameLabel: "First name",
      nameOptional: "optional",
      namePlaceholder: "Your name",
      descriptionLabel: "Anything that helps me recognise you",
      descriptionPlaceholder: "For example: silver bike, striped shirt, white dog, red scarf…",
      selfieLabel: "Selfie reference",
      selfieHint: "optional but helpful",
      selfieHelp: "A quick selfie can make matching much faster, especially after a busy shoot day.",
      publishConsent: "You may publish recognisable photos of me by default",
      publishHelp: "Optional. You’ll still receive your photos either way, and you can update sharing permission per photo later.",
      submit: "Send details",
      submitting: "Sending…",
      footerNote: "You’ll receive a private pickup link once the gallery is ready.",
      methodEmailLabel: "Email",
      methodInstagramLabel: "Instagram",
      methodPhoneLabel: "Phone",
      methodEmailPlaceholder: "you@example.com",
      methodInstagramPlaceholder: "@yourhandle",
      methodPhonePlaceholder: "+31 6 12345678",
      defaultError: "Something went wrong. Please try again.",
    },
    nl: {
      languageLabel: "Taal",
      languageOptionEn: "English",
      languageOptionNl: "Nederlands",
      kicker: "privé fotolevering",
      title: "Ik heb je onlangs gefotografeerd.",
      intro:
        "Vul dit korte formulier in zodat ik de juiste foto’s aan de juiste persoon kan koppelen en je daarna een privé downloadlink kan sturen zodra alles klaarstaat.",
      loadingTitle: "Sessie laden…",
      loadingBody: "Ik controleer je link nu.",
      notFoundTitle: "Deze link is niet actief",
      notFoundBody:
        "Deze code lijkt op dit moment niet beschikbaar. Als de link nieuw is, probeer het zo nog eens of stuur een bericht naar",
      successTitle: "Alles staat goed.",
      successBody:
        "Ik heb je gegevens ontvangen. Zodra ik de foto’s heb uitgezocht, stuur ik je een privélink waarmee je alles in volledige kwaliteit kunt bekijken en downloaden.",
      successReadyBody:
        "Ik heb je gegevens ontvangen. Je privégalerij staat nu klaar en je kunt die hieronder openen.",
      successNote: "Geen spam. Alleen je foto’s.",
      viewGallery: "Galerij openen",
      formTitle: "Een paar details",
      formIntro:
        "Alles hieronder helpt me alleen om jouw foto’s goed te herkennen. De publicatievoorkeur hier is alleen je standaardinstelling, en je kunt dit later per foto aanpassen.",
      matchedFormTitle: "Alleen het nodige",
      matchedFormIntro:
        "Je foto’s zijn al gekoppeld, dus ik heb alleen nog een contactgegeven en je standaardvoorkeur voor openbare publicatie nodig. Later kun je dit nog per foto aanpassen.",
      unlockedAfterForm: "Vul eerst het formulier in om je privégalerij te openen.",
      methodLabel: "Hoe wil je dat ik contact opneem?",
      valueEmail: "E-mailadres",
      valueInstagram: "Instagram",
      valuePhone: "Telefoonnummer",
      nameLabel: "Voornaam",
      nameOptional: "optioneel",
      namePlaceholder: "Je naam",
      descriptionLabel: "Alles wat helpt om je te herkennen",
      descriptionPlaceholder: "Bijvoorbeeld: zilveren fiets, gestreept shirt, witte hond, rode sjaal…",
      selfieLabel: "Selfie ter referentie",
      selfieHint: "optioneel maar handig",
      selfieHelp: "Een snelle selfie helpt vaak om sneller de juiste foto’s te koppelen, vooral na een drukke shootdag.",
      publishConsent: "Je mag herkenbare foto’s van mij standaard openbaar publiceren",
      publishHelp: "Optioneel. Je ontvangt je foto’s hoe dan ook, en je kunt de toestemming later per foto aanpassen.",
      submit: "Gegevens versturen",
      submitting: "Versturen…",
      footerNote: "Je ontvangt een privélink zodra de galerij klaarstaat.",
      methodEmailLabel: "E-mail",
      methodInstagramLabel: "Instagram",
      methodPhoneLabel: "Telefoon",
      methodEmailPlaceholder: "jij@voorbeeld.nl",
      methodInstagramPlaceholder: "@jouwaccount",
      methodPhonePlaceholder: "+31 6 12345678",
      defaultError: "Er ging iets mis. Probeer het opnieuw.",
    },
  } as const;

  // ?lang= wins; otherwise start in the site-wide language (cookie or browser, resolved on the server).
  const { locale: siteLocale, setLocale: setSiteLocale } = useI18n();
  const initialLocale = (() => {
    const queryLocale = String(route.query.lang || "").trim().toLowerCase();
    if (queryLocale === "nl" || queryLocale === "en") return queryLocale;
    return siteLocale.value === "nl" ? "nl" : "en";
  })();

  const locale = ref<StreetLocale>(initialLocale);

  const { data: sessionResponse, pending } = await useAsyncData(
    `street-delivery-session-${sessionCode.value}`,
    async () => {
      try {
        return await $fetch<{ session: CmsStreetDeliverySessionPublic }>(
          `/api/cms/street-delivery/sessions/${encodeURIComponent(sessionCode.value)}`
        );
      } catch (error: unknown) {
        const statusCode = typeof error === "object" && error && "statusCode" in error
          ? Number((error as { statusCode?: number }).statusCode)
          : 500;

        if (statusCode === 404) {
          return null;
        }

        throw error;
      }
    }
  );

  const session = computed(() => sessionResponse.value?.session || null);
  const notFound = computed(() => !pending.value && !session.value);
  const isMatchedFlow = computed(() => {
    const status = String(session.value?.status || "").toLowerCase();
    return status === "matched" || status === "delivered";
  });

  const contactMethod = ref<CmsStreetDeliveryContactMethod>("email");
  const contactValue = ref("");
  const firstName = ref("");
  const description = ref("");
  const consentPublish = ref(true);
  const selfieFile = ref<File | null>(null);
  const submitting = ref(false);
  const submitError = ref("");
  const submitSuccess = ref<CmsStreetDeliverySubmissionResult | null>(null);

  const activeCopy = computed(() => copy[locale.value]);

  const contactMethodOptions = computed<Array<{
    value: CmsStreetDeliveryContactMethod;
    label: string;
    placeholder: string;
    valueLabel: string;
  }>>(() => [
    {
      value: "email",
      label: activeCopy.value.methodEmailLabel,
      placeholder: activeCopy.value.methodEmailPlaceholder,
      valueLabel: activeCopy.value.valueEmail,
    },
    {
      value: "instagram",
      label: activeCopy.value.methodInstagramLabel,
      placeholder: activeCopy.value.methodInstagramPlaceholder,
      valueLabel: activeCopy.value.valueInstagram,
    },
    {
      value: "phone",
      label: activeCopy.value.methodPhoneLabel,
      placeholder: activeCopy.value.methodPhonePlaceholder,
      valueLabel: activeCopy.value.valuePhone,
    },
  ]);

  const activeMethod = computed(
    () => contactMethodOptions.value.find((option) => option.value === contactMethod.value) || contactMethodOptions.value[0]!
  );

  const activeAutocomplete = computed(() => {
    if (contactMethod.value === "email") return "email";
    if (contactMethod.value === "phone") return "tel";
    return "username";
  });

  const seoTitle = computed(() =>
    locale.value === "nl"
      ? `${site.value.siteName} heeft je onlangs gefotografeerd`
      : `${site.value.siteName} photographed you recently`
  );
  const seoDescription = computed(() =>
    locale.value === "nl"
      ? `Laat je gegevens achter om je foto’s van ${site.value.siteName} te ontvangen.`
      : `Share your details to receive your photos from ${site.value.siteName}.`
  );

  const LOCALE_STORAGE_KEY = "street-delivery-locale";

  // The <html lang> follows the chosen language on the server render and after every switch.
  useHead({
    htmlAttrs: { lang: locale },
  });

  // Runs before the watcher below exists to see a change, so a saved choice or the browser
  // language is applied instead of being overwritten by the default.
  onMounted(() => {
    let saved: string | null = null;

    try {
      saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    } catch {
      saved = null;
    }

    if (saved === "en" || saved === "nl") {
      locale.value = saved;
      return;
    }

    if (initialLocale === "en") {
      const preferred = window.navigator.language.toLowerCase();

      if (preferred.startsWith("nl")) {
        locale.value = "nl";
      }
    }
  });

  watch(locale, (value) => {
    if (!import.meta.client) return;

    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, value);
    } catch {
      // Storage can be unavailable (private mode); the choice still applies for this visit.
    }

    // Keep the rest of the site in the same language.
    if (siteLocale.value !== value) setSiteLocale(value);
  });

  function onSelfieSelected(event: Event) {
    const target = event.target as HTMLInputElement | null;
    const file = target?.files?.[0] || null;

    selfieFile.value = file;
  }

  async function submitRequest() {
    if (!session.value || submitting.value) {
      return;
    }

    submitError.value = "";
    submitting.value = true;

    try {
      const form = new FormData();
      form.set("contactMethod", contactMethod.value);
      form.set("contactValue", contactValue.value);
      form.set("firstName", firstName.value);
      form.set("description", isMatchedFlow.value ? "" : description.value);
      form.set("consentSend", "true");
      form.set("consentPublish", consentPublish.value ? "true" : "false");

      if (!isMatchedFlow.value && selfieFile.value) {
        form.set("selfie", selfieFile.value);
      }

      const result = await $fetch<CmsStreetDeliverySubmissionResult>(
        `/api/cms/street-delivery/sessions/${encodeURIComponent(session.value.code)}`,
        {
          method: "POST",
          body: form,
        }
      );

      submitSuccess.value = result;
    } catch (error: unknown) {
      submitError.value =
        typeof error === "object" && error && "statusMessage" in error
          ? String((error as { statusMessage?: string }).statusMessage || activeCopy.value.defaultError)
          : activeCopy.value.defaultError;
    } finally {
      submitting.value = false;
    }
  }

  useSeoMeta({
    title: () => seoTitle.value,
    description: () => seoDescription.value,
    robots: "noindex, nofollow",
  });
</script>


<template>
  <main class="page street">
    <header class="street-top">
      <p class="label street-site">{{ site.siteName }} — {{ activeCopy.kicker }}</p>
      <div class="street-language" role="group" :aria-label="activeCopy.languageLabel">
        <button
          class="street-language-button"
          type="button"
          lang="en"
          :aria-label="activeCopy.languageOptionEn"
          :aria-pressed="locale === 'en' ? 'true' : 'false'"
          @click="locale = 'en'"
        >
          EN
        </button>
        <button
          class="street-language-button"
          type="button"
          lang="nl"
          :aria-label="activeCopy.languageOptionNl"
          :aria-pressed="locale === 'nl' ? 'true' : 'false'"
          @click="locale = 'nl'"
        >
          NL
        </button>
      </div>
    </header>

    <div class="street-grid">
      <div class="street-copy">
        <h1 class="page-title street-title">{{ activeCopy.title }}</h1>
        <p class="page-lede street-lede">
          {{ activeCopy.intro }}
        </p>
      </div>

      <div class="street-panel">
        <template v-if="pending">
          <div class="street-state" role="status">
            <h2 class="street-heading">{{ activeCopy.loadingTitle }}</h2>
            <p>{{ activeCopy.loadingBody }}</p>
          </div>
        </template>

        <template v-else-if="notFound">
          <div class="street-state">
            <h2 class="street-heading">{{ activeCopy.notFoundTitle }}</h2>
            <p>
              {{ activeCopy.notFoundBody }}
              <a href="https://instagram.com/verycrunchy" target="_blank" rel="noopener">@verycrunchy</a>.
            </p>
          </div>
        </template>

        <template v-else-if="submitSuccess">
          <div class="street-state" role="status">
            <h2 class="street-heading">{{ activeCopy.successTitle }}</h2>
            <p>{{ submitSuccess.galleryUrl ? activeCopy.successReadyBody : activeCopy.successBody }}</p>
            <p class="label">{{ activeCopy.successNote }}</p>
            <p v-if="submitSuccess.galleryUrl" class="street-actions">
              <NuxtLink :to="submitSuccess.galleryUrl" class="button button--marker">
                {{ activeCopy.viewGallery }}
              </NuxtLink>
            </p>
          </div>
        </template>

        <template v-else>
          <p v-if="session?.galleryReady && session.galleryToken" class="street-ready">
            {{ activeCopy.unlockedAfterForm }}
          </p>

          <form class="street-form" @submit.prevent="submitRequest">
            <div class="street-form-head">
              <h2 class="street-heading">{{ isMatchedFlow ? activeCopy.matchedFormTitle : activeCopy.formTitle }}</h2>
              <p>{{ isMatchedFlow ? activeCopy.matchedFormIntro : activeCopy.formIntro }}</p>
            </div>

            <label class="field">
              <span class="field-label">{{ activeCopy.methodLabel }}</span>
              <select v-model="contactMethod" class="input street-select">
                <option
                  v-for="option in contactMethodOptions"
                  :key="option.value"
                  :value="option.value"
                >
                  {{ option.label }}
                </option>
              </select>
            </label>

            <label class="field">
              <span class="field-label">{{ activeMethod.valueLabel }}</span>
              <input
                v-model="contactValue"
                class="input"
                :placeholder="activeMethod.placeholder"
                :autocomplete="activeAutocomplete"
                required
              >
            </label>

            <label class="field">
              <span class="field-label">
                {{ activeCopy.nameLabel }} <span class="street-optional">({{ activeCopy.nameOptional }})</span>
              </span>
              <input
                v-model="firstName"
                class="input"
                :placeholder="activeCopy.namePlaceholder"
                autocomplete="given-name"
              >
            </label>

            <template v-if="!isMatchedFlow">
              <label class="field">
                <span class="field-label">
                  {{ activeCopy.descriptionLabel }} <span class="street-optional">({{ activeCopy.nameOptional }})</span>
                </span>
                <textarea
                  v-model="description"
                  class="input"
                  rows="3"
                  :placeholder="activeCopy.descriptionPlaceholder"
                />
              </label>

              <label class="field">
                <span class="field-label">
                  {{ activeCopy.selfieLabel }} <span class="street-optional">({{ activeCopy.selfieHint }})</span>
                </span>
                <input
                  class="street-file-input"
                  type="file"
                  accept="image/*"
                  @change="onSelfieSelected"
                >
                <span class="street-help">{{ activeCopy.selfieHelp }}</span>
                <span v-if="selfieFile" class="label street-file-name">{{ selfieFile.name }}</span>
              </label>
            </template>

            <div class="street-consent">
              <label class="street-check">
                <input v-model="consentPublish" type="checkbox">
                <span>{{ activeCopy.publishConsent }}</span>
              </label>
              <p class="street-help">{{ activeCopy.publishHelp }}</p>
            </div>

            <p v-if="submitError" class="street-error" role="alert">{{ submitError }}</p>

            <p class="street-actions">
              <button class="button button--marker" :disabled="submitting" type="submit">
                {{ submitting ? activeCopy.submitting : activeCopy.submit }}
              </button>
            </p>
          </form>
        </template>
      </div>
    </div>
  </main>
</template>

<style scoped>
  /* No site header on this page (layout: false), so the kit's header clearance is dropped. */
  .street {
    padding-top: clamp(1.5rem, 4vw, 2.5rem);
    min-height: 100dvh;
    color-scheme: dark;
  }

  .street-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1.5rem;
    padding-bottom: 0.75rem;
    margin-bottom: clamp(2.5rem, 6vw, 4.5rem);
    border-bottom: 1px solid var(--color-rule);
  }

  .street-language {
    display: flex;
    gap: 0.25rem;
  }

  .street-language-button {
    min-width: 2.75rem;
    min-height: 2.75rem;
    border: 1px solid transparent;
    background: transparent;
    color: var(--color-muted);
    font-family: var(--font-mono);
    font-size: 0.875rem;
    cursor: pointer;
  }

  .street-language-button:hover {
    color: var(--color-paper);
  }

  .street-language-button[aria-pressed="true"] {
    border-color: var(--color-paper);
    color: var(--color-paper);
  }

  .street-grid {
    display: grid;
    gap: clamp(3rem, 6vw, 4.5rem);
  }

  @media (min-width: 62rem) {
    .street-grid {
      grid-template-columns: minmax(0, 1.1fr) minmax(20rem, 30rem);
      align-items: start;
    }
  }

  .street-title {
    font-size: clamp(2.75rem, 6.5vw, 5.75rem);
    line-height: 0.92;
    max-width: 12ch;
  }

  .street-lede {
    margin-top: 1.75rem;
    color: var(--color-paper-soft);
  }

  .street-panel {
    padding-top: 1.5rem;
    border-top: 1px solid var(--color-rule);
  }

  .street-form,
  .street-state {
    display: grid;
    gap: 1.6rem;
  }

  .street-state {
    gap: 1rem;
  }

  .street-form-head {
    display: grid;
    gap: 0.5rem;
  }

  .street-heading {
    margin: 0;
    font-weight: 800;
    font-size: clamp(1.6rem, 2.6vw, 2.1rem);
    line-height: 1.05;
    letter-spacing: -0.035em;
  }

  .street-form-head p,
  .street-state p {
    margin: 0;
    color: var(--color-muted);
  }

  .street-state .label {
    color: var(--color-faint);
  }

  .street-ready {
    margin: 0 0 1.75rem;
    padding-left: 1rem;
    border-left: 2px solid var(--color-paper);
    color: var(--color-paper);
  }

  .street-optional {
    color: var(--color-faint);
  }

  .street-select {
    cursor: pointer;
  }

  .street-select option {
    background: var(--color-ink);
    color: var(--color-paper);
  }

  /* File input styled to match .button; the native control stays keyboard-reachable. */
  .street-file-input {
    width: 100%;
    min-height: 2.75rem;
    color: var(--color-muted);
    font-family: var(--font-mono);
    font-size: 0.8125rem;
  }

  .street-file-input::file-selector-button {
    min-height: 2.75rem;
    margin-right: 1rem;
    padding: 0.6rem 1.1rem;
    border: 1px solid var(--color-paper);
    background: transparent;
    color: var(--color-paper);
    font-family: var(--font-mono);
    font-size: 0.875rem;
    cursor: pointer;
  }

  .street-file-input:hover::file-selector-button {
    background: var(--color-paper);
    color: var(--color-ink);
  }

  .street-help {
    font-size: 0.9375rem;
    line-height: 1.5;
    color: var(--color-muted);
  }

  .street-file-name {
    color: var(--color-paper);
    overflow-wrap: anywhere;
  }

  .street-consent {
    display: grid;
    gap: 0.5rem;
  }

  .street-check {
    display: flex;
    gap: 0.85rem;
    align-items: flex-start;
    min-height: 2.75rem;
    line-height: 1.45;
    cursor: pointer;
  }

  .street-check input {
    flex: none;
    width: 1.25rem;
    height: 1.25rem;
    margin: 0.1rem 0 0;
    accent-color: var(--color-marker);
    cursor: pointer;
  }

  .street-consent .street-help {
    margin: 0;
    padding-left: 2.1rem;
  }

  .street-error {
    margin: 0;
    padding-left: 1rem;
    border-left: 2px solid var(--color-error);
    color: var(--color-error);
  }

  .street-actions {
    margin: 0;
  }

  .street-actions .button {
    min-width: 12rem;
  }

  .street-actions .button:disabled {
    cursor: wait;
  }
</style>
