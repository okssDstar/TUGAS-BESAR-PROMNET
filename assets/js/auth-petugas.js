// Pengelola autentikasi portal petugas menggunakan 2 akun tetap (tanpa fitur pendaftaran baru)

// Daftar 2 akun petugas tetap yang tidak tersimpan di localStorage dan tidak ikut terhapus saat reset
const AKUN_PETUGAS_TETAP = [
  {
    id: 'PTG-001',
    email: 'petugas1@upiw.edu',
    password: 'petugas123',
    nama: 'Petugas Gerbang Utama',
    role: 'Petugas',
    pos: 'Gerbang Utama'
  },
  {
    id: 'PTG-002',
    email: 'petugas2@upiw.edu',
    password: 'petugas456',
    nama: 'Petugas Gerbang Timur',
    role: 'Petugas',
    pos: 'Gerbang Timur'
  }
];

const SESSION_PETUGAS_KEY = 'currentPetugasId';

// Memverifikasi email dan kata sandi terhadap 2 akun petugas tetap
function loginPetugas(emailRaw, passwordRaw) {
  const email = (emailRaw || '').trim().toLowerCase();
  const password = (passwordRaw || '').trim();

  if (!email) {
    return { ok: false, message: 'Email petugas wajib diisi.' };
  }
  if (!email.endsWith('@upiw.edu')) {
    return { ok: false, message: 'Gunakan akun resmi berakhiran @upiw.edu.' };
  }
  if (!password) {
    return { ok: false, message: 'Kata sandi wajib diisi.' };
  }

  const petugas = AKUN_PETUGAS_TETAP.find((akun) => akun.email === email);
  if (!petugas || petugas.password !== password) {
    return { ok: false, message: 'Email atau kata sandi petugas tidak sesuai.' };
  }

  localStorage.setItem(SESSION_PETUGAS_KEY, petugas.id);
  return { ok: true, user: petugas };
}

// Mengambil data akun petugas yang sedang login berdasarkan ID sesi
function getCurrentPetugas() {
  const id = localStorage.getItem(SESSION_PETUGAS_KEY);
  if (!id) return null;
  return AKUN_PETUGAS_TETAP.find((akun) => akun.id === id) || null;
}

// Menghapus sesi login petugas dan kembali ke halaman login petugas
function logoutPetugas() {
  localStorage.removeItem(SESSION_PETUGAS_KEY);
  window.location.href = 'petugas.html';
}

// Melindungi halaman scanner agar hanya bisa dibuka jika petugas sudah login
function requirePetugasAuth() {
  const petugas = getCurrentPetugas();
  if (!petugas) {
    window.location.href = 'petugas.html';
    return null;
  }
  return petugas;
}

// Inisialisasi halaman login petugas saat dokumen selesai dimuat
document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('petugasLoginForm');
  if (!loginForm) return;

  // Arahkan langsung ke scanner jika petugas sudah memiliki sesi aktif
  if (getCurrentPetugas()) {
    window.location.href = 'scanner.html';
    return;
  }

  // Proses pengiriman form login petugas
  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const errEl = document.getElementById('ptgError');
    errEl.textContent = '';

    const hasil = loginPetugas(
      document.getElementById('ptgEmail').value,
      document.getElementById('ptgPass').value
    );

    if (!hasil.ok) {
      errEl.textContent = hasil.message;
      return;
    }

    window.location.href = 'scanner.html';
  });

  // Tombol reset data: hanya menghapus data pengguna/transaksi, 2 akun petugas tetap utuh
  const resetFeedback = document.getElementById('ptgResetFeedback');
  bindResetControl(
    document.getElementById('ptgResetBtn'),
    document.getElementById('ptgResetConfirm'),
    document.getElementById('ptgResetYes'),
    document.getElementById('ptgResetNo'),
    () => {
      if (resetFeedback) {
        resetFeedback.textContent = 'Data pengguna dan transaksi direset ke kosong. Akun petugas tetap aktif.';
        resetFeedback.classList.add('show');
      }
    }
  );
});
