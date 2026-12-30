// --- Ordo Ab Chao Background Canvas Initialization ---
const CANVAS_ID = "bg-canvas";
const DESKTOP_QUERY = window.matchMedia(
  "(min-width: 768px) and (hover: hover) and (pointer: fine)",
);
function startEngine() {
  const CANVAS = document.getElementById(CANVAS_ID);
  if (!CANVAS) {
    console.error(`Canvas with id ${CANVAS_ID}not found`);
    return;
  }
  const CTX = CANVAS.getContext("2d");
  const offScreenCvs = document.createElement("canvas");
  const offScreenCtx = offScreenCvs.getContext("2d");
  let W, H;
  let imageData, data, buffer32;
  let xOld = 0;
  let yOld = 0;
  // Size from the canvas element itself (CSS height: 100vh), which stays put
  // while mobile address bars slide in and out. Only rebuild the buffers when
  // the size really changes, e.g. on rotation.
  function initBuffers() {
    const newW = CANVAS.clientWidth || window.innerWidth;
    const newH = CANVAS.clientHeight || window.innerHeight;
    if (newW === W && newH === H) return false;
    W = newW;
    H = newH;
    CANVAS.width = W;
    CANVAS.height = H;
    offScreenCvs.width = W;
    offScreenCvs.height = H;
    imageData = CTX.createImageData(W, H);
    data = imageData.data;
    buffer32 = new Uint32Array(data.buffer);
    return true;
  }
  initBuffers();
  window.addEventListener("resize", () => {
    if (initBuffers()) requestStill();
  });
  const isMobile = !DESKTOP_QUERY.matches;
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const MOBILE_FRAME_MS = 1000 / 30;
  let lastFrame = 0;
  // Mobile point count matches desktop density: 100k points on a 1440×900
  // screen, scaled by screen area (≈25k on a typical phone).
  const DESKTOP_POINTS = 100000;
  const DESKTOP_AREA = 1440 * 900;
  const mobilePointTarget = () =>
    Math.min(
      40000,
      Math.max(
        8000,
        Math.round((DESKTOP_POINTS * (W * H)) / DESKTOP_AREA / 1000) * 1000,
      ),
    );
  // Settings that are computed per device on mobile rather than remembered.
  const MOBILE_COMPUTED_KEYS = ["points", "zoom"];
  const defaultPoints = isMobile ? mobilePointTarget() : DESKTOP_POINTS;
  // 1.0 fits the shape's widest phase across the screen's short side.
  const defaultZoom = 1.0;
  const DEFAULT_PARAMS = {
    a: 3.0,
    b: 2.5,
    cBase: 1.5,
    dBase: 1.5,
    speed: 0.2,
    points: defaultPoints,
    zoom: defaultZoom,
    opacity: 255,
    darkMode: true,
    trails: false,
    paused: false,
    collapsed: false,
  };
  // Slider ranges, in stored units. Where the shown unit differs, toShown and
  // fromShown convert; "step" is in the shown unit.
  const twoDecimals = (v) => v.toFixed(2);
  const SLIDERS = {
    a: { min: -5, max: 5, step: 0.1, format: twoDecimals },
    b: { min: -5, max: 5, step: 0.1, format: twoDecimals },
    cBase: { min: 0.1, max: 5, step: 0.1, format: twoDecimals, label: "c_base", live: true },
    dBase: { min: 0.1, max: 5, step: 0.1, format: twoDecimals, label: "d_base", live: true },
    speed: { min: 0.1, max: 1, step: 0.1, format: twoDecimals },
    points: { min: 5000, max: 250000, step: 5000, format: (v) => `${v / 1000}k` },
    zoom: { min: 0.1, max: 5, step: 0.1, format: twoDecimals },
    // Stored as alpha 0-255, shown as a percentage. Starts at 10%: at 0 the
    // artwork would simply be gone.
    opacity: {
      min: 25.5,
      max: 255,
      step: 1,
      format: (v) => `${Math.round(v / 2.55)}%`,
      toShown: (v) => Math.round(v / 2.55),
      fromShown: (v) => (v * 255) / 100,
    },
  };
  // Everything that undo, reset and shared links cover.
  const ART_KEYS = [...Object.keys(SLIDERS), "trails"];
  const cleanValue = (key, value) => {
    const { min, max } = SLIDERS[key];
    const clamped = Math.min(max, Math.max(min, value));
    return key === "points" ? Math.round(clamped) : clamped;
  };
  const STORAGE_KEY = "ordo_ab_chao_params";
  const readStored = () => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch (e) {
      return {};
    }
  };
  const stored = readStored();
  // On mobile, ignore stored points/zoom (older versions saved 5000 / 2.0).
  if (isMobile) MOBILE_COMPUTED_KEYS.forEach((k) => delete stored[k]);
  // A shared link (?a=…&b=…) wins over what this browser remembers.
  const shared = new URLSearchParams(window.location.search);
  let openedFromLink = false;
  ART_KEYS.forEach((key) => {
    if (!shared.has(key)) return;
    if (isMobile && MOBILE_COMPUTED_KEYS.includes(key)) return;
    const value = parseFloat(shared.get(key));
    if (!Number.isFinite(value)) return;
    stored[key] = key === "trails" ? value === 1 : value;
    openedFromLink = true;
  });
  const PARAMS = { ...DEFAULT_PARAMS };
  Object.keys(DEFAULT_PARAMS).forEach((key) => {
    if (typeof stored[key] !== typeof DEFAULT_PARAMS[key]) return;
    PARAMS[key] = key in SLIDERS ? cleanValue(key, stored[key]) : stored[key];
  });
  PARAMS.paused = false; // each visit starts moving
  const saveParams = () => {
    if (openedFromLink) {
      // From the first change on, the link no longer describes the artwork.
      openedFromLink = false;
      window.history.replaceState(null, "", window.location.pathname + window.location.hash);
    }
    const toSave = { ...PARAMS };
    delete toSave.paused;
    if (isMobile) {
      // Keep whatever a desktop session stored for these, don't overwrite.
      const prev = readStored();
      MOBILE_COMPUTED_KEYS.forEach((k) => {
        if (k in prev) toSave[k] = prev[k];
        else delete toSave[k];
      });
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch (e) {
      /* storage unavailable (private mode etc.) */
    }
  };

  // --- Custom UI Panel ---
  // One history of artwork settings, so "undo" covers every kind of change.
  const history = [];
  const HISTORY_MAX = 50;
  const snapshot = () =>
    Object.fromEntries(ART_KEYS.map((key) => [key, PARAMS[key]]));
  const pushHistory = () => {
    history.push(snapshot());
    if (history.length > HISTORY_MAX) history.shift();
  };
  // Apply a set of values at once; the drawn shape glides to them.
  const applyValues = (values) => {
    Object.assign(PARAMS, values);
    saveParams();
    syncPanel();
    requestStill();
  };
  const changeValues = (values) => {
    if (Object.keys(values).every((key) => PARAMS[key] === values[key])) return;
    pushHistory();
    applyValues(values);
  };

  // Refreshes every control from PARAMS. Replaced once the panel is built.
  let syncPanel = () => {};
  // Moves the ticks that show where c and d are right now.
  let moveLiveTicks = () => {};

  function createPanel() {
    const container = document.getElementById("pane-container");
    if (!container) return;
    const el = (tag, className, parent) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (tag === "button") node.type = "button";
      if (parent) parent.appendChild(node);
      return node;
    };
    const syncers = [];
    const panel = el("div", "custom-panel");

    // Title: a running clock that also folds the panel away.
    const title = el("button", "panel-title", panel);
    title.title = "fold / unfold";
    title.setAttribute("aria-label", "Settings panel");
    title.setAttribute("aria-controls", "panel-body");
    const titleChars = [];
    const updateTitle = () => {
      const now = new Date();
      const pad = (n) => n.toString().padStart(2, "0");
      const text = [
        "ORDO",
        now.getFullYear(),
        pad(now.getMonth() + 1),
        pad(now.getDate()),
        pad(now.getHours()),
        pad(now.getMinutes()),
        pad(now.getSeconds()),
      ].join(">>");
      // Reuse the spans: replacing them mid-click would swallow the click.
      [...text, PARAMS.collapsed ? "+" : "-"].forEach((char, i) => {
        if (!titleChars[i]) titleChars[i] = el("span", "", title);
        if (titleChars[i].textContent !== char) titleChars[i].textContent = char;
      });
    };
    setInterval(updateTitle, 1000);
    title.addEventListener("click", () => {
      PARAMS.collapsed = !PARAMS.collapsed;
      saveParams();
      syncPanel();
    });

    const body = el("div", "panel-body", panel);
    body.id = "panel-body";
    syncers.push(() => {
      updateTitle();
      body.hidden = PARAMS.collapsed;
      title.setAttribute("aria-expanded", String(!PARAMS.collapsed));
    });

    const createGroup = (name) => {
      const group = el("div", "panel-group", body);
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", name);
      return group;
    };

    const liveTicks = {};
    const createSlider = (key, parent) => {
      const cfg = SLIDERS[key];
      const name = cfg.label || key;
      const toShown = cfg.toShown || ((v) => v);
      const fromShown = cfg.fromShown || ((v) => v);
      const min = toShown(cfg.min);
      const max = toShown(cfg.max);
      const row = el("div", `panel-row row-${key}`, parent);

      const label = el("button", "panel-label", row);
      label.textContent = name;
      label.title = `reset to ${cfg.format(DEFAULT_PARAMS[key])}`;
      label.setAttribute("aria-label", `Reset ${name}`);
      label.addEventListener("click", () =>
        changeValues({ [key]: DEFAULT_PARAMS[key] }),
      );

      const track = el("div", "panel-track", row);
      const addTick = (className, value) => {
        const tick = el("span", `panel-tick ${className}`, track);
        tick.style.setProperty("--f", (toShown(value) - min) / (max - min));
        return tick;
      };
      if (cfg.min < 0) addTick("tick-zero", 0);
      addTick("tick-default", DEFAULT_PARAMS[key]);
      if (cfg.live) liveTicks[key] = addTick("tick-live", cfg.min);

      const input = el("input", "", track);
      input.type = "range";
      input.min = min;
      input.max = max;
      input.step = cfg.step;
      input.setAttribute("aria-label", name);
      // One undo step per drag, not one per pixel.
      let dragging = false;
      input.addEventListener("input", () => {
        if (!dragging) pushHistory();
        dragging = true;
        PARAMS[key] = fromShown(parseFloat(input.value));
        if (key in view) view[key] = PARAMS[key]; // follow the hand directly
        saveParams();
        syncPanel();
        requestStill();
      });
      input.addEventListener("change", () => {
        dragging = false;
      });

      const value = el("input", "panel-value", row);
      value.type = "text";
      value.autocomplete = "off";
      value.spellcheck = false;
      value.setAttribute("aria-label", `${name} value`);
      value.addEventListener("focus", () => value.select());
      value.addEventListener("keydown", (e) => {
        if (e.key === "Escape") value.value = cfg.format(PARAMS[key]);
        if (e.key === "Escape" || e.key === "Enter") value.blur();
      });
      value.addEventListener("blur", () => {
        // Untouched text must not round off a more precise value.
        if (value.value !== cfg.format(PARAMS[key])) {
          const typed = parseFloat(value.value.replace(",", "."));
          const factor = /k\s*$/i.test(value.value) ? 1000 : 1;
          if (Number.isFinite(typed)) {
            changeValues({ [key]: cleanValue(key, fromShown(typed * factor)) });
          }
        }
        value.value = cfg.format(PARAMS[key]);
      });

      syncers.push(() => {
        input.value = toShown(PARAMS[key]);
        input.setAttribute("aria-valuetext", cfg.format(PARAMS[key]));
        if (document.activeElement !== value) {
          value.value = cfg.format(PARAMS[key]);
        }
        row.classList.toggle("is-changed", PARAMS[key] !== DEFAULT_PARAMS[key]);
      });
    };

    const createToggle = (name, key, parent, onChange) => {
      const label = el("label", "panel-toggle", parent);
      label.append(name);
      const box = el("input", "", label);
      box.type = "checkbox";
      box.addEventListener("change", () => onChange(box.checked));
      syncers.push(() => {
        box.checked = PARAMS[key];
      });
    };

    const createButton = (name, parent, action) => {
      const btn = el("button", "panel-btn", parent);
      btn.textContent = name;
      btn.addEventListener("click", (e) => action(e, btn));
      return btn;
    };

    const shape = createGroup("shape");
    ["a", "b", "cBase", "dBase"].forEach((key) => createSlider(key, shape));
    const motion = createGroup("motion");
    createSlider("speed", motion);
    const render = createGroup("render");
    ["points", "zoom", "opacity"].forEach((key) => createSlider(key, render));

    const toggles = createGroup("switches");
    toggles.classList.add("panel-toggles");
    createToggle("dark_mode", "darkMode", toggles, setDarkMode);
    createToggle("trails", "trails", toggles, (trails) =>
      changeValues({ trails }),
    );
    // With reduced motion the artwork is already still.
    if (!reducedMotion) {
      createToggle("pause", "paused", toggles, (paused) => {
        PARAMS.paused = paused;
      });
    }

    const actions = createGroup("actions");
    actions.classList.add("panel-actions");
    createButton("randomize", actions, randomizeShape);
    const undoBtn = createButton("undo", actions, () => {
      if (history.length) applyValues(history.pop());
    });
    createButton("reset", actions, () =>
      changeValues(
        Object.fromEntries(ART_KEYS.map((key) => [key, DEFAULT_PARAMS[key]])),
      ),
    );
    createButton("save_png", actions, savePng);
    createButton("copy_link", actions, (e, btn) => copyLink(btn));
    createButton("hide_ui", actions, (e, btn) => {
      // Keep this click from reaching the "click to return" listener.
      e.stopPropagation();
      btn.blur();
      toggleUI(true);
    });
    syncers.push(() => {
      // aria-disabled keeps keyboard focus on the button after the last undo.
      undoBtn.setAttribute("aria-disabled", String(!history.length));
    });

    syncPanel = () => syncers.forEach((sync) => sync());
    if (!isMobile && !reducedMotion) {
      moveLiveTicks = (values) => {
        if (PARAMS.collapsed) return;
        for (const key in liveTicks) {
          const { min, max } = SLIDERS[key];
          const f = Math.max(0, (values[key] - min) / (max - min));
          liveTicks[key].style.setProperty("--f", f.toFixed(4));
        }
      };
    }
    syncPanel();
    container.replaceChildren(panel);
  }

  function setDarkMode(dark) {
    PARAMS.darkMode = dark;
    document.documentElement.classList.toggle("dark-mode", dark);
    saveParams();
    syncPanel();
    requestStill();
  }

  // The canvas is transparent, so put the page background behind it.
  function savePng() {
    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    const ctx = out.getContext("2d");
    ctx.fillStyle = getComputedStyle(document.documentElement)
      .getPropertyValue("--color-bg")
      .trim();
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(CANVAS, 0, 0);
    out.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `ordo-${Date.now()}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    }, "image/png");
  }

  async function copyLink(btn) {
    const url = new URL(window.location.href);
    url.hash = "";
    url.search = "";
    Object.keys(SLIDERS).forEach((key) =>
      url.searchParams.set(key, PARAMS[key]),
    );
    url.searchParams.set("trails", PARAMS.trails ? 1 : 0);
    try {
      await navigator.clipboard.writeText(url.href);
      btn.textContent = "copied";
      setTimeout(() => {
        btn.textContent = "copy_link";
      }, 1500);
    } catch (e) {
      window.prompt("copy this link", url.href); // clipboard unavailable
    }
  }

  // --- Art-only Mode ---
  function toggleUI(hide) {
    document.body.classList.toggle("ui-hidden", hide);
    const listen = hide ? "addEventListener" : "removeEventListener";
    document[listen]("keydown", handleUiRecovery);
    document[listen]("click", handleUiRecovery);
  }
  function handleUiRecovery(e) {
    if (e.type === "click" || e.key === "Escape") toggleUI(false);
  }

  // --- Mobile Controls ---
  const randomIn = (min, max) =>
    Math.round((min + Math.random() * (max - min)) * 10) / 10;
  const randomSigned = (min, max) =>
    (Math.random() < 0.5 ? -1 : 1) * randomIn(min, max);
  const bindControl = (id, action) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      // Keep this tap from reaching the "tap anywhere to return" listener.
      e.stopPropagation();
      action();
    });
  };
  bindControl("mc-theme", () => setDarkMode(!PARAMS.darkMode));
  bindControl("mc-art", () => toggleUI(true));
  // Shared by the mobile button and the desktop panel's "randomize".
  function randomizeShape() {
    // Ranges kept to the region of the slider space that gives full shapes.
    changeValues({
      a: randomSigned(1.2, 3.4),
      b: randomSigned(1.2, 3.4),
      cBase: randomIn(0.5, 2.5),
      dBase: randomIn(0.5, 2.5),
    });
  }
  bindControl("mc-random", randomizeShape);

  // --- Drawing Loop (Ordo Ab Chao Calculation) ---
  const TAU = Math.PI * 2;
  // What is drawn right now. Glides toward PARAMS after randomize, undo or
  // reset instead of cutting.
  const VIEW_KEYS = ["a", "b", "cBase", "dBase", "zoom"];
  const GLIDE_RATE = 5; // per second; settles in under a second
  const view = {};
  const snapView = () => VIEW_KEYS.forEach((key) => (view[key] = PARAMS[key]));
  snapView();
  // Position in the breathing cycle, 0..1. Advanced step by step so that
  // changing the speed never makes the shape jump.
  let phase = reducedMotion ? 0.25 : Math.random();
  const MAX_STEP_S = 0.1; // don't leap after a background tab wakes up
  let drawStarted = false;
  // Reduced motion and pause show a still frame, redrawn only on a change.
  function requestStill() {
    if (drawStarted && (reducedMotion || PARAMS.paused)) {
      requestAnimationFrame(drawStill);
    }
  }
  function drawStill() {
    snapView();
    CTX.clearRect(0, 0, W, H); // no trails left over from earlier values
    renderFrame(
      reducedMotion ? Math.max(PARAMS.points, 60000) : PARAMS.points,
    );
  }
  function draw(timestamp) {
    requestAnimationFrame(draw);
    if (isMobile && timestamp - lastFrame < MOBILE_FRAME_MS) return;
    const dt = Math.min((timestamp - lastFrame) / 1000, MAX_STEP_S);
    lastFrame = timestamp;
    if (PARAMS.paused) return;
    phase = (phase + dt * PARAMS.speed) % 1;
    const glide = 1 - Math.exp(-dt * GLIDE_RATE);
    VIEW_KEYS.forEach((key) => {
      const gap = PARAMS[key] - view[key];
      view[key] = Math.abs(gap) < 0.001 ? PARAMS[key] : view[key] + gap * glide;
    });
    const t0 = performance.now();
    renderFrame(PARAMS.points);
    if (isMobile) adaptPoints(performance.now() - t0);
  }
  // Adaptive quality (mobile): if drawing a frame takes too long on this
  // phone, step the point count down. Never steps up, so it can't oscillate.
  const FRAME_BUDGET_MS = 12;
  const MIN_POINTS = 5000;
  let avgCost = 0;
  let samples = 0;
  function adaptPoints(cost) {
    samples++;
    avgCost = samples === 1 ? cost : avgCost * 0.9 + cost * 0.1;
    if (samples < 30 || avgCost <= FRAME_BUDGET_MS) return;
    if (PARAMS.points <= MIN_POINTS) return;
    PARAMS.points = Math.max(
      MIN_POINTS,
      Math.round((PARAMS.points * 0.75) / 1000) * 1000,
    );
    samples = 0;
  }
  function renderFrame(limit) {
    const basePixelColor = PARAMS.darkMode ? 0x00f7f2f2 : 0x000a0808;
    if (PARAMS.trails) {
      CTX.globalCompositeOperation = "destination-out";
      CTX.fillStyle = "rgba(8, 8, 10, 0.05)";
      CTX.fillRect(0, 0, W, H);
      CTX.globalCompositeOperation = "source-over";
    } else {
      CTX.clearRect(0, 0, W, H);
    }
    buffer32.fill(0);
    let T0 = Math.cos(phase * TAU);
    T0 = mapValue(T0, -1, 1, 0, 1);
    const c0 = lerp(0, view.cBase, 1 - T0);
    const d0 = lerp(0, view.dBase, T0);
    moveLiveTicks({ cBase: c0, dBase: d0 });
    const { a, b } = view;
    const scale = (Math.min(W, H) / 5.0) * view.zoom;
    const cx = W / 2;
    const cy = H / 2;
    const colorWithAlpha = (PARAMS.opacity << 24) | basePixelColor;
    for (let i = 0; i < limit; i++) {
      const newX = Math.sin(a * yOld) + c0 * Math.cos(a * xOld);
      const newY = Math.sin(b * xOld) + d0 * Math.cos(b * yOld);
      const mx = (cx + newX * scale) | 0;
      const my = (cy - newY * scale) | 0;
      const mx2 = (cx + newY * scale) | 0;
      const my2 = (cy - newX * scale) | 0;
      if (mx >= 0 && mx < W && my >= 0 && my < H) {
        buffer32[my * W + mx] = colorWithAlpha;
      }
      if (mx2 >= 0 && mx2 < W && my2 >= 0 && my2 < H) {
        buffer32[my2 * W + mx2] = colorWithAlpha;
      }
      xOld = newX;
      yOld = newY;
    }
    offScreenCtx.putImageData(imageData, 0, 0);
    CTX.drawImage(offScreenCvs, 0, 0);
  }
  function lerp(min, max, alpha) {
    return min + alpha * (max - min);
  }
  function mapValue(value, inMin, inMax, outMin, outMax) {
    value = Math.min(Math.max(value, inMin), inMax);
    return outMin + ((value - inMin) / (inMax - inMin)) * (outMax - outMin);
  }

  createPanel();

  const start = () => {
    drawStarted = true;
    requestAnimationFrame(reducedMotion ? drawStill : draw);
  };
  if ("requestIdleCallback" in window) {
    requestIdleCallback(start, { timeout: 1000 });
  } else {
    setTimeout(start, 500);
  }
}
// Mobile shows only the logo and links, so the artwork stays off there. It
// starts if the window later becomes a desktop layout, e.g. when widened.
window.addEventListener("load", () => {
  if (DESKTOP_QUERY.matches) startEngine();
  else DESKTOP_QUERY.addEventListener("change", startEngine, { once: true });
});
