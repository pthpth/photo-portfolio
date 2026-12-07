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

  const preview = document.createElement("div");
  preview.className = "map-preview";
  preview.hidden = true;
  preview.setAttribute("aria-hidden", "true");
  const previewImage = document.createElement("img");
  previewImage.alt = "";
  const previewTitle = document.createElement("span");
  preview.append(previewImage, previewTitle);

  function showPreview(point, photo) {
    if (dialog.open) return;
    previewImage.src = photo.file;
    previewTitle.textContent = photo.name;
    const x = point.x / 10;
    const y = point.y / 6.5;
    preview.style.left = x + "%";
    preview.style.top = y + "%";
    preview.style.transform = `translate(${x > 66 ? "calc(-100% - 12px)" : "12px"}, ${y > 66 ? "-100%" : "0"})`;
    preview.hidden = false;
  }

  function openPhoto(id) {
    const photo = photos.get(id);
    const image = byId("map-photo");
    image.src = photo.file;
    image.alt = photo.alt;
    byId("map-photo-title").textContent = photo.name;
    const detail = detailsFor(photo);
    byId("map-caption").textContent = [detail.caption, detail.location].filter(Boolean).join(" · ");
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
    marker.addEventListener("pointerenter", () => showPreview(point, photo));
    marker.addEventListener("focus", () => showPreview(point, photo));
    marker.addEventListener("pointerleave", () => { preview.hidden = true; });
    marker.addEventListener("blur", () => { preview.hidden = true; });
    marker.addEventListener("click", () => openPhoto(point.id));
    board.append(marker);
  }
  board.append(preview);
  byId("map-count").textContent = points.length;
  zoomIn.addEventListener("click", () => resizeMap(scale * 1.5));
  zoomOut.addEventListener("click", () => resizeMap(scale / 1.5));
  fit.addEventListener("click", () => resizeMap(1, true));
  window.addEventListener("hashchange", () => { preview.hidden = true; });
  resizeMap(1, true);
})();
