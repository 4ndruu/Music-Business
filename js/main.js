(() => {
  const FPS = 60;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const pad = (n) => String(n).padStart(2, "0");
  const toTimecode = (frames) => {
    const f = frames % FPS;
    const s = Math.floor(frames / FPS);
    return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}:${pad(f)}`;
  };

  /* ---------- Barra: fondo sólido + código de tiempo ligado al scroll ---------- */
  const bar = document.querySelector("[data-bar]");
  const tcs = document.querySelectorAll("[data-timecode]");
  const head = document.querySelector("[data-playhead]");
  const PAGE_SECONDS = 210; // la página se lee como un video de 3:30

  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      bar.classList.toggle("is-solid", window.scrollY > 24);
      const code = toTimecode(Math.round(p * PAGE_SECONDS * FPS));
      tcs.forEach((el) => { el.textContent = code; });
      head.style.transform = `scaleX(${p})`;
      ticking = false;
    });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  /* ---------- Portada: reel opcional, si no existe se usa la escena generada ---------- */
  const reel = document.querySelector("[data-reel]");
  const canvas = document.querySelector("[data-footage]");

  if (reel && !reel.querySelector("source")?.getAttribute("src")) reel.remove();
  if (reel && reel.isConnected) {
    reel.addEventListener("canplay", () => {
      reel.classList.add("is-ready");
      canvas.style.display = "none";
      if (!reduceMotion) reel.play().catch(() => {});
    }, { once: true });
    reel.querySelector("source").addEventListener("error", () => reel.remove(), { once: true });
  }

  if (canvas) footage(canvas);

  function footage(cv) {
    const ctx = cv.getContext("2d");
    const SCALE = 0.5;
    let w = 0, h = 0, t = 0, last = 0, running = true, raf = 0;

    // Grano: una textura de ruido que se desplaza cada cuadro
    const grain = document.createElement("canvas");
    grain.width = grain.height = 160;
    const g = grain.getContext("2d");
    const img = g.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);

    // Luces de escenario: haces desde arriba y desenfoques flotando
    const beams = Array.from({ length: 3 }, (_, i) => ({
      x: 0.22 + i * 0.3 + (Math.random() - 0.5) * 0.08,
      spread: 0.2 + Math.random() * 0.12,
      phase: Math.random() * Math.PI * 2,
      speed: 0.08 + Math.random() * 0.1,
      power: 0.08 + Math.random() * 0.05,
    }));
    const orbs = Array.from({ length: 14 }, () => ({
      x: Math.random(), y: 0.25 + Math.random() * 0.7,
      r: 0.02 + Math.random() * 0.06,
      vx: (Math.random() - 0.5) * 0.008, vy: -0.004 - Math.random() * 0.01,
      a: 0.05 + Math.random() * 0.12,
    }));

    const resize = () => {
      const rect = cv.getBoundingClientRect();
      w = cv.width = Math.max(1, Math.round(rect.width * SCALE));
      h = cv.height = Math.max(1, Math.round(rect.height * SCALE));
    };

    const draw = (dt) => {
      t += dt;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#050505";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      ctx.filter = `blur(${Math.max(10, w * 0.035)}px)`;

      for (const b of beams) {
        const sway = Math.sin(t * b.speed + b.phase) * 0.22;
        const x0 = b.x * w;
        const x1 = (b.x + sway) * w;
        const half = b.spread * w;
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        const flick = b.power * (0.8 + 0.2 * Math.sin(t * 2.1 + b.phase));
        grad.addColorStop(0, `rgba(242,242,240,${flick * 2.2})`);
        grad.addColorStop(0.55, `rgba(242,242,240,${flick * 0.6})`);
        grad.addColorStop(1, "rgba(242,242,240,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x0 - 2, 0);
        ctx.lineTo(x0 + 2, 0);
        ctx.lineTo(x1 + half, h);
        ctx.lineTo(x1 - half, h);
        ctx.closePath();
        ctx.fill();
      }

      ctx.filter = "none";
      for (const o of orbs) {
        o.x += o.vx * dt; o.y += o.vy * dt;
        if (o.y < -0.1) { o.y = 1.1; o.x = Math.random(); }
        if (o.x < -0.1) o.x = 1.1; else if (o.x > 1.1) o.x = -0.1;
        const r = o.r * Math.max(w, h);
        const rg = ctx.createRadialGradient(o.x * w, o.y * h, 0, o.x * w, o.y * h, r);
        rg.addColorStop(0, `rgba(242,242,240,${o.a})`);
        rg.addColorStop(0.6, `rgba(242,242,240,${o.a * 0.35})`);
        rg.addColorStop(1, "rgba(242,242,240,0)");
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(o.x * w, o.y * h, r, 0, Math.PI * 2); ctx.fill();
      }

      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.07;
      const ox = Math.floor(Math.random() * 160), oy = Math.floor(Math.random() * 160);
      ctx.fillStyle = ctx.createPattern(grain, "repeat");
      ctx.save(); ctx.translate(-ox, -oy); ctx.fillRect(ox, oy, w, h); ctx.restore();
      ctx.globalAlpha = 1;
    };

    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 1000 / FPS) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / FPS;
      last = now;
      draw(dt);
    };

    resize();
    draw(0);
    window.addEventListener("resize", () => { resize(); draw(0); });
    if (reduceMotion) return;

    raf = requestAnimationFrame(loop);
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !running) { running = true; last = 0; raf = requestAnimationFrame(loop); }
      else if (!entry.isIntersecting && running) { running = false; cancelAnimationFrame(raf); }
    }).observe(cv);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { running = false; cancelAnimationFrame(raf); }
      else if (!running) { running = true; last = 0; raf = requestAnimationFrame(loop); }
    });
  }

  /* ---------- Videos: miniatura de YouTube, reproducción en el lugar, crédito al pasar ---------- */
  const isYouTubeId = (id) => /^[\w-]{6,20}$/.test(id);
  // Acepta el link completo (youtu.be/…, youtube.com/watch?v=…, /shorts/…, /embed/…) o solo el código
  const youTubeId = (value = "") => {
    const v = value.trim();
    const m = v.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{6,20})/);
    return m ? m[1] : v;
  };

  document.querySelectorAll(".clip").forEach((clip) => {
    const id = youTubeId(clip.dataset.youtube);
    const frame = clip.querySelector(".clip__frame");
    const poster = clip.querySelector(".clip__poster");
    const clipTc = clip.querySelector(".clip__tc");
    let tcTimer = 0, frames = 0;

    if (isYouTubeId(id)) {
      clip.classList.add("has-video");
      poster.style.backgroundImage = `url("https://i.ytimg.com/vi/${id}/hqdefault.jpg")`;
    }

    const cue = () => {
      clip.classList.remove("is-cued");
      void clip.offsetWidth; // reinicia la animación del crédito
      clip.classList.add("is-cued");
      if (reduceMotion) return;
      clearInterval(tcTimer);
      frames = 0;
      tcTimer = setInterval(() => { frames += 1; clipTc.textContent = toTimecode(frames); }, 1000 / FPS);
    };
    const uncue = () => clearInterval(tcTimer);

    frame.addEventListener("mouseenter", cue);
    frame.addEventListener("focus", cue);
    frame.addEventListener("mouseleave", uncue);
    frame.addEventListener("blur", uncue);

    frame.addEventListener("click", () => {
      if (!isYouTubeId(id)) {
        frame.querySelector(".clip__slot").textContent = "Video próximamente";
        return;
      }
      uncue();
      const title = frame.getAttribute("aria-label").replace("Reproducir: ", "");
      frame.replaceWith(createPlayer(id, title, poster.style.backgroundImage));
    });
  });

  /* ---------- Reproductor: video limpio y controles propios que se esconden ---------- */
  const players = [];
  const ICONS = {
    play: '<path d="M8 5.5v13l11-6.5z"/>',
    pause: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>',
    sound: '<path d="M3.5 9.5H7L11.5 5.5v13L7 14.5H3.5z"/><path class="stroke" d="M15 9a4.2 4.2 0 0 1 0 6M17.8 6.3a8 8 0 0 1 0 11.4"/>',
    muted: '<path d="M3.5 9.5H7L11.5 5.5v13L7 14.5H3.5z"/><path class="stroke" d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>',
  };
  const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  const clock = (sec) => {
    const s = Math.max(0, Math.floor(sec || 0));
    return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
  };
  const escapeAttr = (t) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const send = (p, msg) => p.iframe.contentWindow?.postMessage(JSON.stringify(msg), "*");
  const cmd = (p, func, args = []) => send(p, { event: "command", func, args });

  function createPlayer(id, title, posterImage) {
    const params = new URLSearchParams({
      autoplay: "1", controls: "0", rel: "0", enablejsapi: "1", playsinline: "1",
      disablekb: "1", iv_load_policy: "3", fs: "0", cc_load_policy: "0",
    });
    if (location.origin && location.origin !== "null") params.set("origin", location.origin);
    const t = escapeAttr(title);

    const holder = document.createElement("div");
    holder.className = "clip__frame player is-paused";
    holder.innerHTML = `
      <iframe src="https://www.youtube-nocookie.com/embed/${id}?${params}" title="${t}" allow="autoplay; encrypted-media; picture-in-picture" tabindex="-1"></iframe>
      <button class="player__shield" type="button" aria-label="Reproducir o pausar: ${t}"></button>
      <span class="player__poster" aria-hidden="true"><span class="clip__play">${svg("play")}</span></span>
      <div class="player__bar">
        <button class="player__btn" type="button" data-act="toggle" aria-label="Reproducir">${svg("play")}</button>
        <span class="player__time">00:00 / 00:00</span>
        <input class="player__seek" type="range" min="0" max="1000" step="1" value="0" aria-label="Posición del video">
        <button class="player__btn" type="button" data-act="mute" aria-label="Silenciar">${svg("sound")}</button>
      </div>`;
    holder.querySelector(".player__poster").style.backgroundImage = posterImage;

    const p = {
      holder, iframe: holder.querySelector("iframe"),
      state: -1, time: 0, duration: 0, muted: false, seeking: false, heard: false, hideTimer: 0,
      ui: {
        toggle: holder.querySelector('[data-act="toggle"]'),
        mute: holder.querySelector('[data-act="mute"]'),
        time: holder.querySelector(".player__time"),
        seek: holder.querySelector(".player__seek"),
      },
    };
    players.push(p);

    // Pedirle al reproductor que informe su estado (reintenta hasta que conteste)
    p.iframe.addEventListener("load", () => {
      let tries = 0;
      const ask = () => {
        if (p.heard || tries++ > 40) return;
        send(p, { event: "listening", id: players.indexOf(p), channel: "widget" });
        setTimeout(ask, 250);
      };
      ask();
    });

    // Controles: aparecen al mover el mouse o tocar, desaparecen al salir o tras 2 s quieto
    const showUi = () => {
      holder.classList.add("show-ui");
      clearTimeout(p.hideTimer);
      p.hideTimer = setTimeout(() => holder.classList.remove("show-ui"), 2000);
    };
    const hideUi = () => { clearTimeout(p.hideTimer); holder.classList.remove("show-ui"); };
    holder.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") showUi(); });
    holder.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hideUi(); });

    let lastPointer = "mouse";
    const shield = holder.querySelector(".player__shield");
    shield.addEventListener("pointerdown", (e) => { lastPointer = e.pointerType; });
    shield.addEventListener("click", () => {
      // En pantallas táctiles, el primer toque solo muestra los controles
      if (lastPointer !== "mouse" && isPlaying(p) && !holder.classList.contains("show-ui")) { showUi(); return; }
      toggle(p);
      if (lastPointer !== "mouse") showUi();
    });
    p.ui.toggle.addEventListener("click", () => { toggle(p); showUi(); });
    p.ui.mute.addEventListener("click", () => {
      p.muted = !p.muted;
      cmd(p, p.muted ? "mute" : "unMute");
      render(p); showUi();
    });
    p.ui.seek.addEventListener("input", () => {
      p.seeking = true;
      p.time = (p.ui.seek.value / 1000) * p.duration;
      render(p); showUi();
    });
    p.ui.seek.addEventListener("change", () => {
      cmd(p, "seekTo", [p.time, true]);
      p.seeking = false;
    });

    pauseAllExcept(p);
    render(p);
    return holder;
  }

  const isPlaying = (p) => p.state === 1 || p.state === 3;

  // YouTube puede activar subtítulos solo (por la preferencia del visitante): los apagamos.
  function noCaptions(p) {
    cmd(p, "unloadModule", ["captions"]);
    cmd(p, "unloadModule", ["cc"]);
    cmd(p, "setOption", ["captions", "track", {}]);
  }

  // En celulares, YouTube muestra su título y logo unos segundos al arrancar o reanudar:
  // los tapamos con la miniatura y una línea de carga hasta que se van.
  const touchUi = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  const WARM_MS = 3500;
  function warm(p) {
    if (!touchUi) return;
    p.holder.classList.remove("is-warming");
    void p.holder.offsetWidth; // reinicia la línea de carga
    p.holder.classList.add("is-warming");
    clearTimeout(p.warmTimer);
    p.warmTimer = setTimeout(() => p.holder.classList.remove("is-warming"), WARM_MS);
  }
  function cool(p) {
    clearTimeout(p.warmTimer);
    p.holder.classList.remove("is-warming");
  }

  function toggle(p) {
    if (isPlaying(p)) { cmd(p, "pauseVideo"); p.state = 2; }
    else { pauseAllExcept(p); cmd(p, "playVideo"); p.state = 1; warm(p); }
    render(p);
  }

  function pauseAllExcept(active) {
    players.forEach((p) => {
      if (p === active || !p.holder.isConnected || !isPlaying(p)) return;
      cmd(p, "pauseVideo");
      p.state = 2;
      render(p);
    });
  }

  function render(p) {
    const playing = isPlaying(p);
    p.holder.classList.toggle("is-paused", !playing);
    p.holder.classList.toggle("is-playing", playing);
    const icon = playing ? "pause" : "play";
    if (p.ui.toggle.dataset.icon !== icon) { p.ui.toggle.innerHTML = svg(icon); p.ui.toggle.dataset.icon = icon; }
    p.ui.toggle.setAttribute("aria-label", playing ? "Pausar" : "Reproducir");
    const vol = p.muted ? "muted" : "sound";
    if (p.ui.mute.dataset.icon !== vol) { p.ui.mute.innerHTML = svg(vol); p.ui.mute.dataset.icon = vol; }
    p.ui.mute.setAttribute("aria-label", p.muted ? "Activar sonido" : "Silenciar");
    p.ui.time.textContent = `${clock(p.time)} / ${clock(p.duration)}`;
    const ratio = p.duration ? Math.min(1, p.time / p.duration) : 0;
    if (!p.seeking) p.ui.seek.value = Math.round(ratio * 1000);
    p.ui.seek.style.setProperty("--p", `${ratio * 100}%`);
  }

  // El tiempo avanza suave entre los avisos del reproductor
  let lastTick = performance.now();
  setInterval(() => {
    const now = performance.now();
    const dt = (now - lastTick) / 1000;
    lastTick = now;
    players.forEach((p) => {
      if (p.state !== 1 || p.seeking || !p.holder.isConnected) return;
      p.time = Math.min(p.duration || Infinity, p.time + dt);
      render(p);
    });
  }, 250);

  window.addEventListener("message", (e) => {
    let host = "";
    try { host = new URL(e.origin).hostname; } catch { return; }
    if (!/(^|\.)youtube(-nocookie)?\.com$/.test(host)) return;
    const p = players.find((x) => x.iframe.contentWindow === e.source);
    if (!p) return;
    let data;
    try { data = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
    if (!p.heard) noCaptions(p);
    p.heard = true;

    let state;
    if (data?.event === "onStateChange") state = data.info;
    const info = data?.info && typeof data.info === "object" ? data.info : null;
    if (info) {
      if (typeof info.playerState === "number") state = info.playerState;
      if (typeof info.currentTime === "number" && !p.seeking) p.time = info.currentTime;
      if (typeof info.duration === "number" && info.duration > 0) p.duration = info.duration;
      if (typeof info.muted === "boolean") p.muted = info.muted;
    }
    if (typeof state === "number" && state !== p.state) {
      p.state = state;
      if (state === 1) { pauseAllExcept(p); warm(p); noCaptions(p); } // un solo video sonando a la vez
      if (state === 2 || state === 0) cool(p);
      if (state === 0) p.time = p.duration; // terminó
    }
    render(p);
  });

  /* ---------- Servicios: mensaje listo para pegar en Instagram ----------
     Instagram no permite precargar texto en un mensaje directo, así que al tocar
     "Consultar por Instagram" copiamos el mensaje del servicio y avisamos que se pegue. */
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  document.body.appendChild(toast);
  let toastTimer = 0;
  const showToast = (title, body) => {
    toast.innerHTML = "";
    const strong = document.createElement("strong");
    strong.textContent = title;
    const p = document.createElement("span");
    p.textContent = body;
    toast.append(strong, p);
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 7000);
  };

  const copyText = (text) => {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    // Respaldo para navegadores sin acceso al portapapeles moderno
    return new Promise((resolve, reject) => {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      ok ? resolve() : reject(new Error("copy failed"));
    });
  };

  document.querySelectorAll(".service__cta").forEach((cta) => {
    cta.addEventListener("click", () => {
      const card = cta.closest(".service");
      const name = card.querySelector(".service__name").textContent.trim();
      const price = card.querySelector(".service__price")?.textContent.replace(/\s+/g, " ").trim();
      const message = `¡Hola Music & Business! Quiero consultar por el servicio de ${name}${price ? ` (${price})` : ""}.`;
      copyText(message)
        .then(() => showToast("Mensaje copiado", `Pegalo en el chat de Instagram que se abrió: «${message}»`))
        .catch(() => showToast("Escribinos por Instagram", `Contanos que te interesa el servicio de ${name}.`));
      // El enlace sigue abriendo el chat de Instagram normalmente
    });
  });

  const year = document.querySelector("[data-year]");
  if (year) year.textContent = new Date().getFullYear();
})();
