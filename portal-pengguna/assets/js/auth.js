// Modul registrasi akun baru, login member (@upiw.edu), dan inisialisasi layout halaman member

// Email milik 2 akun petugas tetap tidak boleh dipakai untuk mendaftar sebagai member
const RESERVED_PETUGAS_EMAILS = ['petugas1@upiw.edu', 'petugas2@upiw.edu'];

// Mendaftarkan akun member baru secara manual dari form registrasi
function registerMember(payload) {
  const nama = (payload.nama || '').trim();
  const nimNip = (payload.nim_nip || '').trim();
  const role = (payload.role || 'Mahasiswa').trim();
  const unit = (payload.unit || '').trim();
  const email = (payload.email || '').trim().toLowerCase();
  const password = (payload.password || '').trim();

  // Validasi setiap field wajib
  if (!nama) return { ok: false, field: 'regNama', message: 'Nama lengkap wajib diisi.' };
  if (!nimNip) return { ok: false, field: 'regNim', message: 'NIM atau NIP wajib diisi.' };
  if (!unit) return { ok: false, field: 'regUnit', message: 'Unit atau program studi wajib diisi.' };
  if (!email) return { ok: false, field: 'regEmail', message: 'Email SSO kampus wajib diisi.' };
  if (!email.endsWith('@upiw.edu')) {
    return { ok: false, field: 'regEmail', message: 'Gunakan email resmi berakhiran @upiw.edu.' };
  }
  if (RESERVED_PETUGAS_EMAILS.includes(email)) {
    return { ok: false, field: 'regEmail', message: 'Email tersebut khusus untuk akun petugas pos jaga.' };
  }
  if (!password || password.length < 4) {
    return { ok: false, field: 'regPassword', message: 'Kata sandi minimal 4 karakter.' };
  }

  // Cegah duplikasi email dan NIM/NIP
  const users = readCollection(STORE_KEYS.USERS);
  if (users.some((u) => u.email.toLowerCase() === email)) {
    return { ok: false, field: 'regEmail', message: 'Email sudah terdaftar. Silakan masuk di tab Masuk.' };
  }
  if (users.some((u) => u.nim_nip.toLowerCase() === nimNip.toLowerCase())) {
    return { ok: false, field: 'regNim', message: 'NIM atau NIP sudah digunakan oleh akun lain.' };
  }

  // Simpan akun baru ke localStorage dan langsung aktifkan sesinya
  const newUser = {
    id: 'USR-' + Date.now().toString().slice(-6),
    email,
    password,
    nama,
    nim_nip: nimNip,
    role,
    unit,
    status_login: true
  };

  users.push(newUser);
  writeCollection(STORE_KEYS.USERS, users);
  setCurrentUserId(newUser.id);
  return { ok: true, user: newUser };
}

// Memverifikasi kredensial login member yang sudah terdaftar
function loginSSO(emailRaw, passwordRaw) {
  const email = (emailRaw || '').trim().toLowerCase();
  const password = (passwordRaw || '').trim();

  if (!email) return { ok: false, field: 'email', message: 'Email SSO kampus wajib diisi.' };
  if (!email.endsWith('@upiw.edu')) {
    return { ok: false, field: 'email', message: 'Gunakan email resmi berakhiran @upiw.edu.' };
  }
  if (RESERVED_PETUGAS_EMAILS.includes(email)) {
    return { ok: false, field: 'email', message: 'Akun petugas harus masuk melalui Portal Petugas.' };
  }
  if (!password) return { ok: false, field: 'password', message: 'Kata sandi wajib diisi.' };

  const users = readCollection(STORE_KEYS.USERS);
  const user = users.find((u) => u.email.toLowerCase() === email);

  if (!user) {
    return { ok: false, field: 'email', message: 'Akun belum terdaftar. Silakan daftar di tab Daftar Akun.' };
  }
  if (user.password !== password) {
    return { ok: false, field: 'password', message: 'Kata sandi tidak sesuai.' };
  }

  user.status_login = true;
  writeCollection(STORE_KEYS.USERS, users);
  setCurrentUserId(user.id);
  return { ok: true, user };
}

// Menghapus sesi login member dan mengarahkan kembali ke halaman login
function logoutSSO(redirectPath = '../login.html') {
  const currentId = getCurrentUserId();
  if (currentId) {
    const users = readCollection(STORE_KEYS.USERS);
    const updated = users.map((u) => (u.id === currentId ? { ...u, status_login: false } : u));
    writeCollection(STORE_KEYS.USERS, updated);
  }
  setCurrentUserId(null);
  window.location.href = redirectPath;
}

// Memastikan halaman internal hanya bisa dibuka oleh member yang sedang login
function requireMemberAuth() {
  const user = getCurrentUser();
  if (!user || user.role === 'Petugas') {
    window.location.href = '../login.html';
    return null;
  }
  return user;
}

// Mengisi profil sidebar, drawer mobile, tombol logout, dan tombol reset data di halaman member
function initMemberPage() {
  const user = requireMemberAuth();
  if (!user) return null;

  const userInfoEl = document.getElementById('sidebarUserInfo');
  if (userInfoEl) {
    userInfoEl.innerHTML = `<strong>${user.nama}</strong><span>${user.role} - ${user.nim_nip}</span>`;
  }

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => logoutSSO('../login.html'));
  }

  // Sisipkan tombol Reset Semua Data beserta konfirmasi inline pada bagian bawah sidebar
  const sidebarFooter = document.querySelector('.sidebar-footer');
  if (sidebarFooter && !document.getElementById('sidebarResetBtn')) {
    const resetWrap = document.createElement('div');
    resetWrap.style.marginTop = '0.55rem';
    resetWrap.innerHTML = `
      <button type="button" class="btn btn-sm btn-block" id="sidebarResetBtn" style="background: transparent; color: #CBD5E1; border-color: rgba(255,255,255,0.22);">
        Reset Semua Data
      </button>
      <div id="sidebarResetConfirm" style="display: none; flex-direction: column; gap: 0.4rem; margin-top: 0.4rem;">
        <span style="font-size: 0.76rem; color: #FEF08A;">Hapus seluruh data dan mulai dari nol?</span>
        <div style="display: flex; gap: 0.4rem;">
          <button type="button" class="btn btn-sm btn-yellow" id="sidebarResetYes" style="flex: 1;">Ya, Reset</button>
          <button type="button" class="btn btn-sm" id="sidebarResetNo" style="flex: 1;">Batal</button>
        </div>
      </div>
    `;
    sidebarFooter.appendChild(resetWrap);

    bindResetControl(
      document.getElementById('sidebarResetBtn'),
      document.getElementById('sidebarResetConfirm'),
      document.getElementById('sidebarResetYes'),
      document.getElementById('sidebarResetNo'),
      () => {
        window.location.href = '../login.html';
      }
    );
  }

  // Kontrol buka/tutup sidebar pada tampilan mobile
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('drawerBackdrop');
  const openDrawerBtn = document.getElementById('openDrawerBtn');

  if (sidebar && backdrop && openDrawerBtn) {
    openDrawerBtn.addEventListener('click', () => {
      sidebar.classList.add('open');
      backdrop.classList.add('open');
    });
    backdrop.addEventListener('click', () => {
      sidebar.classList.remove('open');
      backdrop.classList.remove('open');
    });
  }

  return user;
}

// Mengatur interaksi halaman login dan registrasi member
function initLoginPage() {
  const loginForm = document.getElementById('ssoLoginForm');
  const regForm = document.getElementById('ssoRegisterForm');
  if (!loginForm || !regForm) return;

  const existing = getCurrentUser();
  if (existing && existing.role !== 'Petugas') {
    window.location.href = 'app/dashboard.html';
    return;
  }

  // Menampilkan jumlah akun member yang tersimpan saat ini
  const countEl = document.getElementById('registeredCount');
  function updateCountInfo() {
    if (!countEl) return;
    const members = readCollection(STORE_KEYS.USERS).filter((u) => u.role !== 'Petugas');
    countEl.textContent = members.length;
  }
  updateCountInfo();

  // Perpindahan tab antara form Masuk dan form Daftar Akun
  const tabBtns = document.querySelectorAll('.auth-tab-btn');
  const tabPanels = document.querySelectorAll('.auth-tab-panel');
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      tabBtns.forEach((b) => b.classList.remove('active'));
      tabPanels.forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      const target = document.getElementById(btn.dataset.authTab);
      if (target) target.classList.add('active');
    });
  });

  // Proses form login member
  const emailInput = document.getElementById('ssoEmail');
  const passInput = document.getElementById('ssoPassword');
  const emailError = document.getElementById('emailError');
  const passwordError = document.getElementById('passwordError');

  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    emailError.textContent = '';
    passwordError.textContent = '';
    emailInput.classList.remove('is-error');
    passInput.classList.remove('is-error');

    const res = loginSSO(emailInput.value, passInput.value);
    if (!res.ok) {
      if (res.field === 'password') {
        passwordError.textContent = res.message;
        passInput.classList.add('is-error');
      } else {
        emailError.textContent = res.message;
        emailInput.classList.add('is-error');
      }
      return;
    }

    window.location.href = 'app/dashboard.html';
  });

  // Proses form pendaftaran akun member baru
  const regErrorIds = ['regNama', 'regNim', 'regUnit', 'regEmail', 'regPassword'];
  regForm.addEventListener('submit', (e) => {
    e.preventDefault();
    regErrorIds.forEach((id) => {
      const inp = document.getElementById(id);
      const err = document.getElementById(id + 'Error');
      if (inp) inp.classList.remove('is-error');
      if (err) err.textContent = '';
    });

    const res = registerMember({
      nama: document.getElementById('regNama').value,
      nim_nip: document.getElementById('regNim').value,
      role: document.getElementById('regRole').value,
      unit: document.getElementById('regUnit').value,
      email: document.getElementById('regEmail').value,
      password: document.getElementById('regPassword').value
    });

    if (!res.ok) {
      const inp = document.getElementById(res.field);
      const err = document.getElementById(res.field + 'Error');
      if (inp) inp.classList.add('is-error');
      if (err) err.textContent = res.message;
      return;
    }

    window.location.href = 'app/dashboard.html';
  });

  // Hubungkan tombol Reset Semua Data pada kotak status di bawah form login
  const resetFeedback = document.getElementById('loginResetFeedback');
  bindResetControl(
    document.getElementById('loginResetBtn'),
    document.getElementById('loginResetConfirm'),
    document.getElementById('loginResetYes'),
    document.getElementById('loginResetNo'),
    () => {
      updateCountInfo();
      if (resetFeedback) {
        resetFeedback.textContent = 'Seluruh data berhasil dihapus dan dikembalikan ke kondisi kosong.';
        resetFeedback.classList.add('show');
      }
    }
  );
}

document.addEventListener('DOMContentLoaded', initLoginPage);
