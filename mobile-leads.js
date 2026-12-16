// 登录版 DM 手机看板。独立打开不请求人员，不保存到离线缓存或生产快照。
window.startMobileLeads = function (shiftStamp) {
  if (window === parent) return () => {};
  const origins = ["https://dm111-e8a7d.web.app", "https://dm111-e8a7d.firebaseapp.com"];
  const key = s => String(s || "").toLowerCase().replace(/c-shft/g, "cshaft").replace(/[^a-z0-9\u0e00-\u0e7f]+/g, "");
  const slots = () => document.querySelectorAll(".line-card[data-line], .hc-card[data-line], .ld-hero[data-line], [data-lead-line]");
  const line = card => key(card.dataset.line || card.dataset.leadLine);
  const displayed = new WeakMap();
  let rows = new Map(), stamp = "", expires = 0, lastKeys = "", lastPoll = 0, queued = false;

  function paint() {
    for (const card of slots()) {
      const row = rows.get(line(card));
      const old = card.querySelector(".dm-lead");
      if (displayed.get(card) === row && !!old === !!row?.name) continue;
      old?.remove();
      displayed.set(card, row);
      if (!row?.name) continue;
      const bar = document.createElement("div");
      bar.className = "dm-lead";
      const face = document.createElement("span"), name = document.createElement("span");
      face.className = "dm-face";
      face.textContent = Array.from(row.name)[0];
      if (/^data:image\/(jpeg|png|webp);base64,/.test(row.photo) ||
          /^https:\/\/dm111-e8a7d\.(web\.app|firebaseapp\.com)\/avatars\/[hz]\d{2}\.png$/.test(row.photo)) {
        const img = new Image();
        img.alt = "";
        img.onerror = () => img.remove();
        img.src = row.photo;
        face.append(img);
      }
      name.className = "dm-person";
      name.textContent = row.name;
      bar.append(face, name);
      const rank = row.rank;
      if (rank && rank.total >= 2 && rank.place > 0 && rank.place <= rank.total) {
        const place = document.createElement("span");
        place.className = "dm-place";
        place.dataset.place = rank.place;
        place.textContent = "#" + rank.place + "/" + rank.total;
        bar.append(place);
      }
      bar.title = row.name + (rank ? " · " + rank.label + " #" + rank.place + "/" + rank.total : "");
      if (card.classList.contains("ld-hero")) card.prepend(bar);
      else card.firstElementChild.after(bar);
    }
  }
  function clear() {
    rows.clear();
    expires = 0;
    stamp = "";
    paint();
  }
  function sync() {
    queued = false;
    const now = Date.now(), current = shiftStamp();
    if (stamp && (current !== stamp || now >= expires)) clear();
    if (document.hidden) return;
    paint();
    const keys = [...new Set(Array.from(slots(), line))].filter(Boolean).sort();
    const signature = current + "|" + keys.join(",");
    const due = now - lastPoll >= 60000;
    if (!keys.length || (!due && signature === lastKeys)) return;
    if (due || !lastKeys.startsWith(current + "|")) lastPoll = now;
    lastKeys = signature;
    const request = { type: "dm:leads:request", keys, stamp: current };
    const origin = location.ancestorOrigins?.[0];
    for (const target of origins) if (!origin || target === origin) parent.postMessage(request, target);
  }
  window.addEventListener("message", e => {
    if (e.source !== parent || !origins.includes(e.origin) || e.data?.type !== "dm:leads") return;
    const data = e.data;
    if (data.date + "/" + data.shift !== shiftStamp() || !Array.isArray(data.rows)) return clear();
    stamp = data.date + "/" + data.shift;
    expires = Date.now() + 75000;
    rows = new Map(data.rows.map(row => [key(row.key), row]));
    paint();
  });
  setInterval(() => {
    if ((stamp && (shiftStamp() !== stamp || Date.now() >= expires)) ||
        (!document.hidden && Date.now() - lastPoll >= 60000)) sync();
  }, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
  window.addEventListener("pagehide", () => { clear(); lastKeys = ""; });
  window.addEventListener("pageshow", sync);
  return () => {
    if (queued) return;
    queued = true;
    queueMicrotask(sync);
  };
};
