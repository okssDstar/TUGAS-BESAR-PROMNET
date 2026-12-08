// Penyimpanan data lokal (localStorage) untuk seluruh data pengguna dan transaksi
// Semua koleksi dimulai dari array kosong ([]) tanpa data dummy bawaan

const STORE_KEYS = {
  USERS: 'sekarep_users',
  KENDARAAN: 'sekarep_kendaraan',
  LANGGANAN: 'sekarep_langganan',
  KARTU_FISIK: 'sekarep_kartu_fisik',
  HISTORI: 'sekarep_histori',
  TIKET_CS: 'sekarep_tiket_cs',
  CURRENT_USER: 'currentUserId'
};

// Daftar tarif resmi paket berlangganan dan cetak kartu fisik
const TARIF = {
  MOTOR_PAKET: 50000,
  MOBIL_UNIT: 120000,
  CETAK_KARTU: 20000
};

// Menghasilkan tanggal format YYYY-MM-DD dengan selisih hari tertentu dari hari ini
function formatTanggalISO(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().split('T')[0];
}

// Memformat angka menjadi string mata uang Rupiah (contoh: Rp50.000)
function formatRupiah(angka) {
  return 'Rp' + Number(angka || 0).toLocaleString('id-ID');
}

// Memastikan setiap kunci koleksi tersedia di localStorage sebagai array kosong
function initStore() {
  const collectionKeys = [
    STORE_KEYS.USERS,
    STORE_KEYS.KENDARAAN,
    STORE_KEYS.LANGGANAN,
    STORE_KEYS.KARTU_FISIK,
    STORE_KEYS.HISTORI,
    STORE_KEYS.TIKET_CS
  ];

  collectionKeys.forEach((key) => {
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, '[]');
    }
  });
}

// Membaca satu koleksi data dari localStorage dan mengembalikannya sebagai array
function readCollection(key) {
  initStore();
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    return [];
  }
}

// Menyimpan array data ke localStorage pada kunci tertentu
function writeCollection(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

// Mengambil ID akun member yang sedang login
function getCurrentUserId() {
  return localStorage.getItem(STORE_KEYS.CURRENT_USER) || null;
}

// Menyimpan atau menghapus ID akun member yang sedang login
function setCurrentUserId(userId) {
  if (userId) {
    localStorage.setItem(STORE_KEYS.CURRENT_USER, userId);
  } else {
    localStorage.removeItem(STORE_KEYS.CURRENT_USER);
  }
}

// Mengambil objek data lengkap akun member yang sedang aktif
function getCurrentUser() {
  const id = getCurrentUserId();
  if (!id) return null;
  return readCollection(STORE_KEYS.USERS).find((u) => u.id === id) || null;
}

// Menghitung sisa hari masa aktif langganan terhadap tanggal hari ini
function hitungSisaHari(tglBerakhir) {
  if (!tglBerakhir) return -999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(tglBerakhir + 'T00:00:00');
  return Math.ceil((end - today) / (1000 * 60 * 60 * 24));
}

// Memeriksa apakah suatu paket langganan berstatus aktif dan belum melewati tanggal akhir
function isLanggananAktif(langganan) {
  return Boolean(langganan && langganan.status === 'aktif' && hitungSisaHari(langganan.tgl_berakhir) >= 0);
}

// Menghapus seluruh data pengguna dan transaksi di localStorage (tidak menyentuh akun tetap petugas)
function resetAllData() {
  Object.values(STORE_KEYS).forEach((key) => localStorage.removeItem(key));
  initStore();
}

// Menghubungkan tombol reset dengan panel konfirmasi inline tanpa popup browser
function bindResetControl(triggerBtn, confirmBox, confirmYesBtn, confirmNoBtn, onConfirm) {
  if (!triggerBtn || !confirmBox || !confirmYesBtn || !confirmNoBtn) return;

  triggerBtn.addEventListener('click', () => {
    triggerBtn.style.display = 'none';
    confirmBox.style.display = 'flex';
  });

  confirmNoBtn.addEventListener('click', () => {
    confirmBox.style.display = 'none';
    triggerBtn.style.display = '';
  });

  confirmYesBtn.addEventListener('click', () => {
    resetAllData();
    confirmBox.style.display = 'none';
    triggerBtn.style.display = '';
    if (typeof onConfirm === 'function') onConfirm();
  });
}

// Jalankan inisialisasi penyimpanan saat skrip pertama kali dimuat
initStore();
