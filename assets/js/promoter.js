(function () {
  const $ = (sel, root = document) => root.querySelector(sel);

  let currentSettings = {};
  let currentPromoter = null;
  let currentDashboard = null;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function money(val) {
    const sym = (currentSettings && currentSettings.currency_symbol) || 'RD$';
    return `${sym}${Number(val || 0).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function showToast(msg, type = 'info') {
    const stack = $('#toastStack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  function buildRefUrl(code, raffleId) {
    const u = new URL('index.html', window.location.href);
    u.search = '';
    u.hash = '';
    if (window.ApiClient.getMode() === 'demo') u.searchParams.set('demo', '1');
    u.searchParams.set('ref', code);
    if (raffleId) u.searchParams.set('rifa', String(raffleId));
    return u.toString();
  }

  function drawQrOnCanvas(canvas, text, darkColor = '#0b0d11', lightColor = '#ffffff') {
    if (!canvas || !window.TicketPass || !window.TicketPass.encodeQR) return;
    const ctx = canvas.getContext('2d');
    const mat = window.TicketPass.encodeQR(text);
    const sz = mat.length;
    const pad = 2;
    const total = sz + pad * 2;
    const cell = Math.floor(canvas.width / total);
    const offset = Math.floor((canvas.width - cell * total) / 2);

    ctx.fillStyle = lightColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = darkColor;
    for (let r = 0; r < sz; r++) {
      for (let c = 0; c < sz; c++) {
        if (mat[r][c] === 1) {
          ctx.fillRect(offset + (c + pad) * cell, offset + (r + pad) * cell, cell, cell);
        }
      }
    }
  }

  async function downloadPromoterQrCard() {
    if (!currentPromoter) return;
    const refUrl = buildRefUrl(currentPromoter.code);
    const brandName = (currentSettings && currentSettings.brand_name) || 'SORTEOS PRO';
    const styles = getComputedStyle(document.documentElement);
    const bg = styles.getPropertyValue('--bg').trim() || '#06080d';
    const surface = styles.getPropertyValue('--surface').trim() || '#0e131e';
    const primary = styles.getPropertyValue('--primary').trim() || '#f5b82e';
    const accent = styles.getPropertyValue('--accent').trim() || '#00e5a0';
    const textCol = styles.getPropertyValue('--text').trim() || '#f8fafc';

    const W = 1080;
    const H = 1350;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Fondo degradado elegante
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, bg);
    grad.addColorStop(1, surface);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Resplandores sutiles
    const glow1 = ctx.createRadialGradient(W * 0.85, H * 0.12, 20, W * 0.85, H * 0.12, 420);
    glow1.addColorStop(0, primary + '33');
    glow1.addColorStop(1, 'transparent');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, W, H);

    const glow2 = ctx.createRadialGradient(W * 0.15, H * 0.88, 20, W * 0.15, H * 0.88, 420);
    glow2.addColorStop(0, accent + '28');
    glow2.addColorStop(1, 'transparent');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);

    // Marco interior
    ctx.strokeStyle = primary;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(48, 48, W - 96, H - 96, 40);
    ctx.stroke();

    // Encabezado marca
    ctx.fillStyle = primary;
    ctx.font = '800 44px "Orbitron", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(brandName.toUpperCase().slice(0, 26), W / 2, 148);

    ctx.fillStyle = accent;
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillText('PROMOTOR OFICIAL AUTORIZADO', W / 2, 198);

    // Nombre del promotor
    ctx.fillStyle = textCol;
    ctx.font = '700 48px "Space Grotesk", sans-serif';
    ctx.fillText(String(currentPromoter.name || '').slice(0, 28), W / 2, 285);

    ctx.fillStyle = primary;
    ctx.font = '700 30px "JetBrains Mono", monospace';
    ctx.fillText(`@${currentPromoter.code}`, W / 2, 336);

    // Tarjeta blanca con QR real
    const qrBoxSize = 580;
    const qrBoxX = (W - qrBoxSize) / 2;
    const qrBoxY = 390;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 36);
    ctx.fill();

    if (window.TicketPass && window.TicketPass.encodeQR) {
      const mat = window.TicketPass.encodeQR(refUrl);
      const sz = mat.length;
      const qrInner = qrBoxSize - 80;
      const cell = Math.floor(qrInner / sz);
      const startX = qrBoxX + Math.floor((qrBoxSize - cell * sz) / 2);
      const startY = qrBoxY + Math.floor((qrBoxSize - cell * sz) / 2);
      ctx.fillStyle = '#0b0d11';
      for (let r = 0; r < sz; r++) {
        for (let c = 0; c < sz; c++) {
          if (mat[r][c] === 1) {
            ctx.fillRect(startX + c * cell, startY + r * cell, cell, cell);
          }
        }
      }
    }

    // Call to action inferior
    ctx.fillStyle = textCol;
    ctx.font = '800 38px "Space Grotesk", sans-serif';
    ctx.fillText('ESCANEA PARA COMPRAR TUS BOLETOS', W / 2, 1068);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 24px "Space Grotesk", sans-serif';
    ctx.fillText('Asignación aleatoria inmediata · Sorteo en vivo con urna digital', W / 2, 1118);

    // URL limpia en cápsula
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.roundRect(96, 1164, W - 192, 68, 999);
    ctx.fill();

    ctx.fillStyle = primary;
    ctx.font = '700 22px "JetBrains Mono", monospace';
    const shortUrl = refUrl.length > 54 ? refUrl.slice(0, 51) + '...' : refUrl;
    ctx.fillText(shortUrl, W / 2, 1206);

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `tarjeta-qr-promotor-${currentPromoter.code}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast('Tarjeta QR descargada lista para publicar.', 'success');
  }

  function showLoginView(prefillCode) {
    $('#promLoginScreen').style.display = 'grid';
    $('#promDashboard').style.display = 'none';
    $('#promLogoutBtn').style.display = 'none';
    if (prefillCode && !$('#plCode').value) {
      $('#plCode').value = prefillCode;
    }
    const hint = $('#plDemoHint');
    if (hint) {
      hint.style.display = window.ApiClient.getMode() === 'demo' ? 'flex' : 'none';
    }
  }

  function renderDashboard(data) {
    currentDashboard = data;
    currentSettings = data.settings || currentSettings;
    currentPromoter = data.promoter;
    ThemeEngine.apply(currentSettings);
    document.title = `Portal Promotor · ${currentPromoter.name} — ${currentSettings.brand_name || 'Sorteos Pro'}`;

    $('#promLoginScreen').style.display = 'none';
    $('#promDashboard').style.display = 'grid';
    $('#promLogoutBtn').style.display = 'inline-flex';

    const rateLabel = currentPromoter.commission_type === 'fixed'
      ? `${money(currentPromoter.commission_value)} por boleto`
      : `${currentPromoter.commission_value}% por venta`;

    $('#promCodeBadge').textContent = `@${currentPromoter.code}`;
    $('#promRateBadge').textContent = rateLabel;
    $('#promGreetingTitle').textContent = `Hola, ${currentPromoter.name}`;

    const k = data.kpis || {};
    $('#kpiCommEarned').textContent = money(k.commission_earned);
    $('#kpiApprovedMeta').textContent = `${k.approved_orders || 0} pedidos aprobados`;
    $('#kpiCommPending').textContent = money(k.commission_pending);
    $('#kpiPendingMeta').textContent = `${k.pending_orders || 0} por validar (${k.tickets_pending || 0} boletos)`;
    $('#kpiTicketsSold').textContent = String(k.tickets_sold || 0);
    $('#kpiSalesTotal').textContent = money(k.sales_total);

    // Enlace + QR
    const refUrl = buildRefUrl(currentPromoter.code);
    $('#promRefUrlInput').value = refUrl;
    const waText = `¡Participa en los sorteos oficiales de ${currentSettings.brand_name || 'nuestra marca'}! Compra tus boletos desde mi enlace autorizado: ${refUrl}`;
    $('#btnShareWa').href = `https://wa.me/?text=${encodeURIComponent(waText)}`;
    $('#promQrCaption').textContent = `@${currentPromoter.code.toUpperCase()} · ESCANEA`;
    drawQrOnCanvas($('#promQrPreview'), refUrl);

    // Rendimiento por Rifa
    const byRaffleEl = $('#promByRaffleList');
    const byRaffle = data.by_raffle || [];
    if (!byRaffle.length) {
      byRaffleEl.innerHTML = '<div class="prom-empty">Aún no tienes ventas aprobadas registradas. ¡Comparte tu enlace para comenzar a acumular comisiones!</div>';
    } else {
      byRaffleEl.innerHTML = byRaffle.map((r) => `
        <div class="prom-item-card">
          <div>
            <div class="prom-item-title">${esc(r.title)}</div>
            <div class="prom-item-sub">${r.tickets_sold} boletos · ${r.orders_count} pedido(s) · Ventas: ${esc(money(r.sales_total))}</div>
          </div>
          <div class="prom-item-comm">+${esc(money(r.commission_earned))}</div>
        </div>
      `).join('');
    }

    // Rifas Activas para compartir
    const activeEl = $('#promActiveRafflesList');
    const activeRaffles = data.active_raffles || [];
    if (!activeRaffles.length) {
      activeEl.innerHTML = '<div class="prom-empty">No hay rifas activas disponibles en este momento.</div>';
    } else {
      activeEl.innerHTML = activeRaffles.map((r) => {
        const directUrl = buildRefUrl(currentPromoter.code, r.id);
        const waDirect = `https://wa.me/?text=${encodeURIComponent(`¡Participa por ${r.title}! Boletos desde ${money(r.ticket_price)}. Compra aquí: ${directUrl}`)}`;
        return `
          <div class="prom-item-card">
            <div>
              <div class="prom-item-title">${esc(r.title)}</div>
              <div class="prom-item-sub">Boleto: ${esc(money(r.ticket_price))}</div>
            </div>
            <div class="prom-item-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-copy-url="${esc(directUrl)}">Copiar</button>
              <a class="btn btn-primary btn-sm" href="${esc(waDirect)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
            </div>
          </div>
        `;
      }).join('');
    }

    // Compras referidas recientes
    const orders = data.recent_orders || [];
    $('#promOrdersCountPill').textContent = `${orders.length} registro${orders.length === 1 ? '' : 's'}`;
    const ordersEl = $('#promOrdersList');
    if (!orders.length) {
      ordersEl.innerHTML = '<div class="prom-empty">Todavía no han llegado compras con tu código de referido.</div>';
    } else {
      const statusMap = {
        approved: { cls: 'is-approved', label: 'Aprobado' },
        pending: { cls: 'is-pending', label: 'Pendiente' },
        rejected: { cls: 'is-rejected', label: 'Rechazado' },
      };
      ordersEl.innerHTML = orders.map((o) => {
        const st = statusMap[o.status] || statusMap.pending;
        const commPrefix = o.status === 'rejected' ? '' : '+';
        return `
          <div class="prom-order-row">
            <div>
              <div class="prom-order-code">${esc(o.order_code)} · ${esc(o.created_at || '')}</div>
              <div class="prom-order-buyer">${esc(o.buyer_name)} <span style="color:var(--text-muted);font-weight:500;">(${esc(o.phone_masked)})</span></div>
              <div class="prom-order-raffle">${esc(o.raffle_title)}</div>
            </div>
            <div class="prom-item-sub">
              <strong>${o.quantity} boleto${o.quantity === 1 ? '' : 's'}</strong><br>
              Total: ${esc(money(o.total_amount))}
            </div>
            <div class="prom-order-right">
              <span class="prom-status-pill ${st.cls}">${st.label}</span>
              <span class="prom-order-comm ${st.cls}">${commPrefix}${esc(money(o.commission_amount))}</span>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  async function loadDashboard() {
    const res = await window.ApiClient.request('promoter', 'dashboard');
    if (!res || !res.ok) {
      showLoginView();
      return;
    }
    renderDashboard(res);
  }

  async function init() {
    const params = new URLSearchParams(window.location.search);
    const codeParam = (params.get('code') || params.get('ref') || '').trim().toLowerCase();

    await window.ApiClient.detectMode();
    const me = await window.ApiClient.request('promoter', 'me');
    if (me && me.settings) {
      currentSettings = me.settings;
      ThemeEngine.apply(currentSettings);
    }

    if (me && me.authenticated) {
      await loadDashboard();
    } else {
      showLoginView(codeParam);
    }

    // Formulario de login
    $('#promLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = $('#plError');
      errBox.style.display = 'none';
      const code = $('#plCode').value.trim();
      const pin = $('#plPin').value.trim();
      const btn = $('#plSubmitBtn');
      btn.disabled = true;
      btn.textContent = 'Verificando...';
      try {
        const res = await window.ApiClient.request('promoter', 'login', {
          method: 'POST',
          body: { code, pin },
        });
        if (!res || !res.ok) {
          errBox.textContent = (res && res.error) || 'No se pudo iniciar sesión.';
          errBox.style.display = 'block';
          return;
        }
        $('#plPin').value = '';
        showToast(`¡Bienvenido, ${res.promoter.name}!`, 'success');
        await loadDashboard();
      } catch (err) {
        errBox.textContent = err.message || 'Error de conexión.';
        errBox.style.display = 'block';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Entrar a Mi Panel';
      }
    });

    const autoBtn = $('#plDemoAutofill');
    if (autoBtn) {
      autoBtn.addEventListener('click', () => {
        $('#plCode').value = codeParam === 'maria' ? 'maria' : 'carlos';
        $('#plPin').value = codeParam === 'maria' ? '5678' : '1234';
        $('#plSubmitBtn').focus();
      });
    }

    $('#promLogoutBtn').addEventListener('click', async () => {
      await window.ApiClient.request('promoter', 'logout', { method: 'POST', body: {} });
      currentPromoter = null;
      currentDashboard = null;
      showToast('Sesión cerrada correctamente.', 'info');
      showLoginView(codeParam);
    });

    $('#promRefreshBtn').addEventListener('click', async () => {
      await loadDashboard();
      showToast('Datos actualizados.', 'success');
    });

    $('#btnCopyRefLink').addEventListener('click', async () => {
      const val = $('#promRefUrlInput').value;
      try {
        await navigator.clipboard.writeText(val);
        showToast('Enlace de referido copiado al portapapeles.', 'success');
      } catch (_) {
        $('#promRefUrlInput').select();
        document.execCommand('copy');
        showToast('Enlace de referido copiado.', 'success');
      }
    });

    $('#btnDownloadQrCard').addEventListener('click', downloadPromoterQrCard);

    $('#promActiveRafflesList').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-copy-url]');
      if (!btn) return;
      const url = btn.getAttribute('data-copy-url');
      try {
        await navigator.clipboard.writeText(url);
        showToast('Enlace directo de la rifa copiado.', 'success');
      } catch (_) {
        showToast(url, 'info');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
