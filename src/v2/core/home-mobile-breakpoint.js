export function setHomeMobileBreakpoint(swiper, slidesPerView, isMobile) {
  const breakpoints = swiper.params.breakpoints;
  if (!breakpoints || !Object.prototype.hasOwnProperty.call(breakpoints, "0")) {
    throw new TypeError("A home carousel must define a zero-width Swiper breakpoint.");
  }

  const previousBreakpoints = breakpoints;
  const previousOriginalBreakpoints = swiper.originalParams.breakpoints;
  // Swiper derives slide positions from breakpoint settings, not CSS card widths.
  const mobileBreakpoints = {
    ...breakpoints,
    0: {
      ...breakpoints["0"],
      slidesPerView
    }
  };

  swiper.params.breakpoints = mobileBreakpoints;
  swiper.originalParams.breakpoints = mobileBreakpoints;

  if (isMobile) {
    swiper.currentBreakpoint = null;
    swiper.setBreakpoint();
    swiper.update();
  }

  return () => {
    if (swiper.destroyed) return;
    swiper.params.breakpoints = previousBreakpoints;
    swiper.originalParams.breakpoints = previousOriginalBreakpoints;
    swiper.currentBreakpoint = null;
    swiper.setBreakpoint();
    swiper.update();
  };
}
