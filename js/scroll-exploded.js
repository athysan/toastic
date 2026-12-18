/**
 * Toastic Hero Video + Unified 1-Screen Horizontal 3-Variant Exploded Carousel
 * - Hero commercial video plays seamlessly over an instant-LCP WebP poster with WCAG 2.2.2
 *   pause/play toggle, offscreen auto-pause, and prefers-reduced-motion static fallback.
 * - All 3 variants live inside ONE native horizontal scroll-snap carousel (#varian):
 *   swipe/scroll left-right, Prev/Next continuous wrapping controls, variant marker tabs,
 *   keyboard arrows, and deep-link anchors (#egg-beef, #keju-melted, #choco-melted).
 * - Zero eager sprite/cutout requests on load; when #varian enters view or a slide becomes
 *   active, its 16-frame WebP sprite plays an 820ms assembled -> exploded burst and settles
 *   to the crisp full-resolution exploded still with real-shape WebP cutout hover/tap glow.
 */
(() => {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const REDUCED_MQ = window.matchMedia("(prefers-reduced-motion: reduce)");

  const PAUSE_ICON =
    '<svg viewBox="0 0 14 14" aria-hidden="true"><rect x="3" y="2" width="3" height="10" rx="1"/><rect x="8" y="2" width="3" height="10" rx="1"/></svg>';
  const PLAY_ICON =
    '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M4 2.4 11.5 7 4 11.6z"/></svg>';

  /* ---------------------------------------------------------------- Hero Commercial Video */
  function setupHeroVideo() {
    const stage = document.querySelector(".hero__stage--video");
    const video = stage?.querySelector(".hero-video");
    const btn = stage?.querySelector("[data-hero-pause]");
    if (!stage || !video) return;

    let userPaused = false;
    let inView = true;

    const syncButton = (paused) => {
      if (!btn) return;
      btn.setAttribute("aria-pressed", String(paused));
      btn.setAttribute("aria-label", paused ? "Putar video produk" : "Jeda video produk");
      btn.innerHTML = paused ? PLAY_ICON : PAUSE_ICON;
    };

    const tryPlay = () => {
      if (REDUCED_MQ.matches || userPaused || !inView) return;
      const p = video.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    };

    video.addEventListener("playing", () => {
      stage.classList.add("is-playing");
      syncButton(false);
    });

    video.addEventListener("pause", () => {
      syncButton(true);
    });

    if (btn) {
      btn.addEventListener("click", () => {
        if (video.paused) {
          userPaused = false;
          tryPlay();
        } else {
          userPaused = true;
          video.pause();
        }
      });
    }

    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(
        (entries) => {
          inView = Boolean(entries[0]?.isIntersecting);
          if (!inView && !video.paused) {
            video.pause();
          } else if (inView && !userPaused && !REDUCED_MQ.matches) {
            tryPlay();
          }
        },
        { threshold: 0.15 }
      );
      io.observe(stage);
    }

    if (REDUCED_MQ.matches) {
      video.pause();
      stage.classList.remove("is-playing");
      syncButton(true);
    } else if (video.readyState >= 2) {
      stage.classList.add("is-playing");
      tryPlay();
    } else {
      tryPlay();
    }

    REDUCED_MQ.addEventListener("change", () => {
      if (REDUCED_MQ.matches) {
        video.pause();
        stage.classList.remove("is-playing");
        syncButton(true);
      } else if (!userPaused && inView) {
        tryPlay();
      }
    });
  }

  /* ---------------------------------------------------------------- Exploded Variant Slide */
  class ExplodedVariantSlide {
    constructor(slideEl, variant) {
      this.slide = slideEl;
      this.variant = variant;
      this.stage = slideEl.querySelector(".ex-stage");
      this.spriteEl = slideEl.querySelector(".ex-sprite");
      this.glowLayersEl = slideEl.querySelector(".ex-glow-layers");
      this.hitSvg = slideEl.querySelector(".ex-hit-svg");
      this.hitPolygonsEl = slideEl.querySelector(".ex-hit-polygons");
      this.leaderGroup = slideEl.querySelector(".ex-leader");
      this.leaderRing = slideEl.querySelector(".ex-leader-ring");
      this.leaderDot = slideEl.querySelector(".ex-leader-dot");
      this.leaderLine = slideEl.querySelector(".ex-leader-line");

      this.noteTitle = slideEl.querySelector("[data-note-title]");
      this.noteMeta = slideEl.querySelector("[data-note-meta]");
      this.noteDesc = slideEl.querySelector("[data-note-desc]");
      this.noteSecret = slideEl.querySelector("[data-note-secret]");
      this.layerRows = [...slideEl.querySelectorAll("[data-layer-id]")];

      this.spriteReady = false;
      this.spriteLoading = false;
      this.pendingPlay = false;
      this.cutoutsPreloaded = false;

      this.progress = 1;
      this.lastCellIdx = -1;
      this.explodedReady = true;
      this.activePartId = null;
      this.lockedPartId = null;
      this.animRaf = 0;

      this._buildHitZones();
      this._bindLayerList();
      this._bindStagePointer();
      this._renderNote(null);

      const warm = () => this.preloadCutouts();
      this.slide.addEventListener("pointerenter", warm, { once: true, passive: true });
      this.slide.addEventListener("focusin", warm, { once: true, passive: true });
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

    ensureSpriteLoaded(autoPlay = false) {
      if (REDUCED_MQ.matches || !this.variant.spriteUrl || !this.spriteEl) return;
      if (this.spriteReady) {
        if (autoPlay) this._runExplodeAnimation();
        return;
      }
      if (autoPlay) this.pendingPlay = true;
      if (this.spriteLoading) return;
      this.spriteLoading = true;

      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        this.spriteReady = true;
        this.spriteLoading = false;
        if (this.pendingPlay) {
          this.pendingPlay = false;
          this._runExplodeAnimation();
        }
      };
      img.onerror = () => {
        this.spriteLoading = false;
        this.pendingPlay = false;
      };
      img.src = this.variant.spriteUrl;
    }

    playExplode() {
      if (REDUCED_MQ.matches) {
        this.snapExploded();
        return;
      }
      this.lockedPartId = null;
      this.highlight(null, false);
      this.ensureSpriteLoaded(true);
    }

    _runExplodeAnimation() {
      if (REDUCED_MQ.matches || !this.spriteReady) {
        this.snapExploded();
        return;
      }
      if (this.animRaf) cancelAnimationFrame(this.animRaf);

      const duration = 820;
      const start = performance.now();
      this.setProgress(0);

      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        // Smooth ease-out cubic burst: energetic split, crisp landing
        const eased = 1 - Math.pow(1 - t, 3);
        this.setProgress(eased);
        if (t < 1) {
          this.animRaf = requestAnimationFrame(tick);
        } else {
          this.animRaf = 0;
          this.setProgress(1);
        }
      };
      this.animRaf = requestAnimationFrame(tick);
    }

    snapExploded() {
      if (this.animRaf) {
        cancelAnimationFrame(this.animRaf);
        this.animRaf = 0;
      }
      this.pendingPlay = false;
      this.setProgress(1);
    }

    resetHighlight() {
      this.lockedPartId = null;
      this.highlight(null, false);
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
            this.preloadCutouts();
            if (!this.explodedReady) this.snapExploded();
            const next = this.lockedPartId === part.id ? null : part.id;
            this.lockedPartId = next;
            this.highlight(next, Boolean(next));
          });
          poly.addEventListener("focus", () => {
            if (!this.explodedReady) this.snapExploded();
            this.highlight(part.id, false);
          });
          poly.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              this.preloadCutouts();
              if (!this.explodedReady) this.snapExploded();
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
          if (!this.explodedReady) this.snapExploded();
          this.highlight(partId, false);
        });
        btn.addEventListener("click", () => {
          this.preloadCutouts();
          if (!this.explodedReady) this.snapExploded();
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
      const ready = clamped >= 0.92;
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
  }

  /* ---------------------------------------------------------------- Horizontal Variant Carousel */
  function setupVariantCarousel(variants) {
    const section = document.getElementById("varian");
    if (!section) return;

    const track = section.querySelector(".vs-track");
    const slides = [...section.querySelectorAll(".vs-slide")];
    const markers = [...section.querySelectorAll("[data-slide-to]")];
    const prevBtn = section.querySelector('[data-direction="previous"]');
    const nextBtn = section.querySelector('[data-direction="next"]');
    const counterEl = section.querySelector("[data-slide-counter]");
    const statusEl = section.querySelector("[data-slide-status]");
    if (!track || !slides.length) return;

    const controllers = slides.map((slideEl) => {
      const id = slideEl.dataset.variantSlide;
      const variant = variants.find((v) => v.id === id);
      return variant ? new ExplodedVariantSlide(slideEl, variant) : null;
    });

    const total = slides.length;
    let settledIdx = 0;
    let shownIdx = 0;
    let pendingTarget = null;
    let pendingStartX = null;
    let sectionSeen = false;
    let scrollRaf = 0;
    let fallbackTimer = 0;

    const slideOffset = (idx) => slides[idx].offsetLeft - track.offsetLeft;

    const nearestIndex = () => {
      const sl = track.scrollLeft;
      let best = 0;
      let bestDist = Infinity;
      for (let i = 0; i < total; i++) {
        const d = Math.abs(slideOffset(i) - sl);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
      return best;
    };

    const syncMarkers = (idx) => {
      if (idx === shownIdx && markers[idx]?.getAttribute("aria-current") === "true") return;
      shownIdx = idx;
      markers.forEach((btn, i) => {
        if (i === idx) btn.setAttribute("aria-current", "true");
        else btn.removeAttribute("aria-current");
      });
      if (counterEl) {
        counterEl.textContent = `${String(idx + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
      }
    };

    const goToSlide = (targetIdx, instant = false) => {
      const idx = ((targetIdx % total) + total) % total;
      pendingTarget = idx;
      pendingStartX = track.scrollLeft;
      syncMarkers(idx);

      const left = slideOffset(idx);
      const useInstant = instant || REDUCED_MQ.matches;
      track.scrollTo({ left, behavior: useInstant ? "auto" : "smooth" });

      if (useInstant || Math.abs(left - track.scrollLeft) < 2) {
        pendingTarget = null;
        pendingStartX = null;
        onSettled(true);
      }
    };

    const onSettled = (userInitiated = true) => {
      if (
        pendingTarget !== null &&
        pendingStartX !== null &&
        Math.abs(track.scrollLeft - pendingStartX) < 1 &&
        Math.abs(track.scrollLeft - slideOffset(pendingTarget)) > 2
      ) {
        return;
      }

      const idx = nearestIndex();
      pendingTarget = null;
      pendingStartX = null;
      syncMarkers(idx);

      if (idx !== settledIdx) {
        controllers[settledIdx]?.resetHighlight();
        settledIdx = idx;
        if (sectionSeen) {
          controllers[idx]?.playExplode();
        }
        if (userInitiated && statusEl) {
          const name = controllers[idx]?.variant.name || `Varian ${idx + 1}`;
          statusEl.textContent = `Slide ${idx + 1} dari ${total}: ${name}`;
        }
      }
    };

    // Live rAF marker sync while swiping natively; skipped while scripted scroll is in flight
    const onScroll = () => {
      if (pendingTarget === null && !scrollRaf) {
        scrollRaf = requestAnimationFrame(() => {
          scrollRaf = 0;
          syncMarkers(nearestIndex());
        });
      }
      if (!("onscrollend" in window)) {
        clearTimeout(fallbackTimer);
        fallbackTimer = setTimeout(() => onSettled(true), 140);
      }
    };

    track.addEventListener("scroll", onScroll, { passive: true });
    if ("onscrollend" in window) {
      track.addEventListener("scrollend", () => onSettled(true));
    }

    // Continuous Prev / Next controls (resolve rapid clicks from pending target)
    prevBtn?.addEventListener("click", () => {
      const base = pendingTarget !== null ? pendingTarget : nearestIndex();
      goToSlide(base - 1, false);
    });
    nextBtn?.addEventListener("click", () => {
      const base = pendingTarget !== null ? pendingTarget : nearestIndex();
      goToSlide(base + 1, false);
    });

    markers.forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.slideTo || "0", 10);
        goToSlide(idx, false);
      });
    });

    // Keyboard navigation when focused on the track (never overrides nested inputs/buttons)
    track.addEventListener("keydown", (e) => {
      if (e.target !== track) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const base = pendingTarget !== null ? pendingTarget : nearestIndex();
        goToSlide(base + 1, false);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const base = pendingTarget !== null ? pendingTarget : nearestIndex();
        goToSlide(base - 1, false);
      }
    });

    // Keep slide aligned on viewport resize
    window.addEventListener(
      "resize",
      () => {
        track.scrollTo({ left: slideOffset(settledIdx), behavior: "auto" });
      },
      { passive: true }
    );

    // Trigger initial explode animation once #varian scrolls into view
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting && !sectionSeen) {
            sectionSeen = true;
            if (!REDUCED_MQ.matches && window.scrollY > 40) {
              controllers[settledIdx]?.playExplode();
            }
          }
        },
        { threshold: 0.28 }
      );
      io.observe(section);
    } else {
      sectionSeen = true;
    }

    // Wire deep-link anchors from nav-cards & footer (#egg-beef, #keju-melted, #choco-melted)
    const jumpToVariant = (variantId, scrollPage = true) => {
      const idx = slides.findIndex((s) => s.dataset.variantSlide === variantId);
      if (idx < 0) return false;
      sectionSeen = true;
      if (scrollPage) {
        section.scrollIntoView({ behavior: REDUCED_MQ.matches ? "auto" : "smooth", block: "start" });
      }
      goToSlide(idx, !scrollPage);
      return true;
    };

    document.querySelectorAll("[data-variant-link]").forEach((link) => {
      link.addEventListener("click", (e) => {
        const targetId = link.dataset.variantLink;
        if (targetId && jumpToVariant(targetId, true)) {
          e.preventDefault();
        }
      });
    });

    // Respect initial hash (#keju-melted / #choco-melted) silently on load
    const initialHash = window.location.hash.replace(/^#/, "");
    if (initialHash) {
      const idx = slides.findIndex((s) => s.dataset.variantSlide === initialHash);
      if (idx > 0) {
        settledIdx = idx;
        syncMarkers(idx);
        track.scrollTo({ left: slideOffset(idx), behavior: "auto" });
      }
    }

    REDUCED_MQ.addEventListener("change", () => {
      if (REDUCED_MQ.matches) {
        controllers.forEach((c) => c?.snapExploded());
      }
    });
  }

  /* ---------------------------------------------------------------- Active Nav Section Link */
  function setupNavCurrent() {
    const links = [...document.querySelectorAll("header.nav .nav__links > .nav__item > .nav__link")];
    if (!links.length) return;

    const map = [
      { id: "varian", link: links.find((a) => a.getAttribute("href") === "#varian") },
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
    setupHeroVideo();
    setupNavCurrent();
    const variants = window.TOASTIC_VARIANTS || [];
    if (variants.length) {
      setupVariantCarousel(variants);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
