(() => {
  "use strict";

  const ASSET_VERSION = "3.0.0-alpha.1";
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

  function versioned(path) {
    return path + "?v=" + encodeURIComponent(ASSET_VERSION);
  }

  function withTimeout(promise, label, milliseconds = 20000) {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(label + " timed out after " + milliseconds / 1000 + " seconds.")), milliseconds);
      })
    ]).finally(() => clearTimeout(timer));
  }

  function loadScript(path) {
    const src = versioned(path);
    return new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-bedrock-src="' + path + '"]');
      if (existing && existing.dataset.loaded === "true") {
        resolve();
        return;
      }
      if (existing) existing.remove();

      const script = document.createElement("script");
      script.src = src;
      script.dataset.bedrockSrc = path;
      script.onload = () => {
        script.dataset.loaded = "true";
        resolve();
      };
      script.onerror = () => {
        script.remove();
        reject(new Error("Could not load " + path + ". Check the HOKAS asset route."));
      };
      document.head.appendChild(script);
    });
  }

  function resolveControllerClass() {
    const api = window.$scramjetController;
    if (api && typeof api.Controller === "function") return api.Controller;
    if (window.ScramjetController && typeof window.ScramjetController === "function") {
      return window.ScramjetController;
    }
    return null;
  }

  async function initialize() {
    if (!("serviceWorker" in navigator)) {
      throw new Error("This browser does not support service workers.");
    }

    // Remove the obsolete root worker from the earlier setup. Keep unrelated
    // scoped workers (for example the game-paths worker) untouched.
    const existingRegistrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(existingRegistrations.map((item) => {
      const scriptUrl =
        item.active?.scriptURL ||
        item.waiting?.scriptURL ||
        item.installing?.scriptURL ||
        "";
      const pathname = scriptUrl ? new URL(scriptUrl).pathname : "";
      if (item.scope === location.origin + "/" &&
          (pathname === "/sw.js")) {
        return item.unregister();
      }
      return Promise.resolve(false);
    }));

    // Check the controller bundle before installing the worker. This turns
    // HOKAS/Vercel 404 or HTML fallback responses into a useful error.
    const controllerResponse = await fetch("/controller/controller.sw.js", {
      cache: "no-store",
      credentials: "same-origin"
    });
    const controllerType = controllerResponse.headers.get("content-type") || "";
    if (!controllerResponse.ok || !/(javascript|ecmascript)/i.test(controllerType)) {
      const preview = (await controllerResponse.text()).slice(0, 160).replace(/\s+/g, " ");
      throw new Error(
        "Scramjet controller worker unavailable (" +
        controllerResponse.status + ", " + (controllerType || "unknown content type") +
        "). HOKAS /controller route returned: " + preview
      );
    }

    const registration = await navigator.serviceWorker.register("/js/bedrock-sw.js", {
      scope: "/",
      updateViaCache: "none"
    }).then((value) => value).catch((error) => {
      throw new Error("Bedrock service worker registration failed: " + (error.message || error));
    });
    setStatus("starting service worker", "loading");
    const readyRegistration = await withTimeout(
      navigator.serviceWorker.ready,
      "Service worker startup"
    );
    const serviceworker =
      readyRegistration.active ||
      registration.active ||
      registration.waiting ||
      registration.installing;
    if (!serviceworker) {
      throw new Error("The Bedrock service worker did not start.");
    }

    // Scramjet 3.x asset order and canonical package filenames.
    await loadScript("/scram/scramjet.js");
    await loadScript("/controller/controller.api.js");
    await loadScript("/scram/scramjet-utils.js");

    const libcurlResponse = await fetch("/libcurl/index.mjs", {
      cache: "no-store",
      credentials: "same-origin"
    });
    const libcurlType = libcurlResponse.headers.get("content-type") || "";
    if (!libcurlResponse.ok || !/(javascript|ecmascript)/i.test(libcurlType)) {
      const preview = (await libcurlResponse.text()).slice(0, 180).replace(/\s+/g, " ");
      throw new Error(
        "Libcurl transport unavailable (" +
        libcurlResponse.status + ", " + (libcurlType || "unknown content type") +
        "). Vercel transport route returned: " + preview
      );
    }

    const transportModule = await import("/libcurl/index.mjs?transport=2.0.6");
    const LibcurlClient =
      transportModule.LibcurlClient ||
      transportModule.default ||
      window.LibcurlClient;
    const Controller = resolveControllerClass();

    if (typeof LibcurlClient !== "function") {
      throw new Error("Libcurl did not export a client. Check HOKAS /libcurl/ files.");
    }
    if (typeof Controller !== "function") {
      throw new Error("Scramjet Controller did not initialize. Check /controller/controller.api.js.");
    }

    const socketProtocol = location.protocol === "https:" ? "wss:" : "ws:";
    // Wisp endpoints must end in "/". The Vercel relay forwards this path
    // to HOKAS as /wisp/.
    const wispUrl = socketProtocol + "//" + location.host + "/api/wisp/";
    const transport = new LibcurlClient({ wisp: wispUrl });

    setStatus("starting transport", "loading");
    await withTimeout(transport.init(), "Libcurl transport startup");

    setStatus("starting browser", "loading");
    controller = new Controller({ serviceworker, transport });
    if (typeof controller.wait === "function") {
      await withTimeout(controller.wait(), "Scramjet controller startup");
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
    const value = raw.trim();
    if (!value) return null;

    let url;
    if (!/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(value) &&
        !/^[^\s/]+\.[a-zA-Z]{2,}(?::\d+)?(?:\/|$)/.test(value)) {
      url = new URL("https://www.google.com/search?q=" + encodeURIComponent(value));
    } else {
      url = new URL(/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(value) ? value : "https://" + value);
    }

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new Error("Only HTTP and HTTPS addresses are supported.");
    }

    const host = url.hostname.toLowerCase();
    if (host !== "google.com" && !host.endsWith(".google.com")) {
      throw new Error("Only google.com and its subdomains are allowed.");
    }
    if (url.port && url.port !== "443" && url.port !== "80") {
      throw new Error("Only standard web ports are allowed.");
    }
    url.protocol = "https:";
    url.port = "";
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
      } else {
        throw new Error("This Scramjet build does not expose frame navigation.");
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
    showToast(error.message || "Browser connection failed. Check the Bedrock proxy server.");
  });
})();