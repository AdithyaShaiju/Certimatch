(function () {
  const API = `${window.location.origin}/api`;
  const SESSION_KEYS = ['token', 'certimatch_user', 'userSkills'];

  function getToken() {
    return localStorage.getItem('token');
  }

  function clearSession() {
    SESSION_KEYS.forEach((key) => localStorage.removeItem(key));
  }

  function authHeaders(extraHeaders = {}) {
    const token = getToken();
    return token ? { ...extraHeaders, Authorization: `Token ${token}` } : { ...extraHeaders };
  }

  function requireAuth() {
    if (getToken()) {
      return true;
    }
    window.location.href = '/login/';
    return false;
  }

  function expireSession() {
    clearSession();
    window.location.href = '/login/';
  }

  async function logout(redirectPath = '/') {
    const token = getToken();
    if (token) {
      try {
        await fetch(`${API}/auth/logout/`, {
          method: 'POST',
          headers: authHeaders(),
        });
      } catch (error) {
        // Ignore network errors during logout and clear the client session anyway.
      }
    }

    clearSession();
    window.location.href = redirectPath;
  }

  function bindLogoutLinks() {
    document.querySelectorAll('[data-logout]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        logout('/');
      });
    });
  }

  document.addEventListener('DOMContentLoaded', bindLogoutLinks);

  window.CertiMatchSession = {
    API,
    authHeaders,
    clearSession,
    expireSession,
    getToken,
    logout,
    requireAuth,
  };
})();
