/**
 * TicketPass — Generador de Boleto Digital VIP 9:16 (1080×1920) con Código QR real
 * 100% local (sin dependencias externas, compatible con CSP estricta).
 * Ideal para compartir en Instagram Stories y Estados de WhatsApp.
 */
window.TicketPass = (function () {
  /* ===== Generador QR estándar (Byte mode, ECC Level L, Version 1..6) ===== */
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    return (a === 0 || b === 0) ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsCompute(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const rem = new Uint8Array(ecLen);
    for (const b of data) {
      const factor = b ^ rem[0];
      for (let i = 0; i < ecLen - 1; i++) rem[i] = rem[i + 1];
      rem[ecLen - 1] = 0;
      for (let i = 0; i < ecLen; i++) rem[i] ^= gfMul(gen[i + 1], factor);
    }
    return rem;
  }

  // Tablas para versiones 1..6 (ECC-L: 1 bloque en v1..v5, 2 bloques en v6)
  const QR_VERSIONS = [
    null,
    { size: 21, dataBytes: 19, ecBytes: 7, blocks: 1, align: [] },
    { size: 25, dataBytes: 34, ecBytes: 10, blocks: 1, align: [6, 18] },
    { size: 29, dataBytes: 55, ecBytes: 15, blocks: 1, align: [6, 22] },
    { size: 33, dataBytes: 80, ecBytes: 20, blocks: 1, align: [6, 26] },
    { size: 37, dataBytes: 108, ecBytes: 26, blocks: 1, align: [6, 30] },
    { size: 41, dataBytes: 136, ecBytes: 18, blocks: 2, align: [6, 34] },
  ];

  function encodeQR(text) {
    const bytes = Array.from(new TextEncoder().encode(String(text).slice(0, 120)));
    let ver = 1;
    while (ver < 6 && bytes.length + 3 > QR_VERSIONS[ver].dataBytes) ver++;
    const spec = QR_VERSIONS[ver];
    const sz = spec.size;

    // Construir bitstream (Byte mode 0100 + 8-bit length + bytes + terminator + pad)
    const bits = [];
    const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    pushBits(0b0100, 4);
    pushBits(bytes.length, 8);
    bytes.forEach((b) => pushBits(b, 8));
    pushBits(0, Math.min(4, spec.dataBytes * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      data.push(b);
    }
    const pads = [0xec, 0x11];
    let pi = 0;
    while (data.length < spec.dataBytes) data.push(pads[pi++ % 2]);

    // Bloques RS + interleaving
    const blkSize = Math.floor(spec.dataBytes / spec.blocks);
    const dataBlocks = [];
    const ecBlocks = [];
    for (let b = 0; b < spec.blocks; b++) {
      const slice = data.slice(b * blkSize, (b + 1) * blkSize);
      dataBlocks.push(slice);
      ecBlocks.push(Array.from(rsCompute(slice, spec.ecBytes)));
    }
    const codewords = [];
    for (let i = 0; i < blkSize; i++) for (let b = 0; b < spec.blocks; b++) codewords.push(dataBlocks[b][i]);
    for (let i = 0; i < spec.ecBytes; i++) for (let b = 0; b < spec.blocks; b++) codewords.push(ecBlocks[b][i]);

    const mat = Array.from({ length: sz }, () => new Int8Array(sz).fill(-1));
    const isFunc = Array.from({ length: sz }, () => new Uint8Array(sz));

    const setMod = (r, c, v, fn = true) => {
      if (r >= 0 && c >= 0 && r < sz && c < sz) {
        mat[r][c] = v ? 1 : 0;
        if (fn) isFunc[r][c] = 1;
      }
    };

    const drawFinder = (r, c) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= sz || cc >= sz) continue;
          const on = (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) &&
            (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setMod(rr, cc, on, true);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, sz - 7);
    drawFinder(sz - 7, 0);

    // Alignment pattern
    if (spec.align.length === 2) {
      const p = spec.align[1];
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const on = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setMod(p + dr, p + dc, on, true);
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < sz - 8; i++) {
      setMod(6, i, i % 2 === 0, true);
      setMod(i, 6, i % 2 === 0, true);
    }
    setMod(sz - 8, 8, true, true);

    // Reserve format areas
    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) setMod(8, i, false, true);
      if (!isFunc[i][8]) setMod(i, 8, false, true);
    }
    for (let i = 0; i < 8; i++) {
      if (!isFunc[8][sz - 1 - i]) setMod(8, sz - 1 - i, false, true);
      if (!isFunc[sz - 1 - i][8]) setMod(sz - 1 - i, 8, false, true);
    }

    // Colocar bits en zigzag con máscara 0 ((r + c) % 2 === 0)
    const allBits = [];
    codewords.forEach((cw) => { for (let i = 7; i >= 0; i--) allBits.push((cw >> i) & 1); });
    let bi = 0, dir = -1;
    for (let right = sz - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < sz; step++) {
        const r = dir === -1 ? sz - 1 - step : step;
        for (let k = 0; k < 2; k++) {
          const c = right - k;
          if (!isFunc[r][c]) {
            let bit = bi < allBits.length ? allBits[bi++] : 0;
            if ((r + c) % 2 === 0) bit ^= 1;
            mat[r][c] = bit;
          }
        }
      }
      dir = -dir;
    }

    // Format info para ECC-L (01) + Mask 0 (000) -> 01000 -> BCH + mask 101010000010010 = 0x77C4 (111011111000100)
    const fmt = 0x77c4;
    for (let i = 0; i <= 5; i++) setMod(8, i, (fmt >> (14 - i)) & 1, true);
    setMod(8, 7, (fmt >> 8) & 1, true);
    setMod(8, 8, (fmt >> 7) & 1, true);
    setMod(7, 8, (fmt >> 6) & 1, true);
    for (let i = 0; i <= 5; i++) setMod(5 - i, 8, (fmt >> (5 - i)) & 1, true);

    for (let i = 0; i < 8; i++) setMod(8, sz - 1 - i, (fmt >> i) & 1, true);
    for (let i = 0; i < 7; i++) setMod(sz - 1 - i, 8, (fmt >> (14 - i)) & 1, true);

    return mat;
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function cssVar(name, fallback) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  async function renderToDataUrl({ order, settings, verifyUrl }) {
    const W = 1080, H = 1920;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const bg = cssVar('--bg', '#06080d');
    const surface = cssVar('--surface-solid', '#0e131e');
    const primary = cssVar('--primary', '#f5b82e');
    const primaryContrast = cssVar('--primary-contrast', '#06080d');
    const accent = cssVar('--accent', '#00e5a0');
    const text = cssVar('--text', '#f8fafc');
    const muted = '#94a3b8';

    // Fondo futurista con iluminación radial
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const glow1 = ctx.createRadialGradient(840, 220, 40, 840, 220, 620);
    glow1.addColorStop(0, primary + '30');
    glow1.addColorStop(1, 'transparent');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, W, H);

    // Tarjeta principal tipo Pase VIP
    const cardX = 64, cardY = 84, cardW = W - 128, cardH = H - 168;
    roundRect(ctx, cardX, cardY, cardW, cardH, 42);
    ctx.fillStyle = surface;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = primary;
    ctx.stroke();

    // Cabecera de marca
    const brandName = (settings && settings.brand_name) || 'VP TE PREMIA';
    ctx.fillStyle = primary;
    ctx.font = '800 30px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PASE DIGITAL VERIFICADO · VIP', W / 2, cardY + 74);

    ctx.fillStyle = text;
    ctx.font = '900 54px "Orbitron", system-ui, sans-serif';
    ctx.fillText(brandName.slice(0, 22).toUpperCase(), W / 2, cardY + 146);

    // Imagen del premio
    const prizeImg = await loadImage(order.raffle_image || 'assets/images/prize-pickup.jpg');
    const imgX = cardX + 46, imgY = cardY + 188, imgW = cardW - 92, imgH = 440;
    ctx.save();
    roundRect(ctx, imgX, imgY, imgW, imgH, 28);
    ctx.clip();
    if (prizeImg) {
      const ratio = Math.max(imgW / prizeImg.width, imgH / prizeImg.height);
      const dw = prizeImg.width * ratio;
      const dh = prizeImg.height * ratio;
      ctx.drawImage(prizeImg, imgX + (imgW - dw) / 2, imgY + (imgH - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = '#162032';
      ctx.fillRect(imgX, imgY, imgW, imgH);
    }
    const imgShade = ctx.createLinearGradient(0, imgY + imgH - 160, 0, imgY + imgH);
    imgShade.addColorStop(0, 'transparent');
    imgShade.addColorStop(1, 'rgba(6,8,13,0.88)');
    ctx.fillStyle = imgShade;
    ctx.fillRect(imgX, imgY, imgW, imgH);
    ctx.restore();

    // Título de la rifa
    ctx.fillStyle = text;
    ctx.font = '800 40px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(order.raffle_title || 'Sorteo Oficial').slice(0, 34), W / 2, imgY + imgH + 66);

    // Datos del participante
    ctx.fillStyle = muted;
    ctx.font = '600 28px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(`PARTICIPANTE: ${String(order.customer_name || '').toUpperCase().slice(0, 28)}`, W / 2, imgY + imgH + 118);
    ctx.fillStyle = accent;
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillText(`PEDIDO ${order.order_code} · ✓ APROBADO`, W / 2, imgY + imgH + 162);

    // Línea de troquel láser con muescas laterales
    const tearY = imgY + imgH + 216;
    ctx.save();
    ctx.setLineDash([14, 12]);
    ctx.strokeStyle = primary;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cardX + 36, tearY);
    ctx.lineTo(cardX + cardW - 36, tearY);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(cardX, tearY, 32, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cardX + cardW, tearY, 32, 0, Math.PI * 2); ctx.fill();

    // Boletos asignados
    const tickets = Array.isArray(order.tickets) ? order.tickets : [];
    ctx.fillStyle = muted;
    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.fillText(`TUS BOLETOS ASIGNADOS AL AZAR (${tickets.length})`, W / 2, tearY + 62);

    const maxDisplay = 12;
    const shown = tickets.slice(0, maxDisplay);
    const cols = shown.length <= 3 ? Math.max(1, shown.length) : 4;
    const pillW = 192, pillH = 74, gapX = 20, gapY = 18;
    const gridW = cols * pillW + (cols - 1) * gapX;
    const startX = (W - gridW) / 2;
    const startY = tearY + 94;

    shown.forEach((num, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const x = startX + c * (pillW + gapX);
      const y = startY + r * (pillH + gapY);
      roundRect(ctx, x, y, pillW, pillH, 14);
      ctx.fillStyle = primary;
      ctx.fill();
      ctx.fillStyle = primaryContrast;
      ctx.font = '800 34px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('#' + num, x + pillW / 2, y + 48);
    });

    if (tickets.length > maxDisplay) {
      ctx.fillStyle = primary;
      ctx.font = '700 26px "JetBrains Mono", monospace';
      ctx.fillText(`+ ${tickets.length - maxDisplay} boletos más verificados en el QR`, W / 2, startY + 3 * (pillH + gapY) + 28);
    }

    // Código QR real verificable en la base del pase
    const qrY = cardY + cardH - 360;
    const qrUrl = verifyUrl || window.location.origin + window.location.pathname;
    const qrMat = encodeQR(qrUrl);
    const qrBox = 240;
    const qrX = cardX + 74;

    roundRect(ctx, qrX - 16, qrY - 16, qrBox + 32, qrBox + 32, 20);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    const modSize = qrBox / qrMat.length;
    ctx.fillStyle = '#06080d';
    for (let r = 0; r < qrMat.length; r++) {
      for (let c = 0; c < qrMat.length; c++) {
        if (qrMat[r][c] === 1) {
          ctx.fillRect(qrX + c * modSize, qrY + r * modSize, Math.ceil(modSize), Math.ceil(modSize));
        }
      }
    }

    // Texto junto al QR
    ctx.textAlign = 'left';
    ctx.fillStyle = text;
    ctx.font = '800 32px "Orbitron", system-ui, sans-serif';
    ctx.fillText('ESCANEA Y VERIFICA', qrX + qrBox + 50, qrY + 56);
    ctx.fillStyle = muted;
    ctx.font = '500 25px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText('Consulta la autenticidad de', qrX + qrBox + 50, qrY + 106);
    ctx.fillText('estos boletos en tiempo real.', qrX + qrBox + 50, qrY + 142);
    ctx.fillStyle = primary;
    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.fillText(`Sorteo: ${String(order.draw_date || 'Próximamente').slice(0, 20)}`, qrX + qrBox + 50, qrY + 202);

    ctx.textAlign = 'center';
    ctx.fillStyle = muted;
    ctx.font = '600 22px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(`${brandName} · Urna Digital Auditable`, W / 2, cardY + cardH - 38);

    return canvas.toDataURL('image/png');
  }

  async function openModal({ order, settings, verifyUrl }) {
    let modal = document.getElementById('vipPassModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'vipPassModal';
      modal.className = 'modal-backdrop';
      modal.innerHTML = `
        <div class="modal-sheet" style="max-width:460px;">
          <div class="modal-head">
            <h3>Pase Digital VIP (9:16)</h3>
            <button class="icon-close" type="button" id="closeVipPassModal">✕</button>
          </div>
          <div class="modal-body" style="text-align:center;">
            <p style="font-size:0.84rem;color:var(--text-muted);margin:0 0 12px;">Listo para compartir en Instagram Stories o Estados de WhatsApp.</p>
            <img id="vipPassPreviewImg" style="max-height:58vh;margin:0 auto;border-radius:14px;border:1px solid var(--border-strong);" alt="Pase Digital VIP">
          </div>
          <div class="modal-foot" style="display:grid;gap:8px;">
            <a id="vipPassDownloadBtn" class="btn btn-primary btn-block" download="boleto-vip.png" href="#">Descargar PNG (Historia 9:16)</a>
            <button id="vipPassShareBtn" class="btn btn-secondary btn-block" type="button" style="display:none;">Compartir desde Celular</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.querySelector('#closeVipPassModal').addEventListener('click', () => modal.classList.remove('open'));
      modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
    }

    const dataUrl = await renderToDataUrl({ order, settings, verifyUrl });
    const imgEl = modal.querySelector('#vipPassPreviewImg');
    const dlBtn = modal.querySelector('#vipPassDownloadBtn');
    const shareBtn = modal.querySelector('#vipPassShareBtn');
    imgEl.src = dataUrl;
    dlBtn.href = dataUrl;
    dlBtn.download = `boleto-vip-${order.order_code || 'sorteo'}.png`;

    if (navigator.share && navigator.canShare) {
      shareBtn.style.display = 'inline-flex';
      shareBtn.onclick = async () => {
        try {
          const blob = await (await fetch(dataUrl)).blob();
          const file = new File([blob], dlBtn.download, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `${settings?.brand_name || 'Sorteo'} — Mis Boletos VIP`,
              text: `¡Ya estoy participando en ${order.raffle_title}!`,
              files: [file],
            });
          }
        } catch (_) {}
      };
    }

    modal.classList.add('open');
  }

  return { renderToDataUrl, openModal, encodeQR };
})();
