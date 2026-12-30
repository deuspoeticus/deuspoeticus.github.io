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
    // Sliders and text fields use the arrow keys themselves.
    if (e.target.closest && e.target.closest("input:not([type=checkbox])")) return;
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
    const navLinks = document.querySelectorAll("nav a");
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
