// Pengelolaan tagihan paket langganan, modal checkout QRIS/VA, dan hapus riwayat transaksi

(function () {
  const user = initMemberPage();
  if (!user) return;

  const modal = document.getElementById('checkoutModal');
  const durasiSelect = document.getElementById('durasiSelect');
  const metodeSelect = document.getElementById('metodeSelect');
  const paymentCodeBox = document.getElementById('paymentCodeBox');
  const feedbackEl = document.getElementById('paymentFeedback');
  let pendingCheckout = null;

  // Menampilkan pesan status pembayaran di bagian atas halaman
  function showFeedback(message) {
    feedbackEl.textContent = message;
    feedbackEl.classList.add('show');
  }

  // Menghitung total nominal berdasarkan tarif dasar dan pilihan durasi (6 atau 12 bulan)
  function hitungTotalBayar(baseNominal, bulan) {
    return baseNominal * (Number(bulan) === 12 ? 2 : 1);
  }

  // Memperbarui pratinjau nominal dan kode bayar QRIS/VA di dalam modal
  function updatePaymentCodePreview() {
    if (!pendingCheckout) return;
    const bulan = Number(durasiSelect.value);
    const metode = metodeSelect.value;
    const total = hitungTotalBayar(pendingCheckout.baseNominal, bulan);
    const cleanId = (user.nim_nip || user.id).replace(/\D/g, '').slice(0, 8) || '0000';
    const kode = metode === 'QRIS'
      ? 'QRIS-SEKAREP-' + pendingCheckout.vehicleIds.join('').replace(/\D/g, '').slice(-4).padStart(4, '0')
      : 'VA-8808-' + cleanId;

    paymentCodeBox.innerHTML = `
      <div>Metode: <strong>${metode}</strong> - Durasi: <strong>${bulan} Bulan</strong></div>
      <div style="font-size: 1.15rem; font-weight: 700; margin: 0.3rem 0;">${formatRupiah(total)}</div>
      <code style="color: var(--blue-dark);">${kode}</code>
    `;
  }

  // Membuka modal checkout untuk paket motor atau mobil yang dipilih
  function openCheckout(payload) {
    pendingCheckout = payload;
    durasiSelect.value = '6';
    metodeSelect.value = 'QRIS';
    document.getElementById('modalSummary').innerHTML = `
      <div><strong>${payload.label}</strong></div>
      <div class="muted small">Kendaraan: ${payload.platList.join(', ')}</div>
    `;
    updatePaymentCodePreview();
    modal.classList.add('open');
  }

  document.getElementById('closeModalBtn').addEventListener('click', () => modal.classList.remove('open'));
  durasiSelect.addEventListener('change', updatePaymentCodePreview);
  metodeSelect.addEventListener('change', updatePaymentCodePreview);

  // Menyimpan hasil transaksi (berhasil atau gagal) dan memperbarui status aktif kendaraan
  function selesaikanTransaksi(sukses) {
    if (!pendingCheckout) return;
    const bulan = Number(durasiSelect.value);
    const metode = metodeSelect.value;
    const total = hitungTotalBayar(pendingCheckout.baseNominal, bulan);

    const allSub = readCollection(STORE_KEYS.LANGGANAN);
    const allVeh = readCollection(STORE_KEYS.KENDARAAN);

    if (sukses) {
      const filteredSub = allSub.filter((s) => !(s.userId === user.id && s.id === pendingCheckout.existingId));
      filteredSub.unshift({
        id: 'LNG-' + Date.now().toString().slice(-6),
        userId: user.id,
        tipe: pendingCheckout.tipe,
        label: pendingCheckout.label,
        daftar_id_kendaraan: pendingCheckout.vehicleIds,
        durasi_bulan: bulan,
        nominal: total,
        tgl_mulai: formatTanggalISO(0),
        tgl_berakhir: formatTanggalISO(bulan * 30),
        status: 'aktif',
        metode_bayar: metode
      });
      writeCollection(STORE_KEYS.LANGGANAN, filteredSub);

      const updatedVeh = allVeh.map((v) =>
        pendingCheckout.vehicleIds.includes(v.id) ? { ...v, status: 'aktif' } : v
      );
      writeCollection(STORE_KEYS.KENDARAAN, updatedVeh);
      showFeedback('Pembayaran berhasil. Langganan dan QR Kartu Digital telah aktif.');
    } else {
      allSub.unshift({
        id: 'LNG-' + Date.now().toString().slice(-6),
        userId: user.id,
        tipe: pendingCheckout.tipe,
        label: pendingCheckout.label,
        daftar_id_kendaraan: pendingCheckout.vehicleIds,
        durasi_bulan: bulan,
        nominal: total,
        tgl_mulai: formatTanggalISO(0),
        tgl_berakhir: formatTanggalISO(0),
        status: 'habis',
        metode_bayar: metode + ' (Gagal)'
      });
      writeCollection(STORE_KEYS.LANGGANAN, allSub);
      showFeedback('Transaksi ditandai gagal. Anda dapat mengulang pembayaran kapan saja.');
    }

    pendingCheckout = null;
    modal.classList.remove('open');
    renderLangganan();
  }

  document.getElementById('confirmPayBtn').addEventListener('click', () => selesaikanTransaksi(true));
  document.getElementById('expirePayBtn').addEventListener('click', () => selesaikanTransaksi(false));

  // Menyelaraskan status aktif/nonaktif kendaraan setelah ada riwayat langganan yang dihapus
  function syncVehicleStatusFromSubs() {
    const allSubs = readCollection(STORE_KEYS.LANGGANAN);
    const allVeh = readCollection(STORE_KEYS.KENDARAAN);
    const activeVehIds = new Set();

    allSubs.forEach((s) => {
      if (isLanggananAktif(s)) {
        (s.daftar_id_kendaraan || []).forEach((id) => activeVehIds.add(id));
      }
    });

    const synced = allVeh.map((v) =>
      v.userId === user.id ? { ...v, status: activeVehIds.has(v.id) ? 'aktif' : 'nonaktif' } : v
    );
    writeCollection(STORE_KEYS.KENDARAAN, synced);
  }

  // Merender daftar tagihan kendaraan dan tabel riwayat langganan
  function renderLangganan() {
    const vehicles = readCollection(STORE_KEYS.KENDARAAN).filter((k) => k.userId === user.id);
    const subs = readCollection(STORE_KEYS.LANGGANAN).filter((l) => l.userId === user.id);

    const motors = vehicles.filter((v) => v.jenis === 'motor');
    const mobils = vehicles.filter((v) => v.jenis === 'mobil');
    const billingEl = document.getElementById('billingItems');

    let cardsHTML = '';

    // Tagihan paket sepeda motor (bundle hingga 2 unit)
    if (motors.length > 0) {
      const existingMotorSub = subs.find((s) => s.tipe === 'motor_bundle' && isLanggananAktif(s));
      const sisa = existingMotorSub ? hitungSisaHari(existingMotorSub.tgl_berakhir) : null;
      cardsHTML += `
        <div class="list-item">
          <div class="row-between">
            <strong>Paket Sepeda Motor (Bundle ${motors.length}/2 Unit)</strong>
            <span class="badge ${existingMotorSub ? 'badge-active' : 'badge-accent'}">
              ${existingMotorSub ? 'Aktif (' + sisa + ' hr)' : 'Belum Aktif'}
            </span>
          </div>
          <div class="muted small" style="margin: 0.4rem 0 0.7rem;">
            Plat: ${motors.map((m) => m.plat).join(', ')} - Tarif: ${formatRupiah(TARIF.MOTOR_PAKET)} / periode
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btnBayarMotor">
            ${existingMotorSub ? 'Perpanjang Paket Motor' : 'Bayar Paket Motor'}
          </button>
        </div>
      `;
    }

    // Tagihan terpisah untuk masing-masing unit mobil
    mobils.forEach((m) => {
      const existingCarSub = subs.find(
        (s) => s.tipe === 'mobil_unit' && (s.daftar_id_kendaraan || []).includes(m.id) && isLanggananAktif(s)
      );
      const sisa = existingCarSub ? hitungSisaHari(existingCarSub.tgl_berakhir) : null;
      cardsHTML += `
        <div class="list-item">
          <div class="row-between">
            <strong>Paket Mobil - ${m.plat}</strong>
            <span class="badge ${existingCarSub ? 'badge-active' : 'badge-muted'}">
              ${existingCarSub ? 'Aktif (' + sisa + ' hr)' : 'Belum Aktif'}
            </span>
          </div>
          <div class="muted small" style="margin: 0.4rem 0 0.7rem;">
            ${m.merk_warna} - Tarif: ${formatRupiah(TARIF.MOBIL_UNIT)} / unit / periode
          </div>
          <button type="button" class="btn btn-primary btn-sm btn-bayar-mobil" data-vid="${m.id}">
            ${existingCarSub ? 'Perpanjang Mobil Ini' : 'Bayar Mobil Ini'}
          </button>
        </div>
      `;
    });

    if (!cardsHTML) {
      cardsHTML = '<p class="muted small">Belum ada kendaraan terdaftar. Silakan tambah kendaraan terlebih dahulu di menu <a href="kendaraan.html" style="color: var(--blue-dark); text-decoration: underline;">Kendaraan Saya</a>.</p>';
    }

    billingEl.innerHTML = cardsHTML;

    const btnMotor = document.getElementById('btnBayarMotor');
    if (btnMotor) {
      btnMotor.addEventListener('click', () => {
        const existing = subs.find((s) => s.tipe === 'motor_bundle' && isLanggananAktif(s));
        openCheckout({
          tipe: 'motor_bundle',
          label: 'Paket Sepeda Motor (Maks. 2 Unit)',
          baseNominal: TARIF.MOTOR_PAKET,
          vehicleIds: motors.map((m) => m.id),
          platList: motors.map((m) => m.plat),
          existingId: existing ? existing.id : null
        });
      });
    }

    billingEl.querySelectorAll('.btn-bayar-mobil').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vid = btn.dataset.vid;
        const car = mobils.find((c) => c.id === vid);
        const existing = subs.find(
          (s) => s.tipe === 'mobil_unit' && (s.daftar_id_kendaraan || []).includes(vid) && isLanggananAktif(s)
        );
        openCheckout({
          tipe: 'mobil_unit',
          label: `Paket Mobil - ${car.plat}`,
          baseNominal: TARIF.MOBIL_UNIT,
          vehicleIds: [car.id],
          platList: [car.plat],
          existingId: existing ? existing.id : null
        });
      });
    });

    // Render tabel riwayat transaksi beserta tombol Hapus tiap baris
    const tbody = document.getElementById('subHistoryBody');
    if (subs.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="muted" style="text-align: center;">Belum ada riwayat transaksi.</td></tr>';
    } else {
      tbody.innerHTML = subs.map((s) => {
        const aktif = isLanggananAktif(s);
        const badge = aktif
          ? '<span class="badge badge-active">Aktif</span>'
          : '<span class="badge badge-muted">Habis</span>';
        return `<tr>
          <td>
            <strong>${s.label}</strong>
            <div class="muted small">${formatRupiah(s.nominal)} - ${s.metode_bayar}</div>
          </td>
          <td>${s.tgl_berakhir}</td>
          <td>${badge}</td>
          <td><button type="button" class="btn btn-outline btn-sm" data-delete-sub="${s.id}">Hapus</button></td>
        </tr>`;
      }).join('');

      tbody.querySelectorAll('[data-delete-sub]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const updatedSubs = readCollection(STORE_KEYS.LANGGANAN).filter((s) => s.id !== btn.dataset.deleteSub);
          writeCollection(STORE_KEYS.LANGGANAN, updatedSubs);
          syncVehicleStatusFromSubs();
          showFeedback('Riwayat transaksi berhasil dihapus.');
          renderLangganan();
        });
      });
    }
  }

  renderLangganan();
})();
