/**
 * ThemeEngine — Aplica en vivo cualquiera de los 5 estilos FUTURISTAS,
 * la línea de colores personalizada y los logos de la marca.
 */
window.ThemeEngine = (function () {
  const THEME_PRESETS = {
    'luxury-dark': {
      name: 'Obsidiana Solar (Futurista VIP)',
      desc: 'Titanio espacial, cristal ahumado y oro líquido con telemetría cian. Ideal para vehículos y premios de lujo.',
      isDark: true,
      colors: {
        color_primary: '#f5b82e',
        color_secondary: '#152033',
        color_accent: '#00e5a0',
        color_bg: '#06080d',
        color_surface: '#0e131e',
        color_text: '#f8fafc',
      },
    },
    'raffle-energy': {
      name: 'Ciber Esmeralda (HUD Cuántico)',
      desc: 'Interfaz de consola futurista en verde láser y acentos ámbar. Impacto total para efectivo y sorteos rápidos.',
      isDark: true,
      colors: {
        color_primary: '#00e5a0',
        color_secondary: '#0f2930',
        color_accent: '#fbbf24',
        color_bg: '#030b0d',
        color_surface: '#09181d',
        color_text: '#ecfeff',
      },
    },
    'clean-light': {
      name: 'Blanco Aeroespacial (Lab 2030)',
      desc: 'Estética minimalista de laboratorio futurista con cristal perlado y azul orbital. Ultra limpio y confiable.',
      isDark: false,
      colors: {
        color_primary: '#0284c7',
        color_secondary: '#dbe7f3',
        color_accent: '#059669',
        color_bg: '#edf2f7',
        color_surface: '#ffffff',
        color_text: '#0b1324',
      },
    },
    'editorial-bold': {
      name: 'Apex Turboracing (Carbono)',
      desc: 'Fibra de carbono oscura y rojo hiperauto con botones biselados. Adrenalina pura para autos y motos.',
      isDark: true,
      colors: {
        color_primary: '#ff2e4c',
        color_secondary: '#202532',
        color_accent: '#f59e0b',
        color_bg: '#08090c',
        color_surface: '#12151c',
        color_text: '#f8fafc',
      },
    },
    'warm-classic': {
      name: 'Horizonte Cromo (Zafiro & Cian)',
      desc: 'Zafiro espacial con cian eléctrico y cobre digital. Estética de transmisión televisiva futurista.',
      isDark: true,
      colors: {
        color_primary: '#06b6d4',
        color_secondary: '#122947',
        color_accent: '#fb923c',
        color_bg: '#06101f',
        color_surface: '#0c1b31',
        color_text: '#f0f9ff',
      },
    },
  };

  function hexToRgb(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    if (clean.length !== 6) return { r: 245, g: 184, b: 46 };
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }

  function contrastColor(hex) {
    const { r, g, b } = hexToRgb(hex);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.58 ? '#06080d' : '#ffffff';
  }

  function isColorDark(hex) {
    const { r, g, b } = hexToRgb(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5;
  }

  function apply(settings) {
    if (!settings) return;
    const root = document.documentElement;
    const themeKey = THEME_PRESETS[settings.theme_style] ? settings.theme_style : 'luxury-dark';
    root.setAttribute('data-theme', themeKey);

    const customProps = [
      '--primary', '--primary-contrast', '--secondary', '--accent',
      '--bg', '--surface', '--surface-solid', '--surface-elevated', '--surface-subtle',
      '--text', '--text-muted', '--border', '--border-strong', '--header-bg', '--hero-glow',
    ];
    customProps.forEach((p) => root.style.removeProperty(p));

    const useCustom = String(settings.use_custom_colors || '0') === '1';
    if (useCustom) {
      const primary = settings.color_primary || '#f5b82e';
      const secondary = settings.color_secondary || '#152033';
      const accent = settings.color_accent || '#00e5a0';
      const bg = settings.color_bg || '#06080d';
      const surface = settings.color_surface || '#0e131e';
      const text = settings.color_text || '#f8fafc';
      const darkBg = isColorDark(bg);
      const bgRgb = hexToRgb(bg);
      const surfRgb = hexToRgb(surface);
      const priRgb = hexToRgb(primary);
      const accRgb = hexToRgb(accent);

      root.style.setProperty('--primary', primary);
      root.style.setProperty('--primary-contrast', contrastColor(primary));
      root.style.setProperty('--secondary', secondary);
      root.style.setProperty('--accent', accent);
      root.style.setProperty('--bg', bg);
      root.style.setProperty('--surface', `rgba(${surfRgb.r}, ${surfRgb.g}, ${surfRgb.b}, 0.88)`);
      root.style.setProperty('--surface-solid', surface);
      root.style.setProperty('--surface-elevated', surface);
      root.style.setProperty('--surface-subtle', darkBg ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.045)');
      root.style.setProperty('--text', text);
      root.style.setProperty('--text-muted', darkBg ? 'rgba(248,250,252,0.66)' : 'rgba(15,23,42,0.62)');
      root.style.setProperty('--border', darkBg ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)');
      root.style.setProperty('--border-strong', `rgba(${priRgb.r}, ${priRgb.g}, ${priRgb.b}, 0.36)`);
      root.style.setProperty('--header-bg', `rgba(${bgRgb.r}, ${bgRgb.g}, ${bgRgb.b}, 0.86)`);
      root.style.setProperty(
        '--hero-glow',
        `radial-gradient(680px 380px at 82% 8%, rgba(${priRgb.r}, ${priRgb.g}, ${priRgb.b}, 0.16), transparent 70%), radial-gradient(500px 300px at 14% 20%, rgba(${accRgb.r}, ${accRgb.g}, ${accRgb.b}, 0.1), transparent 72%)`
      );
    }

    if (settings.favicon_url && isSafeMediaUrl(settings.favicon_url)) {
      let link = document.querySelector('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = settings.favicon_url;
    }

    const darkSurface = useCustom
      ? isColorDark(settings.color_bg || '#06080d')
      : THEME_PRESETS[themeKey].isDark;
    const rawLogo = darkSurface
      ? (settings.logo_dark_url || settings.logo_url || '')
      : (settings.logo_url || settings.logo_dark_url || '');
    const chosenLogo = isSafeMediaUrl(rawLogo) ? rawLogo : '';
    const brandName = settings.brand_name || 'VP TE PREMIA';
    const initial = brandName.trim().charAt(0).toUpperCase() || 'V';

    document.querySelectorAll('[data-brand-slot]').forEach((slot) => {
      if (chosenLogo) {
        slot.innerHTML = `<img src="${escapeHtml(chosenLogo)}" alt="${escapeHtml(brandName)}" class="brand-logo-img">`;
      } else {
        slot.innerHTML = `<span class="brand-monogram">${escapeHtml(initial)}</span><span class="brand-wordmark">${escapeHtml(brandName)}</span>`;
      }
    });
  }

  function isSafeMediaUrl(url) {
    const s = String(url || '').trim();
    if (!s || /[\r\n"'<>]/.test(s) || s.includes('..')) return false;
    if (/^(assets|uploads)\/[a-zA-Z0-9/_.-]+(\?v=[a-zA-Z0-9._-]+)?$/.test(s)) return true;
    if (/^https:\/\/[^\s"'<>]+$/i.test(s)) return true;
    if (/^data:image\/(png|jpeg|jpg|webp|gif|x-icon);base64,[a-zA-Z0-9+/=]+$/i.test(s)) return true;
    return false;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function confirmDialog({
    title = 'Confirmar acción',
    message = '¿Deseas continuar con esta acción?',
    confirmText = 'Sí, continuar',
    cancelText = 'Cancelar',
    tone = 'primary', // 'primary' | 'warning' | 'danger'
  } = {}) {
    return new Promise((resolve) => {
      let modal = document.getElementById('sysConfirmDialog');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'sysConfirmDialog';
        modal.className = 'modal-backdrop sys-dialog-backdrop';
        modal.setAttribute('role', 'alertdialog');
        modal.setAttribute('aria-modal', 'true');
        modal.innerHTML = `
          <div class="modal-sheet sys-dialog-sheet">
            <div class="modal-body" style="padding-top:26px;">
              <div class="sys-dialog-icon" id="sysDlgIcon"></div>
              <h3 class="sys-dialog-title" id="sysDlgTitle"></h3>
              <p class="sys-dialog-msg" id="sysDlgMsg"></p>
            </div>
            <div class="modal-foot">
              <div class="sys-dialog-actions">
                <button type="button" class="btn btn-secondary btn-block" id="sysDlgCancel">Cancelar</button>
                <button type="button" class="btn btn-primary btn-block" id="sysDlgOk">Continuar</button>
              </div>
            </div>
          </div>
        `;
        document.body.appendChild(modal);
      }

      const icons = {
        danger: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
        warning: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
        primary: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
      };

      const safeTone = ['danger', 'warning', 'primary'].includes(tone) ? tone : 'primary';
      const iconEl = modal.querySelector('#sysDlgIcon');
      const titleEl = modal.querySelector('#sysDlgTitle');
      const msgEl = modal.querySelector('#sysDlgMsg');
      const btnCancel = modal.querySelector('#sysDlgCancel');
      const btnOk = modal.querySelector('#sysDlgOk');

      iconEl.className = `sys-dialog-icon ${safeTone}`;
      iconEl.innerHTML = icons[safeTone];
      titleEl.textContent = title;
      msgEl.textContent = message;
      btnCancel.textContent = cancelText;
      btnOk.textContent = confirmText;
      btnOk.className = safeTone === 'danger' ? 'btn sys-btn-danger btn-block' : 'btn btn-primary btn-block';

      const cleanup = (answer) => {
        modal.classList.remove('open');
        btnCancel.onclick = null;
        btnOk.onclick = null;
        modal.onclick = null;
        document.removeEventListener('keydown', onKey);
        resolve(answer);
      };

      const onKey = (e) => {
        if (e.key === 'Escape') cleanup(false);
      };

      btnCancel.onclick = () => cleanup(false);
      btnOk.onclick = () => cleanup(true);
      modal.onclick = (e) => { if (e.target === modal) cleanup(false); };
      document.addEventListener('keydown', onKey);

      modal.classList.add('open');
    });
  }

  return { THEME_PRESETS, apply, contrastColor, isColorDark, isSafeMediaUrl, confirmDialog };
})();
