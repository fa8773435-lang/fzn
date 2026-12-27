// Migrasi data dari nama aplikasi lama, supaya catatan pengguna tidak hilang.
try {
  for (const k of ["extra", "rm", "token", "user", "rev"]) {
    const old = localStorage.getItem("tempa_" + k);
    if (old === null) continue;
    if (localStorage.getItem("upfzn_" + k) === null) localStorage.setItem("upfzn_" + k, old);
    localStorage.removeItem("tempa_" + k);
  }
} catch (e) {}
// Warna bilah browser mengikuti tombol ganti tema.
new MutationObserver(() => {
  const t = document.documentElement.dataset.theme;
  if (t) document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.content = t === "dark" ? "#141a19" : "#f5f6f5"; });
}).observe(document.documentElement, { attributeFilter: ["data-theme"] });
