<script setup lang="ts">
  import { ref } from "vue";

  import type { CmsAsset } from "~/types/directus";

  /**
   * Download link for the version of a photo that is on screen. With `requireTerms`, the
   * usage terms (credit, link, copyright; edited in Directus under download.terms.*) have to
   * be accepted first.
   */
  const props = withDefaults(
    defineProps<{
      image: CmsAsset | null;
      requireTerms?: boolean;
    }>(),
    { requireTerms: false }
  );

  const { t } = useI18n();

  const dialogEl = ref<HTMLDialogElement | null>(null);
  const agreed = ref(false);

  function openTerms() {
    agreed.value = false;
    dialogEl.value?.showModal();
  }

  function closeTerms() {
    dialogEl.value?.close();
  }

  /** Clicking the backdrop (the dialog element itself, outside its content box) closes it. */
  function onDialogClick(event: MouseEvent) {
    if (event.target === dialogEl.value) closeTerms();
  }

  function onDownloaded() {
    // Let the browser start the download before the dialog goes away.
    window.setTimeout(closeTerms, 150);
  }
</script>

<template>
  <template v-if="props.image?.downloadUrl">
    <button
      v-if="props.requireTerms"
      type="button"
      class="photo-download"
      aria-haspopup="dialog"
      @click="openTerms"
    ><slot /></button>
    <a v-else :href="props.image.downloadUrl" class="photo-download" download><slot /></a>

    <dialog
      v-if="props.requireTerms"
      ref="dialogEl"
      class="photo-terms"
      aria-labelledby="photo-terms-title"
      @click="onDialogClick"
    >
      <div class="photo-terms-body">
        <h2 id="photo-terms-title" class="photo-terms-title">{{ t("download.terms.title") }}</h2>
        <p>{{ t("download.terms.intro") }}</p>
        <ol class="photo-terms-rules">
          <li>{{ t("download.terms.rulePlace") }}</li>
          <li>{{ t("download.terms.ruleName") }}</li>
          <li>{{ t("download.terms.ruleLink") }}</li>
        </ol>
        <p class="photo-terms-example">
          <span class="photo-terms-example-label">{{ t("download.terms.exampleLabel") }}</span>
          {{ t("download.terms.example") }}
        </p>
        <p>{{ t("download.terms.noCredit") }}</p>
        <i18n-t keypath="download.terms.copyright" tag="p" scope="global" class="photo-terms-small">
          <template #contact>
            <NuxtLink to="/contact" class="text-link">{{ t("download.terms.contact") }}</NuxtLink>
          </template>
        </i18n-t>

        <label class="photo-terms-agree">
          <input v-model="agreed" type="checkbox" />
          <span>{{ t("download.terms.agree") }}</span>
        </label>

        <div class="photo-terms-actions">
          <a
            v-if="agreed"
            :href="props.image.downloadUrl"
            class="button button--marker"
            download
            @click="onDownloaded"
          >{{ t("download.confirm") }}</a>
          <span v-else class="button button--marker is-disabled" aria-disabled="true">{{ t("download.confirm") }}</span>
          <button type="button" class="photo-download photo-terms-cancel" @click="closeTerms">{{ t("download.cancel") }}</button>
        </div>
      </div>
    </dialog>
  </template>
</template>

<style scoped>
  .photo-download {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--color-paper);
    font: inherit;
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.2em;
    cursor: pointer;
  }

  .photo-download:hover {
    text-decoration-color: var(--color-marker);
  }

  .photo-terms {
    width: min(36rem, calc(100vw - 2rem));
    max-height: calc(100dvh - 2rem);
    padding: 0;
    border: 1px solid var(--color-rule);
    background: var(--color-ink);
    color: var(--color-paper);
    overflow-y: auto;
  }

  .photo-terms::backdrop {
    background: rgba(0, 0, 0, 0.72);
  }

  .photo-terms-body {
    display: grid;
    gap: 1rem;
    padding: clamp(1.25rem, 4vw, 2rem);
    font-family: var(--font-display);
    font-size: 1rem;
    line-height: 1.55;
  }

  .photo-terms-body p {
    margin: 0;
  }

  .photo-terms-title {
    margin: 0;
    font-weight: 800;
    font-size: clamp(1.5rem, 4vw, 2rem);
    line-height: 1.05;
    letter-spacing: -0.03em;
  }

  .photo-terms-rules {
    display: grid;
    gap: 0.5rem;
    margin: 0;
    padding-left: 1.25rem;
  }

  .photo-terms-example {
    padding: 0.75rem 1rem;
    border-left: 2px solid var(--color-marker);
    background: var(--color-ink-raised);
    font-family: var(--font-mono);
    font-size: 0.875rem;
  }

  .photo-terms-example-label {
    display: block;
    color: var(--color-faint);
    font-size: 0.75rem;
  }

  .photo-terms-small {
    color: var(--color-muted);
    font-size: 0.9rem;
  }

  .photo-terms-agree {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 0.75rem 0;
    border-top: 1px solid var(--color-rule);
    cursor: pointer;
  }

  .photo-terms-agree input {
    flex: 0 0 auto;
    width: 1.25rem;
    height: 1.25rem;
    margin: 0.15rem 0 0;
    accent-color: var(--color-marker);
  }

  .photo-terms-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1.25rem;
    font-family: var(--font-mono);
    font-size: 0.8125rem;
  }

  .photo-terms-actions .is-disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .photo-terms-cancel {
    color: var(--color-muted);
  }
</style>
