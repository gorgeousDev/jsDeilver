export function createNavigation(window) {
  const listeners = new Set();
  const history = window.history;
  const wrappedMethods = new Map();

  function normalizeEmptyFragment(url) {
    if (typeof url !== "string") return url;

    const hashIndex = url.indexOf("#");
    if (hashIndex < 0 || !/^#+$/.test(url.slice(hashIndex))) return url;
    return url.slice(0, hashIndex);
  }

  function getLocation() {
    return {
      pathname: window.location.pathname,
      search: window.location.search,
      hash: window.location.hash
    };
  }

  let currentLocation = getLocation();

  function notifyIfChanged() {
    const nextLocation = getLocation();
    if (
      nextLocation.pathname === currentLocation.pathname &&
      nextLocation.search === currentLocation.search &&
      nextLocation.hash === currentLocation.hash
    ) {
      return;
    }

    currentLocation = nextLocation;
    for (const listener of listeners) {
      try {
        listener(nextLocation);
      } catch (error) {
        window.console.error("[Akkad] Navigation feature callback failed.", error);
      }
    }
  }

  for (const method of ["pushState", "replaceState"]) {
    const original = history[method];
    const wrapped = function (...args) {
      args[2] = normalizeEmptyFragment(args[2]);
      const result = Reflect.apply(original, this, args);
      notifyIfChanged();
      return result;
    };
    history[method] = wrapped;
    wrappedMethods.set(method, { original, wrapped });
  }

  window.addEventListener("popstate", notifyIfChanged);
  window.addEventListener("hashchange", notifyIfChanged);

  function subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("A navigation subscription requires a callback.");
    }

    listeners.add(listener);
    try {
      listener(currentLocation);
    } catch (error) {
      window.console.error("[Akkad] Navigation feature callback failed.", error);
    }
    return () => listeners.delete(listener);
  }

  function destroy() {
    window.removeEventListener("popstate", notifyIfChanged);
    window.removeEventListener("hashchange", notifyIfChanged);
    for (const [method, { original, wrapped }] of wrappedMethods) {
      if (history[method] === wrapped) history[method] = original;
    }
    wrappedMethods.clear();
    listeners.clear();
  }

  return { subscribe, destroy };
}
