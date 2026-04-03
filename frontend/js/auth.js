const API = `${window.location.origin}/api`;

function showMsg(message, type = 'success') {
  let el = document.getElementById('authMessage');
  if (!el) {
    el = document.createElement('div');
    el.id = 'authMessage';
    el.style.cssText =
      'margin-top:14px;padding:12px 16px;border-radius:8px;font-size:14px;font-weight:500;text-align:center;';
    const form = document.querySelector('form') || document.querySelector('.auth-container');
    if (form) {
      form.appendChild(el);
    }
  }

  const styles = {
    success: ['#e6f9f0', '#1a7a4a', '#a3e4c1'],
    error: ['#fff0f0', '#c0392b', '#f5b7b1'],
    info: ['#eff6ff', '#1d4ed8', '#bfdbfe'],
  };
  const [bg, color, border] = styles[type] || styles.info;
  el.style.background = bg;
  el.style.color = color;
  el.style.border = `1px solid ${border}`;
  el.textContent = message;
}

const signupForm = document.getElementById('signupForm');
if (signupForm) {
  signupForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = document.getElementById('name').value.trim();
    const email = document.getElementById('email').value.trim();
    const pass = document.getElementById('password').value;
    const confirm = document.getElementById('confirmPassword').value;

    if (pass !== confirm) {
      showMsg('Passwords do not match.', 'error');
      return;
    }
    if (pass.length < 6) {
      showMsg('Password must be at least 6 characters.', 'error');
      return;
    }

    showMsg('Creating account...', 'info');

    try {
      const response = await fetch(`${API}/auth/signup/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: name,
          email,
          password: pass,
          confirm_password: confirm,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof data === 'object' ? Object.values(data).flat().join(' ') : 'Signup failed.';
        showMsg(errorMessage, 'error');
        return;
      }

      localStorage.setItem('token', data.token);
      localStorage.setItem('certimatch_user', JSON.stringify({ name: data.full_name, email: data.email }));
      showMsg('Account created! Redirecting...', 'success');
      setTimeout(() => {
        window.location.href = '/upload/';
      }, 1200);
    } catch (error) {
      showMsg('Cannot connect to server. Is Django running?', 'error');
    }
  });
}

const loginForm = document.getElementById('loginForm');
if (loginForm) {
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const pass = document.getElementById('loginPassword').value;

    showMsg('Logging in...', 'info');

    try {
      const response = await fetch(`${API}/auth/login/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: pass }),
      });

      const data = await response.json();
      if (!response.ok) {
        showMsg(data.error || 'Invalid email or password.', 'error');
        return;
      }

      localStorage.setItem('token', data.token);
      localStorage.setItem('certimatch_user', JSON.stringify({ name: data.full_name, email: data.email }));
      showMsg('Login successful! Redirecting...', 'success');
      setTimeout(() => {
        window.location.href = data.redirect_url || '/dashboard/';
      }, 1200);
    } catch (error) {
      showMsg('Cannot connect to server. Is Django running?', 'error');
    }
  });
}
