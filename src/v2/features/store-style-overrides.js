import storeOverridesCss from "../styles/store-overrides.css";
import { setHomeMobileBreakpoint } from "../core/home-mobile-breakpoint.js";

export function initStoreStyleOverrides({ dom, styles, window }) {
  const removeStyles = styles.add("akkad-v2-store-overrides-css", storeOverridesCss);
  const cleanups = new Map();
  const pendingFrames = new Map();

  function configure(slider) {
    const main = slider.closest("main");
    if (!main?.querySelector(".home_slider_card")) return true;

    const slidesPerView = slider.querySelector(".default_category_card, .fasty_product_card")
      ? 2.2
      : null;
    if (slidesPerView === null) return true;

    const swiper = slider.swiper;
    if (!swiper) return false;
    if (cleanups.has(swiper)) return true;

    cleanups.set(
      swiper,
      setHomeMobileBreakpoint(swiper, slidesPerView, window.innerWidth <= 768)
    );
    return true;
  }

  function schedule(slider, retries = 2) {
    if (!slider || pendingFrames.has(slider)) return;

    const frame = window.requestAnimationFrame(() => {
      pendingFrames.delete(slider);
      if (!slider.isConnected) return;
      if (!configure(slider) && retries > 0) schedule(slider, retries - 1);
    });
    pendingFrames.set(slider, frame);
  }

  const stopSliderSubscription = dom.subscribe(".home_slider_container", schedule);
  const stopCardSubscription = dom.subscribe(
    ".default_category_card, .fasty_product_card",
    (card) => schedule(card.closest(".home_slider_container"))
  );
  const stopHomeBannerSubscription = dom.subscribe(".home_slider_card", (banner) => {
    const main = banner.closest("main");
    if (!main) return;
    for (const slider of main.querySelectorAll(".home_slider_container")) {
      schedule(slider);
    }
  });

  return () => {
    stopSliderSubscription();
    stopCardSubscription();
    stopHomeBannerSubscription();
    for (const frame of pendingFrames.values()) window.cancelAnimationFrame(frame);
    for (const cleanup of cleanups.values()) cleanup();
    pendingFrames.clear();
    cleanups.clear();
    removeStyles();
  };
}
