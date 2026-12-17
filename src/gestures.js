export function bindGestures(target, handlers) {
  const pointers = new Map();
  let dragged = false;
  let anchor;
  function measure() {
    const [a, b] = pointers.values();
    if (!b) return {x: a.x, y: a.y, distance: 0};
    return {
      x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
      distance: Math.hypot(a.x - b.x, a.y - b.y)
    };
  }
  function reanchor() {
    anchor = {...measure(), ...handlers.position()};
  }
  target.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    if (!pointers.size) {
      dragged = false;
      handlers.start();
    } else {
      dragged = true;
    }
    target.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    reanchor();
  });
  target.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    const point = measure();
    const dx = point.x - anchor.x;
    const dy = point.y - anchor.y;
    if (!dragged && Math.hypot(dx, dy) < 6) return;
    dragged = true;
    const scale = anchor.distance > 0 ? point.distance / anchor.distance : 1;
    handlers.move(anchor.offsetX + dx, anchor.offsetY + dy, anchor.size * scale);
  });
  function release(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (event.type !== 'pointerup') dragged = true;
    if (pointers.size) reanchor();
    else handlers.end();
  }
  target.addEventListener('pointerup', release);
  target.addEventListener('pointercancel', release);
  target.addEventListener('lostpointercapture', release);
  target.addEventListener('click', event => {
    if (event.detail === 0 || !dragged) handlers.pet();
  });
}
