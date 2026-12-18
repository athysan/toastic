/**
 * Single-Scroll Exploded-View Stage & Real-Shape Hover/Proximity Glow Engine
 * - On initial load (scrollY === 0): zero eager sprite/cutout requests, keeping page
 *   transfer under ~1 MB while every variant displays its crisp responsive exploded still.
 * - As the visitor scrolls: each variant loads its single compact 16-frame WebP sprite
 *   sheet (~180 KiB) and scrubs smoothly from 0% (assembled) -> 100% (exploded). Once
 *   settled (>= 94% exploded), the sprite hides so the full-resolution <img> stands sharp
 *   and real-shape transparent WebP cutouts glow seamlessly on hover, proximity, or tap.
 * - Also marks the active nav section link cleanly while scrolling.
 */
(() => {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const REDUCED_MQ = window.matchMedia("(prefers-reduced-motion: reduce)");

  class ExplodedVariantSection {
    constructor(sectionEl, variant) {
      this.section = sectionEl;
      this.variant = variant;
      this.stage = sectionEl.querySelector(".ex-stage");
      this.frameImg = sectionEl.querySelector(".ex-frame-img");
      this.spriteEl = sectionEl.querySelector(".ex-sprite");
      this.glowLayersEl = sectionEl.querySelector(".ex-glow-layers");
      this.hitSvg = sectionEl.querySelector(".ex-hit-svg");
      this.hitPolygonsEl = sectionEl.querySelector(".ex-hit-polygons");
      this.leaderGroup = sectionEl.querySelector(".ex-leader");
      this.leaderRing = sectionEl.querySelector(".ex-leader-ring");
      this.leaderDot = sectionEl.querySelector(".ex-leader-dot");
      this.leaderLine = sectionEl.querySelector(".ex-leader-line");

      this.noteTitle = sectionEl.querySelector("[data-note-title]");
      this.noteMeta = sectionEl.querySelector("[data-note-meta]");
      this.noteDesc = sectionEl.querySelector("[data-note-desc]");
      this.noteSecret = sectionEl.querySelector("[data-note-secret]");
      this.layerRows = [...sectionEl.querySelectorAll("[data-layer-id]")];

      this.spriteReady = false;
      this.spriteLoading = false;
      this.cutoutsPreloaded = false;

      this.progress = 1;
      this.lastCellIdx = -1;
      this.explodedReady = true;
      this.activePartId = null;
      this.lockedPartId = null;

      this._buildHitZones();
      this._bindLayerList();
      this._bindStagePointer();
      this._renderNote(null);

      // On-demand cutout warm-up only when user actually interacts with this section
      const warm = () => this.preloadCutouts();
      this.section.addEventListener("pointerenter", warm, { once: true, passive: true });
      this.section.addEventListener("focusin", warm, { once: true, passive: true });
    }

    preloadCutouts() {
      if (this.cutoutsPreloaded) return;
      this.cutoutsPreloaded = true;
      this.variant.parts.forEach((p) => {
        const img = new Image();
        img.decoding = "async";
        img.src = p.cutout;
      });
    }

    ensureSpriteLoaded() {
      if (this.spriteReady || this.spriteLoading || REDUCED_MQ.matches) return;
      if (!this.variant.spriteUrl || !this.spriteEl) return;
      this.spriteLoading = true;
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        this.spriteReady = true;
        this.spriteLoading = false;
        this.renderFrame();
      };
      img.onerror = () => {
        this.spriteLoading = false;
      };
      img.src = this.variant.spriteUrl;
    }

    _buildHitZones() {
      this.hitPolygonsEl.innerHTML = "";

      this.variant.parts.forEach((part) => {
        const polyList = Array.isArray(part.polygons) ? part.polygons : [part.polygon];
        polyList.forEach((pts, pIdx) => {
          const poly = document.createElementNS(SVG_NS, "polygon");
          poly.setAttribute("class", "ex-hit-zone");
          poly.setAttribute("points", pts);
          if (pIdx === 0) {
            poly.setAttribute("tabindex", "0");
            poly.setAttribute("role", "button");
            poly.setAttribute("aria-label", `${part.name}, ${part.qty}`);
          }
          poly.dataset.partId = part.id;

          poly.addEventListener("pointerenter", () => {
            if (!this.explodedReady) return;
            this.highlight(part.id, false);
          });
          poly.addEventListener("click", (e) => {
            e.stopPropagation();
            if (!this.explodedReady) return;
            const next = this.lockedPartId === part.id ? null : part.id;
            this.lockedPartId = next;
            this.highlight(next, Boolean(next));
          });
          poly.addEventListener("focus", () => {
            if (!this.explodedReady) return;
            this.highlight(part.id, false);
          });
          poly.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              const next = this.lockedPartId === part.id ? null : part.id;
              this.lockedPartId = next;
              this.highlight(next, Boolean(next));
            }
          });
          this.hitPolygonsEl.appendChild(poly);
        });
      });
    }

    _bindLayerList() {
      this.layerRows.forEach((btn) => {
        const partId = btn.dataset.layerId;
        btn.addEventListener("pointerenter", () => {
          if (!this.explodedReady) return;
          this.highlight(partId, false);
        });
        btn.addEventListener("pointerleave", () => {
          this.clearHover();
        });
        btn.addEventListener("focus", () => {
          if (!this.explodedReady) return;
          this.highlight(partId, false);
        });
        btn.addEventListener("click", () => {
          this.preloadCutouts();
          if (!this.explodedReady) {
            this.setProgress(1);
          }
          const next = this.lockedPartId === partId ? null : partId;
          this.lockedPartId = next;
          this.highlight(next, Boolean(next));
        });
      });
    }

    _bindStagePointer() {
      this.hitSvg.addEventListener("pointermove", (e) => {
        if (!this.explodedReady) return;
        if (e.target.classList.contains("ex-hit-zone")) return;

        const rect = this.hitSvg.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const sx = ((e.clientX - rect.left) / rect.width) * 1920;
        const sy = ((e.clientY - rect.top) / rect.height) * 1080;

        let closest = null;
        let minDist = Infinity;
        const threshold = 185;

        for (const part of this.variant.parts) {
          const d = Math.hypot(sx - part.anchor[0], sy - part.anchor[1]);
          if (d < minDist) {
            minDist = d;
            closest = part;
          }
        }

        if (closest && minDist <= threshold) {
          this.highlight(closest.id, false);
        } else if (!this.lockedPartId) {
          this.highlight(null, false);
        }
      });

      this.hitSvg.addEventListener("pointerleave", () => {
        this.clearHover();
      });

      this.hitSvg.addEventListener("click", (e) => {
        if (e.target === this.hitSvg && this.lockedPartId) {
          this.lockedPartId = null;
          this.highlight(null, false);
        }
      });
    }

    setProgress(p) {
      const clamped = Math.max(0, Math.min(1, p));
      this.progress = clamped;
      const ready = clamped >= 0.90;
      if (ready !== this.explodedReady) {
        this.explodedReady = ready;
        this.stage.classList.toggle("is-exploded", ready);
        if (!ready) {
          this.lockedPartId = null;
          this.highlight(null, false);
        }
      }
      this.renderFrame();
    }

    renderFrame() {
      if (!this.spriteEl) return;
      const scrubbing = !REDUCED_MQ.matches && this.spriteReady && this.progress < 0.96;

      if (scrubbing) {
        const cols = this.variant.spriteCols || 4;
        const rows = this.variant.spriteRows || 4;
        const total = cols * rows;
        const idx = Math.min(total - 1, Math.max(0, Math.round(this.progress * (total - 1))));
        if (!this.spriteEl.style.backgroundImage) {
          this.spriteEl.style.backgroundImage = `url("${this.variant.spriteUrl}")`;
        }
        if (idx !== this.lastCellIdx) {
          this.lastCellIdx = idx;
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const bx = cols > 1 ? (col / (cols - 1)) * 100 : 0;
          const by = rows > 1 ? (row / (rows - 1)) * 100 : 0;
          this.spriteEl.style.backgroundPosition = `${bx.toFixed(4)}% ${by.toFixed(4)}%`;
        }
        this.spriteEl.classList.add("is-scrubbing");
      } else {
        this.lastCellIdx = -1;
        this.spriteEl.classList.remove("is-scrubbing");
        if (this.spriteEl.style.backgroundImage) {
          this.spriteEl.style.backgroundImage = "";
        }
      }
    }

    highlight(partId, lock = false) {
      if (lock) this.lockedPartId = partId;
      if (this.activePartId === partId && !lock) return;
      this.activePartId = partId;

      this.layerRows.forEach((btn) => {
        const isActive = btn.dataset.layerId === partId;
        btn.classList.toggle("is-active", isActive);
        btn.setAttribute("aria-pressed", String(isActive));
      });

      const part = this.variant.parts.find((p) => p.id === partId) || null;
      this.stage.classList.toggle("has-highlight", Boolean(part));

      this.glowLayersEl.innerHTML = "";
      if (part) {
        const img = document.createElement("img");
        img.className = "ex-cutout";
        img.src = part.cutout;
        img.alt = "";
        img.decoding = "async";
        img.style.setProperty("--part-glow", part.glow);
        this.glowLayersEl.appendChild(img);
        this._drawLeader(part);
      } else {
        this.leaderGroup.classList.remove("is-visible");
      }
      this._renderNote(part);
    }

    clearHover() {
      if (this.lockedPartId) {
        this.highlight(this.lockedPartId, false);
      } else {
        this.highlight(null, false);
      }
    }

    _drawLeader(part) {
      const [ax, ay] = part.anchor;
      const edgeX = 24;
      const elbowX = Math.max(edgeX + 40, ax - 150);
      const elbowY = Math.max(84, Math.min(996, ay - 22));

      this.leaderGroup.style.setProperty("--part-glow", part.glow);
      this.leaderRing.setAttribute("cx", ax);
      this.leaderRing.setAttribute("cy", ay);
      this.leaderDot.setAttribute("cx", ax);
      this.leaderDot.setAttribute("cy", ay);
      this.leaderLine.setAttribute("points", `${ax},${ay} ${elbowX},${elbowY} ${edgeX},${elbowY}`);
      this.leaderGroup.classList.add("is-visible");
    }

    _renderNote(part) {
      if (!this.noteTitle) return;
      if (!part) {
        this.noteTitle.textContent = `Resep roti bakar ${this.variant.name}`;
        this.noteMeta.textContent = `${this.variant.parts.length} lapisan · ${this.variant.hpp}`;
        this.noteDesc.textContent = this.variant.summary;
        this.noteSecret.textContent = this.variant.chefSecret;
      } else {
        this.noteTitle.textContent = part.name;
        this.noteMeta.textContent = `${part.role} · ${part.qty}`;
        this.noteDesc.textContent = part.desc;
        this.noteSecret.textContent = part.secret;
      }
    }

    computeScrollProgress() {
      if (REDUCED_MQ.matches) return 1;
      const rect = this.section.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const startY = vh * 0.92;
      const endY = vh * 0.14;
      const raw = (startY - rect.top) / Math.max(1, startY - endY);
      const clamped = Math.max(0, Math.min(1, raw));
      return 1 - Math.pow(1 - clamped, 2.2);
    }
  }

  function setupNavCurrent() {
    const links = [...document.querySelectorAll("header.nav .nav__links > .nav__item > .nav__link")];
    if (!links.length) return;

    const map = [
      { id: "egg-beef", link: links.find((a) => a.getAttribute("href") === "#egg-beef") },
      { id: "keju-melted", link: links.find((a) => a.getAttribute("href") === "#egg-beef") },
      { id: "choco-melted", link: links.find((a) => a.getAttribute("href") === "#egg-beef") },
      { id: "cara-pesan", link: links.find((a) => a.getAttribute("href") === "#cara-pesan") },
      { id: "dapur", link: links.find((a) => a.getAttribute("href") === "#dapur") },
      { id: "contact", link: links.find((a) => a.getAttribute("href") === "#contact") },
    ].filter((m) => m.link);

    const updateNav = () => {
      const mid = (window.innerHeight || 900) * 0.38;
      let activeLink = null;
      for (const item of map) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.top <= mid && r.bottom >= mid) {
          activeLink = item.link;
          break;
        }
      }
      links.forEach((a) => a.classList.toggle("is-current", a === activeLink));
    };

    window.addEventListener("scroll", updateNav, { passive: true });
    window.addEventListener("resize", updateNav, { passive: true });
    updateNav();
  }

  function init() {
    setupNavCurrent();

    const variants = window.TOASTIC_VARIANTS || [];
    if (!variants.length) return;

    const controllers = [];
    variants.forEach((v) => {
      const sec = document.getElementById(v.id);
      if (sec) controllers.push(new ExplodedVariantSection(sec, v));
    });
    if (!controllers.length) return;

    let rafId = 0;
    const syncAll = () => {
      rafId = 0;
      const vh = window.innerHeight || 900;
      controllers.forEach((ctrl) => {
        const rect = ctrl.section.getBoundingClientRect();
        // Lazily load the 16-frame WebP sprite only once scrolling nears this section
        if (window.scrollY > 40 && rect.top < vh * 1.4 && rect.bottom > -vh * 0.4) {
          ctrl.ensureSpriteLoaded();
        }
        ctrl.setProgress(ctrl.computeScrollProgress());
      });
    };

    const scheduleSync = () => {
      if (!rafId) rafId = requestAnimationFrame(syncAll);
    };

    window.addEventListener("scroll", scheduleSync, { passive: true });
    window.addEventListener("resize", scheduleSync, { passive: true });
    REDUCED_MQ.addEventListener("change", () => {
      controllers.forEach((c) => c.renderFrame());
      scheduleSync();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
