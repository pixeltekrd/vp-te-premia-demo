/**
 * ApiClient — Adaptador dual inteligente con protección CSRF automática.
 * 1) En hosting PHP (cPanel / servidor local), adjunta X-CSRF-Token en cada POST.
 * 2) En hosting estático (GitHub Pages) o con ?demo=1, usa DemoBackend.
 */
window.ApiClient = (function () {
  let detectedMode = null; // 'php' | 'demo'
  let csrfToken = '';

  function isForcedDemo() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1') return true;
    if (window.location.protocol === 'file:') return true;
    if (window.location.hostname.endsWith('github.io')) return true;
    if (window.FORCE_STATIC_DEMO === true) return true;
    return false;
  }

  async function detectMode() {
    if (detectedMode) return detectedMode;
    if (isForcedDemo()) {
      detectedMode = 'demo';
      return detectedMode;
    }
    try {
      const res = await fetch('api/public.php?action=bootstrap', { cache: 'no-store' });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        const json = await res.json();
        if (json && json.ok) {
          detectedMode = 'php';
          return detectedMode;
        }
      }
    } catch (_) {}
    detectedMode = 'demo';
    return detectedMode;
  }

  async function ensureCsrfToken() {
    if (csrfToken) return csrfToken;
    try {
      const res = await fetch('api/auth.php?action=me', { credentials: 'same-origin', cache: 'no-store' });
      const json = await res.json();
      if (json && json.csrf_token) csrfToken = json.csrf_token;
    } catch (_) {}
    return csrfToken;
  }

  async function request(endpoint, action, options = {}) {
    const mode = await detectMode();
    if (mode === 'demo') {
      return window.DemoBackend.handle(endpoint, action, options.body || options.query || {});
    }

    const qs = new URLSearchParams({ action, ...(options.query || {}) });
    const url = `api/${endpoint}.php?${qs.toString()}`;
    const isWrite = (options.method || '').toUpperCase() === 'POST' || Boolean(options.body);
    const headers = {};
    const fetchOpts = { method: isWrite ? 'POST' : 'GET', credentials: 'same-origin', headers };

    // Adjuntar token CSRF en toda operación POST de administración / autenticación / urna
    if (isWrite && endpoint !== 'public') {
      const tok = await ensureCsrfToken();
      if (tok) headers['X-CSRF-Token'] = tok;
    }

    if (options.body instanceof FormData) {
      fetchOpts.method = 'POST';
      fetchOpts.body = options.body;
    } else if (options.body) {
      fetchOpts.method = 'POST';
      headers['Content-Type'] = 'application/json';
      fetchOpts.body = JSON.stringify(options.body);
    }

    const res = await fetch(url, fetchOpts);
    const data = await res.json().catch(() => ({ ok: false, error: 'Respuesta inválida del servidor.' }));
    if (data && data.csrf_token) {
      csrfToken = data.csrf_token;
    }
    return data;
  }

  function getMode() {
    return detectedMode || (isForcedDemo() ? 'demo' : 'php');
  }

  function resetDemo() {
    window.DemoBackend.reset();
    window.location.reload();
  }

  document.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1') {
      document.querySelectorAll('a[href]').forEach((a) => {
        const href = a.getAttribute('href') || '';
        if (/^(index|admin|urna|promotor)\.html(\?.*)?$/.test(href) && !href.includes('demo=1')) {
          a.setAttribute('href', href.includes('?') ? `${href}&demo=1` : `${href}?demo=1`);
        }
      });
    }
  });

  return { detectMode, request, getMode, resetDemo };
})();
