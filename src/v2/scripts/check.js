import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { createDelegatedEvents } from "../core/delegated-events.js";
import { createDomObserver } from "../core/dom-observer.js";
import { initHomeSliderLayout } from "../core/home-slider-layout.js";
import { setHomeMobileBreakpoint } from "../core/home-mobile-breakpoint.js";
import { createNavigation } from "../core/navigation.js";
import { createStyleManager } from "../core/style-manager.js";
import { initSliderDrag } from "../features/slider-drag.js";
import { initWhatsAppWidget } from "../features/whatsapp-widget.js";
import { initHomePageHeading } from "../features/home-page-heading.js";
import { initRelatedProductsSlider } from "../features/related-products-slider.js";
import { initNavigationDrawer } from "../features/navigation-drawer.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FEATURE_DIR = path.join(ROOT, "features");

const legacyFeatureModules = {
  "akkad-product-gallery": "product-gallery.js",
  "akkad-image-alt": "image-alt.js",
  "akkad-gallery-controls": "product-gallery-controls.js",
  "akkad-copy-link": "product-copy-link.js",
  "akkad-category-navigation": "category-navigation.js",
  "v2-google-site-verification": "google-site-verification.js",
  "v2-whatsapp-widget": "whatsapp-widget.js",
  "v2-store-style-overrides": "store-style-overrides.js",
  "v2-mobile-product-grid": "mobile-product-grid.js",
  "v2-sale-tags": "sale-tags.js",
  "v2-featured-banner-frame": "featured-banner-frame.js",
  "v2-floating-live-counter": "floating-live-counter.js",
  "v2-viewer-badge": "product-viewer-badge.js",
  "v2-product-details-position": "product-details-position.js",
  "v2-image-preview-lightbox": "image-preview-lightbox.js",
  "v2-hide-okka-heading": "hide-okka-heading.js",
  "v2-disable-cart-image-links": "disable-cart-image-links.js",
  "v2-payment-method-order": "payment-method-order.js",
  "v2-funnel-price-overrides": "funnel-price-overrides.js",
  "v2-office-supplies-sections": "office-supplies-sections.js",
  "v2-graduation-gift-slider": "graduation-gift-slider.js"
};

const featureIds = {
  "akkad-product-gallery": "productGallery",
  "akkad-image-alt": "imageAlt",
  "akkad-gallery-controls": "productGalleryControls",
  "akkad-copy-link": "productCopyLink",
  "akkad-category-navigation": "categoryNavigation",
  "v2-google-site-verification": "googleSiteVerification",
  "v2-whatsapp-widget": "whatsappWidget",
  "v2-store-style-overrides": "storeStyleOverrides",
  "v2-mobile-product-grid": "mobileProductGrid",
  "v2-sale-tags": "saleTags",
  "v2-featured-banner-frame": "featuredBannerFrame",
  "v2-floating-live-counter": "floatingLiveCounter",
  "v2-viewer-badge": "productViewerBadge",
  "v2-product-details-position": "productDetailsPosition",
  "v2-image-preview-lightbox": "imagePreviewLightbox",
  "v2-hide-okka-heading": "hideOkkaHeading",
  "v2-disable-cart-image-links": "disableCartImageLinks",
  "v2-payment-method-order": "paymentMethodOrder",
  "v2-funnel-price-overrides": "funnelPriceOverrides",
  "v2-office-supplies-sections": "officeSuppliesSections",
  "v2-graduation-gift-slider": "graduationGiftSlider"
};

const manifest = JSON.parse(readFileSync(path.join(ROOT, "../modules/features/manifest.json"), "utf8"));
const expectedLegacyFeatures = [...new Set(Object.values(manifest).flat())]
  .filter((name) => name !== "akkad-stylesheets");
const indexSource = readFileSync(path.join(FEATURE_DIR, "index.js"), "utf8");

for (const legacyName of expectedLegacyFeatures) {
  const moduleName = legacyFeatureModules[legacyName];
  assert(moduleName, `Missing v2 mapping for legacy feature "${legacyName}".`);
  assert(existsSync(path.join(FEATURE_DIR, moduleName)), `Missing feature module ${moduleName}.`);
  assert(
    indexSource.includes(`"${featureIds[legacyName]}"`),
    `Legacy feature "${legacyName}" is not registered in the v2 feature index.`
  );
}

const bundle = await readFile(path.join(ROOT, "dist", "akkad-v2.min.js"), "utf8");
new vm.Script(bundle, { filename: "dist/akkad-v2.min.js" });
assert(!bundle.includes("Akkad v2 loaded"), "Temporary startup diagnostics should not ship.");
const configSource = readFileSync(path.join(ROOT, "config.js"), "utf8");
assert(
  /export const DARK_MODE_ENABLED = false/.test(configSource),
  "DARK_MODE_ENABLED must remain false in the current storefront."
);
for (const featureId of Object.values(featureIds)) {
  assert(bundle.includes(featureId), `Built bundle does not include ${featureId}.`);
}
assert(indexSource.includes('"homePageHeading"'), "Homepage heading feature is not registered.");
assert(bundle.includes("homePageHeading"), "Built bundle does not include homePageHeading.");
assert(indexSource.includes('"relatedProductsSlider"'), "Related-products slider is not registered.");
assert(bundle.includes("relatedProductsSlider"), "Built bundle does not include relatedProductsSlider.");
assert(indexSource.includes('"navigationDrawer"'), "Navigation drawer behavior is not registered.");
assert(bundle.includes("navigationDrawer"), "Built bundle does not include navigationDrawer.");

function makeEventTarget() {
  const handlers = new Map();
  return {
    addEventListener(type, callback) {
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type).add(callback);
    },
    removeEventListener(type, callback) {
      handlers.get(type)?.delete(callback);
    },
    dispatch(type, event = {}) {
      for (const callback of handlers.get(type) || []) callback(event);
    },
    handlers
  };
}

function testNavigation() {
  const target = makeEventTarget();
  const location = { pathname: "/", search: "", hash: "" };
  const pushedUrls = [];
  const replacedUrls = [];
  const history = {
    state: null,
    pushState(state, _title, url) {
      this.state = state;
      pushedUrls.push(url);
      const next = new URL(url, "https://store.test");
      Object.assign(location, { pathname: next.pathname, search: next.search, hash: next.hash });
    },
    replaceState(state, _title, url) {
      this.state = state;
      replacedUrls.push(url);
      const next = new URL(url, "https://store.test");
      Object.assign(location, { pathname: next.pathname, search: next.search, hash: next.hash });
    }
  };
  const originalPush = history.pushState;
  const navigation = createNavigation({ ...target, history, location });
  const seen = [];
  const unsubscribe = navigation.subscribe((route) => seen.push(route.pathname));
  history.pushState({}, "", "/products/sample");
  history.pushState({}, "", "/products/sample");
  assert.deepEqual(seen, ["/", "/products/sample"]);
  history.pushState({}, "", "/#");
  assert.equal(pushedUrls[pushedUrls.length - 1], "/");
  history.replaceState({}, "", "/##");
  assert.equal(replacedUrls[replacedUrls.length - 1], "/");
  history.pushState({}, "", "/#reviews");
  assert.equal(pushedUrls[pushedUrls.length - 1], "/#reviews");
  unsubscribe();
  navigation.destroy();
  assert.equal(history.pushState, originalPush);
}

function makeNavigationDrawerHarness() {
  const eventSubscriptions = new Set();
  const timers = new Map();
  const windowTarget = makeEventTarget();
  const panelStyles = new Map();
  const panelClasses = new Set();
  let nextTimerId = 0;
  let historyState = null;
  let drawer = null;
  let drawerAdded;
  let pushCount = 0;
  let backCount = 0;
  let closeCount = 0;

  const window = {
    ...windowTarget,
    location: { href: "https://store.test/products/sample" },
    history: {
      get state() {
        return historyState;
      },
      pushState(state) {
        historyState = state;
        pushCount++;
      },
      back() {
        backCount++;
        historyState = null;
        windowTarget.dispatch("popstate", { state: historyState });
      }
    },
    setTimeout(callback) {
      const id = ++nextTimerId;
      timers.set(id, callback);
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    matchMedia() {
      return { matches: false };
    }
  };

  const events = {
    on(type, selector, callback) {
      const subscription = { type, selector, callback };
      eventSubscriptions.add(subscription);
      return () => eventSubscriptions.delete(subscription);
    }
  };

  const document = {
    querySelector(selector) {
      assert.equal(selector, '[role="dialog"][aria-modal="true"]');
      return drawer && drawer.isConnected ? drawer : null;
    }
  };
  const dom = {
    subscribe(selector, callback) {
      assert.equal(selector, '[role="dialog"][aria-modal="true"]');
      drawerAdded = callback;
      return () => {
        drawerAdded = null;
      };
    }
  };

  const panelChild = {};
  const closeButton = {
    contains(target) {
      return target === this;
    },
    click() {
      closeCount++;
      dispatch("click", {
        target: this,
        preventDefault() {},
        stopPropagation() {}
      });
      drawer.isConnected = false;
    }
  };
  const panel = {
    classList: {
      add(name) {
        panelClasses.add(name);
      },
      remove(name) {
        panelClasses.delete(name);
      },
      contains(name) {
        return panelClasses.has(name);
      }
    },
    style: {
      setProperty(name, value) {
        panelStyles.set(name, value);
      },
      removeProperty(name) {
        panelStyles.delete(name);
      }
    },
    contains(target) {
      return target === this || target === panelChild || target === closeButton;
    },
    querySelector(selector) {
      return selector === "button" ? closeButton : null;
    }
  };
  const backdrop = {
    classList: { contains: (name) => name === "fixed" },
    contains(target) {
      return target === this;
    }
  };

  function dispatch(type, event, matched = null) {
    for (const subscription of eventSubscriptions) {
      if (subscription.type !== type) continue;
      const eventMatch = subscription.selector ? matched || drawer : null;
      if (subscription.selector && !eventMatch) continue;
      subscription.callback(event, eventMatch);
    }
  }

  const cleanup = initNavigationDrawer({ document, dom, events, window });

  return {
    openDrawer() {
      drawer = {
        isConnected: true,
        children: [backdrop, panel],
        firstElementChild: backdrop,
        contains(target) {
          return target === this || target === backdrop || panel.contains(target);
        },
        querySelector(selector) {
          return selector === '[role="tablist"]' ? {} : null;
        }
      };
      drawerAdded(drawer);
    },
    dispatch,
    dispatchWindow: (type, event) => windowTarget.dispatch(type, event),
    closeViaButton() {
      closeButton.click();
    },
    setHistoryState(state) {
      historyState = state;
    },
    runTimers() {
      while (timers.size > 0) {
        const [id, callback] = timers.entries().next().value;
        timers.delete(id);
        callback();
      }
    },
    state() {
      return {
        historyState,
        pushCount,
        backCount,
        closeCount,
        drawerOpen: Boolean(drawer && drawer.isConnected),
        panelStyles
      };
    },
    panel,
    panelChild,
    cleanup
  };
}

function testNavigationDrawerSwipeAndBack() {
  const backHarness = makeNavigationDrawerHarness();
  backHarness.openDrawer();
  assert.equal(backHarness.state().pushCount, 1);
  assert.equal(typeof backHarness.state().historyState.__akkadNavigationDrawerOpen, "string");
  backHarness.setHistoryState(null);
  backHarness.dispatchWindow("popstate", { state: null });
  assert.equal(backHarness.state().drawerOpen, false);
  assert.equal(backHarness.state().closeCount, 1);
  assert.equal(backHarness.state().backCount, 0);
  backHarness.cleanup();

  const normalCloseHarness = makeNavigationDrawerHarness();
  normalCloseHarness.openDrawer();
  normalCloseHarness.setHistoryState({});
  normalCloseHarness.closeViaButton();
  assert.equal(normalCloseHarness.state().drawerOpen, false);
  assert.equal(normalCloseHarness.state().backCount, 1);
  normalCloseHarness.cleanup();

  const swipeHarness = makeNavigationDrawerHarness();
  swipeHarness.openDrawer();
  swipeHarness.dispatch("pointerdown", {
    target: swipeHarness.panelChild,
    pointerId: 1,
    button: 0,
    clientX: 200,
    clientY: 40
  });
  swipeHarness.dispatch("pointermove", {
    pointerId: 1,
    clientX: 120,
    clientY: 40,
    cancelable: true,
    preventDefault() {}
  });
  swipeHarness.dispatch("pointerup", { pointerId: 1, clientX: 120, clientY: 40 });
  assert.equal(swipeHarness.state().drawerOpen, true);
  assert.equal(swipeHarness.state().backCount, 0);

  swipeHarness.dispatch("pointerdown", {
    target: swipeHarness.panelChild,
    pointerId: 2,
    button: 0,
    clientX: 100,
    clientY: 40
  });
  swipeHarness.dispatch("pointermove", {
    pointerId: 2,
    clientX: 130,
    clientY: 40,
    cancelable: true,
    preventDefault() {}
  });
  swipeHarness.dispatch("pointermove", {
    pointerId: 2,
    clientX: 210,
    clientY: 45,
    cancelable: true,
    preventDefault() {}
  });
  swipeHarness.dispatch("pointerup", { pointerId: 2, clientX: 210, clientY: 45 });
  assert.equal(swipeHarness.state().panelStyles.get("transform"), "translateX(110%)");

  let clickPrevented = false;
  let clickStopped = false;
  swipeHarness.dispatch("click", {
    target: swipeHarness.panelChild,
    preventDefault() {
      clickPrevented = true;
    },
    stopPropagation() {
      clickStopped = true;
    }
  });
  assert.equal(clickPrevented, true);
  assert.equal(clickStopped, true);
  swipeHarness.runTimers();
  assert.equal(swipeHarness.state().drawerOpen, false);
  assert.equal(swipeHarness.state().closeCount, 1);
  assert.equal(swipeHarness.state().backCount, 1);
  swipeHarness.cleanup();
}

function testHomePageHeadingPromotionAndRestore() {
  const parent = { children: [] };
  function makeHeading(tagName, text) {
    const heading = {
      tagName,
      attributes: [{ name: "title", value: "أكاد" }],
      childNodes: [],
      style: {
        values: new Map(),
        setProperty(name, value) {
          this.values.set(name, value);
        }
      },
      isConnected: true,
      setAttribute(name, value) {
        this.attributes.push({ name, value });
      },
      appendChild(child) {
        if (child.parentNode) {
          const index = child.parentNode.childNodes.indexOf(child);
          if (index !== -1) child.parentNode.childNodes.splice(index, 1);
        }
        child.parentNode = this;
        this.childNodes.push(child);
      },
      replaceWith(replacement) {
        const index = parent.children.indexOf(this);
        assert.notEqual(index, -1);
        parent.children[index] = replacement;
        replacement.parentNode = parent;
        replacement.isConnected = true;
        this.parentNode = null;
        this.isConnected = false;
      },
      get firstChild() {
        return this.childNodes[0] || null;
      },
      get textContent() {
        return this.childNodes.map((child) => child.textContent).join("");
      }
    };
    heading.appendChild({ textContent: text, parentNode: null });
    return heading;
  }

  const originalHeading = makeHeading("H3", "أكاد");
  originalHeading.parentNode = parent;
  parent.children.push(originalHeading);

  let pathname = "/";
  const navigationListeners = new Set();
  const window = {
    location: { pathname },
    getComputedStyle() {
      return {
        getPropertyValue(property) {
          return property === "font-size" ? "25.6px" : "";
        }
      };
    }
  };
  const navigation = {
    subscribe(listener) {
      navigationListeners.add(listener);
      listener({ pathname });
      return () => navigationListeners.delete(listener);
    }
  };
  const dom = {
    subscribe(selector, callback) {
      assert.equal(selector, '.home_section_container [title="أكاد"] > h3');
      const currentHeading = parent.children.find((child) => child.tagName === "H3");
      if (currentHeading) callback(currentHeading);
      return () => {};
    }
  };
  const document = {
    createElement(tagName) {
      return makeHeading(tagName.toUpperCase(), "");
    }
  };

  function navigateTo(nextPath) {
    pathname = nextPath;
    window.location.pathname = pathname;
    for (const listener of navigationListeners) listener({ pathname });
  }

  const cleanup = initHomePageHeading({ dom, navigation, document, window });
  const promotedHeading = parent.children[0];
  assert.equal(promotedHeading.tagName, "H1");
  assert.equal(promotedHeading.textContent, "أكاد");
  assert.equal(promotedHeading.style.values.get("font-size"), "25.6px");

  navigateTo("/products/sample");
  assert.equal(parent.children[0], originalHeading);
  assert.equal(originalHeading.textContent, "أكاد");

  cleanup();
}

function testRelatedProductsSliderRouteScopeAndCleanup() {
  const navigationListeners = new Set();
  const targetListeners = new Map();
  const windowListeners = new Map();
  const classes = new Set();
  const createdElements = [];
  const scrollCalls = [];
  let prefersReducedMotion = false;
  const header = {
    children: [],
    appendChild(element) {
      this.children.push(element);
      element.isConnected = true;
    }
  };
  const target = {
    scrollLeft: 0,
    scrollWidth: 500,
    clientWidth: 300,
    firstElementChild: {
      getBoundingClientRect() {
        return { width: 160 };
      }
    },
    parentElement: {
      querySelector(selector) {
        assert.equal(selector, ".home_section_top_container");
        return header;
      }
    },
    classList: {
      add(...names) {
        for (const name of names) classes.add(name);
      },
      remove(...names) {
        for (const name of names) classes.delete(name);
      }
    },
    addEventListener(type, listener) {
      if (!targetListeners.has(type)) targetListeners.set(type, new Set());
      targetListeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      targetListeners.get(type)?.delete(listener);
    },
    scrollBy(options) {
      scrollCalls.push(options);
      this.scrollLeft += options.left;
      for (const listener of targetListeners.get("scroll") || []) listener();
    }
  };
  let targetUnsubscribes = 0;
  let navigationUnsubscribes = 0;
  const document = {
    createElement(tagName) {
      const listeners = new Map();
      const element = {
        tagName,
        attributes: {},
        children: [],
        setAttribute(name, value) {
          this.attributes[name] = value;
        },
        addEventListener(type, listener) {
          if (!listeners.has(type)) listeners.set(type, new Set());
          listeners.get(type).add(listener);
        },
        removeEventListener(type, listener) {
          listeners.get(type)?.delete(listener);
        },
        append(...children) {
          this.children.push(...children);
        },
        remove() {
          this.isConnected = false;
        },
        click() {
          for (const listener of listeners.get("click") || []) listener();
        }
      };
      createdElements.push(element);
      return element;
    }
  };
  const dom = {
    subscribe(selector, callback) {
      assert.equal(selector, "body:has(.product_container) .products_grid_container");
      callback(target);
      return () => targetUnsubscribes++;
    }
  };
  const navigation = {
    subscribe(listener) {
      navigationListeners.add(listener);
      listener({ pathname: "/" });
      return () => {
        navigationUnsubscribes++;
        navigationListeners.delete(listener);
      };
    }
  };
  const window = {
    getComputedStyle() {
      return { direction: "rtl", columnGap: "12px" };
    },
    matchMedia(query) {
      assert.equal(query, "(prefers-reduced-motion: reduce)");
      return { matches: prefersReducedMotion };
    },
    addEventListener(type, listener) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      windowListeners.get(type)?.delete(listener);
    }
  };

  function navigate(pathname) {
    for (const listener of navigationListeners) listener({ pathname });
  }

  const cleanup = initRelatedProductsSlider({ document, dom, navigation, window });
  assert.equal(classes.size, 0);

  navigate("/products/sample");
  assert.ok(classes.has("akkad-related-products-slider"));
  assert.equal(classes.size, 1);
  const [controls, previous, next] = createdElements;
  assert.equal(controls.attributes.role, "group");
  assert.equal(previous.attributes["aria-label"], "المنتجات السابقة");
  assert.equal(next.attributes["aria-label"], "المنتجات التالية");
  assert.equal(previous.disabled, true);
  assert.equal(next.disabled, false);

  next.click();
  assert.deepEqual(scrollCalls[0], { left: -172, behavior: "smooth" });
  assert.equal(previous.disabled, false);
  previous.click();
  assert.equal(target.scrollLeft, 0);
  assert.equal(previous.disabled, true);

  prefersReducedMotion = true;
  next.click();
  assert.deepEqual(scrollCalls[2], { left: -172, behavior: "auto" });
  previous.click();
  assert.equal(target.scrollLeft, 0);

  navigate("/collections/all");
  assert.equal(classes.size, 0);
  assert.equal(targetUnsubscribes, 1);
  assert.equal(controls.isConnected, false);
  assert.equal(windowListeners.get("resize").size, 0);

  navigate("/products/another");
  assert.ok(classes.has("akkad-related-products-slider"));
  cleanup();
  assert.equal(classes.size, 0);
  assert.equal(targetUnsubscribes, 2);
  assert.equal(navigationUnsubscribes, 1);
  assert.equal(windowListeners.get("resize").size, 0);
}

function testHomeMobileBreakpoint() {
  const breakpoints = {
    0: { slidesPerView: 1.1, spaceBetween: 4 },
    768: { slidesPerView: 3, spaceBetween: 4 }
  };
  let updates = 0;
  const swiper = {
    params: { slidesPerView: 1.1, breakpoints },
    originalParams: { breakpoints },
    currentBreakpoint: "0",
    setBreakpoint() {
      this.params.slidesPerView = this.params.breakpoints["0"].slidesPerView;
      this.currentBreakpoint = "0";
    },
    update() {
      updates++;
    }
  };

  const cleanup = setHomeMobileBreakpoint(swiper, 2.2, true);
  assert.equal(swiper.params.slidesPerView, 2.2);
  assert.equal(swiper.params.breakpoints["0"].spaceBetween, 4);
  assert.equal(swiper.originalParams.breakpoints["0"].slidesPerView, 2.2);
  cleanup();
  assert.equal(swiper.params.breakpoints, breakpoints);
  assert.equal(swiper.originalParams.breakpoints, breakpoints);
  assert.equal(swiper.params.slidesPerView, 1.1);
  assert.equal(updates, 2);
}

function testHomeSliderLayoutAfterSwiperInit() {
  const subscriptions = new Map();
  const frames = [];
  let observedCallback;
  let observeCleanup = 0;
  let frameId = 0;
  const dom = {
    subscribe(selector, callback) {
      subscriptions.set(selector, callback);
      return () => subscriptions.delete(selector);
    },
    observe(target, callback, options) {
      observedCallback = callback;
      assert.equal(target, slider);
      assert.equal(options.attributes, true);
      assert.deepEqual(options.attributeFilter, ["class"]);
      return () => observeCleanup++;
    }
  };
  const window = {
    innerWidth: 390,
    location: { pathname: "/" },
    requestAnimationFrame(callback) {
      frames.push(callback);
      return ++frameId;
    },
    cancelAnimationFrame() {}
  };
  const categoryCard = {};
  const slider = {
    isConnected: true,
    swiper: null,
    closest(selector) {
      return selector === "main" ? main : null;
    },
    querySelector() {
      return categoryCard;
    }
  };
  const main = {
    querySelector() {
      return null;
    },
    querySelectorAll(selector) {
      return selector === ".home_slider_container" ? [slider] : [];
    }
  };
  const card = {
    closest(selector) {
      return selector === ".home_slider_container" ? slider : null;
    }
  };

  function flushFrame() {
    const callback = frames.shift();
    assert.ok(callback);
    callback();
  }

  const cleanup = initHomeSliderLayout({ dom, window });
  subscriptions.get(".home_slider_container")(slider);
  flushFrame();
  flushFrame();
  flushFrame();
  assert.equal(frames.length, 0);

  const initialBreakpoints = {
    0: { slidesPerView: 1, spaceBetween: 4 },
    768: { slidesPerView: 3, spaceBetween: 4 }
  };
  const swiper = {
    params: { breakpoints: initialBreakpoints, slidesPerView: 1 },
    originalParams: { breakpoints: initialBreakpoints },
    currentBreakpoint: "0",
    setBreakpoint() {
      this.params.slidesPerView = this.params.breakpoints["0"].slidesPerView;
    },
    update() {}
  };
  slider.swiper = swiper;
  observedCallback([{ type: "attributes", attributeName: "class" }]);
  flushFrame();
  assert.equal(swiper.params.breakpoints["0"].slidesPerView, 2.2);

  const loadedBreakpoints = {
    0: { slidesPerView: 1, spaceBetween: 4 },
    768: { slidesPerView: 3, spaceBetween: 4 }
  };
  swiper.params.breakpoints = loadedBreakpoints;
  swiper.originalParams.breakpoints = loadedBreakpoints;
  subscriptions.get(".default_category_card, .fasty_product_card")(card);
  flushFrame();
  assert.equal(swiper.params.breakpoints["0"].slidesPerView, 2.2);

  cleanup();
  assert.equal(observeCleanup, 1);
  assert.equal(swiper.params.breakpoints, initialBreakpoints);
}

function testHomeProductSectionsProgressivelyReveal() {
  const subscriptions = new Map();
  const frames = [];
  let frameId = 0;
  const observeCleanups = [];
  const sectionClasses = new Set();
  const dom = {
    subscribe(selector, callback) {
      subscriptions.set(selector, callback);
      return () => subscriptions.delete(selector);
    },
    observe() {
      const cleanup = () => observeCleanups.push(true);
      return cleanup;
    }
  };
  const document = {
    createElement(tagName) {
      return {
        tagName,
        className: "",
        children: [],
        attributes: {},
        setAttribute(name, value) {
          this.attributes[name] = value;
        },
        appendChild(child) {
          child.parentNode = this;
          this.children.push(child);
        },
        remove() {
          if (!this.parentNode) return;
          this.parentNode.children = this.parentNode.children.filter((child) => child !== this);
          this.parentNode = null;
        }
      };
    }
  };
  const carousel = {
    children: [],
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
    }
  };
  const section = {
    classList: {
      add(name) {
        sectionClasses.add(name);
      },
      remove(...names) {
        for (const name of names) sectionClasses.delete(name);
      },
      contains(name) {
        return sectionClasses.has(name);
      }
    }
  };
  const main = {
    querySelector() {
      return null;
    }
  };
  let hasProducts = false;
  const productCard = {};
  const slider = {
    isConnected: true,
    ownerDocument: document,
    parentElement: carousel,
    swiper: null,
    closest(selector) {
      if (selector === "main") return main;
      if (selector === ".max-w-7xl") return section;
      return null;
    },
    querySelector(selector) {
      return hasProducts ? productCard : null;
    }
  };
  const card = {
    closest(selector) {
      return selector === ".home_slider_container" ? slider : null;
    }
  };
  const window = {
    innerWidth: 390,
    location: { pathname: "/" },
    requestAnimationFrame(callback) {
      frames.push(callback);
      return ++frameId;
    },
    cancelAnimationFrame() {}
  };
  const flushFrame = () => {
    const callback = frames.shift();
    assert.ok(callback);
    callback();
  };

  const cleanup = initHomeSliderLayout({ dom, window });
  subscriptions.get(".home_slider_container")(slider);
  assert.equal(section.classList.contains("akkad-home-product-section-pending"), true);
  assert.equal(carousel.children.length, 1);
  assert.equal(carousel.children[0].className, "akkad-product-skeleton");
  assert.equal(carousel.children[0].attributes["aria-hidden"], "true");
  flushFrame();

  const breakpoints = { 0: { slidesPerView: 1 }, 768: { slidesPerView: 3 } };
  slider.swiper = {
    params: { breakpoints },
    originalParams: { breakpoints },
    currentBreakpoint: "0",
    setBreakpoint() {},
    update() {}
  };
  hasProducts = true;
  subscriptions.get(".default_category_card, .fasty_product_card")(card);
  assert.equal(section.classList.contains("akkad-home-product-section-pending"), false);
  assert.equal(section.classList.contains("akkad-home-product-section-ready"), true);
  assert.equal(carousel.children.length, 0);
  flushFrame();

  cleanup();
  assert.equal(section.classList.contains("akkad-home-product-section"), false);
  assert.equal(section.classList.contains("akkad-home-product-section-ready"), false);
  assert.equal(observeCleanups.length, 1);
}

function testDomObserver() {
  class FakeNode {
    constructor(selector = "") {
      this.nodeType = 1;
      this.selector = selector;
      this.children = [];
    }
    matches(selector) {
      return this.selector === selector;
    }
    querySelectorAll(selector) {
      return this.children.flatMap((child) => [
        ...(child.matches(selector) ? [child] : []),
        ...child.querySelectorAll(selector)
      ]);
    }
  }

  let observerInstance;
  class FakeMutationObserver {
    constructor(callback) {
      this.callback = callback;
      observerInstance = this;
    }
    observe(target, options) {
      this.target = target;
      this.options = options;
    }
    disconnect() {
      this.disconnected = true;
    }
  }
  const existing = new FakeNode(".item");
  const body = new FakeNode("body");
  body.children.push(existing);
  const document = { body, documentElement: body };
  const dom = createDomObserver(document, { MutationObserver: FakeMutationObserver });
  const notified = [];
  const unsubscribe = dom.subscribe(".item", (element) => notified.push(element));
  const inserted = new FakeNode(".item");
  const sharedObserver = observerInstance;
  observerInstance.callback([{ addedNodes: [inserted] }]);
  assert.deepEqual(notified, [existing, inserted]);
  unsubscribe();
  assert.equal(sharedObserver.disconnected, true);

  let observedMutations;
  const target = new FakeNode(".slider");
  const stopObserve = dom.observe(target, (mutations) => {
    observedMutations = mutations;
  }, {
    childList: false,
    subtree: false,
    attributes: true,
    attributeFilter: ["class"]
  });
  const scopedObserver = observerInstance;
  assert.equal(scopedObserver.target, target);
  assert.equal(scopedObserver.options.attributes, true);
  assert.deepEqual(scopedObserver.options.attributeFilter, ["class"]);
  const attributeMutation = [{ type: "attributes", attributeName: "class" }];
  scopedObserver.callback(attributeMutation);
  assert.equal(observedMutations, attributeMutation);
  stopObserve();
  dom.destroy();
}

function testDelegatedEvents() {
  const document = makeEventTarget();
  const events = createDelegatedEvents(document);
  let called = 0;
  const unsubscribe = events.on("click", ".target", () => called++);
  const target = { closest: (selector) => selector === ".target" ? target : null };
  document.dispatch("click", { target });
  assert.equal(called, 1);
  unsubscribe();
  document.dispatch("click", { target });
  assert.equal(called, 1);
  events.destroy();
}

function testSliderDragPointerTrackingIsScopedToActiveDrag() {
  const document = makeEventTarget();
  const hasDocumentListener = (type) => (document.handlers.get(type)?.size || 0) > 0;
  const styles = new Map();
  document.getElementById = (id) => styles.get(id) || null;
  document.createElement = () => ({
    remove() {
      styles.delete(this.id);
    }
  });
  document.head = {
    appendChild(style) {
      styles.set(style.id, style);
    }
  };
  const events = createDelegatedEvents(document);
  const window = {
    ...makeEventTarget(),
    getComputedStyle: () => ({ direction: "ltr" }),
    setTimeout: () => 1,
    clearTimeout() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {}
  };
  let capturedPointer = null;
  let releasedPointer = null;
  let prevented = false;
  const classes = new Set();
  const viewport = {
    scrollLeft: 0,
    style: {
      setProperty() {},
      removeProperty() {}
    },
    classList: {
      add(name) {
        classes.add(name);
      },
      remove(name) {
        classes.delete(name);
      }
    },
    closest(selector) {
      return selector.includes(".akkad-slider-viewport") ||
        selector.includes(".akkad-related-products-slider") ? this : null;
    },
    setPointerCapture(pointerId) {
      capturedPointer = pointerId;
    },
    releasePointerCapture(pointerId) {
      releasedPointer = pointerId;
    }
  };

  const cleanup = initSliderDrag({ document, events, window });
  assert.equal(hasDocumentListener("pointermove"), false);
  document.dispatch("pointerdown", {
    target: viewport,
    button: 0,
    pointerId: 7,
    clientX: 100,
    clientY: 20
  });
  assert.equal(hasDocumentListener("pointermove"), true);

  document.dispatch("pointermove", {
    target: viewport,
    pointerId: 7,
    clientX: 90,
    clientY: 20,
    cancelable: true,
    preventDefault() {
      prevented = true;
    }
  });
  assert.equal(viewport.scrollLeft, 10);
  assert.equal(capturedPointer, 7);
  assert.equal(prevented, true);

  document.dispatch("pointerup", {
    target: viewport,
    pointerId: 7
  });
  assert.equal(releasedPointer, 7);
  assert.equal(classes.has("akkad-dragging"), false);
  assert.equal(hasDocumentListener("pointermove"), false);
  assert.equal(hasDocumentListener("pointerup"), false);
  assert.equal(hasDocumentListener("pointercancel"), false);

  cleanup();
  events.destroy();
}

function testSliderDragSupportsRtl() {
  const document = makeEventTarget();
  const styles = new Map();
  document.getElementById = (id) => styles.get(id) || null;
  document.createElement = () => ({
    remove() {
      styles.delete(this.id);
    }
  });
  document.head = {
    appendChild(style) {
      styles.set(style.id, style);
    }
  };
  const events = createDelegatedEvents(document);
  const window = {
    ...makeEventTarget(),
    getComputedStyle: () => ({ direction: "rtl" }),
    setTimeout: () => 1,
    clearTimeout() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {}
  };
  const classes = new Set();
  const viewport = {
    scrollLeft: 0,
    style: {
      setProperty() {},
      removeProperty() {}
    },
    classList: {
      add(name) {
        classes.add(name);
      },
      remove(name) {
        classes.delete(name);
      }
    },
    closest(selector) {
      return selector.includes(".akkad-slider-viewport") ||
        selector.includes(".akkad-related-products-slider") ? this : null;
    },
    setPointerCapture() {},
    releasePointerCapture() {}
  };

  const cleanup = initSliderDrag({ document, events, window });
  document.dispatch("pointerdown", {
    target: viewport,
    button: 0,
    pointerId: 8,
    clientX: 100,
    clientY: 20
  });
  document.dispatch("pointermove", {
    target: viewport,
    pointerId: 8,
    clientX: 90,
    clientY: 20,
    cancelable: true,
    preventDefault() {}
  });

  assert.equal(viewport.scrollLeft, -10);
  cleanup();
  events.destroy();
}

function testStyleManager() {
  const styles = new Map();
  const document = {
    getElementById: (id) => styles.get(id) || null,
    createElement: () => ({
      remove() {
        styles.delete(this.id);
      }
    }),
    head: {
      appendChild(style) {
        styles.set(style.id, style);
      }
    }
  };
  const manager = createStyleManager(document);
  const remove = manager.add("style-test", "body{}");
  assert.equal(styles.get("style-test").textContent, "body{}");
  remove();
  assert.equal(styles.has("style-test"), false);
  manager.destroy();
}

function testWhatsAppWidgetDeferredLoad() {
  let nextHandle = 0;
  let idleCallback;
  let idleOptions;
  let initialized = 0;
  const timers = new Map();
  const scriptListeners = new Map();
  const appended = [];
  const script = {
    addEventListener(type, callback, options = {}) {
      if (!scriptListeners.has(type)) scriptListeners.set(type, new Map());
      scriptListeners.get(type).set(callback, options.once === true);
    },
    removeEventListener(type, callback) {
      scriptListeners.get(type)?.delete(callback);
    },
    dispatch(type) {
      for (const [callback, once] of scriptListeners.get(type) || []) {
        if (once) scriptListeners.get(type).delete(callback);
        callback();
      }
    }
  };
  const document = {
    readyState: "loading",
    querySelector: () => null,
    createElement: () => script,
    head: {
      appendChild(element) {
        appended.push(element);
      }
    }
  };
  const window = {
    ...makeEventTarget(),
    console: { error() {} },
    _waBtn() {
      initialized++;
    },
    setTimeout(callback, delay) {
      const handle = ++nextHandle;
      timers.set(handle, { callback, delay });
      return handle;
    },
    clearTimeout(handle) {
      timers.delete(handle);
    },
    requestIdleCallback(callback, options) {
      idleCallback = callback;
      idleOptions = options;
      return ++nextHandle;
    },
    cancelIdleCallback() {}
  };

  const cleanup = initWhatsAppWidget({ document, window });
  assert.equal(appended.length, 0);
  const loadFallback = [...timers.values()].find(({ delay }) => delay === 2000);
  assert.ok(loadFallback);
  loadFallback.callback();
  assert.equal(appended.length, 0);
  assert.equal(idleOptions.timeout, 3000);
  idleCallback();
  assert.equal(appended.length, 1);
  assert.equal(script.async, true);
  assert.equal(script.src, "https://cdn.pickyassist.com/WhatsApp/embed.js");
  script.dispatch("load");
  assert.equal(initialized, 1);
  cleanup();
  assert.equal(timers.size, 0);
}

function testWhatsAppWidgetWithoutIdleCallback() {
  let nextHandle = 0;
  let scheduledDelay = -1;
  let idleTimerCallback;
  const appended = [];
  const script = {
    addEventListener() {},
    removeEventListener() {}
  };
  const document = {
    readyState: "complete",
    querySelector: () => null,
    createElement: () => script,
    head: {
      appendChild(element) {
        appended.push(element);
      }
    }
  };
  const window = {
    ...makeEventTarget(),
    console: { error() {} },
    setTimeout(callback, delay) {
      scheduledDelay = delay;
      idleTimerCallback = callback;
      return ++nextHandle;
    },
    clearTimeout() {}
  };

  const cleanup = initWhatsAppWidget({ document, window });
  assert.equal(appended.length, 0);
  assert.equal(scheduledDelay, 0);
  idleTimerCallback();
  assert.equal(appended.length, 1);
  cleanup();
}

testNavigation();
testNavigationDrawerSwipeAndBack();
testHomePageHeadingPromotionAndRestore();
testRelatedProductsSliderRouteScopeAndCleanup();
testHomeMobileBreakpoint();
testHomeSliderLayoutAfterSwiperInit();
testHomeProductSectionsProgressivelyReveal();
testDomObserver();
testDelegatedEvents();
testSliderDragPointerTrackingIsScopedToActiveDrag();
testSliderDragSupportsRtl();
testStyleManager();
testWhatsAppWidgetDeferredLoad();
testWhatsAppWidgetWithoutIdleCallback();
console.log(`OK  ${expectedLegacyFeatures.length} legacy feature modules are registered; bundle and shared runtime services pass checks.`);
