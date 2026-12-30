/**
 * UrnaStudio — Motor de Sorteo Digital en Vivo (3 modos elegibles desde backend)
 * 1. Tómbola / Esfera 3D con bolos físicos (Canvas)
 * 2. Ruleta Giratoria Pro (Canvas con fricción realista)
 * 3. Marcador de Dígitos uno por uno (Rodillos de suspenso)
 * Incluye Web Audio API sintetizado + Confeti + Registro Auditable
 */
(function () {
  const state = {
    settings: {},
    raffles: [],
    currentRaffle: null,
    tickets: [],
    draws: [],
    latestSeal: null,
    mode: 'tombola', // 'tombola' | 'roulette' | 'digits'
    soundOn: true,
    isSpinning: false,
    rafId: null,
    // Estado interno Tómbola
    balls: [],
    tombolaSpeed: 1,
    extractedBall: null,
    // Estado interno Ruleta
    wheelAngle: 0,
    wheelSlices: [],
    // Regla del 100% y cuenta regresiva anticipada
    gateTimer: null,
    canDraw: false,
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  let audioCtx = null;

  function ensureAudio() {
    if (!state.soundOn) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTick(freq = 540, dur = 0.04, vol = 0.07) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  function playFanfare() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + i * 0.11;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.56);
    });
  }

  function toast(msg) {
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

  function getCssVar(name, fallback) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  function toLocalDatetimeInput(dateObj) {
    if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}T${pad(dateObj.getHours())}:${pad(dateObj.getMinutes())}`;
  }

  function formatLocalDrawDate(dateObj) {
    if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())} ${pad(dateObj.getHours())}:${pad(dateObj.getMinutes())}`;
  }

  function formatClock(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return d > 0 ? `${d}d : ${pad(h)}h : ${pad(m)}m : ${pad(s)}s` : `${pad(h)}h : ${pad(m)}m : ${pad(s)}s`;
  }

  function getDrawGateInfo() {
    const r = state.currentRaffle || {};
    const total = Math.max(1, Number(r.total_tickets || 1));
    const sold = Number(r.sold_count ?? state.tickets.length ?? 0);
    const rawPct = Math.min(100, (sold / total) * 100);
    const pct = rawPct > 0 && rawPct < 1 ? Number(rawPct.toFixed(2)) : Number(rawPct.toFixed(1));
    const is100 = sold >= total;
    const earlyEnabled = Number(r.early_draw_enabled || 0) === 1;
    const targetMs = earlyEnabled && r.early_draw_at ? Date.parse(r.early_draw_at) : NaN;
    const now = Date.now();
    const isCountingDown = !is100 && earlyEnabled && Number.isFinite(targetMs) && targetMs > now;
    const canDraw = is100 || (earlyEnabled && (!Number.isFinite(targetMs) || targetMs <= now));
    return { total, sold, pct, is100, earlyEnabled, targetMs, isCountingDown, canDraw };
  }

  function renderLiveAndStatusPills() {
    const r = state.currentRaffle;
    if (!r) return;
    const isCompleted = r.status === 'completed';
    const isLive = Boolean(r.is_drawing_live) && !isCompleted;

    const liveBtn = $('#btnToggleLiveBanner');
    const livePill = $('#stageLivePill');
    const compPill = $('#stageCompletedPill');
    const finBtn = $('#btnFinishRaffleEarly');

    if (liveBtn) {
      liveBtn.style.display = isCompleted ? 'none' : 'inline-flex';
      liveBtn.classList.toggle('is-live', isLive);
      liveBtn.textContent = isLive ? '🔴 EN VIVO EN LA WEB' : '🔴 Anunciar EN VIVO';
    }
    if (livePill) livePill.style.display = isLive ? 'inline-flex' : 'none';
    if (compPill) compPill.style.display = isCompleted ? 'inline-flex' : 'none';
    if (finBtn) {
      const showFinish = !isCompleted && state.draws.length > 0 && !state.isSpinning;
      finBtn.style.display = showFinish ? 'inline-flex' : 'none';
    }
  }

  function getConfiguredPrizes() {
    const r = state.currentRaffle;
    if (!r) return [];
    if (Array.isArray(r.prizes) && r.prizes.length) return r.prizes;
    const cnt = Math.max(1, Number(r.prizes_count || 1));
    const arr = [];
    for (let i = 1; i <= cnt; i++) {
      const lbl = i === 1 ? '1er Lugar' : i === 2 ? '2do Lugar' : i === 3 ? '3er Lugar' : `${i}to Lugar`;
      arr.push({ place: i, label: lbl, title: i === 1 ? `Premio Mayor — ${r.title}` : `${lbl} — Premio Especial` });
    }
    return arr;
  }

  function getNextPrizeSlot() {
    const list = getConfiguredPrizes();
    const idx = state.draws.length;
    if (idx >= list.length) return null;
    return { ...list[idx], index: idx + 1, total: list.length };
  }

  function renderPrizesLadder() {
    const box = $('#stagePrizesLadder');
    if (!box) return;
    const list = getConfiguredPrizes();
    if (!list.length) {
      box.style.display = 'none';
      return;
    }
    const medals = ['🥇', '🥈', '🥉'];
    box.style.display = 'grid';
    box.innerHTML = list.map((p, idx) => {
      const draw = state.draws[idx] || null;
      const isWon = Boolean(draw);
      const isCurrent = !isWon && idx === state.draws.length && state.currentRaffle?.status !== 'completed';
      const statusTxt = isWon ? '✓ GANADO' : (isCurrent ? '▶ EN TURNO' : 'PENDIENTE');
      return `
        <div class="ladder-item ${isWon ? 'is-won' : (isCurrent ? 'is-current' : '')}">
          <div class="ladder-top">
            <span>${medals[idx] || '🎁'} ${esc(p.label)}</span>
            <span>${statusTxt}</span>
          </div>
          <div class="ladder-title">${esc(p.title)}</div>
          ${isWon ? `<div class="ladder-winner">🎉 ${esc(draw.winner_name)} · #${esc(draw.ticket_number)}</div>` : ''}
        </div>
      `;
    }).join('');
  }

  function updateDrawGate() {
    clearInterval(state.gateTimer);
    state.gateTimer = null;
    if (!state.currentRaffle) return;

    const banner = $('#drawGateBanner');
    const titleEl = $('#drawGateTitle');
    const subEl = $('#drawGateSub');
    const clockEl = $('#urnCountdownClock');
    const openBtn = $('#btnUrnOpenEarly');
    const spinBtn = $('#btnStartDraw');
    const chromaSpin = $('#btnChromaSpin');

    const prizes = getConfiguredPrizes();
    const nextSlot = getNextPrizeSlot();
    renderPrizesLadder();

    if (nextSlot) {
      const fullLabel = `${nextSlot.label}: ${nextSlot.title}`;
      if ($('#inputPrizeLabel')) $('#inputPrizeLabel').value = fullLabel;
      if (!state.isSpinning && $('#stagePrizeBadge')) {
        $('#stagePrizeBadge').textContent = `${nextSlot.label} (${nextSlot.index}/${nextSlot.total}) · ${nextSlot.title}`;
      }
    } else if ($('#stagePrizeBadge')) {
      $('#stagePrizeBadge').textContent = `✓ ${prizes.length} de ${prizes.length} lugares sorteados`;
    }

    if (state.currentRaffle.status === 'completed' || !nextSlot) {
      state.canDraw = false;
      if (banner) banner.style.display = 'none';
      spinBtn.disabled = true;
      spinBtn.textContent = prizes.length > 1
        ? `✓ Los ${prizes.length} lugares ya fueron sorteados · Finalizada`
        : '✓ Rifa Finalizada con Ganador Oficial';
      if (chromaSpin) chromaSpin.disabled = true;
      renderLiveAndStatusPills();
      return;
    }

    const g = getDrawGateInfo();
    state.canDraw = g.canDraw;

    if (g.canDraw) {
      if (banner) banner.style.display = 'none';
      if (!state.isSpinning) {
        spinBtn.disabled = false;
        const shortTitle = nextSlot.title.length > 34 ? `${nextSlot.title.slice(0, 31)}...` : nextSlot.title;
        spinBtn.textContent = nextSlot.total > 1
          ? `Sortear ${nextSlot.label} (${nextSlot.index}/${nextSlot.total}): ${shortTitle}`
          : `Girar Urna · ${nextSlot.label}`;
        if (chromaSpin) chromaSpin.disabled = false;
      }
      renderLiveAndStatusPills();
      return;
    }

    if (banner) {
      banner.style.display = 'block';
      banner.classList.toggle('counting', g.isCountingDown);
    }

    if (g.isCountingDown) {
      if (titleEl) titleEl.textContent = '⏳ Cuenta regresiva activa — El sorteo inicia en:';
      if (subEl) subEl.textContent = `Sorteo anticipado al ${g.pct}% (${g.sold.toLocaleString('es-DO')} / ${g.total.toLocaleString('es-DO')} boletos). Se activará automáticamente al llegar a cero.`;
      if (clockEl) {
        clockEl.style.display = 'block';
        clockEl.textContent = formatClock(g.targetMs - Date.now());
      }
      if (openBtn) openBtn.textContent = 'Ajustar cuenta regresiva';
      spinBtn.disabled = true;
      spinBtn.textContent = 'Esperando fin de cuenta regresiva...';
      if (chromaSpin) chromaSpin.disabled = true;

      state.gateTimer = setInterval(() => {
        const diff = g.targetMs - Date.now();
        if (diff <= 0) {
          clearInterval(state.gateTimer);
          state.gateTimer = null;
          playFanfare();
          toast('¡Cuenta regresiva completada! Ya puedes girar la urna.');
          updateDrawGate();
        } else if (clockEl) {
          clockEl.textContent = formatClock(diff);
        }
      }, 1000);
    } else {
      if (titleEl) titleEl.textContent = '🔒 Sorteo bloqueado hasta completar el 100%';
      if (subEl) subEl.textContent = `Progreso actual: ${g.pct}% vendido (${g.sold.toLocaleString('es-DO')} / ${g.total.toLocaleString('es-DO')} boletos aprobados).`;
      if (clockEl) clockEl.style.display = 'none';
      if (openBtn) openBtn.textContent = 'Activar Sorteo Anticipado';
      spinBtn.disabled = true;
      spinBtn.textContent = `Bloqueado (${g.pct}% / 100% vendido)`;
      if (chromaSpin) chromaSpin.disabled = true;
    }
    renderLiveAndStatusPills();
  }

  function openUrnEarlyModal() {
    if (!state.currentRaffle) return;
    const r = state.currentRaffle;
    const g = getDrawGateInfo();
    $('#uedRaffleSub').textContent = r.title;
    $('#uedProgressInfo').innerHTML = `
      <strong>Progreso: ${g.pct}% (${g.sold.toLocaleString('es-DO')} / ${g.total.toLocaleString('es-DO')} boletos)</strong><br>
      Programa una cuenta regresiva para habilitar el sorteo antes del 100%, o elige <strong>Ahora mismo</strong> para desbloquearlo de inmediato.
    `;
    $$('#uedQuickChips .quick-chip').forEach((b) => b.classList.remove('active'));
    if (g.earlyEnabled && r.early_draw_at) {
      $('#uedDatePicker').value = toLocalDatetimeInput(new Date(r.early_draw_at));
    } else {
      $('#uedDatePicker').value = toLocalDatetimeInput(new Date(Date.now() + 5 * 60000));
      const c5 = $('#uedQuickChips [data-ued-mins="5"]');
      if (c5) c5.classList.add('active');
    }
    $('#uedSyncPublic').checked = true;
    $('#btnUedDisable').style.display = g.earlyEnabled ? 'inline-flex' : 'none';
    $('#btnUedSave').textContent = g.earlyEnabled ? 'Guardar Cuenta Regresiva' : 'Activar Cuenta Regresiva';
    $('#urnEarlyModal').classList.add('open');
  }

  async function init() {
    await window.ApiClient.detectMode();
    const me = await window.ApiClient.request('auth', 'me');
    if (!me || !me.authenticated) {
      const qs = new URLSearchParams(window.location.search);
      window.location.href = qs.get('demo') === '1' ? 'admin.html?demo=1' : 'admin.html';
      return;
    }

    const dash = await window.ApiClient.request('admin', 'dashboard');
    if (!dash || !dash.ok) {
      toast('Error al cargar las rifas.');
      return;
    }

    state.settings = dash.settings || {};
    state.raffles = dash.raffles || [];
    state.soundOn = String(state.settings.urn_sound_enabled ?? '1') === '1';
    $('#btnSoundToggle').textContent = state.soundOn ? '🔊' : '🔇';
    $('#chkNoRepeat').checked = String(state.settings.urn_exclude_repeat_winners ?? '1') === '1';

    window.ThemeEngine.apply(state.settings);

    const sel = $('#selectRaffle');
    sel.innerHTML = state.raffles.map((r) => `<option value="${r.id}">${esc(r.title)} (${r.sold_count} boletos)</option>`).join('');

    const params = new URLSearchParams(window.location.search);
    const paramRaffle = Number(params.get('raffle_id') || 0);
    const paramMode = params.get('mode');

    const initialId = state.raffles.some((r) => r.id === paramRaffle)
      ? paramRaffle
      : (state.raffles[0] ? state.raffles[0].id : 0);

    if (initialId) {
      sel.value = String(initialId);
      await loadPool(initialId, paramMode);
    }

    bindEvents();
  }

  async function loadPool(raffleId, overrideMode = null) {
    const res = await window.ApiClient.request('draw', 'pool', { query: { raffle_id: raffleId } });
    if (!res || !res.ok) {
      toast(res?.error || 'No se pudo cargar el pool de boletos.');
      return;
    }

    state.currentRaffle = res.raffle;
    state.tickets = res.tickets || [];
    state.draws = res.draws || [];
    state.latestSeal = res.latest_seal || null;
    state.extractedBall = null;

    const rawMode = (overrideMode && ['tombola', 'roulette', 'digits'].includes(overrideMode))
      ? overrideMode
      : (res.raffle.urn_mode || state.settings.default_urn_mode || 'tombola');
    const chosenMode = ['tombola', 'roulette', 'digits'].includes(rawMode) ? rawMode : 'tombola';

    $('#stageRaffleTitle').textContent = res.raffle.title;
    const totalT = Number(res.raffle.total_tickets || 0);
    const metaSuffix = totalT > 0 ? ` de ${totalT.toLocaleString('es-DO')}` : '';
    $('#stagePoolMeta').textContent = `${state.tickets.length.toLocaleString('es-DO')}${metaSuffix} boletos aprobados participando en la urna`;
    $('#poolCountSide').textContent = state.tickets.length;
    $('#inputPrizeLabel').value = `${state.draws.length + 1}° Premio`;
    $('#stagePrizeBadge').textContent = `${state.draws.length + 1}° Premio · Sorteo Oficial`;
    $('#winnerReveal').classList.remove('show');

    renderSealBox();
    renderPoolPreview();
    renderDrawnList();
    setMode(chosenMode);
    updateDrawGate();
  }

  function renderSealBox() {
    const box = $('#sealStatusBox');
    const pill = $('#stageSealPill');
    if (!box) return;
    if (!state.latestSeal) {
      box.classList.remove('sealed');
      box.innerHTML = 'Sin sello SHA-256 todavía. Pulsa <strong>Sellar Lista Oficial</strong> antes de girar para certificar la integridad del listado.';
      if (pill) pill.style.display = 'none';
      return;
    }
    const s = state.latestSeal;
    box.classList.add('sealed');
    box.innerHTML = `
      <div><strong>✓ Lista Sellada (${Number(s.tickets_count || 0)} boletos)</strong></div>
      <div style="font-size:0.72rem;color:var(--text-muted);margin-top:2px;">${esc(s.sealed_at || '')} · Operador: ${esc(s.sealed_by || 'admin')}</div>
      <div class="seal-hash">SHA-256: ${esc(s.seal_hash || '')}</div>
    `;
    if (pill) pill.style.display = 'inline-flex';
  }

  async function sealRaffleList() {
    if (!state.currentRaffle) return;
    const btn = $('#btnSealRaffle');
    btn.disabled = true;
    btn.textContent = 'Generando sello SHA-256...';
    const res = await window.ApiClient.request('draw', 'seal', {
      method: 'POST',
      body: { raffle_id: state.currentRaffle.id },
    });
    btn.disabled = false;
    btn.textContent = 'Sellar Lista Oficial (SHA-256)';
    if (!res || !res.ok) {
      toast(res?.error || 'No se pudo sellar la lista.');
      return;
    }
    state.latestSeal = res.seal;
    renderSealBox();
    toast('✓ Lista oficial congelada y sellada con SHA-256.');
  }

  function printOfficialCertificate() {
    if (!state.currentRaffle) return;
    const brand = state.settings.brand_name || 'Sorteos Pro';
    const raffle = state.currentRaffle;
    const seal = state.latestSeal;
    const issuedAt = new Date().toLocaleString('es-DO');

    const drawsRows = state.draws.length
      ? state.draws.map((d, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><strong>${esc(d.prize_label)}</strong></td>
            <td style="font-family:monospace;font-weight:700;font-size:15px;">#${esc(d.ticket_number)}</td>
            <td>${esc(d.winner_name)}</td>
            <td style="font-family:monospace;">${esc(d.winner_phone_masked || '******')}</td>
            <td>${esc(d.urn_mode_used)}</td>
            <td style="font-family:monospace;">${esc(d.audit_hash)}</td>
            <td>${esc(d.drawn_at)}</td>
          </tr>
        `).join('')
      : `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:18px;">Aún no se han extraído ganadores en esta rifa.</td></tr>`;

    const sealHtml = seal
      ? `<div class="cert-seal">
           <div><strong>✓ SELLO CRIPTOGRÁFICO PRE-SORTEO VERIFICADO (SHA-256)</strong></div>
           <div>Boletos congelados: <strong>${Number(seal.tickets_count)}</strong> · Sellado el: <strong>${esc(seal.sealed_at)}</strong> por <strong>${esc(seal.sealed_by || 'admin')}</strong></div>
           <div class="mono">${esc(seal.seal_hash)}</div>
         </div>`
      : `<div class="cert-seal pending">Lista pre-sorteo no sellada todavía. Se recomienda generar el sello SHA-256 antes del sorteo oficial.</div>`;

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Acta Oficial de Sorteo — ${esc(raffle.title)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 32px; background: #fff; }
  .sheet { max-width: 900px; margin: 0 auto; border: 2px solid #0f172a; padding: 32px; border-radius: 8px; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e2e8f0; padding-bottom: 18px; margin-bottom: 22px; }
  .brand { font-size: 22px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; }
  .doc-tag { font-size: 11px; text-transform: uppercase; letter-spacing: 0.14em; color: #475569; font-weight: 700; margin-bottom: 4px; }
  h1 { margin: 6px 0 4px; font-size: 24px; }
  .meta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; }
  .meta-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; background: #f8fafc; }
  .meta-box small { display: block; font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 700; }
  .meta-box strong { font-size: 15px; }
  .cert-seal { border: 1px solid #059669; background: #ecfdf5; border-radius: 6px; padding: 12px 14px; margin-bottom: 22px; font-size: 13px; }
  .cert-seal.pending { border-color: #d97706; background: #fffbeb; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; word-break: break-all; margin-top: 6px; color: #065f46; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 28px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
  th { background: #0f172a; color: #fff; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; }
  .signs { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 44px; }
  .sign-line { border-top: 1px solid #334155; padding-top: 8px; text-align: center; font-size: 12px; color: #475569; }
  .foot { margin-top: 26px; font-size: 11px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 12px; }
  @media print { body { padding: 0; } .sheet { border: 0; padding: 0; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div>
        <div class="doc-tag">Acta Oficial de Auditoría y Resultados</div>
        <div class="brand">${esc(brand)}</div>
        <h1>${esc(raffle.title)}</h1>
      </div>
      <div style="text-align:right;font-size:12px;color:#475569;">
        <div><strong>Emisión:</strong> ${esc(issuedAt)}</div>
        <div><strong>ID Rifa:</strong> #${Number(raffle.id)}</div>
        <div><strong>Motor:</strong> CSPRNG + SHA-256</div>
      </div>
    </div>
    <div class="meta-grid">
      <div class="meta-box"><small>Boletos Aprobados en Urna</small><strong>${state.tickets.length}</strong></div>
      <div class="meta-box"><small>Ganadores Registrados</small><strong>${state.draws.length}</strong></div>
      <div class="meta-box"><small>Modalidad de Urna</small><strong>${esc(state.mode.toUpperCase())}</strong></div>
    </div>
    ${sealHtml}
    <h2 style="font-size:15px;margin:0 0 10px;text-transform:uppercase;letter-spacing:0.06em;">Resultados Oficiales del Sorteo</h2>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Premio</th>
          <th>Boleto</th>
          <th>Ganador</th>
          <th>Teléfono</th>
          <th>Urna</th>
          <th>Hash Auditoría</th>
          <th>Fecha / Hora</th>
        </tr>
      </thead>
      <tbody>${drawsRows}</tbody>
    </table>
    <div class="signs">
      <div class="sign-line">Firma del Organizador (${esc(brand)})</div>
      <div class="sign-line">Firma de Testigo / Notario Público</div>
    </div>
    <div class="foot">Documento generado automáticamente por el Estudio de Urna Digital Auditable de ${esc(brand)}. Todos los resultados fueron seleccionados con generador aleatorio criptográfico.</div>
  </div>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=980,height=780');
    if (!win) {
      toast('Permite ventanas emergentes para abrir el Acta Oficial PDF.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => { try { win.print(); } catch (_) {} }, 350);
  }

  function renderPoolPreview() {
    const el = $('#poolPreview');
    if (!state.tickets.length) {
      el.innerHTML = `<span style="font-size:0.84rem;color:var(--text-muted);">Aprueba transferencias en el panel para llenar la urna.</span>`;
      return;
    }
    const maxShow = 120;
    const chips = state.tickets.slice(0, maxShow).map((t) => `<span class="pool-chip">#${esc(t.ticket_number)}</span>`).join('');
    const more = state.tickets.length > maxShow ? `<span class="pool-chip">+${state.tickets.length - maxShow} más</span>` : '';
    el.innerHTML = chips + more;
  }

  function renderDrawnList() {
    const list = $('#drawnList');
    const strip = $('#stageDrawnStrip');
    const stripWrap = $('#stageWinnersStrip');

    if (!state.draws.length) {
      list.innerHTML = `<div style="font-size:0.84rem;color:var(--text-muted);">Todavía no se ha elegido ganador en esta rifa.</div>`;
      if (stripWrap) stripWrap.style.display = 'none';
      return;
    }

    const html = state.draws.map((d) => `
      <div class="drawn-item">
        <div>
          <div style="font-size:0.74rem;color:var(--primary);font-weight:700;">${esc(d.prize_label)}</div>
          <strong>${esc(d.winner_name)}</strong>
          <div style="font-size:0.72rem;color:var(--text-muted);font-family:var(--font-mono);">${esc(d.audit_hash)}</div>
        </div>
        <span class="ticket-badge">#${esc(d.ticket_number)}</span>
      </div>
    `).join('');

    list.innerHTML = html;
    if (strip && stripWrap) {
      strip.innerHTML = html;
      stripWrap.style.display = 'block';
    }
  }

  function setMode(mode) {
    if (state.isSpinning) return;
    state.mode = mode;
    $$('#modeSwitch .mode-pill').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));

    cancelAnimationFrame(state.rafId);
    const canvas = $('#urnCanvas');
    const digitsBox = $('#digitsMachine');

    if (mode === 'digits') {
      canvas.style.display = 'none';
      digitsBox.classList.add('active');
      initDigitsDisplay();
    } else {
      canvas.style.display = 'block';
      digitsBox.classList.remove('active');
      if (mode === 'tombola') {
        initTombolaBalls();
        startTombolaLoop();
      } else {
        initWheelSlices();
        drawWheel();
      }
    }
  }

  /* ==========================================================================
     MODO 1: TÓMBOLA / ESFERA 3D CON BOLOS (CON COLISIÓN ELÁSTICA REAL)
     ========================================================================== */
  function initTombolaBalls() {
    const cx = 380, cy = 380, sphereR = 290;
    const sample = state.tickets.length
      ? state.tickets.slice(0, 28)
      : Array.from({ length: 24 }, (_, i) => ({ ticket_number: String(i + 1).padStart(4, '0') }));

    const palette = [
      getCssVar('--primary', '#d4a853'),
      '#e2e8f0',
      '#f59e0b',
      '#10b981',
      '#ef4444',
      '#38bdf8',
    ];

    state.balls = sample.map((t, i) => {
      // Distribución en espiral dorada para que ningún bolo nazca encimado
      const angle = i * 2.39996;
      const dist = Math.sqrt((i + 0.5) / sample.length) * (sphereR - 55);
      return {
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist,
        vx: (Math.random() - 0.5) * 3.2,
        vy: (Math.random() - 0.5) * 3.2,
        r: 28,
        label: t.ticket_number,
        color: palette[i % palette.length],
      };
    });
    state.tombolaSpeed = 0.8;
  }

  function startTombolaLoop() {
    const canvas = $('#urnCanvas');
    const ctx = canvas.getContext('2d');
    const cx = 380, cy = 380, sphereR = 295;
    let ringAngle = 0;

    function frame() {
      ctx.clearRect(0, 0, 760, 760);
      const primary = getCssVar('--primary', '#d4a853');
      const surface = getCssVar('--surface', '#14171f');

      // Base de la tómbola
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(230, 685);
      ctx.lineTo(530, 685);
      ctx.lineTo(480, 640);
      ctx.lineTo(280, 640);
      ctx.closePath();
      ctx.fillStyle = primary;
      ctx.globalAlpha = 0.9;
      ctx.fill();
      ctx.restore();

      // Fondo interior de esfera cristalina
      const bgGrad = ctx.createRadialGradient(cx - 80, cy - 90, 40, cx, cy, sphereR);
      bgGrad.addColorStop(0, 'rgba(255,255,255,0.16)');
      bgGrad.addColorStop(0.65, 'rgba(120,130,150,0.06)');
      bgGrad.addColorStop(1, 'rgba(0,0,0,0.34)');
      ctx.beginPath();
      ctx.arc(cx, cy, sphereR, 0, Math.PI * 2);
      ctx.fillStyle = bgGrad;
      ctx.fill();

      // Aro mecánico giratorio dentro de la tómbola
      ringAngle += 0.015 * state.tombolaSpeed;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ringAngle);
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 4;
      ctx.setLineDash([18, 22]);
      ctx.beginPath();
      ctx.arc(0, 0, sphereR - 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Física de los bolos + separación elástica entre bolos para que nunca se apilen en un solo punto
      const sp = state.tombolaSpeed;
      const balls = state.balls;

      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (sp > 2.2) {
          // Fuerza centrípeta / vórtice al girar rápido
          const dx = b.x - cx;
          const dy = b.y - cy;
          b.vx += (-dy * 0.0024 * sp) + (Math.random() - 0.5) * 1.5;
          b.vy += (dx * 0.0024 * sp) + (Math.random() - 0.5) * 1.5;
        } else {
          // Gravedad suave + ligera brisa de tambor en reposo
          b.vy += 0.16;
          if (b.y > cy + sphereR * 0.45 && Math.random() < 0.03) {
            b.vy -= 1.8 + Math.random() * 1.6;
            b.vx += (Math.random() - 0.5) * 1.6;
          }
        }

        const maxV = sp > 2.2 ? (4 + sp * 4.2) : 4.2;
        const mag = Math.hypot(b.vx, b.vy);
        if (mag > maxV) {
          b.vx = (b.vx / mag) * maxV;
          b.vy = (b.vy / mag) * maxV;
        }

        b.x += b.vx;
        b.y += b.vy;
      }

      // Colisiones elásticas bolo-a-bolo (2 iteraciones rápidas para separación limpia)
      for (let iter = 0; iter < 2; iter++) {
        for (let i = 0; i < balls.length; i++) {
          const a = balls[i];
          for (let j = i + 1; j < balls.length; j++) {
            const b = balls[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 0.001;
            const minDist = a.r + b.r + 1;
            if (dist < minDist) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minDist - dist) * 0.5;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;
              const rvx = b.vx - a.vx;
              const rvy = b.vy - a.vy;
              const velAlongNormal = rvx * nx + rvy * ny;
              if (velAlongNormal < 0) {
                const imp = -0.82 * velAlongNormal;
                a.vx -= imp * nx * 0.5;
                a.vy -= imp * ny * 0.5;
                b.vx += imp * nx * 0.5;
                b.vy += imp * ny * 0.5;
              }
            }
          }
        }
      }

      // Rebote contra el cristal de la esfera y dibujado
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        const dx = b.x - cx;
        const dy = b.y - cy;
        const dist = Math.hypot(dx, dy) || 0.001;
        const maxDist = sphereR - b.r - 6;
        if (dist > maxDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          b.x = cx + nx * maxDist;
          b.y = cy + ny * maxDist;
          const dot = b.vx * nx + b.vy * ny;
          if (dot > 0) {
            b.vx = (b.vx - 2 * dot * nx) * 0.84;
            b.vy = (b.vy - 2 * dot * ny) * 0.84;
          }
        }
        drawLotteryBall(ctx, b.x, b.y, b.r, b.color, b.label);
      }

      // Borde cristalino y brillo superior de la esfera
      ctx.beginPath();
      ctx.arc(cx, cy, sphereR, 0, Math.PI * 2);
      ctx.strokeStyle = primary;
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(cx - 95, cy - 120, 75, 34, -0.55, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fill();

      // Bolo ganador extraído al frente
      if (state.extractedBall) {
        const eb = state.extractedBall;
        eb.scale += (1 - eb.scale) * 0.12;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.arc(cx, cy, sphereR, 0, Math.PI * 2);
        ctx.fill();
        drawLotteryBall(ctx, cx, cy, 118 * eb.scale, primary, eb.label, true, surface);
        ctx.restore();
      }

      if (state.mode === 'tombola') {
        state.rafId = requestAnimationFrame(frame);
      }
    }
    frame();
  }

  function drawLotteryBall(ctx, x, y, r, color, text, isHero = false) {
    ctx.save();
    const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.28, color);
    grad.addColorStop(1, '#11141a');

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Círculo blanco interior del número
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = `800 ${Math.round(r * (isHero ? 0.44 : 0.52))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text).slice(-4), x, y + 1);
    ctx.restore();
  }

  /* ==========================================================================
     MODO 2: RULETA GIRATORIA PRO
     ========================================================================== */
  function initWheelSlices(forcedWinnerTicket = null) {
    const count = Math.min(20, Math.max(8, state.tickets.length));
    const pool = [...state.tickets];
    const slices = [];

    if (forcedWinnerTicket) {
      slices.push(forcedWinnerTicket);
    }

    for (let i = 0; i < pool.length && slices.length < count; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      const item = pool.splice(idx, 1)[0];
      if (!forcedWinnerTicket || item.ticket_number !== forcedWinnerTicket.ticket_number) {
        slices.push(item);
      }
    }

    while (slices.length < 8) {
      slices.push({ ticket_number: String(slices.length + 1).padStart(4, '0'), customer_name: 'Disponible' });
    }

    state.wheelSlices = slices;
  }

  function drawWheel() {
    const canvas = $('#urnCanvas');
    const ctx = canvas.getContext('2d');
    const cx = 380, cy = 380, radius = 315;
    const slices = state.wheelSlices;
    const n = slices.length;
    const arc = (Math.PI * 2) / n;

    const primary = getCssVar('--primary', '#d4a853');
    const surface = getCssVar('--surface', '#14171f');
    const sliceColors = [primary, '#1f2937', '#0f766e', '#334155', '#b45309', '#1e293b'];

    ctx.clearRect(0, 0, 760, 760);

    // Aro exterior
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 16, 0, Math.PI * 2);
    ctx.fillStyle = primary;
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.wheelAngle);

    for (let i = 0; i < n; i++) {
      const start = i * arc;
      const end = start + arc;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, start, end);
      ctx.closePath();
      ctx.fillStyle = sliceColors[i % sliceColors.length];
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Texto del boleto
      ctx.save();
      ctx.rotate(start + arc / 2);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = (i % sliceColors.length === 0) ? window.ThemeEngine.contrastColor(primary) : '#ffffff';
      ctx.font = '800 22px "JetBrains Mono", monospace';
      ctx.fillText('#' + slices[i].ticket_number, radius - 26, 0);
      ctx.restore();
    }
    ctx.restore();

    // Centro de la ruleta
    ctx.beginPath();
    ctx.arc(cx, cy, 52, 0, Math.PI * 2);
    ctx.fillStyle = surface;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = primary;
    ctx.stroke();

    // Puntero superior (12 en punto)
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius + 18);
    ctx.lineTo(cx - 24, cy - radius - 36);
    ctx.lineTo(cx + 24, cy - radius - 36);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = primary;
    ctx.stroke();
  }

  /* ==========================================================================
     MODO 3: MARCADOR DE DÍGITOS (RODILLOS)
     ========================================================================== */
  function initDigitsDisplay() {
    const digitsCount = (state.currentRaffle && state.currentRaffle.ticket_digits) || 4;
    const row = $('#digitsRow');
    row.innerHTML = Array.from({ length: digitsCount }, (_, i) => `<div class="digit-reel" data-reel="${i}">0</div>`).join('');
    $('#digitsStatus').textContent = 'Listo para iniciar el conteo dígito por dígito';
  }

  /* ==========================================================================
     EJECUCIÓN OFICIAL DEL SORTEO (CSPRNG EN BACKEND + ANIMACIÓN)
     ========================================================================== */
  async function startDraw() {
    if (state.isSpinning || !state.currentRaffle) return;
    const nextSlot = getNextPrizeSlot();
    if (state.currentRaffle.status === 'completed' || !nextSlot) {
      toast('Todos los lugares configurados para esta rifa ya fueron sorteados.');
      updateDrawGate();
      return;
    }
    if (!state.canDraw) {
      toast('El sorteo se activa al completar el 100% o al terminar la cuenta regresiva anticipada.');
      openUrnEarlyModal();
      return;
    }
    if (!state.tickets.length) {
      toast('No hay boletos aprobados en esta rifa todavía.');
      return;
    }

    ensureAudio();
    state.isSpinning = true;
    $('#btnStartDraw').disabled = true;
    $('#btnStartDraw').textContent = `🔴 Sorteando ${nextSlot.label} (${nextSlot.index}/${nextSlot.total})...`;
    if ($('#btnFinishRaffleEarly')) $('#btnFinishRaffleEarly').style.display = 'none';
    $('#winnerReveal').classList.remove('show');
    state.extractedBall = null;

    const prizeLabel = `${nextSlot.label}: ${nextSlot.title}`;
    $('#stagePrizeBadge').textContent = `${nextSlot.label} (${nextSlot.index}/${nextSlot.total}) · En curso`;

    const res = await window.ApiClient.request('draw', 'execute', {
      method: 'POST',
      body: {
        raffle_id: state.currentRaffle.id,
        prize_label: prizeLabel,
        urn_mode: state.mode,
        exclude_repeat: $('#chkNoRepeat').checked,
        publish_winner: $('#chkAutoPublish').checked,
        live_animation: true,
      },
    });

    if (!res || !res.ok) {
      state.isSpinning = false;
      updateDrawGate();
      toast(res?.error || 'No se pudo ejecutar el sorteo.');
      return;
    }

    // La página pública ya muestra "SORTEANDO EN VIVO" durante el giro
    state.currentRaffle.is_drawing_live = true;
    renderLiveAndStatusPills();

    const draw = res.draw;

    if (state.mode === 'tombola') {
      await animateTombola(draw);
    } else if (state.mode === 'roulette') {
      await animateRoulette(draw);
    } else {
      await animateDigits(draw);
    }

    // Mostrar resultado oficial (QUIÉN GANÓ Y QUÉ GANÓ) + confeti + fanfarria
    playFanfare();
    launchConfetti();

    const placeLbl = draw.place_label || nextSlot.label;
    const prizeWonTxt = draw.prize_title || nextSlot.title;
    $('#winPrizeLabel').textContent = `🏆 GANADOR DEL ${placeLbl.toUpperCase()} (${nextSlot.index} DE ${nextSlot.total})`;
    if ($('#winPrizeWon')) {
      $('#winPrizeWon').textContent = `Ganó: ${prizeWonTxt}`;
    }
    $('#winTicketNum').textContent = `#${draw.ticket_number}`;
    $('#winName').textContent = draw.winner_name;
    $('#winPhone').textContent = `WhatsApp verificado: ${draw.winner_phone_masked || '******'}`;
    $('#winAudit').textContent = `Pool: ${draw.total_pool_tickets} boletos · Código de Auditoría: ${draw.audit_hash} · ${draw.drawn_at}`;
    $('#winnerReveal').classList.add('show');

    state.draws.push(draw);
    renderDrawnList();
    renderPrizesLadder();
    $('#stagePrizeBadge').textContent = `${placeLbl} · Verificado`;

    // Finalizar estado en vivo y marcar la rifa como Finalizada al completar todos los lugares
    const fin = await window.ApiClient.request('draw', 'finish_live_draw', {
      method: 'POST',
      body: {
        raffle_id: state.currentRaffle.id,
        finalize: Boolean(res.should_finalize),
      },
    });

    state.isSpinning = false;
    state.currentRaffle.is_drawing_live = false;
    if (fin && fin.raffle_completed) {
      state.currentRaffle.status = 'completed';
      toast(`🏆 ¡${draw.winner_name} ganó el ${placeLbl} (${prizeWonTxt})! Todos los lugares completados — Rifa Finalizada.`);
    } else if (Number(res.prizes_remaining || 0) > 0) {
      const nextUp = getNextPrizeSlot();
      toast(`🎉 ${draw.winner_name} ganó el ${placeLbl} (${prizeWonTxt}). Siguiente: ${nextUp ? `${nextUp.label} (${nextUp.title})` : ''}`);
    }
    updateDrawGate();
  }

  function animateTombola(draw) {
    return new Promise((resolve) => {
      state.tombolaSpeed = 5.5;
      let ticks = 0;
      const tickInt = setInterval(() => {
        playTick(320 + Math.random() * 260, 0.035, 0.05);
        ticks++;
        if (ticks > 32) clearInterval(tickInt);
      }, 115);

      setTimeout(() => {
        state.tombolaSpeed = 1.8;
      }, 2800);

      setTimeout(() => {
        clearInterval(tickInt);
        state.tombolaSpeed = 0.65;
        state.extractedBall = { label: draw.ticket_number, scale: 0.2 };
        resolve();
      }, 4200);
    });
  }

  function animateRoulette(draw) {
    return new Promise((resolve) => {
      // Garantizar que el ganador está en el índice 0 de los segmentos visibles
      initWheelSlices({ ticket_number: draw.ticket_number, customer_name: draw.winner_name });
      const n = state.wheelSlices.length;
      const arc = (Math.PI * 2) / n;

      // El puntero está arriba (-PI/2). Queremos que el centro del slice 0 (arc/2) termine exactamente en -PI/2
      const targetMod = (-Math.PI / 2) - (arc / 2);
      const fullSpins = 7 * Math.PI * 2;
      const startAngle = state.wheelAngle;
      const currentMod = startAngle % (Math.PI * 2);
      let delta = targetMod - currentMod;
      while (delta < 0) delta += Math.PI * 2;
      const totalDelta = fullSpins + delta;

      const duration = 5200;
      const t0 = performance.now();
      let lastSliceIndex = -1;

      function step(now) {
        const elapsed = now - t0;
        const p = Math.min(1, elapsed / duration);
        // Ease-out quintic para desaceleración dramática
        const eased = 1 - Math.pow(1 - p, 4);
        state.wheelAngle = startAngle + totalDelta * eased;
        drawWheel();

        const normalized = (((-Math.PI / 2 - state.wheelAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const curSlice = Math.floor(normalized / arc);
        if (curSlice !== lastSliceIndex) {
          lastSliceIndex = curSlice;
          playTick(560 - p * 180, 0.03, 0.07);
        }

        if (p < 1) {
          requestAnimationFrame(step);
        } else {
          resolve();
        }
      }
      requestAnimationFrame(step);
    });
  }

  function animateDigits(draw) {
    return new Promise((resolve) => {
      const targetStr = String(draw.ticket_number);
      const reels = $$('#digitsRow .digit-reel');
      reels.forEach((r) => r.classList.remove('locked'));
      $('#digitsStatus').textContent = 'Girando rodillos...';

      let lockedCount = 0;
      const spinInterval = setInterval(() => {
        reels.forEach((reel, idx) => {
          if (idx >= lockedCount) {
            reel.textContent = String(Math.floor(Math.random() * 10));
          }
        });
        playTick(380 + lockedCount * 95, 0.028, 0.05);
      }, 65);

      const lockNext = () => {
        if (lockedCount < reels.length) {
          reels[lockedCount].textContent = targetStr[lockedCount] || '0';
          reels[lockedCount].classList.add('locked');
          playTick(760 + lockedCount * 110, 0.09, 0.12);
          lockedCount++;
          $('#digitsStatus').textContent = lockedCount < reels.length
            ? `Dígito ${lockedCount} fijado...`
            : '¡Boleto ganador confirmado!';
          setTimeout(lockNext, 880);
        } else {
          clearInterval(spinInterval);
          resolve();
        }
      };

      setTimeout(lockNext, 1100);
    });
  }

  /* ==========================================================================
     CONFETI DE CELEBRACIÓN
     ========================================================================== */
  function launchConfetti() {
    const canvas = $('#confettiCanvas');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = [getCssVar('--primary', '#d4a853'), '#22c55e', '#f59e0b', '#ffffff', '#ef4444'];
    const pieces = Array.from({ length: 130 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 240,
      w: 6 + Math.random() * 8,
      h: 10 + Math.random() * 10,
      vx: (Math.random() - 0.5) * 5,
      vy: 3 + Math.random() * 5.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.2,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    let frames = 0;
    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.07;
        p.rot += p.vrot;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      frames++;
      if (frames < 190) {
        requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    tick();
  }

  function bindEvents() {
    $$('#modeSwitch .mode-pill').forEach((btn) => {
      btn.addEventListener('click', () => setMode(btn.dataset.mode));
    });

    $('#selectRaffle').addEventListener('change', (e) => {
      loadPool(Number(e.target.value));
    });

    $('#btnStartDraw').addEventListener('click', startDraw);

    $('#btnToggleLiveBanner')?.addEventListener('click', async () => {
      if (!state.currentRaffle || state.currentRaffle.status === 'completed') return;
      const nextLive = !state.currentRaffle.is_drawing_live;
      const res = await window.ApiClient.request('draw', 'set_live_status', {
        method: 'POST',
        body: { raffle_id: state.currentRaffle.id, is_live: nextLive },
      });
      if (!res || !res.ok) {
        toast(res?.error || 'No se pudo cambiar el estado en vivo.');
        return;
      }
      state.currentRaffle.is_drawing_live = Boolean(res.is_drawing_live);
      renderLiveAndStatusPills();
      toast(nextLive
        ? '🔴 Aviso "Actualmente Sorteando en Vivo" activado en la página pública.'
        : 'Aviso en vivo desactivado en la página pública.');
    });

    $('#btnFinishRaffleEarly')?.addEventListener('click', async () => {
      if (!state.currentRaffle || state.currentRaffle.status === 'completed') return;
      const ok = await window.ThemeEngine.confirmDialog({
        title: '¿Finalizar esta rifa ahora?',
        message: `"${state.currentRaffle.title}" quedará marcada como Finalizada con los ganadores ya elegidos y dejará de aceptar compras.`,
        confirmText: 'Sí, finalizar rifa',
        tone: 'primary',
      });
      if (!ok) return;
      const res = await window.ApiClient.request('draw', 'finish_live_draw', {
        method: 'POST',
        body: { raffle_id: state.currentRaffle.id, finalize: true },
      });
      if (!res || !res.ok) {
        toast(res?.error || 'No se pudo finalizar la rifa.');
        return;
      }
      state.currentRaffle.status = 'completed';
      state.currentRaffle.is_drawing_live = false;
      updateDrawGate();
      toast('🏆 Rifa marcada como Finalizada.');
    });

    if ($('#btnSealRaffle')) {
      $('#btnSealRaffle').addEventListener('click', sealRaffleList);
    }

    if ($('#btnPrintCertificate')) {
      $('#btnPrintCertificate').addEventListener('click', printOfficialCertificate);
    }

    const openDrawer = (tabName = null) => {
      $('#directorDrawer')?.classList.add('open');
      $('#directorOverlay')?.classList.add('open');
      if (tabName) {
        $$('#directorTabs .drawer-tab').forEach((b) => b.classList.toggle('active', b.dataset.dtab === tabName));
        $$('.drawer-pane').forEach((p) => p.classList.toggle('active', p.dataset.dpane === tabName));
      }
    };
    const closeDrawer = () => {
      $('#directorDrawer')?.classList.remove('open');
      $('#directorOverlay')?.classList.remove('open');
    };

    $('#btnOpenDirector')?.addEventListener('click', () => openDrawer());
    $('#btnCloseDirector')?.addEventListener('click', closeDrawer);
    $('#directorOverlay')?.addEventListener('click', closeDrawer);
    $('#stageSealPill')?.addEventListener('click', () => openDrawer('audit'));
    $('#btnQuickCert')?.addEventListener('click', printOfficialCertificate);

    $$('#directorTabs .drawer-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.dtab;
        $$('#directorTabs .drawer-tab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        $$('.drawer-pane').forEach((p) => p.classList.toggle('active', p.dataset.dpane === t));
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeDrawer();
        $('#urnEarlyModal')?.classList.remove('open');
      }
    });

    // Modal Sorteo Anticipado y Cuenta Regresiva dentro de la Urna
    const closeUed = () => $('#urnEarlyModal')?.classList.remove('open');
    $('#btnUrnOpenEarly')?.addEventListener('click', openUrnEarlyModal);
    $('#btnDirectorEarlyDraw')?.addEventListener('click', () => {
      closeDrawer();
      openUrnEarlyModal();
    });
    $('#btnCloseUed')?.addEventListener('click', closeUed);
    $('#urnEarlyModal')?.addEventListener('click', (e) => {
      if (e.target === $('#urnEarlyModal')) closeUed();
    });

    $$('#uedQuickChips [data-ued-mins]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mins = Number(btn.dataset.uedMins || 0);
        $$('#uedQuickChips .quick-chip').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (mins <= 0) {
          $('#uedDatePicker').value = '';
        } else {
          $('#uedDatePicker').value = toLocalDatetimeInput(new Date(Date.now() + mins * 60000));
        }
      });
    });

    $('#uedDatePicker')?.addEventListener('input', () => {
      $$('#uedQuickChips .quick-chip').forEach((b) => b.classList.remove('active'));
    });

    $('#btnUedSave')?.addEventListener('click', async () => {
      if (!state.currentRaffle) return;
      const rawLocal = ($('#uedDatePicker').value || '').trim();
      let isoTarget = '';
      let publicDrawDate = '';
      if (rawLocal) {
        const parsed = new Date(rawLocal);
        if (Number.isNaN(parsed.getTime())) {
          toast('Fecha y hora inválidas para la cuenta regresiva.');
          return;
        }
        isoTarget = parsed.toISOString();
        if ($('#uedSyncPublic')?.checked) {
          publicDrawDate = formatLocalDrawDate(parsed);
        }
      }
      const btn = $('#btnUedSave');
      btn.disabled = true;
      const res = await window.ApiClient.request('admin', 'configure_early_draw', {
        method: 'POST',
        body: {
          id: state.currentRaffle.id,
          enabled: true,
          early_draw_at: isoTarget,
          public_draw_date: publicDrawDate,
        },
      });
      btn.disabled = false;
      if (!res || !res.ok) {
        toast(res?.error || 'No se pudo configurar el sorteo anticipado.');
        return;
      }
      closeUed();
      toast(isoTarget ? '⏳ Cuenta regresiva activada en vivo.' : '⚡ Sorteo anticipado desbloqueado de inmediato.');
      await loadPool(state.currentRaffle.id, state.mode);
    });

    $('#btnUedDisable')?.addEventListener('click', async () => {
      if (!state.currentRaffle) return;
      const ok = await window.ThemeEngine.confirmDialog({
        title: '¿Bloquear el sorteo nuevamente?',
        message: 'Se cancelará la cuenta regresiva y el botón de girar volverá a requerir el 100% de boletos vendidos.',
        confirmText: 'Sí, bloquear',
        tone: 'warning',
      });
      if (!ok) return;
      const res = await window.ApiClient.request('admin', 'configure_early_draw', {
        method: 'POST',
        body: { id: state.currentRaffle.id, enabled: false, early_draw_at: '' },
      });
      if (!res || !res.ok) {
        toast(res?.error || 'No se pudo bloquear el sorteo.');
        return;
      }
      closeUed();
      toast('Sorteo bloqueado hasta completar el 100%.');
      await loadPool(state.currentRaffle.id, state.mode);
    });

    const toggleChroma = () => {
      closeDrawer();
      document.body.classList.toggle('chroma-mode');
      const active = document.body.classList.contains('chroma-mode');
      toast(active ? 'Modo Chroma OBS activado (fondo #00FF00).' : 'Modo Chroma desactivado.');
    };
    if ($('#btnChromaToggle')) $('#btnChromaToggle').addEventListener('click', toggleChroma);
    if ($('#btnChromaExit')) $('#btnChromaExit').addEventListener('click', toggleChroma);
    if ($('#btnChromaSpin')) $('#btnChromaSpin').addEventListener('click', startDraw);

    $('#btnSoundToggle').addEventListener('click', () => {
      state.soundOn = !state.soundOn;
      $('#btnSoundToggle').textContent = state.soundOn ? '🔊' : '🔇';
      toast(state.soundOn ? 'Sonido activado.' : 'Sonido silenciado.');
    });

    $('#btnFullscreen').addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });

    $('#btnResetDraws').addEventListener('click', async () => {
      if (!state.currentRaffle) return;
      const ok = await window.ThemeEngine.confirmDialog({
        title: '¿Reiniciar historial de pruebas?',
        message: `Se limpiarán los ganadores registrados de "${state.currentRaffle.title}" para volver a sortear desde cero.`,
        confirmText: 'Sí, reiniciar',
        tone: 'danger',
      });
      if (!ok) return;
      await window.ApiClient.request('draw', 'reset_draws', {
        method: 'POST',
        body: { raffle_id: state.currentRaffle.id },
      });
      toast('Historial de sorteos de esta rifa reiniciado.');
      await loadPool(state.currentRaffle.id, state.mode);
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
