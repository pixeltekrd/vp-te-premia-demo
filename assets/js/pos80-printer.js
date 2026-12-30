/**
 * Pos80Printer — Motor de impresión térmica POS 80mm (y 58mm) para Tómbola Física.
 * Imprime los boletos 1 por 1 con número gigante + datos completos del cliente,
 * listos para cortar/auto-cortar y depositar en la tómbola física.
 */
window.Pos80Printer = (function () {
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildTicketMarkup(ticket, meta, opts) {
    const brandName = (meta.brandName || 'VP TE PREMIA').toUpperCase();
    const raffleTitle = meta.raffleTitle || 'Sorteo Oficial';
    const compact = opts.layout === 'compact';
    const isReprint = Number(ticket.print_count || 0) > 0;
    const totalInBatch = Number(opts.batchTotal || 1);
    const indexInBatch = Number(opts.batchIndex || 1);
    const dateStr = ticket.assigned_at || meta.fallbackDate || new Date().toISOString().slice(0, 16).replace('T', ' ');
    const cityLine = ticket.customer_city ? `<div class="tk-row"><span class="tk-k">CIUDAD:</span><span class="tk-v">${esc(ticket.customer_city)}</span></div>` : '';

    if (compact) {
      return `
        <article class="pos-ticket compact">
          <div class="tk-head-compact">
            <strong>${esc(brandName)}</strong>
            <span>${esc(raffleTitle)}</span>
          </div>
          <div class="tk-num-box compact">
            <div class="tk-num-label">BOLETO TÓMBOLA FÍSICA</div>
            <div class="tk-num-val">#${esc(ticket.ticket_number)}</div>
          </div>
          <div class="tk-info">
            <div class="tk-client-name">${esc(ticket.customer_name || 'Participante')}</div>
            <div class="tk-row"><span class="tk-k">TEL:</span><span class="tk-v mono">${esc(ticket.customer_phone || '—')}</span></div>
            <div class="tk-row"><span class="tk-k">PEDIDO:</span><span class="tk-v mono">${esc(ticket.order_code || '—')}</span></div>
          </div>
          <div class="tk-foot-compact">
            <span>${esc(dateStr.slice(0, 16))}</span>
            <span>${isReprint ? `REIMP #${Number(ticket.print_count) + 1}` : `${indexInBatch}/${totalInBatch}`}</span>
          </div>
          <div class="tk-cut-line" aria-hidden="true">✂ - - - - - - - - - - - - - - - -</div>
        </article>
      `;
    }

    return `
      <article class="pos-ticket">
        <div class="tk-brand">${esc(brandName)}</div>
        <div class="tk-sub">BOLETO OFICIAL · TÓMBOLA FÍSICA</div>
        <div class="tk-raffle">${esc(raffleTitle)}</div>

        <div class="tk-num-box">
          <div class="tk-num-label">NÚMERO DE TICKET</div>
          <div class="tk-num-val">#${esc(ticket.ticket_number)}</div>
        </div>

        <div class="tk-divider"></div>

        <div class="tk-info">
          <div class="tk-row"><span class="tk-k">CLIENTE:</span><span class="tk-v bold">${esc(ticket.customer_name || 'Participante')}</span></div>
          <div class="tk-row"><span class="tk-k">WHATSAPP:</span><span class="tk-v mono">${esc(ticket.customer_phone || '—')}</span></div>
          ${cityLine}
          <div class="tk-row"><span class="tk-k">PEDIDO:</span><span class="tk-v mono">${esc(ticket.order_code || '—')}</span></div>
          <div class="tk-row"><span class="tk-k">FECHA:</span><span class="tk-v mono">${esc(dateStr.slice(0, 16))}</span></div>
        </div>

        <div class="tk-divider"></div>

        <div class="tk-foot">
          <div>DOBLAR Y DEPOSITAR EN TÓMBOLA</div>
          <div class="tk-foot-meta">
            <span>Lote ${indexInBatch} de ${totalInBatch}</span>
            ${isReprint ? `<span class="tk-reprint">REIMPRESIÓN #${Number(ticket.print_count) + 1}</span>` : '<span>ORIGINAL</span>'}
          </div>
        </div>

        <div class="tk-cut-line" aria-hidden="true">✂ - - - - - - - - - - - - - - - -</div>
      </article>
    `;
  }

  function buildPrintStyles(opts) {
    const is58 = opts.paperWidth === '58mm';
    const pageW = is58 ? '58mm' : '80mm';
    const contentW = is58 ? '48mm' : '72mm';
    const pageCut = opts.cutMode !== 'continuous';
    const numFont = is58 ? '22pt' : (opts.layout === 'compact' ? '26pt' : '30pt');

    return `
      @page {
        size: ${pageW} auto;
        margin: 0;
      }
      * {
        box-sizing: border-box;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      html, body {
        margin: 0;
        padding: 0;
        width: ${pageW};
        background: #ffffff;
        color: #000000;
        font-family: "Courier New", Courier, "Liberation Mono", monospace;
      }
      .pos-ticket {
        width: ${contentW};
        margin: 0 auto;
        padding: 3.5mm 1.5mm 4mm;
        color: #000000;
        background: #ffffff;
        break-inside: avoid;
        page-break-inside: avoid;
        ${pageCut ? 'break-after: page; page-break-after: always;' : 'border-bottom: 0;'}
      }
      .pos-ticket:last-child {
        break-after: auto;
        page-break-after: auto;
      }
      .pos-ticket.compact {
        padding: 2.5mm 1.5mm 3mm;
      }
      .tk-brand {
        text-align: center;
        font-family: Arial, Helvetica, sans-serif;
        font-size: ${is58 ? '11pt' : '13pt'};
        font-weight: 900;
        letter-spacing: 0.04em;
        line-height: 1.15;
      }
      .tk-sub {
        text-align: center;
        font-size: ${is58 ? '6.5pt' : '7.5pt'};
        font-weight: 700;
        letter-spacing: 0.08em;
        margin-top: 1mm;
      }
      .tk-raffle {
        text-align: center;
        font-family: Arial, Helvetica, sans-serif;
        font-size: ${is58 ? '8.5pt' : '9.5pt'};
        font-weight: 700;
        margin: 1.5mm 0 2.5mm;
        line-height: 1.2;
      }
      .tk-head-compact {
        text-align: center;
        font-family: Arial, Helvetica, sans-serif;
        line-height: 1.2;
        margin-bottom: 1.8mm;
      }
      .tk-head-compact strong {
        display: block;
        font-size: ${is58 ? '9.5pt' : '11pt'};
        font-weight: 900;
      }
      .tk-head-compact span {
        display: block;
        font-size: ${is58 ? '7.5pt' : '8.5pt'};
        font-weight: 700;
      }
      .tk-num-box {
        border: 2px solid #000000;
        background: #000000;
        color: #ffffff;
        text-align: center;
        padding: 2.4mm 2mm;
        margin: 1.5mm 0 2.2mm;
        border-radius: 2mm;
      }
      .tk-num-box.compact {
        padding: 1.6mm 1.5mm;
        margin: 1mm 0 1.8mm;
      }
      .tk-num-label {
        font-size: 6.8pt;
        font-weight: 700;
        letter-spacing: 0.1em;
      }
      .tk-num-val {
        font-size: ${numFont};
        font-weight: 900;
        letter-spacing: 0.06em;
        line-height: 1.08;
        margin-top: 0.6mm;
      }
      .tk-divider {
        border-top: 1px dashed #000000;
        margin: 2mm 0;
      }
      .tk-info {
        font-family: Arial, Helvetica, sans-serif;
        font-size: ${is58 ? '8pt' : '9pt'};
        line-height: 1.35;
      }
      .tk-client-name {
        font-size: ${is58 ? '9pt' : '10.5pt'};
        font-weight: 900;
        text-transform: uppercase;
        margin-bottom: 1mm;
        word-break: break-word;
      }
      .tk-row {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 2mm;
        margin-bottom: 0.8mm;
      }
      .tk-k {
        font-weight: 800;
        font-size: ${is58 ? '7pt' : '7.8pt'};
        flex-shrink: 0;
      }
      .tk-v {
        text-align: right;
        word-break: break-word;
      }
      .tk-v.bold {
        font-weight: 800;
        text-transform: uppercase;
      }
      .tk-v.mono {
        font-family: "Courier New", Courier, monospace;
        font-weight: 700;
      }
      .tk-foot {
        text-align: center;
        font-size: 7.2pt;
        font-weight: 700;
        line-height: 1.35;
      }
      .tk-foot-meta {
        display: flex;
        justify-content: space-between;
        margin-top: 1mm;
        font-size: 6.8pt;
      }
      .tk-foot-compact {
        display: flex;
        justify-content: space-between;
        margin-top: 1.4mm;
        padding-top: 1mm;
        border-top: 1px dashed #000000;
        font-size: 6.8pt;
        font-weight: 700;
      }
      .tk-reprint {
        border: 1px solid #000000;
        padding: 0 1.2mm;
        font-weight: 900;
      }
      .tk-cut-line {
        text-align: center;
        font-size: 7.5pt;
        letter-spacing: 0.04em;
        margin-top: 3mm;
        padding-bottom: 1.5mm;
      }
      .rc-title-box {
        border: 1.5px solid #000000;
        text-align: center;
        padding: 1.5mm 2mm;
        margin: 1.5mm 0 2mm;
        font-family: Arial, Helvetica, sans-serif;
        font-size: ${is58 ? '7.5pt' : '8.5pt'};
        font-weight: 900;
        letter-spacing: 0.06em;
      }
      .rc-total-box {
        background: #000000;
        color: #ffffff;
        border-radius: 2mm;
        padding: 2mm 2.5mm;
        margin: 2mm 0;
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-family: Arial, Helvetica, sans-serif;
      }
      .rc-total-box span {
        font-size: ${is58 ? '7.5pt' : '8.5pt'};
        font-weight: 800;
      }
      .rc-total-box strong {
        font-family: "Courier New", Courier, monospace;
        font-size: ${is58 ? '12pt' : '14pt'};
        font-weight: 900;
      }
      .rc-nums-title {
        text-align: center;
        font-family: Arial, Helvetica, sans-serif;
        font-size: ${is58 ? '7.5pt' : '8.5pt'};
        font-weight: 900;
        letter-spacing: 0.05em;
        margin: 1.8mm 0 1.4mm;
      }
      .rc-nums-grid {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 1.2mm;
        margin-bottom: 2mm;
      }
      .rc-num-chip {
        border: 1.5px solid #000000;
        border-radius: 1.2mm;
        padding: 0.9mm 1.8mm;
        font-family: "Courier New", Courier, monospace;
        font-size: ${is58 ? '9pt' : '10.5pt'};
        font-weight: 900;
      }
      .rc-golden-box {
        border: 1.5px solid #000000;
        padding: 1.5mm;
        margin: 1.8mm 0;
        text-align: center;
        font-family: Arial, Helvetica, sans-serif;
        font-size: ${is58 ? '7.5pt' : '8.2pt'};
        font-weight: 900;
      }

      .rc-logo-wrap {
        text-align: center;
        margin: 0 auto 1.6mm;
      }

      .rc-logo-img {
        display: inline-block;
        max-width: ${is58 ? '38mm' : '48mm'};
        max-height: ${is58 ? '18mm' : '22mm'};
        width: auto;
        height: auto;
        object-fit: contain;
        filter: grayscale(100%) contrast(1.45);
      }
    `;
  }

  function resolveLogoUrl(rawUrl) {
    const src = String(rawUrl || 'assets/images/vp-logo-clean.png').trim();
    if (!src) return '';
    if (/^(data:|https?:|blob:|\/)/i.test(src)) return src;
    try {
      if (typeof window !== 'undefined' && window.location && window.location.href) {
        return new URL(src, window.location.href).href;
      }
    } catch (_) {}
    return src;
  }

  function formatAmt(val, currency) {
    const sym = currency || 'RD$';
    return `${sym}${Number(val || 0).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function buildCashReceiptMarkup(order, meta = {}, opts = {}) {
    const brandName = (meta.brandName || 'VP TE PREMIA').toUpperCase();
    const logoUrl = resolveLogoUrl(meta.logoUrl || 'assets/images/vp-logo-clean.png');
    const raffleTitle = order.raffle_title || meta.raffleTitle || 'Sorteo Oficial';
    const curr = meta.currency || 'RD$';
    const dateStr = String(order.created_at || new Date().toISOString().slice(0, 16).replace('T', ' ')).slice(0, 16);
    const tickets = Array.isArray(order.tickets) ? order.tickets : [];
    const goldenHits = Array.isArray(meta.goldenHits) ? meta.goldenHits : [];
    const totalAmt = Number(order.total_amount || 0);
    const receivedAmt = order.cash_received !== null && order.cash_received !== undefined ? Number(order.cash_received) : totalAmt;
    const changeAmt = order.cash_change !== null && order.cash_change !== undefined ? Number(order.cash_change) : Math.max(0, receivedAmt - totalAmt);
    const unitPrice = Number(order.unit_price || (order.quantity ? totalAmt / order.quantity : 0));
    const waSupport = meta.whatsapp ? `WhatsApp: ${meta.whatsapp}` : '';

    const hasChange = changeAmt > 0.009 || receivedAmt > totalAmt + 0.009;

    return `
      <article class="pos-ticket pos-receipt">
        ${logoUrl ? `<div class="rc-logo-wrap"><img class="rc-logo-img" src="${esc(logoUrl)}" alt="${esc(brandName)}"></div>` : `<div class="tk-brand">${esc(brandName)}</div>`}
        <div class="rc-title-box">RECIBO DE COBRO EN EFECTIVO</div>
        <div class="tk-raffle">${esc(raffleTitle)}</div>

        <div class="tk-divider"></div>

        <div class="tk-info">
          <div class="tk-row"><span class="tk-k">RECIBO:</span><span class="tk-v mono">${esc(order.order_code || '—')}</span></div>
          <div class="tk-row"><span class="tk-k">FECHA:</span><span class="tk-v mono">${esc(dateStr)}</span></div>
          <div class="tk-row"><span class="tk-k">CLIENTE:</span><span class="tk-v bold">${esc(order.customer_name || 'Cliente')}</span></div>
          <div class="tk-row"><span class="tk-k">WHATSAPP:</span><span class="tk-v mono">${esc(order.customer_phone || '—')}</span></div>
          ${order.customer_city ? `<div class="tk-row"><span class="tk-k">SECTOR:</span><span class="tk-v">${esc(order.customer_city)}</span></div>` : ''}
          ${order.sold_by ? `<div class="tk-row"><span class="tk-k">CAJERO:</span><span class="tk-v">${esc(order.sold_by)}</span></div>` : ''}
        </div>

        <div class="tk-divider"></div>

        <div class="tk-info">
          <div class="tk-row"><span class="tk-k">CANTIDAD:</span><span class="tk-v mono">${Number(order.quantity || tickets.length)} boleto(s) × ${esc(formatAmt(unitPrice, curr))}</span></div>
          <div class="tk-row"><span class="tk-k">MÉTODO:</span><span class="tk-v bold">EFECTIVO EN LOCAL</span></div>
        </div>

        <div class="rc-total-box">
          <span>TOTAL PAGADO</span>
          <strong>${esc(formatAmt(totalAmt, curr))}</strong>
        </div>

        ${hasChange ? `
        <div class="tk-info">
          <div class="tk-row"><span class="tk-k">RECIBIDO:</span><span class="tk-v mono">${esc(formatAmt(receivedAmt, curr))}</span></div>
          <div class="tk-row"><span class="tk-k">DEVUELTA:</span><span class="tk-v mono">${esc(formatAmt(changeAmt, curr))}</span></div>
        </div>
        ` : ''}

        <div class="tk-divider"></div>

        <div class="rc-nums-title">TUS NÚMEROS ASIGNADOS (${tickets.length})</div>
        <div class="rc-nums-grid">
          ${tickets.map((t) => `<span class="rc-num-chip">#${esc(t)}</span>`).join('')}
        </div>

        ${goldenHits.length ? goldenHits.map((g) => `<div class="rc-golden-box">★ BOLETO PREMIADO AL INSTANTE ★<br>#${esc(g.ticket_number)} · ${esc(g.prize_label)}</div>`).join('') : ''}

        <div class="tk-divider"></div>

        <div class="tk-foot">
          <div>COPIA DEL CLIENTE · PAGO VERIFICADO</div>
          <div style="margin-top:0.8mm;">Conserve este recibo. Consulte sus boletos en línea con su WhatsApp.</div>
          ${waSupport ? `<div style="margin-top:0.8mm;">${esc(waSupport)}</div>` : ''}
        </div>

        <div class="tk-cut-line" aria-hidden="true">✂ - - - - - - - - - - - - - - - -</div>
      </article>
    `;
  }

  function renderPreviewHtml(ticket, meta, options = {}) {
    const opts = {
      paperWidth: options.paperWidth || '80mm',
      layout: options.layout || 'standard',
      cutMode: options.cutMode || 'page_cut',
      batchTotal: options.batchTotal || 1,
      batchIndex: 1,
    };
    return buildTicketMarkup(ticket, meta, opts);
  }

  function renderCashReceiptPreviewHtml(order, meta = {}, options = {}) {
    const opts = {
      paperWidth: options.paperWidth || '80mm',
      cutMode: options.cutMode || 'page_cut',
    };
    return buildCashReceiptMarkup(order, meta, opts);
  }

  function dispatchPrintDocument(bodyHtml, title, opts) {
    const baseHref = (typeof window !== 'undefined' && window.location && window.location.href) ? window.location.href : '';
    const fullDoc = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
  ${baseHref ? `<base href="${esc(baseHref)}">` : ''}
  <title>${esc(title)}</title>
  <style>${buildPrintStyles(opts)}
    a { color: #000000 !important; text-decoration: none !important; }
  </style>
</head>
<body>${bodyHtml}</body>
</html>`;

    return new Promise((resolve) => {
      let frame = document.getElementById('pos80PrintFrame');
      if (frame) frame.remove();

      frame = document.createElement('iframe');
      frame.id = 'pos80PrintFrame';
      frame.setAttribute('aria-hidden', 'true');
      frame.style.position = 'fixed';
      frame.style.right = '0';
      frame.style.bottom = '0';
      frame.style.width = '0';
      frame.style.height = '0';
      frame.style.border = '0';
      frame.style.visibility = 'hidden';
      document.body.appendChild(frame);

      const win = frame.contentWindow;
      const doc = win.document;
      doc.open();
      doc.write(fullDoc);
      doc.close();

      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        setTimeout(() => {
          try { frame.remove(); } catch (_) {}
          resolve({ printed: true });
        }, 250);
      };

      try {
        win.onafterprint = done;
      } catch (_) {}

      const imgs = Array.from(doc.querySelectorAll('img'));
      const waitImages = imgs.length
        ? Promise.race([
            Promise.all(imgs.map((img) => (img.complete ? Promise.resolve() : new Promise((r) => {
              img.addEventListener('load', r, { once: true });
              img.addEventListener('error', r, { once: true });
            })))),
            new Promise((r) => setTimeout(r, 900)),
          ])
        : Promise.resolve();

      waitImages.then(() => {
        setTimeout(() => {
          try {
            win.focus();
            win.print();
          } catch (_) {
            done();
          }
          setTimeout(done, 1200);
        }, 120);
      });
    });
  }

  function printTickets(tickets, meta = {}, options = {}) {
    const list = Array.isArray(tickets) ? tickets : [];
    if (!list.length) return Promise.resolve({ printed: false, count: 0 });

    const opts = {
      paperWidth: options.paperWidth || '80mm',
      layout: options.layout || 'standard',
      cutMode: options.cutMode || 'page_cut',
    };

    const bodyHtml = list
      .map((tk, idx) => buildTicketMarkup(tk, meta, { ...opts, batchIndex: idx + 1, batchTotal: list.length }))
      .join('\n');

    return dispatchPrintDocument(bodyHtml, `Tickets POS ${opts.paperWidth} — ${meta.raffleTitle || 'Tómbola Física'}`, opts)
      .then((res) => ({ ...res, count: list.length }));
  }

  function printCashReceipt(order, meta = {}, options = {}) {
    if (!order) return Promise.resolve({ printed: false, count: 0 });
    const opts = {
      paperWidth: options.paperWidth || '80mm',
      layout: 'standard',
      cutMode: options.cutMode || 'page_cut',
    };
    const bodyHtml = buildCashReceiptMarkup(order, meta, opts);
    return dispatchPrintDocument(bodyHtml, `Recibo Efectivo ${order.order_code || ''}`, opts)
      .then((res) => ({ ...res, count: 1 }));
  }

  function printCashReceiptAndTickets(order, tickets, meta = {}, options = {}) {
    if (!order) return Promise.resolve({ printed: false, count: 0 });
    const list = Array.isArray(tickets) ? tickets : [];
    const opts = {
      paperWidth: options.paperWidth || '80mm',
      layout: options.layout || 'standard',
      cutMode: options.cutMode || 'page_cut',
    };
    const receiptHtml = buildCashReceiptMarkup(order, meta, opts);
    const ticketsHtml = list
      .map((tk, idx) => buildTicketMarkup(tk, meta, { ...opts, batchIndex: idx + 1, batchTotal: list.length }))
      .join('\n');
    return dispatchPrintDocument(`${receiptHtml}\n${ticketsHtml}`, `Recibo + Boletos ${order.order_code || ''}`, opts)
      .then((res) => ({ ...res, count: list.length + 1 }));
  }

  return {
    printTickets,
    printCashReceipt,
    printCashReceiptAndTickets,
    renderPreviewHtml,
    renderCashReceiptPreviewHtml,
  };
})();
