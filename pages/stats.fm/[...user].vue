<script setup lang="ts">
  import { computed, ref, watch } from "vue";

  type artists = {
    id: number;
    name: string;
  }[];

  interface Track {
    streams: number;
    playedMs: number;
    track: {
      id: number;
      name: string;
      artists: artists;
      albums: {
        image: string;
      }[];
    };
  }
  interface Album {
    id: number;
    streams: number;
    playedMs: number;
    album: {
      id: number;
      name: string;
      artists: artists;
      image: string;
    };
  }
  interface Artist {
    id: number;
    streams: number;
    playedMs: number;
    artist: {
      id: number;
      name: string;
      image: string;
    };
  }
  interface User {
    displayName: string;
    image: string;
  }

  /** One row of the index, whatever the stat mode. */
  interface StatRow {
    id: number;
    href: string;
    title: string;
    sub: string | null;
    image: string | null;
    streams: number;
    playedMs: number;
  }

  const { t } = useI18n();

  const rangeModes = [{ id: "today" }, { id: "weeks" }, { id: "months" }, { id: "lifetime" }];
  const statModes = [{ id: "genres" }, { id: "tracks" }, { id: "artists" }, { id: "albums" }];

  const route = useRoute();
  const userParam = route.params.user;
  const userId = String(Array.isArray(userParam) ? userParam[0] : userParam);

  const range = ref("months");
  const stats = ref("tracks");
  const setActiveTab = (newRange: string) => {
    range.value = newRange;
  };
  const setActiveStats = (newStats: string) => {
    stats.value = newStats;
  };
  const { data: user } = await useFetch<{ item: User }>(
    `https://api.stats.fm/api/v1/users/${userId}/`
  );

  const url = "https://stats.fm";

  useHead({
    title: () =>
      user.value ? t("statsfm.seoTitle", { name: user.value.item.displayName }) : t("statsfm.seoTitleNotFound"),
    meta: computed(() => [
      ...(user.value
        ? [
            {
              name: "description",
              content: t("statsfm.seoDescription", { name: user.value.item.displayName }),
            },
            { property: "og:image", content: user.value.item.image },
          ]
        : []),
      { name: "theme-color", content: "rgb(30 215 96)" },
    ]),

    link: [{ rel: "icon", type: "image/x-icon", href: "/statsfm.webp" }],
  });
  const {
    data: tracks,
    execute: fetchTracks,
    status: trackStatus,
  } = await useFetch<{
    items: Track[];
  }>(`https://api.stats.fm/api/v1/users/${userId}/top/tracks`, {
    query: { range },
    lazy: true,
    server: false,
  });
  const {
    data: artists,
    execute: fetchArtists,
    status: artistStatus,
  } = await useFetch<{
    items: Artist[];
  }>(`https://api.stats.fm/api/v1/users/${userId}/top/artists`, {
    query: { range },
    lazy: true,
    server: false,
    immediate: false,
  });
  const {
    data: albums,
    execute: fetchAlbums,
    status: albumStatus,
  } = await useFetch<{
    items: Album[];
  }>(`https://api.stats.fm/api/v1/users/${userId}/top/albums`, {
    query: { range },
    lazy: true,
    server: false,
    immediate: false,
  });

  // Artists and albums load the first time their tab is opened; range changes refetch via `query`.
  watch(stats, (mode) => {
    if (mode === "tracks" && trackStatus.value === "idle") fetchTracks();
    if (mode === "artists" && artistStatus.value === "idle") fetchArtists();
    if (mode === "albums" && albumStatus.value === "idle") fetchAlbums();
  });

  function calculateCombinedScore(streams: number, totalTime: number) {
    const streamWeight = 0.7 * streams;
    const timeWeight = 0.3 * (totalTime / 60000 / 2);

    return streamWeight + timeWeight;
  }

  const byScore = (a: { streams: number; playedMs: number }, b: { streams: number; playedMs: number }) =>
    calculateCombinedScore(b.streams, b.playedMs) - calculateCombinedScore(a.streams, a.playedMs);

  // Sorted copies, so the fetched data is never mutated during render.
  const sortedTracks = computed(() => [...(tracks.value?.items ?? [])].sort(byScore));
  const sortedArtists = computed(() => [...(artists.value?.items ?? [])].sort(byScore));
  const sortedAlbums = computed(() => [...(albums.value?.items ?? [])].sort(byScore));

  const rows = computed<StatRow[]>(() => {
    if (stats.value === "tracks") {
      return sortedTracks.value.map((item) => ({
        id: item.track.id,
        href: `${url}/track/${item.track.id}`,
        title: item.track.name,
        sub: item.track.artists[0]?.name ?? t("statsfm.unknown"),
        image: item.track.albums[0]?.image ?? null,
        streams: item.streams,
        playedMs: item.playedMs,
      }));
    }

    if (stats.value === "artists") {
      return sortedArtists.value.map((item) => ({
        id: item.artist.id,
        href: `${url}/artist/${item.artist.id}`,
        title: item.artist.name,
        sub: null,
        image: item.artist.image || null,
        streams: item.streams,
        playedMs: item.playedMs,
      }));
    }

    if (stats.value === "albums") {
      return sortedAlbums.value.map((item) => ({
        id: item.album.id,
        href: `${url}/album/${item.album.id}`,
        title: item.album.name,
        sub: item.album.artists[0]?.name ?? t("statsfm.unknown"),
        image: item.album.image || null,
        streams: item.streams,
        playedMs: item.playedMs,
      }));
    }

    return [];
  });

  const activeStatus = computed(() => {
    if (stats.value === "tracks") return trackStatus.value;
    if (stats.value === "artists") return artistStatus.value;
    if (stats.value === "albums") return albumStatus.value;
    return "success";
  });

  const isLoading = computed(
    () => !rows.value.length && (activeStatus.value === "idle" || activeStatus.value === "pending")
  );

  const contextLabel = computed(() => {
    const mode = rangeModes.find((r) => r.id === range.value)?.id ?? "lifetime";
    return t(`statsfm.context.${mode}`, { stats: t(`statsfm.stat.${stats.value}`) });
  });

  function formatTime(ms: number) {
    const minutes = Math.floor(ms / 60000);
    return t("statsfm.minutes", minutes);
  }

  const rank = (index: number) => String(index + 1).padStart(2, "0");
</script>

<template>
  <main class="page sfm">
    <!-- ── Not found ─────────────────────────── -->
    <template v-if="!user">
      <h1 class="page-title">{{ t("statsfm.notFoundTitle") }}</h1>
      <p class="page-lede sfm-empty-lede">{{ t("statsfm.notFoundLede") }}</p>
      <p class="section-meta"><NuxtLink to="/" class="text-link">{{ t("statsfm.backHome") }}</NuxtLink></p>
    </template>

    <template v-else>
      <header class="sfm-head">
        <img
          v-if="user.item.image"
          :src="user.item.image"
          :alt="t('statsfm.avatarAlt', { name: user.item.displayName })"
          class="sfm-avatar"
          width="128"
          height="128"
        >
        <div class="sfm-head-text">
          <h1 class="page-title sfm-name">{{ user.item.displayName }}</h1>
          <i18n-t keypath="statsfm.rankedBy" tag="p" class="section-meta" scope="global">
            <template #context>{{ contextLabel }}</template>
            <template #profile>
              <a :href="`${url}/${userId}`" target="_blank" rel="noopener" class="sfm-profile-link">
                <i18n-t keypath="statsfm.profileLink" scope="global">
                  <template #brand><span class="brand-statsfm">stats.fm</span></template>
                </i18n-t>
              </a>
            </template>
          </i18n-t>
        </div>
      </header>

      <div class="sfm-controls">
        <div class="sfm-group" role="group" :aria-label="t('statsfm.showGroup')">
          <span class="label sfm-group-label" aria-hidden="true">{{ t("statsfm.showLabel") }}</span>
          <button
            v-for="tab in statModes"
            :key="tab.id"
            type="button"
            class="sfm-option"
            :aria-pressed="stats === tab.id ? 'true' : 'false'"
            @click="setActiveStats(tab.id)"
          >{{ t(`statsfm.stat.${tab.id}`) }}</button>
        </div>
        <div class="sfm-group" role="group" :aria-label="t('statsfm.rangeGroup')">
          <span class="label sfm-group-label" aria-hidden="true">{{ t("statsfm.rangeLabel") }}</span>
          <button
            v-for="tab in rangeModes"
            :key="tab.id"
            type="button"
            class="sfm-option"
            :aria-pressed="range === tab.id ? 'true' : 'false'"
            @click="setActiveTab(tab.id)"
          >{{ t(`statsfm.range.${tab.id}`) }}</button>
        </div>
      </div>

      <section class="sfm-list" aria-live="polite" :aria-busy="isLoading ? 'true' : 'false'">
        <h2 class="sr-only">{{ contextLabel }}</h2>

        <p v-if="stats === 'genres'" class="section-meta">{{ t("statsfm.genresSoon") }}</p>
        <p v-else-if="isLoading" class="section-meta">{{ t("statsfm.loading") }}</p>
        <p v-else-if="activeStatus === 'error'" class="section-meta">{{ t("statsfm.error") }}</p>
        <p v-else-if="!rows.length" class="section-meta">{{ t("statsfm.empty") }}</p>

        <ol v-else class="index sfm-index">
          <li v-for="(row, index) in rows" :key="row.id" class="index-row sfm-row">
            <a :href="row.href" target="_blank" rel="noopener" class="sfm-link">
              <img
                v-if="row.image"
                :src="row.image"
                alt=""
                class="sfm-art"
                width="64"
                height="64"
                loading="lazy"
                decoding="async"
              >
              <span v-else class="sfm-art" aria-hidden="true" />
              <span class="sfm-body">
                <span class="index-link sfm-line">
                  <span class="sfm-rank">{{ rank(index) }}</span>
                  <span class="index-title sfm-title">{{ row.title }}</span>
                  <span class="index-leader" aria-hidden="true" />
                  <span class="index-kind">{{ t("statsfm.plays", row.streams) }}</span>
                </span>
                <span class="index-desc sfm-desc">
                  <template v-if="row.sub">{{ row.sub }} · </template>{{ formatTime(row.playedMs) }}
                </span>
              </span>
            </a>
          </li>
        </ol>
      </section>
    </template>
  </main>
</template>

<style scoped>
  .sfm-empty-lede {
    margin: 2rem 0 1rem;
  }

  /* ── Header ─────────────────────────────────── */
  .sfm-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 1.25rem 1.75rem;
    margin-bottom: clamp(2.5rem, 5vw, 4rem);
  }

  .sfm-avatar {
    width: clamp(5rem, 14vw, 8rem);
    height: auto;
    aspect-ratio: 1;
    object-fit: cover;
    display: block;
    background: var(--color-rule);
  }

  .sfm-head-text {
    flex: 1 1 18rem;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .sfm-name {
    font-size: clamp(2.75rem, 8vw, 6.5rem);
  }

  .sfm-profile-link {
    color: var(--color-paper);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.18em;
  }

  .sfm-profile-link:hover {
    text-decoration-color: var(--color-marker);
  }

  /* Spotify green, only on the service's name. */
  .brand-statsfm {
    color: #1ed760;
  }

  /* ── Controls: two short rows of words ───────── */
  .sfm-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 2.5rem;
    padding: 0.5rem 0;
    margin-bottom: 1.5rem;
    border-top: 1px solid var(--color-rule);
    border-bottom: 1px solid var(--color-rule);
    background: var(--color-ink);
  }

  @media (min-width: 48rem) {
    .sfm-controls {
      position: sticky;
      top: 3.5rem;
      z-index: 10;
    }
  }

  .sfm-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 1rem;
  }

  .sfm-group-label {
    margin-right: 0.25rem;
  }

  .sfm-option {
    min-height: 2.75rem;
    padding: 0 0.1rem;
    border: 0;
    background: transparent;
    color: var(--color-muted);
    font-family: var(--font-display);
    font-size: 1.125rem;
    font-weight: 600;
    letter-spacing: -0.01em;
    cursor: pointer;
    text-decoration: underline;
    text-decoration-color: transparent;
    text-decoration-thickness: 2px;
    text-underline-offset: 0.3em;
  }

  .sfm-option:hover {
    color: var(--color-paper);
  }

  .sfm-option[aria-pressed="true"] {
    color: var(--color-paper);
    text-decoration-color: var(--color-paper);
  }

  /* ── Compact index with artwork ──────────────── */
  .sfm-row {
    padding: 0;
  }

  .sfm-link {
    display: grid;
    grid-template-columns: 3.5rem minmax(0, 1fr);
    align-items: center;
    gap: 1rem;
    padding: 0.8rem 0;
    color: var(--color-paper);
    text-decoration: none;
  }

  .sfm-art {
    display: block;
    width: 3.5rem;
    height: 3.5rem;
    object-fit: cover;
    background: var(--color-rule);
  }

  .sfm-body {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }

  .sfm-line {
    flex-wrap: nowrap;
  }

  .sfm-link:hover .index-leader {
    border-color: var(--color-marker);
  }

  .sfm-rank {
    flex: none;
    font-family: var(--font-mono);
    font-size: 0.8125rem;
    color: var(--color-faint);
  }

  .sfm-title {
    min-width: 0;
    font-size: clamp(1.15rem, 2vw, 1.5rem);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sfm-desc {
    display: block;
    font-size: 0.9375rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
