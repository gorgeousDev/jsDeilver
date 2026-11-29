const VIEWPORT_SELECTOR = ".akkad-slider-viewport, .akkad-related-products-slider";
const DRAGGING_VIEWPORT_SELECTOR =
  ".akkad-slider-viewport.akkad-dragging, .akkad-related-products-slider.akkad-dragging";
const DRAG_CONTENT_SELECTOR =
  ".akkad-slider-viewport img, .akkad-slider-viewport a, " +
  ".akkad-related-products-slider img, .akkad-related-products-slider a";
const DRAGGING_LINK_SELECTOR =
  ".akkad-slider-viewport.akkad-dragging a, .akkad-related-products-slider.akkad-dragging a";
const DRAGGING_CLASS = "akkad-dragging";
const STYLE_ID = "akkad-drag-css";
const THRESHOLD = 6;
const ENGAGE_RATIO = 0.8;
const FRICTION = 0.94;
const MIN_VELOCITY = 0.02;
const MAX_VELOCITY = 55;
const FRAME_MS = 16;
const CLICK_GUARD_MS = 400;

export function initSliderDrag({ document, events, window }) {
  let drag = null;
  let momentumFrame = 0;
  let momentumViewport = null;
  let suppressClick = false;
  let suppressTimer = 0;
  let ownedStyle = null;
  let stopActivePointerTracking = null;

  function stopMomentum() {
    if (momentumFrame) window.cancelAnimationFrame(momentumFrame);
    momentumFrame = 0;
    momentumViewport = null;
  }

  function startMomentum(viewport, velocity) {
    stopMomentum();
    if (Math.abs(velocity) < MIN_VELOCITY) return;

    // Clamp unusually fast pointer samples so one event cannot fling the
    // carousel an unreasonable distance.
    let currentVelocity = Math.max(-MAX_VELOCITY, Math.min(MAX_VELOCITY, velocity));
    momentumViewport = viewport;

    function step() {
      if (momentumViewport !== viewport) return;

      currentVelocity *= FRICTION;
      const previousScroll = viewport.scrollLeft;
      viewport.scrollLeft = previousScroll + currentVelocity * FRAME_MS;
      const moved = Math.abs(viewport.scrollLeft - previousScroll);

      if (Math.abs(currentVelocity) >= MIN_VELOCITY && moved > 0.5) {
        momentumFrame = window.requestAnimationFrame(step);
      } else {
        momentumFrame = 0;
        momentumViewport = null;
      }
    }

    step();
  }

  function trackActivePointer() {
    const unsubscribe = [
      events.on("pointermove", null, onPointerMove, { passive: false }),
      events.on("pointerup", null, finishDrag, { capture: true }),
      events.on("pointercancel", null, finishDrag, { capture: true })
    ];
    stopActivePointerTracking = () => {
      for (const stopListening of unsubscribe) stopListening();
      stopActivePointerTracking = null;
    };
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;

    ownedStyle = document.createElement("style");
    ownedStyle.id = STYLE_ID;
    ownedStyle.textContent = `
      ${VIEWPORT_SELECTOR} { cursor: grab; }
      ${VIEWPORT_SELECTOR} {
        overscroll-behavior-x: contain !important;
        touch-action: pan-y !important;
        -webkit-overflow-scrolling: touch;
      }
      ${DRAGGING_VIEWPORT_SELECTOR} {
        cursor: grabbing;
        scroll-behavior: auto !important;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
      }
      ${DRAG_CONTENT_SELECTOR} { -webkit-user-drag: none; }
      ${DRAGGING_LINK_SELECTOR} { pointer-events: none; }
    `;
    (document.head || document.documentElement).appendChild(ownedStyle);
  }

  function onPointerDown(event, viewport) {
    if (drag || (event.button !== undefined && event.button !== 0)) return;
    if (!viewport || event.target.closest(".akkad-arrow")) return;

    stopMomentum();
    // Wait for movement before changing scroll behavior: an ordinary click
    // should still activate the product link.
    drag = {
      viewport,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startScroll: viewport.scrollLeft,
      scrollDirection: window.getComputedStyle(viewport).direction === "rtl" ? -1 : 1,
      lastX: event.clientX,
      lastTime: Date.now(),
      velocity: 0,
      active: false
    };
    trackActivePointer();
  }

  function onPointerMove(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    if (!drag.active) {
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (absX < THRESHOLD && absY < THRESHOLD) return;
      // Leave mostly vertical gestures to the browser so the page can scroll.
      if (absX < absY * ENGAGE_RATIO) return;

      drag.active = true;
      drag.viewport.style.setProperty("scroll-behavior", "auto", "important");
      drag.viewport.classList.add(DRAGGING_CLASS);
      try {
        // Capture after the gesture is confirmed horizontal so pointer events
        // keep reaching the slider even if the pointer leaves its bounds.
        drag.viewport.setPointerCapture(event.pointerId);
      } catch {}
    }

    if (event.cancelable) event.preventDefault();
    drag.viewport.scrollLeft = drag.startScroll - dx * drag.scrollDirection;

    const now = Date.now();
    const elapsed = now - drag.lastTime;
    if (elapsed > 0) {
      // Smooth the measured velocity to reduce momentum changes from noisy
      // pointer events.
      const velocity = (drag.lastX - event.clientX) / elapsed;
      drag.velocity = drag.velocity * 0.7 + velocity * 0.3;
    }
    drag.lastX = event.clientX;
    drag.lastTime = now;
  }

  function finishDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;

    const { viewport, active, velocity, scrollDirection } = drag;
    try {
      viewport.releasePointerCapture(event.pointerId);
    } catch {}
    drag = null;
    stopActivePointerTracking?.();

    if (!active) return;

    // Browsers dispatch a click after pointerup. Swallow that one click so a
    // completed drag doesn't accidentally open the product.
    suppressClick = true;
    window.clearTimeout(suppressTimer);
    suppressTimer = window.setTimeout(() => {
      suppressClick = false;
    }, CLICK_GUARD_MS);

    viewport.classList.remove(DRAGGING_CLASS);
    viewport.style.removeProperty("scroll-behavior");
    startMomentum(viewport, velocity * scrollDirection);
  }

  function onClickCapture(event) {
    if (!suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
  }

  injectStyles();
  const unsubscribe = [
    events.on("pointerdown", VIEWPORT_SELECTOR, onPointerDown, { capture: true }),
    events.on("click", null, onClickCapture, { capture: true })
  ];

  return () => {
    for (const stopListening of unsubscribe) {
      stopListening();
    }
    stopActivePointerTracking?.();
    window.clearTimeout(suppressTimer);
    stopMomentum();

    if (drag && drag.active) {
      drag.viewport.classList.remove(DRAGGING_CLASS);
      drag.viewport.style.removeProperty("scroll-behavior");
    }
    drag = null;
    if (ownedStyle) ownedStyle.remove();
  };
}
