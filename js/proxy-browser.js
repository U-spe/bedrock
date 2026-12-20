(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const form = $("search-form");
  const addressInput = $("address");
  const welcome = $("welcome");
  const browserView = $("browser-view");
  const frameWrap = $("frame-wrap");
  const status = $("connection-status");
  const statusDot = $("connection-dot");
  const currentAddress = $("current-address");
  const toast = $("toast");

  let controller;
  let frame;
  let toastTimer;

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
  }

  function setStatus(message, state) {
    status.textContent = message;
    statusDot.className = "connection-dot" + (state ? " " + state : "");
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        resolve();
        return;
      }
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Could not load " + src));
      document.head.appendChild(script);
    });
  }

  async function loadFirstScript(candidates) {
    let lastError;
    for (const src of candidates) {
      try {
        await loadScript(src);
        return src;
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error("Failed to load script bundle.");
  }

  async function loadLibcurlModule() {
    const candidates = [
      "/libcurl/index.mjs",
      "/libcurl/index.js",
      "/libcurl/libcurl.mjs"
    ];

    let lastError;
    for (const specifier of candidates) {
      try {
        const mod = await import(/* @vite-ignore */ specifier);
        const Client =
          mod.default ||
          mod.LibcurlClient ||
          mod.BareClient ||
          window.LibcurlClient;
        if (Client) return Client;
      } catch (err) {
        lastError = err;
      }
    }

    if (window.LibcurlClient) return window.LibcurlClient;
    throw lastError || new Error("Failed to load dynamically imported module: /libcurl/index.mjs");
  }

  function resolveControllerClass() {
    // Scramjet 3.x / HOKAS globals
    if (typeof window.$scramjetLoadController === "function") {
      const loaded = window.$scramjetLoadController();
      if (loaded && loaded.ScramjetController) return loaded.ScramjetController;
      if (typeof loaded === "function") return loaded;
    }

    if (window.ScramjetController) return window.ScramjetController;

    // Scramjet 2.1.x fallback
    if (window.$scramjetController && window.$scramjetController.Controller) {
      return window.$scramjetController.Controller;
    }

    return null;
  }

  async function initialize() {
    if (!("serviceWorker" in navigator)) {
      throw new Error("This browser does not support service workers.");
    }

    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    const registration = await navigator.serviceWorker.ready;
    const serviceworker =
      registration.active || registration.waiting || registration.installing;
    if (!serviceworker) {
      throw new Error("The Bedrock service worker did not start.");
    }

    // Support both Scramjet 3.x (HOKAS) and 2.1.x asset paths
    await loadFirstScript([
      "/scram/scramjet.all.js",
      "/scram/scramjet.controller.js",
      "/scram/scramjet.js"
    ]);

    await loadFirstScript([
      "/controller/controller.api.js",
      "/scram/controller.api.js"
    ]).catch(() => null);

    await loadFirstScript([
      "/utils/scramjet-utils.js",
      "/scram/scramjet-utils.js"
    ]).catch(() => null);

    const LibcurlClient = await loadLibcurlModule();
    const Controller = resolveControllerClass();

    if (!LibcurlClient || !Controller) {
      throw new Error("The Scramjet browser runtime did not initialize correctly.");
    }

    const socketProtocol = location.protocol === "https:" ? "wss:" : "ws:";
    const wispUrl = socketProtocol + "//" + location.host + "/api/wisp";
    const transport = new LibcurlClient({ wisp: wispUrl });

    controller = new Controller({
      serviceworker,
      transport,
      prefix: "/scram/"
    });

    if (typeof controller.wait === "function") {
      await controller.wait();
    } else if (typeof controller.init === "function") {
      await controller.init();
    }

    frame = controller.createFrame();
    frame.element.className = "bedrock-proxy-frame";
    frame.element.setAttribute("title", "Browser");
    frame.element.setAttribute("allow", "fullscreen");
    frameWrap.appendChild(frame.element);

    setStatus("connected", "ready");
    return true;
  }

  function normalizeAddress(raw) {
    let value = raw.trim();
    if (!value) return null;

    if (!/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(value)) {
      if (/^(localhost|127\.0\.0\.1|\d{1,3}(?:\.\d{1,3}){3}|[^\s/]+\.[a-zA-Z]{2,})(?::\d+)?(?:\/|$)/.test(value)) {
        value = "https://" + value;
      } else {
        value = "https://duckduckgo.com/?q=" + encodeURIComponent(value);
      }
    }

    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new Error("Only http and https addresses are supported.");
    }
    return url.href;
  }

  function navigate(raw) {
    try {
      const url = normalizeAddress(raw);
      if (!url) return;
      if (!frame) {
        throw new Error("The browser is still connecting. Try again in a moment.");
      }
      if (typeof frame.go === "function") {
        frame.go(url);
      } else if (typeof frame.navigate === "function") {
        frame.navigate(url);
      } else if (frame.element) {
        frame.element.src = url;
      }
      currentAddress.textContent = new URL(url).hostname;
      welcome.hidden = true;
      browserView.hidden = false;
    } catch (error) {
      showToast(error.message || "Could not open that address.");
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    navigate(addressInput.value);
  });

  $("home-button").addEventListener("click", () => {
    browserView.hidden = true;
    welcome.hidden = false;
    currentAddress.textContent = "";
  });

  $("reload-button").addEventListener("click", () => {
    if (frame && frame.element && frame.element.contentWindow) {
      frame.element.contentWindow.location.reload();
    }
  });

  initialize().catch((error) => {
    console.error("[Bedrock Browser]", error);
    setStatus("offline", "error");
    showToast("Browser connection failed. Check the Bedrock proxy server.");
  });
})();
