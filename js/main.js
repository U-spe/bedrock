(() => {
  "use strict";

  const time = document.getElementById("time");
  const date = document.getElementById("date");
  const line = document.getElementById("rotating-line");
  const scare = document.getElementById("jumpscare");

  function updateClock() {
    const now = new Date();
    if (time) time.textContent = now.toLocaleTimeString([], {
      hour: "2-digit", minute: "2-digit", second: "2-digit"
    });
    if (date) date.textContent = now.toLocaleDateString([], {
      weekday: "short", month: "short", day: "numeric", year: "numeric"
    });
  }
  updateClock();
  window.setInterval(updateClock, 1000);

  const lines = [
    "welcome home.",
    "your games are waiting.",
    "built different. probably.",
    "take a break. play something.",
    "WAIT. WHO'S THAT?"
  ];
  let lineIndex = 0;
  let scareTimer;
  function nextLine() {
    if (!line) return;
    line.classList.add("swap");
    window.setTimeout(() => {
      lineIndex = (lineIndex + 1) % lines.length;
      line.textContent = lines[lineIndex];
      line.classList.remove("swap");
      if (lineIndex === lines.length - 1 && scare) {
        scare.classList.add("active");
        scare.setAttribute("aria-hidden", "false");
        window.clearTimeout(scareTimer);
        scareTimer = window.setTimeout(() => {
          scare.classList.remove("active");
          scare.setAttribute("aria-hidden", "true");
        }, 1200);
      }
    }, 250);
  }
  if (line) window.setInterval(nextLine, 4200);

  const canvas = document.getElementById("stars-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let stars = [], width = 0, height = 0, ratio = 1;

  function resize() {
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.min(150, Math.floor(width * height / 9000));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: Math.random() * 1.15 + .25,
      alpha: Math.random() * .48 + .12,
      phase: Math.random() * Math.PI * 2,
      speed: Math.random() * .012 + .003
    }));
  }
  function draw() {
    ctx.clearRect(0, 0, width, height);
    for (const star of stars) {
      star.phase += star.speed;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(213,235,221,${star.alpha * (.72 + Math.sin(star.phase) * .28)})`;
      ctx.fill();
    }
    window.requestAnimationFrame(draw);
  }
  window.addEventListener("resize", resize);
  resize();
  draw();
})();