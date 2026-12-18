// Include the gutters between cards without turning the rest of the dialog
// into a drop target. Slot geometry stays fixed while the artwork moves.
function closestSlot(slots: DOMRect[], x: number, y: number) {
  const first = slots[0];
  const last = slots[slots.length - 1];
  if (x < first.left || x > last.right || y < first.top || y > last.bottom)
    return -1;
  let best = Infinity;
  let nearest = -1;
  for (const [index, slot] of slots.entries()) {
    const dx = x - (slot.left + slot.width / 2);
    const dy = y - (slot.top + slot.height / 2);
    const distance = dx * dx + dy * dy;
    if (distance < best) {
      best = distance;
      nearest = index;
    }
  }
  return nearest;
}

/** Preview an insertion using the existing card canvases. Only a valid drop saves. */
export function bindDeckDrag(
  cards: HTMLButtonElement[],
  move: (from: number, to: number) => void,
) {
  const row = cards[0].parentElement!;
  let cancel: (() => void) | undefined;
  let suppressClick = false;
  row.addEventListener(
    "click",
    (event) => {
      if (suppressClick && event.detail !== 0) {
        event.stopImmediatePropagation();
        event.preventDefault();
      }
      suppressClick = false;
    },
    true,
  );
  row.ondragstart = () => false;
  row.oncontextmenu = () => !cancel;

  // Blocking only moves after the hold lets a normal swipe scroll the dialog.
  row.addEventListener(
    "touchmove",
    (event) => {
      if (event.touches.length > 1) cancel?.();
      else if (row.classList.contains("dragging") && event.cancelable)
        event.preventDefault();
    },
    { passive: false },
  );

  cards.forEach((card, from) => {
    card.onpointerdown = (down) => {
      if (cancel) {
        cancel();
        return;
      }
      if (!down.isPrimary || down.button !== 0) return;
      suppressClick = false;
      const touch = down.pointerType === "touch";
      const controller = new AbortController();
      const { signal } = controller;
      const pointer = down.pointerId;
      let slots: DOMRect[];
      let active = false;
      let to = from;
      let timer: number | undefined;

      function lift() {
        if (!card.isConnected) return finish();
        active = suppressClick = true;
        row.classList.add("dragging");
        // Measure before lifting, with hover and selection offsets removed.
        slots = cards.map((c) => c.getBoundingClientRect());
        card.classList.add("lifted");
      }
      function preview(event: PointerEvent) {
        const dx = event.clientX - down.clientX;
        const dy = event.clientY - down.clientY;
        if (!active) {
          if (Math.hypot(dx, dy) < 7) return;
          if (touch) return finish();
          lift();
        }
        // Keep a captured pointer outside the deck from growing the dialog's scroll area.
        const origin = slots[from];
        const last = slots[slots.length - 1];
        const x = Math.max(
          slots[0].left - origin.left,
          Math.min(dx, last.right - origin.right),
        );
        const y = Math.max(
          slots[0].top - origin.top,
          Math.min(dy, last.bottom - origin.bottom),
        );
        card.style.translate = x + "px " + y + "px";
        const destination = closestSlot(slots, event.clientX, event.clientY);
        if (destination === to) return;
        to = destination;
        card.classList.toggle("outside-deck", to < 0);
        cards.forEach((item, index) => {
          if (index === from) return;
          const shift =
            to < 0
              ? 0
              : from < index && index <= to
                ? -1
                : to <= index && index < from
                  ? 1
                  : 0;
          const slot = slots[index + shift];
          item.style.translate = shift
            ? slot.x - slots[index].x + "px " + (slot.y - slots[index].y) + "px"
            : "";
        });
      }
      function finish() {
        controller.abort();
        cancel = undefined;
        clearTimeout(timer);
        if (card.hasPointerCapture(pointer))
          card.releasePointerCapture(pointer);
        if (!active) return;
        row.classList.remove("dragging");
        card.classList.remove("lifted", "outside-deck");
        for (const item of cards) item.style.translate = "";
      }
      cancel = finish;
      card.setPointerCapture(pointer);
      if (touch) timer = window.setTimeout(lift, 250);
      card.addEventListener(
        "pointermove",
        (event) => {
          if (event.pointerId === pointer) preview(event);
        },
        { signal },
      );
      card.addEventListener(
        "pointerup",
        (event) => {
          if (event.pointerId !== pointer) return;
          if (active) preview(event);
          finish();
          if (active && to >= 0 && to !== from && card.isConnected)
            move(from, to);
        },
        { signal },
      );
      card.addEventListener("lostpointercapture", finish, { signal });
      card.addEventListener("pointercancel", finish, { signal });
      row.closest(".modal")?.addEventListener("scroll", finish, { signal });
      window.addEventListener("blur", finish, { signal });
      window.addEventListener("resize", finish, { signal });
      window.addEventListener(
        "keydown",
        (event) => {
          if (active && event.key === "Escape") {
            event.stopPropagation();
            event.preventDefault();
          }
          finish();
        },
        { signal, capture: true },
      );
    };
  });
}
