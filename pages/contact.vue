<script setup lang="ts">
  import { ref } from "vue";

  const { t } = useI18n();

  useSeoMeta({
    title: () => `${t("contact.seoTitle")} | veryCrunchy`,
    description: () => t("contact.seoDescription"),
  });

  const KINDS = ["photos", "development", "other"] as const;

  const form = ref({ name: "", email: "", kind: "photos", message: "", website: "" });
  const state = ref<"idle" | "sending" | "sent">("idle");
  const errorMessage = ref("");

  async function submit() {
    state.value = "sending";
    errorMessage.value = "";

    try {
      await $fetch("/api/contact", { method: "POST", body: form.value });
      state.value = "sent";
    } catch (error) {
      // The server answers in English; show the visitor's language based on the status code.
      const status = (error as { statusCode?: number })?.statusCode;
      const key = status === 400 ? "invalid" : status === 429 ? "tooMany" : status === 503 ? "unavailable" : "failed";
      errorMessage.value = t(`contact.errors.${key}`);
      state.value = "idle";
    }
  }
</script>

<template>
  <main class="page contact">
    <h1 class="page-title">{{ t("contact.title") }}</h1>

    <div class="contact-body">
      <div class="contact-intro">
        <i18n-t keypath="contact.lede" tag="p" class="page-lede" scope="global">
          <template #marked><span class="marker">{{ t("contact.ledeMarked") }}</span></template>
        </i18n-t>
        <p class="section-meta">{{ t("contact.replyTime") }}</p>
      </div>

      <p v-if="state === 'sent'" class="contact-sent" role="status">
        {{ t("contact.sent", { name: form.name.split(" ")[0], email: form.email }) }}
      </p>

      <form v-else class="contact-form" @submit.prevent="submit">
        <div class="field">
          <label class="field-label" for="contact-name">{{ t("contact.name") }}</label>
          <input id="contact-name" v-model="form.name" class="input" name="name" autocomplete="name" maxlength="120" required>
        </div>

        <div class="field">
          <label class="field-label" for="contact-email">{{ t("contact.email") }}</label>
          <input id="contact-email" v-model="form.email" class="input" type="email" name="email" autocomplete="email" maxlength="254" required>
        </div>

        <fieldset class="field contact-kinds">
          <legend class="field-label">{{ t("contact.about") }}</legend>
          <label v-for="kind in KINDS" :key="kind" class="contact-kind">
            <input v-model="form.kind" type="radio" name="kind" :value="kind">
            <span>{{ t(`contact.kinds.${kind}`) }}</span>
          </label>
        </fieldset>

        <div class="field">
          <label class="field-label" for="contact-message">{{ t("contact.message") }}</label>
          <textarea id="contact-message" v-model="form.message" class="input" name="message" rows="6" minlength="10" maxlength="5000" required />
        </div>

        <!-- Hidden from people; bots fill it in and get quietly ignored. -->
        <div class="contact-trap" aria-hidden="true">
          <label for="contact-website">website</label>
          <input id="contact-website" v-model="form.website" name="website" tabindex="-1" autocomplete="off">
        </div>

        <p v-if="errorMessage" class="contact-error" role="alert">{{ errorMessage }}</p>

        <div>
          <button class="button button--marker" type="submit" :disabled="state === 'sending'">
            {{ state === "sending" ? t("contact.sending") : t("contact.send") }}
          </button>
        </div>
      </form>
    </div>
  </main>
</template>

<style scoped>
  .contact-body {
    display: flex;
    flex-wrap: wrap;
    gap: 2.5rem 4.5rem;
    padding-top: clamp(2rem, 4vw, 3.5rem);
  }

  .contact-intro {
    flex: 1 1 22rem;
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .contact-form,
  .contact-sent {
    flex: 1 1 26rem;
    max-width: 36rem;
  }

  .contact-form {
    display: flex;
    flex-direction: column;
    gap: 1.75rem;
  }

  .contact-sent {
    margin: 0;
    padding-top: 1rem;
    border-top: 1px solid var(--color-rule);
    font-size: clamp(1.25rem, 2vw, 1.6rem);
    line-height: 1.3;
  }

  .contact-kinds {
    margin: 0;
    padding: 0;
    border: 0;
    flex-direction: row;
    flex-wrap: wrap;
    gap: 0.25rem 1.5rem;
  }

  .contact-kinds legend {
    width: 100%;
    margin-bottom: 0.4rem;
    padding: 0;
  }

  .contact-kind {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.75rem;
    cursor: pointer;
  }

  .contact-kind input {
    accent-color: var(--color-marker);
    width: 1.1rem;
    height: 1.1rem;
  }

  .contact-error {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 0.8125rem;
    color: var(--color-error);
  }

  .contact-trap {
    position: absolute;
    left: -9999px;
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
</style>
