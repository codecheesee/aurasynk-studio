// Lenis is optional: native scrolling is always the fallback.
const finePointer = window.matchMedia(
  "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)"
);
let lenis;
let loader;

async function syncScrollPreference() {
  if (!finePointer.matches) {
    lenis?.destroy();
    lenis = undefined;
    return;
  }
  if (lenis) return;
  try {
    const { default: Lenis } = await (loader ??= import("./assets/lenis-1.3.30.mjs"));
    if (!finePointer.matches || lenis) return;
    lenis = new Lenis({
      autoRaf: true,
      lerp: 0.18,
      smoothWheel: true,
      syncTouch: false,
      anchors: false,
      respectReducedMotion: true,
      stopInertiaOnNavigate: true,
      prevent: (node) => Boolean(node.closest?.("dialog, #primaryNav, input, select, textarea")),
    });
  } catch {
    // An unavailable module must never block native scrolling.
  }
}

finePointer.addEventListener("change", syncScrollPreference);
syncScrollPreference();
