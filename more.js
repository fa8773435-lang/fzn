(() => {
"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const card = (t, b) => `<div class="card"><h2>${t}</h2>${b}</div>`;
const btn = (a, t, c = "") => `<button type="button" class="${c}" data-y="${a}">${t}</button>`;
$("#t1").insertAdjacentHTML("afterbegin", card("Prioritas utama", '<p id="prio"></p>'));
$("#t3").insertAdjacentHTML("afterbegin", card("Coach AI dan simulator", '<p class="sub">Tulisanmu di kotak ini dikirim ke layanan AI. Simulator: jelaskan situasinya dulu, ketik SELESAI untuk umpan balik.</p><select id="md" aria-label="Mode"><option value="coach">Coach</option><option value="sim">Simulator obrolan sulit</option></select><div id="chat" aria-live="polite"></div><textarea id="cmsg" maxlength="2000" aria-label="Pesan"></textarea>' + btn("ask", "Kirim") + btn("new", "Obrolan baru", "alt")));
$("#t5").insertAdjacentHTML("beforeend", card("Lemari gaya dan foto progres", '<p class="sub">Foto hanya tersimpan di perangkat ini.</p><select id="kind" aria-label="Jenis"><option value="baju">Pakaian</option><option value="progres">Foto progres</option></select><input id="lbl" placeholder="Keterangan, mis. kemeja biru" maxlength="60" aria-label="Keterangan"><input id="ph" type="file" accept="image/*" aria-label="Pilih foto"><div id="gal"></div>'));
$("#t4").insertAdjacentHTML("beforeend", card("Akun dan sinkron", '<img class="login-logo" src="icons/upfzn-192.png" alt="" width="56" height="56"><p class="sub">Masuk ke akun UpFzn untuk menyinkronkan data.</p><input id="un" placeholder="Nama akun" autocomplete="username" aria-label="Nama akun"><input id="pw" type="password" placeholder="Sandi (min. 8)" autocomplete="current-password" aria-label="Sandi"><input id="rc" type="password" placeholder="Kode akses (untuk daftar)" aria-label="Kode akses">' + btn("in", "Masuk") + btn("reg", "Daftar", "alt") + btn("up", "Kirim ke server", "alt") + btn("down", "Ambil dari server", "alt") + btn("out", "Keluar", "alt") + '<p id="as" role="status"></p>'));

const get = k => localStorage.getItem(k), set = (k, v) => localStorage.setItem(k, v);
async function api(path, body) {
  const r = await fetch("api/" + path, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", Authorization: get("upfzn_token") || "" }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || "Server tidak bisa dihubungi."), { status: r.status });
  return j;
}
const say = t => { $("#as").textContent = t; };
async function login(register) {
  const name = $("#un").value.trim().toLowerCase();
  const { token } = await api("login", { name, pass: $("#pw").value, code: $("#rc").value, register });
  if (get("upfzn_user") !== name) localStorage.removeItem("upfzn_rev");
  set("upfzn_token", token); set("upfzn_user", name); $("#pw").value = ""; say("Masuk sebagai " + name);
}
let chat = [];
const draw = () => { $("#chat").innerHTML = chat.map(m => `<p><b>${m.role === "user" ? "Kamu" : "AI"}:</b> ${esc(m.content)}</p>`).join(""); };
const act = {
  in: () => login(false), reg: () => login(true),
  async out() { await api("logout", {}).catch(() => {}); localStorage.removeItem("upfzn_token"); say("Sudah keluar."); },
  async up(force) {
    const data = { main: get("upgradediri") || "{}", extra: get("upfzn_extra") || "{}" };
    try { const { rev } = await api("sync", { data, rev: +get("upfzn_rev") || 0, force: force === true }); set("upfzn_rev", rev); say("Data terkirim."); }
    catch (e) { if (e.status === 409 && confirm("Data di server lebih baru. Timpa dengan data perangkat ini?")) return act.up(true); throw e; }
  },
  async down() {
    const { rev, data } = await api("sync");
    if (!data) return say("Belum ada data di server.");
    if (!confirm("Ganti data di perangkat ini dengan data server?")) return;
    set("upgradediri", data.main); set("upfzn_extra", data.extra); set("upfzn_rev", rev); location.reload();
  },
  async ask() {
    const t = $("#cmsg").value.trim(); if (!t) return;
    chat.push({ role: "user", content: t }); draw();
    try { const { text } = await api("coach", { mode: $("#md").value, messages: chat }); chat.push({ role: "assistant", content: text }); $("#cmsg").value = ""; }
    catch (e) { chat.pop(); chat.push({ role: "assistant", content: e.message }); draw(); chat.pop(); return; }
    draw();
  },
  new() { chat = []; draw(); }
};
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-y]"); if (!b) return;
  b.disabled = true;
  try { b.dataset.y === "del" ? confirm("Hapus foto ini?") && await photos("readwrite", s => s.delete(+b.dataset.id)).then(gallery) : await act[b.dataset.y](); }
  catch (err) { say(err.message); }
  b.disabled = false;
});
const openDb = (name, ver) => new Promise((ok, no) => {
  const o = indexedDB.open(name, ver);
  o.onupgradeneeded = () => ver ? o.result.createObjectStore("p", { keyPath: "id" }) : o.transaction.abort(); // tanpa versi: jangan buat database lama
  o.onsuccess = () => ok(o.result); o.onerror = e => { e.preventDefault(); no(o.error); };
});
// Pindahkan foto dari database lama; database lama dihapus hanya setelah salinan berhasil.
const migrated = (async () => {
  const old = await openDb("tempa").catch(() => null);
  if (!old) return;
  const all = await new Promise((ok, no) => { const q = old.transaction("p").objectStore("p").getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  old.close();
  const db = await openDb("upfzn", 1);
  await new Promise((ok, no) => { const t = db.transaction("p", "readwrite"); all.forEach(x => t.objectStore("p").put(x)); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
  db.close(); indexedDB.deleteDatabase("tempa");
})().catch(() => {});
const photos = (mode, fn) => migrated.then(() => new Promise((ok, no) => {
  const o = indexedDB.open("upfzn", 1);
  o.onupgradeneeded = () => o.result.createObjectStore("p", { keyPath: "id" });
  o.onerror = () => no(o.error);
  o.onsuccess = () => { const t = o.result.transaction("p", mode), q = fn(t.objectStore("p")); t.oncomplete = () => { o.result.close(); ok(q.result); }; t.onerror = () => no(t.error); };
}));
async function gallery() {
  try { $("#gal").innerHTML = (await photos("readonly", s => s.getAll())).reverse().map(p => `<figure><img src="${p.img}" alt="${esc(p.label)}"><figcaption>${esc(p.kind)}: ${esc(p.label)} (${p.d}) ${`<button type="button" class="alt sm" data-y="del" data-id="${p.id}">Hapus</button>`}</figcaption></figure>`).join(""); } catch (e) {}
}
$("#ph").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const bm = await createImageBitmap(f), k = Math.min(1, 800 / Math.max(bm.width, bm.height)), c = document.createElement("canvas");
    c.width = bm.width * k; c.height = bm.height * k; c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height);
    await photos("readwrite", s => s.put({ id: Date.now(), kind: $("#kind").value, label: $("#lbl").value, d: new Date().toLocaleDateString("id-ID"), img: c.toDataURL("image/jpeg", .8) }));
    $("#lbl").value = e.target.value = ""; gallery();
  } catch (err) { alert("Foto tidak bisa disimpan."); }
});
function prio() {
  const b = $('#habits .hb[aria-pressed="false"] b');
  $("#prio").textContent = b ? b.textContent : "Semua komitmen hari ini selesai.";
}
new MutationObserver(prio).observe($("#habits"), { childList: true });
$("#reset").addEventListener("click", e => { if (!e.target.dataset.s) return;
  if (get("upfzn_token")) api("logout", {}).catch(() => {});
  ["upfzn_token", "upfzn_user", "upfzn_rev", "upfzn_rm"].forEach(k => localStorage.removeItem(k));
  indexedDB.deleteDatabase("upfzn"); gallery();
  chat = []; draw(); say(""); $("#un").value = "";
}, true);
if (get("upfzn_user")) { $("#un").value = get("upfzn_user"); if (get("upfzn_token")) say("Masuk sebagai " + get("upfzn_user")); }
prio(); gallery();
document.querySelectorAll("#tabs button").forEach(b => {
  const t = b.textContent.trim(), i = t.indexOf(" ");
  b.innerHTML = t === "Latihan" ? "<i>💪</i>Latihan" : "<i>" + t.slice(0, i) + "</i>" + t.slice(i + 1);
});
fetch("api/key").then(r => r.ok ? r.json() : Promise.reject()).then(j => { if (!j.key) throw 0; }).catch(() => {
  ["#ps", "#as", "#chat"].forEach(s => {
    const c = $(s).closest(".card");
    c.querySelectorAll("input,textarea,select,button").forEach(x => x.disabled = true);
    c.insertAdjacentHTML("afterbegin", '<p class="sub"><b>Tidak tersedia:</b> fitur ini perlu server UpFzn (GitHub Pages tidak bisa) dan koneksi internet.</p>');
  });
});
})();
