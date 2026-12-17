<script setup lang="ts">
  import { computed, onBeforeUnmount, onMounted, ref, watch, type WatchStopHandle } from "vue";

  import Lanyard, {
    type Activity,
    type ActivityData,
    type Emoji,
    type Profile,
    type Timestamps,
  } from "~/src/lanyard";

  const { t, te } = useI18n();
  const route = useRoute();
  const id = route.params.id as string;

  // Starts at 0 on both server and client so hydration matches; the clock starts on mount.
  const currentTime = ref(0);

  const { data: presence } = await useFetch<{ success: boolean; data?: ActivityData }>(
    `https://api.lanyard.rest/v1/users/${encodeURIComponent(id)}`,
    { key: `lanyard-presence-${id}`, timeout: 8000 }
  );
  const { data: profile } = await useFetch<{ user: Profile }>(
    `https://dcdn.dstn.to/profile/${encodeURIComponent(id)}`,
    { key: `lanyard-profile-${id}`, timeout: 8000 }
  );

  // Live updates from the socket replace the server-rendered snapshot.
  const live = ref<ActivityData>();
  const data = computed<ActivityData | undefined>(() => live.value ?? presence.value?.data ?? undefined);
  const activities = computed<Activity[]>(() => (data.value?.activities ?? []).filter((a) => a.type !== 4));

  const displayName = computed(() =>
    data.value ? data.value.discord_user.global_name ?? data.value.discord_user.username : ""
  );

  useSeoMeta({
    title: () => (displayName.value ? t("lanyard.seoTitle", { name: displayName.value }) : t("lanyard.seoTitleFallback")),
  });

  const showUserCard = useCookie("showUserCard", {
    default: () => true,
  });

  const toggleShowUserCard = () => {
    showUserCard.value = !showUserCard.value;
  };

  let lanyard: ReturnType<typeof Lanyard> | undefined;
  let stopLiveWatch: WatchStopHandle | undefined;
  let timerInterval: ReturnType<typeof setInterval> | undefined;

  onMounted(() => {
    currentTime.value = Date.now();
    timerInterval = setInterval(() => (currentTime.value = Date.now()), 500);

    lanyard = Lanyard(id);
    stopLiveWatch = watch(lanyard.data, (newData) => {
      if (newData?.discord_user) live.value = newData;
    });
  });

  onBeforeUnmount(() => {
    if (timerInterval !== undefined) clearInterval(timerInterval);
    stopLiveWatch?.();
    lanyard?.dispose();
  });

  const ActivityType: { [key: number]: string } = {
    0: "playing",
    1: "streaming",
    2: "listening",
    3: "watching",
    5: "competing",
    6: "hang",
  };
  function getActivityType(key: number): string {
    const type = ActivityType[key];
    return type ? t(`lanyard.activity.${type}`) : "";
  }

  const statusText = (status: ActivityData["discord_status"]) => t(`lanyard.status.${status}`);

  const platforms = computed(() => {
    if (!data.value) return "";
    return [
      data.value.active_on_discord_desktop && t("lanyard.platform.desktop"),
      data.value.active_on_discord_mobile && t("lanyard.platform.mobile"),
      data.value.active_on_discord_web && t("lanyard.platform.web"),
    ]
      .filter(Boolean)
      .join(", ");
  });

  const Avatar = computed(() => {
    let avi = "embed/avatars/2.png";
    if (data.value) {
      const { discord_user } = data.value;
      if (discord_user.avatar) avi = `avatars/${discord_user.id}/${discord_user.avatar}.png?size=256`;
    }
    return `https://cdn.discordapp.com/${avi}`;
  });

  const bannerStyle = computed(() => {
    const user = profile.value?.user;
    if (!data.value || !user || (!user.banner && !user.banner_color)) return null;

    return {
      backgroundImage: user.banner
        ? `url('https://dcdn.dstn.to/banners/${data.value.discord_user.id}?size=600')`
        : undefined,
      backgroundColor: user.banner_color || undefined,
    };
  });

  /** Hang status ids mapped to their message keys. */
  const hangKeys: { [key: string]: string } = {
    eating: "eating",
    gaming: "gaming",
    chilling: "chilling",
    focusing: "focusing",
    brb: "brb",
    "in-transit": "inTransit",
    watching: "watching",
  };
  function hangText(state: string): string | undefined {
    const key = hangKeys[state];
    return key && te(`lanyard.hang.${key}`) ? t(`lanyard.hang.${key}`) : undefined;
  }

  const getAssetImageUrl = (applicationId: string | number, asset: string | Emoji | undefined) => {
    if (asset && typeof asset !== "string")
      return `https://cdn.discordapp.com/emojis/${asset.id}.${asset.animated ? "gif" : "webp"}?quality=lossless`;
    if (applicationId === 6) {
      return `/discord/hang/${asset}.svg`;
    }

    if (!asset) return `https://dcdn.dstn.to/app-icons/${applicationId}?size=600`;
    if (asset.startsWith("mp:external")) {
      const externalUrl = asset.replace("mp:", "");
      return `https://media.discordapp.net/${externalUrl}`;
    }

    if (asset.startsWith("spotify:")) {
      const externalUrl = asset.replace("spotify:", "");
      return `https://i.scdn.co/image/${externalUrl}`;
    }

    return `https://cdn.discordapp.com/app-assets/${applicationId}/${asset}.png?size=600`;
  };

  function largeImageUrl(activity: Activity) {
    return getAssetImageUrl(
      activity.application_id ?? activity.type,
      activity.assets?.large_image ?? activity.assets?.small_image ?? activity.emoji ?? activity.state
    );
  }

  /** Details first, then state (hang statuses translated, "custom" hidden). */
  function activityLines(activity: Activity): string[] {
    const state =
      activity.state && (activity.type !== 6 || activity.state !== "custom")
        ? activity.type === 6
          ? hangText(activity.state) ?? activity.state
          : activity.state
        : "";

    return [activity.details, state].filter((line): line is string => Boolean(line));
  }

  function largeImageAlt(activity: Activity) {
    if (activity.assets?.large_text) return activity.assets.large_text;
    if (activity.type === 6) return activityLines(activity)[0] || activity.name;
    return activity.emoji?.name || activity.name;
  }

  const formatTime = (time: Date) =>
    `${time.getUTCHours() ? time.getUTCHours().toString().padStart(2, "0") + ":" : ""}${time
      .getUTCMinutes()
      .toString()
      .padStart(2, "0")}:${time.getUTCSeconds().toString().padStart(2, "0")}`;

  function getTime(timestamps: Timestamps): string {
    let { start, end } = timestamps;
    start = Math.round(start / 10) * 10;
    end = Math.round(end / 10) * 10;
    if (currentTime.value <= start) start = currentTime.value;
    if (end <= currentTime.value) end = currentTime.value;

    let elapsedTime = new Date(currentTime.value - start);
    let key = "lanyard.elapsed";
    if (end) {
      elapsedTime = new Date(end - currentTime.value);
      key = "lanyard.left";
    }
    return t(key, { time: formatTime(elapsedTime) });
  }

  const getTimeProgress = (timestamps?: Timestamps) => {
    if (!timestamps) return null;
    let { start, end } = timestamps;
    if (currentTime.value <= start) start = currentTime.value;
    const elapsedTime = new Date(currentTime.value - start);
    const endTime = new Date(end - start);
    const calc = ((elapsedTime.getTime() / endTime.getTime()) * 10000) / 100;
    return {
      start: formatTime(new Date(Math.min(elapsedTime.getTime(), endTime.getTime()))),
      end: formatTime(endTime),
      completion: Math.min(calc, 100),
    };
  };
</script>

<template>
  <main class="page lanyard">
    <template v-if="data?.discord_user">
      <section v-if="showUserCard" id="lanyard-card" class="profile">
        <div v-if="bannerStyle" class="profile-banner" :style="bannerStyle" aria-hidden="true" />
        <div class="profile-row">
          <img
            :src="Avatar"
            :alt="t('lanyard.avatarAlt', { name: displayName })"
            class="profile-avatar"
            width="128"
            height="128"
          >
          <div class="profile-text">
            <h1 class="page-title profile-name">{{ displayName }}</h1>
            <p class="section-meta">
              @{{ data.discord_user.username }} ·
              <i18n-t keypath="lanyard.statusOn" scope="global">
                <template #status>{{ statusText(data.discord_status) }}</template>
                <template #discord><span class="brand-discord">discord</span></template>
              </i18n-t><template v-if="platforms"> · {{ platforms }}</template>
            </p>
          </div>
        </div>
      </section>
      <h1 v-else class="sr-only">{{ displayName }}</h1>

      <p class="card-toggle">
        <button
          type="button"
          class="button"
          :aria-expanded="showUserCard ? 'true' : 'false'"
          @click="toggleShowUserCard"
        >
          {{ showUserCard ? t("lanyard.hideCard") : t("lanyard.showCard") }}
        </button>
      </p>

      <section class="activities" aria-labelledby="activities-title">
        <h2 id="activities-title" class="section-title">{{ t("lanyard.rightNow") }}</h2>

        <ul v-if="activities.length" class="activity-list">
          <li v-for="activity in activities" :key="activity.id" class="activity">
            <div class="activity-art">
              <img
                :src="largeImageUrl(activity)"
                :alt="largeImageAlt(activity)"
                :title="activity.assets?.large_text"
                class="activity-image"
                width="96"
                height="96"
                loading="lazy"
                decoding="async"
              >
              <img
                v-if="activity.assets?.small_image"
                :src="getAssetImageUrl(activity.application_id, activity.assets.small_image)"
                :alt="activity.assets.small_text || ''"
                :title="activity.assets.small_text"
                class="activity-badge"
                width="32"
                height="32"
                loading="lazy"
                decoding="async"
              >
            </div>

            <div class="activity-text">
              <p class="label activity-kind">
                {{ getActivityType(activity.type) }}
                <span
                  v-if="activity.type !== 6"
                  :class="{ 'brand-spotify': activity.name === 'Spotify' }"
                >{{ activity.name }}</span>
              </p>
              <p class="activity-title" :title="activityLines(activity)[0] || activity.name">
                {{ activityLines(activity)[0] || activity.name }}
              </p>
              <p v-if="activityLines(activity)[1]" class="activity-state" :title="activityLines(activity)[1]">
                {{ activityLines(activity)[1] }}
              </p>

              <template v-if="activity.timestamps && currentTime">
                <div v-if="activity.timestamps.start && activity.timestamps.end" class="activity-progress">
                  <span class="progress-track" aria-hidden="true">
                    <span
                      class="progress-fill"
                      :style="{ width: `${getTimeProgress(activity.timestamps)?.completion}%` }"
                    />
                  </span>
                  <span class="label progress-times">
                    <span>{{ getTimeProgress(activity.timestamps)?.start }}</span>
                    <span>{{ getTimeProgress(activity.timestamps)?.end }}</span>
                  </span>
                </div>
                <p v-else class="label">{{ getTime(activity.timestamps) }}</p>
              </template>
            </div>
          </li>
        </ul>
        <p v-else class="section-meta">{{ t("lanyard.idle") }}</p>
      </section>
    </template>

    <template v-else>
      <h1 class="page-title">{{ t("lanyard.emptyTitle") }}</h1>
      <p class="page-lede empty-lede">{{ t("lanyard.emptyLede") }}</p>
      <p class="section-meta">
        <i18n-t keypath="lanyard.emptyHint" scope="global">
          <template #server>
            <a href="https://discord.gg/lanyard" target="_blank" rel="noopener">{{ t("lanyard.emptyServer") }}</a>
          </template>
        </i18n-t>{{ " " }}
        <NuxtLink to="/" class="text-link">{{ t("lanyard.backHome") }}</NuxtLink>
      </p>
    </template>
  </main>
</template>

<style scoped>
  .lanyard {
    max-width: 56rem;
  }

  /* ── Profile ───────────────────────────────────── */
  .profile-banner {
    aspect-ratio: 600 / 212;
    background-size: cover;
    background-position: center;
    margin-bottom: 1.5rem;
  }

  .profile-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 1.25rem 1.75rem;
  }

  .profile-avatar {
    width: clamp(5rem, 14vw, 8rem);
    height: auto;
    aspect-ratio: 1;
    object-fit: cover;
    display: block;
    background: var(--color-rule);
  }

  .profile-text {
    flex: 1 1 18rem;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .profile-name {
    font-size: clamp(2.75rem, 8vw, 6.5rem);
  }

  /* Discord blurple is under 4.5:1 on ink, so it only marks the word, never colours it. */
  .brand-discord {
    color: var(--color-paper);
    text-decoration: underline;
    text-decoration-color: #5865f2;
    text-decoration-thickness: 2px;
    text-underline-offset: 0.2em;
  }

  .brand-spotify {
    color: #1ed760;
  }

  .card-toggle {
    margin: 1.75rem 0 clamp(3.5rem, 7vw, 5.5rem);
  }

  /* ── Activities ────────────────────────────────── */
  .activity-list {
    list-style: none;
    margin: 0;
    padding: 0;
    border-bottom: 1px solid var(--color-rule);
  }

  .activity {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 1.25rem;
    padding: 1.4rem 0;
    border-top: 1px solid var(--color-rule);
  }

  .activity-art {
    position: relative;
    width: clamp(4.5rem, 16vw, 6rem);
    aspect-ratio: 1;
  }

  .activity-image {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    background: var(--color-rule);
  }

  .activity-badge {
    position: absolute;
    right: -0.4rem;
    bottom: -0.4rem;
    width: 2rem;
    height: 2rem;
    object-fit: cover;
    background: var(--color-ink);
    outline: 3px solid var(--color-ink);
  }

  .activity-text {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }

  .activity-kind {
    color: var(--color-muted);
  }

  .activity-title,
  .activity-state {
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .activity-title {
    font-weight: 700;
    font-size: clamp(1.25rem, 2.4vw, 1.6rem);
    line-height: 1.2;
    letter-spacing: -0.02em;
  }

  .activity-state {
    color: var(--color-muted);
  }

  .activity-progress {
    margin-top: 0.6rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .progress-track {
    display: block;
    height: 2px;
    background: var(--color-rule);
  }

  .progress-fill {
    display: block;
    height: 100%;
    background: var(--color-paper);
    transition: width 0.5s linear;
  }

  .progress-times {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
  }

  .empty-lede {
    margin: 2rem 0 1rem;
  }
</style>
