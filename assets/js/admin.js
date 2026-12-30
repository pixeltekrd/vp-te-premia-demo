/**
 * AdminApp — Panel de administración responsivo con Estudio Marca Blanca
 */
(function () {
  const state = {
    settings: {},
    diagnostics: {},
    securityLogs: [],
    kpis: {},
    cashDaily: [],
    raffles: [],
    orders: [],
    banks: [],
    winners: [],
    draws: [],
    promoters: [],
    goldenTickets: [],
    orderFilter: 'pending',
    orderSearch: '',
    cashSearch: '',
    cashRaffleFilter: 'all',
    selectedUrnMode: 'tombola',
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function money(val) {
    const sym = state.settings.currency_symbol || 'RD$';
    return `${sym}${Number(val || 0).toLocaleString('es-DO', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  }

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2800);
  }

  async function init() {
    const mode = await window.ApiClient.detectMode();
    $('#modePill').textContent = mode === 'demo' ? 'Modo Demo Online' : 'Servidor PHP Activo';

    const me = await window.ApiClient.request('auth', 'me');
    if (me && me.authenticated) {
      showShell();
      await loadDashboard();
    } else {
      const pub = await window.ApiClient.request('public', 'bootstrap');
      if (pub && pub.settings) window.ThemeEngine.apply(pub.settings);
      $('#loginScreen').style.display = 'grid';
    }

    bindGlobalEvents();
  }

  function showShell() {
    $('#loginScreen').style.display = 'none';
    $('#adminShell').style.display = 'grid';
  }

  async function loadDashboard() {
    const data = await window.ApiClient.request('admin', 'dashboard');
    if (!data || !data.ok) {
      toast(data?.error || 'Error al cargar panel.');
      return;
    }

    state.settings = data.settings || {};
    state.diagnostics = data.diagnostics || {};
    state.securityLogs = data.security_logs || [];
    state.kpis = data.kpis || {};
    state.cashDaily = data.cash_daily || [];
    state.raffles = data.raffles || [];
    state.orders = data.orders || [];
    state.banks = data.banks || [];
    state.winners = data.winners || [];
    state.draws = data.draws || [];
    state.promoters = data.promoters || [];
    state.goldenTickets = data.golden_tickets || [];
    state.selectedUrnMode = state.settings.default_urn_mode || 'tombola';

    window.ThemeEngine.apply(state.settings);

    // KPIs
    const k = state.kpis;
    $('#kpiPending').textContent = k.pending_orders || 0;
    $('#kpiRevenue').textContent = money(k.approved_revenue || 0);
    if ($('#kpiRevenueSplit')) {
      $('#kpiRevenueSplit').textContent = `💵 Efectivo: ${money(k.cash_revenue || 0)} · 🏦 Banco: ${money(k.transfer_revenue || 0)}`;
    }
    $('#kpiTickets').textContent = k.tickets_sold || 0;
    $('#kpiRaffles').textContent = k.active_raffles || 0;

    const unpTickets = Number(k.unprinted_tickets || 0);
    const unpOrders = Number(k.unprinted_orders || 0);
    const unpSplit = $('#kpiUnprintedSplit');
    if (unpSplit) {
      if (unpTickets > 0) {
        unpSplit.textContent = `🖨️ ${unpTickets.toLocaleString('es-DO')} sin imprimir`;
        unpSplit.style.display = 'block';
      } else {
        unpSplit.style.display = 'none';
      }
    }

    const unpBanner = $('#unprintedBanner');
    if (unpBanner) {
      if (unpTickets > 0) {
        $('#unprintedBannerTitle').textContent = `⚠️ Tienes ${unpTickets.toLocaleString('es-DO')} ticket${unpTickets === 1 ? '' : 's'} sin imprimir (${unpOrders} pedido${unpOrders === 1 ? '' : 's'})`;
        $('#unprintedBannerSub').textContent = 'Imprímelos 1 por 1 en tu impresora POS 80mm y deposítalos en la tómbola física para que ningún comprador quede fuera.';
        unpBanner.style.display = 'flex';
      } else {
        unpBanner.style.display = 'none';
      }
    }

    const badge = $('#pendingBadge');
    const mobBadge = $('#mobilePendingBadge');
    if ((k.pending_orders || 0) > 0) {
      badge.textContent = k.pending_orders;
      badge.style.display = 'inline-flex';
      if (mobBadge) {
        mobBadge.textContent = k.pending_orders;
        mobBadge.style.display = 'inline-flex';
      }
    } else {
      badge.style.display = 'none';
      if (mobBadge) mobBadge.style.display = 'none';
    }

    const cashBadge = $('#cashNavBadge');
    if (cashBadge) {
      if ((k.cash_sales_count || 0) > 0) {
        cashBadge.textContent = k.cash_sales_count;
        cashBadge.style.display = 'inline-flex';
      } else {
        cashBadge.style.display = 'none';
      }
    }

    renderHomeTab();
    renderOrders();
    renderCashTab();
    renderBrandingForm();
    renderControlPanel();
    renderRaffles();
    renderGrowthTab();
    renderUrnTab();
    renderBanks();
    renderWinnersAndAudit();
    syncAnalyticsRaffleSelect();
    await loadSalesAnalytics();
  }

  /* ================= INICIO RÁPIDO (VISTA CÓMODA DE 1 VISTAZO) ================= */
  function renderHomeTab() {
    const k = state.kpis || {};
    const pendingCnt = Number(k.pending_orders || 0);
    const unpTickets = Number(k.unprinted_tickets || 0);

    const qaPendPill = $('#qaPendingPill');
    const qaPendSub = $('#qaPendingSub');
    if (qaPendPill) {
      qaPendPill.textContent = pendingCnt;
      qaPendPill.style.display = pendingCnt > 0 ? 'inline-flex' : 'none';
    }
    if (qaPendSub) {
      qaPendSub.textContent = pendingCnt > 0
        ? `${pendingCnt} pendiente${pendingCnt === 1 ? '' : 's'} por aprobar`
        : 'Todo al día · Sin pendientes';
    }

    const qaPrintPill = $('#qaPrintPill');
    const qaPrintSub = $('#qaPrintSub');
    if (qaPrintPill) {
      qaPrintPill.textContent = unpTickets > 99 ? '99+' : unpTickets;
      qaPrintPill.style.display = unpTickets > 0 ? 'inline-flex' : 'none';
    }
    if (qaPrintSub) {
      qaPrintSub.textContent = unpTickets > 0
        ? `${unpTickets.toLocaleString('es-DO')} ticket${unpTickets === 1 ? '' : 's'} sin imprimir`
        : 'Todos los boletos impresos ✓';
    }

    // Bloque Rifa Activa Principal
    const rBox = $('#homeActiveRaffle');
    if (rBox) {
      const activeRaffle = state.raffles.find((r) => r.status === 'active') || state.raffles[0];
      if (!activeRaffle) {
        rBox.innerHTML = `
          <div class="home-empty-ok" style="background:var(--surface-subtle);border-color:var(--border);color:var(--text);">
            <strong>Aún no tienes rifas activas</strong>
            <span>Crea tu primera rifa en 3 pasos rápidos.</span>
            <div style="margin-top:12px;">
              <button type="button" class="btn btn-primary btn-sm" id="homeEmptyNewRaffle">+ Crear Rifa</button>
            </div>
          </div>`;
        const btn = $('#homeEmptyNewRaffle');
        if (btn) btn.addEventListener('click', () => openRaffleModal(0));
      } else {
        const total = Math.max(1, Number(activeRaffle.total_tickets || 1));
        const sold = Number(activeRaffle.sold_count || 0);
        const pct = Math.min(100, Math.round((sold / total) * 1000) / 10);
        const imgSrc = activeRaffle.image_url || 'assets/images/vp-logo-clean.png';
        rBox.innerHTML = `
          <div class="home-raffle-box">
            <div class="home-raffle-top">
              <img class="home-raffle-img" src="${esc(imgSrc)}" alt="${esc(activeRaffle.title)}">
              <div class="home-raffle-meta">
                <h3>${esc(activeRaffle.title)}</h3>
                <div class="home-raffle-stats">
                  <span>🎟️ ${sold.toLocaleString('es-DO')} / ${total.toLocaleString('es-DO')}</span>
                  <span>💰 ${money(activeRaffle.revenue_approved || 0)}</span>
                  <span>🏷️ ${money(activeRaffle.ticket_price || 0)} c/u</span>
                </div>
              </div>
            </div>
            <div class="home-progress-wrap">
              <div class="home-progress-row">
                <span>Progreso de ventas</span>
                <span style="color:var(--primary);">${pct}%</span>
              </div>
              <div class="home-progress-bar">
                <div class="home-progress-fill" style="width:${Math.max(pct, sold > 0 ? 2 : 0)}%;"></div>
              </div>
            </div>
            <div class="home-raffle-actions">
              <button type="button" class="btn btn-primary btn-sm" data-home-pos="${activeRaffle.id}">🖨️ Imprimir POS 80mm</button>
              <button type="button" class="btn btn-secondary btn-sm" data-home-dossier="${activeRaffle.id}">📋 Ver Expediente</button>
              <button type="button" class="btn btn-ghost btn-sm" data-home-edit="${activeRaffle.id}">✏️ Editar</button>
            </div>
          </div>`;

        const posBtn = rBox.querySelector('[data-home-pos]');
        if (posBtn) posBtn.addEventListener('click', () => openPosPrintModal(Number(activeRaffle.id), false));
        const dosBtn = rBox.querySelector('[data-home-dossier]');
        if (dosBtn) dosBtn.addEventListener('click', () => openRaffleDossier(Number(activeRaffle.id)));
        const edBtn = rBox.querySelector('[data-home-edit]');
        if (edBtn) edBtn.addEventListener('click', () => openRaffleModal(Number(activeRaffle.id)));
      }
    }

    // Bloque Pendientes por Aprobar Ahora
    const pBox = $('#homePendingList');
    if (pBox) {
      const pendingOrders = state.orders.filter((o) => o.status === 'pending').slice(0, 5);
      if (!pendingOrders.length) {
        pBox.innerHTML = `
          <div class="home-empty-ok">
            <strong>✓ Todo al día</strong>
            <span>No hay transferencias pendientes por aprobar en este momento.</span>
          </div>`;
      } else {
        pBox.innerHTML = `<div class="home-pending-list">${pendingOrders.map((o) => `
          <div class="home-pending-item" data-home-order="${o.id}" role="button" tabindex="0">
            <div class="home-pending-left">
              <strong>${esc(o.customer_name || 'Cliente')}</strong>
              <small>${esc(o.order_code || '')} · ${Number(o.quantity || 0)} boleto(s) · ${esc(o.bank_name || 'Transferencia')}</small>
            </div>
            <div class="home-pending-right">
              <strong>${money(o.total_amount || 0)}</strong>
              <span>${o.duplicate_of_code ? '⚠️ Revisar duplicado' : 'Tocar para aprobar →'}</span>
            </div>
          </div>
        `).join('')}</div>`;
        pBox.querySelectorAll('[data-home-order]').forEach((row) => {
          const open = () => openOrderDetail(Number(row.dataset.homeOrder));
          row.addEventListener('click', open);
          row.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              open();
            }
          });
        });
      }
    }
  }

  /* ================= TRANSFERENCIAS ================= */
  function describeDuplicateMatch(o) {
    const sim = Number(o.duplicate_similarity || 0);
    const reason = String(o.duplicate_reason || '');
    if (reason === 'exact_file') {
      return { short: '100% archivo idéntico', badge: '100% IDÉNTICO' };
    }
    if (reason === 'visual_match') {
      const pct = sim > 0 ? `${sim}%` : 'alta';
      return { short: `${pct} similitud visual (posible captura re-enviada)`, badge: `${pct} VISUAL` };
    }
    if (reason === 'reference') {
      return { short: 'mismo número de referencia', badge: 'MISMA REF' };
    }
    if (sim > 0) {
      return { short: `${sim}% coincidencia`, badge: `${sim}% COINCIDENCIA` };
    }
    return { short: 'comprobante coincidente', badge: 'DUPLICADO' };
  }

  async function quickPrintOrderTickets(o) {
    if (!o || !window.Pos80Printer || !o.tickets || !o.tickets.length) return;
    const items = o.tickets.map((tkNum) => ({
      ticket_number: tkNum,
      customer_name: o.customer_name,
      customer_phone: o.customer_phone,
      customer_city: o.customer_city || '',
      order_code: o.order_code,
      assigned_at: o.reviewed_at || o.created_at || '',
    }));
    await window.Pos80Printer.printTickets(items, {
      brandName: state.settings.brand_name || 'VP Te Premia',
      raffleTitle: o.raffle_title || '',
    }, { paperWidth: '80mm', layout: 'standard', cutMode: 'page_cut' });
    const confirmMark = await window.ThemeEngine.confirmDialog({
      title: '¿Marcar boletos como impresos?',
      message: `Se enviaron ${items.length} boleto(s) del pedido ${o.order_code} (${o.customer_name}) a la impresora POS 80mm (1 por 1). ¿Confirmas que salieron bien para marcarlos como IMPRESOS y quitar el aviso pendiente?`,
      confirmText: 'Sí, marcar impresos',
      cancelText: 'Aún no',
      tone: 'primary',
    });
    if (confirmMark) {
      await window.ApiClient.request('admin', 'mark_tickets_printed', {
        method: 'POST',
        body: { order_id: Number(o.id), printed: true },
      });
      toast(`✓ ${items.length} boleto(s) marcados como impresos.`);
      await loadDashboard();
      if (currentDossier && Number(currentDossier.raffle.id) === Number(o.raffle_id)) {
        await openRaffleDossier(o.raffle_id, true);
      }
    }
  }

  function renderOrders() {
    const container = $('#ordersList');
    const pendingCount = state.orders.filter((o) => o.status === 'pending').length;
    const approvedCount = state.orders.filter((o) => o.status === 'approved').length;
    const dupCount = state.orders.filter((o) => Boolean(o.duplicate_of_code)).length;
    const cashCount = state.orders.filter((o) => (o.payment_method || 'transfer') === 'cash').length;
    const unprintedOrdCount = state.orders.filter((o) => o.status === 'approved' && Number(o.unprinted_tickets_count || 0) > 0).length;

    const pendTabBtn = $('#orderStatusFilters [data-ostatus="pending"]');
    if (pendTabBtn) pendTabBtn.textContent = pendingCount > 0 ? `Pendientes (${pendingCount})` : 'Pendientes';
    const apprTabBtn = $('#orderStatusFilters [data-ostatus="approved"]');
    if (apprTabBtn) apprTabBtn.textContent = approvedCount > 0 ? `Aprobados (${approvedCount})` : 'Aprobados';
    const dupTabBtn = $('#filterBtnDuplicates');
    if (dupTabBtn) {
      dupTabBtn.textContent = dupCount > 0 ? `⚠️ Duplicados (${dupCount})` : '⚠️ Duplicados';
      dupTabBtn.classList.toggle('has-alerts', dupCount > 0);
    }
    const unpTabBtn = $('#filterBtnUnprinted');
    if (unpTabBtn) {
      unpTabBtn.textContent = unprintedOrdCount > 0 ? `🖨️ Sin imprimir (${unprintedOrdCount})` : '🖨️ Sin imprimir';
      unpTabBtn.classList.toggle('has-alerts', unprintedOrdCount > 0);
    }
    const cashTabBtn = $('#filterBtnCash');
    if (cashTabBtn) {
      cashTabBtn.textContent = cashCount > 0 ? `💵 Efectivo (${cashCount})` : '💵 Efectivo';
    }

    const q = (state.orderSearch || '').trim().toLowerCase();
    const filtered = state.orders.filter((o) => {
      if (state.orderFilter === 'duplicates') {
        if (!o.duplicate_of_code) return false;
      } else if (state.orderFilter === 'unprinted') {
        if (!(o.status === 'approved' && Number(o.unprinted_tickets_count || 0) > 0)) return false;
      } else if (state.orderFilter === 'cash') {
        if ((o.payment_method || 'transfer') !== 'cash') return false;
      } else if (state.orderFilter !== 'all' && o.status !== state.orderFilter) {
        return false;
      }
      if (!q) return true;
      const hay = `${o.customer_name || ''} ${o.customer_phone || ''} ${o.order_code || ''} ${o.transfer_reference || ''} ${o.raffle_title || ''} ${o.promoter_code || ''} ${o.duplicate_of_code || ''}`.toLowerCase();
      return hay.includes(q);
    });

    if (!filtered.length) {
      const emptyMsg = q
        ? 'No encontramos pedidos con esa búsqueda.'
        : (state.orderFilter === 'duplicates'
            ? 'No hay comprobantes marcados como duplicados.'
            : (state.orderFilter === 'unprinted'
                ? '¡Excelente! Todos los boletos aprobados ya fueron impresos en POS 80mm.'
                : (state.orderFilter === 'cash'
                    ? 'Aún no hay ventas registradas en efectivo. Usa el botón "💵 Venta en Efectivo (Local)".'
                    : 'No hay pedidos en esta categoría.')));
      container.innerHTML = `<div class="empty-state">${emptyMsg}</div>`;
      return;
    }

    const statusMap = { pending: 'Pendiente', approved: 'Aprobado', rejected: 'Rechazado' };

    container.innerHTML = filtered.map((o) => {
      const isCash = (o.payment_method || 'transfer') === 'cash';
      const totalTks = (o.tickets || []).length;
      const unpTks = Number(o.unprinted_tickets_count ?? (o.status === 'approved' ? totalTks : 0));
      const printPillHtml = (o.status === 'approved' && totalTks > 0)
        ? (unpTks > 0
            ? `<span class="print-status-pill unprinted">🖨️ Sin imprimir (${unpTks}${unpTks < totalTks ? `/${totalTks}` : ''})</span>`
            : `<span class="print-status-pill printed">✓ Impresos (${totalTks})</span>`)
        : '';

      const dupInfo = o.duplicate_of_code ? describeDuplicateMatch(o) : null;
      const dupAlertHtml = o.duplicate_of_code ? `
        <div class="dup-alert-chip">
          ⚠️ ALERTA ANTIFRAUDE: Coincide con <strong>${esc(o.duplicate_of_code)}</strong> · ${esc(dupInfo.short)}
        </div>
      ` : '';

      const promHtml = o.promoter_code ? `
        <div style="margin-top:4px;font-size:0.78rem;color:var(--accent);font-family:var(--font-mono);">
          Promotor: @${esc(o.promoter_code)} · Comisión: ${money(o.commission_amount || 0)}
        </div>
      ` : '';

      return `
        <div class="order-row-card clickable" data-open-order="${o.id}" tabindex="0" role="button" ${o.duplicate_of_code ? 'style="border-color:rgba(220,38,38,0.55);"' : (o.status === 'approved' && unpTks > 0 ? 'style="border-color:rgba(217,119,6,0.45);"' : '')}>
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
              <strong>${esc(o.customer_name)}</strong>
              <span class="status-tag ${o.status}">${statusMap[o.status] || o.status}</span>
              ${isCash ? `<span class="cash-pill-tag">💵 Efectivo</span>` : ''}
              ${printPillHtml}
              <span style="font-family:var(--font-mono);font-size:0.78rem;color:var(--text-muted);">${esc(o.order_code)}</span>
            </div>
            <div style="font-size:0.86rem;color:var(--text-muted);">
              ${esc(o.raffle_title)} · <strong>${o.quantity} boletos</strong> · <strong style="color:var(--text);">${money(o.total_amount)}</strong>
            </div>
            <div style="font-size:0.8rem;color:var(--text-muted);margin-top:3px;">
              WhatsApp: ${esc(o.customer_phone)} · ${isCash ? `Cobrado en local${o.sold_by ? ` (${esc(o.sold_by)})` : ''}` : `Banco: ${esc(o.bank_name_snapshot || 'Transferencia')}${o.transfer_reference ? ` · Ref: ${esc(o.transfer_reference)}` : ''}`}
            </div>
            ${promHtml}
            ${dupAlertHtml}
            ${o.tickets && o.tickets.length
              ? `<div class="ticket-pills" style="margin-top:8px;">${o.tickets.slice(0, 8).map((t) => `<span class="ticket-badge">#${esc(t)}</span>`).join('')}${o.tickets.length > 8 ? `<span class="ticket-badge">+${o.tickets.length - 8}</span>` : ''}</div>`
              : ''}
          </div>

          <div style="display:flex;align-items:center;gap:10px;">
            ${isCash
              ? `<div style="font-size:0.76rem;color:#15803d;padding:8px 10px;border:1px solid rgba(22,163,74,0.35);background:rgba(22,163,74,0.08);border-radius:10px;font-weight:700;text-align:center;">💵 Pago en<br>Efectivo</div>`
              : (o.receipt_url
                ? `<img src="${esc(o.receipt_url)}" class="receipt-thumb" alt="Comprobante">`
                : `<div style="font-size:0.76rem;color:var(--text-muted);padding:8px 10px;border:1px dashed var(--border);border-radius:10px;">Sin foto adjunta<br>(Ref: ${esc(o.transfer_reference || 'N/A')})</div>`)}
          </div>

          <div class="order-actions">
            ${o.status === 'approved' && unpTks > 0 ? `<button type="button" class="btn btn-primary btn-sm" data-quick-print-order="${o.id}">🖨️ Imprimir (${totalTks})</button>` : ''}
            <span class="order-open-pill">Ver detalle →</span>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('[data-quick-print-order]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const oid = Number(btn.dataset.quickPrintOrder);
        const ord = state.orders.find((x) => Number(x.id) === oid);
        if (ord) quickPrintOrderTickets(ord);
      });
    });

    container.querySelectorAll('[data-open-order]').forEach((row) => {
      const trigger = () => openOrderDetail(Number(row.dataset.openOrder));
      row.addEventListener('click', trigger);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          trigger();
        }
      });
    });
  }

  function openOrderDetail(orderId) {
    const o = state.orders.find((x) => Number(x.id) === Number(orderId));
    if (!o) return;

    const statusMap = { pending: 'Pendiente de Revisión', approved: 'Aprobado', rejected: 'Rechazado' };
    const shortStatusMap = { pending: 'Pendiente', approved: 'Aprobado', rejected: 'Rechazado' };
    const approvedTpl = state.settings.wa_template_approved || '¡Hola {nombre}! Tu compra ({codigo}) para "{rifa}" fue APROBADA. Tus boletos asignados al azar son: {boletos}. ¡Mucha suerte!';
    const waClean = String(o.customer_phone || '').replace(/\D+/g, '');
    const waTicketsText = o.tickets && o.tickets.length
      ? approvedTpl
          .replace(/\{nombre\}/g, o.customer_name)
          .replace(/\{codigo\}/g, o.order_code)
          .replace(/\{rifa\}/g, o.raffle_title)
          .replace(/\{boletos\}/g, o.tickets.map((t) => '#' + t).join(', '))
      : `Hola ${o.customer_name}, te escribimos sobre tu pedido ${o.order_code} en ${state.settings.brand_name || ''}.`;

    $('#odTitle').textContent = `Pedido ${o.order_code}`;
    $('#odSub').textContent = `${statusMap[o.status] || o.status}${o.created_at ? ' · ' + o.created_at : ''}`;

    const origOrder = o.duplicate_of_code
      ? state.orders.find((x) => x.order_code === o.duplicate_of_code)
      : null;
    const dupInfo = o.duplicate_of_code ? describeDuplicateMatch(o) : null;

    const dupBanner = o.duplicate_of_code ? `
      <div class="dup-alert-banner">
        <strong>⚠️ ALERTA ANTIFRAUDE (${esc(dupInfo.badge)}):</strong>
        Este comprobante coincide con el pedido anterior <strong>${esc(o.duplicate_of_code)}</strong> (${esc(dupInfo.short)}). Verifica el depósito real en tu cuenta bancaria antes de aprobar.
      </div>
    ` : '';

    const compareBlock = o.duplicate_of_code ? `
      <div class="dup-compare-wrap">
        <div class="dup-compare-head">
          <div class="dup-compare-title">🔍 Comparación Lado a Lado</div>
          <span class="dup-sim-pill">${esc(dupInfo.badge)}</span>
        </div>
        <div class="dup-compare-grid">
          <div class="dup-compare-card">
            <div class="dup-compare-lbl">Este pedido (${esc(o.order_code)})</div>
            <div class="dup-compare-meta">
              <strong>${esc(o.customer_name)}</strong> · ${esc(shortStatusMap[o.status] || o.status)}<br>
              ${o.created_at ? esc(o.created_at) : ''} · ${money(o.total_amount)}
            </div>
            ${o.receipt_url
              ? `<img src="${esc(o.receipt_url)}" class="dup-compare-img" data-zoom-src="${esc(o.receipt_url)}" alt="Comprobante actual">`
              : `<div style="font-size:0.78rem;color:var(--text-muted);padding:16px 8px;text-align:center;">Sin imagen adjunta</div>`}
          </div>
          <div class="dup-compare-card orig">
            <div class="dup-compare-lbl">Pedido original (${esc(o.duplicate_of_code)})</div>
            ${origOrder ? `
              <div class="dup-compare-meta">
                <strong>${esc(origOrder.customer_name)}</strong> · ${esc(shortStatusMap[origOrder.status] || origOrder.status)}<br>
                ${origOrder.created_at ? esc(origOrder.created_at) : ''} · ${money(origOrder.total_amount)}
              </div>
              ${origOrder.receipt_url
                ? `<img src="${esc(origOrder.receipt_url)}" class="dup-compare-img" data-zoom-src="${esc(origOrder.receipt_url)}" alt="Comprobante original">`
                : `<div style="font-size:0.78rem;color:var(--text-muted);padding:16px 8px;text-align:center;">Sin imagen adjunta</div>`}
              <button type="button" class="btn btn-secondary btn-sm" data-jump-order="${origOrder.id}" style="margin-top:auto;">Ver pedido original ${esc(origOrder.order_code)} →</button>
            ` : `
              <div class="dup-compare-meta">
                Pedido registrado anteriormente con código <strong>${esc(o.duplicate_of_code)}</strong>.
              </div>
            `}
          </div>
        </div>
      </div>
    ` : '';

    const isCashOrder = (o.payment_method || 'transfer') === 'cash';
    const receiptBlock = o.duplicate_of_code
      ? compareBlock
      : (isCashOrder
        ? `<div class="detail-receipt-box" style="background:rgba(22,163,74,0.08);border-color:rgba(22,163,74,0.35);color:#14532d;text-align:left;">
             <div style="font-size:0.78rem;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px;">💵 Venta Presencial en Efectivo (Caja Local)</div>
             <div style="display:flex;flex-wrap:wrap;gap:14px;font-size:0.84rem;">
               <span>Cobrado: <strong>${money(o.total_amount)}</strong></span>
               ${o.cash_received !== null && o.cash_received !== undefined ? `<span>Recibido: <strong>${money(o.cash_received)}</strong></span>` : ''}
               ${o.cash_change !== null && o.cash_change !== undefined ? `<span>Devuelta: <strong>${money(o.cash_change)}</strong></span>` : ''}
               ${o.sold_by ? `<span>Cajero: <strong>${esc(o.sold_by)}</strong></span>` : ''}
             </div>
           </div>`
        : (o.receipt_url
          ? `<div class="detail-receipt-box">
               <div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:10px;text-transform:uppercase;letter-spacing:0.08em;font-weight:700;">Comprobante adjunto (toca para ampliar)</div>
               <img src="${esc(o.receipt_url)}" class="detail-receipt-img" id="odReceiptImg" alt="Comprobante de transferencia">
             </div>`
          : `<div class="detail-receipt-box" style="color:var(--text-muted);font-size:0.86rem;">
               Sin imagen de comprobante adjunta.<br>Referencia reportada: <strong style="color:var(--text);font-family:var(--font-mono);">${esc(o.transfer_reference || 'No indicada')}</strong>
             </div>`));

    const odUnp = Number(o.unprinted_tickets_count ?? (o.status === 'approved' ? (o.tickets || []).length : 0));
    const ticketsBlock = o.tickets && o.tickets.length
      ? `<div style="margin-top:4px;">
           ${o.status === 'approved' && odUnp > 0 ? `<div class="od-unprinted-warn">⚠️ Faltan ${odUnp} de ${o.tickets.length} boleto(s) de este pedido por imprimir en POS 80mm.</div>` : ''}
           <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
             <div style="font-size:0.74rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.08em;font-weight:700;">Boletos asignados (${o.tickets.length}) · Toca un boleto para imprimir 1 por 1 en POS 80mm</div>
           </div>
           <div class="ticket-pills">${o.tickets.map((t) => `<button type="button" class="ticket-pill-print" data-print-single-tk="${esc(t)}" title="Imprimir boleto #${esc(t)} en POS 80mm">🖨️ #${esc(t)}</button>`).join('')}</div>
         </div>`
      : '';

    const noteBlock = o.admin_note
      ? `<div style="margin-top:12px;padding:10px 12px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border);font-size:0.82rem;color:var(--text-muted);">
           <strong>Nota administrativa:</strong> ${esc(o.admin_note)}
         </div>`
      : '';

    $('#odBody').innerHTML = `
      ${dupBanner}
      <div class="detail-info-grid">
        <div class="detail-cell">
          <div class="detail-cell-label">Participante</div>
          <div class="detail-cell-val">${esc(o.customer_name)}</div>
        </div>
        <div class="detail-cell">
          <div class="detail-cell-label">WhatsApp</div>
          <div class="detail-cell-val">${esc(o.customer_phone)}</div>
        </div>
        <div class="detail-cell">
          <div class="detail-cell-label">Rifa</div>
          <div class="detail-cell-val">${esc(o.raffle_title)}</div>
        </div>
        <div class="detail-cell">
          <div class="detail-cell-label">Cantidad y Total</div>
          <div class="detail-cell-val" style="color:var(--primary);">${o.quantity} boletos · ${money(o.total_amount)}</div>
        </div>
        <div class="detail-cell">
          <div class="detail-cell-label">Banco / Referencia</div>
          <div class="detail-cell-val">${esc(o.bank_name_snapshot || 'Transferencia')}${o.transfer_reference ? ` · <span style="font-family:var(--font-mono);">${esc(o.transfer_reference)}</span>` : ''}</div>
        </div>
        <div class="detail-cell">
          <div class="detail-cell-label">${o.promoter_code ? 'Promotor y Comisión' : 'Ciudad'}</div>
          <div class="detail-cell-val">${o.promoter_code ? `@${esc(o.promoter_code)} · ${money(o.commission_amount || 0)}` : esc(o.customer_city || 'No indicada')}</div>
        </div>
      </div>
      ${receiptBlock}
      ${ticketsBlock}
      ${noteBlock}
    `;

    const imgEl = $('#odReceiptImg');
    if (imgEl) {
      imgEl.addEventListener('click', () => {
        $('#lightboxImg').src = o.receipt_url;
        $('#receiptModal').classList.add('open');
      });
    }
    $('#odBody').querySelectorAll('[data-zoom-src]').forEach((el) => {
      el.addEventListener('click', () => {
        $('#lightboxImg').src = el.dataset.zoomSrc;
        $('#receiptModal').classList.add('open');
      });
    });
    $('#odBody').querySelectorAll('[data-jump-order]').forEach((btn) => {
      btn.addEventListener('click', () => openOrderDetail(Number(btn.dataset.jumpOrder)));
    });
    $('#odBody').querySelectorAll('[data-print-single-tk]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.Pos80Printer) return;
        const tkNum = btn.dataset.printSingleTk;
        await window.Pos80Printer.printTickets([{
          ticket_number: tkNum,
          customer_name: o.customer_name,
          customer_phone: o.customer_phone,
          customer_city: o.customer_city || '',
          order_code: o.order_code,
          assigned_at: o.reviewed_at || o.created_at || '',
        }], {
          brandName: state.settings.brand_name || 'VP Te Premia',
          raffleTitle: o.raffle_title || '',
        }, { paperWidth: '80mm', layout: 'standard', cutMode: 'page_cut' });
        toast(`Boleto #${tkNum} enviado a impresora POS 80mm.`);
      });
    });

    const foot = $('#odFoot');
    if (o.status === 'pending') {
      foot.innerHTML = `
        <div class="detail-footer-actions">
          <button class="btn btn-danger-solid btn-block" type="button" id="odBtnReject">Rechazar Transferencia</button>
          <button class="btn btn-primary btn-block" type="button" id="odBtnApprove">Aprobar y Asignar</button>
        </div>
      `;
      $('#odBtnApprove').addEventListener('click', () => openDecisionConfirm(o, 'approved'));
      $('#odBtnReject').addEventListener('click', () => openDecisionConfirm(o, 'rejected'));
    } else if (o.status === 'approved') {
      const hasTks = o.tickets && o.tickets.length > 0;
      foot.innerHTML = `
        <div class="detail-footer-actions" style="flex-wrap:wrap;">
          ${isCashOrder ? `<button class="btn btn-primary btn-block" type="button" id="odBtnCashReceipt">🧾 Recibo Cliente (POS 80mm)</button>` : ''}
          ${hasTks ? `<button class="btn ${isCashOrder ? 'btn-secondary' : 'btn-primary'} btn-block" type="button" id="odBtnPrintPos">🖨️ Boletos Tómbola 1×1 (${o.tickets.length})</button>` : ''}
          ${hasTks ? `<button class="btn btn-secondary btn-block" type="button" id="odBtnVipPass">Pase VIP 9:16 (QR)</button>` : ''}
          <a class="btn btn-secondary btn-block" href="https://wa.me/${waClean}?text=${encodeURIComponent(waTicketsText)}" target="_blank" rel="noopener">Enviar por WhatsApp</a>
        </div>
      `;
      if ($('#odBtnCashReceipt')) {
        $('#odBtnCashReceipt').addEventListener('click', async () => {
          if (!window.Pos80Printer) return;
          await window.Pos80Printer.printCashReceipt(o, {
            brandName: state.settings.brand_name || 'VP Te Premia',
            logoUrl: state.settings.logo_url || 'assets/images/vp-logo-clean.png',
            raffleTitle: o.raffle_title || '',
            currency: state.settings.currency_symbol || 'RD$',
            whatsapp: state.settings.whatsapp_number || '',
          }, { paperWidth: '80mm', cutMode: 'page_cut' });
          toast(`Recibo de cobro ${o.order_code} enviado a POS 80mm.`);
        });
      }
      if ($('#odBtnPrintPos')) {
        $('#odBtnPrintPos').addEventListener('click', async () => {
          await quickPrintOrderTickets(o);
          const refreshed = state.orders.find((x) => Number(x.id) === Number(o.id));
          if (refreshed && $('#orderDetailModal').classList.contains('open')) {
            openOrderDetail(refreshed.id);
          }
        });
      }
      if ($('#odBtnVipPass')) {
        $('#odBtnVipPass').addEventListener('click', () => {
          if (!window.TicketPass) return;
          const raf = state.raffles.find((r) => Number(r.id) === Number(o.raffle_id));
          const base = window.location.href.replace(/admin\.html.*$/i, 'index.html');
          const verifyUrl = `${base}?verify=${encodeURIComponent(o.customer_phone || '')}`;
          window.TicketPass.openModal({
            order: {
              ...o,
              raffle_image: (raf && raf.image_url) || 'assets/images/prize-pickup.jpg',
              draw_date: (raf && raf.draw_date) || 'Próximamente',
            },
            settings: state.settings,
            verifyUrl,
          });
        });
      }
    } else {
      foot.innerHTML = `
        <div class="detail-footer-actions">
          <a class="btn btn-secondary btn-block" href="https://wa.me/${waClean}?text=${encodeURIComponent(waTicketsText)}" target="_blank" rel="noopener">Escribir por WhatsApp</a>
          <button class="btn btn-ghost btn-block" type="button" id="odBtnClose">Cerrar</button>
        </div>
      `;
      $('#odBtnClose').addEventListener('click', () => $('#orderDetailModal').classList.remove('open'));
    }

    $('#orderDetailModal').classList.add('open');
  }

  function openDecisionConfirm(o, decision) {
    const isApprove = decision === 'approved';
    const icon = $('#cfIcon');
    const btn = $('#cfConfirmBtn');
    const warn = $('#cfExtraWarn');
    const reasonWrap = $('#cfReasonWrap');
    const reasonInput = $('#cfReasonInput');

    icon.className = `confirm-icon ${isApprove ? 'approve' : 'reject'}`;
    icon.textContent = isApprove ? '✓' : '!';
    $('#cfTitle').textContent = isApprove ? '¿Confirmar aprobación?' : '¿Confirmar rechazo?';

    if (isApprove) {
      $('#cfMessage').innerHTML = `¿Seguro que deseas <strong>APROBAR</strong> el pedido <strong>${esc(o.order_code)}</strong> de <strong>${esc(o.customer_name)}</strong> por <strong>${money(o.total_amount)}</strong> y asignar <strong>${o.quantity} boletos al azar</strong>?`;
      btn.className = 'btn btn-primary btn-block';
      btn.textContent = 'Sí, Aprobar y Asignar';
      reasonWrap.style.display = 'none';
    } else {
      $('#cfMessage').innerHTML = `¿Seguro que deseas <strong>RECHAZAR</strong> el pedido <strong>${esc(o.order_code)}</strong> de <strong>${esc(o.customer_name)}</strong> (${money(o.total_amount)}) y liberar sus <strong>${o.quantity} boletos</strong>?`;
      btn.className = 'btn btn-danger-solid btn-block';
      btn.textContent = 'Sí, Rechazar Pedido';
      reasonInput.value = '';
      reasonWrap.style.display = 'block';
    }

    if (isApprove && o.duplicate_of_code) {
      const dupInfo = describeDuplicateMatch(o);
      warn.style.display = 'block';
      warn.textContent = `⚠️ Atención (${dupInfo.badge}): Este comprobante coincide con ${o.duplicate_of_code} (${dupInfo.short}). Confirma el depósito real en tu banco antes de continuar.`;
    } else {
      warn.style.display = 'none';
    }

    btn.onclick = async () => {
      btn.disabled = true;
      const note = isApprove ? '' : (reasonInput.value.trim() || 'Comprobante no verificado');
      await reviewOrder(Number(o.id), decision, note);
      btn.disabled = false;
      $('#confirmActionModal').classList.remove('open');
      $('#orderDetailModal').classList.remove('open');
    };

    $('#confirmActionModal').classList.add('open');
  }

  async function reviewOrder(orderId, decision, adminNote = '') {
    const res = await window.ApiClient.request('admin', 'review_order', {
      method: 'POST',
      body: { order_id: orderId, decision, admin_note: adminNote },
    });
    if (!res || !res.ok) {
      toast(res?.error || 'No se pudo procesar el pedido.');
      return;
    }
    if (decision === 'approved') {
      if (res.golden_hits && res.golden_hits.length) {
        const hitStr = res.golden_hits.map((h) => `#${h.ticket_number} (${h.prize_label})`).join(', ');
        toast(`🏆 ¡BOLETO PREMIADO OCULTO GANADO! ${hitStr}`);
      } else {
        toast(`¡Aprobado! Boletos asignados: ${(res.tickets || []).map((t) => '#' + t).join(', ')}`);
      }
    } else {
      toast('Pedido rechazado y boletos liberados.');
    }
    await loadDashboard();
    if (currentDossier && $('#raffleDossierModal').classList.contains('open')) {
      await openRaffleDossier(currentDossier.raffle.id, true);
    }
  }

  /* ================= MARCA BLANCA Y ESTILOS ================= */
  function renderBrandingForm() {
    const s = state.settings;
    const grid = $('#themeCardsGrid');
    const presets = window.ThemeEngine.THEME_PRESETS;

    $('#inputThemeStyle').value = s.theme_style || 'luxury-dark';
    grid.innerHTML = Object.entries(presets).map(([key, info]) => `
      <button type="button" class="theme-choice ${key === s.theme_style ? 'selected' : ''}" data-pick-theme="${key}">
        <div class="theme-swatches">
          <span class="swatch" style="background:${info.colors.color_bg}"></span>
          <span class="swatch" style="background:${info.colors.color_surface}"></span>
          <span class="swatch" style="background:${info.colors.color_primary}"></span>
          <span class="swatch" style="background:${info.colors.color_accent}"></span>
        </div>
        <strong style="display:block;margin-bottom:4px;">${esc(info.name)}</strong>
        <span style="font-size:0.78rem;color:var(--text-muted);line-height:1.35;display:block;">${esc(info.desc)}</span>
      </button>
    `).join('');

    grid.querySelectorAll('[data-pick-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.pickTheme;
        $('#inputThemeStyle').value = key;
        grid.querySelectorAll('.theme-choice').forEach((el) => el.classList.remove('selected'));
        btn.classList.add('selected');
        // Previsualización inmediata en vivo
        const presetColors = presets[key].colors;
        if (!$('#toggleCustomColors').checked) {
          syncColorPickers(presetColors);
        }
        previewBrandingLive();
      });
    });

    const useCustom = String(s.use_custom_colors || '0') === '1';
    $('#toggleCustomColors').checked = useCustom;
    $('#inputUseCustomColors').value = useCustom ? '1' : '0';
    $('#customColorsWrap').style.display = useCustom ? 'block' : 'none';

    syncColorPickers(s);

    $('#setBrandName').value = s.brand_name || '';
    $('#setCurrency').value = s.currency_symbol || 'RD$';
    $('#setWa').value = s.whatsapp_number || '';
    $('#setIg').value = s.instagram_handle || '';
    $('#setCountry').value = s.country_label || '';
    $('#setLocation').value = s.location_text || '';
    $('#setTagline').value = s.brand_tagline || '';
    $('#setSubtitle').value = s.brand_subtitle || '';
    $('#setEmail').value = s.contact_email || '';

    if (s.logo_url) {
      $('#prevLogoLight').src = s.logo_url;
      $('#prevLogoLight').style.display = 'block';
    } else {
      $('#prevLogoLight').removeAttribute('src');
      $('#prevLogoLight').style.display = 'none';
    }
    if (s.logo_dark_url) {
      $('#prevLogoDark').src = s.logo_dark_url;
      $('#prevLogoDark').style.display = 'block';
    } else {
      $('#prevLogoDark').removeAttribute('src');
      $('#prevLogoDark').style.display = 'none';
    }
  }

  function syncColorPickers(src) {
    $('#cpPrimary').value = src.color_primary || '#d4a853';
    $('#cpSecondary').value = src.color_secondary || '#202532';
    $('#cpAccent').value = src.color_accent || '#22c55e';
    $('#cpBg').value = src.color_bg || '#0b0d11';
    $('#cpSurface').value = src.color_surface || '#13161e';
    $('#cpText').value = src.color_text || '#f5f3ee';
  }

  function previewBrandingLive() {
    window.ThemeEngine.apply({
      ...state.settings,
      theme_style: $('#inputThemeStyle').value,
      use_custom_colors: $('#toggleCustomColors').checked ? '1' : '0',
      color_primary: $('#cpPrimary').value,
      color_secondary: $('#cpSecondary').value,
      color_accent: $('#cpAccent').value,
      color_bg: $('#cpBg').value,
      color_surface: $('#cpSurface').value,
      color_text: $('#cpText').value,
      brand_name: $('#setBrandName').value || state.settings.brand_name,
    });
  }

  /* ================= PANEL DE CONTROL Y CONFIGURACIONES ================= */
  function renderControlPanel() {
    const s = state.settings;
    const d = state.diagnostics || {};

    // Diagnóstico del servidor y defensas activas
    const diagGrid = $('#diagnosticsGrid');
    if (diagGrid) {
      const items = [
        { lbl: 'Motor de BD', val: d.db_driver || 'SQLITE', cls: 'diag-ok' },
        { lbl: 'Versión PHP', val: d.php_version || '8.x', cls: 'diag-ok' },
        { lbl: 'Protección CSRF + Origen', val: d.csrf_enabled !== false ? 'Activa ✓' : 'Inactiva', cls: 'diag-ok' },
        { lbl: 'Rate Limit Anti-Fuerza Bruta', val: d.rate_limit_enabled !== false ? 'Activo ✓' : 'Inactivo', cls: 'diag-ok' },
        { lbl: 'Re-codificación GD (Uploads)', val: d.gd_enabled !== false ? 'Activa ✓' : 'Desactivada', cls: d.gd_enabled !== false ? 'diag-ok' : 'diag-warn' },
        { lbl: 'Instalador (install.php)', val: d.install_php_exists ? 'Presente (Eliminar en prod)' : 'Seguro / Protegido ✓', cls: d.install_php_exists ? 'diag-warn' : 'diag-ok' },
      ];
      diagGrid.innerHTML = items.map((it) => `
        <div class="diag-item">
          <div class="diag-label">${esc(it.lbl)}</div>
          <div class="diag-val ${it.cls}">${esc(it.val)}</div>
        </div>
      `).join('');
    }

    // Registro de eventos de seguridad
    const secBody = $('#securityLogsBody');
    if (secBody) {
      const logs = state.securityLogs || [];
      if (!logs.length) {
        secBody.innerHTML = `<tr><td colspan="5" style="color:var(--text-muted);text-align:center;padding:20px;">Sin eventos registrados todavía.</td></tr>`;
      } else {
        const badgeCls = (ev) => {
          const sEv = String(ev);
          if (sEv.includes('failed') || sEv.includes('blocked') || sEv.includes('duplicate')) return 'rejected';
          if (sEv.includes('password') || sEv.includes('reset')) return 'pending';
          return 'approved';
        };
        const eventLabel = (ev) => {
          const labels = {
            duplicate_receipt_blocked: 'Comprobante repetido bloqueado',
            duplicate_receipt_detected: 'Comprobante repetido detectado',
            login_success: 'Inicio de sesión',
            login_failed: 'Intento de acceso fallido',
            login_blocked: 'Acceso bloqueado',
            rate_limit_blocked: 'Límite de envíos excedido',
            password_changed: 'Contraseña actualizada',
            tickets_printed: 'Tickets POS 80mm impresos',
            physical_winner_recorded: 'Ganador Tómbola Física',
            cash_sale_created: 'Venta en efectivo (Caja)',
          };
          return labels[ev] || ev;
        };
        secBody.innerHTML = logs.map((l) => `
          <tr>
            <td>${esc(l.created_at)}</td>
            <td><span class="status-tag ${badgeCls(l.event_type)}">${esc(eventLabel(l.event_type))}</span></td>
            <td style="font-family:var(--font-mono);">${esc(l.ip_address || '—')}</td>
            <td>${esc(l.actor || 'Sistema')}</td>
            <td>${esc(l.detail || '')}</td>
          </tr>
        `).join('');
      }
    }

    const alertBox = $('#installSecurityAlert');
    if (alertBox) {
      alertBox.style.display = (d.install_php_exists && d.config_installed) ? 'block' : 'none';
    }

    // Operación y visibilidad
    if ($('#cfgBlockDupReceipts')) $('#cfgBlockDupReceipts').checked = String(s.block_duplicate_receipts ?? '1') === '1';
    $('#cfgMaintenance').checked = String(s.maintenance_mode || '0') === '1';
    $('#cfgMaintMsg').value = s.maintenance_message || '';
    $('#cfgOrderPrefix').value = s.order_prefix || 'ORD-';
    $('#cfgValidationHours').value = s.validation_hours || '24h';

    $('#cfgShowTopCd').checked = String(s.show_top_countdown ?? '1') === '1';
    $('#cfgShowStubs').checked = String(s.show_lucky_stubs ?? '1') === '1';
    $('#cfgShowTicker').checked = String(s.show_ticker ?? '1') === '1';
    $('#cfgShowHow').checked = String(s.show_how_it_works ?? '1') === '1';
    $('#cfgShowWinners').checked = String(s.show_winners_section ?? '1') === '1';
    if ($('#cfgShowTopBuyers')) $('#cfgShowTopBuyers').checked = String(s.show_top_buyers ?? '1') === '1';
    if ($('#cfgTopBuyersNote')) $('#cfgTopBuyersNote').value = s.top_buyers_prize_note || '';
    $('#cfgShowWaFab').checked = String(s.show_whatsapp_fab ?? '1') === '1';

    // Plantillas WhatsApp
    $('#cfgWaOrder').value = s.wa_template_order || '';
    $('#cfgWaApproved').value = s.wa_template_approved || '';

    // SEO, Redes y Favicon
    $('#cfgSeoTitle').value = s.seo_title || '';
    $('#cfgSeoDesc').value = s.seo_description || '';
    $('#cfgTiktok').value = s.tiktok_handle || '';
    $('#cfgFacebook').value = s.facebook_url || '';

    if (s.favicon_url) {
      $('#prevFavicon').src = s.favicon_url;
      $('#prevFavicon').style.display = 'block';
    } else {
      $('#prevFavicon').removeAttribute('src');
      $('#prevFavicon').style.display = 'none';
    }

    // Textos Legales
    $('#cfgTerms').value = s.terms_text || '';
    $('#cfgPrivacy').value = s.privacy_text || '';

    // Selector de rifas para exportar CSV
    const expSel = $('#exportRaffleSelect');
    if (expSel) {
      expSel.innerHTML = `<option value="0">Todas las rifas (${state.raffles.length})</option>` +
        state.raffles.map((r) => `<option value="${r.id}">${esc(r.title)} (${r.sold_count} boletos)</option>`).join('');
    }
  }

  /* ================= EDITOR VISUAL DE COMBOS ================= */
  function updateRaffleLiveSummary() {
    const price = Math.max(0, Number($('#rfPrice')?.value || 0));
    const total = Math.max(1, Number($('#rfTotal')?.value || 1));
    const digits = Math.max(2, Math.min(6, Number($('#rfDigits')?.value || 4)));
    const minT = Math.max(1, Number($('#rfMinTickets')?.value || 1));
    const revEl = $('#rfRevenueTarget');
    if (revEl) revEl.textContent = money(price * total);
    const rangeEl = $('#rfRangeHint');
    if (rangeEl) {
      const start = '1'.padStart(digits, '0');
      const end = String(total).padStart(digits, '0');
      rangeEl.textContent = minT > 1
        ? `Boletos #${start} al #${end} · Mín. ${minT} (${money(price * minT)})`
        : `Boletos #${start} al #${end}`;
    }
    $$('#comboEditorList .combo-editor-row').forEach((row) => {
      const qty = Math.max(1, Number(row.querySelector('[data-c="qty"]').value || 1));
      const disc = Math.max(0, Math.min(90, Number(row.querySelector('[data-c="discount_pct"]').value || 0)));
      const finalAmt = price * qty * (1 - disc / 100);
      const out = row.querySelector('.combo-price-preview');
      if (out) out.textContent = money(finalAmt);
    });
  }

  function addComboEditorRow(combo = { qty: 5, label: 'Pack', badge: '', discount_pct: 0 }) {
    const list = $('#comboEditorList');
    const row = document.createElement('div');
    row.className = 'combo-editor-row';
    row.innerHTML = `
      <input class="input-control" type="number" min="1" data-c="qty" value="${Number(combo.qty || 1)}" placeholder="Cant." title="Cantidad de boletos">
      <input class="input-control" type="text" data-c="label" value="${esc(combo.label || '')}" placeholder="Etiqueta (ej. Popular)">
      <input class="input-control" type="text" data-c="badge" value="${esc(combo.badge || '')}" placeholder="Insignia (ej. 10% OFF)">
      <input class="input-control" type="number" min="0" max="90" data-c="discount_pct" value="${Number(combo.discount_pct || 0)}" placeholder="% Desc" title="Descuento %">
      <div class="combo-price-preview">—</div>
      <button type="button" class="btn btn-ghost btn-sm" style="min-height:36px;padding:0;color:var(--danger);" title="Quitar combo">✕</button>
    `;
    row.querySelector('[data-c="qty"]').addEventListener('input', updateRaffleLiveSummary);
    row.querySelector('[data-c="discount_pct"]').addEventListener('input', updateRaffleLiveSummary);
    row.querySelector('button').addEventListener('click', () => row.remove());
    list.appendChild(row);
    updateRaffleLiveSummary();
  }

  function renderComboEditor(combos) {
    const list = $('#comboEditorList');
    list.innerHTML = '';
    const items = Array.isArray(combos) && combos.length ? combos : [
      { qty: 2, label: 'Básico', badge: '', discount_pct: 0 },
      { qty: 5, label: 'Popular', badge: 'Más elegido', discount_pct: 0 },
      { qty: 10, label: 'Pro', badge: '10% OFF', discount_pct: 10 },
      { qty: 25, label: 'VIP', badge: '15% OFF', discount_pct: 15 },
    ];
    items.forEach((c) => addComboEditorRow(c));
    updateRaffleLiveSummary();
  }

  function collectCombosJson() {
    const rows = Array.from($('#comboEditorList').querySelectorAll('.combo-editor-row'));
    const out = rows.map((row) => ({
      qty: Math.max(1, Number(row.querySelector('[data-c="qty"]').value || 1)),
      label: row.querySelector('[data-c="label"]').value.trim() || 'Boletos',
      badge: row.querySelector('[data-c="badge"]').value.trim(),
      discount_pct: Math.max(0, Math.min(90, Number(row.querySelector('[data-c="discount_pct"]').value || 0))),
    }));
    return JSON.stringify(out);
  }

  /* ================= RIFAS (DIVIDIDAS POR ESTADO + EXPEDIENTE COMPLETO) ================= */
  let currentRaffleFilter = 'active';
  let currentDossier = null;
  let currentDossierTab = 'participants';
  let currentDossierSearch = '';
  let adminCountdownTimer = null;

  function formatRemainingShort(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    if (d > 0) return `${d}d ${pad(h)}h ${pad(m)}m`;
    if (h > 0) return `${pad(h)}h ${pad(m)}m ${pad(s)}s`;
    return `${pad(m)}m ${pad(s)}s`;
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

  function getDrawReadiness(r) {
    const total = Math.max(1, Number(r.total_tickets || 1));
    const sold = Number(r.sold_count || 0);
    const rawPct = Math.min(100, (sold / total) * 100);
    const pct = rawPct > 0 && rawPct < 1 ? Number(rawPct.toFixed(2)) : Number(rawPct.toFixed(1));
    const is100 = sold >= total;
    const earlyEnabled = Number(r.early_draw_enabled || 0) === 1;
    const targetMs = earlyEnabled && r.early_draw_at ? Date.parse(r.early_draw_at) : NaN;
    const now = Date.now();
    const isCountingDown = !is100 && earlyEnabled && Number.isFinite(targetMs) && targetMs > now;
    const canDraw = is100 || (earlyEnabled && (!Number.isFinite(targetMs) || targetMs <= now));
    const remainingText = isCountingDown ? formatRemainingShort(targetMs - now) : '';
    return { total, sold, pct, is100, earlyEnabled, targetMs, isCountingDown, canDraw, remainingText };
  }

  function syncAdminCountdownTicker() {
    clearInterval(adminCountdownTimer);
    const nodes = $$('[data-countdown-ms]');
    if (!nodes.length) return;
    adminCountdownTimer = setInterval(() => {
      const now = Date.now();
      let anyExpired = false;
      $$('[data-countdown-ms]').forEach((el) => {
        const target = Number(el.dataset.countdownMs || 0);
        if (!target) return;
        const diff = target - now;
        if (diff <= 0) {
          anyExpired = true;
        } else {
          const prefix = el.dataset.countdownPrefix || '⏳ ';
          el.textContent = `${prefix}${formatRemainingShort(diff)}`;
        }
      });
      if (anyExpired) {
        clearInterval(adminCountdownTimer);
        renderRaffles();
        renderUrnTab();
        if (currentDossier && $('#raffleDossierModal')?.classList.contains('open')) {
          renderRaffleDossier();
        }
      }
    }, 1000);
  }

  function renderRaffles() {
    const grid = $('#adminRafflesGrid');
    const activeList = state.raffles.filter((r) => r.status === 'active');
    const completedList = state.raffles.filter((r) => r.status === 'completed');
    const pausedList = state.raffles.filter((r) => r.status === 'paused');

    if ($('#rfCntActive')) $('#rfCntActive').textContent = activeList.length;
    if ($('#rfCntCompleted')) $('#rfCntCompleted').textContent = completedList.length;
    if ($('#rfCntPaused')) $('#rfCntPaused').textContent = pausedList.length;
    if ($('#rfCntAll')) $('#rfCntAll').textContent = state.raffles.length;

    const urnNames = { inherit: 'Heredado', tombola: 'Tómbola', roulette: 'Ruleta', digits: 'Dígitos', physical_tombola: '🖨️ Tómbola Física' };
    const statusLabels = { active: 'Activa', paused: 'Pausada', completed: 'Finalizada' };
    const isPhysicalMode = (r) => {
      const eff = r.urn_mode && r.urn_mode !== 'inherit' ? r.urn_mode : (state.settings.default_urn_mode || 'tombola');
      return eff === 'physical_tombola';
    };

    const cardHtml = (r) => {
      const gate = getDrawReadiness(r);
      const rev = Number(r.revenue_approved || 0);
      const buyers = Number(r.unique_buyers || 0);
      const physical = isPhysicalMode(r);

      let drawActionHtml = '';
      if (physical) {
        drawActionHtml = `<button class="btn btn-primary btn-sm" type="button" data-open-pos="${r.id}">🖨️ Imprimir POS 80mm</button>`;
      } else if (r.status !== 'completed') {
        if (gate.canDraw) {
          drawActionHtml = `<a class="btn btn-primary btn-sm" href="urna.html?raffle_id=${r.id}">Sortear en Urna</a>`;
        } else if (gate.isCountingDown) {
          drawActionHtml = `
            <button class="btn btn-secondary btn-sm" type="button" data-open-early="${r.id}" data-countdown-ms="${gate.targetMs}" data-countdown-prefix="⏳ " style="color:var(--warning);border-color:rgba(245,158,11,0.45);" title="Cuenta regresiva activa — clic para ajustar">⏳ ${esc(gate.remainingText)}</button>
            <a class="btn btn-ghost btn-sm" href="urna.html?raffle_id=${r.id}">Urna</a>
          `;
        } else {
          drawActionHtml = `<button class="btn btn-secondary btn-sm" type="button" data-open-early="${r.id}" title="Bloqueado hasta completar 100%. Clic para activar sorteo anticipado con cuenta regresiva.">🔒 Activar Sorteo</button>`;
        }
      }

      const earlyNoteHtml = (!physical && r.status !== 'completed' && gate.earlyEnabled && !gate.is100)
        ? (gate.isCountingDown
            ? `<div style="font-size:0.76rem;color:var(--warning);font-weight:700;margin-top:4px;" data-countdown-ms="${gate.targetMs}" data-countdown-prefix="⏳ Sorteo anticipado en ">⏳ Sorteo anticipado en ${esc(gate.remainingText)}</div>`
            : `<div style="font-size:0.76rem;color:var(--accent);font-weight:700;margin-top:4px;">⚡ Sorteo anticipado habilitado</div>`)
        : '';

      return `
        <div class="raffle-card">
          <div class="raffle-thumb" data-open-dossier="${r.id}" style="cursor:pointer;">
            <img src="${esc(r.image_url)}" alt="${esc(r.title)}">
            <span class="media-tag">${esc(statusLabels[r.status] || r.status)} · ${esc(urnNames[r.urn_mode] || r.urn_mode)}</span>
          </div>
          <div class="raffle-body">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
              <h3 class="raffle-title" style="margin:0;cursor:pointer;" data-open-dossier="${r.id}">${esc(r.title)}</h3>
              <span class="status-tag ${r.is_drawing_live && r.status === 'active' ? 'rejected' : esc(r.status)}">${r.is_drawing_live && r.status === 'active' ? '🔴 EN VIVO' : esc(statusLabels[r.status] || r.status)}</span>
            </div>
            <div style="font-size:0.82rem;color:var(--text-muted);">
              ${money(r.ticket_price)} / boleto${Number(r.min_tickets || 1) > 1 ? ` · <strong>Mín. ${Number(r.min_tickets)} boletos</strong>` : ''} · Sorteo: ${esc(r.draw_date || 'Por confirmar')}
            </div>
            ${earlyNoteHtml}

            <div class="raffle-fin-strip">
              <div class="raffle-fin-cell"><small>Recaudado</small><strong style="color:var(--accent);">${money(rev)}</strong></div>
              <div class="raffle-fin-cell"><small>Vendidos</small><strong>${gate.sold.toLocaleString('es-DO')}/${gate.total.toLocaleString('es-DO')}</strong></div>
              <div class="raffle-fin-cell"><small>Jugadores</small><strong>${buyers}</strong></div>
            </div>

            <div class="progress-block" style="margin-bottom:14px;">
              <div class="progress-head">
                <span class="progress-status">${gate.pct}% vendido</span>
                <span>${Math.max(0, gate.total - gate.sold - Number(r.pending_count || 0)).toLocaleString('es-DO')} libres${r.pending_count > 0 ? ` · ${r.pending_count} pend.` : ''}</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${gate.pct}%"></div>
              </div>
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:auto;">
              <button class="btn ${(physical || (gate.canDraw && r.status !== 'completed')) ? 'btn-secondary' : 'btn-primary'} btn-sm" type="button" data-open-dossier="${r.id}">Ver Expediente</button>
              ${drawActionHtml}
              <button class="btn btn-secondary btn-sm" type="button" data-edit-raffle="${r.id}">Editar</button>
            </div>
          </div>
        </div>
      `;
    };

    let html = '';
    if (currentRaffleFilter === 'all') {
      const groups = [
        { title: `Rifas Activas (${activeList.length})`, items: activeList },
        { title: `Rifas Pausadas (${pausedList.length})`, items: pausedList },
        { title: `Rifas Finalizadas (${completedList.length})`, items: completedList },
      ].filter((g) => g.items.length > 0);
      html = groups.length
        ? groups.map((g) => `<div class="raffle-section-heading"><span>${g.title}</span></div>${g.items.map(cardHtml).join('')}`).join('')
        : `<div class="empty-state" style="grid-column:1/-1;">Aún no hay rifas creadas.</div>`;
    } else {
      const list = currentRaffleFilter === 'active' ? activeList
        : currentRaffleFilter === 'completed' ? completedList
        : pausedList;
      const emptyMsg = currentRaffleFilter === 'completed'
        ? 'No hay rifas finalizadas todavía. Puedes marcar una rifa como finalizada desde su Expediente.'
        : currentRaffleFilter === 'paused'
          ? 'No hay rifas pausadas en este momento.'
          : 'No hay rifas activas. Crea una nueva rifa con el botón "+ Nueva Rifa".';
      html = list.length ? list.map(cardHtml).join('') : `<div class="empty-state" style="grid-column:1/-1;">${emptyMsg}</div>`;
    }

    grid.innerHTML = html;

    grid.querySelectorAll('[data-open-dossier]').forEach((el) => {
      el.addEventListener('click', () => openRaffleDossier(Number(el.dataset.openDossier)));
    });
    grid.querySelectorAll('[data-edit-raffle]').forEach((b) => {
      b.addEventListener('click', () => openRaffleModal(Number(b.dataset.editRaffle)));
    });
    grid.querySelectorAll('[data-open-early]').forEach((b) => {
      b.addEventListener('click', () => openEarlyDrawModal(Number(b.dataset.openEarly)));
    });
    grid.querySelectorAll('[data-open-pos]').forEach((b) => {
      b.addEventListener('click', () => openPosPrintModal(Number(b.dataset.openPos)));
    });
    syncAdminCountdownTicker();
  }

  async function exportRaffleCsv(raffleId) {
    if (window.ApiClient.getMode() === 'php') {
      window.location.href = `api/admin.php?action=export_tickets_csv&raffle_id=${raffleId}`;
      return;
    }
    const res = await window.ApiClient.request('admin', 'export_tickets_rows', { body: { raffle_id: raffleId } });
    if (!res || !res.ok) { toast('Error al exportar CSV.'); return; }
    const header = ['Rifa', 'Boleto', 'Pedido', 'Participante', 'WhatsApp', 'Ciudad', 'Banco', 'Total Pedido', 'Fecha Asignacion'];
    const csvSafe = (v) => {
      const s = String(v ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csvLines = [header, ...(res.rows || [])].map((cols) => cols.map(csvSafe).join(','));
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `boletos_rifa_${raffleId}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Listado CSV descargado.');
  }

  async function openRaffleDossier(raffleId, preserveTab = false) {
    $('#rdBody').innerHTML = `<div class="empty-state">Cargando expediente completo de la rifa...</div>`;
    $('#raffleDossierModal').classList.add('open');

    const res = await window.ApiClient.request('admin', 'raffle_dossier', { query: { raffle_id: raffleId } });
    if (!res || !res.ok) {
      $('#rdBody').innerHTML = `<div class="empty-state">${esc(res?.error || 'No se pudo cargar el expediente.')}</div>`;
      return;
    }

    currentDossier = res;
    if (!preserveTab) {
      currentDossierTab = 'participants';
      currentDossierSearch = '';
    }
    renderRaffleDossier();
  }

  function renderRaffleDossier() {
    const d = currentDossier;
    if (!d) return;
    const r = d.raffle;
    const s = d.summary;
    const statusLabels = { active: 'Activa', paused: 'Pausada', completed: 'Finalizada' };
    const gate = getDrawReadiness({ ...r, sold_count: s.sold_count, total_tickets: s.total_tickets });
    const effMode = r.urn_mode && r.urn_mode !== 'inherit' ? r.urn_mode : (state.settings.default_urn_mode || 'tombola');
    const isPhysical = effMode === 'physical_tombola';

    $('#rdModalTitle').textContent = r.title;
    $('#rdModalSub').textContent = `Expediente Oficial · ${statusLabels[r.status] || r.status} · ${money(r.ticket_price)} por boleto · Sorteo: ${r.draw_date || 'Por confirmar'}`;

    const nextStatus = r.status === 'completed' ? 'active' : 'completed';
    const toggleBtnText = r.status === 'completed' ? 'Reactivar Rifa' : 'Finalizar Rifa';

    let dossierDrawBtn = '';
    if (isPhysical) {
      dossierDrawBtn = `<button class="btn btn-primary btn-sm" type="button" id="rdBtnPosPrint">🖨️ Imprimir POS 80mm (${Number(s.unprinted_count ?? s.sold_count)} pend.)</button>`;
    } else if (r.status === 'completed') {
      dossierDrawBtn = `<a class="btn btn-secondary btn-sm" href="urna.html?raffle_id=${r.id}">Ver Urna</a>`;
    } else if (gate.canDraw) {
      dossierDrawBtn = `<a class="btn btn-primary btn-sm" href="urna.html?raffle_id=${r.id}">Sortear en Urna</a>`;
    } else if (gate.isCountingDown) {
      dossierDrawBtn = `
        <button class="btn btn-secondary btn-sm" type="button" id="rdBtnEarlyDraw" data-countdown-ms="${gate.targetMs}" data-countdown-prefix="⏳ " style="color:var(--warning);border-color:rgba(245,158,11,0.45);">⏳ ${esc(gate.remainingText)}</button>
        <a class="btn btn-ghost btn-sm" href="urna.html?raffle_id=${r.id}">Ver Urna</a>
      `;
    } else {
      dossierDrawBtn = `<button class="btn btn-secondary btn-sm" type="button" id="rdBtnEarlyDraw">🔒 Activar Sorteo Anticipado</button>`;
    }

    const earlyBadge = (!isPhysical && !gate.is100 && gate.earlyEnabled && r.status !== 'completed')
      ? (gate.isCountingDown
          ? `<span class="status-tag pending" data-countdown-ms="${gate.targetMs}" data-countdown-prefix="⏳ Sorteo en ">⏳ Sorteo en ${esc(gate.remainingText)}</span>`
          : `<span class="status-tag approved">⚡ Sorteo Anticipado Activo</span>`)
      : '';

    $('#rdBody').innerHTML = `
      <div class="dossier-hero">
        <img src="${esc(r.image_url)}" class="dossier-thumb" alt="${esc(r.title)}">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
            <span class="status-tag ${esc(r.status)}">${esc(statusLabels[r.status] || r.status)}</span>
            ${isPhysical ? `<span class="status-tag approved">🖨️ Tómbola Física · POS 80mm</span>` : ''}
            ${d.latest_seal ? `<span class="status-tag approved">✓ Sellada SHA-256</span>` : ''}
            ${earlyBadge}
          </div>
          <div style="font-size:0.84rem;color:var(--text-muted);">
            ${s.sold_count.toLocaleString('es-DO')} vendidos · ${s.pending_count.toLocaleString('es-DO')} pendientes · ${s.available_count.toLocaleString('es-DO')} disponibles de ${s.total_tickets.toLocaleString('es-DO')}
            ${s.sold_count > 0 ? ` · Impresos POS: <strong>${Number(s.printed_count || 0)}/${s.sold_count}</strong>` : ''}
          </div>
        </div>
        <div class="dossier-actions-row">
          ${dossierDrawBtn}
          ${!isPhysical ? `<button class="btn btn-secondary btn-sm" type="button" id="rdBtnPosPrint">🖨️ POS 80mm</button>` : ''}
          <button class="btn btn-secondary btn-sm" type="button" id="rdBtnCsv">Exportar CSV</button>
          <button class="btn btn-secondary btn-sm" type="button" id="rdBtnEdit">Editar</button>
          <button class="btn ${r.status === 'completed' ? 'btn-secondary' : 'btn-ghost'} btn-sm" type="button" id="rdBtnToggleStatus" ${r.status !== 'completed' ? 'style="color:var(--warning);"' : ''}>${toggleBtnText}</button>
        </div>
      </div>

      <div class="progress-block" style="margin-bottom:16px;">
        <div class="progress-head">
          <span class="progress-status">${s.percent_sold}% vendido (${s.sold_count.toLocaleString('es-DO')} / ${s.total_tickets.toLocaleString('es-DO')})</span>
          <span>${s.available_count.toLocaleString('es-DO')} números libres</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${Math.max(0, Math.min(100, Number(s.percent_sold || 0)))}%"></div>
        </div>
      </div>

      <div class="dossier-kpi-grid">
        <div class="dossier-kpi"><small>Recaudado</small><strong style="color:var(--accent);">${money(s.revenue_approved)}</strong><span style="font-size:0.68rem;color:var(--text-muted);display:block;margin-top:2px;">💵 ${money(s.revenue_cash || 0)} · 🏦 ${money(s.revenue_transfer ?? s.revenue_approved)}</span></div>
        <div class="dossier-kpi"><small>Pendiente Cobro</small><strong style="color:var(--warning);">${money(s.revenue_pending)}</strong></div>
        <div class="dossier-kpi"><small>Comisiones</small><strong>${money(s.commission_total)}</strong></div>
        <div class="dossier-kpi"><small>Neto Estimado</small><strong style="color:var(--primary);">${money(s.net_revenue)}</strong></div>
        <div class="dossier-kpi"><small>Participantes</small><strong>${s.unique_buyers}</strong></div>
        <div class="dossier-kpi"><small>Impresos POS</small><strong style="color:var(--primary);">${Number(s.printed_count || 0)} / ${s.sold_count}</strong></div>
      </div>

      <div class="dossier-toolbar">
        <div class="filter-row" id="rdSubTabs">
          <button class="filter-btn ${currentDossierTab === 'participants' ? 'active' : ''}" data-rdtab="participants" type="button">Participantes (${d.participants.length})</button>
          <button class="filter-btn ${currentDossierTab === 'tickets' ? 'active' : ''}" data-rdtab="tickets" type="button">Números Vendidos (${d.sold_tickets.length})</button>
          <button class="filter-btn ${currentDossierTab === 'orders' ? 'active' : ''}" data-rdtab="orders" type="button">Pedidos (${d.orders.length})</button>
          <button class="filter-btn ${currentDossierTab === 'top' ? 'active' : ''}" data-rdtab="top" type="button">Top y Promotores</button>
          <button class="filter-btn ${currentDossierTab === 'winners' ? 'active' : ''}" data-rdtab="winners" type="button">Ganadores y Sello</button>
        </div>
        <div class="search-input-wrap" style="max-width:290px;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input class="input-control" type="search" id="rdSearchInput" value="${esc(currentDossierSearch)}" placeholder="Buscar nombre, WhatsApp o #...">
        </div>
      </div>

      <div id="rdTabContent"></div>
    `;

    if ($('#rdBtnEarlyDraw')) {
      $('#rdBtnEarlyDraw').addEventListener('click', () => openEarlyDrawModal(r.id));
    }
    if ($('#rdBtnPosPrint')) {
      $('#rdBtnPosPrint').addEventListener('click', () => openPosPrintModal(r.id));
    }
    $('#rdBtnCsv').addEventListener('click', () => exportRaffleCsv(r.id));
    $('#rdBtnEdit').addEventListener('click', () => {
      $('#raffleDossierModal').classList.remove('open');
      openRaffleModal(r.id);
    });
    $('#rdBtnToggleStatus').addEventListener('click', async () => {
      const ok = await window.ThemeEngine.confirmDialog({
        title: nextStatus === 'completed' ? '¿Finalizar esta rifa?' : '¿Reactivar esta rifa?',
        message: nextStatus === 'completed'
          ? `"${r.title}" dejará de aceptar compras nuevas y pasará automáticamente a la pestaña de Rifas Finalizadas.`
          : `"${r.title}" volverá a mostrarse en Rifas Activas para seguir vendiendo boletos.`,
        confirmText: nextStatus === 'completed' ? 'Sí, finalizar' : 'Sí, reactivar',
        tone: nextStatus === 'completed' ? 'warning' : 'primary',
      });
      if (!ok) return;
      const resp = await window.ApiClient.request('admin', 'set_raffle_status', {
        method: 'POST',
        body: { id: r.id, status: nextStatus },
      });
      if (!resp || !resp.ok) { toast(resp?.error || 'No se pudo cambiar el estado.'); return; }
      toast(nextStatus === 'completed' ? 'Rifa marcada como finalizada.' : 'Rifa reactivada.');
      await loadDashboard();
      await openRaffleDossier(r.id, true);
    });

    $$('#rdSubTabs .filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentDossierTab = btn.dataset.rdtab;
        $$('#rdSubTabs .filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderDossierTabBody();
      });
    });

    $('#rdSearchInput').addEventListener('input', (e) => {
      currentDossierSearch = e.target.value || '';
      renderDossierTabBody();
    });

    renderDossierTabBody();
  }

  function renderDossierTabBody() {
    const d = currentDossier;
    const box = $('#rdTabContent');
    if (!d || !box) return;
    const q = (currentDossierSearch || '').trim().toLowerCase();

    if (currentDossierTab === 'participants') {
      const list = d.participants.filter((p) => {
        if (!q) return true;
        return `${p.customer_name} ${p.customer_phone} ${p.customer_city} ${p.tickets.join(' ')}`.toLowerCase().includes(q);
      });
      if (!list.length) {
        box.innerHTML = `<div class="empty-state">${q ? 'Sin resultados para esa búsqueda.' : 'Aún no hay participantes aprobados en esta rifa.'}</div>`;
        return;
      }
      box.innerHTML = list.map((p, idx) => {
        const wa = String(p.customer_phone || '').replace(/\D+/g, '');
        return `
          <div class="participant-card">
            <div class="participant-head">
              <div>
                <strong>#${idx + 1} · ${esc(p.customer_name)}</strong>
                <div style="font-size:0.8rem;color:var(--text-muted);">
                  WhatsApp: ${esc(p.customer_phone)}${p.customer_city ? ` · ${esc(p.customer_city)}` : ''} · ${p.orders_count} pedido(s)
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <span style="font-family:var(--font-mono);font-size:0.84rem;font-weight:800;color:var(--accent);">${p.tickets_count} boletos · ${money(p.total_spent)}</span>
                ${wa ? `<a class="btn btn-secondary btn-sm" style="min-height:32px;padding:0 10px;font-size:0.74rem;" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
              </div>
            </div>
            <div class="ticket-pills">
              ${p.tickets.map((t) => `<span class="ticket-badge">#${esc(t)}</span>`).join('')}
            </div>
          </div>
        `;
      }).join('');
      return;
    }

    if (currentDossierTab === 'tickets') {
      const winnerNums = new Set((d.draws || []).map((x) => String(x.ticket_number)));
      const goldenNums = new Set((d.golden_tickets || []).filter((x) => Number(x.is_won)).map((x) => String(x.ticket_number)));
      const list = d.sold_tickets.filter((t) => {
        if (!q) return true;
        return `${t.ticket_number} ${t.customer_name} ${t.customer_phone} ${t.order_code}`.toLowerCase().includes(q);
      });
      if (!list.length) {
        box.innerHTML = `<div class="empty-state">${q ? 'Ningún número vendido coincide con esa búsqueda.' : 'Aún no hay números vendidos en esta rifa.'}</div>`;
        return;
      }
      box.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <span style="font-size:0.8rem;color:var(--text-muted);">Mostrando ${list.length} boleto(s) · Impresos en POS 80mm: <strong>${list.filter((t) => t.printed_at || Number(t.print_count || 0) > 0).length}</strong></span>
          <button type="button" class="btn btn-primary btn-sm" id="rdTicketsOpenPos">🖨️ Abrir Centro de Impresión POS 80mm</button>
        </div>
        <div class="sold-tickets-grid">
          ${list.map((t) => {
            const isWin = winnerNums.has(String(t.ticket_number));
            const isGold = goldenNums.has(String(t.ticket_number));
            const isPrinted = Boolean(t.printed_at) || Number(t.print_count || 0) > 0;
            return `
              <div class="sold-ticket-tile ${isWin ? 'winner' : (isGold ? 'golden' : '')}" data-rd-order="${t.order_id}" title="Ver detalle del pedido ${esc(t.order_code)}">
                <div class="sold-ticket-num">#${esc(t.ticket_number)} ${isWin ? '🏆' : (isGold ? '★' : '')}</div>
                <div class="sold-ticket-owner">${esc(t.customer_name)}</div>
                <div style="font-size:0.68rem;color:var(--text-muted);font-family:var(--font-mono);">${esc(t.order_code)} · ${isPrinted ? '🖨️ Impreso' : 'Pendiente'}</div>
              </div>
            `;
          }).join('')}
        </div>
      `;
      if ($('#rdTicketsOpenPos')) {
        $('#rdTicketsOpenPos').addEventListener('click', () => openPosPrintModal(d.raffle.id));
      }
      box.querySelectorAll('[data-rd-order]').forEach((tile) => {
        tile.addEventListener('click', () => {
          const oid = Number(tile.dataset.rdOrder);
          const ord = d.orders.find((x) => Number(x.id) === oid);
          if (ord) {
            if (!state.orders.some((x) => Number(x.id) === oid)) state.orders.unshift(ord);
            openOrderDetail(oid);
          }
        });
      });
      return;
    }

    if (currentDossierTab === 'orders') {
      const statusMap = { pending: 'Pendiente', approved: 'Aprobado', rejected: 'Rechazado' };
      const list = d.orders.filter((o) => {
        if (!q) return true;
        return `${o.customer_name} ${o.customer_phone} ${o.order_code} ${o.transfer_reference || ''}`.toLowerCase().includes(q);
      });
      if (!list.length) {
        box.innerHTML = `<div class="empty-state">No hay pedidos registrados para esta rifa.</div>`;
        return;
      }
      box.innerHTML = `
        <div class="audit-table-wrap">
          <table class="audit-table">
            <thead>
              <tr><th>Pedido</th><th>Participante</th><th>Boletos</th><th>Total</th><th>Estado</th><th>Fecha</th><th>Acción</th></tr>
            </thead>
            <tbody>
              ${list.map((o) => `
                <tr>
                  <td style="font-family:var(--font-mono);color:var(--primary);">${esc(o.order_code)}</td>
                  <td><strong>${esc(o.customer_name)}</strong><br><span style="font-size:0.74rem;color:var(--text-muted);">${esc(o.customer_phone)}</span></td>
                  <td>${o.quantity}</td>
                  <td><strong>${money(o.total_amount)}</strong></td>
                  <td><span class="status-tag ${esc(o.status)}">${statusMap[o.status] || o.status}</span></td>
                  <td>${esc(o.created_at || '—')}</td>
                  <td><button class="btn btn-secondary btn-sm" style="min-height:30px;padding:0 10px;font-size:0.74rem;" type="button" data-rd-open-ord="${o.id}">Detalle</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
      box.querySelectorAll('[data-rd-open-ord]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const oid = Number(btn.dataset.rdOpenOrd);
          const ord = d.orders.find((x) => Number(x.id) === oid);
          if (ord) {
            if (!state.orders.some((x) => Number(x.id) === oid)) state.orders.unshift(ord);
            openOrderDetail(oid);
          }
        });
      });
      return;
    }

    if (currentDossierTab === 'top') {
      const top5 = d.participants.slice(0, 10);
      const proms = d.promoter_stats || [];
      box.innerHTML = `
        <div class="form-grid two">
          <div style="background:var(--bg);border:1px solid var(--border);border-radius:14px;padding:16px;">
            <h4 style="margin:0 0 12px;font-size:0.95rem;">🏆 Top Compradores (Datos Reales Admin)</h4>
            ${top5.length ? top5.map((p, i) => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);gap:8px;">
                <div><strong>#${i + 1} ${esc(p.customer_name)}</strong><div style="font-size:0.74rem;color:var(--text-muted);">${esc(p.customer_phone)}</div></div>
                <div style="text-align:right;font-family:var(--font-mono);"><strong style="color:var(--primary);">${p.tickets_count} bol.</strong><div style="font-size:0.74rem;color:var(--accent);">${money(p.total_spent)}</div></div>
              </div>
            `).join('') : '<div style="color:var(--text-muted);font-size:0.84rem;">Sin compras aprobadas aún.</div>'}
          </div>
          <div style="background:var(--bg);border:1px solid var(--border);border-radius:14px;padding:16px;">
            <h4 style="margin:0 0 12px;font-size:0.95rem;">🤝 Ventas por Promotor en esta Rifa</h4>
            ${proms.length ? proms.map((p) => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);gap:8px;">
                <div><strong>@${esc(p.code)}</strong><div style="font-size:0.74rem;color:var(--text-muted);">${p.orders_count} pedido(s) · ${p.tickets_sold} boletos</div></div>
                <div style="text-align:right;font-family:var(--font-mono);"><strong>${money(p.sales_total)}</strong><div style="font-size:0.74rem;color:var(--accent);">Com: ${money(p.commission_total)}</div></div>
              </div>
            `).join('') : '<div style="color:var(--text-muted);font-size:0.84rem;">Ningún promotor ha referido ventas en esta rifa todavía.</div>'}
          </div>
        </div>
      `;
      return;
    }

    // Tab: winners & seal
    const draws = d.draws || [];
    const goldens = d.golden_tickets || [];
    const seal = d.latest_seal;
    box.innerHTML = `
      <div style="background:var(--bg);border:1px solid var(--border);border-radius:14px;padding:14px 16px;margin-bottom:14px;">
        <div style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.08em;color:var(--text-muted);font-weight:700;margin-bottom:6px;">Sello Pre-Sorteo SHA-256</div>
        ${seal
          ? `<div style="color:var(--accent);font-weight:700;font-size:0.86rem;">✓ Lista sellada (${seal.tickets_count} boletos) · ${esc(seal.sealed_at)}</div>
             <div style="font-family:var(--font-mono);font-size:0.74rem;color:var(--text-muted);word-break:break-all;margin-top:4px;">${esc(seal.seal_hash)}</div>`
          : `<div style="font-size:0.84rem;color:var(--text-muted);">Aún no se ha generado el sello SHA-256 para esta rifa. Puedes sellarla desde la Urna en Vivo.</div>`}
      </div>

      <div class="form-grid two">
        <div style="background:var(--bg);border:1px solid var(--border);border-radius:14px;padding:16px;">
          <h4 style="margin:0 0 12px;font-size:0.95rem;">🏆 Ganadores de Urna (${draws.length})</h4>
          ${draws.length ? draws.map((w) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);gap:8px;">
              <div><div style="font-size:0.72rem;color:var(--primary);font-weight:700;">${esc(w.prize_label)}</div><strong>${esc(w.winner_name)}</strong><div style="font-size:0.72rem;color:var(--text-muted);font-family:var(--font-mono);">${esc(w.audit_hash)}</div></div>
              <span class="ticket-badge">#${esc(w.ticket_number)}</span>
            </div>
          `).join('') : '<div style="color:var(--text-muted);font-size:0.84rem;">Aún no se han sorteado ganadores en esta rifa.</div>'}
        </div>
        <div style="background:var(--bg);border:1px solid var(--border);border-radius:14px;padding:16px;">
          <h4 style="margin:0 0 12px;font-size:0.95rem;">★ Boletos Premiados Ocultos (${goldens.length})</h4>
          ${goldens.length ? goldens.map((g) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);gap:8px;">
              <div><strong>#${esc(g.ticket_number)} · ${esc(g.prize_label)}</strong><div style="font-size:0.74rem;color:var(--text-muted);">${Number(g.is_won) ? `Ganado por ${esc(g.winner_name)}` : 'Sigue oculto en la rifa'}</div></div>
              <span class="status-tag ${Number(g.is_won) ? 'approved' : 'pending'}">${Number(g.is_won) ? '¡Ganado!' : 'Oculto'}</span>
            </div>
          `).join('') : '<div style="color:var(--text-muted);font-size:0.84rem;">No hay boletos premiados ocultos en esta rifa.</div>'}
        </div>
      </div>
    `;
  }

  const RF_STEP_ORDER = ['prize', 'tickets', 'combos'];
  let currentRaffleStep = 'prize';

  function setRaffleStep(step) {
    if (!RF_STEP_ORDER.includes(step)) step = 'prize';
    currentRaffleStep = step;
    const idx = RF_STEP_ORDER.indexOf(step);
    $$('#rfStepsBar .rf-step-btn').forEach((b) => b.classList.toggle('active', b.dataset.rfstep === step));
    $$('#raffleForm .rf-step-pane').forEach((p) => p.classList.toggle('active', p.dataset.rfpane === step));
    if ($('#rfPrevStepBtn')) $('#rfPrevStepBtn').style.display = idx > 0 ? 'inline-flex' : 'none';
    if ($('#rfNextStepBtn')) $('#rfNextStepBtn').style.display = idx < RF_STEP_ORDER.length - 1 ? 'inline-flex' : 'none';
  }

  function syncRaffleUrnCards(mode) {
    const m = mode || 'inherit';
    $('#rfUrn').value = m;
    $$('#rfUrnPicker .rf-urn-option').forEach((b) => b.classList.toggle('selected', b.dataset.pickUrn === m));
  }

  function syncRafflePresetChips(url) {
    $$('#rfPhotoPresets .rf-preset-chip').forEach((b) => b.classList.toggle('active', b.dataset.presetImg === url));
  }

  function toDatetimeLocalValue(raw) {
    if (!raw) return '';
    const m = String(raw).trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/);
    return m ? `${m[1]}T${m[2]}` : '';
  }

  function formatPlaceLabel(pos) {
    if (pos === 1) return '1er Lugar';
    if (pos === 2) return '2do Lugar';
    if (pos === 3) return '3er Lugar';
    return `${pos}to Lugar`;
  }

  function placeMedal(pos) {
    if (pos === 1) return '🥇';
    if (pos === 2) return '🥈';
    if (pos === 3) return '🥉';
    return '🎁';
  }

  function refreshPrizesOrder() {
    const list = $('#prizesEditorList');
    if (!list) return;
    const rows = Array.from(list.querySelectorAll('.prize-place-row'));
    rows.forEach((row, idx) => {
      const pos = idx + 1;
      const badge = row.querySelector('.prize-place-badge');
      const del = row.querySelector('.prize-place-del');
      const inp = row.querySelector('input');
      if (badge) badge.textContent = `${placeMedal(pos)} ${formatPlaceLabel(pos)}`;
      if (inp) {
        inp.placeholder = pos === 1
          ? 'Ej. Premio Mayor'
          : pos === 2
            ? 'Ej. RD$50,000 en efectivo'
            : pos === 3
              ? 'Ej. 1 Televisor de 43 pulgadas'
              : `Describe el premio del ${formatPlaceLabel(pos)}`;
      }
      if (del) del.style.visibility = rows.length > 1 ? 'visible' : 'hidden';
    });
    if ($('#rfPrizes')) $('#rfPrizes').value = Math.max(1, rows.length);
    if ($('#rfPrizesCountLabel')) $('#rfPrizesCountLabel').textContent = String(Math.max(1, rows.length));
  }

  function appendPrizePlaceRow(titleValue = '') {
    const list = $('#prizesEditorList');
    if (!list) return;
    if (list.querySelectorAll('.prize-place-row').length >= 25) {
      toast('Máximo 25 lugares por rifa.');
      return;
    }
    const row = document.createElement('div');
    row.className = 'prize-place-row';
    row.innerHTML = `
      <span class="prize-place-badge">🥇 1er Lugar</span>
      <input type="text" class="input-control" maxlength="180" value="${esc(titleValue)}" placeholder="Ej. Premio Mayor">
      <button type="button" class="prize-place-del" title="Quitar lugar" aria-label="Quitar lugar">✕</button>
    `;
    row.querySelector('.prize-place-del').addEventListener('click', () => {
      if (list.querySelectorAll('.prize-place-row').length <= 1) return;
      row.remove();
      refreshPrizesOrder();
    });
    list.appendChild(row);
    refreshPrizesOrder();
  }

  function renderPrizesEditor(prizesList, fallbackTitle = '') {
    const list = $('#prizesEditorList');
    if (!list) return;
    list.innerHTML = '';
    const items = Array.isArray(prizesList) && prizesList.length
      ? prizesList
      : [{ place: 1, label: '1er Lugar', title: fallbackTitle ? `Premio Mayor — ${fallbackTitle}` : 'Premio Mayor' }];
    items.forEach((p) => appendPrizePlaceRow(p.title || ''));
  }

  function collectPrizesArray() {
    const list = $('#prizesEditorList');
    if (!list) return [];
    const rows = Array.from(list.querySelectorAll('.prize-place-row'));
    const out = [];
    rows.forEach((row) => {
      const val = (row.querySelector('input')?.value || '').trim();
      if (!val) return;
      const pos = out.length + 1;
      out.push({ place: pos, label: formatPlaceLabel(pos), title: val });
    });
    if (!out.length) {
      const fallback = ($('#rfTitle')?.value || '').trim() || 'Premio Mayor';
      out.push({ place: 1, label: '1er Lugar', title: `Premio Mayor — ${fallback}` });
    }
    return out;
  }

  function openRaffleModal(id = 0) {
    $('#raffleForm').reset();
    const r = state.raffles.find((x) => x.id === id);
    $('#raffleModalTitle').textContent = r ? `Editar: ${r.title}` : 'Crear Nueva Rifa';
    $('#rfId').value = r ? r.id : 0;
    const imgUrl = r ? (r.image_url || 'assets/images/prize-pickup.jpg') : 'assets/images/prize-pickup.jpg';
    $('#rfImageUrl').value = imgUrl;
    if ($('#rfImgPreview')) $('#rfImgPreview').src = imgUrl;
    syncRafflePresetChips(imgUrl);

    $('#rfTitle').value = r ? r.title : '';
    $('#rfCat').value = r ? r.category : 'autos';
    syncRaffleUrnCards(r ? (r.urn_mode || 'inherit') : 'inherit');
    $('#rfDesc').value = r ? r.description : '';
    $('#rfPrice').value = r ? r.ticket_price : 100;
    $('#rfTotal').value = r ? r.total_tickets : 1000;
    if ($('#rfMinTickets')) $('#rfMinTickets').value = Math.max(1, Number(r ? r.min_tickets : 1) || 1);
    $('#rfDigits').value = r ? r.ticket_digits : 4;
    renderPrizesEditor(r ? r.prizes : null, r ? r.title : '');

    const rawDate = r ? (r.draw_date || '') : '';
    $('#rfDate').value = rawDate;
    if ($('#rfDatePicker')) $('#rfDatePicker').value = toDatetimeLocalValue(rawDate);

    $('#rfStatus').value = r ? r.status : 'active';
    $('#rfFeatured').checked = r ? !!r.is_featured : false;
    if ($('#btnDeleteRaffleInModal')) {
      $('#btnDeleteRaffleInModal').style.display = r ? 'inline-flex' : 'none';
    }
    renderComboEditor(r ? r.combos : null);
    updateRaffleLiveSummary();
    setRaffleStep('prize');
    $('#raffleModal').classList.add('open');
  }

  function openEarlyDrawModal(raffleId) {
    const r = state.raffles.find((x) => Number(x.id) === Number(raffleId));
    if (!r) return;
    const gate = getDrawReadiness(r);

    $('#edRaffleId').value = r.id;
    $('#edRaffleSub').textContent = r.title;
    $('#edProgressInfo').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
        <strong style="color:var(--text);">Progreso actual: ${gate.pct}% (${gate.sold.toLocaleString('es-DO')} / ${gate.total.toLocaleString('es-DO')} boletos)</strong>
        <span class="status-tag ${gate.canDraw ? 'approved' : 'pending'}">${gate.canDraw ? 'Sorteo Activo' : (gate.isCountingDown ? 'Cuenta Regresiva' : 'Bloqueado (<100%)')}</span>
      </div>
      <div>Normalmente el botón de sortear solo se activa al llegar al <strong>100%</strong>. Desde aquí puedes activar un <strong>sorteo anticipado</strong> y programar una cuenta regresiva automática.</div>
    `;

    $$('#edQuickChips .quick-chip').forEach((b) => b.classList.remove('active'));
    if (gate.earlyEnabled && r.early_draw_at) {
      const parsed = new Date(r.early_draw_at);
      $('#edDatePicker').value = toLocalDatetimeInput(parsed);
    } else {
      // Por defecto sugerimos 5 minutos para que sea facilísimo crear la cuenta regresiva
      const defDate = new Date(Date.now() + 5 * 60000);
      $('#edDatePicker').value = toLocalDatetimeInput(defDate);
      const chip5 = $('#edQuickChips [data-ed-mins="5"]');
      if (chip5) chip5.classList.add('active');
    }

    $('#edSyncPublic').checked = true;
    $('#btnDisableEarlyDraw').style.display = gate.earlyEnabled ? 'inline-flex' : 'none';
    const goUrn = $('#btnEdGoUrn');
    if (goUrn) {
      goUrn.href = `urna.html?raffle_id=${r.id}`;
      goUrn.style.display = gate.earlyEnabled ? 'inline-flex' : 'none';
    }
    $('#btnSaveEarlyDraw').textContent = gate.earlyEnabled ? 'Guardar Cuenta Regresiva' : 'Activar Sorteo';
    $('#earlyDrawModal').classList.add('open');
  }

  /* ================= PROMOTORES Y BOLETOS PREMIADOS ================= */
  function renderGrowthTab() {
    const promGrid = $('#adminPromotersGrid');
    if (promGrid) {
      if (!state.promoters.length) {
        promGrid.innerHTML = `<div class="empty-state">Aún no has registrado promotores o influencers.</div>`;
      } else {
        const baseStoreUrl = window.location.href.replace(/admin\.html.*$/i, '');
        const isDemoMode = window.ApiClient.getMode() === 'demo';
        const demoSuffix = isDemoMode ? '&demo=1' : '';
        promGrid.innerHTML = state.promoters.map((p) => {
          const refLink = `${baseStoreUrl}?ref=${encodeURIComponent(p.code)}${demoSuffix}`;
          const portalLink = `${baseStoreUrl}promotor.html?code=${encodeURIComponent(p.code)}${demoSuffix}`;
          const pinVal = p.access_pin || '1234';
          const commLabel = p.commission_type === 'fixed'
            ? `${money(p.commission_value)} / boleto`
            : `${Number(p.commission_value || 0)}% por venta`;
          const brandName = (state.settings && state.settings.brand_name) || 'Sorteos Pro';
          const waDigits = String(p.phone || '').replace(/\D+/g, '');
          const waMsg = `¡Hola ${p.name}! Aquí tienes tu acceso al Portal Privado de Promotores de ${brandName}:\n\n🔗 Portal: ${portalLink}\n👤 Código: ${p.code}\n🔑 PIN: ${pinVal}\n\n📣 Tu enlace para vender boletos:\n${refLink}`;
          const waHref = waDigits
            ? `https://wa.me/${waDigits}?text=${encodeURIComponent(waMsg)}`
            : `https://wa.me/?text=${encodeURIComponent(waMsg)}`;
          return `
            <div class="panel" style="margin:0;">
              <div style="display:flex;justify-content:space-between;align-items:start;gap:10px;">
                <div>
                  <strong>${esc(p.name)}</strong>
                  <div style="font-family:var(--font-mono);font-size:0.78rem;color:var(--primary);">@${esc(p.code)} · ${esc(commLabel)}</div>
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px;">
                    <span style="font-family:var(--font-mono);font-size:0.72rem;font-weight:700;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent);border:1px solid color-mix(in srgb,var(--accent) 34%,transparent);">🔑 PIN: ${esc(pinVal)}</span>
                    ${p.phone ? `<span style="font-size:0.76rem;color:var(--text-muted);">WhatsApp: ${esc(p.phone)}</span>` : ''}
                  </div>
                </div>
                <div style="display:flex;gap:6px;">
                  <button class="btn btn-secondary btn-sm" type="button" data-edit-prom="${p.id}">Editar</button>
                  <button class="btn btn-ghost btn-sm" type="button" data-del-prom="${p.id}" style="color:var(--danger);">✕</button>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0;padding:10px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border);text-align:center;">
                <div><div style="font-size:0.68rem;color:var(--text-muted);">PEDIDOS</div><strong>${p.orders_count || 0}</strong></div>
                <div><div style="font-size:0.68rem;color:var(--text-muted);">BOLETOS</div><strong>${p.tickets_sold || 0}</strong></div>
                <div><div style="font-size:0.68rem;color:var(--text-muted);">COMISIÓN</div><strong style="color:var(--accent);">${money(p.commission_total || 0)}</strong></div>
              </div>
              <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;">
                <input class="input-control" type="text" readonly value="${esc(refLink)}" style="font-family:var(--font-mono);font-size:0.74rem;padding:8px 10px;">
                <button class="btn btn-primary btn-sm" type="button" data-copy-ref="${esc(refLink)}" style="white-space:nowrap;">Copiar Link</button>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <a class="btn btn-secondary btn-sm" href="${esc(portalLink)}" target="_blank" rel="noopener noreferrer">Abrir Portal ↗</a>
                <a class="btn btn-secondary btn-sm" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">Enviar Acceso WA</a>
              </div>
            </div>
          `;
        }).join('');

        promGrid.querySelectorAll('[data-copy-ref]').forEach((btn) => {
          btn.addEventListener('click', () => {
            navigator.clipboard?.writeText(btn.dataset.copyRef).catch(() => {});
            toast('Enlace de referido copiado al portapapeles.');
          });
        });

        promGrid.querySelectorAll('[data-edit-prom]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const p = state.promoters.find((x) => Number(x.id) === Number(btn.dataset.editProm));
            if (!p) return;
            $('#prId').value = p.id;
            $('#prName').value = p.name;
            $('#prCode').value = p.code;
            $('#prPhone').value = p.phone || '';
            $('#prType').value = p.commission_type || 'pct';
            $('#prVal').value = p.commission_value ?? 10;
            if ($('#prPin')) $('#prPin').value = p.access_pin || '';
            $('#promoterModal').classList.add('open');
          });
        });

        promGrid.querySelectorAll('[data-del-prom]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const ok = await window.ThemeEngine.confirmDialog({
              title: '¿Eliminar promotor?',
              message: 'Este vendedor/influencer dejará de aparecer en el listado y su enlace dejará de acumular nuevas comisiones.',
              confirmText: 'Sí, eliminar',
              tone: 'danger',
            });
            if (!ok) return;
            await window.ApiClient.request('admin', 'delete_promoter', { method: 'POST', body: { id: Number(btn.dataset.delProm) } });
            toast('Promotor eliminado.');
            await loadDashboard();
          });
        });
      }
    }

    const gdBody = $('#goldenTicketsBody');
    if (gdBody) {
      if (!state.goldenTickets.length) {
        gdBody.innerHTML = `<tr><td colspan="6" style="color:var(--text-muted);text-align:center;padding:20px;">No hay boletos premiados ocultos todavía.</td></tr>`;
      } else {
        gdBody.innerHTML = state.goldenTickets.map((g) => `
          <tr>
            <td><strong>${esc(g.raffle_title || '')}</strong></td>
            <td><span class="ticket-badge">#${esc(g.ticket_number)}</span></td>
            <td>${esc(g.prize_label)}</td>
            <td><span class="status-tag ${Number(g.is_won) ? 'approved' : 'pending'}">${Number(g.is_won) ? '¡GANADO!' : 'Oculto'}</span></td>
            <td>${g.winner_name ? esc(g.winner_name) : '<span style="color:var(--text-muted);">Sin descubrir</span>'}</td>
            <td><button class="btn btn-ghost btn-sm" type="button" data-del-golden="${g.id}" style="color:var(--danger);min-height:30px;">Quitar</button></td>
          </tr>
        `).join('');

        gdBody.querySelectorAll('[data-del-golden]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const ok = await window.ThemeEngine.confirmDialog({
              title: '¿Quitar boleto premiado?',
              message: 'Este número dejará de entregar premio instantáneo en la rifa.',
              confirmText: 'Sí, quitar',
              tone: 'danger',
            });
            if (!ok) return;
            await window.ApiClient.request('admin', 'delete_golden_ticket', { method: 'POST', body: { id: Number(btn.dataset.delGolden) } });
            toast('Boleto premiado eliminado.');
            await loadDashboard();
          });
        });
      }
    }
  }

  /* ================= URNA TAB ================= */
  function renderUrnTab() {
    $$('#urnModesGrid .urn-mode-card').forEach((card) => {
      card.classList.toggle('selected', card.dataset.urnMode === state.selectedUrnMode);
    });
    $('#urnSoundToggle').checked = String(state.settings.urn_sound_enabled ?? '1') === '1';
    $('#urnNoRepeatToggle').checked = String(state.settings.urn_exclude_repeat_winners ?? '1') === '1';

    const launcher = $('#urnRaffleLauncher');
    launcher.innerHTML = state.raffles.map((r) => {
      const gate = getDrawReadiness(r);
      const effMode = r.urn_mode && r.urn_mode !== 'inherit' ? r.urn_mode : (state.settings.default_urn_mode || 'tombola');
      const isPhysical = effMode === 'physical_tombola';
      let statusMeta = '';
      let actionsHtml = '';

      if (isPhysical) {
        statusMeta = `<span style="color:var(--primary);font-weight:700;">🖨️ Tómbola Física (POS 80mm)</span> · ${gate.sold.toLocaleString('es-DO')}/${gate.total.toLocaleString('es-DO')} boletos aprobados (${gate.pct}%)`;
        actionsHtml = `
          <button class="btn btn-primary btn-sm" type="button" data-open-pos="${r.id}">🖨️ Imprimir Tickets 1×1 (POS 80mm)</button>
          <button class="btn btn-secondary btn-sm" type="button" data-open-pos-winner="${r.id}">🏆 Registrar Ganador Físico</button>
        `;
      } else if (gate.canDraw) {
        const reason = gate.is100 ? '✓ 100% vendido · Listo para sortear' : '⚡ Sorteo anticipado activo';
        statusMeta = `<span style="color:var(--accent);font-weight:700;">${reason}</span> · ${gate.sold.toLocaleString('es-DO')}/${gate.total.toLocaleString('es-DO')} boletos`;
        actionsHtml = `
          <a class="btn btn-primary btn-sm" href="urna.html?raffle_id=${r.id}&mode=tombola">Tómbola</a>
          <a class="btn btn-secondary btn-sm" href="urna.html?raffle_id=${r.id}&mode=roulette">Ruleta</a>
          <a class="btn btn-secondary btn-sm" href="urna.html?raffle_id=${r.id}&mode=digits">Dígitos</a>
          <button class="btn btn-ghost btn-sm" type="button" data-open-pos="${r.id}" title="Imprimir boletos en impresora térmica POS 80mm">🖨️ POS 80mm</button>
        `;
      } else if (gate.isCountingDown) {
        statusMeta = `<span style="color:var(--warning);font-weight:700;" data-countdown-ms="${gate.targetMs}" data-countdown-prefix="⏳ Cuenta regresiva: ">⏳ Cuenta regresiva: ${esc(gate.remainingText)}</span> · ${gate.pct}% vendido`;
        actionsHtml = `
          <button class="btn btn-secondary btn-sm" type="button" data-open-early="${r.id}" style="color:var(--warning);border-color:rgba(245,158,11,0.45);">Ajustar Reloj</button>
          <a class="btn btn-primary btn-sm" href="urna.html?raffle_id=${r.id}">Abrir Urna (Cuenta Regresiva)</a>
          <button class="btn btn-ghost btn-sm" type="button" data-open-pos="${r.id}">🖨️ POS 80mm</button>
        `;
      } else {
        statusMeta = `🔒 Bloqueado al ${gate.pct}% (${gate.sold.toLocaleString('es-DO')}/${gate.total.toLocaleString('es-DO')}) — se activa al 100%`;
        actionsHtml = `
          <button class="btn btn-primary btn-sm" type="button" data-open-early="${r.id}">Activar Sorteo Anticipado</button>
          <a class="btn btn-ghost btn-sm" href="urna.html?raffle_id=${r.id}">Vista Previa Urna</a>
          <button class="btn btn-ghost btn-sm" type="button" data-open-pos="${r.id}">🖨️ POS 80mm</button>
        `;
      }

      return `
        <div class="order-row-card" style="grid-template-columns:1fr auto;">
          <div>
            <strong>${esc(r.title)}</strong>
            <div style="font-size:0.82rem;color:var(--text-muted);margin-top:3px;">${statusMeta}</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${actionsHtml}
          </div>
        </div>
      `;
    }).join('');

    launcher.querySelectorAll('[data-open-early]').forEach((b) => {
      b.addEventListener('click', () => openEarlyDrawModal(Number(b.dataset.openEarly)));
    });
    launcher.querySelectorAll('[data-open-pos]').forEach((b) => {
      b.addEventListener('click', () => openPosPrintModal(Number(b.dataset.openPos), false));
    });
    launcher.querySelectorAll('[data-open-pos-winner]').forEach((b) => {
      b.addEventListener('click', () => openPosPrintModal(Number(b.dataset.openPosWinner), true));
    });
    syncAdminCountdownTicker();
  }

  /* ================= CENTRO DE IMPRESIÓN POS 80MM Y TÓMBOLA FÍSICA ================= */
  let posState = {
    raffleId: 0,
    dossier: null,
    filter: 'unprinted', // 'unprinted' | 'all' | 'printed'
    search: '',
    selectedIds: new Set(),
    previewTicketId: null,
    paperWidth: '80mm',
    cutMode: 'page_cut',
    layout: 'standard',
    batchLimit: 50,
    focusWinner: false,
  };

  async function openPosPrintModal(raffleId, focusWinner = false) {
    posState.raffleId = Number(raffleId);
    posState.selectedIds = new Set();
    posState.previewTicketId = null;
    posState.focusWinner = Boolean(focusWinner);
    $('#posModalTitle').textContent = '🖨️ Impresión POS 80mm · Tómbola Física';
    $('#posModalSub').textContent = 'Cargando boletos aprobados...';
    $('#posModalBody').innerHTML = `<div class="empty-state">Cargando boletos aprobados para impresión POS 80mm...</div>`;
    $('#posPrintModal').classList.add('open');

    const res = await window.ApiClient.request('admin', 'raffle_dossier', { query: { raffle_id: raffleId } });
    if (!res || !res.ok) {
      $('#posModalBody').innerHTML = `<div class="empty-state">${esc(res?.error || 'No se pudieron cargar los boletos.')}</div>`;
      return;
    }
    posState.dossier = res;
    const unprintedCnt = Number(res.summary?.unprinted_count || 0);
    posState.filter = unprintedCnt > 0 ? 'unprinted' : 'all';
    renderPosPrintModal();
  }

  function renderPosPrintModal() {
    const d = posState.dossier;
    if (!d) return;
    const r = d.raffle;
    const tickets = d.sold_tickets || [];
    const printedCnt = tickets.filter((t) => Boolean(t.printed_at) || Number(t.print_count || 0) > 0).length;
    const unprintedCnt = Math.max(0, tickets.length - printedCnt);
    const brandName = state.settings.brand_name || 'VP Te Premia';

    $('#posModalTitle').textContent = `🖨️ POS 80mm · ${r.title}`;
    $('#posModalSub').textContent = 'Imprime los boletos 1 por 1 con número gigante y datos del cliente, listos para depositar en la tómbola física.';

    const q = (posState.search || '').trim().toLowerCase();
    const filtered = tickets.filter((t) => {
      const isP = Boolean(t.printed_at) || Number(t.print_count || 0) > 0;
      if (posState.filter === 'unprinted' && isP) return false;
      if (posState.filter === 'printed' && !isP) return false;
      if (!q) return true;
      return `${t.ticket_number} ${t.customer_name} ${t.customer_phone} ${t.order_code} ${t.customer_city || ''}`.toLowerCase().includes(q);
    });

    const previewTicket = tickets.find((t) => Number(t.id) === Number(posState.previewTicketId))
      || filtered[0]
      || tickets[0]
      || {
        ticket_number: String(1).padStart(Number(r.ticket_digits || 5), '0'),
        customer_name: 'Ejemplo Participante',
        customer_phone: '809-555-0000',
        customer_city: 'Santo Domingo',
        order_code: `${state.settings.order_prefix || 'VP-'}000001`,
        assigned_at: new Date().toISOString().slice(0, 16).replace('T', ' '),
        print_count: 0,
      };

    const previewHtml = window.Pos80Printer
      ? window.Pos80Printer.renderPreviewHtml(previewTicket, { brandName, raffleTitle: r.title }, {
          paperWidth: posState.paperWidth,
          layout: posState.layout,
          cutMode: posState.cutMode,
          batchTotal: Math.max(1, filtered.length),
        })
      : '';

    const prizesList = Array.isArray(r.prizes) && r.prizes.length
      ? r.prizes
      : [{ place: 1, label: '1er Lugar', title: r.title }];
    const drawnPositions = new Set((d.draws || []).map((dr) => Number(dr.prize_position)));
    const remainingPrizes = prizesList.filter((p) => !drawnPositions.has(Number(p.place)));

    const unprintedAll = tickets.filter((t) => !(Boolean(t.printed_at) || Number(t.print_count || 0) > 0));
    const batchCount = posState.batchLimit > 0 ? Math.min(unprintedAll.length, posState.batchLimit) : unprintedAll.length;
    const selectedCount = tickets.filter((t) => posState.selectedIds.has(Number(t.id))).length;

    $('#posModalBody').innerHTML = `
      <div class="pos-kpi-strip">
        <div class="pos-kpi-box">
          <small>Boletos Aprobados</small>
          <strong>${tickets.length.toLocaleString('es-DO')}</strong>
        </div>
        <div class="pos-kpi-box">
          <small>Pendientes por Imprimir</small>
          <strong style="color:${unprintedCnt > 0 ? 'var(--warning)' : 'var(--accent)'};">${unprintedCnt.toLocaleString('es-DO')}</strong>
        </div>
        <div class="pos-kpi-box">
          <small>Ya Impresos (En Tómbola)</small>
          <strong style="color:var(--primary);">${printedCnt.toLocaleString('es-DO')}</strong>
        </div>
      </div>

      <div class="pos-config-bar">
        <div>
          <label for="posPaperSel">Ancho de Papel</label>
          <select class="input-control" id="posPaperSel">
            <option value="80mm" ${posState.paperWidth === '80mm' ? 'selected' : ''}>POS 80mm (Estándar)</option>
            <option value="58mm" ${posState.paperWidth === '58mm' ? 'selected' : ''}>POS 58mm (Mini)</option>
          </select>
        </div>
        <div>
          <label for="posCutSel">Corte 1 por 1</label>
          <select class="input-control" id="posCutSel">
            <option value="page_cut" ${posState.cutMode === 'page_cut' ? 'selected' : ''}>1 por 1 (Auto-corte)</option>
            <option value="continuous" ${posState.cutMode === 'continuous' ? 'selected' : ''}>Rollo continuo</option>
          </select>
        </div>
        <div>
          <label for="posLayoutSel">Formato del Ticket</label>
          <select class="input-control" id="posLayoutSel">
            <option value="standard" ${posState.layout === 'standard' ? 'selected' : ''}>Completo (todos los datos)</option>
            <option value="compact" ${posState.layout === 'compact' ? 'selected' : ''}>Compacto (ahorra papel)</option>
          </select>
        </div>
        <div>
          <label for="posBatchSel">Tanda Máxima</label>
          <select class="input-control" id="posBatchSel">
            <option value="25" ${posState.batchLimit === 25 ? 'selected' : ''}>Hasta 25 boletos</option>
            <option value="50" ${posState.batchLimit === 50 ? 'selected' : ''}>Hasta 50 boletos</option>
            <option value="100" ${posState.batchLimit === 100 ? 'selected' : ''}>Hasta 100 boletos</option>
            <option value="0" ${posState.batchLimit === 0 ? 'selected' : ''}>Todos sin límite</option>
          </select>
        </div>
      </div>

      <div class="pos-layout-grid">
        <div>
          <div class="pos-actions-bar">
            <div class="filter-row" id="posFilterRow">
              <button type="button" class="filter-btn ${posState.filter === 'unprinted' ? 'active' : ''}" data-pos-filter="unprinted">Pendientes (${unprintedCnt})</button>
              <button type="button" class="filter-btn ${posState.filter === 'all' ? 'active' : ''}" data-pos-filter="all">Todos (${tickets.length})</button>
              <button type="button" class="filter-btn ${posState.filter === 'printed' ? 'active' : ''}" data-pos-filter="printed">Impresos (${printedCnt})</button>
            </div>
            <div class="search-input-wrap" style="max-width:250px;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <input class="input-control" type="search" id="posSearchInput" value="${esc(posState.search)}" placeholder="Buscar #, nombre, tel...">
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
            <button type="button" class="btn btn-primary btn-sm" id="posBtnPrintPending" ${batchCount === 0 ? 'disabled' : ''}>
              🖨️ Imprimir Pendientes 1×1 (${batchCount})
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="posBtnPrintSelected" ${selectedCount === 0 ? 'disabled' : ''}>
              🖨️ Imprimir Seleccionados (${selectedCount})
            </button>
            <button type="button" class="btn btn-ghost btn-sm" id="posBtnToggleSelAll" ${filtered.length === 0 ? 'disabled' : ''}>
              ${filtered.length > 0 && filtered.every((t) => posState.selectedIds.has(Number(t.id))) ? 'Quitar selección' : 'Seleccionar visibles'}
            </button>
            ${printedCnt > 0 ? `<button type="button" class="btn btn-ghost btn-sm" id="posBtnResetPrinted" style="color:var(--warning);margin-left:auto;">Reiniciar impresos</button>` : ''}
          </div>

          <div class="pos-ticket-list" id="posTicketList">
            ${!filtered.length
              ? `<div class="empty-state">${tickets.length === 0 ? 'Todavía no hay boletos aprobados en esta rifa. Aprueba un pedido en Transferencias para imprimir sus boletos aquí.' : 'No hay boletos en este filtro.'}</div>`
              : filtered.map((t) => {
                  const isP = Boolean(t.printed_at) || Number(t.print_count || 0) > 0;
                  const checked = posState.selectedIds.has(Number(t.id));
                  return `
                    <div class="pos-ticket-row ${isP ? 'is-printed' : ''}" data-pos-row="${t.id}">
                      <div class="pos-ticket-left">
                        <input type="checkbox" data-pos-chk="${t.id}" ${checked ? 'checked' : ''} aria-label="Seleccionar boleto ${esc(t.ticket_number)}">
                        <span class="pos-ticket-num" data-pos-preview="${t.id}" style="cursor:pointer;" title="Ver vista previa 80mm">#${esc(t.ticket_number)}</span>
                        <div class="pos-ticket-client" data-pos-preview="${t.id}" style="cursor:pointer;">
                          <strong>${esc(t.customer_name)}</strong>
                          <span>${esc(t.customer_phone || '—')} · ${esc(t.order_code || '')}${t.customer_city ? ` · ${esc(t.customer_city)}` : ''}</span>
                        </div>
                      </div>
                      <div class="pos-ticket-right">
                        <span class="status-tag ${isP ? 'approved' : 'pending'}" style="font-size:0.68rem;">${isP ? `✓ Impreso${t.print_count > 1 ? ` ×${t.print_count}` : ''}` : 'Sin imprimir'}</span>
                        <button type="button" class="btn btn-secondary btn-sm" style="min-height:32px;padding:0 10px;font-size:0.75rem;" data-pos-print-one="${t.id}">🖨️ 1 Ticket</button>
                      </div>
                    </div>
                  `;
                }).join('')}
          </div>
        </div>

        <div>
          <div class="pos-preview-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <strong style="font-size:0.84rem;">Vista Previa POS ${esc(posState.paperWidth)}</strong>
              <span style="font-size:0.72rem;color:var(--text-muted);">1 boleto = 1 talón</span>
            </div>
            <div class="pos-paper-stage">
              <div class="pos-paper-sheet ${posState.paperWidth === '58mm' ? 'is-58' : ''}">
                ${previewHtml}
              </div>
            </div>
            <div style="font-size:0.73rem;color:var(--text-muted);margin-top:8px;line-height:1.45;">
              💡 En tu impresora térmica POS 80mm, activa <strong>"Cortar por página"</strong> en Preferencias de Impresión para que salga cortado 1 por 1 listo para la tómbola física.
            </div>
          </div>

          <div class="pos-winner-box" id="posWinnerBox">
            <strong style="font-size:0.86rem;display:block;margin-bottom:4px;">🏆 Registrar Ganador de Tómbola Física</strong>
            <div style="font-size:0.76rem;color:var(--text-muted);margin-bottom:10px;">
              Cuando saques el papelito ganador en vivo de la tómbola física, digita el número aquí para guardarlo oficialmente.
            </div>
            ${remainingPrizes.length === 0
              ? `<div style="font-size:0.8rem;font-weight:700;color:var(--accent);">✓ Todos los lugares (${prizesList.length}/${prizesList.length}) ya tienen ganador registrado.</div>`
              : `
                <div class="form-grid" style="gap:8px;margin-bottom:8px;">
                  <div class="field" style="margin:0;">
                    <label for="posWinPlace" style="font-size:0.74rem;">Lugar / Premio</label>
                    <select class="input-control" id="posWinPlace" style="min-height:38px;font-size:0.82rem;">
                      ${remainingPrizes.map((p) => `<option value="${p.place}">${esc(p.label)}: ${esc(p.title)}</option>`).join('')}
                    </select>
                  </div>
                  <div class="field" style="margin:0;">
                    <label for="posWinTicket" style="font-size:0.74rem;">Número de boleto extraído</label>
                    <input class="input-control" id="posWinTicket" placeholder="Ej. 04712" style="min-height:38px;font-family:var(--font-mono);font-weight:800;">
                  </div>
                </div>
                <div class="pos-winner-lookup" id="posWinLookup" style="display:none;"></div>
                <button type="button" class="btn btn-primary btn-sm btn-block" id="posBtnSaveWinner" style="margin-top:8px;">Guardar Ganador Oficial</button>
              `}
            ${(d.draws || []).length > 0 ? `
              <div style="margin-top:10px;padding-top:8px;border-top:1px dashed var(--border);font-size:0.76rem;">
                <strong style="display:block;margin-bottom:4px;">Ganadores registrados (${d.draws.length}/${prizesList.length}):</strong>
                ${d.draws.map((dr) => `<div style="margin-bottom:2px;">🏆 <strong>${esc(dr.prize_label)}</strong> — #${esc(dr.ticket_number)} (${esc(dr.winner_name)})</div>`).join('')}
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;

    // Bind config selects
    const syncAndRender = () => renderPosPrintModal();
    $('#posPaperSel').addEventListener('change', (e) => { posState.paperWidth = e.target.value; syncAndRender(); });
    $('#posCutSel').addEventListener('change', (e) => { posState.cutMode = e.target.value; syncAndRender(); });
    $('#posLayoutSel').addEventListener('change', (e) => { posState.layout = e.target.value; syncAndRender(); });
    $('#posBatchSel').addEventListener('change', (e) => { posState.batchLimit = Number(e.target.value); syncAndRender(); });

    $$('#posFilterRow .filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        posState.filter = btn.dataset.posFilter;
        renderPosPrintModal();
      });
    });

    $('#posSearchInput').addEventListener('input', (e) => {
      posState.search = e.target.value || '';
      renderPosPrintModal();
      const inp = $('#posSearchInput');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    });

    const executePosPrint = async (listToPrint) => {
      if (!window.Pos80Printer || !listToPrint.length) return;
      await window.Pos80Printer.printTickets(listToPrint, {
        brandName,
        raffleTitle: r.title,
      }, {
        paperWidth: posState.paperWidth,
        layout: posState.layout,
        cutMode: posState.cutMode,
      });

      const okMark = await window.ThemeEngine.confirmDialog({
        title: '¿Confirmar boletos impresos?',
        message: `Se enviaron ${listToPrint.length} boleto(s) a la impresora POS ${posState.paperWidth} (1 por 1). ¿Confirmas que se imprimieron bien para marcarlos como IMPRESOS y no repetirlos en la tómbola física?`,
        confirmText: 'Sí, marcar como impresos',
        cancelText: 'No marcar todavía',
        tone: 'primary',
      });
      if (okMark) {
        const ids = listToPrint.map((t) => Number(t.id)).filter((id) => id > 0);
        const mkRes = await window.ApiClient.request('admin', 'mark_tickets_printed', {
          method: 'POST',
          body: { ticket_ids: ids, printed: true },
        });
        if (mkRes && mkRes.ok) {
          toast(`✓ ${mkRes.updated || ids.length} boleto(s) marcados como impresos.`);
          ids.forEach((id) => posState.selectedIds.delete(id));
          await loadDashboard();
          await openPosPrintModal(r.id, false);
          if (currentDossier && Number(currentDossier.raffle.id) === Number(r.id)) {
            await openRaffleDossier(r.id, true);
          }
        }
      }
    };

    $('#posBtnPrintPending').addEventListener('click', () => {
      const slice = posState.batchLimit > 0 ? unprintedAll.slice(0, posState.batchLimit) : unprintedAll;
      executePosPrint(slice);
    });

    $('#posBtnPrintSelected').addEventListener('click', () => {
      const picked = tickets.filter((t) => posState.selectedIds.has(Number(t.id)));
      executePosPrint(picked);
    });

    $('#posBtnToggleSelAll').addEventListener('click', () => {
      const allSelected = filtered.length > 0 && filtered.every((t) => posState.selectedIds.has(Number(t.id)));
      if (allSelected) {
        filtered.forEach((t) => posState.selectedIds.delete(Number(t.id)));
      } else {
        filtered.forEach((t) => posState.selectedIds.add(Number(t.id)));
      }
      renderPosPrintModal();
    });

    if ($('#posBtnResetPrinted')) {
      $('#posBtnResetPrinted').addEventListener('click', async () => {
        const ok = await window.ThemeEngine.confirmDialog({
          title: '¿Reiniciar estado de impresión?',
          message: `Todos los boletos de "${r.title}" volverán a aparecer como "Pendientes por imprimir". Úsalo solo si necesitas reimprimir desde cero.`,
          confirmText: 'Sí, reiniciar',
          tone: 'warning',
        });
        if (!ok) return;
        await window.ApiClient.request('admin', 'mark_tickets_printed', {
          method: 'POST',
          body: { raffle_id: Number(r.id), printed: false },
        });
        toast('Estado de impresión reiniciado.');
        await openPosPrintModal(r.id, false);
        await loadDashboard();
      });
    }

    $$('[data-pos-chk]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const tid = Number(chk.dataset.posChk);
        if (chk.checked) posState.selectedIds.add(tid);
        else posState.selectedIds.delete(tid);
        renderPosPrintModal();
      });
    });

    $$('[data-pos-preview]').forEach((el) => {
      el.addEventListener('click', () => {
        posState.previewTicketId = Number(el.dataset.posPreview);
        renderPosPrintModal();
      });
    });

    $$('[data-pos-print-one]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = Number(btn.dataset.posPrintOne);
        const tk = tickets.find((t) => Number(t.id) === tid);
        if (tk) executePosPrint([tk]);
      });
    });

    // Live lookup & save physical winner
    const winInput = $('#posWinTicket');
    const winLookup = $('#posWinLookup');
    if (winInput && winLookup) {
      const updateLookup = () => {
        const clean = String(winInput.value || '').replace(/\D+/g, '');
        if (!clean) { winLookup.style.display = 'none'; return; }
        const padded = clean.padStart(Number(r.ticket_digits || 4), '0');
        const hit = tickets.find((t) => String(t.ticket_number) === padded || String(t.ticket_number) === clean);
        winLookup.style.display = 'block';
        if (hit) {
          winLookup.innerHTML = `<span style="color:var(--primary);font-weight:800;">✓ Boleto #${esc(hit.ticket_number)} válido</span><br><strong>${esc(hit.customer_name)}</strong> · ${esc(hit.customer_phone || '—')} (${esc(hit.order_code || '')})`;
        } else {
          winLookup.innerHTML = `<span style="color:#b91c1c;font-weight:700;">✗ Boleto #${esc(padded)} no encontrado entre los aprobados.</span>`;
        }
      };
      winInput.addEventListener('input', updateLookup);
      if (posState.focusWinner) {
        setTimeout(() => {
          $('#posWinnerBox')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          winInput.focus();
        }, 120);
      }
    }

    if ($('#posBtnSaveWinner')) {
      $('#posBtnSaveWinner').addEventListener('click', async () => {
        const pos = Number($('#posWinPlace').value || 1);
        const tkRaw = String($('#posWinTicket').value || '').trim();
        if (!tkRaw) { toast('Ingresa el número de boleto extraído de la tómbola física.'); return; }
        const res = await window.ApiClient.request('admin', 'record_physical_winner', {
          method: 'POST',
          body: { raffle_id: Number(r.id), prize_position: pos, ticket_number: tkRaw },
        });
        if (!res || !res.ok) {
          toast(res?.error || 'No se pudo registrar el ganador.');
          return;
        }
        toast(res.raffle_completed
          ? `🏆 Ganador #${res.draw.ticket_number} guardado. ¡Todos los lugares completados y rifa finalizada!`
          : `🏆 Ganador registrado: ${res.draw.winner_name} (#${res.draw.ticket_number})`);
        await loadDashboard();
        await openPosPrintModal(r.id, false);
      });
    }
  }

  /* ================= BANCOS ================= */
  function renderBanks() {
    const grid = $('#adminBanksGrid');
    grid.innerHTML = state.banks.map((b) => `
      <div class="panel" style="margin:0;">
        <div style="display:flex;justify-content:space-between;align-items:start;gap:10px;">
          <div style="display:flex;align-items:center;gap:10px;">
            ${b.logo_url ? `<img src="${esc(b.logo_url)}" alt="${esc(b.bank_name)}" style="width:68px;height:36px;object-fit:contain;border-radius:8px;background:#fff;padding:4px 6px;border:1px solid var(--border);flex-shrink:0;">` : ''}
            <div>
              <strong>${esc(b.bank_name)}</strong>
              <div style="font-size:0.8rem;color:var(--text-muted);">${esc(b.account_type)}</div>
            </div>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-secondary btn-sm" type="button" data-edit-bank="${b.id}">Editar</button>
            <button class="btn btn-ghost btn-sm" type="button" data-del-bank="${b.id}" style="color:var(--danger);">✕</button>
          </div>
        </div>
        <div style="font-family:var(--font-mono);font-size:0.95rem;margin:10px 0 6px;color:var(--primary);">${esc(b.account_number)}</div>
        <div style="font-size:0.82rem;color:var(--text-muted);">Titular: ${esc(b.holder_name)}${b.holder_id ? ` · ${esc(b.holder_id)}` : ''}</div>
      </div>
    `).join('');

    grid.querySelectorAll('[data-edit-bank]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = state.banks.find((x) => x.id === Number(btn.dataset.editBank));
        if (!b) return;
        $('#bkId').value = b.id;
        $('#bkName').value = b.bank_name;
        $('#bkType').value = b.account_type;
        $('#bkNumber').value = b.account_number;
        $('#bkHolder').value = b.holder_name;
        $('#bkDoc').value = b.holder_id || '';
        $('#bkInstr').value = b.instructions || '';
        if ($('#bkLogoUrl')) $('#bkLogoUrl').value = b.logo_url || '';
        if ($('#bkLogoFile')) $('#bkLogoFile').value = '';
        if ($('#bkLogoPreview')) {
          if (b.logo_url) {
            $('#bkLogoPreview').src = b.logo_url;
            $('#bkLogoPreview').style.display = 'block';
            if ($('#bkClearLogo')) $('#bkClearLogo').style.display = 'inline-flex';
          } else {
            $('#bkLogoPreview').removeAttribute('src');
            $('#bkLogoPreview').style.display = 'none';
            if ($('#bkClearLogo')) $('#bkClearLogo').style.display = 'none';
          }
        }
        $('#bankModal').classList.add('open');
      });
    });

    grid.querySelectorAll('[data-del-bank]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await window.ThemeEngine.confirmDialog({
          title: '¿Eliminar cuenta bancaria?',
          message: 'Esta cuenta dejará de aparecer como opción de transferencia para tus compradores.',
          confirmText: 'Sí, eliminar',
          tone: 'danger',
        });
        if (!ok) return;
        await window.ApiClient.request('admin', 'delete_bank', { method: 'POST', body: { id: Number(btn.dataset.delBank) } });
        toast('Cuenta eliminada.');
        await loadDashboard();
      });
    });
  }

  /* ================= GANADORES Y AUDITORÍA ================= */
  function renderWinnersAndAudit() {
    const tbody = $('#drawsAuditBody');
    if (!state.draws.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="color:var(--text-muted);text-align:center;padding:24px;">Aún no se han ejecutado sorteos en la urna digital.</td></tr>`;
    } else {
      tbody.innerHTML = state.draws.map((d) => `
        <tr>
          <td>${esc(d.drawn_at)}</td>
          <td><strong>${esc(d.raffle_title || '')}</strong><br><span style="font-size:0.76rem;color:var(--text-muted);">${esc(d.prize_label)}</span></td>
          <td><span class="ticket-badge">#${esc(d.ticket_number)}</span></td>
          <td>${esc(d.winner_name)}</td>
          <td>${esc({ tombola: '🎱 Tómbola', roulette: '🎡 Ruleta', digits: '🎰 Dígitos', physical_tombola: '🖨️ Tómbola Física' }[d.urn_mode_used] || d.urn_mode_used)}</td>
          <td>${d.total_pool_tickets} boletos</td>
          <td style="font-family:var(--font-mono);color:var(--primary);">${esc(d.audit_hash)}</td>
        </tr>
      `).join('');
    }

    const grid = $('#adminWinnersGrid');
    grid.innerHTML = state.winners.map((w) => `
      <div class="winner-card">
        <div class="winner-photo">
          <img src="${esc(w.photo_url || 'assets/images/prize-pickup.jpg')}" alt="${esc(w.winner_name)}">
          ${w.ticket_number ? `<span class="winner-ticket-tag">#${esc(w.ticket_number)}</span>` : ''}
        </div>
        <div class="winner-body">
          <h3>${esc(w.winner_name)}</h3>
          <div class="winner-prize">${esc(w.prize_title)}</div>
          <div class="winner-meta">${esc(w.city || '')} · ${esc(w.won_date || '')}</div>
          <button class="btn btn-ghost btn-sm" type="button" data-del-winner="${w.id}" style="color:var(--danger);margin-top:8px;">Eliminar</button>
        </div>
      </div>
    `).join('');

    grid.querySelectorAll('[data-del-winner]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await window.ThemeEngine.confirmDialog({
          title: '¿Quitar de la galería pública?',
          message: 'El ganador dejará de mostrarse en la sección pública de ganadores entregados.',
          confirmText: 'Sí, quitar',
          tone: 'danger',
        });
        if (!ok) return;
        await window.ApiClient.request('admin', 'delete_winner', { method: 'POST', body: { id: Number(btn.dataset.delWinner) } });
        toast('Ganador eliminado.');
        await loadDashboard();
      });
    });
  }

  /* ================= ANALÍTICAS DE VENTAS POR DÍA Y HORA ================= */
  const analyticsState = {
    days: 14,
    raffleId: 0,
    metric: 'revenue', // 'revenue' | 'tickets'
    data: null,
  };

  function syncAnalyticsRaffleSelect() {
    const sel = $('#anRaffleSelect');
    if (!sel) return;
    const prev = Number(sel.value || analyticsState.raffleId || 0);
    sel.innerHTML = `<option value="0">Todas las rifas (${state.raffles.length})</option>` +
      state.raffles.map((r) => `<option value="${r.id}">${esc(r.title)}</option>`).join('');
    if (prev && state.raffles.some((r) => Number(r.id) === prev)) {
      sel.value = String(prev);
    } else {
      sel.value = '0';
      analyticsState.raffleId = 0;
    }
  }

  async function loadSalesAnalytics() {
    if (!$('#dailySalesChart')) return;
    const res = await window.ApiClient.request('admin', 'sales_analytics', {
      query: { days: analyticsState.days, raffle_id: analyticsState.raffleId },
    });
    if (!res || !res.ok) return;
    analyticsState.data = res;
    renderSalesAnalytics();
  }

  function compactNum(val, isMoney) {
    const n = Number(val || 0);
    if (!n) return '';
    if (!isMoney) return n.toLocaleString('es-DO');
    const sym = state.settings.currency_symbol || 'RD$';
    if (n >= 1000000) return `${sym}${(n / 1000000).toFixed(1)}M`;
    if (n >= 1000) return `${sym}${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
    return `${sym}${n}`;
  }

  function formatShortDay(isoDate) {
    const parts = String(isoDate || '').split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}`;
  }

  function renderVerticalBarChart(containerEl, items, metric, isHourly) {
    if (!containerEl) return;
    if (!items || !items.length) {
      containerEl.innerHTML = `<div class="empty-state">No hay ventas aprobadas registradas en este periodo todavía.</div>`;
      return;
    }
    const isMoney = metric === 'revenue';
    const values = items.map((it) => Number(isMoney ? it.revenue : it.tickets) || 0);
    const maxVal = Math.max(...values, 0);

    const barsHtml = items.map((it, i) => {
      const val = values[i];
      const pct = maxVal > 0 ? Math.max(val > 0 ? 6 : 2, Math.round((val / maxVal) * 100)) : 2;
      const isPeak = maxVal > 0 && val === maxVal;
      const titleTip = `${isHourly ? it.label : it.date} · ${money(it.revenue)} · ${it.tickets} boletos · ${it.orders} pedido(s)`;
      const topLbl = val > 0 ? (isHourly ? (isPeak ? compactNum(val, isMoney) : '') : compactNum(val, isMoney)) : '';
      return `
        <div class="bar-col" title="${esc(titleTip)}">
          <div class="bar-val-top">${esc(topLbl)}</div>
          <div class="bar-fill ${val === 0 ? 'zero' : (isPeak ? 'peak' : '')}" style="height:${pct}%;"></div>
        </div>
      `;
    }).join('');

    const axisHtml = items.map((it, i) => {
      const lbl = isHourly
        ? (i % 2 === 0 ? it.label : '')
        : (items.length > 16 ? (i % 2 === 0 ? formatShortDay(it.date) : '') : formatShortDay(it.date));
      return `<div class="bar-axis-lbl">${esc(lbl)}</div>`;
    }).join('');

    containerEl.innerHTML = `
      <div class="bar-chart-stage ${isHourly ? 'hourly' : ''}">${barsHtml}</div>
      <div class="bar-axis-row ${isHourly ? 'hourly' : ''}">${axisHtml}</div>
    `;
  }

  function renderHorizontalBreakdown(containerEl, rows, labelKey, metric) {
    if (!containerEl) return;
    if (!rows || !rows.length) {
      containerEl.innerHTML = `<div style="font-size:0.84rem;color:var(--text-muted);">Sin ventas aprobadas en este rango.</div>`;
      return;
    }
    const isMoney = metric === 'revenue';
    const maxVal = Math.max(...rows.map((r) => Number(isMoney ? r.revenue : r.tickets) || 0), 1);
    containerEl.innerHTML = rows.slice(0, 6).map((r) => {
      const val = Number(isMoney ? r.revenue : r.tickets) || 0;
      const pct = Math.max(4, Math.round((val / maxVal) * 100));
      const rightTxt = isMoney
        ? `${money(r.revenue)} · ${r.tickets} bol.`
        : `${r.tickets} bol. · ${money(r.revenue)}`;
      return `
        <div class="hbar-row">
          <div class="hbar-meta">
            <strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(r[labelKey] || '')}</strong>
            <span style="font-family:var(--font-mono);font-size:0.78rem;color:var(--primary);white-space:nowrap;">${esc(rightTxt)}</span>
          </div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${pct}%;"></div></div>
        </div>
      `;
    }).join('');
  }

  function renderSalesAnalytics() {
    const d = analyticsState.data;
    if (!d) return;
    const s = d.summary || {};
    const metric = analyticsState.metric;
    const isMoney = metric === 'revenue';

    if ($('#anTotalRevenue')) $('#anTotalRevenue').textContent = money(s.revenue || 0);
    if ($('#anTotalTicketsSub')) $('#anTotalTicketsSub').textContent = `${Number(s.tickets || 0).toLocaleString('es-DO')} boletos · ${s.orders_approved || 0} pedidos aprobados`;
    if ($('#anAvgOrder')) $('#anAvgOrder').textContent = money(s.avg_order_amount || 0);
    if ($('#anAvgTicketsSub')) $('#anAvgTicketsSub').textContent = `${s.avg_tickets_per_order || 0} boletos promedio por compra`;

    if ($('#anPeakDay')) {
      if (s.peak_day) {
        $('#anPeakDay').textContent = formatShortDay(s.peak_day.date);
        $('#anPeakDaySub').textContent = `${money(s.peak_day.revenue)} · ${s.peak_day.tickets} boletos`;
      } else {
        $('#anPeakDay').textContent = '—';
        $('#anPeakDaySub').textContent = 'Sin ventas en este rango';
      }
    }

    if ($('#anPeakHour')) {
      if (s.peak_hour) {
        const hh = String(s.peak_hour.hour).padStart(2, '0');
        $('#anPeakHour').textContent = `${hh}:00 – ${hh}:59`;
      } else {
        $('#anPeakHour').textContent = '—';
      }
    }
    if ($('#anApprovalRateSub')) {
      $('#anApprovalRateSub').textContent = `Aprobación: ${s.approval_rate ?? 100}% (${s.orders_pending || 0} pend.)`;
    }

    if ($('#dailyChartTitle')) $('#dailyChartTitle').textContent = isMoney ? 'Ingresos Aprobados por Día' : 'Boletos Vendidos por Día';
    if ($('#hourlyChartTitle')) $('#hourlyChartTitle').textContent = isMoney ? 'Ingresos por Hora del Día (00h – 23h)' : 'Boletos Vendidos por Hora del Día (00h – 23h)';

    renderVerticalBarChart($('#dailySalesChart'), d.by_day || [], metric, false);
    renderVerticalBarChart($('#hourlySalesChart'), d.by_hour || [], metric, true);
    renderHorizontalBreakdown($('#anRaffleBreakdown'), d.by_raffle || [], 'title', metric);
    renderHorizontalBreakdown($('#anBankBreakdown'), d.by_bank || [], 'bank', metric);
  }

  /* ================= CAJA DE EFECTIVO Y VENTAS PRESENCIALES ================= */
  function renderCashTab() {
    const k = state.kpis || {};
    if ($('#cashKpiToday')) $('#cashKpiToday').textContent = money(k.cash_today_revenue || 0);
    if ($('#cashKpiTodaySub')) $('#cashKpiTodaySub').textContent = `${k.cash_today_count || 0} venta(s) presencial(es) hoy`;
    if ($('#cashKpiTotal')) $('#cashKpiTotal').textContent = money(k.cash_revenue || 0);
    if ($('#cashKpiTotalSub')) $('#cashKpiTotalSub').textContent = `${k.cash_sales_count || 0} ventas · ${k.cash_tickets_sold || 0} boletos`;
    if ($('#cashKpiTransfer')) $('#cashKpiTransfer').textContent = money(k.transfer_revenue || 0);
    if ($('#cashKpiCombined')) $('#cashKpiCombined').textContent = money(k.approved_revenue || 0);

    const dailyBody = $('#cashDailyBody');
    if (dailyBody) {
      const days = state.cashDaily || [];
      if (!days.length) {
        dailyBody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:18px;">Aún no hay ventas en efectivo registradas. Usa "+ Nueva Venta en Efectivo" para registrar la primera.</td></tr>`;
      } else {
        const totSales = days.reduce((s, d) => s + Number(d.sales_count || 0), 0);
        const totTks = days.reduce((s, d) => s + Number(d.tickets_count || 0), 0);
        const totCash = days.reduce((s, d) => s + Number(d.total_cash || 0), 0);
        dailyBody.innerHTML = days.map((d) => `
          <tr>
            <td style="font-family:var(--font-mono);font-weight:700;">${esc(d.date)}</td>
            <td>${Number(d.sales_count || 0)} venta(s)</td>
            <td>${Number(d.tickets_count || 0)} boleto(s)</td>
            <td style="font-family:var(--font-mono);font-weight:800;color:var(--primary);">${money(d.total_cash || 0)}</td>
          </tr>
        `).join('') + `
          <tr style="background:var(--surface-subtle);font-weight:800;">
            <td>TOTAL ACUMULADO</td>
            <td>${totSales} venta(s)</td>
            <td>${totTks} boleto(s)</td>
            <td style="font-family:var(--font-mono);color:var(--primary);">${money(totCash)}</td>
          </tr>
        `;
      }
    }

    const rfSel = $('#cashRaffleFilter');
    if (rfSel) {
      const prev = state.cashRaffleFilter || 'all';
      rfSel.innerHTML = `<option value="all">Todas las rifas</option>` + state.raffles.map((r) => `<option value="${r.id}">${esc(r.title)}</option>`).join('');
      rfSel.value = prev;
    }

    renderCashOrdersList();
  }

  function renderCashOrdersList() {
    const box = $('#cashOrdersList');
    if (!box) return;
    const q = (state.cashSearch || '').trim().toLowerCase();
    const rfId = state.cashRaffleFilter || 'all';
    const list = state.orders.filter((o) => {
      if ((o.payment_method || 'transfer') !== 'cash') return false;
      if (rfId !== 'all' && String(o.raffle_id) !== String(rfId)) return false;
      if (!q) return true;
      const hay = `${o.customer_name || ''} ${o.customer_phone || ''} ${o.order_code || ''} ${o.raffle_title || ''} ${(o.tickets || []).join(' ')} ${o.sold_by || ''}`.toLowerCase();
      return hay.includes(q);
    });

    if (!list.length) {
      box.innerHTML = `<div class="empty-state">${q ? 'No encontramos ventas en efectivo con esa búsqueda.' : 'Aún no hay ventas presenciales en efectivo en este filtro.'}</div>`;
      return;
    }

    box.innerHTML = list.map((o) => {
      const totalTks = (o.tickets || []).length;
      const unpTks = Number(o.unprinted_tickets_count ?? totalTks);
      const printPill = totalTks > 0
        ? (unpTks > 0
            ? `<span class="print-status-pill unprinted">🖨️ Sin imprimir (${unpTks})</span>`
            : `<span class="print-status-pill printed">✓ Impresos (${totalTks})</span>`)
        : '';
      return `
      <div class="order-row-card" ${unpTks > 0 ? 'style="border-color:rgba(217,119,6,0.45);"' : ''}>
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
            <strong>${esc(o.customer_name)}</strong>
            <span class="cash-pill-tag">💵 Efectivo</span>
            ${printPill}
            <span style="font-family:var(--font-mono);font-size:0.78rem;color:var(--text-muted);">${esc(o.order_code)}</span>
            <span style="font-size:0.74rem;color:var(--text-muted);">${esc(o.created_at || '')}</span>
          </div>
          <div style="font-size:0.86rem;color:var(--text-muted);">
            ${esc(o.raffle_title)} · <strong>${o.quantity} boletos</strong> · Cobrado: <strong style="color:var(--primary);">${money(o.total_amount)}</strong>
            ${o.cash_received !== null && o.cash_received !== undefined ? ` · Recibido: ${money(o.cash_received)}${Number(o.cash_change || 0) > 0 ? ` · Devuelta: ${money(o.cash_change)}` : ''}` : ''}
          </div>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px;">
            WhatsApp: ${esc(o.customer_phone)}${o.sold_by ? ` · Cajero: ${esc(o.sold_by)}` : ''}${o.admin_note ? ` · Nota: ${esc(o.admin_note)}` : ''}
          </div>
          ${o.tickets && o.tickets.length
            ? `<div class="ticket-pills" style="margin-top:8px;">${o.tickets.slice(0, 10).map((t) => `<span class="ticket-badge">#${esc(t)}</span>`).join('')}${o.tickets.length > 10 ? `<span class="ticket-badge">+${o.tickets.length - 10}</span>` : ''}</div>`
            : ''}
        </div>
        <div class="order-actions" style="justify-content:flex-end;">
          <button type="button" class="btn btn-secondary btn-sm" data-cash-receipt="${o.id}">🧾 Recibo Cliente</button>
          ${o.tickets && o.tickets.length ? `<button type="button" class="btn btn-primary btn-sm" data-cash-print="${o.id}">🖨️ Boletos 1×1</button>` : ''}
          <button type="button" class="btn btn-ghost btn-sm" data-cash-detail="${o.id}">Detalle</button>
        </div>
      </div>
    `;
    }).join('');

    box.querySelectorAll('[data-cash-detail]').forEach((btn) => {
      btn.addEventListener('click', () => openOrderDetail(Number(btn.dataset.cashDetail)));
    });
    box.querySelectorAll('[data-cash-receipt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const oid = Number(btn.dataset.cashReceipt);
        const o = state.orders.find((x) => Number(x.id) === oid);
        if (!o || !window.Pos80Printer) return;
        await window.Pos80Printer.printCashReceipt(o, {
          brandName: state.settings.brand_name || 'VP Te Premia',
          logoUrl: state.settings.logo_url || 'assets/images/vp-logo-clean.png',
          raffleTitle: o.raffle_title || '',
          currency: state.settings.currency_symbol || 'RD$',
          whatsapp: state.settings.whatsapp_number || '',
        }, { paperWidth: '80mm', cutMode: 'page_cut' });
        toast(`Recibo de cobro ${o.order_code} enviado a POS 80mm.`);
      });
    });
    box.querySelectorAll('[data-cash-print]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const oid = Number(btn.dataset.cashPrint);
        const o = state.orders.find((x) => Number(x.id) === oid);
        if (o) await quickPrintOrderTickets(o);
      });
    });
  }

  function exportCashCsv() {
    const cashList = state.orders.filter((o) => (o.payment_method || 'transfer') === 'cash');
    if (!cashList.length) { toast('No hay ventas en efectivo para exportar.'); return; }
    const header = ['Fecha', 'Codigo', 'Rifa', 'Cliente', 'WhatsApp', 'Boletos', 'Total Cobrado', 'Efectivo Recibido', 'Devuelta', 'Cajero', 'Numeros', 'Nota'];
    const csvSafe = (v) => {
      const s = String(v ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const rows = cashList.map((o) => [
      o.created_at || '',
      o.order_code || '',
      o.raffle_title || '',
      o.customer_name || '',
      o.customer_phone || '',
      o.quantity || 0,
      Number(o.total_amount || 0).toFixed(2),
      Number(o.cash_received ?? o.total_amount ?? 0).toFixed(2),
      Number(o.cash_change || 0).toFixed(2),
      o.sold_by || '',
      (o.tickets || []).join(' '),
      o.admin_note || '',
    ]);
    const csvLines = [header, ...rows].map((cols) => cols.map(csvSafe).join(','));
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `caja_efectivo_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Cierre de Caja en Efectivo (CSV) descargado.');
  }

  function getSelectedCashRaffle() {
    const rid = Number($('#csRaffle')?.value || 0);
    return state.raffles.find((r) => Number(r.id) === rid) || null;
  }

  function calcCashSaleTotal() {
    const r = getSelectedCashRaffle();
    if (!r) return { qty: 0, total: 0, discPct: 0, subtotal: 0 };
    const qty = Math.max(1, Number($('#csQtyInput')?.value || 1));
    const combo = (r.combos || []).find((c) => Number(c.qty) === qty);
    const discPct = combo && combo.discount_pct ? Number(combo.discount_pct) : 0;
    const subtotal = Number(r.ticket_price || 0) * qty;
    const total = Math.round(subtotal * (1 - discPct / 100) * 100) / 100;
    return { qty, total, discPct, subtotal };
  }

  function updateCashCalculator() {
    const r = getSelectedCashRaffle();
    const { qty, total, discPct, subtotal } = calcCashSaleTotal();
    if ($('#csTotalDisplay')) $('#csTotalDisplay').textContent = money(total);
    if ($('#csDiscountNote')) {
      $('#csDiscountNote').textContent = discPct > 0 ? `Descuento combo ${discPct}% (ahorra ${money(subtotal - total)})` : (r ? `${qty} × ${money(r.ticket_price)}` : '');
    }
    if ($('#csAvailHint') && r) {
      const minT = Math.max(1, Number(r.min_tickets || 1));
      const minTxt = minT > 1 ? ` · Compra mín.: ${minT}` : '';
      $('#csAvailHint').textContent = `${Number(r.available_count || 0).toLocaleString('es-DO')} boletos disponibles${minTxt} · Asignación al azar`;
    }
    $$('#csCombosGrid .combo-btn').forEach((b) => {
      b.classList.toggle('selected', Number(b.dataset.csCombo) === qty);
    });

    const recVal = String($('#csReceived')?.value || '').trim();
    const chEl = $('#csChangeDisplay');
    if (chEl) {
      if (!recVal) {
        chEl.classList.remove('is-short');
        chEl.textContent = `${money(0)} (exacto)`;
      } else {
        const recNum = Number(recVal);
        if (recNum < total) {
          chEl.classList.add('is-short');
          chEl.textContent = `Faltan ${money(total - recNum)}`;
        } else {
          chEl.classList.remove('is-short');
          chEl.textContent = money(recNum - total);
        }
      }
    }
  }

  function renderCashSaleCombos() {
    const r = getSelectedCashRaffle();
    const grid = $('#csCombosGrid');
    if (!grid) return;
    const minT = Math.max(1, Number(r?.min_tickets || 1));
    const combos = ((r && r.combos) ? r.combos : []).filter((c) => Number(c.qty || 0) >= minT);
    const qtyEl = $('#csQtyInput');
    if (qtyEl && Number(qtyEl.value || 1) < minT) {
      qtyEl.value = minT;
    }
    grid.innerHTML = combos.map((c) => `
      <button type="button" class="combo-btn" data-cs-combo="${c.qty}">
        ${c.badge ? `<span class="combo-badge">${esc(c.badge)}</span>` : ''}
        <div class="combo-qty">${c.qty}</div>
        <div class="combo-lbl">${esc(c.label || 'Boletos')}</div>
      </button>
    `).join('');
    grid.querySelectorAll('[data-cs-combo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('#csQtyInput').value = btn.dataset.csCombo;
        updateCashCalculator();
      });
    });
    updateCashCalculator();
  }

  function openCashSaleModal(preselectRaffleId = 0) {
    const activeRaffles = state.raffles.filter((r) => r.status === 'active' && !r.is_drawing_live && Number(r.available_count || 0) > 0);
    if (!activeRaffles.length) {
      toast('No hay rifas activas con boletos disponibles para vender.');
      return;
    }

    const rfSel = $('#csRaffle');
    rfSel.innerHTML = activeRaffles.map((r) => `<option value="${r.id}">${esc(r.title)} (${money(r.ticket_price)} · ${Number(r.available_count || 0).toLocaleString('es-DO')} disp.)</option>`).join('');
    if (preselectRaffleId && activeRaffles.some((r) => Number(r.id) === Number(preselectRaffleId))) {
      rfSel.value = String(preselectRaffleId);
    }

    const prSel = $('#csPromoter');
    if (prSel) {
      prSel.innerHTML = `<option value="">Venta directa en local (sin promotor)</option>` +
        (state.promoters || []).filter((p) => p.is_active).map((p) => `<option value="${esc(p.code)}">${esc(p.name)} (@${esc(p.code)})</option>`).join('');
    }

    $('#cashSaleForm').reset();
    $('#cashSaleForm').style.display = 'block';
    $('#cashSaleFoot').style.display = 'block';
    $('#cashSaleReceiptView').style.display = 'none';
    $('#csCity').value = 'Local / Presencial';
    const firstR = getSelectedCashRaffle();
    const defCombo = firstR && firstR.combos && (firstR.combos[1] || firstR.combos[0]);
    $('#csQtyInput').value = defCombo ? defCombo.qty : 1;
    renderCashSaleCombos();

    $('#cashSaleModal').classList.add('open');
    setTimeout(() => $('#csName')?.focus(), 100);
  }

  async function submitCashSale() {
    const form = $('#cashSaleForm');
    if (!form.reportValidity()) return;
    const r = getSelectedCashRaffle();
    if (!r) { toast('Selecciona una rifa activa.'); return; }

    const { qty, total } = calcCashSaleTotal();
    const recStr = String($('#csReceived').value || '').trim();
    const cashReceived = recStr !== '' ? Number(recStr) : total;
    if (cashReceived < total) {
      toast(`El efectivo recibido es menor al total a cobrar (${money(total)}).`);
      $('#csReceived').focus();
      return;
    }

    const btn = $('#csSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Registrando cobro y generando boletos...';
    try {
      const res = await window.ApiClient.request('admin', 'create_cash_sale', {
        method: 'POST',
        body: {
          raffle_id: Number(r.id),
          quantity: qty,
          customer_name: $('#csName').value.trim(),
          customer_phone: $('#csPhone').value.trim(),
          customer_city: $('#csCity').value.trim() || 'Local / Presencial',
          promoter_code: $('#csPromoter')?.value || '',
          cash_received: cashReceived,
          admin_note: $('#csNote').value.trim(),
        },
      });
      if (!res || !res.ok) {
        toast(res?.error || 'No se pudo registrar la venta en efectivo.');
        return;
      }

      const ord = res.order;
      const tks = res.tickets || [];
      const tkRows = res.ticket_rows || tks.map((n) => ({
        ticket_number: n,
        customer_name: ord.customer_name,
        customer_phone: ord.customer_phone,
        customer_city: ord.customer_city,
        order_code: ord.order_code,
        assigned_at: ord.created_at,
      }));
      const goldHits = res.golden_hits || [];
      const waClean = String(ord.customer_phone || '').replace(/\D+/g, '');
      const waTpl = state.settings.wa_template_approved || '¡Hola {nombre}! Tu compra ({codigo}) para "{rifa}" fue APROBADA. Tus boletos asignados al azar son: {boletos}. ¡Mucha suerte!';
      const waText = waTpl
        .replace(/\{nombre\}/g, ord.customer_name)
        .replace(/\{codigo\}/g, ord.order_code)
        .replace(/\{rifa\}/g, ord.raffle_title)
        .replace(/\{boletos\}/g, tks.map((t) => '#' + t).join(', '));

      const receiptMeta = {
        brandName: state.settings.brand_name || 'VP Te Premia',
        logoUrl: state.settings.logo_url || 'assets/images/vp-logo-clean.png',
        raffleTitle: ord.raffle_title,
        currency: state.settings.currency_symbol || 'RD$',
        whatsapp: state.settings.whatsapp_number || '',
        goldenHits: goldHits,
      };
      const receiptPreviewHtml = window.Pos80Printer
        ? window.Pos80Printer.renderCashReceiptPreviewHtml(ord, receiptMeta, { paperWidth: '80mm', cutMode: 'page_cut' })
        : '';

      $('#cashSaleForm').style.display = 'none';
      $('#cashSaleFoot').style.display = 'none';
      const recView = $('#cashSaleReceiptView');
      recView.style.display = 'block';
      recView.innerHTML = `
        <div class="cash-receipt-hero">
          <div style="width:52px;height:52px;border-radius:50%;background:rgba(22,163,74,.16);color:#16a34a;display:grid;place-items:center;margin:0 auto 8px;font-size:1.6rem;font-weight:900;">✓</div>
          <h3 style="margin:0 0 4px;">¡Cobro en Efectivo Registrado!</h3>
          <div style="font-size:0.82rem;color:var(--text-muted);margin-bottom:12px;">Código <strong>${esc(ord.order_code)}</strong> · Recibo listo para imprimir en tu POS 80mm.</div>

          ${goldHits.length ? goldHits.map((g) => `<div style="margin-bottom:12px;padding:10px 12px;border-radius:10px;background:#fef3c7;border:1.5px solid #f59e0b;color:#92400e;font-size:0.84rem;font-weight:800;">★ ¡BOLETO PREMIADO AL INSTANTE! #${esc(g.ticket_number)} ganó: ${esc(g.prize_label)}</div>`).join('') : ''}

          <div class="pos-paper-stage" style="margin-bottom:14px;text-align:left;">
            <div class="pos-paper-sheet">${receiptPreviewHtml}</div>
          </div>

          <div style="display:grid;gap:8px;">
            <button type="button" class="btn btn-primary btn-block" id="csBtnPrintAll">⚡ Imprimir Recibo Cliente + Boletos 1×1 (POS 80mm)</button>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <button type="button" class="btn btn-secondary btn-sm btn-block" id="csBtnPrintReceipt">🧾 Solo Recibo Cliente</button>
              <button type="button" class="btn btn-secondary btn-sm btn-block" id="csBtnPrintNow">🖨️ Solo Boletos (${tks.length})</button>
            </div>
            <a class="btn btn-secondary btn-block" href="https://wa.me/${waClean}?text=${encodeURIComponent(waText)}" target="_blank" rel="noopener">Enviar Boletos por WhatsApp</a>
            <button type="button" class="btn btn-ghost btn-block" id="csBtnAnother">+ Registrar Otra Venta en Efectivo</button>
          </div>
        </div>
      `;

      const confirmMarkAfterTickets = async () => {
        const okMark = await window.ThemeEngine.confirmDialog({
          title: '¿Marcar boletos de tómbola como impresos?',
          message: `¿Confirmas que los ${tks.length} boleto(s) de ${ord.order_code} salieron bien en la impresora POS 80mm para marcarlos como IMPRESOS?`,
          confirmText: 'Sí, marcar impresos',
          cancelText: 'Aún no',
          tone: 'primary',
        });
        if (okMark) {
          await window.ApiClient.request('admin', 'mark_tickets_printed', {
            method: 'POST',
            body: { order_id: Number(ord.id), printed: true },
          });
          toast(`✓ ${tks.length} boleto(s) marcados como impresos.`);
          await loadDashboard();
        }
      };

      $('#csBtnPrintAll').addEventListener('click', async () => {
        if (!window.Pos80Printer) return;
        await window.Pos80Printer.printCashReceiptAndTickets(ord, tkRows, receiptMeta, {
          paperWidth: '80mm',
          layout: 'standard',
          cutMode: 'page_cut',
        });
        await confirmMarkAfterTickets();
      });

      $('#csBtnPrintReceipt').addEventListener('click', async () => {
        if (!window.Pos80Printer) return;
        await window.Pos80Printer.printCashReceipt(ord, receiptMeta, {
          paperWidth: '80mm',
          cutMode: 'page_cut',
        });
        toast(`Recibo de cobro ${ord.order_code} enviado a POS 80mm.`);
      });

      $('#csBtnPrintNow').addEventListener('click', async () => {
        if (!window.Pos80Printer) return;
        await window.Pos80Printer.printTickets(tkRows, receiptMeta, {
          paperWidth: '80mm',
          layout: 'standard',
          cutMode: 'page_cut',
        });
        await confirmMarkAfterTickets();
      });

      $('#csBtnAnother').addEventListener('click', () => openCashSaleModal(ord.raffle_id));

      toast(`💵 Cobro ${money(ord.total_amount)} registrado (${tks.length} boletos emitidos).`);
      await loadDashboard();
    } finally {
      btn.disabled = false;
      btn.textContent = '💵 Cobrar y Emitir Boletos';
    }
  }

  /* ================= EVENTOS ================= */
  function bindGlobalEvents() {
    const togglePassBtn = $('#toggleLoginPass');
    if (togglePassBtn) {
      togglePassBtn.addEventListener('click', () => {
        const inp = $('#loginPass');
        if (!inp) return;
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        togglePassBtn.textContent = show ? '🙈' : '👁';
        togglePassBtn.title = show ? 'Ocultar contraseña' : 'Mostrar contraseña';
      });
    }

    $('#loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = $('#loginError');
      const btn = $('#loginSubmitBtn');
      if (errBox) errBox.style.display = 'none';
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Verificando credenciales...';
      }
      try {
        const res = await window.ApiClient.request('auth', 'login', {
          method: 'POST',
          body: { username: $('#loginUser').value.trim(), password: $('#loginPass').value },
        });
        if (!res || !res.ok) {
          const msg = res?.error || 'Credenciales incorrectas.';
          if (errBox) {
            errBox.textContent = msg;
            errBox.style.display = 'block';
          }
          toast(msg);
          $('#loginPass').value = '';
          $('#loginPass').focus();
          return;
        }
        $('#loginPass').value = '';
        showShell();
        await loadDashboard();
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Entrar al Panel';
        }
      }
    });

    $('#btnLogout').addEventListener('click', async () => {
      await window.ApiClient.request('auth', 'logout', { method: 'POST' });
      window.location.reload();
    });

    const openSidebar = () => {
      $('#adminSidebar').classList.add('open');
      $('#sidebarOverlay').classList.add('open');
    };
    const closeSidebar = () => {
      $('#adminSidebar').classList.remove('open');
      $('#sidebarOverlay').classList.remove('open');
    };
    $('#openSidebarBtn').addEventListener('click', openSidebar);
    if ($('#mobileDockMenuBtn')) {
      $('#mobileDockMenuBtn').addEventListener('click', openSidebar);
    }
    $('#sidebarOverlay').addEventListener('click', closeSidebar);

    const titles = {
      home: 'Inicio',
      orders: 'Pedidos y Pagos',
      cash: 'Caja Efectivo',
      settings: 'Configuración',
      raffles: 'Mis Rifas',
      analytics: 'Reportes',
      growth: 'Promotores y Premios',
      urn: 'Sorteo y Tómbola',
      banks: 'Cuentas Bancarias',
      winners: 'Ganadores',
    };

    const subtitles = {
      home: 'Resumen del día y accesos rápidos',
      orders: 'Aprueba transferencias, revisa comprobantes e imprime',
      cash: 'Ventas presenciales en local y cuadre diario',
      settings: 'Marca blanca, colores, tienda y seguridad',
      raffles: 'Rifas activas, finalizadas, combos y expedientes',
      analytics: 'Ventas por día, hora y rendimiento',
      growth: 'Promotores, comisiones y boletos premiados',
      urn: 'Urna digital en vivo y tómbola física POS 80mm',
      banks: 'Bancos y cuentas para transferencias',
      winners: 'Historial de ganadores y auditoría de sorteos',
    };

    const switchTab = (t) => {
      if (!$(`#tab-${t}`)) return;
      $$('.nav-item[data-tab], .mobile-dock-btn[data-tab]').forEach((x) => {
        x.classList.toggle('active', x.dataset.tab === t);
      });
      $$('.tab-panel').forEach((p) => p.classList.remove('active'));
      $(`#tab-${t}`).classList.add('active');
      $('#topbarTitle').textContent = titles[t] || '';
      if ($('#topbarSub')) $('#topbarSub').textContent = subtitles[t] || '';
      closeSidebar();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    $$('.nav-item[data-tab], .mobile-dock-btn[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    $$('[data-jump-tab]').forEach((card) => {
      card.addEventListener('click', () => switchTab(card.dataset.jumpTab));
    });

    if ($('#topbarNewRaffleBtn')) {
      $('#topbarNewRaffleBtn').addEventListener('click', () => openRaffleModal(0));
    }
    if ($('#qaNewRaffle')) {
      $('#qaNewRaffle').addEventListener('click', () => openRaffleModal(0));
    }

    ['#topbarCashSaleBtn', '#ordersCashSaleBtn', '#btnNewCashSale', '#mobileDockCashBtn', '#qaCashSale'].forEach((sel) => {
      const el = $(sel);
      if (el) el.addEventListener('click', () => openCashSaleModal(0));
    });

    if ($('#qaPendingOrders')) {
      $('#qaPendingOrders').addEventListener('click', () => {
        switchTab('orders');
        state.orderFilter = 'pending';
        $$('#orderStatusFilters .filter-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.ostatus === 'pending');
        });
        renderOrders();
      });
    }

    const openBestPosPrint = () => {
      const rid = Number(state.kpis?.unprinted_raffle_id || 0)
        || (state.raffles.find((r) => r.status === 'active')?.id)
        || (state.raffles[0] && state.raffles[0].id);
      if (rid) openPosPrintModal(rid, false);
      else toast('Crea primero una rifa para imprimir boletos.');
    };

    if ($('#btnBannerPrintNow')) {
      $('#btnBannerPrintNow').addEventListener('click', openBestPosPrint);
    }
    if ($('#qaPrintPos')) {
      $('#qaPrintPos').addEventListener('click', openBestPosPrint);
    }
    if ($('#btnBannerViewUnprinted')) {
      $('#btnBannerViewUnprinted').addEventListener('click', () => {
        switchTab('orders');
        state.orderFilter = 'unprinted';
        $$('#orderStatusFilters .filter-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.ostatus === 'unprinted');
        });
        renderOrders();
      });
    }
    if ($('#btnExportCashCsv')) {
      $('#btnExportCashCsv').addEventListener('click', exportCashCsv);
    }
    if ($('#cashRaffleFilter')) {
      $('#cashRaffleFilter').addEventListener('change', (e) => {
        state.cashRaffleFilter = e.target.value || 'all';
        renderCashOrdersList();
      });
    }
    if ($('#cashSearchInput')) {
      $('#cashSearchInput').addEventListener('input', (e) => {
        state.cashSearch = e.target.value || '';
        renderCashOrdersList();
      });
    }
    if ($('#csRaffle')) {
      $('#csRaffle').addEventListener('change', renderCashSaleCombos);
    }
    if ($('#csQtyMinus')) {
      $('#csQtyMinus').addEventListener('click', () => {
        $('#csQtyInput').value = Math.max(1, Number($('#csQtyInput').value || 1) - 1);
        updateCashCalculator();
      });
    }
    if ($('#csQtyPlus')) {
      $('#csQtyPlus').addEventListener('click', () => {
        $('#csQtyInput').value = Number($('#csQtyInput').value || 1) + 1;
        updateCashCalculator();
      });
    }
    if ($('#csQtyInput')) {
      $('#csQtyInput').addEventListener('input', updateCashCalculator);
    }
    if ($('#csReceived')) {
      $('#csReceived').addEventListener('input', updateCashCalculator);
    }
    $$('#csQuickBills [data-cash-bill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.cashBill;
        if (val === 'exact') {
          $('#csReceived').value = calcCashSaleTotal().total;
        } else {
          $('#csReceived').value = Number(val);
        }
        updateCashCalculator();
      });
    });
    if ($('#csSubmitBtn')) {
      $('#csSubmitBtn').addEventListener('click', submitCashSale);
    }

    if ($('#orderSearchInput')) {
      $('#orderSearchInput').addEventListener('input', (e) => {
        state.orderSearch = e.target.value || '';
        renderOrders();
      });
    }

    $$('#settingsSubTabs .filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = btn.dataset.subtab;
        $$('#settingsSubTabs .filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        $$('[data-settings-pane]').forEach((pane) => {
          pane.style.display = (sub === 'all' || pane.dataset.settingsPane === sub) ? 'block' : 'none';
        });
      });
    });

    $$('#orderStatusFilters .filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.orderFilter = btn.dataset.ostatus;
        $$('#orderStatusFilters .filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderOrders();
      });
    });

    $$('#raffleStatusFilters .filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentRaffleFilter = btn.dataset.rstatus;
        $$('#raffleStatusFilters .filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderRaffles();
      });
    });

    $('#toggleCustomColors').addEventListener('change', (e) => {
      const on = e.target.checked;
      $('#inputUseCustomColors').value = on ? '1' : '0';
      $('#customColorsWrap').style.display = on ? 'block' : 'none';
      previewBrandingLive();
    });

    ['#cpPrimary', '#cpSecondary', '#cpAccent', '#cpBg', '#cpSurface', '#cpText', '#setBrandName'].forEach((id) => {
      $(id).addEventListener('input', previewBrandingLive);
    });

    const bindLogoPreview = (inputId, imgId) => {
      $(inputId).addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = () => {
          $(imgId).src = r.result;
          $(imgId).style.display = 'block';
        };
        r.readAsDataURL(f);
      });
    };
    bindLogoPreview('#fileLogoLight', '#prevLogoLight');
    bindLogoPreview('#fileLogoDark', '#prevLogoDark');
    bindLogoPreview('#fileFavicon', '#prevFavicon');

    $('#btnClearLogoLight').addEventListener('click', async () => {
      const fd = new FormData();
      fd.append('clear_logo', '1');
      await window.ApiClient.request('admin', 'save_settings', { method: 'POST', body: fd });
      toast('Logo claro eliminado.');
      await loadDashboard();
    });
    $('#btnClearLogoDark').addEventListener('click', async () => {
      const fd = new FormData();
      fd.append('clear_logo_dark', '1');
      await window.ApiClient.request('admin', 'save_settings', { method: 'POST', body: fd });
      toast('Logo oscuro eliminado.');
      await loadDashboard();
    });
    $('#btnClearFavicon').addEventListener('click', async () => {
      const fd = new FormData();
      fd.append('clear_favicon', '1');
      await window.ApiClient.request('admin', 'save_settings', { method: 'POST', body: fd });
      toast('Favicon restablecido.');
      await loadDashboard();
    });

    // Guardar Marca Blanca y Estilos
    $('#brandingForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      fd.set('use_custom_colors', $('#toggleCustomColors').checked ? '1' : '0');
      const res = await window.ApiClient.request('admin', 'save_settings', { method: 'POST', body: fd });
      if (!res || !res.ok) {
        toast(res?.error || 'Error al guardar.');
        return;
      }
      state.settings = res.settings;
      window.ThemeEngine.apply(state.settings);
      toast('¡Marca blanca y estilo guardados!');
      renderBrandingForm();
      renderControlPanel();
    });

    // Guardar Panel de Control (Configuraciones del sistema)
    $('#systemConfigForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      if ($('#cfgBlockDupReceipts')) fd.set('block_duplicate_receipts', $('#cfgBlockDupReceipts').checked ? '1' : '0');
      fd.set('maintenance_mode', $('#cfgMaintenance').checked ? '1' : '0');
      fd.set('show_top_countdown', $('#cfgShowTopCd').checked ? '1' : '0');
      fd.set('show_lucky_stubs', $('#cfgShowStubs').checked ? '1' : '0');
      fd.set('show_ticker', $('#cfgShowTicker').checked ? '1' : '0');
      fd.set('show_how_it_works', $('#cfgShowHow').checked ? '1' : '0');
      fd.set('show_winners_section', $('#cfgShowWinners').checked ? '1' : '0');
      if ($('#cfgShowTopBuyers')) fd.set('show_top_buyers', $('#cfgShowTopBuyers').checked ? '1' : '0');
      fd.set('show_whatsapp_fab', $('#cfgShowWaFab').checked ? '1' : '0');

      const res = await window.ApiClient.request('admin', 'save_settings', { method: 'POST', body: fd });
      if (!res || !res.ok) {
        toast(res?.error || 'Error al guardar configuraciones.');
        return;
      }
      state.settings = res.settings;
      window.ThemeEngine.apply(state.settings);
      toast('¡Configuraciones del sistema guardadas!');
      renderControlPanel();
    });

    // Cambiar contraseña administrador
    $('#changePasswordForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const cur = $('#pwdCurrent').value;
      const next = $('#pwdNew').value;
      const conf = $('#pwdConfirm').value;
      if (next !== conf) {
        toast('Las nuevas contraseñas no coinciden.');
        return;
      }
      const res = await window.ApiClient.request('auth', 'change_password', {
        method: 'POST',
        body: { current_password: cur, new_password: next },
      });
      if (!res || !res.ok) {
        toast(res?.error || 'No se pudo actualizar la contraseña.');
        return;
      }
      e.target.reset();
      toast(res.message || 'Contraseña actualizada correctamente.');
    });

    // Exportar boletos aprobados a CSV
    $('#btnExportCsv').addEventListener('click', async () => {
      const rid = Number($('#exportRaffleSelect').value || 0);
      if (window.ApiClient.getMode() === 'php') {
        window.location.href = `api/admin.php?action=export_tickets_csv&raffle_id=${rid}`;
        return;
      }
      const res = await window.ApiClient.request('admin', 'export_tickets_rows', { body: { raffle_id: rid } });
      if (!res || !res.ok) { toast('Error al exportar CSV.'); return; }
      const header = ['Rifa', 'Boleto', 'Pedido', 'Participante', 'WhatsApp', 'Ciudad', 'Banco', 'Total Pedido', 'Fecha Asignacion'];
      const csvSafe = (v) => {
        const s = String(v ?? '');
        const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
        return `"${safe.replace(/"/g, '""')}"`;
      };
      const csvLines = [header, ...(res.rows || [])].map((cols) => cols.map(csvSafe).join(','));
      const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `boletos_aprobados_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast('CSV descargado.');
    });

    // Exportar / Importar perfil Marca Blanca (JSON)
    $('#btnExportConfigJson').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state.settings, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `perfil_marca_${(state.settings.brand_name || 'sorteos').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('Perfil Marca Blanca exportado en JSON.');
    });

    $('#importConfigJsonFile').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object') throw new Error('Archivo JSON inválido.');
        const res = await window.ApiClient.request('admin', 'save_settings', { method: 'POST', body: parsed });
        if (!res || !res.ok) throw new Error(res?.error || 'Error al importar.');
        state.settings = res.settings;
        window.ThemeEngine.apply(state.settings);
        renderBrandingForm();
        renderControlPanel();
        toast('¡Perfil Marca Blanca importado y aplicado!');
      } catch (err) {
        toast('Error al importar JSON: ' + err.message);
      }
      e.target.value = '';
    });

    // Respaldo Completo de Base de Datos en 1 Clic + Restauración con verificación SHA-256
    if ($('#btnBackupDb')) {
      $('#btnBackupDb').addEventListener('click', async () => {
        const btn = $('#btnBackupDb');
        btn.disabled = true;
        btn.textContent = 'Generando respaldo SHA-256...';
        try {
          if (window.ApiClient.getMode() === 'php') {
            window.location.href = 'api/admin.php?action=backup_database&download=1';
            toast('✓ Descargando respaldo completo de la base de datos.');
            return;
          }
          const res = await window.ApiClient.request('admin', 'backup_database');
          if (!res || !res.ok || !res.backup) {
            toast(res?.error || 'No se pudo generar el respaldo.');
            return;
          }
          const blob = new Blob([JSON.stringify(res.backup, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '');
          a.href = url;
          a.download = `respaldo_sorteos_pro_${stamp}.json`;
          a.click();
          URL.revokeObjectURL(url);
          toast('✓ Respaldo completo descargado con firma SHA-256.');
        } finally {
          btn.disabled = false;
          btn.textContent = 'Descargar Respaldo Completo (.json)';
        }
      });
    }

    if ($('#restoreDbFile')) {
      $('#restoreDbFile').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          const parsed = JSON.parse(text);
          if (!parsed || parsed.format !== 'sorteos-pro-backup-v1' || !parsed.tables) {
            toast('Archivo inválido: debe ser un respaldo completo de Sorteos Pro (.json).');
            e.target.value = '';
            return;
          }
          const c = parsed.counts || {};
          const summaryTxt = `Rifas: ${c.raffles ?? (parsed.tables.raffles || []).length}, Pedidos: ${c.orders ?? (parsed.tables.orders || []).length}, Boletos: ${c.tickets ?? (parsed.tables.tickets || []).length}.`;
          const ok = await window.ThemeEngine.confirmDialog({
            title: '¿Restaurar base de datos completa?',
            message: `Se reemplazarán los datos actuales con este respaldo (${summaryTxt}) verificado con SHA-256. Tu usuario administrador se mantendrá intacto.`,
            confirmText: 'Sí, restaurar respaldo',
            tone: 'danger',
          });
          if (!ok) {
            e.target.value = '';
            return;
          }
          const res = await window.ApiClient.request('admin', 'restore_database', {
            method: 'POST',
            body: { backup: parsed },
          });
          if (!res || !res.ok) {
            toast(res?.error || 'No se pudo restaurar el respaldo.');
            return;
          }
          toast('✓ ¡Base de datos restaurada correctamente!');
          await loadDashboard();
        } catch (err) {
          toast('Error al leer el archivo de respaldo: ' + err.message);
        } finally {
          e.target.value = '';
        }
      });
    }

    // Filtros interactivos de Analíticas de Ventas
    $$('#anDaysFilters [data-andays]').forEach((btn) => {
      btn.addEventListener('click', () => {
        analyticsState.days = Number(btn.dataset.andays || 0);
        $$('#anDaysFilters [data-andays]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        loadSalesAnalytics();
      });
    });

    $$('#anMetricToggle [data-anmetric]').forEach((btn) => {
      btn.addEventListener('click', () => {
        analyticsState.metric = btn.dataset.anmetric === 'tickets' ? 'tickets' : 'revenue';
        $$('#anMetricToggle [data-anmetric]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderSalesAnalytics();
      });
    });

    if ($('#anRaffleSelect')) {
      $('#anRaffleSelect').addEventListener('change', (e) => {
        analyticsState.raffleId = Number(e.target.value || 0);
        loadSalesAnalytics();
      });
    }

    // Selección de Urna en tab Urna
    $$('#urnModesGrid .urn-mode-card').forEach((card) => {
      card.addEventListener('click', () => {
        state.selectedUrnMode = card.dataset.urnMode;
        $$('#urnModesGrid .urn-mode-card').forEach((c) => c.classList.remove('selected'));
        card.classList.add('selected');
      });
    });

    $('#btnSaveUrnPrefs').addEventListener('click', async () => {
      const fd = new FormData();
      fd.append('default_urn_mode', state.selectedUrnMode);
      fd.append('urn_sound_enabled', $('#urnSoundToggle').checked ? '1' : '0');
      fd.append('urn_exclude_repeat_winners', $('#urnNoRepeatToggle').checked ? '1' : '0');
      const res = await window.ApiClient.request('admin', 'save_settings', { method: 'POST', body: fd });
      if (res && res.ok) {
        state.settings = res.settings;
        toast('Preferencias de urna guardadas.');
      }
    });

    // Modales Rifas / Bancos / Ganadores
    $('#btnNewRaffle').addEventListener('click', () => openRaffleModal(0));
    $('#btnAddComboRow').addEventListener('click', () => addComboEditorRow());
    if ($('#btnResetCombos')) {
      $('#btnResetCombos').addEventListener('click', () => {
        renderComboEditor(null);
        toast('Combos sugeridos restaurados.');
      });
    }

    // Navegación de pasos en modal de Rifa
    $$('#rfStepsBar .rf-step-btn').forEach((btn) => {
      btn.addEventListener('click', () => setRaffleStep(btn.dataset.rfstep));
    });
    if ($('#rfPrevStepBtn')) {
      $('#rfPrevStepBtn').addEventListener('click', () => {
        const idx = RF_STEP_ORDER.indexOf(currentRaffleStep);
        if (idx > 0) setRaffleStep(RF_STEP_ORDER[idx - 1]);
      });
    }
    if ($('#rfNextStepBtn')) {
      $('#rfNextStepBtn').addEventListener('click', () => {
        const idx = RF_STEP_ORDER.indexOf(currentRaffleStep);
        if (idx < RF_STEP_ORDER.length - 1) setRaffleStep(RF_STEP_ORDER[idx + 1]);
      });
    }

    // Vista previa de foto del premio y galería rápida
    if ($('#rfImageFile')) {
      $('#rfImageFile').addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          if ($('#rfImgPreview')) $('#rfImgPreview').src = reader.result;
          syncRafflePresetChips('');
        };
        reader.readAsDataURL(f);
      });
    }
    $$('#rfPhotoPresets .rf-preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const url = btn.dataset.presetImg;
        $('#rfImageUrl').value = url;
        if ($('#rfImgPreview')) $('#rfImgPreview').src = url;
        if ($('#rfImageFile')) $('#rfImageFile').value = '';
        syncRafflePresetChips(url);
      });
    });

    // Chips rápidos de precio y total de boletos + auto-dígitos + cálculo en vivo
    $$('[data-set-price]').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('#rfPrice').value = btn.dataset.setPrice;
        updateRaffleLiveSummary();
      });
    });
    $$('[data-set-total]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const total = Number(btn.dataset.setTotal);
        $('#rfTotal').value = total;
        $('#rfDigits').value = Math.max(2, Math.min(6, String(total).length));
        updateRaffleLiveSummary();
      });
    });
    $$('[data-set-min]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if ($('#rfMinTickets')) $('#rfMinTickets').value = btn.dataset.setMin;
        updateRaffleLiveSummary();
      });
    });
    ['#rfPrice', '#rfTotal', '#rfDigits', '#rfMinTickets'].forEach((id) => {
      if ($(id)) {
        $(id).addEventListener('input', () => {
          if (id === '#rfTotal') {
            const t = Number($('#rfTotal').value || 0);
            if (t >= 10) $('#rfDigits').value = Math.max(2, Math.min(6, String(t).length));
          }
          updateRaffleLiveSummary();
        });
      }
    });

    // Selector visual de Urna dentro del formulario de Rifa
    $$('#rfUrnPicker .rf-urn-option').forEach((btn) => {
      btn.addEventListener('click', () => syncRaffleUrnCards(btn.dataset.pickUrn));
    });

    if ($('#btnAddPrizePlace')) {
      $('#btnAddPrizePlace').addEventListener('click', () => {
        appendPrizePlaceRow('');
        const last = $('#prizesEditorList')?.querySelector('.prize-place-row:last-child input');
        if (last) last.focus();
      });
    }

    $('#saveRaffleBtn').addEventListener('click', async () => {
      const form = $('#raffleForm');
      if (!$('#rfTitle').value.trim()) {
        setRaffleStep('prize');
        $('#rfTitle').focus();
        toast('Escribe el título del premio antes de guardar.');
        return;
      }
      if (Number($('#rfPrice').value || 0) <= 0) {
        setRaffleStep('tickets');
        $('#rfPrice').focus();
        toast('Indica un precio por boleto mayor a 0.');
        return;
      }
      const totalVal = Number($('#rfTotal').value || 0);
      if (totalVal < 10) {
        setRaffleStep('tickets');
        $('#rfTotal').focus();
        toast('El total de boletos debe ser al menos 10.');
        return;
      }
      const minVal = Number($('#rfMinTickets')?.value || 1);
      if (!Number.isFinite(minVal) || minVal < 1 || minVal > totalVal) {
        setRaffleStep('tickets');
        $('#rfMinTickets')?.focus();
        toast(`La compra mínima debe estar entre 1 y ${totalVal} boletos.`);
        return;
      }

      if ($('#rfDatePicker') && $('#rfDatePicker').value) {
        $('#rfDate').value = $('#rfDatePicker').value.replace('T', ' ');
      }
      const prizesArr = collectPrizesArray();
      if ($('#rfPrizes')) $('#rfPrizes').value = prizesArr.length;
      if ($('#rfPrizesJson')) $('#rfPrizesJson').value = JSON.stringify(prizesArr);
      $('#rfCombosJson').value = collectCombosJson();
      const fd = new FormData(form);
      if (!$('#rfFeatured').checked) fd.delete('is_featured');
      const res = await window.ApiClient.request('admin', 'save_raffle', { method: 'POST', body: fd });
      if (!res || !res.ok) { toast(res?.error || 'Error al guardar rifa.'); return; }
      $('#raffleModal').classList.remove('open');
      toast('¡Rifa guardada correctamente!');
      await loadDashboard();
    });

    if ($('#btnDeleteRaffleInModal')) {
      $('#btnDeleteRaffleInModal').addEventListener('click', async () => {
        const rid = Number($('#rfId').value || 0);
        if (!rid) return;
        const target = state.raffles.find((x) => Number(x.id) === rid);
        const ok = await window.ThemeEngine.confirmDialog({
          title: '¿Eliminar esta rifa?',
          message: `Se eliminará "${target ? target.title : 'esta rifa'}" junto con todos sus pedidos, boletos e historial. Esta acción no se puede deshacer.`,
          confirmText: 'Sí, eliminar rifa',
          tone: 'danger',
        });
        if (!ok) return;
        const res = await window.ApiClient.request('admin', 'delete_raffle', { method: 'POST', body: { id: rid } });
        if (!res || !res.ok) {
          toast(res?.error || 'No se pudo eliminar la rifa.');
          return;
        }
        $('#raffleModal').classList.remove('open');
        toast('Rifa eliminada.');
        await loadDashboard();
      });
    }

    // Modal Activar Sorteo Anticipado y Cuenta Regresiva
    $$('#edQuickChips [data-ed-mins]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mins = Number(btn.dataset.edMins || 0);
        $$('#edQuickChips .quick-chip').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (mins <= 0) {
          $('#edDatePicker').value = '';
        } else {
          $('#edDatePicker').value = toLocalDatetimeInput(new Date(Date.now() + mins * 60000));
        }
      });
    });

    if ($('#edDatePicker')) {
      $('#edDatePicker').addEventListener('input', () => {
        $$('#edQuickChips .quick-chip').forEach((b) => b.classList.remove('active'));
      });
    }

    if ($('#btnSaveEarlyDraw')) {
      $('#btnSaveEarlyDraw').addEventListener('click', async () => {
        const rid = Number($('#edRaffleId').value || 0);
        if (!rid) return;
        const rawLocal = ($('#edDatePicker').value || '').trim();
        let isoTarget = '';
        let publicDrawDate = '';

        if (rawLocal) {
          const parsed = new Date(rawLocal);
          if (Number.isNaN(parsed.getTime())) {
            toast('Fecha y hora inválidas para la cuenta regresiva.');
            return;
          }
          isoTarget = parsed.toISOString();
          if ($('#edSyncPublic')?.checked) {
            publicDrawDate = formatLocalDrawDate(parsed);
          }
        }

        const btn = $('#btnSaveEarlyDraw');
        btn.disabled = true;
        const res = await window.ApiClient.request('admin', 'configure_early_draw', {
          method: 'POST',
          body: {
            id: rid,
            enabled: true,
            early_draw_at: isoTarget,
            public_draw_date: publicDrawDate,
          },
        });
        btn.disabled = false;
        if (!res || !res.ok) {
          toast(res?.error || 'No se pudo activar el sorteo anticipado.');
          return;
        }
        $('#earlyDrawModal').classList.remove('open');
        toast(isoTarget ? '⏳ Cuenta regresiva de sorteo anticipado activada.' : '⚡ Sorteo anticipado habilitado de inmediato.');
        await loadDashboard();
        if (currentDossier && $('#raffleDossierModal')?.classList.contains('open') && Number(currentDossier.raffle.id) === rid) {
          await openRaffleDossier(rid, true);
        }
      });
    }

    if ($('#btnDisableEarlyDraw')) {
      $('#btnDisableEarlyDraw').addEventListener('click', async () => {
        const rid = Number($('#edRaffleId').value || 0);
        if (!rid) return;
        const ok = await window.ThemeEngine.confirmDialog({
          title: '¿Bloquear sorteo nuevamente?',
          message: 'Se cancelará la cuenta regresiva y el botón de sortear volverá a requerir el 100% de boletos vendidos.',
          confirmText: 'Sí, bloquear',
          tone: 'warning',
        });
        if (!ok) return;
        const res = await window.ApiClient.request('admin', 'configure_early_draw', {
          method: 'POST',
          body: { id: rid, enabled: false, early_draw_at: '' },
        });
        if (!res || !res.ok) {
          toast(res?.error || 'No se pudo actualizar el estado del sorteo.');
          return;
        }
        $('#earlyDrawModal').classList.remove('open');
        toast('Sorteo bloqueado hasta completar el 100%.');
        await loadDashboard();
        if (currentDossier && $('#raffleDossierModal')?.classList.contains('open') && Number(currentDossier.raffle.id) === rid) {
          await openRaffleDossier(rid, true);
        }
      });
    }

    $('#btnNewBank').addEventListener('click', () => {
      $('#bankForm').reset();
      $('#bkId').value = 0;
      if ($('#bkLogoUrl')) $('#bkLogoUrl').value = '';
      if ($('#bkLogoPreview')) {
        $('#bkLogoPreview').removeAttribute('src');
        $('#bkLogoPreview').style.display = 'none';
      }
      if ($('#bkClearLogo')) $('#bkClearLogo').style.display = 'none';
      $('#bankModal').classList.add('open');
    });
    if ($('#bkLogoFile')) {
      $('#bkLogoFile').addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = () => {
          if ($('#bkLogoPreview')) {
            $('#bkLogoPreview').src = r.result;
            $('#bkLogoPreview').style.display = 'block';
          }
          if ($('#bkClearLogo')) $('#bkClearLogo').style.display = 'inline-flex';
        };
        r.readAsDataURL(f);
      });
    }
    if ($('#bkClearLogo')) {
      $('#bkClearLogo').addEventListener('click', () => {
        if ($('#bkLogoUrl')) $('#bkLogoUrl').value = '';
        if ($('#bkLogoFile')) $('#bkLogoFile').value = '';
        if ($('#bkLogoPreview')) {
          $('#bkLogoPreview').removeAttribute('src');
          $('#bkLogoPreview').style.display = 'none';
        }
        $('#bkClearLogo').style.display = 'none';
      });
    }
    $('#saveBankBtn').addEventListener('click', async () => {
      const form = $('#bankForm');
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      const res = await window.ApiClient.request('admin', 'save_bank', {
        method: 'POST',
        body: fd,
      });
      if (!res || !res.ok) { toast(res?.error || 'Error al guardar banco.'); return; }
      $('#bankModal').classList.remove('open');
      toast('Cuenta bancaria guardada.');
      await loadDashboard();
    });

    $('#btnNewWinner').addEventListener('click', () => {
      $('#winnerForm').reset();
      $('#winnerModal').classList.add('open');
    });
    $('#saveWinnerBtn').addEventListener('click', async () => {
      const form = $('#winnerForm');
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      const res = await window.ApiClient.request('admin', 'save_winner', { method: 'POST', body: fd });
      if (!res || !res.ok) { toast(res?.error || 'Error al publicar ganador.'); return; }
      $('#winnerModal').classList.remove('open');
      toast('Ganador publicado en la galería.');
      await loadDashboard();
    });

    // Modales Promotores y Boletos Premiados Ocultos
    if ($('#btnNewPromoter')) {
      $('#btnNewPromoter').addEventListener('click', () => {
        $('#promoterForm').reset();
        $('#prId').value = 0;
        $('#prVal').value = 10;
        if ($('#prPin')) $('#prPin').value = '';
        $('#promoterModal').classList.add('open');
      });
    }
    if ($('#savePromoterBtn')) {
      $('#savePromoterBtn').addEventListener('click', async () => {
        const res = await window.ApiClient.request('admin', 'save_promoter', {
          method: 'POST',
          body: {
            id: Number($('#prId').value),
            name: $('#prName').value,
            code: $('#prCode').value,
            phone: $('#prPhone').value,
            commission_type: $('#prType').value,
            commission_value: Number($('#prVal').value || 0),
            access_pin: $('#prPin') ? $('#prPin').value.trim() : '',
          },
        });
        if (!res || !res.ok) { toast(res?.error || 'Error al guardar promotor.'); return; }
        $('#promoterModal').classList.remove('open');
        toast(res.access_pin ? `Promotor guardado · PIN: ${res.access_pin}` : 'Promotor guardado.');
        await loadDashboard();
      });
    }

    if ($('#btnNewGolden')) {
      $('#btnNewGolden').addEventListener('click', () => {
        $('#goldenForm').reset();
        const sel = $('#gdRaffle');
        if (sel) {
          sel.innerHTML = state.raffles.map((r) => `<option value="${r.id}">${esc(r.title)} (1-${r.total_tickets})</option>`).join('');
        }
        $('#goldenModal').classList.add('open');
      });
    }
    if ($('#saveGoldenBtn')) {
      $('#saveGoldenBtn').addEventListener('click', async () => {
        const res = await window.ApiClient.request('admin', 'save_golden_ticket', {
          method: 'POST',
          body: {
            raffle_id: Number($('#gdRaffle').value),
            ticket_number: $('#gdNumber').value,
            prize_label: $('#gdPrize').value,
          },
        });
        if (!res || !res.ok) { toast(res?.error || 'Error al ocultar boleto premiado.'); return; }
        $('#goldenModal').classList.remove('open');
        toast(`Boleto premiado #${res.ticket_number} ocultado en la rifa.`);
        await loadDashboard();
      });
    }

    $$('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => $(`#${btn.dataset.close}`).classList.remove('open'));
    });
    $$('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => { if (e.target === bg) bg.classList.remove('open'); });
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
