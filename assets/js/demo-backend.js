/**
 * DemoBackend — Motor completo en navegador (localStorage + CSPRNG)
 * Permite alojar una versión de pruebas 100% interactiva en GitHub Pages o
 * hosting estático sin servidor PHP para mostrarle a clientes potenciales.
 */
window.DemoBackend = (function () {
  const STORAGE_KEY = 'vp_te_premia_demo_state_v18';
  const SESSION_KEY = 'vp_te_premia_demo_admin_session_v1';

  function formatPlaceLabel(pos) {
    if (pos === 1) return '1er Lugar';
    if (pos === 2) return '2do Lugar';
    if (pos === 3) return '3er Lugar';
    return `${pos}to Lugar`;
  }

  function normalizeRafflePrizes(r) {
    let raw = r && r.prizes;
    if (!Array.isArray(raw) && r && r.prizes_json) {
      try { raw = JSON.parse(String(r.prizes_json)); } catch (_) { raw = []; }
    }
    const out = [];
    if (Array.isArray(raw)) {
      let i = 1;
      for (const item of raw) {
        if (!item || typeof item !== 'object') continue;
        const title = String(item.title || '').trim().slice(0, 180);
        if (!title) continue;
        const label = String(item.label || formatPlaceLabel(i)).trim().slice(0, 40) || formatPlaceLabel(i);
        out.push({ place: i, label, title });
        i++;
        if (i > 25) break;
      }
    }
    if (!out.length) {
      const cnt = Math.max(1, Math.min(25, Number((r && r.prizes_count) || 1)));
      const mainTitle = String((r && r.title) || 'Premio Mayor').trim();
      for (let i = 1; i <= cnt; i++) {
        out.push({
          place: i,
          label: formatPlaceLabel(i),
          title: i === 1 ? `Premio Mayor — ${mainTitle}` : `${formatPlaceLabel(i)} — Premio Especial`,
        });
      }
    }
    return out;
  }

  function isSessionAuthed() {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SESSION_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  function setSessionAuthed(val) {
    try {
      if (typeof sessionStorage === 'undefined') return;
      if (val) sessionStorage.setItem(SESSION_KEY, '1');
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (_) {}
  }

  function pushSecLog(state, eventType, actor, detail) {
    if (!Array.isArray(state.securityLogs)) state.securityLogs = [];
    const nextId = state.securityLogs.reduce((m, x) => Math.max(m, Number(x.id || 0)), 0) + 1;
    state.securityLogs.unshift({
      id: nextId,
      event_type: eventType,
      ip_address: '127.0.0.1',
      actor: actor || 'Sistema',
      detail: detail || '',
      created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
    });
    if (state.securityLogs.length > 50) state.securityLogs.length = 50;
  }

  function normPhone(p) {
    const d = String(p || '').replace(/\D+/g, '');
    return d.length === 11 && d.startsWith('1') ? d.slice(1) : d;
  }

  function maskPhone(p) {
    const n = normPhone(p);
    if (n.length < 4) return '****';
    return '*'.repeat(Math.max(0, n.length - 4)) + n.slice(-4);
  }

  function cryptoRandomInt(maxExclusive) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % maxExclusive;
  }

  function futureDateStr(days) {
    const d = new Date(Date.now() + days * 86400000);
    const pad = (x) => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 20:00`;
  }

  function buildInitialState() {
    const combosCrv = [
      { qty: 2, label: 'Básico', badge: '', discount_pct: 0 },
      { qty: 5, label: 'Popular', badge: 'Más elegido', discount_pct: 0 },
      { qty: 10, label: 'Pro', badge: '10% OFF', discount_pct: 10 },
      { qty: 25, label: 'VIP', badge: '15% OFF', discount_pct: 15 },
    ];

    const state = {
      nextId: { raffle: 2, order: 1, ticket: 1, bank: 13, winner: 4, draw: 1 },
      authenticated: false,
      adminAuth: {
        username: 'admin',
        password: 'admin123',
        failedAttempts: 0,
        lockedUntil: 0,
      },
      securityLogs: [
        { id: 2, event_type: 'order_approved', ip_address: '127.0.0.1', actor: 'admin', detail: 'Asignación CSPRNG verificada sin duplicados', created_at: new Date(Date.now() - 3600000).toISOString().slice(0, 19).replace('T', ' ') },
        { id: 1, event_type: 'rate_limit_blocked', ip_address: '198.51.100.42', actor: 'Sistema', detail: 'Protección anti-fuerza bruta activa (máx. 5 intentos fallidos)', created_at: new Date(Date.now() - 7200000).toISOString().slice(0, 19).replace('T', ' ') },
      ],
      settings: {
        brand_name: 'VP TE PREMIA',
        brand_tagline: 'Gana Premios Reales con VP Te Premia',
        brand_subtitle: 'Participa desde República Dominicana o Estados Unidos con Víctor Peña Solutions. Asignación aleatoria inmediata tras validar tu transferencia bancaria y sorteos en vivo auditables.',
        logo_url: 'assets/images/vp-logo-clean.png',
        logo_dark_url: 'assets/images/vp-logo-clean-dark.png',
        favicon_url: 'assets/images/vp-favicon.png',
        currency_symbol: 'RD$',
        country_label: 'República Dominicana · EE. UU.',
        whatsapp_number: '19085904250',
        instagram_handle: '@victorpenasolutions',
        tiktok_handle: '@vptepremia',
        facebook_url: '',
        contact_email: 'victorrd212019@gmail.com',
        location_text: 'República Dominicana y Estados Unidos',
        seo_title: 'VP Te Premia — Víctor Peña Solutions | Rifas de Vehículos y Premios Exclusivos',
        seo_description: 'Rifas oficiales de Víctor Peña Solutions (VP Te Premia). Compra boletos por transferencia bancaria en RD y EE. UU. con asignación aleatoria y urna en vivo.',
        theme_style: 'clean-light',
        use_custom_colors: '1',
        color_primary: '#249616',
        color_secondary: '#1b5e13',
        color_accent: '#16a34a',
        color_bg: '#ffffff',
        color_surface: '#f6faf6',
        color_text: '#151c17',
        default_urn_mode: 'tombola',
        urn_sound_enabled: '1',
        urn_exclude_repeat_winners: '1',
        order_prefix: 'VP-',
        maintenance_mode: '0',
        maintenance_message: 'VP Te Premia está preparando nuestro próximo gran sorteo de vehículos y premios exclusivos. ¡Volvemos muy pronto!',
        show_top_countdown: '1',
        show_lucky_stubs: '1',
        show_ticker: '1',
        show_how_it_works: '1',
        show_winners_section: '1',
        show_top_buyers: '0',
        top_buyers_prize_note: 'El mayor comprador acumulado de VP Te Premia recibe un premio especial sorpresa.',
        show_whatsapp_fab: '1',
        wa_template_order: 'Hola {marca}! Realicé mi pago para la rifa "{rifa}".\nCódigo: {codigo}\nNombre: {nombre}\nBoletos: {cantidad}\nTotal: {total}',
        wa_template_approved: '¡Hola {nombre}! Tu compra ({codigo}) en VP Te Premia para "{rifa}" fue APROBADA. Tus boletos asignados al azar son: {boletos}. ¡Mucha suerte!',
        validation_hours: '24h',
        block_duplicate_receipts: '1',
        terms_text: [
          'TÉRMINOS Y CONDICIONES — VP TE PREMIA (VÍCTOR PEÑA SOLUTIONS)',
          '',
          '1. Identificación del propietario',
          'VP Te Premia es una plataforma digital operada bajo la firma comercial Víctor Peña Solutions, propiedad de Víctor Peña, quien ejerce como CEO y responsable de su administración, organización, operación comercial y gestión financiera.',
          '',
          'La infraestructura tecnológica de VP Te Premia ha sido diseñada, programada y desarrollada por profesionales y proveedores de servicios tecnológicos contratados y subcontratados para dichos fines.',
          '',
          '2. Aceptación de los términos y condiciones',
          'El acceso, registro, adquisición de boletos y participación en las actividades de VP Te Premia implica la aceptación de los presentes términos y condiciones y de su política de privacidad.',
          '',
          '3. Requisitos de participación',
          'Para participar en las rifas y sorteos, los usuarios deberán:',
          '• Tener al menos 18 años y cumplir la edad mínima legal aplicable.',
          '• Proporcionar información verdadera y verificable.',
          '• Cumplir las condiciones particulares de cada sorteo.',
          '• Realizar los pagos mediante los canales autorizados.',
          '• Respetar la legislación vigente.',
          '',
          '4. Organización de rifas y sorteos',
          'La organización, administración, promoción y ejecución de las rifas y sorteos corresponde a VP Te Premia (Víctor Peña Solutions), bajo la responsabilidad de su propietario y CEO, Víctor Peña.',
          '',
          'La administración será responsable de definir:',
          '• Los premios ofrecidos.',
          '• Los precios de los boletos.',
          '• La cantidad de boletos disponibles.',
          '• Las fechas de los sorteos.',
          '• Los mecanismos de selección de ganadores.',
          '• Los métodos de pago autorizados.',
          '• Las condiciones particulares de participación.',
          '• Los procedimientos de entrega de premios.',
          '',
          '5. Adquisición y validación de boletos',
          'La adquisición de boletos estará sujeta a disponibilidad y a la confirmación del pago correspondiente.',
          '',
          'Una solicitud de compra o reserva de boletos no constituye una participación confirmada hasta que el pago haya sido validado conforme al procedimiento establecido por VP Te Premia.',
          '',
          'Los participantes deberán verificar que los datos suministrados sean correctos.',
          '',
          '6. Pagos y comprobantes',
          'Los pagos deberán realizarse exclusivamente mediante los métodos y canales oficiales publicados por VP Te Premia.',
          '',
          'La administración se reserva el derecho de verificar la autenticidad de los comprobantes recibidos y rechazar aquellos que presenten inconsistencias, duplicidades, alteraciones o indicios razonables de fraude.',
          '',
          'La recepción, validación, administración y disposición de los fondos corresponde al propietario, sus representantes autorizados y los proveedores de pago que intervengan, según sus funciones.',
          '',
          '7. Prevención de fraudes',
          'VP Te Premia podrá implementar mecanismos tecnológicos y administrativos destinados a identificar y prevenir:',
          '• Comprobantes de pago duplicados.',
          '• Documentos alterados o falsificados.',
          '• Suplantación de identidad.',
          '• Manipulación de transacciones.',
          '• Adquisiciones fraudulentas.',
          '• Accesos no autorizados.',
          '• Actividades que comprometan la integridad de los sorteos.',
          '',
          'Las participaciones podrán ser sometidas a revisión y, cuando corresponda, anuladas si se comprueba un incumplimiento.',
          '',
          '8. Selección de ganadores',
          'Los ganadores serán seleccionados conforme al mecanismo previamente anunciado en las condiciones particulares de cada sorteo.',
          '',
          'VP Te Premia será responsable de comunicar los resultados y verificar que los ganadores cumplan los requisitos establecidos.',
          '',
          'Los mecanismos tecnológicos utilizados deberán ajustarse a las condiciones anunciadas y a la normativa aplicable.',
          '',
          '9. Entrega de premios',
          'La adquisición, disponibilidad, custodia y entrega de los premios ofrecidos corresponde a VP Te Premia (Víctor Peña Solutions).',
          '',
          'Víctor Peña, en su calidad de propietario y CEO, será responsable de gestionar el cumplimiento de los compromisos asumidos frente a los participantes y ganadores.',
          '',
          'Los ganadores deberán presentar la documentación necesaria para verificar su identidad y participación.',
          '',
          '10. Cancelaciones, devoluciones y modificaciones',
          'Las condiciones relacionadas con cancelaciones, devoluciones, reprogramaciones y modificaciones serán establecidas en las bases particulares de cada sorteo, respetando los derechos de los participantes y la legislación vigente.',
          '',
          'VP Te Premia será responsable de gestionar las devoluciones que correspondan y comunicar oportunamente cualquier modificación relevante.',
          '',
          '11. Responsabilidad comercial, financiera y administrativa',
          'Víctor Peña, como propietario y CEO de VP Te Premia (Víctor Peña Solutions), es responsable de las actividades comerciales, administrativas, financieras y operativas que correspondan a su gestión, incluyendo:',
          '• Organización y ejecución de rifas y sorteos.',
          '• Administración de los fondos recibidos.',
          '• Cumplimiento de los compromisos comerciales.',
          '• Adquisición y entrega de premios.',
          '• Gestión de reclamaciones y devoluciones.',
          '• Obtención de permisos y autorizaciones.',
          '• Cumplimiento de las obligaciones fiscales.',
          '• Cumplimiento de las disposiciones legales y regulatorias aplicables.',
          '• Administración y supervisión del personal autorizado.',
          '',
          '12. Desarrollo tecnológico subcontratado',
          'VP Te Premia ha sido desarrollada mediante la contratación y subcontratación de profesionales independientes, programadores, diseñadores, desarrolladores web y proveedores externos de servicios informáticos.',
          '',
          'La contratación de estos profesionales tiene como finalidad proporcionar servicios especializados relacionados con:',
          '• Diseño de interfaces.',
          '• Programación y desarrollo web.',
          '• Implementación de funcionalidades.',
          '• Administración técnica de sistemas.',
          '• Integración de servicios tecnológicos.',
          '• Seguridad informática.',
          '• Mantenimiento y soporte técnico.',
          '',
          'La relación de estos profesionales con VP Te Premia (Víctor Peña Solutions) es de naturaleza técnica y contractual, limitada a los servicios efectivamente contratados.',
          '',
          'Su participación en el desarrollo tecnológico no implica, por sí misma, participación societaria, comercial, financiera ni propiedad sobre el negocio.',
          '',
          '13. Delimitación de responsabilidad de los desarrolladores',
          'Los programadores, diseñadores, desarrolladores y proveedores tecnológicos contratados o subcontratados no adquieren, por el solo hecho de prestar servicios tecnológicos, la condición de:',
          '• Propietarios o copropietarios de VP Te Premia / Víctor Peña Solutions.',
          '• Socios comerciales.',
          '• Organizadores de rifas o sorteos.',
          '• Administradores comerciales.',
          '• Receptores o custodios de fondos.',
          '• Representantes legales.',
          '• Garantes de la entrega de premios.',
          '• Responsables de obligaciones financieras asumidas por la administración.',
          '',
          'Las obligaciones derivadas de la organización de rifas, recepción de fondos, promociones, entrega de premios y compromisos comerciales corresponden a quienes efectivamente organizan, administran y ejecutan dichas actividades.',
          '',
          'Esta delimitación no excluye las responsabilidades legales o contractuales que pudieran corresponder a los proveedores tecnológicos por sus propios actos, omisiones o incumplimientos.',
          '',
          '14. Disponibilidad de la plataforma',
          'VP Te Premia podrá experimentar interrupciones temporales relacionadas con mantenimientos, actualizaciones, incidencias técnicas, servicios de alojamiento, conectividad o proveedores externos.',
          '',
          'La administración procurará restablecer los servicios y atender las incidencias que puedan afectar a los participantes.',
          '',
          '15. Propiedad intelectual',
          'Los derechos sobre las marcas, logotipos, contenidos, código fuente, diseños y componentes tecnológicos corresponderán a sus respectivos titulares, conforme a los contratos, acuerdos y licencias aplicables.',
          '',
          'Queda prohibida su reproducción, distribución o utilización no autorizada.',
          '',
          '16. Conductas prohibidas',
          'Queda prohibido utilizar VP Te Premia para:',
          '• Realizar actividades fraudulentas.',
          '• Proporcionar información falsa.',
          '• Manipular boletos o resultados.',
          '• Presentar comprobantes falsificados.',
          '• Suplantar identidades.',
          '• Acceder sin autorización a información o sistemas.',
          '• Interferir con el funcionamiento de la plataforma.',
          '• Realizar actividades contrarias a la legislación vigente.',
          '',
          '17. Cumplimiento legal y regulatorio',
          'VP Te Premia (Víctor Peña Solutions) deberá desarrollar sus actividades conforme a las disposiciones legales, fiscales y regulatorias vigentes en la República Dominicana.',
          '',
          'La gestión y obtención de los permisos, licencias y autorizaciones necesarios para la organización de rifas y sorteos corresponde al propietario y operador del negocio.',
          '',
          'La prestación de servicios de desarrollo tecnológico no constituye una certificación de legalidad ni sustituye las autorizaciones exigidas por las autoridades competentes.',
          '',
          '18. Reclamaciones',
          'Las reclamaciones relacionadas con boletos, pagos, sorteos, premios y devoluciones deberán dirigirse a la administración de VP Te Premia (Víctor Peña Solutions) mediante sus canales oficiales de atención.',
          '',
          '19. Modificación de los términos',
          'VP Te Premia podrá actualizar los presentes términos y condiciones, respetando las obligaciones legales y los derechos adquiridos por los participantes.',
          '',
          '20. Legislación y jurisdicción',
          'Los presentes términos y condiciones se regirán por la legislación vigente de la República Dominicana.',
          '',
          'Cualquier controversia será sometida a las autoridades y tribunales competentes, conforme a las disposiciones legales aplicables.',
          '',
          'Nombre comercial: VP Te Premia (Víctor Peña Solutions).',
          'Propietario y CEO: Víctor Peña.',
          'Responsable de la operación comercial: Víctor Peña.',
          'Desarrollo tecnológico: Profesionales independientes y proveedores de servicios informáticos contratados y subcontratados.',
        ].join('\n'),
        privacy_text: [
          'POLÍTICA DE PRIVACIDAD Y PROTECCIÓN DE DATOS — VP TE PREMIA',
          '',
          '1. Datos recopilados: Recopilamos únicamente tu nombre completo, número de WhatsApp, ciudad/provincia y el comprobante de transferencia bancaria necesario para validar tu participación.',
          '',
          '2. Finalidad exclusiva: Tu información se utiliza estrictamente para verificar pagos, prevenir fraudes o comprobantes duplicados, emitir tus boletos únicos al azar, permitirte consultarlos mediante tu WhatsApp y contactarte en caso de resultar ganador.',
          '',
          '3. Resguardo y confidencialidad: Nunca vendemos, alquilamos ni cedemos tus datos personales a terceros ajenos a la operación del sorteo. En resultados públicos o sorteos en vivo, tu teléfono se muestra parcialmente enmascarado para proteger tu privacidad.',
          '',
          '4. Derechos del participante: Puedes solicitar la corrección de datos de contacto antes del sorteo escribiendo a nuestros canales oficiales publicados en este sitio web.',
        ].join('\n'),
      },
      promoters: [
        { id: 1, name: 'Carlos Influencer', code: 'carlos', phone: '8095558801', commission_type: 'pct', commission_value: 10, access_pin: '1234', is_active: 1 },
        { id: 2, name: 'María Ventas VIP', code: 'maria', phone: '8295558802', commission_type: 'fixed', commission_value: 15, access_pin: '5678', is_active: 1 },
      ],
      goldenTickets: [],
      seals: [],
      banks: [
        { id: 1, bank_name: 'Banco Popular (RD$)', account_type: 'República Dominicana · Pesos', account_number: '820178663', holder_name: 'VICTOR A. NUÑEZ', holder_id: '', currency: 'RD$', instructions: 'Transferencia directa o pago al instante LBTR en Pesos Dominicanos.', logo_url: 'assets/images/banks/popular.png', is_active: 1 },
        { id: 2, bank_name: 'Banco Popular (US$)', account_type: 'República Dominicana · Dólares', account_number: '827229766', holder_name: 'VICTOR A. NUÑEZ', holder_id: '', currency: 'US$', instructions: 'Cuenta en Dólares (US$) en Banco Popular Dominicano.', logo_url: 'assets/images/banks/popular.png', is_active: 1 },
        { id: 3, bank_name: 'Banreservas', account_type: 'República Dominicana · Pesos', account_number: '9603324650', holder_name: 'VICTOR A. NUÑEZ', holder_id: '', currency: 'RD$', instructions: 'Coloca tu nombre en el concepto y adjunta tu comprobante legible.', logo_url: 'assets/images/banks/banreservas.png', is_active: 1 },
        { id: 4, bank_name: 'Asociación Cibao', account_type: 'República Dominicana · ACAP', account_number: '100060387340', holder_name: 'VICTOR A. NUÑEZ', holder_id: '', currency: 'RD$', instructions: 'Asociación Cibao de Ahorros y Préstamos. Sube la captura del pago.', logo_url: 'assets/images/banks/cibao.png', is_active: 1 },
        { id: 5, bank_name: 'Banfondesa', account_type: 'República Dominicana · Pesos', account_number: '2111000246301', holder_name: 'VICTOR A. NUÑEZ', holder_id: '', currency: 'RD$', instructions: 'Transferencia directa Banfondesa. Adjunta tu captura con referencia.', logo_url: 'assets/images/banks/banfondesa.png', is_active: 1 },
        { id: 6, bank_name: 'Banco BHD León', account_type: 'República Dominicana · Pesos', account_number: '31779780011', holder_name: 'VICTOR A. NUÑEZ', holder_id: '', currency: 'RD$', instructions: 'Transferencia BHD León. Adjunta captura legible con fecha y referencia.', logo_url: 'assets/images/banks/bhd.png', is_active: 1 },
        { id: 7, bank_name: 'TD Bank', account_type: 'Estados Unidos · Transferencia', account_number: '908-590-4250', holder_name: 'VICTOR A. NUÑEZ', holder_id: '', currency: 'US$', instructions: 'Transferencia bancaria vía TD Bank al número 908-590-4250.', logo_url: 'assets/images/banks/td.svg', is_active: 1 },
        { id: 8, bank_name: 'Chase', account_type: 'Estados Unidos · Transferencia', account_number: '908-590-4250', holder_name: 'VICTOR A. NUÑEZ', holder_id: '', currency: 'US$', instructions: 'Transferencia bancaria vía Chase al número 908-590-4250.', logo_url: 'assets/images/banks/chase.svg', is_active: 1 },
        { id: 9, bank_name: 'Capital One', account_type: 'Estados Unidos · Transferencia', account_number: 'victoralfonso90@hotmail.com', holder_name: 'VICTOR A. NUÑEZ', holder_id: '', currency: 'US$', instructions: 'Transferencia bancaria vía Capital One al correo victoralfonso90@hotmail.com.', logo_url: 'assets/images/banks/capitalone.svg', is_active: 1 },
        { id: 10, bank_name: 'Bank of America (BofA)', account_type: 'Estados Unidos · Transferencia', account_number: 'victorrd212019@gmail.com', holder_name: 'VICTOR A. NUÑEZ', holder_id: '', currency: 'US$', instructions: 'Transferencia bancaria vía Bank of America al correo victorrd212019@gmail.com.', logo_url: 'assets/images/banks/bofa.svg', is_active: 1 },
        { id: 11, bank_name: 'Wells Fargo', account_type: 'Estados Unidos · Transferencia', account_number: 'victorrd212019@gmail.com', holder_name: 'VICTOR A. NUÑEZ', holder_id: '', currency: 'US$', instructions: 'Transferencia bancaria vía Wells Fargo al correo victorrd212019@gmail.com.', logo_url: 'assets/images/banks/wellsfargo.svg', is_active: 1 },
      ],
      raffles: [
        {
          id: 1, slug: 'honda-crv-2024-blanca', title: 'Honda CR-V 2024 Blanca', category: 'autos',
          description: 'Participa por una Honda CR-V 2024 Blanca (1er Lugar), US$2,000 dólares en efectivo (2do Lugar) y US$1,000 dólares en efectivo (3er Lugar). Además hay 5 boletos ocultos premiados con RD$5,000 al instante. Sin fecha fija: el sorteo se realiza en vivo al completarse el 100% de los boletos vendidos.',
          image_url: 'assets/images/prize-crv-2024.jpg', ticket_price: 100, total_tickets: 30000, ticket_digits: 5,
          min_tickets: 1, max_tickets: 200, combos: combosCrv, draw_date: 'Al completarse el 100% vendido',
          status: 'active', is_featured: true, urn_mode: 'physical_tombola', prizes_count: 3,
          prizes: [
            { place: 1, label: '1er Lugar', title: 'Honda CR-V 2024 Blanca 🚙' },
            { place: 2, label: '2do Lugar', title: 'US$2,000 dólares en efectivo 💵' },
            { place: 3, label: '3er Lugar', title: 'US$1,000 dólares en efectivo 💵' },
          ],
        },
      ],
      orders: [],
      tickets: [],
      draws: [],
      winners: [
        { id: 1, winner_name: 'Ganador 1er Premio · Gran Rifa', prize_title: 'Honda Accord 2021 — Premio Mayor', ticket_number: '0418', city: 'República Dominicana', story: 'Entrega oficial de llaves realizada en vivo por Víctor Peña Solutions con toda su documentación al día.', photo_url: 'assets/images/winner-vp-honda.jpg', won_date: 'Gran Rifa VP', is_published: 1 },
        { id: 2, winner_name: 'Ganador Oficial · VP Te Premia', prize_title: 'Smart TV Vizzion 55" 4K Google TV', ticket_number: '0192', city: 'República Dominicana', story: 'Televisor 55 pulgadas 4K sin bordes entregado personalmente en nuestra jornada oficial de premios.', photo_url: 'assets/images/winner-vp-tv55.jpg', won_date: 'Gran Rifa VP', is_published: 1 },
        { id: 3, winner_name: 'Ganadora 3er Lugar · Gran Rifa', prize_title: 'iPhone 17 Pro Max', ticket_number: '0307', city: 'República Dominicana', story: 'iPhone 17 Pro Max nuevo sellado de fábrica entregado en mano por Víctor Peña en nuestra Gran Rifa.', photo_url: 'assets/images/winner-vp-apple.jpg', won_date: 'Gran Rifa VP', is_published: 1 },
      ],
    };

    const seedOrders = [
      [1, 'Carlos Manuel Peralta', '8095551101', 'Santo Domingo', 8, 'Banreservas', 'TRF-882190', 'approved', 'transfer'],
      [1, 'María Fernanda Núñez', '8095551102', 'Santiago', 12, 'Banco Popular (RD$)', 'TRF-882191', 'approved', 'transfer'],
      [1, 'José Luis Santana', '8295551103', 'La Vega', 5, 'Banco BHD León', 'TRF-882192', 'approved', 'transfer'],
      [1, 'Yohanna Castillo', '9085551104', 'New Jersey, EE. UU.', 10, 'TD Bank', 'TRF-882193', 'approved', 'transfer'],
      [1, 'Edwin Vizcaíno', '8095551105', 'Puerto Plata', 6, 'Asociación Cibao', 'TRF-882194', 'approved', 'transfer'],
      [1, 'Diana Pérez Gómez', '8295551106', 'Nagua', 15, 'Banco Popular (RD$)', 'TRF-882195', 'approved', 'transfer'],
      [1, 'Ramón Alberto Mejía', '8095551108', 'Local / Presencial', 5, 'Efectivo en Local', 'EFECTIVO', 'approved', 'cash'],
      [1, 'Katerin Rosario', '8295551109', 'Local / Presencial', 10, 'Efectivo en Local', 'EFECTIVO', 'approved', 'cash'],
      [1, 'Randhall Luciano', '9175551107', 'Nueva York, EE. UU.', 5, 'Chase', 'TRF-882196', 'pending', 'transfer'],
    ];

    const dayOffsets = [0, 0, 1, 1, 2, 2, 0, 0, 0];
    const hourSlots = [20, 21, 19, 20, 15, 21, 10, 14, 18];
    const pad2 = (n) => String(n).padStart(2, '0');

    const promoterAssign = { 0: 1, 1: 1, 3: 2, 5: 2, 8: 1 };

    seedOrders.forEach(([rid, cname, cphone, ccity, qty, bank, ref, status, payMethod], idx) => {
      const raffle = state.raffles.find((r) => r.id === rid);
      const oid = state.nextId.order++;
      const dObj = new Date();
      dObj.setDate(dObj.getDate() - (dayOffsets[idx] ?? (idx % 6)));
      dObj.setHours(hourSlots[idx] ?? 20, (idx * 13) % 59, 0, 0);
      const createdAt = `${dObj.getFullYear()}-${pad2(dObj.getMonth() + 1)}-${pad2(dObj.getDate())} ${pad2(dObj.getHours())}:${pad2(dObj.getMinutes())}:00`;
      const totalAmount = raffle.ticket_price * qty;
      const pid = promoterAssign[idx] || null;
      const prom = pid ? state.promoters.find((p) => p.id === pid) : null;
      let commAmt = 0;
      if (prom) {
        commAmt = prom.commission_type === 'fixed'
          ? Number((qty * prom.commission_value).toFixed(2))
          : Number(((totalAmount * prom.commission_value) / 100).toFixed(2));
      }
      const isCash = payMethod === 'cash';
      const order = {
        id: oid,
        order_code: (isCash ? 'VP-EF' : 'VP-') + String(1001 + idx),
        raffle_id: rid,
        customer_name: cname,
        customer_phone: cphone,
        customer_phone_norm: normPhone(cphone),
        customer_city: ccity,
        quantity: qty,
        unit_price: raffle.ticket_price,
        total_amount: totalAmount,
        bank_name_snapshot: bank,
        payment_method: isCash ? 'cash' : 'transfer',
        cash_received: isCash ? totalAmount : null,
        cash_change: isCash ? 0 : null,
        sold_by: isCash ? 'admin' : '',
        transfer_reference: ref,
        receipt_url: '',
        status,
        admin_note: '',
        promoter_id: prom ? prom.id : null,
        promoter_code: prom ? prom.code : '',
        commission_amount: commAmt,
        created_at: createdAt,
      };
      state.orders.push(order);
      if (status === 'approved') {
        allocateInState(state, rid, oid, qty, cname, order.customer_phone_norm);
      }
    });

    // Ocultar 5 boletos premiados de RD$5,000 garantizando cero colisión con boletos ya vendidos
    const usedNums = new Set(state.tickets.filter((t) => t.raffle_id === 1).map((t) => t.ticket_number));
    const preferredGolden = [4712, 11385, 18940, 23607, 28491];
    state.goldenTickets = preferredGolden.map((cand, idx) => {
      let n = cand;
      let formatted = String(n).padStart(5, '0');
      while (usedNums.has(formatted)) {
        n = (n % 30000) + 1;
        formatted = String(n).padStart(5, '0');
      }
      usedNums.add(formatted);
      return {
        id: idx + 1,
        raffle_id: 1,
        ticket_number: formatted,
        prize_label: 'Bono Instantáneo RD$5,000',
        is_won: 0,
        won_order_id: null,
        winner_name: null,
        won_at: null,
      };
    });

    return state;
  }

  function allocateInState(state, raffleId, orderId, qty, cname, phoneNorm) {
    const raffle = state.raffles.find((r) => r.id === Number(raffleId));
    const used = new Set(state.tickets.filter((t) => t.raffle_id === raffle.id).map((t) => t.ticket_number));
    const available = [];
    for (let i = 1; i <= raffle.total_tickets; i++) {
      const num = String(i).padStart(raffle.ticket_digits, '0');
      if (!used.has(num)) available.push(num);
    }
    if (available.length < qty) {
      throw new Error(`Solo quedan ${available.length} boletos disponibles.`);
    }
    const picked = [];
    for (let k = 0; k < qty; k++) {
      const idx = k + cryptoRandomInt(available.length - k);
      const tmp = available[k];
      available[k] = available[idx];
      available[idx] = tmp;
      picked.push(available[k]);
    }
    picked.sort();
    picked.forEach((num) => {
      state.tickets.push({
        id: state.nextId.ticket++,
        raffle_id: raffle.id,
        order_id: orderId,
        ticket_number: num,
        customer_name: cname,
        customer_phone_norm: phoneNorm,
        assigned_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      });
    });
    return picked;
  }

  function maskPublicName(fullName) {
    const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length <= 1) return parts[0] || 'Participante';
    return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
  }

  async function sha256Hex(str) {
    try {
      const buf = new TextEncoder().encode(String(str));
      const hashBuf = await crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    } catch (_) {
      let h = 2166136261;
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      return ('00000000' + (h >>> 0).toString(16)).slice(-8).toUpperCase().repeat(8);
    }
  }

  function computeImageDhashFromDataUrl(dataUrl) {
    return new Promise((resolve) => {
      if (!dataUrl || typeof Image === 'undefined' || typeof document === 'undefined') return resolve('');
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 9;
          canvas.height = 8;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return resolve('');
          ctx.drawImage(img, 0, 0, 9, 8);
          const data = ctx.getImageData(0, 0, 9, 8).data;
          let hex = '';
          for (let y = 0; y < 8; y++) {
            let rowByte = 0;
            for (let x = 0; x < 8; x++) {
              const i1 = (y * 9 + x) * 4;
              const i2 = (y * 9 + x + 1) * 4;
              const g1 = Math.floor(0.299 * data[i1] + 0.587 * data[i1 + 1] + 0.114 * data[i1 + 2]);
              const g2 = Math.floor(0.299 * data[i2] + 0.587 * data[i2 + 1] + 0.114 * data[i2 + 2]);
              rowByte = (rowByte << 1) | (g1 > g2 ? 1 : 0);
            }
            hex += rowByte.toString(16).toUpperCase().padStart(2, '0');
          }
          resolve(hex.length === 16 ? hex : '');
        } catch (_) {
          resolve('');
        }
      };
      img.onerror = () => resolve('');
      img.src = dataUrl;
    });
  }

  function dhashHammingDistance(hexA, hexB) {
    if (!hexA || !hexB || hexA.length !== 16 || hexB.length !== 16) return 64;
    let dist = 0;
    for (let i = 0; i < 16; i += 2) {
      let x = parseInt(hexA.slice(i, i + 2), 16) ^ parseInt(hexB.slice(i, i + 2), 16);
      while (x > 0) {
        dist += x & 1;
        x >>= 1;
      }
    }
    return dist;
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed.promoters)) {
          parsed.promoters = [
            { id: 1, name: 'Carlos Influencer', code: 'carlos', phone: '8095558801', commission_type: 'pct', commission_value: 10, access_pin: '1234', is_active: 1 },
            { id: 2, name: 'María Ventas VIP', code: 'maria', phone: '8295558802', commission_type: 'fixed', commission_value: 15, access_pin: '5678', is_active: 1 },
          ];
        } else {
          parsed.promoters.forEach((p) => {
            if (!p.access_pin) {
              p.access_pin = p.code === 'maria' ? '5678' : '1234';
            }
          });
        }
        if (!Array.isArray(parsed.goldenTickets)) {
          parsed.goldenTickets = [
            { id: 1, raffle_id: 1, ticket_number: '04712', prize_label: 'Bono Instantáneo RD$5,000', is_won: 0, won_order_id: null, winner_name: null, won_at: null },
            { id: 2, raffle_id: 1, ticket_number: '11385', prize_label: 'Bono Instantáneo RD$5,000', is_won: 0, won_order_id: null, winner_name: null, won_at: null },
            { id: 3, raffle_id: 1, ticket_number: '18940', prize_label: 'Bono Instantáneo RD$5,000', is_won: 0, won_order_id: null, winner_name: null, won_at: null },
            { id: 4, raffle_id: 1, ticket_number: '23607', prize_label: 'Bono Instantáneo RD$5,000', is_won: 0, won_order_id: null, winner_name: null, won_at: null },
            { id: 5, raffle_id: 1, ticket_number: '28491', prize_label: 'Bono Instantáneo RD$5,000', is_won: 0, won_order_id: null, winner_name: null, won_at: null },
          ];
        }
        if (!Array.isArray(parsed.seals)) parsed.seals = [];
        if (parsed.settings && parsed.settings.show_top_buyers === undefined) {
          parsed.settings.show_top_buyers = '0';
          parsed.settings.top_buyers_prize_note = 'El mayor comprador acumulado recibe un premio especial sorpresa.';
        }
        if (parsed.settings && parsed.settings.block_duplicate_receipts === undefined) {
          parsed.settings.block_duplicate_receipts = '1';
        }
        if (!parsed.adminAuth || typeof parsed.adminAuth !== 'object') {
          parsed.adminAuth = { username: 'admin', password: 'admin123', failedAttempts: 0, lockedUntil: 0 };
        }
        if (!Array.isArray(parsed.securityLogs)) {
          parsed.securityLogs = [
            { id: 2, event_type: 'order_approved', ip_address: '127.0.0.1', actor: 'admin', detail: 'Asignación CSPRNG verificada sin duplicados', created_at: new Date(Date.now() - 3600000).toISOString().slice(0, 19).replace('T', ' ') },
            { id: 1, event_type: 'rate_limit_blocked', ip_address: '198.51.100.42', actor: 'Sistema', detail: 'Protección anti-fuerza bruta activa (máx. 5 intentos fallidos)', created_at: new Date(Date.now() - 7200000).toISOString().slice(0, 19).replace('T', ' ') },
          ];
        }
        if (parsed.nextId) {
          parsed.nextId.promoter = parsed.nextId.promoter || 10;
          parsed.nextId.golden = parsed.nextId.golden || 10;
          parsed.nextId.seal = parsed.nextId.seal || 10;
        }
        return parsed;
      }
    } catch (_) {}
    const fresh = buildInitialState();
    fresh.nextId.promoter = 10;
    fresh.nextId.golden = 10;
    fresh.nextId.seal = 10;
    save(fresh);
    return fresh;
  }

  function save(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('No se pudo guardar en localStorage:', e);
    }
  }

  function reset() {
    localStorage.removeItem(STORAGE_KEY);
    setSessionAuthed(false);
    return load();
  }

  function fileToDataUrl(file) {
    return new Promise((resolve) => {
      if (!file || !(file instanceof File) || file.size === 0) return resolve('');
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  }

  function enrichRaffles(state) {
    return state.raffles.map((r) => {
      const sold = state.tickets.filter((t) => t.raffle_id === r.id).length;
      const pending = state.orders
        .filter((o) => o.raffle_id === r.id && o.status === 'pending')
        .reduce((a, b) => a + Number(b.quantity), 0);
      const goldenHiddenPrizes = (state.goldenTickets || [])
        .filter((g) => g.raffle_id === r.id && !g.is_won)
        .map((g) => String(g.prize_label || 'Premio Instantáneo'));
      const goldenRem = goldenHiddenPrizes.length;
      const goldenWon = (state.goldenTickets || [])
        .filter((g) => g.raffle_id === r.id && g.is_won)
        .map((g) => ({ ticket_number: g.ticket_number, prize_label: g.prize_label, winner_name: maskPublicName(g.winner_name), won_at: g.won_at }));
      const rawPct = Math.min(100, (sold / Math.max(1, r.total_tickets)) * 100);
      const percentSold = rawPct > 0 && rawPct < 1 ? Number(rawPct.toFixed(2)) : Number(rawPct.toFixed(1));
      const rOrders = state.orders.filter((o) => o.raffle_id === r.id);
      const revApproved = rOrders.filter((o) => o.status === 'approved').reduce((s, o) => s + Number(o.total_amount || 0), 0);
      const revPending = rOrders.filter((o) => o.status === 'pending').reduce((s, o) => s + Number(o.total_amount || 0), 0);
      const commTotal = rOrders.filter((o) => o.status === 'approved').reduce((s, o) => s + Number(o.commission_amount || 0), 0);
      const uniqueBuyers = new Set(state.tickets.filter((t) => t.raffle_id === r.id).map((t) => t.customer_phone_norm || t.customer_name)).size;
      const drawsCount = state.draws.filter((d) => d.raffle_id === r.id).length;
      const available = Math.max(0, r.total_tickets - sold - pending);
      const isLive = Boolean(r.is_drawing_live) && r.status === 'active';
      const prizes = normalizeRafflePrizes(r);
      return {
        ...r,
        prizes,
        prizes_count: prizes.length,
        sold_count: sold,
        pending_count: pending,
        available_count: available,
        is_sold_out: (sold >= Number(r.total_tickets || 1) || available <= 0),
        percent_sold: percentSold,
        revenue_approved: revApproved,
        revenue_pending: revPending,
        commission_total: commTotal,
        unique_buyers: uniqueBuyers,
        draws_count: drawsCount,
        early_draw_enabled: Boolean(r.early_draw_enabled),
        early_draw_at: String(r.early_draw_at || ''),
        is_drawing_live: isLive,
        live_draw_started_at: String(r.live_draw_started_at || ''),
        golden_remaining: goldenRem,
        golden_hidden_prizes: goldenHiddenPrizes,
        golden_won: goldenWon,
      };
    });
  }

  function buildTopBuyers(state) {
    const out = {};
    state.raffles.forEach((r) => {
      const map = new Map();
      state.tickets.filter((t) => t.raffle_id === r.id).forEach((t) => {
        const key = t.customer_phone_norm || t.customer_name;
        const cur = map.get(key) || { name: maskPublicName(t.customer_name), tickets: 0 };
        cur.tickets += 1;
        map.set(key, cur);
      });
      out[r.id] = Array.from(map.values()).sort((a, b) => b.tickets - a.tickets).slice(0, 5);
    });
    return out;
  }

  async function handle(endpoint, action, payload) {
    const state = load();

    if (endpoint === 'auth') {
      const auth = state.adminAuth || { username: 'admin', password: 'admin123', failedAttempts: 0, lockedUntil: 0 };
      state.adminAuth = auth;

      if (action === 'me') {
        const authed = isSessionAuthed();
        return {
          ok: true,
          authenticated: authed,
          admin: authed ? { id: 1, username: auth.username, name: 'Administrador' } : null,
        };
      }
      if (action === 'login') {
        const now = Date.now();
        if (auth.lockedUntil && auth.lockedUntil > now) {
          const secs = Math.ceil((auth.lockedUntil - now) / 1000);
          return { ok: false, error: `Demasiados intentos fallidos. Acceso bloqueado temporalmente (${secs}s).` };
        }
        const userIn = String(payload.username || '').trim();
        const passIn = String(payload.password || '');
        if (!userIn || !passIn) {
          return { ok: false, error: 'Ingresa tu usuario y contraseña.' };
        }
        if (userIn.toLowerCase() !== String(auth.username).toLowerCase() || passIn !== String(auth.password)) {
          auth.failedAttempts = Number(auth.failedAttempts || 0) + 1;
          if (auth.failedAttempts >= 5) {
            auth.lockedUntil = now + 60 * 1000;
            auth.failedAttempts = 0;
            pushSecLog(state, 'rate_limit_blocked', userIn, 'Bloqueo temporal (60s) tras 5 intentos fallidos de acceso');
            save(state);
            return { ok: false, error: 'Acceso bloqueado por 60 segundos tras 5 intentos fallidos.' };
          }
          const left = 5 - auth.failedAttempts;
          pushSecLog(state, 'login_failed', userIn, `Contraseña o usuario incorrecto (${left} intentos restantes)`);
          save(state);
          return { ok: false, error: `Usuario o contraseña incorrectos. Te quedan ${left} intento${left === 1 ? '' : 's'}.` };
        }
        auth.failedAttempts = 0;
        auth.lockedUntil = 0;
        setSessionAuthed(true);
        pushSecLog(state, 'login_success', auth.username, 'Inicio de sesión verificado en Panel Administrativo');
        save(state);
        return { ok: true, authenticated: true, admin: { id: 1, username: auth.username, name: 'Administrador' } };
      }
      if (action === 'logout') {
        setSessionAuthed(false);
        pushSecLog(state, 'logout', auth.username, 'Cierre de sesión administrativo');
        save(state);
        return { ok: true };
      }
      if (action === 'change_password') {
        if (!isSessionAuthed()) {
          return { ok: false, error: 'Debes iniciar sesión para cambiar la contraseña.' };
        }
        if (String(payload.current_password || '') !== String(auth.password)) {
          return { ok: false, error: 'La contraseña actual es incorrecta.' };
        }
        if (!payload.new_password || String(payload.new_password).length < 8) {
          return { ok: false, error: 'La nueva contraseña debe tener mínimo 8 caracteres.' };
        }
        auth.password = String(payload.new_password);
        pushSecLog(state, 'password_changed', auth.username, 'Contraseña de administrador actualizada');
        save(state);
        return { ok: true, message: 'Contraseña actualizada correctamente.' };
      }
      return { ok: true };
    }

    if (endpoint === 'public') {
      if (action === 'bootstrap') {
        const raffles = enrichRaffles(state).filter((r) => r.status !== 'paused');
        return {
          ok: true,
          settings: state.settings,
          raffles,
          top_buyers: buildTopBuyers(state),
          banks: state.banks.filter((b) => b.is_active),
          winners: state.winners.filter((w) => w.is_published),
          stats: {
            tickets_sold: state.tickets.length,
            winners_count: state.winners.length,
          },
        };
      }
      if (action === 'live_status') {
        const raffles = enrichRaffles(state).filter((r) => r.status !== 'paused');
        const statuses = raffles.map((r) => ({
          id: r.id,
          title: r.title,
          status: r.status,
          sold_count: r.sold_count,
          available_count: r.available_count,
          is_sold_out: r.is_sold_out,
          is_drawing_live: Boolean(r.is_drawing_live) && r.status === 'active',
          live_draw_started_at: r.live_draw_started_at || '',
        }));
        return {
          ok: true,
          live_raffles: statuses.filter((s) => s.is_drawing_live),
          raffles_status: statuses,
        };
      }
      if (action === 'create_order') {
        if (String(state.settings.maintenance_mode || '0') === '1') {
          return { ok: false, error: 'La tienda está en mantenimiento temporalmente.' };
        }
        const fd = payload instanceof FormData ? payload : null;
        const get = (k) => (fd ? fd.get(k) : payload[k]);
        const rid = Number(get('raffle_id'));
        const raffle = state.raffles.find((r) => r.id === rid);
        if (!raffle || raffle.status !== 'active') {
          return { ok: false, error: 'Esta rifa ya finalizó o no está disponible en este momento.' };
        }
        if (raffle.is_drawing_live) {
          return { ok: false, error: 'Esta rifa se está sorteando EN VIVO en este momento y ya no acepta nuevas compras.' };
        }
        const soldNow = state.tickets.filter((t) => t.raffle_id === rid).length;
        const pendNow = state.orders
          .filter((o) => o.raffle_id === rid && o.status === 'pending')
          .reduce((a, b) => a + Number(b.quantity), 0);
        const totalCap = Math.max(1, Number(raffle.total_tickets || 1));
        if (soldNow >= totalCap) {
          return { ok: false, error: '¡Esta rifa llegó al 100% de boletos vendidos! Ya no acepta nuevas compras.' };
        }
        const availNow = totalCap - (soldNow + pendNow);
        const qty = Number(get('quantity'));
        if (availNow <= 0) {
          return { ok: false, error: '¡Todos los boletos de esta rifa están agotados o reservados al 100%! Ya no acepta compras.' };
        }
        const minT = Math.max(1, Number(raffle.min_tickets || 1));
        const effectiveMin = Math.min(minT, availNow);
        const maxT = Math.max(effectiveMin, Number(raffle.max_tickets || 200));
        if (!Number.isFinite(qty) || qty < effectiveMin) {
          return { ok: false, error: `La compra mínima para esta rifa es de ${effectiveMin} ${effectiveMin === 1 ? 'boleto' : 'boletos'}.` };
        }
        if (qty > maxT) {
          return { ok: false, error: `El máximo por pedido es de ${maxT} boletos.` };
        }
        if (qty > availNow) {
          return { ok: false, error: `Solo quedan ${availNow} boletos disponibles para reservar.` };
        }
        const cname = String(get('customer_name') || '').trim();
        const cphone = String(get('customer_phone') || '').trim();
        const ccity = String(get('customer_city') || '').trim();
        const bankId = Number(get('bank_account_id') || 0);
        const ref = String(get('transfer_reference') || '').trim();
        const promCodeIn = String(get('promoter_code') || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
        const receiptFile = fd ? fd.get('receipt') : null;
        const receiptUrl = await fileToDataUrl(receiptFile);

        if (!cname || normPhone(cphone).length < 7) {
          return { ok: false, error: 'Completa tu nombre y WhatsApp válido.' };
        }
        if (!receiptUrl && !ref) {
          return { ok: false, error: 'Adjunta la foto o captura de tu comprobante de pago.' };
        }

        const combo = (raffle.combos || []).find((c) => Number(c.qty) === qty);
        const disc = combo ? Number(combo.discount_pct || 0) : 0;
        const total = Math.round(raffle.ticket_price * qty * (1 - disc / 100) * 100) / 100;
        const bank = state.banks.find((b) => b.id === bankId);
        const oid = state.nextId.order++;
        const prefix = String(state.settings.order_prefix || 'ORD-').replace(/[^A-Z0-9_-]/gi, '').toUpperCase() || 'ORD-';
        const code = prefix + String(Math.floor(100000 + Math.random() * 899999));

        // Detección antifraude de 2 capas: SHA-256 exacta + Huella visual perceptual dHash
        const receiptHash = receiptUrl ? await sha256Hex(receiptUrl) : '';
        const receiptPhash = receiptUrl ? await computeImageDhashFromDataUrl(receiptUrl) : (String(get('receipt_phash') || '').trim());
        let duplicateOf = null;
        let duplicateSimilarity = 0;
        let duplicateReason = null;
        let isHardDuplicate = false;

        const chronologicalOrders = state.orders.slice().reverse();
        if (receiptHash) {
          const dupImg = chronologicalOrders.find((o) => o.status !== 'rejected' && o.receipt_hash === receiptHash);
          if (dupImg) {
            duplicateOf = dupImg.order_code;
            duplicateSimilarity = 100;
            duplicateReason = 'exact_file';
            isHardDuplicate = true;
          }
        }
        if (!duplicateOf && receiptPhash) {
          let bestDist = 64;
          let bestOrder = null;
          for (const prev of chronologicalOrders) {
            if (prev.status === 'rejected' || !prev.receipt_phash) continue;
            const d = dhashHammingDistance(receiptPhash, prev.receipt_phash);
            if (d < bestDist) {
              bestDist = d;
              bestOrder = prev;
            }
          }
          if (bestOrder && bestDist <= 7) {
            duplicateOf = bestOrder.order_code;
            duplicateSimilarity = Math.round(((64 - bestDist) / 64) * 100);
            duplicateReason = 'visual_match';
            isHardDuplicate = bestDist <= 4;
          }
        }
        if (!duplicateOf && ref) {
          const dupRef = chronologicalOrders.find((o) => o.status !== 'rejected' && String(o.transfer_reference || '').toLowerCase() === ref.toLowerCase());
          if (dupRef) {
            duplicateOf = dupRef.order_code;
            duplicateSimilarity = 100;
            duplicateReason = 'reference';
            isHardDuplicate = true;
          }
        }

        const blockDuplicates = String(state.settings.block_duplicate_receipts ?? '1') === '1';
        if (isHardDuplicate && blockDuplicates && duplicateOf) {
          const reasonLabel = duplicateReason === 'exact_file'
            ? 'archivo idéntico'
            : (duplicateReason === 'visual_match' ? 'captura visualmente repetida' : 'referencia repetida');
          pushSecLog(
            state,
            'duplicate_receipt_blocked',
            cname,
            `Bloqueado automáticamente (${cphone}): ${reasonLabel} (${duplicateSimilarity}%) coincide con ${duplicateOf}`
          );
          save(state);
          return {
            ok: false,
            duplicate_blocked: true,
            duplicate_of_code: duplicateOf,
            duplicate_similarity: duplicateSimilarity,
            duplicate_reason: duplicateReason,
            error: `Comprobante repetido detectado automáticamente (${duplicateSimilarity}% de coincidencia). Esta captura ya fue utilizada en otro pedido. Sube la foto original de una transferencia nueva.`,
          };
        }

        // Atribución de promotor y comisión
        let promId = null, promCode = null, commAmt = 0;
        if (promCodeIn) {
          const prom = (state.promoters || []).find((p) => p.is_active && String(p.code).toLowerCase() === promCodeIn);
          if (prom) {
            promId = prom.id;
            promCode = prom.code;
            commAmt = prom.commission_type === 'fixed'
              ? Math.round(prom.commission_value * qty * 100) / 100
              : Math.round(total * (prom.commission_value / 100) * 100) / 100;
          }
        }

        const order = {
          id: oid,
          order_code: code,
          raffle_id: rid,
          customer_name: cname,
          customer_phone: cphone,
          customer_phone_norm: normPhone(cphone),
          customer_city: ccity,
          quantity: qty,
          unit_price: raffle.ticket_price,
          total_amount: total,
          bank_account_id: bankId,
          bank_name_snapshot: bank ? bank.bank_name : 'Transferencia Bancaria',
          transfer_reference: ref,
          receipt_url: receiptUrl,
          receipt_hash: receiptHash,
          receipt_phash: receiptPhash,
          duplicate_of_code: duplicateOf,
          duplicate_similarity: duplicateSimilarity,
          duplicate_reason: duplicateReason,
          promoter_id: promId,
          promoter_code: promCode,
          commission_amount: commAmt,
          status: 'pending',
          admin_note: '',
          created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
        };
        state.orders.unshift(order);
        if (duplicateOf) {
          pushSecLog(
            state,
            'duplicate_receipt_detected',
            cname,
            `Pedido ${code} marcado por similitud (${duplicateSimilarity}% - ${duplicateReason}) con ${duplicateOf}`
          );
        }
        save(state);
        return { ok: true, order: { ...order, raffle_title: raffle.title, bank_name: order.bank_name_snapshot } };
      }
      if (action === 'verify_tickets') {
        const norm = normPhone(payload.phone);
        if (norm.length < 7) return { ok: false, error: 'Ingresa un número de WhatsApp válido.' };
        const orders = state.orders
          .filter((o) => o.customer_phone_norm === norm)
          .map((o) => {
            const raffle = state.raffles.find((r) => r.id === o.raffle_id) || {};
            const tickets = state.tickets.filter((t) => t.order_id === o.id).map((t) => t.ticket_number).sort();
            const goldenHits = (state.goldenTickets || [])
              .filter((g) => g.won_order_id === o.id && g.is_won)
              .map((g) => ({ ticket_number: g.ticket_number, prize_label: g.prize_label }));
            return { ...o, raffle_title: raffle.title || 'Rifa', raffle_image: raffle.image_url || 'assets/images/prize-pickup.jpg', draw_date: raffle.draw_date || '', tickets, golden_hits: goldenHits };
          });
        const totalApproved = orders.reduce((s, o) => s + o.tickets.length, 0);
        return { ok: true, phone_norm: norm, total_approved_tickets: totalApproved, orders };
      }
    }

    if (endpoint === 'admin') {
      if (!isSessionAuthed()) {
        return { ok: false, error: 'Acceso denegado. Inicia sesión como administrador.' };
      }
      if (action === 'dashboard') {
        const raffles = enrichRaffles(state);
        const orders = state.orders.map((o) => {
          const r = state.raffles.find((x) => x.id === o.raffle_id);
          const oTicks = state.tickets.filter((t) => t.order_id === o.id);
          const printedCnt = oTicks.filter((t) => Boolean(t.printed_at) || Number(t.print_count || 0) > 0).length;
          return {
            ...o,
            raffle_title: r ? r.title : 'Rifa',
            raffle_image: r ? r.image_url : 'assets/images/prize-pickup.jpg',
            draw_date: r ? r.draw_date : '',
            tickets: oTicks.map((t) => t.ticket_number).sort(),
            printed_tickets_count: printedCnt,
            unprinted_tickets_count: Math.max(0, oTicks.length - printedCnt),
          };
        });
        const draws = state.draws.map((d) => {
          const r = state.raffles.find((x) => x.id === d.raffle_id);
          return { ...d, raffle_title: r ? r.title : 'Rifa' };
        });
        const promoters = (state.promoters || []).map((p) => {
          const pOrders = state.orders.filter((o) => o.promoter_id === p.id && o.status === 'approved');
          return {
            ...p,
            orders_count: pOrders.length,
            tickets_sold: pOrders.reduce((s, o) => s + Number(o.quantity), 0),
            sales_total: pOrders.reduce((s, o) => s + Number(o.total_amount), 0),
            commission_total: pOrders.reduce((s, o) => s + Number(o.commission_amount || 0), 0),
          };
        });
        const goldenTickets = (state.goldenTickets || []).map((g) => {
          const r = state.raffles.find((x) => x.id === g.raffle_id);
          return { ...g, raffle_title: r ? r.title : 'Rifa' };
        });
        const authUser = (state.adminAuth && state.adminAuth.username) || 'admin';
        const approvedOrders = state.orders.filter((o) => o.status === 'approved');
        const approvedRev = approvedOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
        const cashOrders = approvedOrders.filter((o) => (o.payment_method || 'transfer') === 'cash');
        const cashRev = cashOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
        const transferRev = Math.max(0, approvedRev - cashRev);
        const cashTicketsSold = cashOrders.reduce((s, o) => s + Number(o.quantity || 0), 0);
        const todayStr = new Date().toISOString().slice(0, 10);
        const cashTodayOrders = cashOrders.filter((o) => String(o.created_at || '').slice(0, 10) === todayStr);
        const cashTodayRev = cashTodayOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
        const dailyMap = new Map();
        cashOrders.forEach((o) => {
          const dKey = String(o.created_at || todayStr).slice(0, 10);
          const row = dailyMap.get(dKey) || { date: dKey, sales_count: 0, tickets_count: 0, total_cash: 0 };
          row.sales_count += 1;
          row.tickets_count += Number(o.quantity || 0);
          row.total_cash += Number(o.total_amount || 0);
          dailyMap.set(dKey, row);
        });
        const cashDaily = Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60);

        const unprintedTicketsList = state.tickets.filter((t) => !(Boolean(t.printed_at) || Number(t.print_count || 0) > 0));
        const unprintedOrdersSet = new Set(unprintedTicketsList.map((t) => t.order_id));
        const unprintedRaffleObj = state.raffles.find((r) => r.status === 'active' && unprintedTicketsList.some((t) => Number(t.raffle_id) === Number(r.id)))
          || state.raffles.find((r) => unprintedTicketsList.some((t) => Number(t.raffle_id) === Number(r.id)));

        return {
          ok: true,
          admin: { id: 1, username: authUser, name: 'Administrador' },
          settings: state.settings,
          diagnostics: {
            php_version: 'Modo Demo (Navegador)',
            db_driver: 'LOCALSTORAGE',
            config_installed: true,
            install_php_exists: false,
            uploads_writable: true,
            gd_enabled: true,
            csrf_enabled: true,
            rate_limit_enabled: true,
            server_time: new Date().toISOString().slice(0, 19).replace('T', ' '),
          },
          security_logs: state.securityLogs || [],
          kpis: {
            pending_orders: state.orders.filter((o) => o.status === 'pending').length,
            approved_revenue: approvedRev,
            cash_revenue: cashRev,
            transfer_revenue: transferRev,
            cash_today_revenue: cashTodayRev,
            cash_today_count: cashTodayOrders.length,
            cash_sales_count: cashOrders.length,
            cash_tickets_sold: cashTicketsSold,
            tickets_sold: state.tickets.length,
            unprinted_tickets: unprintedTicketsList.length,
            unprinted_orders: unprintedOrdersSet.size,
            unprinted_raffle_id: unprintedRaffleObj ? unprintedRaffleObj.id : 0,
            active_raffles: state.raffles.filter((r) => r.status === 'active').length,
          },
          cash_daily: cashDaily,
          raffles,
          orders,
          banks: state.banks,
          winners: state.winners,
          draws,
          promoters,
          golden_tickets: goldenTickets,
        };
      }
      if (action === 'save_settings') {
        const fd = payload instanceof FormData ? payload : null;
        if (fd) {
          for (const [k, v] of fd.entries()) {
            if (typeof v === 'string' && k in state.settings) state.settings[k] = v;
          }
          const logo = await fileToDataUrl(fd.get('logo_file'));
          if (logo) state.settings.logo_url = logo;
          const logoDark = await fileToDataUrl(fd.get('logo_dark_file'));
          if (logoDark) state.settings.logo_dark_url = logoDark;
          const fav = await fileToDataUrl(fd.get('favicon_file'));
          if (fav) state.settings.favicon_url = fav;
          if (fd.get('clear_logo')) state.settings.logo_url = '';
          if (fd.get('clear_logo_dark')) state.settings.logo_dark_url = '';
          if (fd.get('clear_favicon')) state.settings.favicon_url = '';
        } else {
          Object.keys(payload || {}).forEach((k) => {
            if (k in state.settings) state.settings[k] = String(payload[k]);
          });
        }
        save(state);
        return { ok: true, settings: state.settings };
      }
      if (action === 'export_tickets_rows') {
        const rid = Number(payload.raffle_id || 0);
        const rows = state.tickets
          .filter((t) => !rid || t.raffle_id === rid)
          .map((t) => {
            const o = state.orders.find((x) => x.id === t.order_id) || {};
            const r = state.raffles.find((x) => x.id === t.raffle_id) || {};
            return [r.title || '', t.ticket_number, o.order_code || '', t.customer_name, o.customer_phone || '', o.customer_city || '', o.bank_name_snapshot || '', o.total_amount || 0, t.assigned_at || ''];
          });
        return { ok: true, rows };
      }
      if (action === 'review_order') {
        const o = state.orders.find((x) => x.id === Number(payload.order_id));
        if (!o) return { ok: false, error: 'Pedido no encontrado.' };
        if (o.status !== 'pending') return { ok: false, error: 'Este pedido ya fue revisado.' };
        let tickets = [];
        const goldenHits = [];
        if (payload.decision === 'approved') {
          tickets = allocateInState(state, o.raffle_id, o.id, o.quantity, o.customer_name, o.customer_phone_norm);
          tickets.forEach((tnum) => {
            const g = (state.goldenTickets || []).find((x) => x.raffle_id === o.raffle_id && x.ticket_number === tnum && !x.is_won);
            if (g) {
              g.is_won = 1;
              g.won_order_id = o.id;
              g.winner_name = o.customer_name;
              g.won_at = new Date().toISOString().slice(0, 19).replace('T', ' ');
              goldenHits.push({ ticket_number: g.ticket_number, prize_label: g.prize_label });
            }
          });
        }
        o.status = payload.decision;
        o.admin_note = payload.admin_note || '';
        save(state);
        return { ok: true, order_id: o.id, status: o.status, tickets, golden_hits: goldenHits };
      }
      if (action === 'save_promoter') {
        const id = Number(payload.id || 0);
        const code = String(payload.code || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
        if (!payload.name || !code) return { ok: false, error: 'Nombre y código son obligatorios.' };
        const existing = id ? (state.promoters || []).find((p) => p.id === id) : null;
        let accessPin = String(payload.access_pin || '').trim().replace(/[^0-9a-zA-Z]/g, '').slice(0, 12);
        if (!accessPin) {
          accessPin = (existing && existing.access_pin) ? existing.access_pin : String(1000 + cryptoRandomInt(9000));
        }
        const obj = {
          id: id || state.nextId.promoter++,
          name: String(payload.name).trim(),
          code,
          phone: String(payload.phone || '').trim(),
          commission_type: payload.commission_type === 'fixed' ? 'fixed' : 'pct',
          commission_value: Number(payload.commission_value || 10),
          access_pin: accessPin,
          is_active: 1,
        };
        if (id) {
          const idx = state.promoters.findIndex((p) => p.id === id);
          if (idx >= 0) state.promoters[idx] = obj;
        } else {
          state.promoters.unshift(obj);
        }
        save(state);
        return { ok: true, id: obj.id, access_pin: obj.access_pin };
      }
      if (action === 'delete_promoter') {
        state.promoters = (state.promoters || []).filter((p) => p.id !== Number(payload.id));
        save(state);
        return { ok: true };
      }
      if (action === 'save_golden_ticket') {
        const rid = Number(payload.raffle_id);
        const r = state.raffles.find((x) => x.id === rid);
        if (!r) return { ok: false, error: 'Rifa no encontrada.' };
        const n = Number(String(payload.ticket_number || '').replace(/\D+/g, ''));
        if (!n || n < 1 || n > r.total_tickets) return { ok: false, error: `Número fuera de rango (1-${r.total_tickets}).` };
        const formatted = String(n).padStart(r.ticket_digits || 4, '0');
        if (!Array.isArray(state.goldenTickets)) state.goldenTickets = [];
        if (state.goldenTickets.some((g) => g.raffle_id === rid && g.ticket_number === formatted)) {
          return { ok: false, error: `El boleto #${formatted} ya está registrado como premiado en esta rifa.` };
        }
        if (!state.nextId) state.nextId = {};
        if (!state.nextId.golden) state.nextId.golden = 10;
        state.goldenTickets.unshift({
          id: state.nextId.golden++,
          raffle_id: rid,
          ticket_number: formatted,
          prize_label: String(payload.prize_label || 'Premio Instantáneo').trim(),
          is_won: 0,
          won_order_id: null,
          winner_name: null,
          won_at: null,
        });
        save(state);
        return { ok: true, ticket_number: formatted };
      }
      if (action === 'delete_golden_ticket') {
        state.goldenTickets = (state.goldenTickets || []).filter((g) => g.id !== Number(payload.id));
        save(state);
        return { ok: true };
      }
      if (action === 'save_raffle') {
        const fd = payload instanceof FormData ? payload : null;
        const get = (k, def = '') => (fd ? (fd.get(k) ?? def) : (payload[k] ?? def));
        const id = Number(get('id', 0));
        const imgUp = fd ? await fileToDataUrl(fd.get('image_file')) : '';
        let combos = [];
        try { combos = JSON.parse(String(get('combos_json', '[]'))); } catch (_) {}
        if (!Array.isArray(combos) || combos.length === 0) {
          combos = [
            { qty: 2, label: 'Básico', badge: '', discount_pct: 0 },
            { qty: 5, label: 'Popular', badge: 'Más elegido', discount_pct: 0 },
            { qty: 10, label: 'Pro', badge: '10% OFF', discount_pct: 10 },
            { qty: 25, label: 'VIP', badge: '15% OFF', discount_pct: 15 },
          ];
        }
        const titleVal = String(get('title', '')).trim();
        const prizesList = normalizeRafflePrizes({
          title: titleVal,
          prizes_count: Number(get('prizes_count', 1)),
          prizes_json: String(get('prizes_json', '')),
        });
        const totalTicketsVal = Math.max(10, Number(get('total_tickets', 1000)) || 1000);
        const minTicketsVal = Math.max(1, Math.min(totalTicketsVal, Number(get('min_tickets', 1)) || 1));
        const maxTicketsVal = Math.max(minTicketsVal, Number(get('max_tickets', Math.max(200, minTicketsVal))) || 200);
        const obj = {
          id: id || state.nextId.raffle++,
          slug: String(get('title', 'rifa')).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          title: titleVal,
          category: String(get('category', 'autos')),
          description: String(get('description', '')).trim(),
          image_url: imgUp || String(get('image_url', 'assets/images/prize-pickup.jpg')),
          ticket_price: Number(get('ticket_price', 100)),
          total_tickets: totalTicketsVal,
          ticket_digits: Number(get('ticket_digits', 4)),
          min_tickets: minTicketsVal,
          max_tickets: maxTicketsVal,
          combos,
          draw_date: String(get('draw_date', 'Por confirmar')),
          status: String(get('status', 'active')),
          is_featured: Boolean(get('is_featured', '')),
          urn_mode: String(get('urn_mode', 'inherit')),
          prizes: prizesList,
          prizes_count: prizesList.length,
        };
        if (id) {
          const idx = state.raffles.findIndex((r) => r.id === id);
          if (idx >= 0) state.raffles[idx] = obj;
        } else {
          state.raffles.unshift(obj);
        }
        save(state);
        return { ok: true, id: obj.id };
      }
      if (action === 'delete_raffle') {
        state.raffles = state.raffles.filter((r) => r.id !== Number(payload.id));
        save(state);
        return { ok: true };
      }
      if (action === 'set_raffle_status') {
        const rid = Number(payload.id);
        const st = String(payload.status || '');
        if (!['active', 'paused', 'completed'].includes(st)) return { ok: false, error: 'Estado inválido.' };
        const r = state.raffles.find((x) => x.id === rid);
        if (!r) return { ok: false, error: 'Rifa no encontrada.' };
        r.status = st;
        save(state);
        return { ok: true, id: rid, status: st };
      }
      if (action === 'raffle_dossier') {
        const rid = Number(payload.raffle_id);
        const r = state.raffles.find((x) => x.id === rid);
        if (!r) return { ok: false, error: 'Rifa no encontrada.' };
        const rOrdersRaw = state.orders.filter((o) => o.raffle_id === rid).sort((a, b) => b.id - a.id);
        let printedCount = 0;
        const soldTickets = state.tickets
          .filter((t) => t.raffle_id === rid)
          .sort((a, b) => String(a.ticket_number).localeCompare(String(b.ticket_number)))
          .map((t) => {
            const o = rOrdersRaw.find((x) => x.id === t.order_id) || {};
            const pCount = Number(t.print_count || 0);
            const pAt = t.printed_at || null;
            if (pAt || pCount > 0) printedCount++;
            return {
              id: t.id,
              order_id: t.order_id,
              order_code: o.order_code || '',
              ticket_number: t.ticket_number,
              customer_name: t.customer_name,
              customer_phone: o.customer_phone || t.customer_phone_norm || '',
              customer_city: o.customer_city || '',
              assigned_at: t.assigned_at || o.created_at || '',
              printed_at: pAt,
              print_count: pCount,
            };
          });

        let revApproved = 0, revCash = 0, revTransfer = 0, revPending = 0, commTotal = 0;
        let ordersApproved = 0, ordersPending = 0, ordersRejected = 0, pendingQty = 0;
        const pMap = new Map();
        const prMap = new Map();
        const orders = rOrdersRaw.map((o) => {
          const tks = soldTickets.filter((t) => t.order_id === o.id).map((t) => t.ticket_number);
          const amt = Number(o.total_amount || 0);
          const comm = Number(o.commission_amount || 0);
          const isCash = (o.payment_method || 'transfer') === 'cash';
          if (o.status === 'approved') {
            ordersApproved++;
            revApproved += amt;
            if (isCash) revCash += amt;
            else revTransfer += amt;
            commTotal += comm;
            const pkey = o.customer_phone_norm || String(o.customer_name || '').toLowerCase();
            const cur = pMap.get(pkey) || {
              customer_name: o.customer_name,
              customer_phone: o.customer_phone,
              customer_city: o.customer_city || '',
              orders_count: 0,
              tickets_count: 0,
              total_spent: 0,
              tickets: [],
              last_order_at: o.created_at || '',
            };
            cur.orders_count += 1;
            cur.tickets_count += tks.length;
            cur.total_spent += amt;
            cur.tickets.push(...tks);
            pMap.set(pkey, cur);

            if (o.promoter_code) {
              const pc = o.promoter_code;
              const pr = prMap.get(pc) || { code: pc, orders_count: 0, tickets_sold: 0, sales_total: 0, commission_total: 0 };
              pr.orders_count += 1;
              pr.tickets_sold += Number(o.quantity || 0);
              pr.sales_total += amt;
              pr.commission_total += comm;
              prMap.set(pc, pr);
            }
          } else if (o.status === 'pending') {
            ordersPending++;
            revPending += amt;
            pendingQty += Number(o.quantity || 0);
          } else {
            ordersRejected++;
          }
          return { ...o, raffle_title: r.title, tickets: tks };
        });

        const participants = Array.from(pMap.values())
          .map((p) => ({ ...p, tickets: p.tickets.sort() }))
          .sort((a, b) => b.tickets_count - a.tickets_count);
        const promoterStats = Array.from(prMap.values()).sort((a, b) => b.sales_total - a.sales_total);
        const total = Math.max(1, Number(r.total_tickets || 1));
        const sold = soldTickets.length;
        const rawPct = Math.min(100, (sold / total) * 100);
        const pct = rawPct > 0 && rawPct < 1 ? Number(rawPct.toFixed(2)) : Number(rawPct.toFixed(1));
        const prizesList = normalizeRafflePrizes(r);

        return {
          ok: true,
          raffle: { ...r, prizes: prizesList, prizes_count: prizesList.length },
          summary: {
            revenue_approved: revApproved,
            revenue_cash: revCash,
            revenue_transfer: revTransfer,
            revenue_pending: revPending,
            commission_total: commTotal,
            net_revenue: Math.max(0, revApproved - commTotal),
            sold_count: sold,
            printed_count: printedCount,
            unprinted_count: Math.max(0, sold - printedCount),
            pending_count: pendingQty,
            available_count: Math.max(0, total - sold - pendingQty),
            total_tickets: total,
            percent_sold: pct,
            unique_buyers: participants.length,
            orders_approved: ordersApproved,
            orders_pending: ordersPending,
            orders_rejected: ordersRejected,
          },
          participants,
          sold_tickets: soldTickets,
          orders,
          promoter_stats: promoterStats,
          draws: state.draws.filter((d) => d.raffle_id === rid),
          golden_tickets: (state.goldenTickets || []).filter((g) => g.raffle_id === rid),
          latest_seal: (state.seals || []).filter((s) => s.raffle_id === rid).slice(-1)[0] || null,
        };
      }
      if (action === 'create_cash_sale') {
        const rid = Number(payload.raffle_id || 0);
        const qty = Number(payload.quantity || 0);
        const cname = String(payload.customer_name || '').trim();
        const cphone = String(payload.customer_phone || '').trim();
        const ccity = String(payload.customer_city || 'Local / Presencial').trim();
        const promCodeIn = String(payload.promoter_code || '').trim().toLowerCase();
        const note = String(payload.admin_note || '').trim();
        const cashInRaw = payload.cash_received !== undefined && payload.cash_received !== '' && payload.cash_received !== null
          ? Number(payload.cash_received)
          : null;

        if (!rid || !qty || !cname || !cphone) {
          return { ok: false, error: 'Completa rifa, cantidad, nombre completo y WhatsApp del cliente.' };
        }
        const phoneNorm = normPhone(cphone);
        if (phoneNorm.length < 7) {
          return { ok: false, error: 'Ingresa un número de WhatsApp válido (mínimo 7 dígitos).' };
        }
        const r = state.raffles.find((x) => x.id === rid && x.status === 'active');
        if (!r) return { ok: false, error: 'Esta rifa no está activa para ventas.' };
        if (r.is_drawing_live) return { ok: false, error: 'Esta rifa se está sorteando EN VIVO y ya no acepta ventas.' };

        const sold = state.tickets.filter((t) => t.raffle_id === rid).length;
        const pend = state.orders.filter((o) => o.raffle_id === rid && o.status === 'pending').reduce((s, o) => s + Number(o.quantity || 0), 0);
        const avail = Math.max(0, Number(r.total_tickets || 0) - sold - pend);
        if (avail <= 0) return { ok: false, error: '¡Esta rifa llegó al 100% de boletos agotados!' };
        if (qty > avail) return { ok: false, error: `Solo quedan ${avail} boletos disponibles en esta rifa.` };

        const combo = (r.combos || []).find((c) => Number(c.qty) === qty);
        const disc = combo && combo.discount_pct ? Number(combo.discount_pct) : 0;
        const total = Math.round((r.ticket_price * qty) * (1 - disc / 100) * 100) / 100;
        const cashReceived = (cashInRaw !== null && Number.isFinite(cashInRaw) && cashInRaw > 0) ? Math.round(cashInRaw * 100) / 100 : total;
        if (cashReceived < total) {
          return { ok: false, error: `El efectivo recibido (${cashReceived}) es menor al total a cobrar (${total}).` };
        }
        const cashChange = Math.round(Math.max(0, cashReceived - total) * 100) / 100;

        let promId = null, promCode = null, commAmt = 0;
        if (promCodeIn) {
          const prom = (state.promoters || []).find((p) => p.is_active && String(p.code).toLowerCase() === promCodeIn);
          if (prom) {
            promId = prom.id;
            promCode = prom.code;
            commAmt = prom.commission_type === 'fixed'
              ? Math.round(prom.commission_value * qty * 100) / 100
              : Math.round(total * (prom.commission_value / 100) * 100) / 100;
          }
        }

        const authUser = (state.adminAuth && state.adminAuth.username) || 'admin';
        const oid = state.nextId.order++;
        const prefix = (state.settings.order_prefix || 'VP-').trim() || 'VP-';
        const code = prefix + 'EF' + String(Math.floor(10000 + Math.random() * 89999));
        const nowStr = new Date().toISOString().slice(0, 19).replace('T', ' ');

        const order = {
          id: oid,
          order_code: code,
          raffle_id: rid,
          customer_name: cname,
          customer_phone: cphone,
          customer_phone_norm: phoneNorm,
          customer_city: ccity,
          quantity: qty,
          unit_price: r.ticket_price,
          total_amount: total,
          bank_account_id: null,
          bank_name_snapshot: 'Efectivo en Local',
          payment_method: 'cash',
          cash_received: cashReceived,
          cash_change: cashChange,
          sold_by: authUser,
          transfer_reference: 'EFECTIVO',
          receipt_url: '',
          promoter_id: promId,
          promoter_code: promCode,
          commission_amount: commAmt,
          status: 'approved',
          admin_note: note,
          created_at: nowStr,
          reviewed_at: nowStr,
        };
        state.orders.unshift(order);

        const assignedNums = allocateInState(state, rid, oid, qty, cname, phoneNorm);
        const goldenHits = [];
        (state.goldenTickets || []).forEach((g) => {
          if (g.raffle_id === rid && !g.is_won && assignedNums.includes(String(g.ticket_number))) {
            g.is_won = 1;
            g.won_order_id = oid;
            g.winner_name = cname;
            g.won_at = nowStr;
            goldenHits.push({ ticket_number: g.ticket_number, prize_label: g.prize_label });
          }
        });

        const ticketRows = state.tickets
          .filter((t) => t.order_id === oid)
          .sort((a, b) => String(a.ticket_number).localeCompare(String(b.ticket_number)))
          .map((t) => ({
            id: t.id,
            order_id: oid,
            order_code: code,
            ticket_number: t.ticket_number,
            customer_name: cname,
            customer_phone: cphone,
            customer_city: ccity,
            assigned_at: t.assigned_at || nowStr,
            printed_at: null,
            print_count: 0,
          }));

        const curr = state.settings.currency_symbol || 'RD$';
        pushSecLog(state, 'cash_sale_created', authUser, `Caja Efectivo ${code} · ${cname} · ${qty} boleto(s) · Cobrado ${curr}${total.toFixed(2)} (Recibido ${curr}${cashReceived.toFixed(2)} / Devuelta ${curr}${cashChange.toFixed(2)})`);
        save(state);
        return {
          ok: true,
          order: { ...order, raffle_title: r.title, tickets: assignedNums },
          tickets: assignedNums,
          ticket_rows: ticketRows,
          golden_hits: goldenHits,
        };
      }
      if (action === 'mark_tickets_printed') {
        const ids = Array.isArray(payload.ticket_ids) ? payload.ticket_ids.map(Number).filter((n) => n > 0) : [];
        const orderId = Number(payload.order_id || 0);
        const raffleId = Number(payload.raffle_id || 0);
        const markPrinted = payload.printed !== undefined ? Boolean(payload.printed) : true;
        const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
        let updated = 0;

        state.tickets.forEach((t) => {
          const hit = ids.length
            ? ids.includes(Number(t.id))
            : (orderId > 0 ? Number(t.order_id) === orderId : (raffleId > 0 && Number(t.raffle_id) === raffleId && (!markPrinted || !t.printed_at)));
          if (!hit) return;
          if (markPrinted) {
            t.printed_at = now;
            t.print_count = Number(t.print_count || 0) + 1;
          } else {
            t.printed_at = null;
            t.print_count = 0;
          }
          updated++;
        });
        pushSecLog(
          state,
          'tickets_printed',
          'admin',
          `${markPrinted ? 'Impresión POS 80mm registrada' : 'Estado de impresión reiniciado'} (${updated} boleto(s))`
        );
        save(state);
        return { ok: true, updated, printed: markPrinted };
      }
      if (action === 'record_physical_winner') {
        const rid = Number(payload.raffle_id || 0);
        const rawNum = String(payload.ticket_number || '').replace(/\D+/g, '');
        const position = Math.max(1, Number(payload.prize_position || 1));
        const r = state.raffles.find((x) => x.id === rid);
        if (!r || !rawNum) return { ok: false, error: 'Selecciona la rifa e ingresa el número de boleto extraído de la tómbola física.' };

        const prizesList = normalizeRafflePrizes(r);
        if (position > prizesList.length) {
          return { ok: false, error: `Esta rifa solo tiene ${prizesList.length} lugar(es) configurado(s).` };
        }
        if (state.draws.some((d) => d.raffle_id === rid && Number(d.prize_position) === position)) {
          return { ok: false, error: `El lugar #${position} ya fue registrado en esta rifa.` };
        }

        const digits = Math.max(2, Number(r.ticket_digits || 4));
        const padded = rawNum.padStart(digits, '0');
        const ticket = state.tickets.find((t) => t.raffle_id === rid && (String(t.ticket_number) === padded || String(t.ticket_number) === rawNum));
        if (!ticket) {
          return { ok: false, error: `El boleto #${padded} no existe o no ha sido aprobado en esta rifa.` };
        }
        if (state.draws.some((d) => d.raffle_id === rid && String(d.ticket_number) === String(ticket.ticket_number))) {
          return { ok: false, error: `El boleto #${ticket.ticket_number} ya ganó un lugar en esta rifa.` };
        }

        const placeInfo = prizesList[position - 1];
        const placeLabel = placeInfo.label || formatPlaceLabel(position);
        const prizeTitle = placeInfo.title || r.title;
        const fullPrizeLabel = `${placeLabel}: ${prizeTitle}`;
        const poolCount = state.tickets.filter((t) => t.raffle_id === rid).length;
        const audit = await sha256Hex(`physical_tombola|${rid}|${position}|${ticket.ticket_number}|${ticket.customer_name}|${Date.now()}`);
        const draw = {
          id: state.nextId.draw++,
          raffle_id: rid,
          prize_label: fullPrizeLabel,
          place_label: placeLabel,
          prize_title: prizeTitle,
          prize_position: position,
          urn_mode_used: 'physical_tombola',
          ticket_id: ticket.id,
          ticket_number: ticket.ticket_number,
          winner_name: ticket.customer_name,
          winner_phone_masked: maskPhone(ticket.customer_phone_norm),
          total_pool_tickets: poolCount,
          audit_hash: audit,
          drawn_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
        };
        state.draws.unshift(draw);

        const drawsDone = state.draws.filter((d) => d.raffle_id === rid).length;
        let completedNow = false;
        if (drawsDone >= prizesList.length) {
          r.status = 'completed';
          r.is_drawing_live = false;
          completedNow = true;
        }
        pushSecLog(state, 'physical_winner_recorded', 'admin', `Tómbola Física · Rifa #${rid} · ${fullPrizeLabel} · Boleto #${ticket.ticket_number} (${ticket.customer_name})`);
        save(state);
        return { ok: true, draw, raffle_completed: completedNow };
      }
      if (action === 'save_bank') {
        const fd = payload instanceof FormData ? payload : null;
        const get = (k, def = '') => (fd ? (fd.get(k) ?? def) : (payload[k] ?? def));
        const id = Number(get('id', 0));
        const logoUp = fd ? await fileToDataUrl(fd.get('logo_file')) : '';
        const existing = id ? state.banks.find((b) => b.id === id) : null;
        const logoUrl = logoUp || String(get('logo_url', existing ? (existing.logo_url || '') : ''));
        const obj = {
          id: id || state.nextId.bank++,
          bank_name: String(get('bank_name', '')).trim(),
          account_type: String(get('account_type', 'Cuenta de Ahorros')).trim() || 'Cuenta de Ahorros',
          account_number: String(get('account_number', '')).trim(),
          holder_name: String(get('holder_name', '')).trim(),
          holder_id: String(get('holder_id', '')).trim(),
          currency: String(get('currency', state.settings.currency_symbol || 'RD$')),
          instructions: String(get('instructions', '')).trim(),
          logo_url: logoUrl,
          is_active: get('is_active', 1) !== '' ? Number(get('is_active', 1)) : 1,
        };
        if (id) {
          const idx = state.banks.findIndex((b) => b.id === id);
          if (idx >= 0) state.banks[idx] = obj;
        } else {
          state.banks.push(obj);
        }
        save(state);
        return { ok: true, id: obj.id, logo_url: logoUrl };
      }
      if (action === 'delete_bank') {
        state.banks = state.banks.filter((b) => b.id !== Number(payload.id));
        save(state);
        return { ok: true };
      }
      if (action === 'save_winner') {
        const fd = payload instanceof FormData ? payload : null;
        const get = (k, def = '') => (fd ? (fd.get(k) ?? def) : (payload[k] ?? def));
        const photoUp = fd ? await fileToDataUrl(fd.get('photo_file')) : '';
        const obj = {
          id: state.nextId.winner++,
          winner_name: String(get('winner_name', '')).trim(),
          prize_title: String(get('prize_title', '')).trim(),
          ticket_number: String(get('ticket_number', '')).trim(),
          city: String(get('city', 'República Dominicana')).trim(),
          story: String(get('story', '')).trim(),
          photo_url: photoUp || String(get('photo_url', 'assets/images/prize-pickup.jpg')),
          won_date: String(get('won_date', new Date().toLocaleDateString('es-DO'))),
          is_published: 1,
        };
        state.winners.unshift(obj);
        save(state);
        return { ok: true, id: obj.id };
      }
      if (action === 'delete_winner') {
        state.winners = state.winners.filter((w) => w.id !== Number(payload.id));
        save(state);
        return { ok: true };
      }
      if (action === 'configure_early_draw') {
        const rid = Number(payload.id);
        const r = state.raffles.find((x) => x.id === rid);
        if (!r) return { ok: false, error: 'Rifa no encontrada.' };
        r.early_draw_enabled = Boolean(payload.enabled);
        r.early_draw_at = r.early_draw_enabled ? String(payload.early_draw_at || '') : '';
        if (r.early_draw_enabled && payload.public_draw_date) {
          r.draw_date = String(payload.public_draw_date);
        }
        save(state);
        return { ok: true, id: rid, early_draw_enabled: r.early_draw_enabled, early_draw_at: r.early_draw_at };
      }
      if (action === 'sales_analytics') {
        const days = [0, 7, 14, 30].includes(Number(payload.days)) ? Number(payload.days) : 14;
        const rid = Number(payload.raffle_id || 0);
        const pad2 = (n) => String(n).padStart(2, '0');
        const toDateKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

        let cutoffMs = 0;
        const byDayMap = {};
        if (days > 0) {
          const start = new Date();
          start.setHours(0, 0, 0, 0);
          start.setDate(start.getDate() - (days - 1));
          cutoffMs = start.getTime();
          for (let i = days - 1; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const k = toDateKey(d);
            byDayMap[k] = { date: k, revenue: 0, tickets: 0, orders: 0 };
          }
        }

        const byHour = Array.from({ length: 24 }, (_, h) => ({
          hour: h,
          label: `${pad2(h)}h`,
          revenue: 0,
          tickets: 0,
          orders: 0,
        }));
        const byBankMap = {};
        const byRaffleMap = {};
        let approvedRev = 0, approvedTickets = 0, approvedOrders = 0, pendingOrders = 0, rejectedOrders = 0;

        state.orders.forEach((o) => {
          if (rid > 0 && Number(o.raffle_id) !== rid) return;
          const dObj = o.created_at ? new Date(String(o.created_at).replace(' ', 'T')) : new Date();
          const ts = Number.isNaN(dObj.getTime()) ? Date.now() : dObj.getTime();
          if (cutoffMs > 0 && ts < cutoffMs) return;

          if (o.status === 'pending') { pendingOrders++; return; }
          if (o.status === 'rejected') { rejectedOrders++; return; }
          if (o.status !== 'approved') return;

          const amt = Number(o.total_amount || 0);
          const qty = Number(o.quantity || 0);
          approvedRev += amt;
          approvedTickets += qty;
          approvedOrders += 1;

          const dd = new Date(ts);
          const dKey = toDateKey(dd);
          const hKey = dd.getHours();

          if (!byDayMap[dKey]) byDayMap[dKey] = { date: dKey, revenue: 0, tickets: 0, orders: 0 };
          byDayMap[dKey].revenue = Math.round((byDayMap[dKey].revenue + amt) * 100) / 100;
          byDayMap[dKey].tickets += qty;
          byDayMap[dKey].orders += 1;

          byHour[hKey].revenue = Math.round((byHour[hKey].revenue + amt) * 100) / 100;
          byHour[hKey].tickets += qty;
          byHour[hKey].orders += 1;

          const bName = (o.bank_name_snapshot || '').trim() || 'Transferencia';
          if (!byBankMap[bName]) byBankMap[bName] = { bank: bName, revenue: 0, tickets: 0, orders: 0 };
          byBankMap[bName].revenue = Math.round((byBankMap[bName].revenue + amt) * 100) / 100;
          byBankMap[bName].tickets += qty;
          byBankMap[bName].orders += 1;

          const raf = state.raffles.find((r) => r.id === o.raffle_id);
          const rTitle = raf ? raf.title : `Rifa #${o.raffle_id}`;
          if (!byRaffleMap[o.raffle_id]) byRaffleMap[o.raffle_id] = { raffle_id: o.raffle_id, title: rTitle, revenue: 0, tickets: 0, orders: 0 };
          byRaffleMap[o.raffle_id].revenue = Math.round((byRaffleMap[o.raffle_id].revenue + amt) * 100) / 100;
          byRaffleMap[o.raffle_id].tickets += qty;
          byRaffleMap[o.raffle_id].orders += 1;
        });

        const byDay = Object.values(byDayMap).sort((a, b) => a.date.localeCompare(b.date));
        const byBank = Object.values(byBankMap).sort((a, b) => b.revenue - a.revenue);
        const byRaffle = Object.values(byRaffleMap).sort((a, b) => b.revenue - a.revenue);
        const peakDay = byDay.reduce((best, cur) => (cur.revenue > 0 && (!best || cur.revenue > best.revenue) ? cur : best), null);
        const peakHour = byHour.reduce((best, cur) => (cur.revenue > 0 && (!best || cur.revenue > best.revenue) ? cur : best), null);
        const reviewed = approvedOrders + rejectedOrders;

        return {
          ok: true,
          days,
          raffle_id: rid,
          summary: {
            revenue: Math.round(approvedRev * 100) / 100,
            tickets: approvedTickets,
            orders_approved: approvedOrders,
            orders_pending: pendingOrders,
            orders_rejected: rejectedOrders,
            avg_order_amount: approvedOrders > 0 ? Math.round((approvedRev / approvedOrders) * 100) / 100 : 0,
            avg_tickets_per_order: approvedOrders > 0 ? Math.round((approvedTickets / approvedOrders) * 10) / 10 : 0,
            approval_rate: reviewed > 0 ? Math.round((approvedOrders / reviewed) * 1000) / 10 : 100,
            peak_day: peakDay,
            peak_hour: peakHour,
          },
          by_day: byDay,
          by_hour: byHour,
          by_bank: byBank,
          by_raffle: byRaffle,
        };
      }
      if (action === 'backup_database') {
        const tables = {
          settings: Object.entries(state.settings || {}).map(([setting_key, setting_value]) => ({ setting_key, setting_value })),
          bank_accounts: state.banks || [],
          raffles: state.raffles || [],
          promoters: state.promoters || [],
          orders: state.orders || [],
          tickets: state.tickets || [],
          draws: state.draws || [],
          winners: state.winners || [],
          golden_tickets: state.goldenTickets || [],
          raffle_seals: state.seals || [],
        };
        const checksum = (await sha256Hex(JSON.stringify(tables))).toLowerCase();
        const counts = {};
        Object.keys(tables).forEach((k) => { counts[k] = tables[k].length; });
        return {
          ok: true,
          backup: {
            format: 'sorteos-pro-backup-v1',
            exported_at: new Date().toISOString(),
            exported_by: 'admin',
            db_driver: 'LOCALSTORAGE',
            counts,
            checksum_sha256: checksum,
            tables,
          },
        };
      }
      if (action === 'restore_database') {
        const backup = payload && payload.backup ? payload.backup : payload;
        if (!backup || backup.format !== 'sorteos-pro-backup-v1' || !backup.tables || typeof backup.tables !== 'object') {
          return { ok: false, error: 'Archivo de respaldo inválido o incompatible (se requiere formato sorteos-pro-backup-v1).' };
        }
        const provided = String(backup.checksum_sha256 || '').trim().toLowerCase();
        const computed = (await sha256Hex(JSON.stringify(backup.tables))).toLowerCase();
        if (!provided || provided !== computed) {
          return { ok: false, error: 'La firma SHA-256 del respaldo no coincide. El archivo está dañado o fue alterado.' };
        }
        const t = backup.tables;
        if (Array.isArray(t.settings)) {
          const map = { ...state.settings };
          t.settings.forEach((row) => {
            if (row && row.setting_key) map[row.setting_key] = String(row.setting_value ?? '');
          });
          state.settings = map;
        }
        if (Array.isArray(t.bank_accounts)) state.banks = t.bank_accounts;
        if (Array.isArray(t.raffles)) state.raffles = t.raffles;
        if (Array.isArray(t.promoters)) state.promoters = t.promoters;
        if (Array.isArray(t.orders)) state.orders = t.orders;
        if (Array.isArray(t.tickets)) state.tickets = t.tickets;
        if (Array.isArray(t.draws)) state.draws = t.draws;
        if (Array.isArray(t.winners)) state.winners = t.winners;
        if (Array.isArray(t.golden_tickets)) state.goldenTickets = t.golden_tickets;
        if (Array.isArray(t.raffle_seals)) state.seals = t.raffle_seals;

        const maxId = (arr, def = 10) => Math.max(def, ...(arr || []).map((x) => Number(x.id || 0))) + 1;
        state.nextId = {
          raffle: maxId(state.raffles, 10),
          order: maxId(state.orders, 100),
          ticket: maxId(state.tickets, 1000),
          bank: maxId(state.banks, 10),
          draw: maxId(state.draws, 10),
          winner: maxId(state.winners, 10),
          promoter: maxId(state.promoters, 10),
          golden: maxId(state.goldenTickets, 10),
          seal: maxId(state.seals, 10),
        };
        save(state);
        return {
          ok: true,
          restored_counts: {
            raffles: state.raffles.length,
            orders: state.orders.length,
            tickets: state.tickets.length,
            banks: state.banks.length,
            winners: state.winners.length,
          },
        };
      }
    }

    if (endpoint === 'draw') {
      if (!isSessionAuthed()) {
        return { ok: false, error: 'Acceso denegado. Inicia sesión como administrador para operar la urna.' };
      }
      if (action === 'pool') {
        const rid = Number(payload.raffle_id);
        const raffle = state.raffles.find((r) => r.id === rid) || state.raffles[0];
        if (!raffle) return { ok: false, error: 'No hay rifas disponibles.' };
        const tickets = state.tickets
          .filter((t) => t.raffle_id === raffle.id)
          .map((t) => ({ id: t.id, ticket_number: t.ticket_number, customer_name: t.customer_name, phone_masked: maskPhone(t.customer_phone_norm) }));
        const draws = state.draws.filter((d) => d.raffle_id === raffle.id);
        const latestSeal = (state.seals || []).filter((s) => s.raffle_id === raffle.id).slice(-1)[0] || null;
        const mode = raffle.urn_mode && raffle.urn_mode !== 'inherit' ? raffle.urn_mode : state.settings.default_urn_mode;
        const prizesList = normalizeRafflePrizes(raffle);
        return {
          ok: true,
          settings: state.settings,
          raffle: {
            ...raffle,
            prizes: prizesList,
            prizes_count: prizesList.length,
            urn_mode: mode,
            sold_count: tickets.length,
            early_draw_enabled: Boolean(raffle.early_draw_enabled),
            early_draw_at: String(raffle.early_draw_at || ''),
            is_drawing_live: Boolean(raffle.is_drawing_live) && raffle.status === 'active',
            live_draw_started_at: String(raffle.live_draw_started_at || ''),
          },
          tickets,
          draws,
          latest_seal: latestSeal,
        };
      }
      if (action === 'set_live_status') {
        const rid = Number(payload.raffle_id);
        const raffle = state.raffles.find((r) => r.id === rid);
        if (!raffle) return { ok: false, error: 'Rifa no encontrada.' };
        const isLive = Boolean(payload.is_live);
        raffle.is_drawing_live = isLive;
        raffle.live_draw_started_at = isLive ? new Date().toISOString() : '';
        save(state);
        return { ok: true, raffle_id: rid, is_drawing_live: isLive, live_draw_started_at: raffle.live_draw_started_at };
      }
      if (action === 'finish_live_draw') {
        const rid = Number(payload.raffle_id);
        const raffle = state.raffles.find((r) => r.id === rid);
        if (!raffle) return { ok: false, error: 'Rifa no encontrada.' };
        const drawnCount = state.draws.filter((d) => d.raffle_id === rid).length;
        const prizesTarget = normalizeRafflePrizes(raffle).length;
        const shouldComplete = Boolean(payload.finalize) || drawnCount >= prizesTarget;
        raffle.is_drawing_live = false;
        raffle.live_draw_started_at = '';
        if (shouldComplete) {
          raffle.status = 'completed';
        }
        save(state);
        return { ok: true, raffle_id: rid, status: raffle.status, raffle_completed: shouldComplete, is_drawing_live: false };
      }
      if (action === 'seal') {
        const rid = Number(payload.raffle_id);
        const rows = state.tickets.filter((t) => t.raffle_id === rid).sort((a, b) => a.ticket_number.localeCompare(b.ticket_number));
        if (!rows.length) return { ok: false, error: 'No hay boletos aprobados para sellar.' };
        const canonical = rows.map((r) => `${r.ticket_number}|${r.customer_name}`).join('\n');
        const hash = await sha256Hex(`RAFFLE:${rid}\n${canonical}`);
        const seal = {
          id: state.nextId.seal++,
          raffle_id: rid,
          tickets_count: rows.length,
          seal_hash: hash,
          sealed_by: 'admin',
          sealed_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
        };
        state.seals.push(seal);
        save(state);
        return { ok: true, seal };
      }
      if (action === 'execute') {
        const rid = Number(payload.raffle_id);
        const raffle = state.raffles.find((r) => r.id === rid);
        if (!raffle) return { ok: false, error: 'Rifa no encontrada.' };
        if (raffle.status === 'completed') {
          return { ok: false, error: 'Esta rifa ya fue marcada como finalizada.' };
        }
        const allForRaffle = state.tickets.filter((t) => t.raffle_id === rid);
        if (allForRaffle.length < Number(raffle.total_tickets || 1)) {
          if (!raffle.early_draw_enabled) {
            return { ok: false, error: 'El sorteo solo se activa al completar el 100% de boletos vendidos, o cuando el administrador habilita un sorteo anticipado.' };
          }
          if (raffle.early_draw_at) {
            const targetMs = new Date(raffle.early_draw_at).getTime();
            if (!isNaN(targetMs) && targetMs > Date.now()) {
              return { ok: false, error: 'La cuenta regresiva del sorteo anticipado aún está en curso.' };
            }
          }
        }
        const prev = state.draws.filter((d) => d.raffle_id === rid);
        const prizesList = normalizeRafflePrizes(raffle);
        const prizesTarget = prizesList.length;
        if (prev.length >= prizesTarget) {
          return { ok: false, error: `Ya se realizaron los ${prizesTarget} sorteos configurados para esta rifa.` };
        }
        const usedIds = new Set(prev.map((d) => d.ticket_id));
        const usedNames = new Set(prev.map((d) => d.winner_name.toLowerCase()));
        const eligible = allForRaffle.filter((t) => {
          if (usedIds.has(t.id)) return false;
          if (payload.exclude_repeat && usedNames.has(t.customer_name.toLowerCase())) return false;
          return true;
        });
        if (!eligible.length) return { ok: false, error: 'No hay boletos elegibles disponibles.' };
        const picked = eligible[cryptoRandomInt(eligible.length)];
        const hashArr = new Uint8Array(8);
        crypto.getRandomValues(hashArr);
        const audit = Array.from(hashArr).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
        const position = prev.length + 1;
        const slot = prizesList[position - 1] || { place: position, label: formatPlaceLabel(position), title: payload.prize_label || formatPlaceLabel(position) };
        const placeLabel = String(slot.label);
        const prizeTitle = String(slot.title);
        const fullPrizeLabel = `${placeLabel}: ${prizeTitle}`;
        const draw = {
          id: state.nextId.draw++,
          raffle_id: rid,
          prize_label: fullPrizeLabel,
          place_label: placeLabel,
          prize_title: prizeTitle,
          prize_position: position,
          urn_mode_used: payload.urn_mode || 'tombola',
          ticket_id: picked.id,
          ticket_number: picked.ticket_number,
          winner_name: picked.customer_name,
          winner_phone_masked: maskPhone(picked.customer_phone_norm),
          total_pool_tickets: eligible.length,
          audit_hash: audit,
          drawn_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
        };
        state.draws.push(draw);
        if (payload.publish_winner) {
          state.winners.unshift({
            id: state.nextId.winner++,
            winner_name: picked.customer_name,
            prize_title: `${fullPrizeLabel} (${raffle.title})`,
            ticket_number: picked.ticket_number,
            city: 'República Dominicana',
            story: `Seleccionado en vivo con urna digital auditable. Código: ${audit}`,
            photo_url: raffle.image_url,
            won_date: new Date().toLocaleDateString('es-DO', { day: '2-digit', month: 'short', year: 'numeric' }),
            is_published: 1,
          });
        }
        const completedAllPrizes = position >= prizesTarget;
        let raffleCompletedNow = false;
        if (payload.live_animation) {
          raffle.is_drawing_live = true;
          if (!raffle.live_draw_started_at) raffle.live_draw_started_at = new Date().toISOString();
        } else if (completedAllPrizes) {
          raffle.status = 'completed';
          raffle.is_drawing_live = false;
          raffle.live_draw_started_at = '';
          raffleCompletedNow = true;
        }
        save(state);
        return {
          ok: true,
          raffle_completed: raffleCompletedNow,
          should_finalize: completedAllPrizes,
          prizes_total: prizesTarget,
          prizes_remaining: Math.max(0, prizesTarget - position),
          draw,
        };
      }
      if (action === 'reset_draws') {
        const rid = Number(payload.raffle_id);
        state.draws = state.draws.filter((d) => d.raffle_id !== rid);
        const r = state.raffles.find((x) => x.id === rid);
        if (r) {
          if (r.status === 'completed') r.status = 'active';
          r.is_drawing_live = false;
          r.live_draw_started_at = '';
        }
        save(state);
        return { ok: true };
      }
    }

    if (endpoint === 'promoter') {
      const findActivePromoterById = (pid) => (state.promoters || []).find((p) => Number(p.id) === Number(pid) && Number(p.is_active) === 1);
      const safeProm = (p) => ({
        id: Number(p.id),
        name: p.name,
        code: p.code,
        phone: p.phone || '',
        commission_type: p.commission_type || 'pct',
        commission_value: Number(p.commission_value || 0),
      });

      if (action === 'me') {
        const prom = state.promoterSessionId ? findActivePromoterById(state.promoterSessionId) : null;
        if (prom) {
          return {
            ok: true,
            authenticated: true,
            csrf_token: 'demo-csrf-token',
            settings: state.settings,
            promoter: safeProm(prom),
          };
        }
        return {
          ok: true,
          authenticated: false,
          csrf_token: 'demo-csrf-token',
          settings: state.settings,
        };
      }

      if (action === 'login') {
        const code = String(payload.code || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
        const pin = String(payload.pin || '').trim();
        if (!code || !pin) {
          return { ok: false, error: 'Ingresa tu código de promotor y tu PIN de acceso.' };
        }
        const prom = (state.promoters || []).find((p) => String(p.code || '').toLowerCase() === code && Number(p.is_active) === 1);
        if (!prom || !prom.access_pin || String(prom.access_pin) !== pin) {
          return { ok: false, error: 'Código de promotor o PIN incorrectos.' };
        }
        state.promoterSessionId = prom.id;
        save(state);
        return {
          ok: true,
          authenticated: true,
          csrf_token: 'demo-csrf-token',
          promoter: safeProm(prom),
        };
      }

      if (action === 'logout') {
        state.promoterSessionId = null;
        save(state);
        return { ok: true };
      }

      if (action === 'dashboard') {
        const prom = state.promoterSessionId ? findActivePromoterById(state.promoterSessionId) : null;
        if (!prom) {
          return { ok: false, error: 'Inicia sesión con tu código y PIN.' };
        }
        const pCodeLow = String(prom.code || '').toLowerCase();
        const ordersRaw = state.orders
          .filter((o) => Number(o.promoter_id) === Number(prom.id) || String(o.promoter_code || '').toLowerCase() === pCodeLow)
          .sort((a, b) => Number(b.id) - Number(a.id))
          .slice(0, 200);

        let approvedOrders = 0;
        let pendingOrders = 0;
        let rejectedOrders = 0;
        let ticketsSold = 0;
        let ticketsPending = 0;
        let salesTotal = 0;
        let commEarned = 0;
        let commPending = 0;
        const byRaffleMap = new Map();
        const recentOrders = [];

        ordersRaw.forEach((o) => {
          const r = state.raffles.find((x) => x.id === o.raffle_id);
          const rTitle = r ? r.title : `Rifa #${o.raffle_id}`;
          const status = String(o.status || 'pending');
          const qty = Number(o.quantity || 0);
          const amt = Number(o.total_amount || 0);
          const comm = Number(o.commission_amount || 0);
          const rid = Number(o.raffle_id || 0);

          if (status === 'approved') {
            approvedOrders++;
            ticketsSold += qty;
            salesTotal += amt;
            commEarned += comm;
            const cur = byRaffleMap.get(rid) || {
              raffle_id: rid,
              title: rTitle,
              status: r ? r.status : 'active',
              orders_count: 0,
              tickets_sold: 0,
              sales_total: 0,
              commission_earned: 0,
            };
            cur.orders_count++;
            cur.tickets_sold += qty;
            cur.sales_total = Number((cur.sales_total + amt).toFixed(2));
            cur.commission_earned = Number((cur.commission_earned + comm).toFixed(2));
            byRaffleMap.set(rid, cur);
          } else if (status === 'pending') {
            pendingOrders++;
            ticketsPending += qty;
            commPending += comm;
          } else {
            rejectedOrders++;
          }

          if (recentOrders.length < 40) {
            recentOrders.push({
              id: Number(o.id),
              order_code: o.order_code,
              raffle_id: rid,
              raffle_title: rTitle,
              buyer_name: maskPublicName(o.customer_name),
              phone_masked: maskPhone(o.customer_phone_norm || o.customer_phone),
              quantity: qty,
              total_amount: amt,
              commission_amount: comm,
              status,
              created_at: o.created_at,
            });
          }
        });

        const byRaffle = Array.from(byRaffleMap.values()).sort((a, b) => b.commission_earned - a.commission_earned);
        const activeRaffles = state.raffles
          .filter((r) => r.status === 'active')
          .map((r) => ({ id: r.id, title: r.title, ticket_price: r.ticket_price, image_url: r.image_url }));

        return {
          ok: true,
          csrf_token: 'demo-csrf-token',
          settings: state.settings,
          promoter: safeProm(prom),
          kpis: {
            approved_orders: approvedOrders,
            pending_orders: pendingOrders,
            rejected_orders: rejectedOrders,
            tickets_sold: ticketsSold,
            tickets_pending: ticketsPending,
            sales_total: Number(salesTotal.toFixed(2)),
            commission_earned: Number(commEarned.toFixed(2)),
            commission_pending: Number(commPending.toFixed(2)),
          },
          by_raffle: byRaffle,
          active_raffles: activeRaffles,
          recent_orders: recentOrders,
        };
      }
    }

    return { ok: false, error: 'Acción demo no soportada.' };
  }

  return { handle, reset };
})();
