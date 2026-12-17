<script setup lang="ts">
  import { onBeforeUnmount, onMounted, ref } from "vue";
  import { gsap } from "gsap";

  /**
   * A dot that tracks the pointer and a ring that chases it on a damped spring.
   * Over links the ring snaps around the element and morphs to its shape;
   * over photos (data-cursor="photo") it becomes a "view" disc.
   * Only mounts for fine pointers without reduced motion; everyone else keeps their own cursor.
   */

  type Spring = { x: number; v: number };

  const STIFFNESS = 0.16;
  const DAMPING = 0.68;
  const FREE_SIZE = 32;
  const PHOTO_SIZE = 76;

  const active = ref(false);
  const ring = ref<HTMLDivElement | null>(null);
  const dot = ref<HTMLDivElement | null>(null);
  const label = ref("");
  const mode = ref<"free" | "link" | "photo" | "text">("free");

  const pointer = { x: -100, y: -100, visible: false };
  const springs: Record<"x" | "y" | "w" | "h" | "r", Spring> = {
    x: { x: -100, v: 0 },
    y: { x: -100, v: 0 },
    w: { x: FREE_SIZE, v: 0 },
    h: { x: FREE_SIZE, v: 0 },
    r: { x: FREE_SIZE / 2, v: 0 },
  };
  let snapTarget: Element | null = null;

  function step(spring: Spring, target: number, ratio: number) {
    spring.v += (target - spring.x) * STIFFNESS * ratio;
    spring.v *= Math.pow(DAMPING, ratio);
    spring.x += spring.v * ratio;
  }

  function tick() {
    const ratio = gsap.ticker.deltaRatio(60);
    let target = { x: pointer.x, y: pointer.y, w: FREE_SIZE, h: FREE_SIZE, r: FREE_SIZE / 2 };

    // Read before writing so the browser never has to re-run layout mid-frame.
    if (mode.value === "link" && snapTarget) {
      const rect = snapTarget.getBoundingClientRect();
      target = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        w: rect.width + 18,
        h: rect.height + 12,
        r: 6,
      };
    } else if (mode.value === "photo") {
      target = { ...target, w: PHOTO_SIZE, h: PHOTO_SIZE, r: PHOTO_SIZE / 2 };
    }

    step(springs.x, target.x, ratio);
    step(springs.y, target.y, ratio);
    step(springs.w, target.w, ratio);
    step(springs.h, target.h, ratio);
    step(springs.r, target.r, ratio);

    if (ring.value) {
      const { x, y, w, h, r } = springs;
      ring.value.style.transform = `translate3d(${x.x - w.x / 2}px, ${y.x - h.x / 2}px, 0)`;
      ring.value.style.width = `${w.x}px`;
      ring.value.style.height = `${h.x}px`;
      ring.value.style.borderRadius = `${Math.max(r.x, 0)}px`;
      ring.value.style.opacity = pointer.visible && mode.value !== "text" ? "1" : "0";
    }

    if (dot.value) {
      dot.value.style.transform = `translate3d(${pointer.x - 3}px, ${pointer.y - 3}px, 0)`;
      // The dot would sit on top of link text, so it only shows while the ring is free.
      dot.value.style.opacity = pointer.visible && mode.value === "free" ? "1" : "0";
    }
  }

  function onPointerMove(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;

    if (!pointer.visible) {
      // Start the ring where the pointer enters instead of flying in from the corner.
      springs.x.x = event.clientX;
      springs.y.x = event.clientY;
    }

    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.visible = true;
  }

  function onPointerOver(event: PointerEvent) {
    const target = event.target as Element | null;
    const field = target?.closest("input, textarea, select, [contenteditable='true']");
    const photo = target?.closest("[data-cursor='photo']");
    const link = target?.closest("a, button");

    if (field) {
      // Text fields keep the system caret; the ring would only get in the way.
      mode.value = "text";
      label.value = "";
      snapTarget = null;
    } else if (photo) {
      mode.value = "photo";
      label.value = "view";
      snapTarget = null;
    } else if (link) {
      mode.value = "link";
      label.value = "";
      snapTarget = link;
    } else {
      mode.value = "free";
      label.value = "";
      snapTarget = null;
    }
  }

  function onPointerLeave() {
    pointer.visible = false;
  }

  onMounted(() => {
    const canUse =
      window.matchMedia("(pointer: fine)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!canUse) return;

    active.value = true;
    document.body.classList.add("has-site-cursor");
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerover", onPointerOver, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    gsap.ticker.add(tick);
  });

  onBeforeUnmount(() => {
    if (!active.value) return;

    gsap.ticker.remove(tick);
    window.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerover", onPointerOver);
    document.documentElement.removeEventListener("pointerleave", onPointerLeave);
    document.body.classList.remove("has-site-cursor");
  });
</script>

<template>
  <div v-if="active" class="site-cursor" aria-hidden="true">
    <div ref="ring" class="site-cursor-ring" :class="`site-cursor-ring--${mode}`">
      <span class="site-cursor-label">{{ label }}</span>
    </div>
    <div ref="dot" class="site-cursor-dot" />
  </div>
</template>

<style>
  body.has-site-cursor,
  body.has-site-cursor * {
    cursor: none !important;
  }

  body.has-site-cursor :is(input, textarea, [contenteditable="true"]) {
    cursor: text !important;
  }

  body.has-site-cursor select {
    cursor: auto !important;
  }
</style>

<style scoped>
  .site-cursor {
    position: fixed;
    inset: 0;
    z-index: 70;
    pointer-events: none;
  }

  .site-cursor-ring,
  .site-cursor-dot {
    position: absolute;
    top: 0;
    left: 0;
    opacity: 0;
    will-change: transform;
    transition: opacity 0.2s ease, background-color 0.2s ease, border-color 0.2s ease;
  }

  .site-cursor-ring {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1.5px solid rgba(236, 232, 225, 0.55);
    contain: layout paint;
  }

  .site-cursor-ring--link {
    border-color: var(--color-marker);
  }

  .site-cursor-ring--photo {
    background: var(--color-marker);
    border-color: var(--color-marker);
  }

  .site-cursor-label {
    font-family: var(--font-mono);
    font-size: 0.75rem;
    color: var(--color-ink);
  }

  .site-cursor-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-marker);
  }
</style>
