(() => {
  const byId = id => document.getElementById(id);
  const world = window.portfolioWorldMap;
  const photos = new Map(window.portfolioPhotos.map(photo => [photo.id, photo]));
  const locations = (window.portfolioLocations || [])
    .map(loc => ({
      ...loc,
      items: (loc.photos || []).map(id => photos.get(id)).filter(Boolean),
    }))
    .filter(loc => loc.items.length > 0);

  const viewport = byId("map-viewport");
  const board = byId("map-board");
  const dialog = byId("map-dialog");
  const zoomOut = byId("map-zoom-out");
  const zoomIn = byId("map-zoom-in");
  const fit = byId("map-fit");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let scale = 1;

  // Render Cosmos-style pixelated world map onto an offscreen-sized crisp canvas
  function renderWorldCanvas() {
    const {cols, rows, grid} = world;
    const cell = 10;
    const canvas = document.createElement("canvas");
    canvas.className = "world-canvas";
    canvas.width = cols * cell;
    canvas.height = rows * cell;
    const ctx = canvas.getContext("2d");

    // Compute simple Manhattan distance from land for stepped parchment contour bands
    const dist = new Int16Array(cols * rows).fill(99);
    const queue = [];
    for (let r = 0; r < rows; r++) {
      const rowStr = grid[r];
      for (let c = 0; c < cols; c++) {
        if (rowStr[c] === "1") {
          const idx = r * cols + c;
          dist[idx] = 0;
          queue.push(idx);
        }
      }
    }
    let head = 0;
    const dirs = [1, -1, cols, -cols];
    while (head < queue.length) {
      const idx = queue[head++];
      const d = dist[idx];
      if (d >= 10) continue;
      const r = (idx / cols) | 0;
      const c = idx - r * cols;
      for (const delta of dirs) {
        const next = idx + delta;
        if (next < 0 || next >= cols * rows) continue;
        const nr = (next / cols) | 0;
        const nc = next - nr * cols;
        if (Math.abs(nr - r) + Math.abs(nc - c) !== 1) continue;
        if (dist[next] > d + 1) {
          dist[next] = d + 1;
          queue.push(next);
        }
      }
    }

    const pinCells = locations.map(loc => ({
      col: ((loc.lon + 180) / 360) * cols,
      row: ((world.latMax - loc.lat) / (world.latMax - world.latMin)) * rows,
    }));

    // Dark unlit base for areas without geo-tagged photos
    ctx.fillStyle = "#1b1c1e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw lit Cosmos regions around pins, stepped transition, and muted unlit areas
    const litMask = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const d = dist[idx];
        const x = c * cell;
        const y = r * cell;

        let minPinDist = Infinity;
        for (const pin of pinCells) {
          let dx = Math.abs(c + 0.5 - pin.col);
          if (dx > cols / 2) dx = cols - dx;
          const dy = r + 0.5 - pin.row;
          const distToPin = Math.hypot(dx, dy);
          if (distToPin < minPinDist) minPinDist = distToPin;
        }

        const hash = (Math.imul(r + 17, 73856093) ^ Math.imul(c + 31, 19349663)) >>> 0;
        const jitter = ((hash % 100) / 100 - 0.5) * 2.4;
        const effectiveDist = minPinDist + jitter;

        if (effectiveDist <= 9.0) {
          litMask[idx] = 2;
          if (d === 0) {
            ctx.fillStyle = "#349be1";
          } else if (d >= 1 && d <= 3) {
            ctx.fillStyle = "#d6d1c8";
          } else if (d >= 5 && d <= 7) {
            ctx.fillStyle = "#dbd6cd";
          } else {
            ctx.fillStyle = "#e2ddd5";
          }
          ctx.fillRect(x, y, cell, cell);
        } else if (effectiveDist <= 13.0) {
          litMask[idx] = 1;
          ctx.fillStyle = d === 0 ? "#2b5573" : "#494743";
          ctx.fillRect(x, y, cell, cell);
        } else if (d === 0) {
          ctx.fillStyle = "#27292c";
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }

    // Fine architectural gridlines
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(226, 221, 213, 0.035)";
    for (let c = 0; c <= cols; c++) {
      const x = c * cell + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let r = 0; r <= rows; r++) {
      const y = r * cell + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Cell outlines over lit parchment, active blue land, and unlit land silhouettes
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const lit = litMask[idx];
        const isLandCell = dist[idx] === 0;
        if (lit === 2 && isLandCell) {
          ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
          ctx.strokeRect(c * cell + 0.5, r * cell + 0.5, cell - 1, cell - 1);
        } else if (lit === 2) {
          ctx.strokeStyle = "rgba(22, 22, 23, 0.05)";
          ctx.strokeRect(c * cell + 0.5, r * cell + 0.5, cell - 1, cell - 1);
        } else if (lit === 1 && isLandCell) {
          ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
          ctx.strokeRect(c * cell + 0.5, r * cell + 0.5, cell - 1, cell - 1);
        } else if (isLandCell) {
          ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
          ctx.strokeRect(c * cell + 0.5, r * cell + 0.5, cell - 1, cell - 1);
        }
      }
    }

    return canvas;
  }

  board.append(renderWorldCanvas());

  // Interactive hover carousel card
  const carousel = document.createElement("div");
  carousel.className = "map-carousel";
  carousel.hidden = true;
  carousel.setAttribute("role", "region");
  carousel.setAttribute("aria-label", "Location photo preview");

  const carouselHead = document.createElement("div");
  carouselHead.className = "map-carousel-head";
  const carouselName = document.createElement("strong");
  const carouselCounter = document.createElement("span");
  carouselHead.append(carouselName, carouselCounter);

  const carouselStage = document.createElement("div");
  carouselStage.className = "map-carousel-stage";
  const openBtn = document.createElement("button");
  openBtn.type = "button";
  openBtn.className = "map-carousel-open";
  let carouselImg = document.createElement("img");
  carouselImg.alt = "";
  openBtn.append(carouselImg);

  const prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "map-carousel-nav prev";
  prevBtn.setAttribute("aria-label", "Previous photo");
  prevBtn.textContent = "‹";

  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "map-carousel-nav next";
  nextBtn.setAttribute("aria-label", "Next photo");
  nextBtn.textContent = "›";

  carouselStage.append(openBtn, prevBtn, nextBtn);

  const carouselFoot = document.createElement("div");
  carouselFoot.className = "map-carousel-foot";
  const carouselCaption = document.createElement("p");
  const carouselDots = document.createElement("div");
  carouselDots.className = "map-carousel-dots";
  carouselFoot.append(carouselCaption, carouselDots);

  carousel.append(carouselHead, carouselStage, carouselFoot);
  document.body.append(carousel);

  let activeLocation = null;
  let activeMarker = null;
  let slideIndex = 0;
  let closeTimer = 0;
  let autoTimer = 0;

  function stopAutoAdvance() {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = 0;
    }
  }

  function startAutoAdvance() {
    stopAutoAdvance();
    if (reducedMotion.matches || !activeLocation || activeLocation.items.length < 2) return;
    autoTimer = setInterval(() => {
      if (!carousel.hidden && activeLocation) {
        renderSlide((slideIndex + 1) % activeLocation.items.length);
      }
    }, 3200);
  }

  function cancelClose() {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = 0;
    }
  }

  function scheduleClose() {
    cancelClose();
    closeTimer = setTimeout(hideCarousel, 180);
  }

  function hideCarousel() {
    cancelClose();
    stopAutoAdvance();
    carousel.hidden = true;
    if (activeMarker) activeMarker.classList.remove("is-active");
    activeMarker = null;
    activeLocation = null;
  }

  function positionCarousel(marker) {
    const bounds = viewport.getBoundingClientRect();
    const point = marker.getBoundingClientRect();
    const gutter = 14;
    const left = Math.max(8, bounds.left + gutter);
    const right = Math.min(innerWidth - 8, bounds.left + viewport.clientWidth - gutter);
    const top = Math.max(8, bounds.top + gutter);
    const bottom = Math.min(innerHeight - 8, bounds.top + viewport.clientHeight - gutter);
    const {width, height} = carousel.getBoundingClientRect();
    const beside = point.right + gutter + width <= right
      ? point.right + gutter
      : point.left - gutter - width;
    const centeredTop = point.top + point.height / 2 - height / 2;
    carousel.style.left = Math.max(left, Math.min(beside, right - width)) + "px";
    carousel.style.top = Math.max(top, Math.min(centeredTop, bottom - height)) + "px";
  }

  function renderSlide(index) {
    if (!activeLocation) return;
    const items = activeLocation.items;
    slideIndex = ((index % items.length) + items.length) % items.length;
    const photo = items[slideIndex];
    const detail = detailsFor(photo);

    carouselName.textContent = activeLocation.name;
    carouselCounter.textContent = `${slideIndex + 1} / ${items.length}`;
    carouselCaption.textContent = detail.caption || detail.location || photo.alt || photo.name;
    openBtn.setAttribute("aria-label", `Open ${photo.alt || photo.name} from ${activeLocation.name}`);

    if (carouselImg.getAttribute("src") !== photo.file) {
      const freshImg = document.createElement("img");
      freshImg.alt = photo.alt || "";
      freshImg.width = photo.width;
      freshImg.height = photo.height;
      freshImg.src = photo.file;
      carouselImg.replaceWith(freshImg);
      carouselImg = freshImg;
    }

    const multi = items.length > 1;
    prevBtn.hidden = !multi;
    nextBtn.hidden = !multi;
    carouselDots.hidden = !multi;
    if (multi) {
      carouselDots.replaceChildren(...items.map((item, i) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = i === slideIndex ? "is-current" : "";
        dot.setAttribute("aria-label", `Photo ${i + 1} of ${items.length}`);
        dot.addEventListener("click", event => {
          event.stopPropagation();
          stopAutoAdvance();
          renderSlide(i);
        });
        return dot;
      }));
    }
  }

  function showCarousel(marker, location) {
    if (dialog.open) return;
    cancelClose();
    const same = activeLocation === location && !carousel.hidden;
    if (activeMarker && activeMarker !== marker) activeMarker.classList.remove("is-active");
    activeMarker = marker;
    activeLocation = location;
    marker.classList.add("is-active");
    if (!same) {
      slideIndex = 0;
      renderSlide(0);
    }
    carousel.hidden = false;
    positionCarousel(marker);
    startAutoAdvance();
  }

  prevBtn.addEventListener("click", event => {
    event.stopPropagation();
    stopAutoAdvance();
    renderSlide(slideIndex - 1);
  });
  nextBtn.addEventListener("click", event => {
    event.stopPropagation();
    stopAutoAdvance();
    renderSlide(slideIndex + 1);
  });
  openBtn.addEventListener("click", () => {
    if (activeLocation) openLocationDialog(activeLocation, slideIndex);
  });
  carousel.addEventListener("pointerenter", () => {
    cancelClose();
    stopAutoAdvance();
  });
  carousel.addEventListener("pointerleave", scheduleClose);

  function openLocationDialog(location, index = 0) {
    const items = location.items;
    const current = items[((index % items.length) + items.length) % items.length];
    const oldImage = byId("map-photo");
    if (oldImage.getAttribute("src") !== current.file) {
      const fresh = document.createElement("img");
      fresh.id = "map-photo";
      fresh.width = current.width;
      fresh.height = current.height;
      fresh.alt = current.alt || "";
      fresh.src = current.file;
      oldImage.replaceWith(fresh);
    } else {
      oldImage.alt = current.alt || "";
    }
    const detail = detailsFor(current);
    byId("map-photo-title").textContent = `${location.name} — ${detail.caption || current.alt || current.name}`;
    const caption = byId("map-caption");
    caption.textContent = location.region
      ? `${location.name}, ${location.region} (${location.lat.toFixed(2)}°, ${location.lon.toFixed(2)}°)`
      : `${location.name} (${location.lat.toFixed(2)}°, ${location.lon.toFixed(2)}°)`;
    caption.hidden = false;

    const nearby = byId("map-neighbors");
    const label = document.createElement("span");
    label.textContent = `Photos in ${location.name} (${items.length})`;
    nearby.replaceChildren(label);
    items.forEach((item, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = `${i + 1}. ${item.name}`;
      if (i === index) btn.classList.add("is-current");
      btn.addEventListener("click", () => openLocationDialog(location, i));
      nearby.append(btn);
    });

    hideCarousel();
    if (!dialog.open) dialog.showModal();
  }

  const xs = locations.map(loc => (loc.lon + 180) / 360);
  const ys = locations.map(loc => (world.latMax - loc.lat) / (world.latMax - world.latMin));
  const minX = xs.length ? Math.min(...xs) : 0.5;
  const maxX = xs.length ? Math.max(...xs) : 0.5;
  const minY = ys.length ? Math.min(...ys) : 0.5;
  const maxY = ys.length ? Math.max(...ys) : 0.5;
  const focusX = (minX + maxX) / 2;
  const focusY = (minY + maxY) / 2;
  const focusScale = xs.length
    ? Math.max(2.6, Math.min(4.2, 0.62 / Math.max(maxX - minX, maxY - minY, 0.08)))
    : 1;
  const maxScale = 5;

  function resizeMap(next, center = false, targetX, targetY) {
    const oldWidth = board.offsetWidth;
    const oldHeight = board.offsetHeight;
    const x = targetX ?? (scale === 1 && next > 1
      ? focusX
      : (oldWidth ? (viewport.scrollLeft + viewport.clientWidth / 2) / oldWidth : focusX));
    const y = targetY ?? (scale === 1 && next > 1
      ? focusY
      : (oldHeight ? (viewport.scrollTop + viewport.clientHeight / 2) / oldHeight : focusY));
    scale = Math.max(1, Math.min(maxScale, next));
    board.style.setProperty("--map-size", scale * 100 + "%");
    viewport.scrollLeft = center ? 0 : Math.max(0, x * board.offsetWidth - viewport.clientWidth / 2);
    viewport.scrollTop = center ? 0 : Math.max(0, y * board.offsetHeight - viewport.clientHeight / 2);
    zoomOut.disabled = scale === 1;
    zoomIn.disabled = scale === maxScale;
    hideCarousel();
  }

  function focusRegion() {
    if (byId("map").hidden) return;
    requestAnimationFrame(() => {
      if (!byId("map").hidden) resizeMap(focusScale, false, focusX, focusY);
    });
  }

  let pan;
  viewport.addEventListener("pointerdown", event => {
    if (scale === 1 || event.pointerType === "touch" || event.button !== 0 || event.target.closest("button")) return;
    pan = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add("is-panning");
    hideCarousel();
  });
  viewport.addEventListener("pointermove", event => {
    if (pan?.pointer !== event.pointerId) return;
    viewport.scrollLeft = pan.left + pan.x - event.clientX;
    viewport.scrollTop = pan.top + pan.y - event.clientY;
  });
  viewport.addEventListener("lostpointercapture", () => {
    pan = undefined;
    viewport.classList.remove("is-panning");
  });

  // Project and place geo-tagged location markers
  for (const loc of locations) {
    const xPct = ((loc.lon + 180) / 360) * 100;
    const yPct = ((world.latMax - loc.lat) / (world.latMax - world.latMin)) * 100;
    const marker = document.createElement("button");
    marker.type = "button";
    marker.className = "map-marker";
    marker.dataset.label = loc.labelSide || "bottom";
    marker.style.left = xPct.toFixed(3) + "%";
    marker.style.top = yPct.toFixed(3) + "%";
    marker.setAttribute("aria-label", `${loc.name}: ${loc.items.length} photos`);
    const tag = document.createElement("span");
    tag.className = "map-marker-label";
    tag.textContent = loc.name;
    marker.append(tag);

    marker.addEventListener("pointerenter", () => showCarousel(marker, loc));
    marker.addEventListener("focus", () => showCarousel(marker, loc));
    marker.addEventListener("pointerleave", scheduleClose);
    marker.addEventListener("blur", scheduleClose);
    marker.addEventListener("click", () => openLocationDialog(loc, 0));
    board.append(marker);
  }

  const totalTagged = locations.reduce((sum, loc) => sum + loc.items.length, 0);
  const countEl = byId("map-count");
  if (countEl) {
    countEl.textContent = `${locations.length} locations (${totalTagged} geo-tagged)`;
  }

  viewport.addEventListener("scroll", hideCarousel, {passive: true});
  window.addEventListener("scroll", hideCarousel, {passive: true});
  window.addEventListener("resize", hideCarousel);
  zoomIn.addEventListener("click", () => resizeMap(scale * 1.5));
  zoomOut.addEventListener("click", () => resizeMap(scale / 1.5));
  fit.addEventListener("click", () => resizeMap(1, true));
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  document.addEventListener("keydown", event => {
    if (byId("map").hidden || dialog.open || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      resizeMap(scale * 1.5);
    } else if (event.key === "-") {
      event.preventDefault();
      resizeMap(scale / 1.5);
    } else if (event.key === "0") {
      event.preventDefault();
      resizeMap(1, true);
    } else if (!carousel.hidden && event.key === "ArrowLeft") {
      event.preventDefault();
      stopAutoAdvance();
      renderSlide(slideIndex - 1);
    } else if (!carousel.hidden && event.key === "ArrowRight") {
      event.preventDefault();
      stopAutoAdvance();
      renderSlide(slideIndex + 1);
    } else if (!carousel.hidden && event.key === "Escape") {
      hideCarousel();
    }
  });
  window.addEventListener("hashchange", () => {
    hideCarousel();
    focusRegion();
  });
  if (!byId("map").hidden) focusRegion();
  else resizeMap(1, true);
})();
