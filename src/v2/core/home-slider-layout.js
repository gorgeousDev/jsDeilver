import { setHomeMobileBreakpoint } from "./home-mobile-breakpoint.js";

export function initHomeSliderLayout({ dom, window }) {
  const cleanups = new Map();
  const sliderObservers = new Map();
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
    const cleanup = cleanups.get(swiper);
    if (cleanup) {
      const currentSlidesPerView = swiper.params.breakpoints?.["0"]?.slidesPerView;
      const originalSlidesPerView = swiper.originalParams.breakpoints?.["0"]?.slidesPerView;
      if (
        currentSlidesPerView === slidesPerView &&
        originalSlidesPerView === slidesPerView
      ) {
        return true;
      }
      cleanup();
      cleanups.delete(swiper);
    }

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

  function observeSlider(slider) {
    if (!slider || sliderObservers.has(slider)) return;
    const main = slider.closest("main");
    if (
      !main?.querySelector(".home_slider_card") ||
      !slider.querySelector(".default_category_card, .fasty_product_card")
    ) {
      return;
    }

    sliderObservers.set(
      slider,
      dom.observe(slider, () => schedule(slider), {
        childList: false,
        subtree: false,
        attributes: true,
        attributeFilter: ["class"]
      })
    );
  }

  function scheduleSlider(slider) {
    observeSlider(slider);
    schedule(slider);
  }

  const stopSliderSubscription = dom.subscribe(".home_slider_container", scheduleSlider);
  const stopCardSubscription = dom.subscribe(
    ".default_category_card, .fasty_product_card",
    (card) => scheduleSlider(card.closest(".home_slider_container"))
  );
  const stopHomeBannerSubscription = dom.subscribe(".home_slider_card", (banner) => {
    const main = banner.closest("main");
    if (!main) return;
    for (const slider of main.querySelectorAll(".home_slider_container")) {
      scheduleSlider(slider);
    }
  });

  return () => {
    stopSliderSubscription();
    stopCardSubscription();
    stopHomeBannerSubscription();
    for (const cleanup of sliderObservers.values()) cleanup();
    for (const frame of pendingFrames.values()) window.cancelAnimationFrame(frame);
    for (const cleanup of cleanups.values()) cleanup();
    sliderObservers.clear();
    pendingFrames.clear();
    cleanups.clear();
  };
}
