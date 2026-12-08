// Manajemen kendaraan pengguna: tambah, edit, hapus, validasi duplikasi plat, dan batas kuota

(function () {
  // Pastikan pengguna sudah login dan inisialisasi elemen sidebar
  const user = initMemberPage();
  if (!user) return;

  // State filter aktif, ID kendaraan yang sedang diedit, dan nama file STNK yang dipilih
  let activeFilter = 'semua';
  let editingVehicleId = null;
  let uploadedFileName = '';

  const form = document.getElementById('addVehicleForm');
  const formTitle = document.getElementById('vehicleFormTitle');
  const submitBtn = document.getElementById('submitVehicleBtn');
  const cancelEditBtn = document.getElementById('cancelEditBtn');
  const jenisInput = document.getElementById('jenisKendaraan');
  const platInput = document.getElementById('platNomor');
  const merkInput = document.getElementById('merkWarna');
  const platError = document.getElementById('platError');
  const merkError = document.getElementById('merkError');
  const feedbackEl = document.getElementById('vehicleFeedback');
  const fileInput = document.getElementById('berkasFile');
  const previewImg = document.getElementById('berkasPreview');

  // Menampilkan pesan hasil aksi pada bagian bawah form
  function showFeedback(message) {
    feedbackEl.textContent = message;
    feedbackEl.classList.add('show');
  }

  // Membersihkan seluruh pesan dan garis error pada input form
  function clearErrors() {
    platError.textContent = '';
    merkError.textContent = '';
    platInput.classList.remove('is-error');
    merkInput.classList.remove('is-error');
  }

  // Mengembalikan form ke mode tambah kendaraan baru
  function resetFormMode() {
    editingVehicleId = null;
    uploadedFileName = '';
    form.reset();
    previewImg.style.display = 'none';
    previewImg.removeAttribute('src');
    formTitle.textContent = 'Tambah Kendaraan Baru';
    submitBtn.textContent = 'Simpan Kendaraan';
    cancelEditBtn.style.display = 'none';
    clearErrors();
  }

  cancelEditBtn.addEventListener('click', resetFormMode);

  // Menampilkan pratinjau lokal gambar STNK/KTM saat file dipilih
  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (!file) return;
    uploadedFileName = file.name;
    const reader = new FileReader();
    reader.onload = (e) => {
      previewImg.src = e.target.result;
      previewImg.style.display = 'block';
    };
    reader.readAsDataURL(file);
  });

  // Merender banner kuota, daftar kendaraan sesuai filter, serta tombol Edit dan Hapus
  function renderKendaraan() {
    const allKendaraan = readCollection(STORE_KEYS.KENDARAAN);
    const myVehicles = allKendaraan.filter((k) => k.userId === user.id);
    const motorList = myVehicles.filter((k) => k.jenis === 'motor');
    const mobilList = myVehicles.filter((k) => k.jenis === 'mobil');

    document.getElementById('quotaNotice').innerHTML = `
      <div>
        <strong>Kuota Kendaraan:</strong> Motor ${motorList.length}/2, Mobil ${mobilList.length}/2.
        <div class="muted small">Tambahkan kendaraan terlebih dahulu sebelum melakukan pembayaran langganan.</div>
      </div>
      <span class="badge badge-accent">Maks. 2 Motor, 2 Mobil</span>
    `;

    const filtered = activeFilter === 'semua'
      ? myVehicles
      : myVehicles.filter((k) => k.jenis === activeFilter);

    const listEl = document.getElementById('vehicleList');
    if (filtered.length === 0) {
      listEl.innerHTML = '<p class="muted small">Belum ada kendaraan terdaftar. Gunakan formulir di samping untuk menambahkan kendaraan.</p>';
      return;
    }

    listEl.innerHTML = filtered.map((k) => {
      const statusBadge = k.status === 'aktif'
        ? '<span class="badge badge-active">Aktif</span>'
        : '<span class="badge badge-accent">Belum Bayar</span>';
      const posBadge = k.posisi === 'di_dalam'
        ? '<span class="badge badge-accent">Di Dalam Kampus</span>'
        : '<span class="badge badge-muted">Di Luar Kampus</span>';

      return `
        <div class="list-item">
          <div class="row-between">
            <div>
              <strong>${k.plat}</strong>
              <span class="muted small">(${k.jenis.toUpperCase()})</span>
            </div>
            <div class="row-gap">${statusBadge} ${posBadge}</div>
          </div>
          <p class="muted small" style="margin: 0.45rem 0 0.75rem;">
            ${k.merk_warna} - Berkas: ${k.stnk_name || 'Belum diunggah'}
          </p>
          <div class="row-gap">
            <button type="button" class="btn btn-outline btn-sm" data-edit-id="${k.id}">Edit</button>
            <button type="button" class="btn btn-outline btn-sm" data-delete-id="${k.id}">Hapus</button>
          </div>
        </div>
      `;
    }).join('');

    // Pasang aksi Edit untuk mengisi ulang data kendaraan ke form
    listEl.querySelectorAll('[data-edit-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = myVehicles.find((item) => item.id === btn.dataset.editId);
        if (!target) return;

        clearErrors();
        editingVehicleId = target.id;
        jenisInput.value = target.jenis;
        platInput.value = target.plat;
        merkInput.value = target.merk_warna;
        uploadedFileName = target.stnk_name || '';
        formTitle.textContent = 'Edit Data Kendaraan';
        submitBtn.textContent = 'Simpan Perubahan';
        cancelEditBtn.style.display = 'inline-flex';
      });
    });

    // Pasang aksi Hapus dan bersihkan referensi kendaraan di koleksi langganan serta kartu fisik
    listEl.querySelectorAll('[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.deleteId;

        const updatedVeh = readCollection(STORE_KEYS.KENDARAAN).filter((item) => item.id !== id);
        writeCollection(STORE_KEYS.KENDARAAN, updatedVeh);

        const updatedSubs = readCollection(STORE_KEYS.LANGGANAN).map((sub) => ({
          ...sub,
          daftar_id_kendaraan: (sub.daftar_id_kendaraan || []).filter((vid) => vid !== id)
        }));
        writeCollection(STORE_KEYS.LANGGANAN, updatedSubs);

        const updatedCards = readCollection(STORE_KEYS.KARTU_FISIK).filter((c) => c.id_kendaraan !== id);
        writeCollection(STORE_KEYS.KARTU_FISIK, updatedCards);

        if (editingVehicleId === id) resetFormMode();
        showFeedback('Data kendaraan berhasil dihapus.');
        renderKendaraan();
      });
    });
  }

  // Perpindahan tab filter (Semua, Sepeda Motor, Mobil)
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilter = btn.dataset.filter;
      renderKendaraan();
    });
  });

  // Proses penyimpanan data tambah baru atau perubahan edit kendaraan
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clearErrors();

    const jenis = jenisInput.value;
    const plat = platInput.value.trim().toUpperCase().replace(/\s+/g, ' ');
    const merkWarna = merkInput.value.trim();

    if (!plat) {
      platError.textContent = 'Nomor plat wajib diisi.';
      platInput.classList.add('is-error');
      return;
    }

    if (!merkWarna) {
      merkError.textContent = 'Merk dan warna kendaraan wajib diisi.';
      merkInput.classList.add('is-error');
      return;
    }

    // Cek duplikasi nomor plat terhadap seluruh kendaraan lain di sistem
    const allKendaraan = readCollection(STORE_KEYS.KENDARAAN);
    const duplicate = allKendaraan.find(
      (k) => k.plat.toUpperCase() === plat && k.id !== editingVehicleId
    );
    if (duplicate) {
      platError.textContent = `Nomor plat ${plat} sudah terdaftar di sistem.`;
      platInput.classList.add('is-error');
      return;
    }

    // Pastikan kuota per jenis kendaraan tidak melebihi batas maksimal (2 unit)
    const sameTypeCount = allKendaraan.filter(
      (k) => k.userId === user.id && k.jenis === jenis && k.id !== editingVehicleId
    ).length;

    if (sameTypeCount >= 2) {
      platError.textContent = `Kuota maksimal tercapai: hanya boleh 2 ${jenis} per akun.`;
      platInput.classList.add('is-error');
      return;
    }

    if (editingVehicleId) {
      const updated = allKendaraan.map((k) => {
        if (k.id !== editingVehicleId) return k;
        return {
          ...k,
          jenis,
          plat,
          merk_warna: merkWarna,
          stnk_name: uploadedFileName || k.stnk_name || ''
        };
      });
      writeCollection(STORE_KEYS.KENDARAAN, updated);
      resetFormMode();
      showFeedback(`Data kendaraan ${plat} berhasil diperbarui.`);
    } else {
      allKendaraan.push({
        id: 'KND-' + Date.now().toString().slice(-6),
        userId: user.id,
        plat,
        jenis,
        merk_warna: merkWarna,
        status: 'nonaktif',
        posisi: 'di_luar',
        stnk_name: uploadedFileName
      });
      writeCollection(STORE_KEYS.KENDARAAN, allKendaraan);
      resetFormMode();
      showFeedback(`Kendaraan ${plat} berhasil ditambahkan.`);
    }

    renderKendaraan();
  });

  renderKendaraan();
})();
