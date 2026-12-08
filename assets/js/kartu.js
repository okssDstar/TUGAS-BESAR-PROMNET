// Pembuatan QR Code dinamis dan pengelolaan pengajuan cetak kartu fisik

(function () {
  const user = initMemberPage();
  if (!user) return;

  const selectVehicle = document.getElementById('selectVehicleQr');
  const qrRenderEl = document.getElementById('qrcodeRender');
  const expiredOverlay = document.getElementById('expiredOverlay');
  const qrStatusBadge = document.getElementById('qrStatusBadge');
  const qrTokenLabel = document.getElementById('qrTokenLabel');
  const timerEl = document.getElementById('qrTimer');
  const feedbackEl = document.getElementById('cetakFeedback');

  const vehicles = readCollection(STORE_KEYS.KENDARAAN).filter((k) => k.userId === user.id);
  const subs = readCollection(STORE_KEYS.LANGGANAN).filter((l) => l.userId === user.id);

  let remainingSec = 30;
  let currentNonce = Math.floor(1000 + Math.random() * 8999);

  // Isi pilihan dropdown kendaraan milik pengguna
  if (vehicles.length === 0) {
    selectVehicle.innerHTML = '<option value="">Belum ada kendaraan terdaftar</option>';
  } else {
    selectVehicle.innerHTML = vehicles.map((v) =>
      `<option value="${v.id}">${v.plat} (${v.jenis.toUpperCase()})</option>`
    ).join('');
  }

  // Memeriksa apakah kendaraan terpilih masuk dalam langganan aktif
  function cekKendaraanAktif(vehicle) {
    if (!vehicle) return false;
    return subs.some((s) => isLanggananAktif(s) && (s.daftar_id_kendaraan || []).includes(vehicle.id));
  }

  // Merender QR Code dinamis atau menampilkan overlay jika langganan belum aktif
  function renderQR() {
    const veh = vehicles.find((v) => v.id === selectVehicle.value);
    const active = cekKendaraanAktif(veh);

    document.getElementById('passPlateDisplay').textContent = veh ? veh.plat : 'BELUM ADA KENDARAAN';
    document.getElementById('passOwnerDisplay').textContent = `${user.nama} - ${user.nim_nip}`;
    document.getElementById('physPlate').textContent = veh ? veh.plat : 'PILIH KENDARAAN';
    document.getElementById('physHolder').textContent = `${user.nama} (${user.role})`;

    qrRenderEl.innerHTML = '';

    if (!veh || !active) {
      expiredOverlay.classList.add('show');
      qrStatusBadge.textContent = 'NONAKTIF';
      qrStatusBadge.className = 'badge badge-muted';
      qrTokenLabel.textContent = veh ? 'Langganan belum aktif' : 'Belum ada kendaraan';
      return;
    }

    expiredOverlay.classList.remove('show');
    qrStatusBadge.textContent = 'AKTIF';
    qrStatusBadge.className = 'badge badge-active';

    const payload = JSON.stringify({
      brand: 'SEKAREP_PARK',
      userId: user.id,
      vehicleId: veh.id,
      plat: veh.plat,
      nonce: currentNonce
    });

    if (typeof QRCode !== 'undefined') {
      new QRCode(qrRenderEl, {
        text: payload,
        width: 140,
        height: 140,
        colorDark: '#131317',
        colorLight: '#FFFFFF'
      });
    } else {
      qrRenderEl.innerHTML = `<code style="font-size: 0.75rem;">${payload}</code>`;
    }

    qrTokenLabel.textContent = `Token #${currentNonce} - Plat: ${veh.plat}`;
  }

  // Hitung mundur 30 detik untuk memperbarui token QR secara otomatis
  setInterval(() => {
    remainingSec -= 1;
    if (remainingSec <= 0) {
      remainingSec = 30;
      currentNonce = Math.floor(1000 + Math.random() * 8999);
      renderQR();
    }
    timerEl.textContent = remainingSec;
  }, 1000);

  selectVehicle.addEventListener('change', () => {
    currentNonce = Math.floor(1000 + Math.random() * 8999);
    remainingSec = 30;
    timerEl.textContent = remainingSec;
    renderQR();
  });

  const temaSelect = document.getElementById('temaKartu');
  const physPreview = document.getElementById('physicalPreview');

  // Mengubah warna pratinjau kartu fisik sesuai pilihan tema
  function applyThemeClass(tema) {
    physPreview.classList.remove('theme-navy', 'theme-blue', 'theme-slate');
    if (tema === 'Biru Kampus') {
      physPreview.classList.add('theme-blue');
    } else if (tema === 'Minimalis Gelap') {
      physPreview.classList.add('theme-slate');
    } else {
      physPreview.classList.add('theme-navy');
    }
  }

  temaSelect.addEventListener('change', () => applyThemeClass(temaSelect.value));

  function formatStatusCetak(status) {
    if (status === 'dicetak') return 'Sedang Dicetak';
    if (status === 'siap_diambil') return 'Siap Diambil';
    return 'Diajukan';
  }

  function nextStatusCetak(status) {
    if (status === 'diajukan') return 'dicetak';
    if (status === 'dicetak') return 'siap_diambil';
    return 'diajukan';
  }

  // Merender daftar pengajuan cetak kartu fisik beserta tombol Ubah Status dan Hapus
  function renderStatusCetak() {
    const cards = readCollection(STORE_KEYS.KARTU_FISIK).filter((c) => c.userId === user.id);
    const box = document.getElementById('cetakStatusBox');
    if (cards.length === 0) {
      box.innerHTML = '<p class="muted small">Belum ada pengajuan cetak kartu fisik.</p>';
      return;
    }

    const latest = cards[0];
    if ([...temaSelect.options].some((o) => o.value === latest.tema_warna)) {
      temaSelect.value = latest.tema_warna;
    }
    applyThemeClass(latest.tema_warna);

    const s2 = latest.status_cetak === 'dicetak' || latest.status_cetak === 'siap_diambil';
    const s3 = latest.status_cetak === 'siap_diambil';

    const listHTML = cards.map((c) => {
      const veh = vehicles.find((v) => v.id === c.id_kendaraan);
      return `
        <div class="list-item" style="margin-top: 0.65rem; margin-bottom: 0;">
          <div class="row-between">
            <div>
              <strong>${veh ? veh.plat : c.id_kendaraan}</strong>
              <span class="muted small">- ${c.tema_warna} (${formatRupiah(c.biaya)})</span>
            </div>
            <span class="badge ${c.status_cetak === 'siap_diambil' ? 'badge-active' : 'badge-accent'}">${formatStatusCetak(c.status_cetak)}</span>
          </div>
          <div class="row-gap" style="margin-top: 0.55rem;">
            <button type="button" class="btn btn-outline btn-sm" data-step-card="${c.id}">Ubah Status</button>
            <button type="button" class="btn btn-outline btn-sm" data-delete-card="${c.id}">Hapus</button>
          </div>
        </div>
      `;
    }).join('');

    box.innerHTML = `
      <div class="small"><strong>Status Pengajuan Terbaru:</strong> ${formatStatusCetak(latest.status_cetak)}</div>
      <div class="stepper">
        <span class="step-pill done">1. Diajukan</span>
        <span class="step-pill ${s2 ? 'done' : ''}">2. Sedang Dicetak</span>
        <span class="step-pill ${s3 ? 'done' : ''}">3. Siap Diambil (${latest.lokasi_ambil})</span>
      </div>
      ${listHTML}
    `;

    box.querySelectorAll('[data-step-card]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const allCards = readCollection(STORE_KEYS.KARTU_FISIK).map((c) =>
          c.id === btn.dataset.stepCard ? { ...c, status_cetak: nextStatusCetak(c.status_cetak) } : c
        );
        writeCollection(STORE_KEYS.KARTU_FISIK, allCards);
        renderStatusCetak();
      });
    });

    box.querySelectorAll('[data-delete-card]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const allCards = readCollection(STORE_KEYS.KARTU_FISIK).filter((c) => c.id !== btn.dataset.deleteCard);
        writeCollection(STORE_KEYS.KARTU_FISIK, allCards);
        feedbackEl.textContent = 'Pengajuan kartu fisik berhasil dihapus.';
        feedbackEl.classList.add('show');
        renderStatusCetak();
      });
    });
  }

  // Simpan pengajuan cetak kartu fisik baru ke localStorage
  document.getElementById('btnAjukanCetak').addEventListener('click', () => {
    const veh = vehicles.find((v) => v.id === selectVehicle.value);
    if (!veh) {
      feedbackEl.textContent = 'Daftarkan dan pilih kendaraan terlebih dahulu sebelum mengajukan cetak kartu.';
      feedbackEl.classList.add('show');
      return;
    }

    const allCards = readCollection(STORE_KEYS.KARTU_FISIK);
    allCards.unshift({
      id: 'KRT-' + Date.now().toString().slice(-6),
      userId: user.id,
      id_kendaraan: veh.id,
      tema_warna: temaSelect.value,
      biaya: TARIF.CETAK_KARTU,
      status_cetak: 'diajukan',
      tgl_ajukan: formatTanggalISO(0),
      lokasi_ambil: 'Pos Layanan Utama'
    });
    writeCollection(STORE_KEYS.KARTU_FISIK, allCards);

    feedbackEl.textContent = `Pengajuan cetak kartu fisik untuk ${veh.plat} (Rp20.000) berhasil dicatat.`;
    feedbackEl.classList.add('show');
    renderStatusCetak();
  });

  renderQR();
  renderStatusCetak();
})();
