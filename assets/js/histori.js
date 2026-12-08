// Filter riwayat keluar-masuk kendaraan berdasarkan plat dan tanggal serta hapus baris log

(function () {
  const user = initMemberPage();
  if (!user) return;

  const filterPlat = document.getElementById('filterPlat');
  const filterTanggal = document.getElementById('filterTanggal');
  const tbody = document.getElementById('historiTableBody');

  // Isi opsi dropdown filter berdasarkan kendaraan milik pengguna
  const myVehicles = readCollection(STORE_KEYS.KENDARAAN).filter((k) => k.userId === user.id);
  myVehicles.forEach((v) => {
    const opt = document.createElement('option');
    opt.value = v.plat;
    opt.textContent = `${v.plat} (${v.jenis})`;
    filterPlat.appendChild(opt);
  });

  // Merender tabel histori parkir sesuai filter plat dan tanggal
  function renderHistori() {
    const platVal = filterPlat.value;
    const tglVal = filterTanggal.value;

    const rows = readCollection(STORE_KEYS.HISTORI).filter((h) => {
      if (h.userId !== user.id) return false;
      if (platVal !== 'semua' && h.plat !== platVal) return false;
      if (tglVal && !String(h.waktu_masuk || '').startsWith(tglVal)) return false;
      return true;
    });

    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="muted" style="text-align: center;">Belum ada riwayat parkir.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map((h) => {
      const badge = h.status_sesi === 'di_dalam'
        ? '<span class="badge badge-active">Di Dalam Kampus</span>'
        : '<span class="badge badge-muted">Selesai</span>';
      return `
        <tr>
          <td>${h.waktu_masuk}</td>
          <td>${h.waktu_keluar || '-'}</td>
          <td><strong>${h.plat}</strong></td>
          <td>${h.gerbang}</td>
          <td>${h.durasi || '-'}</td>
          <td>${badge}</td>
          <td><button type="button" class="btn btn-outline btn-sm" data-delete-log="${h.id}">Hapus</button></td>
        </tr>
      `;
    }).join('');

    // Hapus satu baris catatan histori tertentu
    tbody.querySelectorAll('[data-delete-log]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const updated = readCollection(STORE_KEYS.HISTORI).filter((h) => h.id !== btn.dataset.deleteLog);
        writeCollection(STORE_KEYS.HISTORI, updated);
        renderHistori();
      });
    });
  }

  filterPlat.addEventListener('change', renderHistori);
  filterTanggal.addEventListener('change', renderHistori);
  renderHistori();
})();
