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
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Could not load " + src));
      document.head.appendChild(script);
    });
  }

  async function initialize() {
    if (!("serviceWorker" in navigator)) {
      throw new Error("This browser does not support service workers.");
    }

    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    const registration = await navigator.serviceWorker.ready;
    const serviceworker = registration.active || registration.waiting || registration.installing;
    if (!serviceworker) throw new Error("The Bedrock service worker did not start.");

    await loadScript("/scram/scramjet.js");
    await loadScript("/controller/controller.api.js");
    await loadScript("/utils/scramjet-utils.js");

    const transportModule = await import("/libcurl/index.mjs");
    const LibcurlClient = transportModule.default || transportModule.LibcurlClient;
    const Controller = window.$scramjetController && window.$scramjetController.Controller;

    if (!LibcurlClient || !Controller) {
      throw new Error("The Scramjet browser runtime did not initialize correctly.");
    }

    const socketProtocol = location.protocol === "https:" ? "wss:" : "ws:";
    const transport = new LibcurlClient({
      wisp: socketProtocol + "//" + location.host + "/api/wisp"
    });

    controller = new Controller({ serviceworker, transport });
    await controller.wait();

    frame = controller.createFrame();
    frame.element.className = "bedrock-proxy-frame";
    frame.element.setAttribute("title", "Google");
    frame.element.setAttribute("allow", "fullscreen");
    frameWrap.appendChild(frame.element);

    setStatus("connected", "ready");
    return true;
  }

  function normalizeGoogleAddress(raw) {
    let value = raw.trim();
    if (!value) return null;

    if (!/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(value)) {
      if (/^(localhost|127\.0\.0\.1|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(?:\/|$)/i.test(value)) {
        throw new Error("Only google.com and its subdomains are allowed.");
      }
      if (/^[^\s/]+\.[a-z]{2,}(?::\d+)?(?:\/|$)/i.test(value)) {
        value = "https://" + value;
      } else {
        value = "https://www.google.com/search?q=" + encodeURIComponent(value);
      }
    }

    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new Error("Only web addresses are supported.");
    }
    if (host !== "google.com" && !host.endsWith(".google.com")) {
      throw new Error("Only google.com and its subdomains are allowed.");
    }
    if (url.port && url.port !== "80" && url.port !== "443") {
      throw new Error("Only standard web ports are allowed.");
    }
    return url.href;
  }

  function navigate(raw) {
    try {
      const url = normalizeGoogleAddress(raw);
      if (!url) return;
      if (!frame) throw new Error("The browser is still connecting. Try again in a moment.");
      frame.go(url);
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

  $("home-button").addEventListener("click", () => navigate("https://www.google.com"));
  $("reload-button").addEventListener("click", () => {
    if (frame && frame.element.contentWindow) {
      frame.element.contentWindow.location.reload();
    }
  });

  initialize().catch((error) => {
    console.error("[Bedrock Browser]", error);
    setStatus("offline", "error");
    showToast("Browser connection failed. Check the Bedrock proxy server.");
  });
})();
