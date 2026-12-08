// Pengajuan tiket Customer Service (CS), ubah status tiket, dan hapus tiket

(function () {
  const user = initMemberPage();
  if (!user) return;

  const tbody = document.getElementById('ticketTableBody');
  const feedbackEl = document.getElementById('csFeedback');
  const descInput = document.getElementById('csDeskripsi');
  const errEl = document.getElementById('csError');

  // Mengubah status tiket secara berurutan: Menunggu -> Diproses -> Selesai
  function nextStatusTiket(status) {
    if (status === 'Menunggu') return 'Diproses';
    if (status === 'Diproses') return 'Selesai';
    return 'Menunggu';
  }

  // Merender tabel daftar tiket bantuan milik pengguna aktif
  function renderTickets() {
    const tickets = readCollection(STORE_KEYS.TIKET_CS).filter((t) => t.userId === user.id);
    if (tickets.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="muted" style="text-align: center;">Belum ada tiket bantuan.</td></tr>';
      return;
    }

    tbody.innerHTML = tickets.map((t) => {
      const badgeClass = t.status_tiket === 'Selesai'
        ? 'badge-active'
        : t.status_tiket === 'Diproses'
        ? 'badge-accent'
        : 'badge-muted';

      return `
        <tr>
          <td>
            <strong>${t.id} - ${t.kategori}</strong>
            <div class="muted small">${t.plat_terkait ? 'Plat: ' + t.plat_terkait + ' - ' : ''}${t.deskripsi}</div>
          </td>
          <td>${t.tanggal}</td>
          <td><span class="badge ${badgeClass}">${t.status_tiket}</span></td>
          <td>
            <div class="row-gap">
              <button type="button" class="btn btn-outline btn-sm" data-step-ticket="${t.id}">Ubah Status</button>
              <button type="button" class="btn btn-outline btn-sm" data-delete-ticket="${t.id}">Hapus</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    // Pasang aksi ubah status tiket
    tbody.querySelectorAll('[data-step-ticket]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const updated = readCollection(STORE_KEYS.TIKET_CS).map((t) =>
          t.id === btn.dataset.stepTicket ? { ...t, status_tiket: nextStatusTiket(t.status_tiket) } : t
        );
        writeCollection(STORE_KEYS.TIKET_CS, updated);
        renderTickets();
      });
    });

    // Pasang aksi hapus tiket tertentu
    tbody.querySelectorAll('[data-delete-ticket]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const updated = readCollection(STORE_KEYS.TIKET_CS).filter((t) => t.id !== btn.dataset.deleteTicket);
        writeCollection(STORE_KEYS.TIKET_CS, updated);
        feedbackEl.textContent = 'Tiket bantuan berhasil dihapus.';
        feedbackEl.classList.add('show');
        renderTickets();
      });
    });
  }

  // Validasi dan pengiriman tiket baru dari form CS
  document.getElementById('csForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const kategori = document.getElementById('csKategori').value;
    const platTerkait = document.getElementById('csPlat').value.trim().toUpperCase();
    const deskripsi = descInput.value.trim();

    errEl.textContent = '';
    descInput.classList.remove('is-error');

    if (!deskripsi) {
      errEl.textContent = 'Deskripsi kendala wajib diisi.';
      descInput.classList.add('is-error');
      return;
    }

    const tickets = readCollection(STORE_KEYS.TIKET_CS);
    tickets.unshift({
      id: 'TKT-' + Date.now().toString().slice(-6),
      userId: user.id,
      kategori,
      plat_terkait: platTerkait,
      deskripsi,
      status_tiket: 'Menunggu',
      tanggal: formatTanggalISO(0)
    });
    writeCollection(STORE_KEYS.TIKET_CS, tickets);

    e.target.reset();
    feedbackEl.textContent = 'Tiket bantuan berhasil dikirim dengan status Menunggu.';
    feedbackEl.classList.add('show');
    renderTickets();
  });

  renderTickets();
})();
