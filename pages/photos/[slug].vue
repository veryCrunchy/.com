<script setup lang="ts">
  import { computed, watch } from "vue";

  const route = useRoute();
  const slug = computed(() => String(route.params.slug || ""));
  const { t } = useI18n();
  const { formatDate } = useLocaleDate();

  const emptyPhoto = {
    id: "",
    slug: "",
    title: "",
    description: "",
    publishedAt: null,
    takenAt: null,
    location: null,
    camera: null,
    lens: null,
    locationMeta: null,
    cameraMeta: null,
    lensMeta: null,
    tags: [],
    image: null,
    hasMotion: false,
    motionFrameCount: 0,
    shotCount: 0,
    sets: [],
    timelines: [],
    motionFrames: [],
    shots: [],
  };

  const { data, pending, error, status } = await useAsyncData(
    () => `cms-photo-${slug.value}`,
    () => $fetch(`/api/cms/photos/${slug.value}`),
    {
      lazy: true,
      default: () => ({ photo: emptyPhoto }),
    }
  );

  const photo = computed(() => data.value.photo || emptyPhoto);

  // ─── Unknown slug → a real 404 instead of an empty 200 page ───────────────
  function notFoundError() {
    return createError({ statusCode: 404, statusMessage: t("photo.notFound"), fatal: true });
  }

  // An unknown slug is a 404; anything else (e.g. Directus down) keeps its own status.
  function loadFailure() {
    // A lazy fetch on client navigation is still "idle" during setup; only judge a settled fetch.
    if (status.value !== "success" && status.value !== "error") return null;
    if (error.value) {
      return error.value.statusCode === 404
        ? notFoundError()
        : createError({ statusCode: error.value.statusCode || 502, statusMessage: t("photo.loadFailed"), fatal: true });
    }
    return data.value?.photo?.id ? null : notFoundError();
  }

  // On the server (and on a hydrating first load) the fetch has settled here.
  const initialFailure = loadFailure();
  if (initialFailure) {
    throw initialFailure;
  }

  // Lazy client-side navigation settles later.
  if (import.meta.client) {
    watch(status, () => {
      const failure = loadFailure();
      if (failure) {
        showError(failure);
      }
    });
  }

  const fromSet = computed(() => String(route.query.from || ""));

  const { data: setCtxData, pending: setPending } = await useAsyncData(
    () => (fromSet.value ? `cms-photo-set-context-${fromSet.value}` : "__no-set-ctx__"),
    async () => {
      if (!fromSet.value) return null;
      return $fetch(`/api/cms/photosets/${fromSet.value}`);
    },
    {
      lazy: true,
      default: () => null,
    }
  );

  const setContext = computed(() => setCtxData.value?.photoset ?? null);
  const isLoading = computed(() => pending.value && !photo.value.id);

  const photoIndexInSet = computed(() => {
    if (!setContext.value?.photos) return -1;
    return setContext.value.photos.findIndex((p: { slug: string }) => p.slug === slug.value);
  });

  const prevInSet = computed(() => {
    if (photoIndexInSet.value <= 0) return null;
    return setContext.value!.photos[photoIndexInSet.value - 1];
  });

  const nextInSet = computed(() => {
    const idx = photoIndexInSet.value;
    if (idx === -1 || !setContext.value || idx >= setContext.value.photos.length - 1) return null;
    return setContext.value.photos[idx + 1];
  });

  const activeStill = computed(() => stillGallery.value[selectedStillIndex.value] || stillGallery.value[0] || null);
  const activeStillIsPrimary = computed(() => activeStill.value?.isPrimary !== false);

  const dimensionsLabel = computed(() => {
    const width = activeStill.value?.image?.width;
    const height = activeStill.value?.image?.height;

    if (!width || !height) return null;
    return `${width} × ${height}`;
  });

  const orientationLabel = computed(() => {
    const width = activeStill.value?.image?.width;
    const height = activeStill.value?.image?.height;

    if (!width || !height) return null;
    if (width === height) return t("photo.orientation.square");
    return t(width > height ? "photo.orientation.landscape" : "photo.orientation.portrait");
  });

  const imageRatio = computed(() => {
    const width = activeStill.value?.image?.width;
    const height = activeStill.value?.image?.height;

    if (!width || !height) {
      return null;
    }

    return width / height;
  });

  /** Portrait frames sit beside the text on wide screens; landscapes run full width. */
  const isUpright = computed(() => (imageRatio.value ?? 1) < 1);

  const frameStyle = computed(() => {
    const width = activeStill.value?.image?.width;
    const height = activeStill.value?.image?.height;
    const ratio = imageRatio.value;

    if (!width || !height || !ratio) {
      return undefined;
    }

    return {
      aspectRatio: `${width} / ${height}`,
      "--photo-frame-ratio": `${ratio}`,
    };
  });

  const locationLabel = computed(() => {
    const locationMeta = photo.value.locationMeta;

    if (locationMeta?.city && locationMeta?.country) {
      return `${locationMeta.city}, ${locationMeta.country}`;
    }

    return locationMeta?.title || photo.value.location || null;
  });

  const stillGallery = computed(() => {
    const primary = photo.value.image
      ? [{
          key: `primary-${photo.value.id || photo.value.slug}`,
          label: t("photo.mainFrame"),
          description: photo.value.description || null,
          role: "primary",
          image: photo.value.image,
          isPrimary: true,
        }]
      : [];

    const shots = (photo.value.shots || []).map((shot, index) => ({
      key: `shot-${shot.id || index}`,
      label: shot.title || t("photo.shot", { number: index + 1 }),
      description: shot.description || null,
      role: shot.role || "alternate",
      image: shot.image,
      isPrimary: false,
    }));

    return [...primary, ...shots].filter((entry) => entry.image);
  });

  const motionStrip = computed(() =>
    (photo.value.motionFrames || []).filter((frame) => frame.image)
  );

  const selectedStillIndex = ref(0);

  watch(
    () => photo.value.slug,
    () => {
      selectedStillIndex.value = 0;
    },
    { immediate: true }
  );

  const viewerOpen = ref(false);
  const viewerMode = ref<"still" | "motion">("still");
  const viewerInitialIndex = ref(0);

  const viewerGallery = computed(() =>
    stillGallery.value.map((item) => ({
      ...item,
      motionFrames: item.isPrimary ? photo.value.motionFrames : [],
    }))
  );

  function openViewer(mode: "still" | "motion" = "still") {
    viewerInitialIndex.value = mode === "motion" ? 0 : selectedStillIndex.value;
    viewerMode.value = mode;
    viewerOpen.value = true;
  }

  function selectStill(index: number) {
    selectedStillIndex.value = index;
  }

  useSeoMeta({
    title: computed(() => `${photo.value.title || t("photo.fallbackTitle")} | ${t("photo.seoSection")} | veryCrunchy`),
    description: computed(
      () => photo.value.description || t("photo.seoDescription")
    ),
    ogTitle: computed(() => photo.value.title || t("photo.fallbackTitle")),
    ogDescription: computed(
      () => photo.value.description || t("photo.seoDescription")
    ),
    ogImage: computed(() => photo.value.image?.url || ""),
  });

  // Directus stores capture times as real UTC timestamps, so every date shows in Amsterdam time,
  // pinned so server and browser render the same thing (useLocaleDate does both).
  const capturedLabel = computed(() => {
    if (photo.value.takenAt) {
      const taken = photo.value.takenAt;
      return `${formatDate(taken, { day: "numeric", month: "long", year: "numeric" })}, ${formatDate(taken, { hour: "2-digit", minute: "2-digit" })}`;
    }

    if (photo.value.publishedAt) {
      return t("photo.posted", { date: formatDate(photo.value.publishedAt, { day: "numeric", month: "long", year: "numeric" }) });
    }

    return t("photos.undated");
  });

  const frameNumber = (value: number) => String(value).padStart(2, "0");
</script>

<template>
  <main class="page photo-page">
    <nav class="photo-crumbs" :aria-label="t('photo.navLabel')">
      <NuxtLink to="/photos" class="text-link">{{ t("photos.allPhotos") }}</NuxtLink>
      <template v-if="setContext">
        <span aria-hidden="true">/</span>
        <NuxtLink :to="`/photosets/${setContext.slug}`" class="text-link">{{ setContext.title }}</NuxtLink>
        <span v-if="photoIndexInSet >= 0" class="photo-crumbs-count">{{ t("photo.position", { current: photoIndexInSet + 1, total: setContext.photos.length }) }}</span>
      </template>
      <span v-else-if="setPending && fromSet" class="photo-crumbs-count">{{ t("photo.loadingSet") }}</span>
    </nav>

    <div v-if="isLoading" class="photo-loading" aria-live="polite">
      <div class="photo-loading-frame" />
      <p class="section-meta">{{ t("photo.loading") }}</p>
    </div>

    <template v-else>
      <article class="photo-layout" :class="{ 'photo-layout--upright': isUpright }">
        <figure class="photo-figure">
          <div
            v-if="activeStill?.image"
            class="photo-frame"
            :class="{ 'photo-frame--sized': Boolean(imageRatio) }"
            :style="frameStyle"
            data-directus-collection="photos"
            :data-directus-item="photo.id"
            :data-directus-field="activeStillIsPrimary ? 'image' : 'shots'"
          >
            <button
              type="button"
              class="photo-frame-open"
              data-cursor="photo"
              :aria-label="t('photo.openViewerLabel', { title: activeStill.isPrimary ? photo.title : activeStill.label })"
              @click="openViewer('still')"
            >
            <MotionPhotoPlayer
              v-if="photo.hasMotion && activeStillIsPrimary && photo.image"
              :final-image="photo.image"
              :motion-frames="photo.motionFrames"
              :alt="photo.image.alt || photo.title"
              :autoplay="false"
              :play-on-hover="true"
              :show-overlay-controls="false"
              loading="eager"
            />
            <PhotoAsset
              v-else
              :src="activeStill.image?.url"
              :srcset="activeStill.image?.srcset"
              sizes="(min-width: 77.5rem) 70rem, 92vw"
              :fallback-src="activeStill.image?.fallbackUrl"
              :alt="activeStill.image?.alt || activeStill.label || photo.title"
              :aspect-ratio="activeStill.image?.width && activeStill.image?.height ? `${activeStill.image.width} / ${activeStill.image.height}` : null"
              fit="contain"
              loading="eager"
              fetchpriority="high"
            />
            </button>
          </div>

          <figcaption class="photo-actions">
            <span v-if="!activeStillIsPrimary && activeStill" class="photo-actions-label">
              {{ t("photos.frameCaption", { number: frameNumber(selectedStillIndex + 1), title: activeStill.label }) }}
            </span>
            <button type="button" class="photo-action" @click="openViewer('still')">{{ t("photo.openViewer") }}</button>
            <button
              v-if="photo.hasMotion"
              type="button"
              class="photo-action"
              @click="openViewer('motion')"
            >{{ t("photo.playMoment") }}</button>
            <a
              v-if="activeStill?.image?.url"
              :href="activeStill.image.url"
              target="_blank"
              rel="noreferrer"
              class="photo-action"
            >{{ t("photo.fullSize") }}</a>
          </figcaption>

          <p v-if="activeStill && !activeStillIsPrimary && activeStill.description" class="photo-shot-note">
            {{ activeStill.description }}
          </p>
        </figure>

        <div
          class="photo-text"
          data-directus-collection="photos"
          :data-directus-item="photo.id"
        >
          <h1 class="page-title photo-title" data-directus-field="title">{{ photo.title }}</h1>

          <div v-if="photo.description" class="prose photo-description" data-directus-field="description">
            <p>{{ photo.description }}</p>
          </div>

          <dl class="photo-facts">
            <div class="photo-fact">
              <dt>{{ t("photo.facts.taken") }}</dt>
              <dd data-directus-field="taken_at">{{ capturedLabel }}</dd>
            </div>
            <div v-if="photo.location" class="photo-fact">
              <dt>{{ t("photo.facts.location") }}</dt>
              <dd data-directus-field="location">{{ locationLabel || photo.location }}</dd>
            </div>
            <div v-if="photo.camera" class="photo-fact">
              <dt>{{ t("photo.facts.camera") }}</dt>
              <dd data-directus-field="camera">{{ photo.camera }}</dd>
            </div>
            <div v-if="photo.lens" class="photo-fact">
              <dt>{{ t("photo.facts.lens") }}</dt>
              <dd data-directus-field="lens">{{ photo.lens }}</dd>
            </div>
            <div v-if="orientationLabel" class="photo-fact">
              <dt>{{ t("photo.facts.frame") }}</dt>
              <dd>{{ orientationLabel }}<template v-if="dimensionsLabel">, {{ dimensionsLabel }} px</template></dd>
            </div>
            <div v-if="photo.hasMotion" class="photo-fact">
              <dt>{{ t("photo.facts.motion") }}</dt>
              <dd>{{ t("photo.motionFact", photo.motionFrameCount) }}</dd>
            </div>
            <div v-if="photo.shotCount" class="photo-fact">
              <dt>{{ t("photo.facts.shots") }}</dt>
              <dd>{{ t("photo.shotsFact", { n: photo.shotCount }) }}</dd>
            </div>
            <div v-if="photo.tags.length" class="photo-fact">
              <dt>{{ t("photo.facts.tags") }}</dt>
              <dd>{{ photo.tags.join(", ") }}</dd>
            </div>
          </dl>

          <nav v-if="setContext && (prevInSet || nextInSet)" class="photo-prev-next" :aria-label="t('photo.setNavLabel')">
            <NuxtLink
              v-if="prevInSet"
              :to="`/photos/${prevInSet.slug}?from=${fromSet}`"
              class="photo-step"
              rel="prev"
            >
              <span class="label">{{ t("photo.previous") }}</span>
              <span class="photo-step-title">{{ prevInSet.title }}</span>
            </NuxtLink>
            <span v-else />
            <NuxtLink
              v-if="nextInSet"
              :to="`/photos/${nextInSet.slug}?from=${fromSet}`"
              class="photo-step photo-step--next"
              rel="next"
            >
              <span class="label">{{ t("photo.next") }}</span>
              <span class="photo-step-title">{{ nextInSet.title }}</span>
            </NuxtLink>
          </nav>
        </div>
      </article>

      <section v-if="stillGallery.length > 1" class="photo-strip-section" aria-labelledby="shots-title">
        <div class="section-head">
          <h2 id="shots-title" class="photo-strip-title">{{ t("photo.sameMoment") }}</h2>
          <p class="section-meta">{{ t("photo.sameMomentMeta", stillGallery.length) }}</p>
        </div>
        <ol class="filmstrip">
          <li v-for="(still, index) in stillGallery" :key="still.key">
            <button
              type="button"
              class="filmstrip-frame"
              data-cursor="photo"
              :class="{ 'is-active': index === selectedStillIndex }"
              :aria-pressed="index === selectedStillIndex"
              @click="selectStill(index)"
            >
              <PhotoAsset
                :src="still.image?.previewUrl || still.image?.url"
                :srcset="still.image?.previewSrcset || still.image?.srcset"
                sizes="9rem"
                :fallback-src="still.image?.fallbackUrl"
                :alt="still.image?.alt || still.label || ''"
                aspect-ratio="1 / 1"
              />
              <span class="caption">{{ t("photos.frameCaption", { number: frameNumber(index + 1), title: still.label }) }}</span>
            </button>
          </li>
        </ol>
      </section>

      <section v-if="photo.hasMotion && motionStrip.length" class="photo-strip-section" aria-labelledby="motion-title">
        <div class="section-head">
          <h2 id="motion-title" class="photo-strip-title">{{ t("photo.theMoment") }}</h2>
          <i18n-t keypath="photo.momentMeta" tag="p" class="section-meta" scope="global" :plural="motionStrip.length">
            <template #play><button type="button" class="photo-inline-button" @click="openViewer('motion')">{{ t("photo.playThem") }}</button></template>
          </i18n-t>
        </div>
        <ol class="filmstrip filmstrip--motion">
          <li v-for="(frame, index) in motionStrip" :key="frame.id">
            <button
              type="button"
              class="filmstrip-frame"
              data-cursor="photo"
              :aria-label="t('photo.playFromFrame', { number: index + 1 })"
              @click="openViewer('motion')"
            >
              <PhotoAsset
                :src="frame.image?.previewUrl || frame.image?.url"
                :srcset="frame.image?.previewSrcset || frame.image?.srcset"
                sizes="7rem"
                :fallback-src="frame.image?.fallbackUrl"
                :alt="frame.image?.alt || ''"
                aspect-ratio="1 / 1"
              />
              <span class="caption">fr. {{ frameNumber(index + 1) }}</span>
            </button>
          </li>
        </ol>
      </section>

      <section v-if="photo.sets?.length || photo.timelines?.length" class="photo-strip-section" aria-labelledby="part-of-title">
        <h2 id="part-of-title" class="photo-strip-title">{{ t("photo.partOf") }}</h2>
        <ul class="index">
          <li v-for="set in photo.sets" :key="`set-${set.slug}`" class="index-row">
            <NuxtLink :to="`/photosets/${set.slug}`" class="index-link">
              <span class="index-title photo-index-title">{{ set.title }}</span>
              <span class="index-leader" aria-hidden="true" />
              <span class="index-kind">{{ t("photo.kindSet") }}</span>
            </NuxtLink>
          </li>
          <li v-for="timeline in photo.timelines" :key="`timeline-${timeline.slug}`" class="index-row">
            <NuxtLink :to="`/timelines/${timeline.slug}`" class="index-link">
              <span class="index-title photo-index-title">{{ timeline.title }}</span>
              <span class="index-leader" aria-hidden="true" />
              <span class="index-kind">{{ t("photo.kindTimeline") }}</span>
            </NuxtLink>
          </li>
        </ul>
      </section>

      <ClientOnly>
        <PhotoViewerModal
          v-model:open="viewerOpen"
          :gallery="viewerGallery"
          :initial-index="viewerInitialIndex"
          :initial-mode="viewerMode"
        />
      </ClientOnly>
    </template>
  </main>
</template>

<style scoped>
  .photo-page {
    /* The photo wants the room; trim the top a little. */
    padding-top: clamp(1.25rem, 3vw, 2rem);
  }

  /* ── Breadcrumb line ─────────────────────────── */
  .photo-crumbs {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.25rem 0.6rem;
    margin-bottom: clamp(1.25rem, 3vw, 2rem);
    font-family: var(--font-mono);
    font-size: 0.8125rem;
    color: var(--color-faint);
  }

  .photo-crumbs .text-link {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
  }

  .photo-crumbs-count {
    color: var(--color-faint);
  }

  /* ── Loading ─────────────────────────────────── */
  .photo-loading {
    display: grid;
    gap: 0.75rem;
  }

  .photo-loading-frame {
    width: 100%;
    aspect-ratio: 3 / 2;
    max-height: 80dvh;
    background: var(--color-ink-raised);
  }

  /* ── Photo + text ────────────────────────────── */
  .photo-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: clamp(2rem, 4vw, 3.5rem);
    padding-bottom: clamp(3.5rem, 7vw, 6rem);
  }

  .photo-figure {
    margin: 0;
    display: grid;
    align-content: start;
    gap: 0.25rem;
    min-width: 0;
  }

  .photo-frame {
    position: relative;
    overflow: hidden;
    background: var(--color-ink-raised);
  }

  .photo-frame--sized {
    width: min(100%, calc(min(86dvh, 64rem) * var(--photo-frame-ratio, 1)));
    max-height: min(86dvh, 64rem);
  }

  .photo-frame-open {
    display: block;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: zoom-in;
  }

  .photo-frame-open:focus-visible {
    outline-offset: -2px;
  }

  .photo-frame :deep(.motion-photo-player),
  .photo-frame :deep(.photo-asset) {
    width: 100%;
    height: 100%;
  }

  .photo-frame :deep(.photo-asset img:not(.photo-asset-blur-preview)) {
    background: transparent;
  }

  .photo-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 1.25rem;
    font-family: var(--font-mono);
    font-size: 0.8125rem;
    color: var(--color-faint);
  }

  .photo-actions-label {
    flex: 1 1 100%;
    padding-top: 0.5rem;
    color: var(--color-faint);
  }

  .photo-action,
  .photo-inline-button {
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

  .photo-inline-button {
    display: inline;
    min-height: 0;
  }

  .photo-action:hover,
  .photo-inline-button:hover {
    text-decoration-color: var(--color-marker);
  }

  .photo-shot-note {
    margin: 0.25rem 0 0;
    max-width: 60ch;
    color: var(--color-muted);
    font-size: 1rem;
  }

  .photo-text {
    min-width: 0;
    display: grid;
    align-content: start;
    gap: 1.75rem;
  }

  .photo-title {
    font-size: clamp(2.5rem, 6vw, 5.25rem);
    line-height: 0.92;
  }

  .photo-description {
    max-width: 60ch;
  }

  .photo-description p {
    margin: 0;
  }

  /* ── Mono definition list on hairlines ───────── */
  .photo-facts {
    margin: 0;
    border-bottom: 1px solid var(--color-rule);
    font-family: var(--font-mono);
    font-size: 0.8125rem;
    line-height: 1.5;
  }

  .photo-fact {
    display: grid;
    grid-template-columns: 6.5rem minmax(0, 1fr);
    gap: 1rem;
    padding: 0.65rem 0;
    border-top: 1px solid var(--color-rule);
  }

  .photo-fact dt {
    color: var(--color-faint);
  }

  .photo-fact dd {
    margin: 0;
    color: var(--color-paper);
    overflow-wrap: anywhere;
  }

  /* ── Prev / next in a set ────────────────────── */
  .photo-prev-next {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1.5rem;
  }

  .photo-step {
    display: grid;
    gap: 0.1rem;
    min-height: 2.75rem;
    color: var(--color-paper);
    text-decoration: none;
  }

  .photo-step--next {
    text-align: right;
  }

  .photo-step-title {
    font-weight: 600;
    line-height: 1.25;
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.18em;
  }

  .photo-step:hover .photo-step-title {
    text-decoration-color: var(--color-marker);
  }

  @media (min-width: 64rem) {
    .photo-layout--upright {
      grid-template-columns: auto minmax(18rem, 1fr);
      align-items: start;
    }

    .photo-layout--upright .photo-text {
      position: sticky;
      top: 5.5rem;
    }

    .photo-layout:not(.photo-layout--upright) .photo-text {
      grid-template-columns: minmax(0, 1.2fr) minmax(16rem, 0.8fr);
      column-gap: clamp(2rem, 5vw, 4.5rem);
    }

    .photo-layout:not(.photo-layout--upright) .photo-title {
      grid-column: 1 / -1;
    }

    .photo-layout:not(.photo-layout--upright) .photo-description {
      grid-column: 1;
    }

    .photo-layout:not(.photo-layout--upright) .photo-facts,
    .photo-layout:not(.photo-layout--upright) .photo-prev-next {
      grid-column: 2;
    }
  }

  /* ── Filmstrips ──────────────────────────────── */
  .photo-strip-section {
    padding-bottom: clamp(3.5rem, 7vw, 6rem);
  }

  .photo-strip-section .section-head {
    margin-bottom: 1.25rem;
  }

  .photo-strip-title {
    margin: 0 0 1.25rem;
    font-weight: 800;
    font-size: clamp(1.75rem, 3vw, 2.5rem);
    line-height: 1;
    letter-spacing: -0.04em;
  }

  .photo-strip-section .section-head .photo-strip-title {
    margin: 0;
  }

  .filmstrip {
    display: flex;
    gap: 0.75rem;
    margin: 0;
    padding: 0 0 0.75rem;
    list-style: none;
    overflow-x: auto;
    scrollbar-width: thin;
  }

  .filmstrip > li {
    flex: 0 0 9rem;
  }

  .filmstrip--motion > li {
    flex-basis: 7rem;
  }

  .filmstrip-frame {
    display: grid;
    gap: 0.4rem;
    width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }

  .filmstrip-frame :deep(.photo-asset) {
    opacity: 0.6;
    transition: opacity 0.15s ease;
  }

  .filmstrip-frame:hover :deep(.photo-asset),
  .filmstrip--motion .filmstrip-frame :deep(.photo-asset),
  .filmstrip-frame.is-active :deep(.photo-asset) {
    opacity: 1;
  }

  .filmstrip-frame.is-active .caption {
    color: var(--color-paper);
  }

  .filmstrip-frame.is-active .caption::before {
    content: "";
    display: block;
    height: 2px;
    margin-bottom: 0.35rem;
    background: var(--color-paper);
  }

  .photo-index-title {
    font-size: clamp(1.4rem, 2.4vw, 2rem);
  }
</style>
