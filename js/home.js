(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);

  // Local clock and date.
  function updateClock() {
    const now = new Date();
    $("#status-date").textContent = [
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
      String(now.getFullYear()).slice(-2)
    ].join(".");
    $("#status-time").textContent = now.toLocaleTimeString([], {
      hour: "numeric", minute: "2-digit"
    });
  }
  updateClock();
  setInterval(updateClock, 1000);

  // Device battery, where the browser exposes the Battery Status API.
  async function initBattery() {
    const level = $("#battery-level");
    const icon = $("#battery-icon");
    if (!navigator.getBattery) {
      level.textContent = "n/a";
      return;
    }
    try {
      const battery = await navigator.getBattery();
      const render = () => {
        const percent = Math.round(battery.level * 100);
        level.textContent = percent + "%";
        icon.className = battery.charging ? "ri-battery-charge-line" :
          percent >= 75 ? "ri-battery-2-line" :
          percent >= 35 ? "ri-battery-low-line" : "ri-battery-line";
      };
      render();
      battery.addEventListener("levelchange", render);
      battery.addEventListener("chargingchange", render);
    } catch {
      level.textContent = "n/a";
    }
  }
  initBattery();

  // Rotating homepage copy. The final line triggers the surprise.
  const messages = [
    "welcome home.",
    "welcome to bedrock.",
    "a little something for everyone.",
    "1000+ games. and we're just getting started.",
    "built different. literally.",
    "take a look around.",
    "you found the good stuff.",
    "okay. one last thing...",
    "WAIT. WHO'S THAT?"
  ];
  let messageIndex = 0;
  const message = $("#rotating-line");
  const scare = $("#jumpscare");
  function showNextMessage() {
    message.classList.add("swap");
    setTimeout(() => {
      messageIndex = (messageIndex + 1) % messages.length;
      message.textContent = messages[messageIndex];
      message.classList.remove("swap");
      if (messageIndex === messages.length - 1) triggerJumpscare();
    }, 260);
  }
  function triggerJumpscare() {
    scare.classList.add("active");
    scare.setAttribute("aria-hidden", "false");
    setTimeout(() => {
      scare.classList.remove("active");
      scare.setAttribute("aria-hidden", "true");
    }, 1800);
  }
  setTimeout(() => {
    showNextMessage();
    setInterval(showNextMessage, 3200);
  }, 2600);

  // Collapsible top dock, remembered on this device.
  const toggle = $("#dock-toggle");
  const collapsed = localStorage.getItem("bedrock.menu.collapsed") === "1";
  document.body.classList.toggle("menu-collapsed", collapsed);
  function setMenuState(value) {
    document.body.classList.toggle("menu-collapsed", value);
    toggle.setAttribute("aria-expanded", String(!value));
    toggle.setAttribute("aria-label", value ? "Expand menu" : "Collapse menu");
    toggle.title = value ? "Expand menu" : "Collapse menu";
    toggle.innerHTML = value
      ? '<i class="ri-arrow-down-s-line" aria-hidden="true"></i>'
      : '<i class="ri-arrow-up-s-line" aria-hidden="true"></i>';
    localStorage.setItem("bedrock.menu.collapsed", value ? "1" : "0");
  }
  setMenuState(collapsed);
  toggle.addEventListener("click", () => {
    setMenuState(!document.body.classList.contains("menu-collapsed"));
  });

  // Background star field.
  const canvas = $("#stars");
  const ctx = canvas.getContext("2d");
  let stars = [];
  function resizeStars() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(innerWidth * ratio);
    canvas.height = Math.floor(innerHeight * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    stars = Array.from({ length: Math.min(130, Math.floor(innerWidth * innerHeight / 9500)) }, () => ({
      x: Math.random() * innerWidth, y: Math.random() * innerHeight,
      radius: Math.random() * 1.15 + .2, alpha: Math.random() * .55 + .12,
      phase: Math.random() * Math.PI * 2
    }));
  }
  let frame = 0;
  function drawStars() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    frame += .012;
    for (const star of stars) {
      const alpha = star.alpha * (.72 + Math.sin(frame + star.phase) * .28);
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255," + alpha + ")";
      ctx.fill();
    }
    requestAnimationFrame(drawStars);
  }
  resizeStars();
  window.addEventListener("resize", resizeStars);
  drawStars();

  // Live presence. Falls back to the displayed single visitor if unavailable.
  async function initPresence() {
    const output = $("#online-count");
    try {
      const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
      const supabase = createClient(
        "https://bxsiniqhswmiokqshcgi.supabase.co",
        "sb_publishable_UHN349V0ftl3nJVle0za2Q_oWeHWMvd"
      );
      const key = crypto.randomUUID ? crypto.randomUUID() : "visitor-" + Date.now();
      const channel = supabase.channel("bedrock-live-viewers", {
        config: { presence: { key } }
      });
      const updateCount = () => {
        const state = channel.presenceState();
        const count = Object.values(state).reduce((sum, entries) => sum + entries.length, 0);
        output.textContent = count + " online";
      };
      channel.on("presence", { event: "sync" }, updateCount)
        .on("presence", { event: "join" }, updateCount)
        .on("presence", { event: "leave" }, updateCount)
        .subscribe(async status => {
          if (status === "SUBSCRIBED") {
            await channel.track({ online_at: new Date().toISOString() });
            updateCount();
          }
        });
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") channel.track({ online_at: new Date().toISOString() });
        else channel.untrack();
      });
      window.addEventListener("pagehide", () => channel.untrack(), { once: true });
    } catch {
      output.textContent = "1 online";
    }
  }
  initPresence();
})();
