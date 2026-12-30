/**
 * StorefrontApp — Tienda pública 100% responsiva (mobile-first)
 */
(function () {
  const state = {
    settings: {},
    raffles: [],
    topBuyers: {},
    banks: [],
    winners: [],
    activeCategory: 'all',
    selectedRaffle: null,
    selectedBankId: null,
    promoterCode: '',
    countdownTimer: null,
    livePollTimer: null,
    lastStatusSig: '',
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function money(val) {
    const sym = state.settings.currency_symbol || 'RD$';
    return `${sym}${Number(val || 0).toLocaleString('es-DO', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  }

  function showToast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function categoryLabel(cat) {
    const map = { autos: 'Autos', motos: 'Motos', efectivo: 'Efectivo', tech: 'Tecnología', otros: 'Especial' };
    return map[cat] || cat;
  }

  function isRaffleSoldOut(r) {
    if (!r) return true;
    const total = Math.max(1, Number(r.total_tickets || 1));
    const sold = Number(r.sold_count || 0);
    return Boolean(r.is_sold_out) || sold >= total || Number(r.available_count || 0) <= 0;
  }

  function isRaffleDrawingLive(r) {
    return Boolean(r && r.status === 'active' && r.is_drawing_live);
  }

  function buildStatusSignature(list) {
    return (list || []).map((r) => `${r.id}:${r.status}:${r.is_drawing_live ? 1 : 0}:${r.is_sold_out ? 1 : 0}:${r.sold_count}`).join('|');
  }

  async function refreshStorefrontData() {
    const data = await window.ApiClient.request('public', 'bootstrap');
    if (!data || !data.ok) return false;
    state.settings = data.settings || {};
    state.raffles = data.raffles || [];
    state.topBuyers = data.top_buyers || {};
    state.banks = data.banks || [];
    state.winners = data.winners || [];
    state.lastStatusSig = buildStatusSignature(state.raffles);

    window.ThemeEngine.apply(state.settings);
    applyCopy(data.stats || {});
    renderLiveDrawBanner();
    renderFeatured();
    renderTicker();
    renderRaffles();
    renderTopBuyers();
    renderWinners();
    return true;
  }

  function startLiveStatusSync() {
    clearInterval(state.livePollTimer);
    const checkNow = async () => {
      try {
        const res = await window.ApiClient.request('public', 'live_status');
        if (!res || !res.ok) return;
        const sig = buildStatusSignature(res.raffles_status || []);
        if (sig && sig !== state.lastStatusSig) {
          await refreshStorefrontData();
        }
      } catch (_) {}
    };
    state.livePollTimer = setInterval(checkNow, 5000);
    window.addEventListener('storage', () => {
      if (window.ApiClient.getMode() === 'demo') {
        checkNow();
      }
    });
  }

  function renderLiveDrawBanner() {
    const banner = $('#liveDrawBanner');
    const textEl = $('#liveDrawBannerText');
    const topCd = $('#topCountdownBar');
    if (!banner || !textEl) return;

    const liveList = state.raffles.filter((r) => isRaffleDrawingLive(r));
    if (liveList.length > 0) {
      const names = liveList.map((r) => `"${r.title}"`).join(' · ');
      textEl.textContent = `Actualmente sorteando en vivo: ${names} — Compras cerradas durante el sorteo.`;
      banner.style.display = 'block';
      if (topCd) topCd.style.display = 'none';
    } else {
      banner.style.display = 'none';
      if (topCd) {
        topCd.style.display = String(state.settings.show_top_countdown ?? '1') === '1' ? '' : 'none';
      }
    }
  }

  async function init() {
    // Capturar código de promotor/influencer (?ref=carlos) y conservar en la sesión
    const params = new URLSearchParams(window.location.search);
    const refParam = (params.get('ref') || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (refParam) {
      sessionStorage.setItem('sorteos_ref_code', refParam);
    }
    state.promoterCode = sessionStorage.getItem('sorteos_ref_code') || '';

    const ok = await refreshStorefrontData();
    if (!ok) {
      showToast('No se pudieron cargar las rifas.');
      return;
    }

    if (window.ApiClient.getMode() === 'demo') {
      const demoBar = $('#demoBar');
      if (demoBar) demoBar.classList.add('visible');
    }

    bindEvents();
    startLiveStatusSync();

    // Si el usuario escaneó el QR de un Pase Digital VIP (?verify=8095551101)
    const verifyParam = (params.get('verify') || '').trim();
    if (verifyParam) {
      $('#verifyPhoneInput').value = verifyParam;
      runVerify(verifyParam);
      const vSec = document.getElementById('verificar');
      if (vSec) setTimeout(() => vSec.scrollIntoView({ behavior: 'smooth' }), 250);
    }
  }

  function applyCopy(stats) {
    const s = state.settings;
    document.title = s.seo_title || `${s.brand_name || 'VP Te Premia'} — Rifas y Sorteos Verificados`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && s.seo_description) metaDesc.setAttribute('content', s.seo_description);

    const countryEl = $('#heroCountry');
    if (countryEl) countryEl.textContent = `${s.country_label || 'República Dominicana · EE. UU.'} · Sorteos Verificados`;
    const tagEl = $('#heroTagline');
    if (tagEl) tagEl.textContent = s.brand_tagline || 'Gana Premios Reales con VP Te Premia';
    const subEl = $('#heroSubtitle');
    if (subEl) subEl.textContent = s.brand_subtitle || '';
    const mT = $('#metricTickets');
    if (mT) mT.textContent = `${Math.max(stats.tickets_sold || 0, 1)}+`;
    const mW = $('#metricWinners');
    if (mW) mW.textContent = `${Math.max(stats.winners_count || 0, 1)}+`;
    const mV = $('#metricValidation');
    if (mV) mV.textContent = s.validation_hours || '24h';

    const fLoc = $('#footerLocation');
    if (fLoc) fLoc.textContent = s.location_text || '';
    const fEmail = $('#footerEmail');
    if (fEmail) fEmail.textContent = s.contact_email || '';
    const fIg = $('#footerIg');
    if (fIg) fIg.textContent = [s.instagram_handle, s.tiktok_handle].filter(Boolean).join(' · ');
    const fCopy = $('#footerCopy');
    if (fCopy) fCopy.textContent = `© ${new Date().getFullYear()} ${s.brand_name || 'VP Te Premia'}. Todos los derechos reservados.`;
    const tbNote = $('#topBuyersNote');
    if (tbNote && s.top_buyers_prize_note) tbNote.textContent = s.top_buyers_prize_note;

    const sampleTip = $('#verifySampleTip');
    if (sampleTip) sampleTip.style.display = window.ApiClient.getMode() === 'demo' ? 'block' : 'none';

    const toggleVis = (sel, key) => {
      const el = $(sel);
      if (el) el.style.display = String(s[key] ?? '1') === '1' ? '' : 'none';
    };
    toggleVis('#topCountdownBar', 'show_top_countdown');
    toggleVis('.lucky-stubs-row', 'show_lucky_stubs');
    toggleVis('.ticker-wrap', 'show_ticker');
    toggleVis('#como-funciona', 'show_how_it_works');
    toggleVis('#top-compradores', 'show_top_buyers');
    toggleVis('#ganadores', 'show_winners_section');
    toggleVis('#waFab', 'show_whatsapp_fab');

    const split = $('#communitySplit');
    if (split) {
      split.classList.toggle('is-single', String(s.show_top_buyers ?? '1') !== '1');
    }

    // Modo mantenimiento configurable desde el backend
    const maint = $('#maintenanceBanner');
    if (String(s.maintenance_mode || '0') === '1') {
      if (maint) {
        $('#maintenanceMsg').textContent = s.maintenance_message || 'Estamos preparando el próximo sorteo.';
        maint.style.display = 'grid';
      }
      const mainEl = $('#inicio');
      if (mainEl) mainEl.style.display = 'none';
    } else {
      if (maint) maint.style.display = 'none';
      const mainEl = $('#inicio');
      if (mainEl) mainEl.style.display = '';
    }

    const waClean = String(s.whatsapp_number || '').replace(/\D+/g, '');
    if (waClean && $('#waFab')) {
      $('#waFab').href = `https://wa.me/${waClean}?text=${encodeURIComponent(`Hola ${s.brand_name || ''}, quiero información sobre las rifas activas.`)}`;
    }
  }

  function buildGoldenPrizesHtml(r) {
    const prizes = Array.isArray(r.golden_hidden_prizes) ? r.golden_hidden_prizes.filter(Boolean) : [];
    const count = prizes.length || Number(r.golden_remaining || 0);
    if (count <= 0) return '';
    const title = count === 1 ? '1 Boleto Oculto Premiado' : `${count} Boletos Ocultos Premiados`;
    let chipsHtml = '';
    if (prizes.length) {
      const grouped = new Map();
      prizes.forEach((lbl) => {
        const key = String(lbl).trim();
        grouped.set(key, (grouped.get(key) || 0) + 1);
      });
      const chips = [];
      grouped.forEach((qty, lbl) => {
        const cleanLbl = lbl.replace(/^Bono\s+Instant[aá]neo\s+/i, '').trim() || lbl;
        const text = qty > 1 ? `${cleanLbl} c/u` : cleanLbl;
        chips.push(`<span class="golden-ribbon-pill">${esc(text)}</span>`);
      });
      chipsHtml = `<div class="golden-ribbon-pills">${chips.join('')}</div>`;
    }
    return `
      <div class="golden-ribbon">
        <div class="golden-ribbon-left">
          <span class="golden-ribbon-ico" aria-hidden="true">✨</span>
          <div class="golden-ribbon-copy">
            <strong>${esc(title)}</strong>
            <span>Premio instantáneo al azar</span>
          </div>
        </div>
        ${chipsHtml}
      </div>
    `;
  }

  function buildMultiPrizesHtml(raffle) {
    const list = Array.isArray(raffle && raffle.prizes) ? raffle.prizes : [];
    if (list.length <= 1) return '';
    const medals = ['🥇', '🥈', '🥉'];
    return `
      <div class="raffle-podium">
        <div class="raffle-podium-head">
          <span>🏆 Premios del Sorteo</span>
          <span class="raffle-podium-count">${list.length} ganadores</span>
        </div>
        <div class="raffle-podium-list">
          ${list.map((p, idx) => `
            <div class="raffle-podium-row ${idx === 0 ? 'is-first' : ''}">
              <span class="raffle-podium-rank">
                <span class="podium-medal" aria-hidden="true">${medals[idx] || '🎁'}</span>
                <span>${esc(p.label || `${idx + 1}to Lugar`)}</span>
              </span>
              <span class="raffle-podium-prize">${esc(p.title)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderFeatured() {
    const activeRaffles = state.raffles.filter((r) => r.status === 'active');
    const feat = activeRaffles.find((r) => isRaffleDrawingLive(r))
      || activeRaffles.find((r) => r.is_featured)
      || activeRaffles[0];
    if (!feat) {
      state.featuredRaffleId = null;
      $('#featuredCard').style.display = 'none';
      const heroBtn = $('#heroBuyBtn');
      if (heroBtn) heroBtn.style.display = 'none';
      return;
    }
    state.featuredRaffleId = feat.id;
    $('#featuredCard').style.display = 'block';
    $('#featImg').src = feat.image_url;
    $('#featImg').alt = feat.title;
    const priceEl = $('#featPrice');
    if (priceEl) {
      priceEl.innerHTML = `<strong>${esc(money(feat.ticket_price))}</strong><span>/ boleto</span>`;
    }
    const badgeEl = $('#featPrizesBadge');
    if (badgeEl) {
      badgeEl.textContent = feat.prizes_count > 1 ? `${feat.prizes_count} Lugares Premiados` : 'Premio Mayor';
    }
    $('#featTitle').textContent = feat.title;
    const descEl = $('#featDesc');
    const hasMultiPrizes = Array.isArray(feat.prizes) && feat.prizes.length > 1;
    if (descEl) {
      if (hasMultiPrizes) {
        descEl.style.display = 'none';
        descEl.textContent = '';
      } else {
        descEl.style.display = '';
        descEl.textContent = feat.description || '';
      }
    }

    const featPct = Math.max(0, Math.min(100, Number(feat.percent_sold || 0)));
    const liveNow = isRaffleDrawingLive(feat);
    const soldOut = isRaffleSoldOut(feat);

    const statusTag = $('#featStatusTag');
    const liveNotice = $('#featLiveNotice');
    const placesBox = $('#featPlacesBox');
    const goldenBox = $('#featGoldenBox');
    const buyBtn = $('#featBuyBtn');
    const heroBuyBtn = $('#heroBuyBtn');
    const cdEl = $('#featCountdown');

    if (placesBox) {
      const pHtml = buildMultiPrizesHtml(feat);
      placesBox.innerHTML = pHtml;
      placesBox.style.display = pHtml ? 'block' : 'none';
    }

    if (goldenBox) {
      const gHtml = (!liveNow && !soldOut) ? buildGoldenPrizesHtml(feat) : '';
      goldenBox.innerHTML = gHtml;
      goldenBox.style.display = gHtml ? 'block' : 'none';
    }

    const milestoneEl = $('#featMilestoneStrip');
    if (liveNow) {
      if (statusTag) { statusTag.textContent = '🔴 SORTEANDO EN VIVO'; statusTag.className = 'media-tag is-live'; }
      if (liveNotice) {
        liveNotice.className = 'live-status-strip';
        liveNotice.style.display = 'flex';
        liveNotice.innerHTML = `<span class="live-pulse-dot" style="background:#ff4d6d;"></span><span>Actualmente sorteando en vivo — Las compras están cerradas.</span>`;
      }
      if (cdEl) cdEl.style.display = 'none';
      if (milestoneEl) milestoneEl.style.display = 'none';
      $('#featAvail').textContent = '🔴 Sorteando en vivo ahora';
      buyBtn.disabled = true;
      buyBtn.textContent = '🔴 Sorteando en Vivo Ahora';
      buyBtn.onclick = null;
      if (heroBuyBtn) {
        heroBuyBtn.disabled = true;
        heroBuyBtn.textContent = '🔴 Sorteando en Vivo';
        heroBuyBtn.onclick = null;
      }
    } else if (soldOut) {
      if (statusTag) { statusTag.textContent = '100% AGOTADA'; statusTag.className = 'media-tag is-soldout'; }
      if (liveNotice) {
        liveNotice.className = 'soldout-status-strip';
        liveNotice.style.display = 'flex';
        liveNotice.textContent = '✓ 100% de boletos vendidos — Esperando inicio del sorteo.';
      }
      if (cdEl) cdEl.style.display = '';
      $('#featAvail').textContent = '100% Agotado · Compras cerradas';
      buyBtn.disabled = true;
      buyBtn.textContent = 'Boletos Agotados (100%)';
      buyBtn.onclick = null;
      if (heroBuyBtn) {
        heroBuyBtn.disabled = true;
        heroBuyBtn.textContent = 'Boletos Agotados (100%)';
        heroBuyBtn.onclick = null;
      }
    } else {
      const effectiveMode = feat.urn_mode && feat.urn_mode !== 'inherit' ? feat.urn_mode : (state.settings.default_urn_mode || 'tombola');
      const isPhysical = effectiveMode === 'physical_tombola';
      if (statusTag) {
        statusTag.innerHTML = `<span class="media-live-dot" aria-hidden="true"></span>${isPhysical ? 'Tómbola Física · Activa' : 'Rifa Activa'}`;
        statusTag.className = 'media-tag';
      }
      if (liveNotice) liveNotice.style.display = 'none';
      if (cdEl) cdEl.style.display = '';
      const minT = Math.max(1, Number(feat.min_tickets || 1));
      $('#featAvail').textContent = isPhysical
        ? (minT > 1 ? `🎟️ Tómbola física · Mín. ${minT} boletos` : '🎟️ Boleto físico en tómbola')
        : (minT > 1 ? `⚡ Compra mínima: ${minT} boletos` : '⚡ Disponible ahora');
      buyBtn.disabled = false;
      buyBtn.textContent = `🎟️ Comprar Boletos · ${money(feat.ticket_price)}`;
      buyBtn.onclick = () => openBuyModal(feat.id);
      if (heroBuyBtn) {
        heroBuyBtn.style.display = '';
        heroBuyBtn.disabled = false;
        heroBuyBtn.textContent = `🎟️ Comprar Boletos · ${money(feat.ticket_price)}`;
        heroBuyBtn.onclick = () => openBuyModal(feat.id);
      }
    }

    $('#featPct').textContent = `${featPct}% vendido`;
    $('#featBar').style.width = `${Math.max(featPct, featPct > 0 ? 3 : 0)}%`;

    const effectiveCountdown = (feat.early_draw_enabled && feat.early_draw_at) ? feat.early_draw_at : feat.draw_date;
    startCountdown(effectiveCountdown, feat.draw_date || 'Al completarse el 100% vendido', liveNow);
  }

  function startCountdown(dateStr, fallbackLabel, isLiveNow) {
    clearInterval(state.countdownTimer);
    const target = dateStr ? new Date(String(dateStr).replace(' ', 'T')).getTime() : NaN;
    const cdEl = $('#featCountdown');
    const milestoneEl = $('#featMilestoneStrip');
    const topBar = $('#topCountdownBar');
    const topPills = $('#topCountdownPills');
    const topStatus = $('#topCountdownStatus');
    const topLabel = $('#topCountdownLabel');

    if (isNaN(target)) {
      const labelText = String(fallbackLabel || 'Al completarse el 100% vendido').trim();
      if (cdEl) cdEl.style.display = 'none';
      if (topBar) topBar.style.display = 'none';
      if (milestoneEl) {
        if (isLiveNow) {
          milestoneEl.style.display = 'none';
        } else {
          milestoneEl.style.display = 'flex';
          const cleanMilestone = labelText.toLowerCase().startsWith('al ')
            ? labelText.charAt(0).toLowerCase() + labelText.slice(1)
            : `— ${labelText}`;
          milestoneEl.innerHTML = `<span aria-hidden="true">🎯</span><span><strong>Sin fecha fija:</strong> Sorteo en vivo ${esc(cleanMilestone)}</span>`;
        }
      }
      return;
    }

    if (topBar && String(state.settings.show_top_countdown ?? '1') === '1') {
      topBar.style.display = '';
    }
    if (cdEl && !isLiveNow) cdEl.style.display = '';
    if (milestoneEl) milestoneEl.style.display = 'none';
    if (topPills) topPills.style.display = 'inline-flex';
    if (topLabel) topLabel.textContent = 'Próximo Sorteo en Vivo:';
    if (topStatus) topStatus.style.display = 'none';

    const setUnit = (k, val) => {
      const cardEl = document.querySelector(`[data-cd="${k}"]`);
      if (cardEl) cardEl.textContent = val;
      const topEl = document.querySelector(`[data-top-cd="${k}"]`);
      if (topEl) topEl.textContent = val;
    };
    const update = () => {
      const diff = Math.max(0, target - Date.now());
      const d = String(Math.floor(diff / 86400000)).padStart(2, '0');
      const h = String(Math.floor((diff % 86400000) / 3600000)).padStart(2, '0');
      const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
      const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
      setUnit('d', d);
      setUnit('h', h);
      setUnit('m', m);
      setUnit('s', s);
    };
    update();
    state.countdownTimer = setInterval(update, 1000);
  }

  function renderTicker() {
    const items = [];
    state.raffles.filter((r) => isRaffleDrawingLive(r)).forEach((r) => {
      items.push(`<span class="ticker-item"><span class="ticker-dot" style="background:#ff4d6d;"></span><strong>🔴 SORTEANDO EN VIVO:</strong> ${esc(r.title)}</span>`);
    });

    // Mostrar bancos aceptados y garantías (sin repetir premios ni ganadores ya visibles en la página)
    const bankNames = [];
    const seen = new Set();
    (state.banks || []).forEach((b) => {
      const clean = String(b.bank_name || '').replace(/\s*\((RD\$|US\$)\)\s*/g, '').trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        bankNames.push(clean);
      }
    });
    if (bankNames.length) {
      bankNames.forEach((bn) => {
        items.push(`<span class="ticker-item"><span class="ticker-dot"></span><strong>${esc(bn)}</strong></span>`);
      });
    }
    items.push(`<span class="ticker-item"><span class="ticker-dot"></span><strong>🇩🇴 RD &amp; 🇺🇸 EE. UU.</strong> Pagos directos</span>`);
    items.push(`<span class="ticker-item"><span class="ticker-dot"></span><strong>🔒 Asignación Aleatoria</strong> Verificable</span>`);
    items.push(`<span class="ticker-item"><span class="ticker-dot"></span><strong>🎥 Urna Digital</strong> En vivo</span>`);

    const html = items.join('');
    const track = $('#tickerTrack');
    if (track) track.innerHTML = html + html;
  }

  function renderRaffles() {
    const section = $('#rifas');
    const grid = $('#rafflesGrid');
    const navLink = $('#navRifasLink');
    const activeAll = state.raffles.filter((r) => r.status === 'active');
    // Evitar duplicar la rifa destacada que ya protagoniza el Hero
    const others = activeAll.filter((r) => r.id !== state.featuredRaffleId);

    if (!others.length) {
      if (section) section.style.display = 'none';
      if (navLink) {
        navLink.setAttribute('href', '#inicio');
        navLink.textContent = 'Sorteo';
      }
      return;
    }

    if (section) section.style.display = '';
    if (navLink) {
      navLink.setAttribute('href', '#rifas');
      navLink.textContent = 'Sorteos';
    }

    const uniqueCats = new Set(others.map((r) => r.category));
    const filtersRow = $('#categoryFilters');
    if (filtersRow) {
      if (uniqueCats.size <= 1) {
        filtersRow.style.display = 'none';
        state.activeCategory = 'all';
      } else {
        filtersRow.style.display = '';
      }
    }

    const filtered = others.filter((r) => state.activeCategory === 'all' || r.category === state.activeCategory);
    grid.classList.toggle('is-single', filtered.length === 1);

    if (!filtered.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">No hay rifas activas en esta categoría por ahora.</div>`;
      return;
    }

    grid.innerHTML = filtered.map((r) => {
      const pct = Math.max(0, Math.min(100, Number(r.percent_sold || 0)));
      const liveNow = isRaffleDrawingLive(r);
      const soldOut = isRaffleSoldOut(r);
      const locked = liveNow || soldOut;

      const mediaTagHtml = liveNow
        ? `<span class="media-tag is-live">🔴 SORTEANDO EN VIVO</span>`
        : soldOut
          ? `<span class="media-tag is-soldout">100% AGOTADA</span>`
          : `<span class="media-tag">${esc(categoryLabel(r.category))}</span>`;

      const statusStripHtml = liveNow
        ? `<div class="live-status-strip"><span class="live-pulse-dot" style="background:#ff4d6d;"></span><span>Actualmente sorteando en vivo — Compras cerradas</span></div>`
        : soldOut
          ? `<div class="soldout-status-strip">✓ 100% vendido — Ya no acepta nuevas compras</div>`
          : '';

      const availLabel = liveNow
        ? '🔴 En sorteo en vivo'
        : soldOut
          ? '100% Agotada'
          : 'Disponible ahora';

      const btnLabel = liveNow
        ? '🔴 Sorteando en Vivo'
        : soldOut
          ? 'Agotado (100%)'
          : 'Comprar Boletos';

      const hasMulti = Array.isArray(r.prizes) && r.prizes.length > 1;

      return `
      <article class="raffle-card">
        <div class="raffle-thumb">
          <img src="${esc(r.image_url)}" alt="${esc(r.title)}" decoding="async">
          ${mediaTagHtml}
          ${r.prizes_count > 1 ? `<span class="media-prize-count">${r.prizes_count} Lugares</span>` : ''}
        </div>
        <div class="raffle-body">
          <div class="raffle-meta">
            <span class="raffle-cat">Asignación al azar</span>
            <span>Sorteo: ${esc(r.draw_date || 'Por confirmar')}</span>
          </div>
          <h3 class="raffle-title">${esc(r.title)}</h3>
          ${!hasMulti ? `<p class="raffle-desc">${esc(r.description)}</p>` : ''}
          ${statusStripHtml}
          ${buildMultiPrizesHtml(r)}
          ${!locked ? buildGoldenPrizesHtml(r) : ''}
          <div class="progress-block" style="margin-top:12px;">
            <div class="progress-head">
              <span class="progress-status">${availLabel}</span>
              <span>${pct}% vendido</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>
          </div>
          <div class="raffle-footer">
            <div class="price-stack">
              <div class="price-num">${money(r.ticket_price)}</div>
              <div class="price-lbl">por 1 boleto</div>
            </div>
            <button class="btn btn-primary btn-sm" type="button" data-buy-raffle="${r.id}" ${locked ? 'disabled' : ''}>
              ${btnLabel}
            </button>
          </div>
        </div>
      </article>
    `;
    }).join('');

    grid.querySelectorAll('[data-buy-raffle]').forEach((btn) => {
      btn.addEventListener('click', () => openBuyModal(Number(btn.dataset.buyRaffle)));
    });
  }

  function renderTopBuyers() {
    const sel = $('#topBuyersRaffleSelect');
    const list = $('#topBuyersList');
    if (!sel || !list) return;
    const activeRaffles = state.raffles.filter((r) => r.status === 'active');
    if (!activeRaffles.length) {
      sel.style.display = 'none';
      list.innerHTML = `<div class="empty-state">Próximamente verás aquí el ranking de compradores.</div>`;
      return;
    }
    sel.style.display = activeRaffles.length <= 1 ? 'none' : '';
    const prevVal = Number(sel.value || 0);
    sel.innerHTML = activeRaffles.map((r) => `<option value="${r.id}">${esc(r.title)}</option>`).join('');
    if (activeRaffles.some((r) => r.id === prevVal)) {
      sel.value = String(prevVal);
    }
    if (!sel._bound) {
      sel._bound = true;
      sel.addEventListener('change', () => renderTopBuyersList(Number(sel.value)));
    }
    renderTopBuyersList(Number(sel.value || activeRaffles[0].id));
  }

  function renderTopBuyersList(raffleId) {
    const list = $('#topBuyersList');
    const rows = (state.topBuyers[raffleId] || []).slice(0, 5);
    if (!rows.length) {
      list.innerHTML = `<div class="empty-state">Sé el primero en liderar el ranking de esta rifa.</div>`;
      return;
    }
    list.innerHTML = rows.map((row, idx) => `
      <div class="leader-row ${idx === 0 ? 'rank-1' : ''}">
        <div class="leader-left">
          <div class="leader-rank">#${idx + 1}</div>
          <div>
            <strong>${esc(row.name)}</strong>
            <div style="font-size:0.75rem;color:var(--text-muted);">${idx === 0 ? 'Líder actual' : 'Participante verificado'}</div>
          </div>
        </div>
        <div class="leader-count">${row.tickets} ${row.tickets === 1 ? 'boleto' : 'boletos'}</div>
      </div>
    `).join('');
  }

  function renderWinners() {
    const grid = $('#winnersGrid');
    if (!state.winners.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">Próximamente publicaremos nuestros ganadores.</div>`;
      return;
    }
    grid.innerHTML = state.winners.map((w) => `
      <article class="winner-card">
        <div class="winner-photo">
          <img src="${esc(w.photo_url || 'assets/images/prize-pickup.jpg')}" alt="${esc(w.winner_name)}" decoding="async">
          <span class="winner-verified-tag">✓ Entregado</span>
          ${w.ticket_number ? `<span class="winner-ticket-tag">Boleto #${esc(w.ticket_number)}</span>` : ''}
        </div>
        <div class="winner-body">
          <h3>${esc(w.winner_name)}</h3>
          <div class="winner-prize">${esc(w.prize_title)}</div>
          <div class="winner-meta">${esc(w.city || '')}${w.city && w.won_date ? ' · ' : ''}${esc(w.won_date || '')}</div>
          <p class="winner-story">${esc(w.story || '')}</p>
        </div>
      </article>
    `).join('');
  }

  function openBuyModal(raffleId) {
    const raffle = state.raffles.find((r) => r.id === raffleId);
    if (!raffle) return;
    if (raffle.status !== 'active') {
      showToast('Esta rifa ya finalizó y no acepta más compras.');
      return;
    }
    if (isRaffleDrawingLive(raffle)) {
      showToast('Esta rifa se está sorteando EN VIVO ahora mismo y no acepta nuevas compras.');
      return;
    }
    if (isRaffleSoldOut(raffle)) {
      showToast('¡Boletos agotados al 100%! Esta rifa ya no acepta compras.');
      return;
    }
    state.selectedRaffle = raffle;

    $('#orderForm').reset();
    $('#orderForm').style.display = 'block';
    $('#orderConfirmation').style.display = 'none';
    $('#buyModalFoot').style.display = 'block';
    $('#receiptPreview').style.display = 'none';
    const dupAlert = $('#checkoutDupAlert');
    if (dupAlert) { dupAlert.style.display = 'none'; dupAlert.innerHTML = ''; }

    const refBanner = $('#checkoutRefBanner');
    if (refBanner) {
      if (state.promoterCode) {
        refBanner.textContent = `Referido oficial activo: @${state.promoterCode}`;
        refBanner.style.display = 'block';
      } else {
        refBanner.style.display = 'none';
      }
    }

    const chkGold = $('#checkoutGoldenBanner');
    if (chkGold) {
      const gHtml = buildGoldenPrizesHtml(raffle);
      chkGold.innerHTML = gHtml;
      chkGold.style.display = gHtml ? 'block' : 'none';
    }

    const avail = Math.max(1, Number(raffle.available_count || 1));
    const rawMin = Math.max(1, Number(raffle.min_tickets || 1));
    const effectiveMin = Math.min(rawMin, avail);
    const effectiveMax = Math.max(effectiveMin, Math.min(Number(raffle.max_tickets || 200), avail));

    $('#buyModalTitle').textContent = raffle.title;
    $('#buyRaffleSubtitle').textContent = `${money(raffle.ticket_price)} por boleto${effectiveMin > 1 ? ` · Compra mínima: ${effectiveMin} boletos` : ''} · Asignación al azar`;
    if ($('#qtyHint')) {
      $('#qtyHint').textContent = effectiveMin > 1
        ? `Compra mínima: ${effectiveMin} boletos (${money(raffle.ticket_price * effectiveMin)}) · Al azar`
        : 'Se asignarán números únicos al azar';
    }

    const qtyInput = $('#qtyInput');
    qtyInput.min = effectiveMin;
    qtyInput.max = effectiveMax;
    const validCombos = (raffle.combos || []).filter((c) => Number(c.qty || 0) >= effectiveMin && Number(c.qty || 0) <= effectiveMax);
    const defaultCombo = validCombos[1] || validCombos[0];
    qtyInput.value = defaultCombo ? defaultCombo.qty : effectiveMin;

    renderCombos(raffle);
    renderCheckoutBanks();
    updateCheckoutSummary();

    $('#buyModal').classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeBuyModal() {
    $('#buyModal').classList.remove('open');
    document.body.style.overflow = '';
  }

  function renderCombos(raffle) {
    const grid = $('#combosGrid');
    const avail = Math.max(1, Number(raffle.available_count || 1));
    const effectiveMin = Math.min(Math.max(1, Number(raffle.min_tickets || 1)), avail);
    const combos = (raffle.combos || []).filter((c) => Number(c.qty || 0) >= effectiveMin);
    const currentQty = Number($('#qtyInput').value);

    grid.innerHTML = combos.map((c) => `
      <button type="button" class="combo-btn ${Number(c.qty) === currentQty ? 'selected' : ''}" data-combo-qty="${c.qty}">
        ${c.badge ? `<span class="combo-badge">${esc(c.badge)}</span>` : ''}
        <div class="combo-qty">${c.qty}</div>
        <div class="combo-lbl">${esc(c.label || 'Boletos')}</div>
      </button>
    `).join('');

    grid.querySelectorAll('[data-combo-qty]').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('#qtyInput').value = btn.dataset.comboQty;
        updateCheckoutSummary();
      });
    });
  }

  function resolveDefaultBankLogo(bankName) {
    const n = String(bankName || '').toLowerCase();
    if (n.includes('popular') && !n.includes('asociaci')) return 'assets/images/banks/popular.png';
    if (n.includes('reservas')) return 'assets/images/banks/banreservas.png';
    if (n.includes('bhd')) return 'assets/images/banks/bhd.png';
    if (n.includes('cibao') || n.includes('acap')) return 'assets/images/banks/cibao.png';
    if (n.includes('fondesa')) return 'assets/images/banks/banfondesa.png';
    if (n.includes('zelle')) return 'assets/images/banks/zelle.svg';
    if (n.includes('td bank') || n === 'td') return 'assets/images/banks/td.svg';
    if (n.includes('chase')) return 'assets/images/banks/chase.svg';
    if (n.includes('capital one')) return 'assets/images/banks/capitalone.svg';
    if (n.includes('bank of america') || n.includes('bofa')) return 'assets/images/banks/bofa.svg';
    if (n.includes('wells fargo')) return 'assets/images/banks/wellsfargo.svg';
    return '';
  }

  function getBankLogoBadgeHtml(bank) {
    const logoSrc = bank.logo_url || resolveDefaultBankLogo(bank.bank_name);
    if (logoSrc) {
      return `<span class="bank-logo-badge has-img"><img src="${esc(logoSrc)}" alt="${esc(bank.bank_name)}" decoding="async"></span>`;
    }
    const name = String(bank.bank_name || '').toLowerCase();
    let bg = 'linear-gradient(135deg,#1e293b,#334155)';
    let fg = '#ffffff';
    let label = String(bank.bank_name || 'BK')
      .replace(/\bbanco\b/gi, '')
      .trim()
      .split(/\s+/)
      .map((w) => w[0] || '')
      .join('')
      .toUpperCase()
      .slice(0, 3) || 'BK';

    if (name.includes('reservas') || name.includes('banreservas')) {
      bg = 'linear-gradient(135deg,#003366,#0055a5)';
      fg = '#fbbf24';
      label = 'BR';
    } else if (name.includes('popular') && !name.includes('asociaci')) {
      bg = 'linear-gradient(135deg,#003b73,#0099d8)';
      fg = '#ffffff';
      label = 'BP';
    } else if (name.includes('bhd')) {
      bg = 'linear-gradient(135deg,#006837,#10b981)';
      fg = '#ffffff';
      label = 'BHD';
    } else if (name.includes('qik')) {
      bg = 'linear-gradient(135deg,#4f46e5,#06b6d4)';
      fg = '#ffffff';
      label = 'Qik';
    } else if (name.includes('cibao') || name.includes('acap')) {
      bg = 'linear-gradient(135deg,#15803d,#22c55e)';
      fg = '#ffffff';
      label = 'AC';
    } else if (name.includes('banfondesa') || name.includes('fondesa')) {
      bg = 'linear-gradient(135deg,#047857,#34d399)';
      fg = '#ffffff';
      label = 'BF';
    } else if (name.includes('apap') || name.includes('asociaci')) {
      bg = 'linear-gradient(135deg,#c8102e,#f59e0b)';
      fg = '#ffffff';
      label = 'AP';
    } else if (name.includes('td bank') || name === 'td') {
      bg = 'linear-gradient(135deg,#16a34a,#22c55e)';
      fg = '#ffffff';
      label = 'TD';
    } else if (name.includes('chase')) {
      bg = 'linear-gradient(135deg,#1d4ed8,#2563eb)';
      fg = '#ffffff';
      label = 'CH';
    } else if (name.includes('capital one')) {
      bg = 'linear-gradient(135deg,#0f2f5f,#d92d20)';
      fg = '#ffffff';
      label = 'C1';
    } else if (name.includes('bank of america') || name.includes('bofa')) {
      bg = 'linear-gradient(135deg,#b91c1c,#1d4ed8)';
      fg = '#ffffff';
      label = 'BA';
    } else if (name.includes('wells fargo')) {
      bg = 'linear-gradient(135deg,#b91c1c,#eab308)';
      fg = '#ffffff';
      label = 'WF';
    } else if (name.includes('scotia')) {
      bg = 'linear-gradient(135deg,#b91c1c,#ef4444)';
      fg = '#ffffff';
      label = 'SB';
    } else if (name.includes('santa cruz')) {
      bg = 'linear-gradient(135deg,#1d4ed8,#3b82f6)';
      fg = '#ffffff';
      label = 'BSC';
    } else if (name.includes('banesco')) {
      bg = 'linear-gradient(135deg,#047857,#16a34a)';
      fg = '#ffffff';
      label = 'BN';
    } else if (name.includes('caribe')) {
      bg = 'linear-gradient(135deg,#0f766e,#14b8a6)';
      fg = '#ffffff';
      label = 'BC';
    } else if (name.includes('promerica')) {
      bg = 'linear-gradient(135deg,#15803d,#22c55e)';
      fg = '#ffffff';
      label = 'PM';
    } else if (name.includes('zelle')) {
      bg = 'linear-gradient(135deg,#5b21b6,#7c3aed)';
      fg = '#ffffff';
      label = 'Z';
    } else if (name.includes('paypal')) {
      bg = 'linear-gradient(135deg,#003087,#0079c1)';
      fg = '#ffffff';
      label = 'PP';
    }

    return `<span class="bank-logo-badge" style="background:${bg};color:${fg};">${esc(label)}</span>`;
  }

  function isUsaBank(b) {
    const hay = `${b.bank_name || ''} ${b.account_type || ''}`.toLowerCase();
    return (
      hay.includes('estados unidos') ||
      hay.includes('ee. uu.') ||
      hay.includes('zelle') ||
      hay.includes('td bank') ||
      hay.includes('chase') ||
      hay.includes('capital one') ||
      hay.includes('bank of america') ||
      hay.includes('bofa') ||
      hay.includes('wells fargo')
    );
  }

  function renderSelectedBankDetail() {
    const slot = $('#checkoutBankDetailSlot');
    if (!slot) return;
    const b = state.banks.find((x) => Number(x.id) === Number(state.selectedBankId));
    if (!b) {
      slot.innerHTML = `<div class="bank-select-hint">👆 Toca el botón de tu banco arriba para ver la cuenta y copiar el número.</div>`;
      return;
    }

    const isEmailOrPhone = String(b.account_number || '').includes('@') || String(b.account_number || '').includes('-');
    const copyLabel = String(b.account_number || '').includes('@') ? 'Copiar correo' : 'Copiar número';

    slot.innerHTML = `
      <div class="bank-detail-card">
        <div class="bank-top">
          <div class="bank-top-left">
            ${getBankLogoBadgeHtml(b)}
            <div>
              <div class="bank-name">${esc(b.bank_name)}</div>
              <div style="font-size:0.75rem;color:var(--text-muted);">${esc(b.account_type)}${b.currency ? ` · ${esc(b.currency)}` : ''}</div>
            </div>
          </div>
          <span class="status-tag approved" style="font-size:0.7rem;">Seleccionado</span>
        </div>
        <div class="bank-acc-row">
          <span style="${isEmailOrPhone ? 'font-size:0.86rem;word-break:break-all;' : ''}">${esc(b.account_number)}</span>
          <button type="button" class="copy-btn" id="btnCopySelectedBank" data-copy="${esc(b.account_number)}">${copyLabel}</button>
        </div>
        <div style="font-size:0.81rem;color:var(--text-muted);">
          Titular: <strong style="color:var(--text);">${esc(b.holder_name)}</strong>${b.holder_id ? ` · Doc: <span style="font-family:var(--font-mono);">${esc(b.holder_id)}</span>` : ''}
        </div>
        ${b.instructions ? `<div style="font-size:0.76rem;color:var(--text-muted);margin-top:5px;">💡 ${esc(b.instructions)}</div>` : ''}
      </div>
    `;

    const copyBtn = $('#btnCopySelectedBank');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const val = copyBtn.dataset.copy;
        try {
          await navigator.clipboard.writeText(val);
        } catch (_) {}
        copyBtn.textContent = '✓ Copiado';
        copyBtn.classList.add('copied');
        showToast('Dato de cuenta copiado al portapapeles');
        setTimeout(() => {
          copyBtn.textContent = copyLabel;
          copyBtn.classList.remove('copied');
        }, 2000);
      });
    }
  }

  function renderCheckoutBanks() {
    const list = $('#checkoutBankList');
    if (!state.banks.length) {
      list.innerHTML = `<div class="empty-state">No hay cuentas bancarias configuradas.</div>`;
      return;
    }
    state.selectedBankId = null;

    const drBanks = state.banks.filter((b) => !isUsaBank(b));
    const usBanks = state.banks.filter((b) => isUsaBank(b));
    const hasBothRegions = drBanks.length > 0 && usBanks.length > 0;
    let activeRegion = 'dr';

    const renderGrid = () => {
      const visibleBanks = hasBothRegions ? (activeRegion === 'us' ? usBanks : drBanks) : state.banks;
      const grid = $('#bankPickerGrid');
      if (!grid) return;
      grid.innerHTML = visibleBanks.map((b) => `
        <button type="button" class="bank-chip-btn ${Number(b.id) === Number(state.selectedBankId) ? 'selected' : ''}" data-bank-id="${b.id}">
          <div class="bank-chip-top">
            ${getBankLogoBadgeHtml(b)}
            <span class="bank-chip-check" aria-hidden="true">✓</span>
          </div>
          <div class="bank-chip-meta">
            <span class="bank-chip-name">${esc(b.bank_name)}</span>
            <span class="bank-chip-sub">${esc(b.currency || b.account_type)}</span>
          </div>
        </button>
      `).join('');

      grid.querySelectorAll('.bank-chip-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.selectedBankId = Number(btn.dataset.bankId);
          grid.querySelectorAll('.bank-chip-btn').forEach((el) => {
            el.classList.toggle('selected', Number(el.dataset.bankId) === state.selectedBankId);
          });
          renderSelectedBankDetail();
        });
      });
    };

    list.innerHTML = `
      ${hasBothRegions ? `
        <div class="bank-region-tabs" id="bankRegionTabs" role="tablist">
          <button type="button" class="bank-region-tab active" data-region="dr">🇩🇴 Rep. Dominicana (${drBanks.length})</button>
          <button type="button" class="bank-region-tab" data-region="us">🇺🇸 Bancos EE. UU. (${usBanks.length})</button>
        </div>
      ` : ''}
      <div class="bank-picker-grid" id="bankPickerGrid"></div>
      <div id="checkoutBankDetailSlot"></div>
    `;

    if (hasBothRegions) {
      list.querySelectorAll('.bank-region-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          activeRegion = tab.dataset.region;
          list.querySelectorAll('.bank-region-tab').forEach((t) => t.classList.toggle('active', t === tab));
          renderGrid();
        });
      });
    }

    renderGrid();
    renderSelectedBankDetail();
  }

  function updateCheckoutSummary() {
    const r = state.selectedRaffle;
    if (!r) return;
    const avail = Math.max(1, Number(r.available_count || 1));
    const min = Math.min(Math.max(1, Number(r.min_tickets || 1)), avail);
    const max = Math.max(min, Math.min(Number(r.max_tickets || 200), avail));
    let qty = Number($('#qtyInput').value) || min;
    qty = Math.max(min, Math.min(max, qty));
    $('#qtyInput').value = qty;

    if ($('#qtyMinus')) $('#qtyMinus').disabled = qty <= min;
    if ($('#qtyPlus')) $('#qtyPlus').disabled = qty >= max;

    $$('#combosGrid .combo-btn').forEach((b) => {
      b.classList.toggle('selected', Number(b.dataset.comboQty) === qty);
    });

    const match = (r.combos || []).find((c) => Number(c.qty) === qty);
    const discPct = match ? Number(match.discount_pct || 0) : 0;
    const subtotal = r.ticket_price * qty;
    const total = subtotal * (1 - discPct / 100);

    $('#summaryDesc').textContent = `${qty} ${qty === 1 ? 'boleto' : 'boletos'} al azar`;
    $('#summaryDiscount').textContent = discPct > 0 ? `Ahorras ${discPct}% (${money(subtotal - total)})` : '';
    $('#summaryTotal').textContent = money(total);
  }

  async function submitOrder() {
    const r = state.selectedRaffle;
    if (!r) return;
    const form = $('#orderForm');
    if (!form.reportValidity()) return;
    const avail = Math.max(1, Number(r.available_count || 1));
    const effectiveMin = Math.min(Math.max(1, Number(r.min_tickets || 1)), avail);
    const chosenQty = Number($('#qtyInput')?.value || 0);
    if (!Number.isFinite(chosenQty) || chosenQty < effectiveMin) {
      showToast(`La compra mínima para esta rifa es de ${effectiveMin} ${effectiveMin === 1 ? 'boleto' : 'boletos'}.`);
      $('#qtyInput').value = effectiveMin;
      updateCheckoutSummary();
      return;
    }
    if (state.banks.length && !state.selectedBankId) {
      showToast('Toca primero el banco al que realizaste tu transferencia.');
      $('#checkoutBankList')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const receiptInput = $('#receiptFile');
    if (receiptInput && (!receiptInput.files || receiptInput.files.length === 0)) {
      showToast('Adjunta la foto o captura de tu comprobante de pago.');
      $('#uploadDropLabel')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const termsChk = $('#acceptTermsChk');
    if (termsChk && !termsChk.checked) {
      showToast('Debes aceptar los Términos y Condiciones para continuar.');
      termsChk.closest('.terms-accept-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const dupAlert = $('#checkoutDupAlert');
    if (dupAlert) { dupAlert.style.display = 'none'; dupAlert.innerHTML = ''; }

    const btn = $('#submitOrderBtn');
    btn.disabled = true;
    btn.textContent = 'Verificando comprobante...';

    try {
      const fd = new FormData(form);
      fd.append('raffle_id', String(r.id));
      fd.append('bank_account_id', String(state.selectedBankId || 0));
      if (state.promoterCode) fd.append('promoter_code', state.promoterCode);

      const res = await window.ApiClient.request('public', 'create_order', { method: 'POST', body: fd });
      if (!res || !res.ok) {
        if (res?.duplicate_blocked && dupAlert) {
          dupAlert.innerHTML = `<strong>🚫 Comprobante repetido detectado</strong>${esc(res.error || 'Este comprobante ya fue utilizado en otro pedido.')}`;
          dupAlert.style.display = 'block';
          dupAlert.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        showToast(res?.error || 'Error al registrar tu compra.');
        return;
      }

      const ord = res.order;
      $('#orderForm').style.display = 'none';
      $('#buyModalFoot').style.display = 'none';
      $('#orderConfirmation').style.display = 'block';

      $('#confCode').textContent = ord.order_code;
      $('#confRaffle').textContent = ord.raffle_title || r.title;
      $('#confQty').textContent = `${ord.quantity} boletos al azar`;
      $('#confTotal').textContent = money(ord.total_amount);

      const waNum = String(state.settings.whatsapp_number || '').replace(/\D+/g, '');
      const custName = $('#custName').value.trim();
      const custPhone = $('#custPhone').value.trim();
      const tpl = state.settings.wa_template_order || 'Hola {marca}! Realicé mi transferencia para la rifa "{rifa}".\nCódigo: {codigo}\nNombre: {nombre}\nBoletos: {cantidad}\nTotal: {total}';
      const waMsg = tpl
        .replace(/\{marca\}/g, state.settings.brand_name || '')
        .replace(/\{rifa\}/g, r.title)
        .replace(/\{codigo\}/g, ord.order_code)
        .replace(/\{nombre\}/g, custName)
        .replace(/\{cantidad\}/g, String(ord.quantity))
        .replace(/\{total\}/g, money(ord.total_amount));
      $('#confWaLink').href = `https://wa.me/${waNum}?text=${encodeURIComponent(waMsg)}`;
      $('#confGoVerify').onclick = () => {
        closeBuyModal();
        $('#verifyPhoneInput').value = custPhone;
        document.getElementById('verificar').scrollIntoView({ behavior: 'smooth' });
        runVerify(custPhone);
      };

      showToast('¡Pedido registrado con éxito!');
      const fresh = await window.ApiClient.request('public', 'bootstrap');
      if (fresh && fresh.ok) {
        state.raffles = fresh.raffles;
        state.topBuyers = fresh.top_buyers || {};
        renderFeatured();
        renderRaffles();
        renderTopBuyers();
      }
    } finally {
      btn.disabled = false;
      btn.textContent = 'Confirmar Transferencia';
    }
  }

  async function runVerify(phone) {
    const box = $('#verifyResults');
    box.innerHTML = `<div style="color:var(--text-muted);font-size:0.9rem;">Buscando tus boletos...</div>`;

    const res = await window.ApiClient.request('public', 'verify_tickets', { query: { phone } });
    if (!res || !res.ok) {
      box.innerHTML = `<div class="empty-state">${esc(res?.error || 'No se pudo consultar.')}</div>`;
      return;
    }

    if (!res.orders || !res.orders.length) {
      box.innerHTML = `<div class="empty-state">No encontramos compras registradas con ese número de WhatsApp.</div>`;
      return;
    }

    const statusLabel = { approved: 'Aprobado', pending: 'En validación', rejected: 'Rechazado' };
    box.innerHTML = res.orders.map((o, idx) => `
      <div class="verify-order-card">
        <div class="verify-order-top">
          <div>
            <strong>${esc(o.raffle_title)}</strong>
            <div style="font-size:0.8rem;color:var(--text-muted);">
              ${esc(o.customer_name)} · Pedido ${esc(o.order_code)} · ${o.quantity} boletos
            </div>
          </div>
          <span class="status-tag ${o.status}">${statusLabel[o.status] || o.status}</span>
        </div>
        ${o.tickets && o.tickets.length
          ? `<div class="ticket-pills">${o.tickets.map((t) => `<span class="ticket-badge">#${esc(t)}</span>`).join('')}</div>`
          : `<div style="font-size:0.84rem;color:var(--text-muted);">${o.status === 'pending' ? 'Tu transferencia está siendo verificada. Al aprobarse verás aquí tus números asignados.' : (esc(o.admin_note) || 'Transferencia no aprobada.')}</div>`
        }
        ${o.golden_hits && o.golden_hits.length
          ? o.golden_hits.map((gh) => `<div class="golden-hit-banner"><strong>★ ¡BOLETO PREMIADO AL INSTANTE!</strong> Tu boleto <strong>#${esc(gh.ticket_number)}</strong> ganó: <strong>${esc(gh.prize_label)}</strong>. Contáctanos por WhatsApp para reclamarlo.</div>`).join('')
          : ''}
        ${o.status === 'approved' && o.tickets && o.tickets.length
          ? `<div style="margin-top:12px;"><button type="button" class="btn btn-secondary btn-sm" data-open-pass="${idx}">Descargar Pase VIP 9:16 (QR)</button></div>`
          : ''}
      </div>
    `).join('');

    box.querySelectorAll('[data-open-pass]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const order = res.orders[Number(btn.dataset.openPass)];
        const base = window.location.origin + window.location.pathname;
        const verifyUrl = `${base}?verify=${encodeURIComponent(res.phone_norm || phone)}#verificar`;
        window.TicketPass.openModal({ order, settings: state.settings, verifyUrl });
      });
    });
  }

  function bindEvents() {
    // Filtros por categoría
    $$('#categoryFilters .filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeCategory = btn.dataset.cat;
        $$('#categoryFilters .filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderRaffles();
      });
    });

    // Stepper cantidad
    $('#qtyMinus').addEventListener('click', () => {
      $('#qtyInput').value = Number($('#qtyInput').value) - 1;
      updateCheckoutSummary();
    });
    $('#qtyPlus').addEventListener('click', () => {
      $('#qtyInput').value = Number($('#qtyInput').value) + 1;
      updateCheckoutSummary();
    });
    $('#qtyInput').addEventListener('input', updateCheckoutSummary);

    // Vista previa comprobante
    $('#receiptFile').addEventListener('change', (e) => {
      const dupAlert = $('#checkoutDupAlert');
      if (dupAlert) { dupAlert.style.display = 'none'; dupAlert.innerHTML = ''; }
      const file = e.target.files[0];
      const prev = $('#receiptPreview');
      if (!file) { prev.style.display = 'none'; return; }
      const reader = new FileReader();
      reader.onload = () => {
        prev.src = reader.result;
        prev.style.display = 'block';
      };
      reader.readAsDataURL(file);
    });

    $('#submitOrderBtn').addEventListener('click', submitOrder);
    $('#closeBuyModal').addEventListener('click', closeBuyModal);
    $('#buyModal').addEventListener('click', (e) => { if (e.target.id === 'buyModal') closeBuyModal(); });

    // Verificador
    $('#verifyForm').addEventListener('submit', (e) => {
      e.preventDefault();
      runVerify($('#verifyPhoneInput').value);
    });
    $('#trySamplePhone').addEventListener('click', () => {
      $('#verifyPhoneInput').value = '8095551101';
      runVerify('8095551101');
    });

    // Legales
    const openTermsModal = (e) => {
      e.preventDefault();
      e.stopPropagation();
      $('#legalTitle').textContent = 'Términos y Condiciones';
      $('#legalContent').textContent = state.settings.terms_text || '';
      $('#legalModal').classList.add('open');
    };
    $('#openTermsBtn').addEventListener('click', openTermsModal);
    const chkTermsBtn = $('#openCheckoutTermsBtn');
    if (chkTermsBtn) chkTermsBtn.addEventListener('click', openTermsModal);
    $('#openPrivacyBtn').addEventListener('click', (e) => {
      e.preventDefault();
      $('#legalTitle').textContent = 'Política de Privacidad';
      $('#legalContent').textContent = state.settings.privacy_text || '';
      $('#legalModal').classList.add('open');
    });
    $('#closeLegalModal').addEventListener('click', () => $('#legalModal').classList.remove('open'));
    $('#legalModal').addEventListener('click', (e) => { if (e.target.id === 'legalModal') $('#legalModal').classList.remove('open'); });

    // Acciones Demo rápidas (solo si los controles existen)
    const themeOrder = ['luxury-dark', 'raffle-energy', 'clean-light', 'editorial-bold', 'warm-classic'];
    const quickThemeBtn = $('#btnQuickTheme');
    if (quickThemeBtn) {
      quickThemeBtn.addEventListener('click', async () => {
        const idx = themeOrder.indexOf(state.settings.theme_style);
        const next = themeOrder[(idx + 1) % themeOrder.length];
        state.settings.theme_style = next;
        state.settings.use_custom_colors = '0';
        window.ThemeEngine.apply(state.settings);
        await window.ApiClient.request('admin', 'save_settings', {
          method: 'POST',
          body: { theme_style: next, use_custom_colors: '0' },
        });
        showToast(`Estilo visual: ${window.ThemeEngine.THEME_PRESETS[next].name}`);
      });
    }
    const resetDemoBtn = $('#btnResetDemo');
    if (resetDemoBtn) {
      resetDemoBtn.addEventListener('click', () => window.ApiClient.resetDemo());
    }

    // Mobile bottom nav active highlight
    $$('.mobile-nav-item').forEach((link) => {
      link.addEventListener('click', () => {
        $$('.mobile-nav-item').forEach((l) => l.classList.remove('active'));
        link.classList.add('active');
      });
    });

    initMotionEngine();
  }

  let revealObserver = null;
  function observeRevealTargets() {
    const targets = $$('.raffle-card, .step-card, .winner-card, .top-buyer-row, .verify-card, .raffle-places-box');
    if (!targets.length) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    if (!revealObserver && 'IntersectionObserver' in window) {
      revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
    }
    targets.forEach((el, idx) => {
      if (el.classList.contains('is-visible')) return;
      el.classList.add('vp-reveal');
      el.style.transitionDelay = `${Math.min(idx % 4, 3) * 65}ms`;
      if (revealObserver) revealObserver.observe(el);
      else el.classList.add('is-visible');
    });
  }

  function animateMetricCount(el) {
    if (!el || el.dataset.animated) return;
    const raw = (el.textContent || '').trim();
    const match = raw.match(/^(\d[\d,.]*)(\+?)$/);
    if (!match) return;
    const target = parseInt(match[1].replace(/[^\d]/g, ''), 10);
    const suffix = match[2] || '';
    if (!target || target <= 1) return;
    el.dataset.animated = '1';
    const start = performance.now();
    const dur = 950;
    function step(now) {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.max(1, Math.round(target * eased));
      el.textContent = `${val.toLocaleString('es-DO')}${suffix}`;
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function initMotionEngine() {
    observeRevealTargets();
    animateMetricCount($('#metricTickets'));
    animateMetricCount($('#metricWinners'));

    // Re-observar tarjetas dinámicas cuando el DOM cambia (filtros, recargas)
    const mutTarget = $('#rafflesGrid');
    if (mutTarget && 'MutationObserver' in window) {
      new MutationObserver(() => observeRevealTargets()).observe(mutTarget, { childList: true });
    }
    const winTarget = $('#winnersGrid');
    if (winTarget && 'MutationObserver' in window) {
      new MutationObserver(() => observeRevealTargets()).observe(winTarget, { childList: true });
    }

    // Pulso visual en la caja de segundos del contador cada segundo
    const secNode = $('#featCountdown [data-cd="s"]');
    if (secNode && 'MutationObserver' in window) {
      const secBox = secNode.closest('.cd-box');
      if (secBox) {
        new MutationObserver(() => {
          secBox.classList.add('is-ticking');
          setTimeout(() => secBox.classList.remove('is-ticking'), 220);
        }).observe(secNode, { childList: true, characterData: true, subtree: true });
      }
    }

    // Inclinación 3D sutil en la tarjeta destacada (solo puntero fino de escritorio)
    const featCard = $('#featuredCard');
    if (featCard && window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      featCard.addEventListener('mousemove', (e) => {
        const rect = featCard.getBoundingClientRect();
        const rx = ((e.clientY - rect.top) / rect.height - 0.5) * -4.5;
        const ry = ((e.clientX - rect.left) / rect.width - 0.5) * 4.5;
        featCard.style.transform = `perspective(950px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      });
      featCard.addEventListener('mouseleave', () => {
        featCard.style.transform = '';
      });
    }

    // Barra dinámica de progreso de lectura en cabecera
    const progressBar = $('#scrollProgress');
    if (progressBar) {
      let ticking = false;
      const updateScrollBar = () => {
        ticking = false;
        const doc = document.documentElement;
        const max = Math.max(1, doc.scrollHeight - window.innerHeight);
        const pct = Math.max(0, Math.min(100, (window.scrollY / max) * 100));
        progressBar.style.width = `${pct.toFixed(1)}%`;
      };
      window.addEventListener('scroll', () => {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(updateScrollBar);
        }
      }, { passive: true });
      updateScrollBar();
    }

    // Navegación interactiva sincronizada con el scroll (escritorio y móvil)
    if ('IntersectionObserver' in window) {
      const sectionIds = ['inicio', 'como-funciona', 'verificar', 'ganadores'];
      const navObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.id;
          $$('.mobile-nav-item, .desktop-nav a').forEach((link) => {
            const href = link.getAttribute('href') || '';
            link.classList.toggle('active', href === `#${id}`);
          });
        });
      }, { threshold: 0.35, rootMargin: '-15% 0px -45% 0px' });
      sectionIds.forEach((id) => {
        const sec = document.getElementById(id);
        if (sec) navObserver.observe(sec);
      });
    }

    // Visor interactivo al tocar cualquier foto de Premios Entregados
    const lightbox = $('#photoLightbox');
    const lbImg = $('#lightboxImg');
    const lbTitle = $('#lightboxTitle');
    const lbSub = $('#lightboxSub');
    const closeLb = () => { if (lightbox) lightbox.classList.remove('open'); };
    if (lightbox && lbImg) {
      const winnersEl = $('#winnersGrid');
      if (winnersEl) {
        winnersEl.addEventListener('click', (e) => {
          const card = e.target.closest('.winner-card');
          if (!card) return;
          const img = card.querySelector('.winner-photo img');
          const prize = card.querySelector('.winner-prize');
          const name = card.querySelector('h3');
          if (!img) return;
          lbImg.src = img.src;
          lbImg.alt = img.alt || 'Premio entregado';
          if (lbTitle) lbTitle.textContent = prize ? prize.textContent : '';
          if (lbSub) lbSub.textContent = name ? name.textContent : '';
          lightbox.classList.add('open');
        });
      }
      const closeBtn = $('#closeLightboxBtn');
      if (closeBtn) closeBtn.addEventListener('click', closeLb);
      lightbox.addEventListener('click', (e) => { if (e.target === lightbox) closeLb(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLb(); });
    }

    // Estallido sutil de chispas verdes al tocar botones principales o el logo
    if (!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      document.addEventListener('click', (e) => {
        const hit = e.target.closest('.btn-primary, .brand-link, .trust-pill');
        if (!hit) return;
        const cx = e.clientX || (hit.getBoundingClientRect().left + hit.offsetWidth / 2);
        const cy = e.clientY || (hit.getBoundingClientRect().top + hit.offsetHeight / 2);
        const colors = ['#249616', '#52f244', '#f5b82e', '#16a34a'];
        for (let i = 0; i < 8; i++) {
          const sp = document.createElement('span');
          sp.className = 'vp-tap-spark';
          const angle = (Math.PI * 2 * i) / 8 + (Math.random() * 0.4 - 0.2);
          const dist = 26 + Math.random() * 26;
          sp.style.left = `${cx - 4}px`;
          sp.style.top = `${cy - 4}px`;
          sp.style.background = colors[i % colors.length];
          sp.style.setProperty('--tx', `${Math.cos(angle) * dist}px`);
          sp.style.setProperty('--ty', `${Math.sin(angle) * dist}px`);
          document.body.appendChild(sp);
          setTimeout(() => sp.remove(), 580);
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
