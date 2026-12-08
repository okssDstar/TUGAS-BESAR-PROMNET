// Menjaga agar semua halaman selalu tampil di dalam shell utama (URL domain tetap bersih)
(function () {
  if (window.self === window.top) {
    try {
      var pathName = window.location.pathname.split('/').pop() || 'landing.html';
      if (pathName && pathName !== 'index.html') {
        sessionStorage.setItem('sekarep_active_page', pathName);
        var target = window.location.protocol === 'file:' ? 'index.html' : './';
        window.location.replace(target);
      }
    } catch (e) {
      // Abaikan jika sessionStorage tidak tersedia
    }
  }
})();
