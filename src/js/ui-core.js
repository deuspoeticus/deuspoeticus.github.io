// Desktop layout = wide screen with a mouse (matches the CSS breakpoint).
const DESKTOP_MQ = window.matchMedia(
    "(min-width: 768px) and (hover: hover) and (pointer: fine)",
);

// --- Portfolio Item Hover Preview ---
const portfolioItems = document.querySelectorAll(".terminal-item");
const previewContainer = document.getElementById("project-preview");
const previewImage = document.getElementById("preview-image");
if (portfolioItems.length > 0 && previewContainer) {
    // Preload portfolio screenshots for instant hover display on desktop
    window.addEventListener("load", () => {
        if (DESKTOP_MQ.matches) {
            const preload = () => {
                portfolioItems.forEach((item) => {
                    const screenshot = item.getAttribute("data-screenshot");
                    if (screenshot) {
                        const img = new Image();
                        img.src = screenshot;
                    }
                });
            };
            if ("requestIdleCallback" in window) {
                requestIdleCallback(preload, { timeout: 2000 });
            } else {
                setTimeout(preload, 1000);
            }
        }
    });

    const OFFSET_X = 20;
    const OFFSET_Y = 20;
    // Keep the preview beside the cursor, flipped to the side where it fits.
    const placePreview = (e) => {
        const { offsetWidth, offsetHeight, style } = previewContainer;
        const flipX = e.clientX + offsetWidth + OFFSET_X > window.innerWidth;
        const flipY = e.clientY + offsetHeight + OFFSET_Y > window.innerHeight;
        style.left = e.clientX + "px";
        style.top = e.clientY + "px";
        style.setProperty(
            "--p-x",
            flipX ? `calc(-100% - ${OFFSET_X}px)` : `${OFFSET_X}px`,
        );
        style.setProperty(
            "--p-y",
            flipY ? `calc(-100% - ${OFFSET_Y}px)` : `${OFFSET_Y}px`,
        );
    };
    document.addEventListener("mousemove", (e) => {
        if (previewContainer.classList.contains("visible")) placePreview(e);
    });
    portfolioItems.forEach((item) => {
        item.addEventListener("mouseenter", (e) => {
            const screenshot = item.getAttribute("data-screenshot");
            if (screenshot) {
                if (previewImage) previewImage.src = screenshot;
                previewContainer.classList.add("visible");
                placePreview(e);
            }
        });
        item.addEventListener("mouseleave", () => {
            previewContainer.classList.remove("visible");
        });
    });
}

// --- Vitae Log ---
// Rows are plain <details>. On desktop one is always open, because its details
// fill the fixed pane; hovering previews a row and clicking holds it.
const vitaeLog = document.querySelector(".vitae-log");
if (vitaeLog) {
    const HOVER_DELAY_MS = 120; // lets the pointer cross rows to reach the pane
    const entries = [...vitaeLog.querySelectorAll("details")];
    const filters = document.querySelector(".vitae-filters");
    let held = false;
    let hoverTimer;

    const select = (entry) => {
        entries.forEach((other) => {
            other.open = other === entry;
        });
    };
    const ensureSelection = () => {
        if (DESKTOP_MQ.matches && !entries.some((entry) => entry.open)) {
            select(entries[0]);
        }
    };
    const markRelated = () => {
        const open = entries.find((entry) => entry.open);
        const ids = open
            ? [...open.querySelectorAll(".vitae-related")].map((a) => a.hash.slice(1))
            : [];
        entries.forEach((entry) => {
            entry.classList.toggle("is-related", ids.includes(entry.id));
        });
    };

    entries.forEach((entry) => {
        const row = entry.querySelector("summary");
        entry.addEventListener("toggle", markRelated);
        row.addEventListener("click", (e) => {
            if (!DESKTOP_MQ.matches) return;
            e.preventDefault();
            clearTimeout(hoverTimer);
            held = true;
            select(entry);
        });
        row.addEventListener("mouseenter", () => {
            clearTimeout(hoverTimer);
            if (!DESKTOP_MQ.matches || held) return;
            hoverTimer = setTimeout(() => select(entry), HOVER_DELAY_MS);
        });
        row.addEventListener("mouseleave", () => clearTimeout(hoverTimer));
    });
    vitaeLog.addEventListener("mouseleave", () => {
        held = false;
    });

    vitaeLog.addEventListener("click", (e) => {
        const link = e.target.closest(".vitae-related");
        if (!link) return;
        e.preventDefault();
        const entry = document.getElementById(link.hash.slice(1));
        held = true;
        select(entry);
        const row = entry.querySelector("summary");
        row.focus({ preventScroll: true });
        if (!DESKTOP_MQ.matches) row.scrollIntoView({ block: "center" });
    });

    filters.hidden = false;
    filters.addEventListener("click", (e) => {
        const button = e.target.closest("button");
        if (!button) return;
        const { kind } = button.dataset;
        filters.querySelectorAll("button").forEach((other) => {
            other.setAttribute("aria-pressed", String(other === button));
        });
        entries.forEach((entry) => {
            entry.classList.toggle("is-dim", !!kind && entry.dataset.kind !== kind);
        });
        // Keep the pane on an entry that matches the filter.
        const open = entries.find((entry) => entry.open);
        if (DESKTOP_MQ.matches && open.classList.contains("is-dim")) {
            select(entries.find((entry) => entry.dataset.kind === kind));
        }
    });

    DESKTOP_MQ.addEventListener("change", ensureSelection);
    ensureSelection();
}

// --- Horizontal Scrolling Handling ---
let isScrolling = false;
let lastInnerScroll = 0;
const INNER_SCROLL_PAUSE_MS = 250;
window.addEventListener(
    "wheel",
    (e) => {
        if (!DESKTOP_MQ.matches) return;
        // Let the settings panel scroll itself on short screens.
        if (e.target.closest && e.target.closest(".custom-panel")) return;
        const scrollContainer = document.querySelector("main");
        if (!scrollContainer) return;
        // A section taller than the screen scrolls itself first. At its end, the
        // rest of that gesture is ignored, so it doesn't jump to the next section.
        const section = e.target.closest && e.target.closest("section");
        if (section && !isScrolling && !e.ctrlKey && e.deltaY !== 0) {
            const room =
                e.deltaY > 0
                    ? section.scrollHeight - section.clientHeight - section.scrollTop
                    : section.scrollTop;
            const scrollable = getComputedStyle(section).overflowY !== "hidden";
            if (scrollable && room > 1) {
                lastInnerScroll = e.timeStamp;
                return;
            }
            if (e.timeStamp - lastInnerScroll < INNER_SCROLL_PAUSE_MS) {
                lastInnerScroll = e.timeStamp;
                e.preventDefault();
                return;
            }
        }
        if (Math.abs(e.deltaY) < 10) return;
        e.preventDefault();
        if (isScrolling) return;
        const direction = e.deltaY > 0 ? 1 : -1;
        const width = window.innerWidth;
        const currentScroll = scrollContainer.scrollLeft;
        const currentIndex = Math.round(currentScroll / width);
        const targetIndex = currentIndex + direction;
        const sections = document.querySelectorAll("section");
        if (targetIndex >= 0 && targetIndex < sections.length) {
            isScrolling = true;
            sections[targetIndex].scrollIntoView({
                behavior: "smooth",
                block: "start",
                inline: "start",
            });
            setTimeout(() => {
                isScrolling = false;
            }, 600);
        }
    },
    { passive: false },
);
window.addEventListener("keydown", (e) => {
    if (!DESKTOP_MQ.matches) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const scrollContainer = document.querySelector("main");
        if (!scrollContainer) return;
        e.preventDefault();
        if (isScrolling) return;
        const direction = e.key === "ArrowRight" ? 1 : -1;
        const width = window.innerWidth;
        const currentScroll = scrollContainer.scrollLeft;
        const currentIndex = Math.round(currentScroll / width);
        const targetIndex = currentIndex + direction;
        const sections = document.querySelectorAll("section");
        if (targetIndex >= 0 && targetIndex < sections.length) {
            isScrolling = true;
            sections[targetIndex].scrollIntoView({
                behavior: "smooth",
                block: "start",
                inline: "start",
            });
            setTimeout(() => {
                isScrolling = false;
            }, 600);
        }
    }
});

// --- Smooth Scrolling for Navigation Links ---
document.addEventListener("DOMContentLoaded", () => {
    const navLinks = document.querySelectorAll("nav a:not(#toggle-panel)");
    navLinks.forEach((link) => {
        link.addEventListener("click", (e) => {
            e.preventDefault();
            const targetId = link.getAttribute("href").substring(1);
            const targetSection = document.getElementById(targetId);
            if (targetSection) {
                targetSection.scrollIntoView({
                    behavior: "smooth",
                    block: "start",
                    inline: "start",
                });
            }
        });
    });
});
