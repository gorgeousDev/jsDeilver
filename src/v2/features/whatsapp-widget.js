const SCRIPT_URL = "https://cdn.pickyassist.com/WhatsApp/embed.js";
const LOAD_FALLBACK_MS = 2000;
const IDLE_TIMEOUT_MS = 3000;
const WIDGET_CONFIG = Object.freeze({
  t: "Icon-Only-Black",
  s: "",
  i: "WhatsApp Us",
  a: "animation-Floating",
  n: "201508331823",
  m: "مرحبًا، لدي بعض الأسئلة قبل إتمام عملية الشراء.",
  w: 3,
  b: "#44174E",
  c: "#ffffff",
  mr: "0",
  ml: "0",
  mb: "0",
  z: "9999",
  p: "position-right"
});

export function initWhatsAppWidget({ document, window }) {
  const existing = document.querySelector(`script[src="${SCRIPT_URL}"]`);
  let script = existing;
  let idleHandle = 0;
  let idleTimer = 0;
  let loadTimer = 0;
  let retryTimer = 0;
  let attempts = 0;
  let active = true;
  let loadScheduled = false;
  let initialized = false;

  function initialize() {
    if (!active) return;
    if (typeof window._waBtn === "function") {
      initialized = true;
      window.clearTimeout(retryTimer);
      retryTimer = 0;
      try {
        window._waBtn(WIDGET_CONFIG);
      } catch (error) {
        window.console.error("[Akkad] WhatsApp widget initialization failed.", error);
      }
      return;
    }
    if (attempts >= 25) {
      window.console.error("[Akkad] WhatsApp widget API did not become available.");
      return;
    }
    attempts += 1;
    retryTimer = window.setTimeout(initialize, 200);
  }

  function onScriptLoad() {
    window.clearTimeout(retryTimer);
    retryTimer = 0;
    initialize();
  }

  function onScriptError() {
    window.console.error("[Akkad] Failed to load the WhatsApp widget script.");
  }

  function appendScript() {
    idleHandle = 0;
    idleTimer = 0;
    if (!active) return;

    const alreadyAdded = document.querySelector(`script[src="${SCRIPT_URL}"]`);
    if (alreadyAdded) {
      script = alreadyAdded;
      script.addEventListener("load", onScriptLoad, { once: true });
      retryTimer = window.setTimeout(initialize, 500);
      return;
    }

    script = document.createElement("script");
    script.async = true;
    script.src = SCRIPT_URL;
    script.addEventListener("load", onScriptLoad, { once: true });
    script.addEventListener("error", onScriptError, { once: true });
    retryTimer = window.setTimeout(initialize, 500);
    (document.head || document.documentElement).appendChild(script);
  }

  function scheduleScript() {
    if (!active || loadScheduled) return;
    loadScheduled = true;
    window.clearTimeout(loadTimer);
    loadTimer = 0;

    if (typeof window.requestIdleCallback === "function") {
      idleHandle = window.requestIdleCallback(appendScript, {
        timeout: IDLE_TIMEOUT_MS
      });
    } else {
      idleTimer = window.setTimeout(appendScript, 0);
    }
  }

  function onWindowLoad() {
    scheduleScript();
  }

  if (existing) {
    existing.addEventListener("load", onScriptLoad, { once: true });
    retryTimer = window.setTimeout(initialize, 500);
  } else if (document.readyState === "complete") {
    scheduleScript();
  } else {
    window.addEventListener("load", onWindowLoad, { once: true });
    loadTimer = window.setTimeout(scheduleScript, LOAD_FALLBACK_MS);
  }

  return () => {
    active = false;
    window.clearTimeout(retryTimer);
    window.clearTimeout(loadTimer);
    window.clearTimeout(idleTimer);
    if (idleHandle && typeof window.cancelIdleCallback === "function") {
      window.cancelIdleCallback(idleHandle);
    }
    window.removeEventListener("load", onWindowLoad);
    script?.removeEventListener("load", onScriptLoad);
    if (!existing) script?.removeEventListener("error", onScriptError);
  };
}
