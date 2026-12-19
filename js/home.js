(() => {
    "use strict";

    const $ = (s) => document.querySelector(s);
    const line = $("#rotating-line");
    const scare = $("#jumpscare");
    const scareAudio = $("#jumpscare-audio");

    const jumpscareLine = "HAHAHAHAHA";

    const lines = [
        "welcome home.",
        "made by the goat again",
        "(💢,,>﹏<,,) b-ba-ka!",
        "ALLUAH AKBAR",
        "breaking news, better site is here",
        "well well well",
        "FINALLY! ROBLOX ACTUALLY WORKS!",
        "apps are better, and working.",
        "enjoy titles like doomsday, one peice, and idk cars?",
        "bro is still here",
        "fun fact: spydr got around 300 users on the app, at once (NEW USERS)",
        "yk how many bedrock has?",
        "idk 😭",
        "how do 6th graders get this site?",
        "you got all that time and still chose to read this 🥀",
        "you could have done your homework, but nah",
        "sooo...hows your day?",
        jumpscareLine
    ];

    let index = 0;

    function clock() {
        const d = new Date();

        $("#status-date").textContent = [
            String(d.getMonth() + 1).padStart(2, "0"),
            String(d.getDate()).padStart(2, "0"),
            String(d.getFullYear()).slice(-2)
        ].join(".");

        $("#status-time").textContent = d.toLocaleTimeString([], {
            hour: "numeric",
            minute: "2-digit"
        });
    }

    clock();
    setInterval(clock, 1000);

    async function battery() {
        const level = $("#battery-level");
        const icon = $("#battery-icon");

        if (!navigator.getBattery) {
            level.textContent = "n/a";
            return;
        }

        try {
            const b = await navigator.getBattery();

            const render = () => {
                const p = Math.round(b.level * 100);

                level.textContent = p + "%";
                icon.className = b.charging
                    ? "ri-battery-charge-line"
                    : p >= 75
                        ? "ri-battery-2-line"
                        : p >= 35
                            ? "ri-battery-low-line"
                            : "ri-battery-line";
            };

            render();

            b.addEventListener("levelchange", render);
            b.addEventListener("chargingchange", render);
        } catch {
            level.textContent = "n/a";
        }
    }

    battery();

    function jumpscare() {
        scare.classList.add("active");
        scare.setAttribute("aria-hidden", "false");

        if (scareAudio) {
            try {
                scareAudio.pause();
                scareAudio.currentTime = 0;

                const p = scareAudio.play();

                if (p && p.catch) {
                    p.catch(() => {});
                }
            } catch {}
        }

        setTimeout(() => {
            scare.classList.remove("active");
            scare.setAttribute("aria-hidden", "true");

            if (scareAudio) {
                scareAudio.pause();
                scareAudio.currentTime = 0;
            }
        }, 1800);
    }

    function nextLine() {
        line.classList.add("swap");

        setTimeout(() => {
            index = (index + 1) % lines.length;
            line.textContent = lines[index];
            line.classList.remove("swap");

            if (index === lines.length - 1) {
                jumpscare();
            }
        }, 260);
    }

    setTimeout(() => {
        nextLine();
        setInterval(nextLine, 3200);
    }, 2600);

    const canvas = $("#stars");
    const ctx = canvas.getContext("2d");

    let stars = [];
    let frame = 0;

    function resize() {
        const r = Math.min(devicePixelRatio || 1, 2);

        canvas.width = innerWidth * r;
        canvas.height = innerHeight * r;

        ctx.setTransform(r, 0, 0, r, 0, 0);

        stars = Array.from(
            {
                length: Math.min(
                    130,
                    Math.floor(innerWidth * innerHeight / 9500)
                )
            },
            () => ({
                x: Math.random() * innerWidth,
                y: Math.random() * innerHeight,
                r: Math.random() * 1.15 + 0.2,
                a: Math.random() * 0.55 + 0.12,
                p: Math.random() * 6.28
            })
        );
    }

    function draw() {
        ctx.clearRect(0, 0, innerWidth, innerHeight);
        frame += 0.012;

        for (const s of stars) {
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);

            ctx.fillStyle =
                "rgba(255,255,255," +
                (s.a * (0.72 + Math.sin(frame + s.p) * 0.28)) +
                ")";

            ctx.fill();
        }

        requestAnimationFrame(draw);
    }

    resize();
    addEventListener("resize", resize);
    draw();

    async function presence() {
        const out = $("#online-count");

        try {
            const { createClient } = await import(
                "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm"
            );

            const client = createClient(
                "https://bxsiniqhswmiokqshcgi.supabase.co",
                "sb_publishable_UHN349V0ftl3nJVle0za2Q_oWeHWMvd"
            );

            const key = crypto.randomUUID
                ? crypto.randomUUID()
                : "visitor-" + Date.now();

            const channel = client.channel("bedrock-live-viewers", {
                config: {
                    presence: { key }
                }
            });

            const count = () => {
                const state = channel.presenceState();

                out.textContent =
                    Object.values(state).reduce(
                        (n, items) => n + items.length,
                        0
                    ) + " online";
            };

            channel
                .on("presence", { event: "sync" }, count)
                .on("presence", { event: "join" }, count)
                .on("presence", { event: "leave" }, count)
                .subscribe(async (status) => {
                    if (status === "SUBSCRIBED") {
                        await channel.track({
                            online_at: new Date().toISOString()
                        });

                        count();
                    }
                });

            document.addEventListener("visibilitychange", () => {
                document.visibilityState === "visible"
                    ? channel.track({
                        online_at: new Date().toISOString()
                    })
                    : channel.untrack();
            });

            addEventListener(
                "pagehide",
                () => channel.untrack(),
                { once: true }
            );
        } catch {
            out.textContent = "1 online";
        }
    }

    presence();
})();
