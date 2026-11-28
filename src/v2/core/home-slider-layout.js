import { setHomeMobileBreakpoint } from "./home-mobile-breakpoint.js";

export function initHomeSliderLayout({ dom, window }) {
  const cleanups = new Map();
  const sectionStates = new Map();
  const sliderObservers = new Map();
  const pendingFrames = new Map();

  function createProductSkeleton(slider) {
    const skeleton = slider.ownerDocument.createElement("div");
    skeleton.className = "akkad-product-skeleton";
    skeleton.setAttribute("aria-hidden", "true");

    for (let index = 0; index < 3; index += 1) {
      const card = slider.ownerDocument.createElement("div");
      card.className = "akkad-product-skeleton__card";

      const image = slider.ownerDocument.createElement("div");
      image.className = "akkad-product-skeleton__image";
      card.appendChild(image);

      const title = slider.ownerDocument.createElement("div");
      title.className = "akkad-product-skeleton__title";
      for (let line = 0; line < 3; line += 1) {
        const titleLine = slider.ownerDocument.createElement("div");
        titleLine.className = "akkad-product-skeleton__line";
        title.appendChild(titleLine);
      }
      card.appendChild(title);

      const price = slider.ownerDocument.createElement("div");
      price.className = "akkad-product-skeleton__price";
      card.appendChild(price);

      const button = slider.ownerDocument.createElement("div");
      button.className = "akkad-product-skeleton__button";
      card.appendChild(button);
      skeleton.appendChild(card);
    }

    return skeleton;
  }

  function updateProductSection(slider) {
    const main = slider.closest("main");
    const section = slider.closest(".max-w-7xl");
    if (!main?.querySelector(".home_slider_card") || !section) return;

    let state = sectionStates.get(slider);
    if (state && state.section !== section) {
      state.section.classList.remove(
        "akkad-home-product-section",
        "akkad-home-product-section-pending",
        "akkad-home-product-section-ready"
      );
      state.skeleton?.remove();
      state = null;
    }

    section.classList.add("akkad-home-product-section");
    if (!state) state = { section, skeleton: null };

    if (!slider.querySelector(".fasty_product_card")) {
      section.classList.remove("akkad-home-product-section-ready");
      section.classList.add("akkad-home-product-section-pending");
      if (!state.skeleton && slider.parentElement) {
        state.skeleton = createProductSkeleton(slider);
        slider.parentElement.appendChild(state.skeleton);
      }
      sectionStates.set(slider, state);
      return;
    }

    section.classList.remove("akkad-home-product-section-pending");
    state.skeleton?.remove();
    state.skeleton = null;
    if (slider.swiper) {
      section.classList.add("akkad-home-product-section-ready");
    } else {
      section.classList.remove("akkad-home-product-section-ready");
    }
    sectionStates.set(slider, state);
  }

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
      updateProductSection(slider);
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
      dom.observe(slider, () => scheduleSlider(slider), {
        childList: false,
        subtree: false,
        attributes: true,
        attributeFilter: ["class"]
      })
    );
  }

  function scheduleSlider(slider) {
    updateProductSection(slider);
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
    for (const { section, skeleton } of sectionStates.values()) {
      section.classList.remove(
        "akkad-home-product-section",
        "akkad-home-product-section-pending",
        "akkad-home-product-section-ready"
      );
      skeleton?.remove();
    }
    for (const cleanup of sliderObservers.values()) cleanup();
    for (const frame of pendingFrames.values()) window.cancelAnimationFrame(frame);
    for (const cleanup of cleanups.values()) cleanup();
    sliderObservers.clear();
    sectionStates.clear();
    pendingFrames.clear();
    cleanups.clear();
  };
}
