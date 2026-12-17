<script setup lang="ts">
  // setLocale also writes the vc_lang cookie, so the choice sticks on later visits.
  const { locale, locales, setLocale, t } = useI18n();
</script>

<template>
  <div class="language-picker" role="group" :aria-label="t('language.label')">
    <template v-for="(option, index) in locales" :key="option.code">
      <span v-if="index > 0" class="language-picker-divider" aria-hidden="true">/</span>
      <button
        type="button"
        class="language-picker-option"
        :lang="option.code"
        :aria-pressed="option.code === locale"
        :aria-label="t('language.switchTo', { language: option.name })"
        @click="setLocale(option.code)"
      >{{ option.code }}</button>
    </template>
  </div>
</template>

<style scoped>
  .language-picker {
    display: inline-flex;
    align-items: center;
    font-family: var(--font-mono);
    font-size: 0.875rem;
  }

  .language-picker-option {
    min-width: 2rem;
    min-height: 2.75rem;
    padding: 0 0.35rem;
    border: 0;
    background: none;
    color: var(--color-faint);
    font: inherit;
    cursor: pointer;
  }

  .language-picker-option:hover {
    color: var(--color-paper);
  }

  .language-picker-option[aria-pressed="true"] {
    color: var(--color-paper);
    text-decoration: underline;
    text-decoration-color: var(--color-marker);
    text-decoration-thickness: 2px;
    text-underline-offset: 0.3em;
  }

  .language-picker-divider {
    color: var(--color-rule);
  }
</style>
