(() => {
  const byId = id => document.getElementById(id);
  const points = window.portfolioPhotoMap;
  const photos = new Map(window.portfolioPhotos.map(photo => [photo.id, photo]));
  const pointById = new Map(points.map(point => [point.id, point]));
  const viewport = byId("map-viewport");
  const board = byId("map-board");
  const dialog = byId("map-dialog");
  const zoomOut = byId("map-zoom-out");
  const zoomIn = byId("map-zoom-in");
  const fit = byId("map-fit");
  let scale = 1;

  const svgNS = "http://www.w3.org/2000/svg";
  const linksSvg = document.createElementNS(svgNS, "svg");
  linksSvg.setAttribute("class", "map-links");
  linksSvg.setAttribute("viewBox", "0 0 1000 650");
  linksSvg.setAttribute("preserveAspectRatio", "none");
  linksSvg.setAttribute("aria-hidden", "true");
  const baseLinks = document.createElementNS(svgNS, "g");
  const activeLinks = document.createElementNS(svgNS, "g");
  linksSvg.append(baseLinks, activeLinks);
  board.append(linksSvg);

  const seenEdges = new Set();
  for (const point of points) {
    for (const neighborId of point.nearby.slice(0, 2)) {
      const target = pointById.get(neighborId);
      if (!target) continue;
      const key = point.id < neighborId ? `${point.id}-${neighborId}` : `${neighborId}-${point.id}`;
      if (seenEdges.has(key)) continue;
      seenEdges.add(key);
      const line = document.createElementNS(svgNS, "line");
      line.setAttribute("class", "map-edge");
      line.setAttribute("x1", point.x);
      line.setAttribute("y1", point.y);
      line.setAttribute("x2", target.x);
      line.setAttribute("y2", target.y);
      line.setAttribute("vector-effect", "non-scaling-stroke");
      baseLinks.append(line);
    }
  }

  const markerById = new Map();
  let highlightedMarkers = [];

  function clearNeighbors() {
    activeLinks.replaceChildren();
    for (const m of highlightedMarkers) m.classList.remove("is-neighbor");
    highlightedMarkers = [];
  }

  function highlightNeighbors(point) {
    clearNeighbors();
    for (const neighborId of point.nearby) {
      const target = pointById.get(neighborId);
      if (!target) continue;
      const line = document.createElementNS(svgNS, "line");
      line.setAttribute("class", "map-edge-active");
      line.setAttribute("x1", point.x);
      line.setAttribute("y1", point.y);
      line.setAttribute("x2", target.x);
      line.setAttribute("y2", target.y);
      line.setAttribute("vector-effect", "non-scaling-stroke");
      activeLinks.append(line);
      const neighborMarker = markerById.get(neighborId);
      if (neighborMarker) {
        neighborMarker.classList.add("is-neighbor");
        highlightedMarkers.push(neighborMarker);
      }
    }
  }

  const preview = document.createElement("div");
  preview.className = "map-preview";
  preview.hidden = true;
  preview.setAttribute("aria-hidden", "true");
  const previewImage = document.createElement("img");
  previewImage.alt = "";
  const previewTitle = document.createElement("span");
  preview.append(previewImage, previewTitle);

  function showPreview(marker, photo, pointData) {
    if (dialog.open) return;
    highlightNeighbors(pointData);
    const detail = detailsFor(photo);
    previewTitle.textContent = detail.caption || detail.location || sampleCaptionFor(photo);
    previewImage.width = photo.width;
    previewImage.height = photo.height;
    previewImage.src = photo.file;
    previewImage.style.aspectRatio = String(Math.max(0.875, photo.width / photo.height));
    preview.hidden = false;

    const bounds = viewport.getBoundingClientRect();
    const point = marker.getBoundingClientRect();
    const gutter = 12;
    const left = Math.max(0, bounds.left) + gutter;
    const right = Math.min(innerWidth, bounds.left + viewport.clientWidth) - gutter;
    const top = Math.max(0, bounds.top) + gutter;
    const bottom = Math.min(innerHeight, bounds.top + viewport.clientHeight) - gutter;
    preview.style.maxWidth = Math.min(210, Math.max(0, right - left)) + "px";
    preview.style.maxHeight = Math.max(0, bottom - top) + "px";
    const {width, height} = preview.getBoundingClientRect();
    const beside = point.right + gutter + width <= right
      ? point.right + gutter : point.left - gutter - width;
    const centeredTop = point.top + point.height / 2 - height / 2;
    preview.style.left = Math.max(left, Math.min(beside, right - width)) + "px";
    preview.style.top = Math.max(top, Math.min(centeredTop, bottom - height)) + "px";
  }

  function openPhoto(id) {
    const photo = photos.get(id);
    const image = byId("map-photo");
    image.width = photo.width;
    image.height = photo.height;
    image.src = photo.file;
    image.alt = photo.alt;
    const detail = detailsFor(photo);
    byId("map-photo-title").textContent = detail.caption || detail.location || sampleCaptionFor(photo);
    const caption = byId("map-caption");
    caption.textContent = detail.caption && detail.location ? detail.location : "";
    caption.hidden = !caption.textContent;
    const nearby = byId("map-neighbors");
    const label = document.createElement("span");
    label.textContent = "Similar photos";
    nearby.replaceChildren(label);
    for (const neighbor of pointById.get(id).nearby) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = photos.get(neighbor).name;
      button.addEventListener("click", () => {
        openPhoto(neighbor);
        nearby.querySelector("button")?.focus();
      });
      nearby.append(button);
    }
    preview.hidden = true;
    if (!dialog.open) dialog.showModal();
  }

  function resizeMap(next, center = false) {
    const oldWidth = board.offsetWidth;
    const oldHeight = board.offsetHeight;
    const x = oldWidth ? (viewport.scrollLeft + viewport.clientWidth / 2) / oldWidth : .5;
    const y = oldHeight ? (viewport.scrollTop + viewport.clientHeight / 2) / oldHeight : .5;
    scale = Math.max(1, Math.min(3.375, next));
    board.style.setProperty("--map-size", scale * 100 + "%");
    viewport.scrollLeft = center ? 0 : x * board.offsetWidth - viewport.clientWidth / 2;
    viewport.scrollTop = center ? 0 : y * board.offsetHeight - viewport.clientHeight / 2;
    zoomOut.disabled = scale === 1;
    zoomIn.disabled = scale === 3.375;
    preview.hidden = true;
  }

  let pan;
  viewport.addEventListener("pointerdown", event => {
    if (scale === 1 || event.pointerType === "touch" || event.button !== 0 || event.target.closest("button")) return;
    pan = {pointer: event.pointerId, x: event.clientX, y: event.clientY,
      left: viewport.scrollLeft, top: viewport.scrollTop};
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add("is-panning");
    preview.hidden = true;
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

  for (const point of points) {
    const photo = photos.get(point.id);
    const marker = document.createElement("button");
    marker.type = "button";
    marker.className = "map-marker";
    marker.style.left = point.x / 10 + "%";
    marker.style.top = point.y / 6.5 + "%";
    marker.setAttribute("aria-label", `View ${photo.name}: ${photo.alt}`);
    marker.addEventListener("pointerenter", () => showPreview(marker, photo, point));
    marker.addEventListener("focus", () => showPreview(marker, photo, point));
    marker.addEventListener("pointerleave", hidePreview);
    marker.addEventListener("blur", hidePreview);
    marker.addEventListener("click", () => openPhoto(point.id));
    markerById.set(point.id, marker);
    board.append(marker);
  }
  document.body.append(preview);
  function hidePreview() {
    preview.hidden = true;
    clearNeighbors();
  }
  viewport.addEventListener("scroll", hidePreview, {passive: true});
  window.addEventListener("scroll", hidePreview, {passive: true});
  window.addEventListener("resize", hidePreview);
  byId("map-count").textContent = points.length;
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
    }
  });
  window.addEventListener("hashchange", hidePreview);
  resizeMap(1, true);
})();
