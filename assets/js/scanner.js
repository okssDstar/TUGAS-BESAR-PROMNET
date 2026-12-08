// Logika pemindai QR/plat petugas, aturan anti-passback motor, dan pencatatan histori

(function () {
  // Pastikan hanya petugas yang sudah login yang bisa mengakses halaman scanner
  const petugas = requirePetugasAuth();
  if (!petugas) return;

  // Tampilkan identitas petugas aktif dan pasang posisi default gerbangnya
  document.getElementById('ptgNameBadge').textContent = `Petugas: ${petugas.nama}`;
  document.getElementById('ptgLogoutBtn').addEventListener('click', logoutPetugas);

  const gateSelect = document.getElementById('gateSelect');
  if (petugas.pos) {
    gateSelect.value = petugas.pos;
  }

  const arahSelect = document.getElementById('arahSelect');
  const resultPanel = document.getElementById('resultPanel');
  const resultTitle = document.getElementById('resultStatusTitle');
  const resultPlate = document.getElementById('resultPlate');
  const resultReason = document.getElementById('resultReason');
  const scanLogBody = document.getElementById('scanLogBody');

  // Daftar sementara 10 log pemindaian terakhir pada sesi ini
  const recentLogs = [];

  // Reset seluruh data pengguna/transaksi tanpa menghapus sesi atau akun tetap petugas
  bindResetControl(
    document.getElementById('scanResetBtn'),
    document.getElementById('scanResetConfirm'),
    document.getElementById('scanResetYes'),
    document.getElementById('scanResetNo'),
    () => {
      recentLogs.length = 0;
      resultPanel.classList.remove('status-ok', 'status-err');
      resultTitle.textContent = 'DATA DIRESET';
      resultPlate.textContent = '--- ---';
      resultReason.textContent = 'Data pengguna dan transaksi berhasil dikosongkan. Akun petugas tetap aktif.';
      renderRecentLogs();
    }
  );

  // Menambahkan catatan scan ke urutan paling atas dan membatasi maksimal 10 baris
  function pushRecentLog(gerbang, plat, arah, ok, pesan) {
    const waktu = new Date().toTimeString().split(' ')[0];
    recentLogs.unshift({ waktu, gerbang, plat, arah, ok, pesan });
    if (recentLogs.length > 10) recentLogs.pop();
    renderRecentLogs();
  }

  // Merender tabel log pemindaian terakhir atau tampilan kosong jika belum ada scan
  function renderRecentLogs() {
    if (recentLogs.length === 0) {
      scanLogBody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--text-muted);">Belum ada scan pada sesi ini.</td></tr>';
      return;
    }
    scanLogBody.innerHTML = recentLogs.map((r) => `
      <tr>
        <td>${r.waktu}</td>
        <td>${r.gerbang}</td>
        <td><strong>${r.plat}</strong></td>
        <td>${r.arah}</td>
        <td class="${r.ok ? 'log-ok' : 'log-err'}">
          ${r.ok ? 'DITERIMA' : 'DITOLAK'} - ${r.pesan}
        </td>
      </tr>
    `).join('');
  }

  // Mengubah tampilan panel hasil menjadi hijau (diterima) atau merah (ditolak)
  function showResult(ok, plat, pesan) {
    resultPanel.classList.remove('status-ok', 'status-err');
    resultPanel.classList.add(ok ? 'status-ok' : 'status-err');
    resultTitle.textContent = ok ? 'AKSES DITERIMA' : 'AKSES DITOLAK';
    resultPlate.textContent = plat || '--- ---';
    resultReason.textContent = pesan;
  }

  // Memvalidasi nomor plat atau JSON payload QR terhadap data localStorage
  function prosesValidasiPlat(rawInput) {
    const gerbang = gateSelect.value;
    let platTarget = (rawInput || '').trim().toUpperCase().replace(/\s+/g, ' ');

    // Jika input berupa payload JSON dari QR Code, ambil properti plat-nya
    if (platTarget.startsWith('{')) {
      try {
        const parsed = JSON.parse(platTarget);
        if (parsed.plat) platTarget = String(parsed.plat).trim().toUpperCase().replace(/\s+/g, ' ');
      } catch {}
    }

    if (!platTarget) {
      showResult(false, 'KOSONG', 'Plat nomor atau payload QR tidak boleh kosong.');
      return;
    }

    const vehicles = readCollection(STORE_KEYS.KENDARAAN);
    const subs = readCollection(STORE_KEYS.LANGGANAN);
    const histori = readCollection(STORE_KEYS.HISTORI);

    // 1. Cek apakah plat nomor terdaftar
    const vehIndex = vehicles.findIndex((v) => v.plat.toUpperCase() === platTarget);
    if (vehIndex === -1) {
      showResult(false, platTarget, 'Kendaraan tidak terdaftar dalam sistem Sekarep Park.');
      pushRecentLog(gerbang, platTarget, '-', false, 'Tidak terdaftar');
      return;
    }

    // 2. Cek apakah kendaraan tercakup dalam paket langganan yang masih aktif
    const veh = vehicles[vehIndex];
    const activeSub = subs.find(
      (s) => s.userId === veh.userId && isLanggananAktif(s) && (s.daftar_id_kendaraan || []).includes(veh.id)
    );

    if (!activeSub) {
      showResult(false, veh.plat, 'Masa aktif langganan habis atau belum dibayar.');
      pushRecentLog(gerbang, veh.plat, '-', false, 'Masa Aktif Habis');
      return;
    }

    // Tentukan arah otomatis berdasarkan posisi terakhir kendaraan atau pilihan manual petugas
    const arahDipilih = arahSelect.value === 'AUTO'
      ? (veh.posisi === 'di_dalam' ? 'KELUAR' : 'MASUK')
      : arahSelect.value;

    // 3. Cek aturan anti-passback khusus paket sepeda motor saat akan masuk
    if (veh.jenis === 'motor' && arahDipilih === 'MASUK') {
      const paketIds = activeSub.daftar_id_kendaraan || [];
      const motorLain = vehicles.find(
        (other) => other.id !== veh.id && paketIds.includes(other.id) && other.posisi === 'di_dalam'
      );
      if (motorLain) {
        const msg = `Anti-passback aktif: motor lain dalam paket (${motorLain.plat}) masih di dalam kampus.`;
        showResult(false, veh.plat, msg);
        pushRecentLog(gerbang, veh.plat, 'MASUK', false, 'Anti-passback motor');
        return;
      }
    }

    // 4. Perbarui posisi kendaraan dan catat sesi keluar-masuk ke histori
    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    if (arahDipilih === 'MASUK') {
      vehicles[vehIndex].posisi = 'di_dalam';
      histori.unshift({
        id: 'HST-' + Date.now().toString().slice(-6),
        userId: veh.userId,
        id_kendaraan: veh.id,
        plat: veh.plat,
        jenis: veh.jenis,
        gerbang,
        aksi: 'MASUK',
        waktu_masuk: nowStr,
        waktu_keluar: '-',
        durasi: 'Sedang di area',
        status_sesi: 'di_dalam'
      });
    } else {
      vehicles[vehIndex].posisi = 'di_luar';
      const openIdx = histori.findIndex((h) => h.id_kendaraan === veh.id && h.status_sesi === 'di_dalam');
      if (openIdx !== -1) {
        histori[openIdx].waktu_keluar = nowStr;
        histori[openIdx].durasi = 'Tercatat keluar';
        histori[openIdx].status_sesi = 'selesai';
      } else {
        histori.unshift({
          id: 'HST-' + Date.now().toString().slice(-6),
          userId: veh.userId,
          id_kendaraan: veh.id,
          plat: veh.plat,
          jenis: veh.jenis,
          gerbang,
          aksi: 'KELUAR',
          waktu_masuk: nowStr,
          waktu_keluar: nowStr,
          durasi: 'Keluar tercatat',
          status_sesi: 'selesai'
        });
      }
    }

    writeCollection(STORE_KEYS.KENDARAAN, vehicles);
    writeCollection(STORE_KEYS.HISTORI, histori);

    const posisiText = vehicles[vehIndex].posisi === 'di_dalam' ? 'Di Dalam Kampus' : 'Di Luar Kampus';
    showResult(true, veh.plat, `${arahDipilih} tercatat di ${gerbang}. Posisi: ${posisiText}.`);
    pushRecentLog(gerbang, veh.plat, arahDipilih, true, arahDipilih + ' tercatat');
  }

  // Tombol proses simulasi QR
  document.getElementById('btnSimQr').addEventListener('click', () => {
    const inp = document.getElementById('simQrInput');
    prosesValidasiPlat(inp.value);
    inp.value = '';
  });

  // Tombol proses input manual plat nomor
  document.getElementById('btnManualPlate').addEventListener('click', () => {
    const inp = document.getElementById('manualPlateInput');
    prosesValidasiPlat(inp.value);
    inp.value = '';
  });

  // Tombol membersihkan daftar log sementara pada sesi ini
  document.getElementById('clearSessionLogsBtn').addEventListener('click', () => {
    recentLogs.length = 0;
    resultPanel.classList.remove('status-ok', 'status-err');
    resultTitle.textContent = 'MENUNGGU PEMINDAIAN';
    resultPlate.textContent = '--- ---';
    resultReason.textContent = 'Arahkan QR Code atau masukkan plat nomor.';
    renderRecentLogs();
  });

  // Aktifkan pemindai kamera QR jika library html5-qrcode berhasil dimuat
  if (typeof Html5QrcodeScanner !== 'undefined') {
    try {
      const scanner = new Html5QrcodeScanner('qr-reader', { fps: 10, qrbox: 200 }, false);
      scanner.render((decodedText) => prosesValidasiPlat(decodedText), () => {});
    } catch {}
  }

  renderRecentLogs();
})();
