/**
 * Harmony Care - Shared API & Auth Client
 */
(function (global) {
  const TOKEN_KEY = 'hc_token';
  const USER_KEY = 'hc_user';

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }

  function getUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setSession(token, user) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  async function apiFetch(url, options = {}) {
    const headers = {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    };

    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(url, {
      ...options,
      headers,
    });

    let data = {};
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json().catch(() => ({}));
    } else {
      const text = await res.text().catch(() => '');
      data = { message: text || `HTTP ${res.status}` };
    }

    if (!res.ok) {
      const detailText = Array.isArray(data.details) && data.details.length
        ? ` (${data.details.join(', ')})`
        : '';
      const err = new Error((data.message || `Lỗi ${res.status}`) + detailText);
      err.status = res.status;
      err.data = data;
      throw err;
    }

    return data;
  }

  async function demoLogin(role) {
    const data = await apiFetch('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    setSession(data.token, data.user);
    return data;
  }

  async function refreshMe() {
    if (!getToken()) return null;
    try {
      const data = await apiFetch('/api/auth/me');
      setSession(getToken(), data.user);
      return data.user;
    } catch (err) {
      if (err.status === 401) {
        clearSession();
      }
      return null;
    }
  }

  function formatVND(amount) {
    return `${Number(amount || 0).toLocaleString('vi-VN')}đ`;
  }

  function formatDateVN(dateInput) {
    if (!dateInput) return '';
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return String(dateInput);
    const day = String(d.getUTCDate()).padStart(2, '0');
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    const year = d.getUTCFullYear();
    return `${day}/${month}/${year}`;
  }

  function formatDateInput(dateInput) {
    if (!dateInput) return '';
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function modeLabel(mode) {
    return mode === 'video' ? 'Tư vấn trực tuyến (Video)' : 'Khám trực tiếp tại phòng khám';
  }

  function roleLabel(role) {
    if (role === 'doctor') return 'Bác sĩ';
    if (role === 'admin') return 'Quản trị viên';
    return 'Khách hàng';
  }

  /**
   * Ensure user is logged in with expectedRole on protected portals.
   * Renders an inline access gate banner/overlay if unauthorized instead of failing silently.
   */
  async function requirePortalRole(expectedRole, onAuthenticated) {
    const user = await refreshMe();
    const gateId = 'hc-role-gate';
    let gate = document.getElementById(gateId);

    if (user && user.role === expectedRole) {
      if (gate) gate.remove();
      onAuthenticated(user);
      return true;
    }

    if (!gate) {
      gate = document.createElement('div');
      gate.id = gateId;
      gate.className =
        'fixed inset-0 z-50 bg-light-on-surface/60 backdrop-blur-xs flex items-center justify-center p-4';
      document.body.appendChild(gate);
    }

    const expectedName = roleLabel(expectedRole);
    const currentText = user
      ? `Bạn đang đăng nhập với tài khoản <strong>${escapeHtml(user.fullName)}</strong> (vai trò <strong>${roleLabel(user.role)}</strong>). Cổng này yêu cầu quyền <strong>${expectedName}</strong>.`
      : `Vui lòng đăng nhập bằng tài khoản <strong>${expectedName}</strong> để truy cập cổng này.`;

    gate.innerHTML = `
      <div class="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-lg">
        <div class="flex items-center gap-3">
          <span class="w-10 h-10 rounded bg-light-primary text-light-on-primary inline-flex items-center justify-center shrink-0">
            <span class="material-symbols-outlined">lock</span>
          </span>
          <div>
            <h2 class="font-headline text-headline-sm text-light-on-surface">Yêu cầu quyền ${expectedName}</h2>
            <p class="font-body text-body-sm text-light-on-surface-variant">Phân quyền cổng Harmony Care</p>
          </div>
        </div>
        <p class="font-body text-body-md text-light-on-surface-variant">${currentText}</p>
        <div id="gateError" class="hidden px-3 py-2 rounded bg-light-error-container text-light-on-error-container font-body text-body-sm"></div>
        <form id="gateLoginForm" class="flex flex-col gap-3">
          <input id="gateEmail" type="email" required placeholder="Email tài khoản ${expectedName}" class="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md">
          <input id="gatePassword" type="password" required placeholder="Mật khẩu" class="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md">
          <button type="submit" class="w-full py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container">Đăng nhập</button>
        </form>
        <div class="pt-3 border-t border-light-outline-variant flex flex-col gap-2">
          <span class="font-label text-label-md text-light-on-surface-variant">Hoặc đăng nhập nhanh tài khoản Demo:</span>
          <div class="flex flex-wrap gap-2">
            <button type="button" id="gateDemoBtn" class="flex-1 py-2 px-3 rounded bg-light-surface-variant text-light-primary font-label text-label-md hover:bg-light-primary hover:text-light-on-primary transition-colors">
              Demo ${expectedName} (1-click)
            </button>
            <a href="/trang-tra-cuu.html" class="py-2 px-3 rounded border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low">
              Về Trang chủ
            </a>
          </div>
        </div>
      </div>
    `;

    const gateErr = document.getElementById('gateError');
    document.getElementById('gateLoginForm').onsubmit = async (e) => {
      e.preventDefault();
      gateErr.classList.add('hidden');
      try {
        const email = document.getElementById('gateEmail').value.trim();
        const password = document.getElementById('gatePassword').value;
        const res = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setSession(res.token, res.user);
        if (res.user.role !== expectedRole) {
          gateErr.textContent = `Tài khoản này có vai trò ${roleLabel(res.user.role)}, không phải ${expectedName}.`;
          gateErr.classList.remove('hidden');
          return;
        }
        gate.remove();
        onAuthenticated(res.user);
      } catch (err) {
        gateErr.textContent = err.message;
        gateErr.classList.remove('hidden');
      }
    };

    document.getElementById('gateDemoBtn').onclick = async () => {
      gateErr.classList.add('hidden');
      try {
        const res = await demoLogin(expectedRole);
        gate.remove();
        onAuthenticated(res.user);
      } catch (err) {
        gateErr.textContent = err.message;
        gateErr.classList.remove('hidden');
      }
    };

    return false;
  }

  global.HC = {
    getToken,
    getUser,
    setSession,
    clearSession,
    apiFetch,
    demoLogin,
    refreshMe,
    formatVND,
    formatDateVN,
    formatDateInput,
    escapeHtml,
    modeLabel,
    roleLabel,
    requirePortalRole,
  };
})(window);
