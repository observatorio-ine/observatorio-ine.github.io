/* Observatorio INE — Visualización interactiva y simulador OEP */
(function () {
  const DATA = window.INE_DATA;
  if (!DATA || !DATA.deep_metrics) {
    document.body.textContent = 'No se han podido cargar los datos del Observatorio INE. Recarga la página o contacta con observatorio.ine@gmail.com.';
    return;
  }

  const esc = (s) =>
    String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeUrl = (u) => {
    const s = String(u || '').trim();
    if (/^https:\/\/(www\.)?(boe\.es|ine\.es)(\/|$)/i.test(s)) return s;
    return '#';
  };

  const DM = DATA.deep_metrics;
  const COLORS = {
    A1: '#2563eb',
    A1A2: '#60a5fa',
    A2: '#059669',
    A2C1: '#34d399',
    C1: '#d97706',
    M1: '#7c3aed',
    ALERT: '#dc2626',
    SLATE: '#64748b',
    DARK: '#0f172a',
  };

  const fmt = (n) => (n == null || isNaN(n) ? '—' : Number(n).toLocaleString('es-ES'));
  const eur = (n) => (n == null || isNaN(n) ? '—' : Number(n).toLocaleString('es-ES') + ' €');
  const pct = (n, d = 1) => (n == null || isNaN(n) ? '—' : Number(n).toFixed(d).replace('.', ',') + ' %');
  const epBadge = (tier, label) => {
    const cls = tier === 'direct' ? 'ep-direct' : tier === 'inferred' ? 'ep-inferred' : 'ep-interp';
    const txt = label || (tier === 'direct' ? 'Dato directo' : tier === 'inferred' ? 'Cálculo' : 'Interpretación');
    return `<span class="ep-badge ${cls}"><span class="ep-dot"></span>${esc(txt)}</span>`;
  };
  const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const shortDate = (iso) => {
    if (!iso || iso.length < 7) return iso || '';
    const [y, m] = iso.split('-');
    return `${MONTHS[Math.max(0, Number(m) - 1)] || m} ${y.slice(2)}`;
  };
  const isNarrow = () => (typeof window !== 'undefined' && window.innerWidth && window.innerWidth < 760);

  const charts = {};
  const NOOP_CHART = { setOption() {}, resize() {}, off() {}, on() {} };
  function getChart(id) {
    const el = document.getElementById(id);
    if (!el) return NOOP_CHART;
    if (typeof echarts === 'undefined') {
      if (!el.dataset.noChart) {
        el.dataset.noChart = '1';
        el.textContent = 'Gráfica no disponible (la red actual bloquea la librería de gráficos). Las tablas, KPIs y el simulador siguen operativos.';
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.justifyContent = 'center';
        el.style.color = '#64748b';
        el.style.fontSize = '0.84rem';
        el.style.padding = '16px';
        el.style.textAlign = 'center';
      }
      return NOOP_CHART;
    }
    if (!charts[id]) {
      const raw = echarts.init(el);
      const origSetOption = raw.setOption.bind(raw);
      raw.setOption = (opt, notMerge, lazyUpdate) => {
        if (opt && typeof opt === 'object') {
          if (opt.tooltip && typeof opt.tooltip === 'object' && !Array.isArray(opt.tooltip)) {
            opt.tooltip.confine = true;
            if (isNarrow()) {
              opt.tooltip.extraCssText = (opt.tooltip.extraCssText ? opt.tooltip.extraCssText + ';' : '') + 'max-width:250px;white-space:normal;word-break:break-word;';
            }
          }
          if (isNarrow() && opt.legend && typeof opt.legend === 'object' && !Array.isArray(opt.legend)) {
            opt.legend.type = 'plain';
            opt.legend.itemWidth = 11;
            opt.legend.itemHeight = 8;
            opt.legend.itemGap = 6;
            opt.legend.textStyle = Object.assign({ fontSize: 9.5 }, opt.legend.textStyle || {});
            const nItems = Array.isArray(opt.legend.data)
              ? opt.legend.data.length
              : (Array.isArray(opt.series) ? opt.series.filter((s) => s && s.name && !String(s.name).startsWith('_')).length : 3);
            if (opt.grid && typeof opt.grid === 'object' && !Array.isArray(opt.grid)) {
              const minBottom = nItems >= 5 ? 96 : (nItems >= 3 ? 76 : 60);
              if ((opt.grid.bottom || 0) < minBottom) opt.grid.bottom = minBottom;
            }
          }
        }
        return origSetOption(opt, notMerge, lazyUpdate);
      };
      charts[id] = raw;
    }
    return charts[id];
  }
  let lastNarrow = isNarrow();
  const responsiveRenderers = [];
  window.addEventListener('resize', () => {
    Object.values(charts).forEach((c) => c && c.resize());
    const nowNarrow = isNarrow();
    if (nowNarrow !== lastNarrow) {
      lastNarrow = nowNarrow;
      responsiveRenderers.forEach((fn) => fn());
    }
  });

  // ==================== SILUETA SIMPLIFICADA DE ESPAÑA PARA ECHARTS GEO ====================
  // Contorno geográfico real (Península española + Baleares + Canarias desplazadas al SO)
  const SPAIN_GEOJSON = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'Península' },
        geometry: {
          type: 'Polygon',
          coordinates: [[
            [-9.25, 42.95], [-8.40, 43.45], [-7.05, 43.55], [-5.85, 43.58], [-4.50, 43.42],
            [-3.50, 43.46], [-2.00, 43.35], [-1.78, 43.35], [-0.50, 42.85], [0.75, 42.70],
            [2.05, 42.45], [3.30, 42.32], [3.12, 41.80], [2.18, 41.36], [1.22, 41.08],
            [0.75, 40.70], [0.10, 40.00], [-0.32, 39.42], [0.15, 38.75], [-0.45, 38.30],
            [-0.72, 37.65], [-1.62, 37.38], [-1.92, 36.75], [-2.55, 36.72], [-3.65, 36.72],
            [-4.45, 36.68], [-5.35, 36.02], [-5.62, 36.00], [-6.28, 36.50], [-6.95, 37.20],
            [-7.40, 37.20], [-7.42, 37.55], [-7.00, 38.05], [-7.25, 38.80], [-7.12, 39.65],
            [-6.90, 40.25], [-6.82, 41.05], [-6.25, 41.55], [-6.60, 41.95], [-8.20, 41.88],
            [-8.88, 41.88], [-8.92, 42.35], [-9.25, 42.95],
          ]],
        },
      },
      {
        type: 'Feature',
        properties: { name: 'Mallorca' },
        geometry: {
          type: 'Polygon',
          coordinates: [[[2.35, 39.55], [2.85, 39.92], [3.45, 39.72], [3.15, 39.28], [2.58, 39.42], [2.35, 39.55]]],
        },
      },
      {
        type: 'Feature',
        properties: { name: 'Menorca' },
        geometry: {
          type: 'Polygon',
          coordinates: [[[3.82, 40.02], [4.28, 39.98], [4.30, 39.82], [3.84, 39.90], [3.82, 40.02]]],
        },
      },
      {
        type: 'Feature',
        properties: { name: 'Ibiza' },
        geometry: {
          type: 'Polygon',
          coordinates: [[[1.22, 38.92], [1.56, 39.08], [1.62, 38.94], [1.34, 38.84], [1.22, 38.92]]],
        },
      },
      {
        type: 'Feature',
        properties: { name: 'Tenerife' },
        geometry: {
          type: 'Polygon',
          coordinates: [[[-9.40, 35.15], [-9.02, 35.48], [-8.84, 35.34], [-9.16, 35.02], [-9.40, 35.15]]],
        },
      },
      {
        type: 'Feature',
        properties: { name: 'Gran Canaria' },
        geometry: {
          type: 'Polygon',
          coordinates: [[[-8.48, 34.96], [-8.22, 35.12], [-8.02, 34.92], [-8.24, 34.72], [-8.48, 34.96]]],
        },
      },
      {
        type: 'Feature',
        properties: { name: 'Fuerteventura' },
        geometry: {
          type: 'Polygon',
          coordinates: [[[-7.80, 35.12], [-7.58, 35.22], [-7.48, 34.86], [-7.72, 34.78], [-7.80, 35.12]]],
        },
      },
      {
        type: 'Feature',
        properties: { name: 'Lanzarote' },
        geometry: {
          type: 'Polygon',
          coordinates: [[[-7.46, 35.42], [-7.28, 35.50], [-7.22, 35.26], [-7.40, 35.22], [-7.46, 35.42]]],
        },
      },
    ],
  };
  if (typeof echarts !== 'undefined' && typeof echarts.registerMap === 'function') {
    echarts.registerMap('spain_ine', SPAIN_GEOJSON);
  }

  // ==================== GLOSARIO MODAL ====================
  const glossModal = document.getElementById('glossary-modal');
  const openGloss = () => glossModal && glossModal.classList.add('open');
  const closeGloss = () => glossModal && glossModal.classList.remove('open');
  const btnOpenG = document.getElementById('btn-open-glossary');
  if (btnOpenG) btnOpenG.addEventListener('click', openGloss);
  const btnCloseG = document.getElementById('btn-close-glossary');
  if (btnCloseG) btnCloseG.addEventListener('click', closeGloss);
  if (glossModal) {
    glossModal.addEventListener('click', (e) => { if (e.target === glossModal) closeGloss(); });
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeGloss(); });

  // ==================== HEADER HERO STATS ====================
  const lastRptH = DATA.rpt_timeline[DATA.rpt_timeline.length - 1];
  const age26H = DM.ine_vs_age_misma_fecha[DM.ine_vs_age_misma_fecha.length - 1];
  const recLastH = DM.reconversion_estructural[DM.reconversion_estructural.length - 1];
  const a2VacPctH = (100 * lastRptH.A2.vacantes) / lastRptH.A2.dotados;
  const p2526H = DM.pipeline_25_26;
  document.getElementById('hero-stats-strip').innerHTML = `
    <button class="hero-stat" data-jump-tab="resumen" type="button">
      <div class="hero-stat-val">${fmt(recLastH.total_ocupados)} puestos ocupados</div>
      <div class="hero-stat-lbl">RPT Oct 2026 · +233 en A1+A2 y -182 en la base desde Jun 2023</div>
      <span class="hero-stat-cta">Ver flujo y plantilla →</span>
    </button>
    <button class="hero-stat hs-alert" data-jump-tab="resumen" type="button">
      <div class="hero-stat-val">${pct(age26H.ine.pct_ge50)} tiene ≥50 años</div>
      <div class="hero-stat-lbl">Ene 2026 · +${age26H.brecha_ge50_pp.toFixed(1).replace('.', ',')} pp sobre la media AGE (${pct(age26H.age.pct_ge50)})</div>
      <span class="hero-stat-cta">Ver Baby Boom INE vs. AGE →</span>
    </button>
    <button class="hero-stat hs-a2" data-jump-tab="delegaciones" type="button">
      <div class="hero-stat-val">${pct(a2VacPctH)} vacantes en A2</div>
      <div class="hero-stat-lbl">${fmt(lastRptH.A2.vacantes)} plazas libres (${fmt(DM.vacantes_cronicas.A2.total)} crónicas) · solo 1 crónica en A1</div>
      <span class="hero-stat-cta">Explorar 52 Delegaciones →</span>
    </button>
    <button class="hero-stat hs-c1" data-jump-tab="oep" type="button">
      <div class="hero-stat-val">${fmt(p2526H.A1_CSEE.total_pipeline)} A1 · ${fmt(p2526H.A2_CDEE.total_pipeline)} A2 · ${fmt(p2526H.C1_EST.total_pipeline)} C1</div>
      <div class="hero-stat-lbl">Plazas ya aprobadas en OEP 2025 + 2026 pendientes de entrar</div>
      <span class="hero-stat-cta">Abrir OEP y Simulador →</span>
    </button>
  `;

  // ==================== EPISTEMIC HIGHLIGHT FILTER (MULTI-TAG) ====================
  let curEpFilter = 'all';
  function applyEpFilter() {
    const nodes = document.querySelectorAll('[data-ep]');
    if (curEpFilter === 'all') {
      document.body.classList.remove('ep-filter-on');
      nodes.forEach((el) => { el.classList.remove('ep-dim', 'ep-match'); });
      return;
    }
    document.body.classList.add('ep-filter-on');
    nodes.forEach((el) => {
      const tags = (el.dataset.ep || '').split(/\s+/);
      const match = tags.includes(curEpFilter);
      el.classList.toggle('ep-match', match);
      el.classList.toggle('ep-dim', !match);
    });
  }
  document.querySelectorAll('#ep-filter-group .ep-filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#ep-filter-group .ep-filter-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      curEpFilter = btn.dataset.epFilter;
      applyEpFilter();
    });
  });

  // ==================== TABS, ACCESOS RÁPIDOS, HASH URL Y ACORDEONES ====================
  const VALID_TABS = new Set(['resumen', 'oep', 'carrera', 'delegaciones', 'auditoria']);
  function activateTab(tabName, scrollTop = false, updateHash = true) {
    if (!VALID_TABS.has(tabName)) return;
    document.querySelectorAll('.tab-btn').forEach((b) => {
      const isAct = b.dataset.tab === tabName;
      b.classList.toggle('active', isAct);
      if (typeof b.setAttribute === 'function') b.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tabName));
    if (updateHash && typeof window !== 'undefined' && window.history && typeof window.history.replaceState === 'function') {
      try { window.history.replaceState(null, '', '#' + tabName); } catch (_) {}
    }
    if (scrollTop && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setTimeout(() => Object.values(charts).forEach((c) => c && c.resize()), 50);
  }
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => activateTab(btn.dataset.tab, false, true));
  });
  document.querySelectorAll('[data-jump-tab]').forEach((btn) => {
    btn.addEventListener('click', () => activateTab(btn.dataset.jumpTab, true, true));
  });
  if (typeof window !== 'undefined' && window.location && window.location.hash) {
    const initialTab = window.location.hash.replace(/^#/, '');
    if (VALID_TABS.has(initialTab)) activateTab(initialTab, false, false);
  }
  document.querySelectorAll('details.fold-card').forEach((det) => {
    det.addEventListener('toggle', () => {
      if (det.open) {
        setTimeout(() => Object.values(charts).forEach((c) => c && c.resize()), 40);
      }
    });
  });

  // ==================== COMMON SHORTCUTS ====================
  const lastRpt = DATA.rpt_timeline[DATA.rpt_timeline.length - 1];
  const firstRpt = DATA.rpt_timeline[0];
  const b26 = DATA.demografia.efectivos_subgrupo_ine[DATA.demografia.efectivos_subgrupo_ine.length - 1];
  const age26Row = DM.ine_vs_age_misma_fecha[DM.ine_vs_age_misma_fecha.length - 1];
  const recFirst = DM.reconversion_estructural[0];
  const recLast = DM.reconversion_estructural[DM.reconversion_estructural.length - 1];
  const salHist = DM.evolucion_salarial_2010_2026;
  const sal10 = salHist[0];
  const sal26 = salHist[salHist.length - 1];

  // ==================== TAB 1: DIAGNÓSTICO, FLUJO Y BABY BOOM ====================
  const totPipeA1 = DM.pipeline_25_26.A1_CSEE.total_pipeline;
  const totPipeA2 = DM.pipeline_25_26.A2_CDEE.total_pipeline;

  function renderSankeyFlujo() {
    const sk = DM.flujo_sankey_ine;
    const narrow = isNarrow();
    const depthMap = {
      'A1 Turno Libre (+2 Estab.)': 0,
      'A1 Prom. Interna (desde A2)': 0,
      'A2 Turno Libre (+8 Estab.)': 0,
      'A2 Prom. Interna (casi desierta)': 0,
      'C1 Oposición (TL+PI)': 0,
      'C1 Funcionarización (M1→C1)': 0,
      'A1 Estadísticos Superiores': 1,
      'A2 Diplomados Estadística': 1,
      'C1 Adm. Estadística': 1,
      'INE Sede Central (Madrid)': 2,
      'INE 52 Delegaciones': 2,
      'Otros Ministerios / AEAT': 2,
    };
    const shortMap = {
      'A1 Turno Libre (+2 Estab.)': 'A1 TL',
      'A1 Prom. Interna (desde A2)': 'A1 PI',
      'A2 Turno Libre (+8 Estab.)': 'A2 TL',
      'A2 Prom. Interna (casi desierta)': 'A2 PI',
      'C1 Oposición (TL+PI)': 'C1 Opos.',
      'C1 Funcionarización (M1→C1)': 'C1 Func.',
      'A1 Estadísticos Superiores': 'A1',
      'A2 Diplomados Estadística': 'A2',
      'C1 Adm. Estadística': 'C1',
      'INE Sede Central (Madrid)': 'SS.CC.\nMadrid',
      'INE 52 Delegaciones': '52 Deleg.',
      'Otros Ministerios / AEAT': 'Otros Min.',
    };
    const nodesWithDepth = sk.nodes.map((n) => ({
      ...n,
      depth: depthMap[n.name] != null ? depthMap[n.name] : undefined,
    }));
    getChart('chart-sankey-flujo').setOption({
      tooltip: {
        trigger: 'item',
        triggerOn: 'mousemove|click',
        confine: true,
        formatter: (p) => {
          if (p.dataType === 'edge') {
            return `<strong>${esc(p.data.source)} → ${esc(p.data.target)}</strong><br/>Nombramientos BOE (2020–26): <b>${fmt(p.data.value)}</b> plazas`;
          }
          return `<strong>${esc(p.name)}</strong><br/>Total flujo (2020–26): <b>${fmt(p.value)}</b> plazas`;
        },
      },
      series: [{
        type: 'sankey',
        left: narrow ? 4 : 14,
        right: narrow ? 96 : 220,
        top: 12,
        bottom: 14,
        nodeWidth: narrow ? 10 : 18,
        nodeGap: narrow ? 12 : 14,
        emphasis: { focus: 'adjacency' },
        lineStyle: { color: 'gradient', curveness: 0.45, opacity: 0.42 },
        label: {
          fontSize: narrow ? 9.5 : 11.5,
          fontWeight: 600,
          color: '#0f172a',
          width: narrow ? 86 : 202,
          overflow: 'break',
          formatter: (p) => {
            const lbl = narrow ? (shortMap[p.name] || p.name) : p.name;
            return `${lbl} (${fmt(p.value)})`;
          },
        },
        data: nodesWithDepth,
        links: sk.links,
      }],
    }, true);
  }
  renderSankeyFlujo();
  responsiveRenderers.push(renderSankeyFlujo);

  document.getElementById('causes-grid').innerHTML = `
    <div class="cause-card cc-1" data-ep="direct interp">
      <div style="display:flex;align-items:center;gap:8px"><span class="cause-num">1</span><h3 class="cause-title">Tecnificación y expansión A1 en Madrid</h3></div>
      <p class="cause-body">El <strong>RD 965/2025</strong> (4ª D.G. Cuentas Nacionales + Laboratorio de Datos) y el <strong>PEN 2025–2028</strong> explican el salto de <strong>+65 A1 N26</strong> en oct-2026. <strong>0/52 delegaciones</strong> tienen más de 1 A1.</p>
      <div class="cause-foot">${epBadge('direct', 'BOE / RPT')} ${epBadge('interp', 'RD 965/2025')}</div>
    </div>
    <div class="cause-card cc-2" data-ep="direct interp">
      <div style="display:flex;align-items:center;gap:8px"><span class="cause-num">2</span><h3 class="cause-title">Contracción y externalización del campo</h3></div>
      <p class="cause-body">La base cae de <strong>69,9 % a 62,5 %</strong> (−664 laborales M1 ocupados y <strong>1.116 vacantes M1</strong> en extinción/CRJ), sustituida por registros administrativos (<em>DataStat</em>, <em>Padrón online</em>) y contratas externas.</p>
      <div class="cause-foot">${epBadge('direct', 'RPT')} ${epBadge('interp', 'PEN + Prensa')}</div>
    </div>
    <div class="cause-card cc-3" data-ep="direct inferred">
      <div style="display:flex;align-items:center;gap:8px"><span class="cause-num">3</span><h3 class="cause-title">Erosión salarial real y vivienda en Madrid</h3></div>
      <p class="cause-body">Sin productividad, A1/A2 pierden <strong>−17 % / −16 %</strong> vs. IPC desde 2010 y <strong>−38 %</strong> vs. vivienda desde 2015. En Sede Central Madrid (<strong>28.739 €</strong> en N20), A2 acumula <strong>28,9 %</strong> de vacantes.</p>
      <div class="cause-foot">${epBadge('direct', 'Hacienda + IPC')} ${epBadge('inferred', 'Cálculo real')}</div>
    </div>
    <div class="cause-card cc-4" data-ep="direct inferred interp">
      <div style="display:flex;align-items:center;gap:8px"><span class="cause-num">4</span><h3 class="cause-title">Promoción Interna asimétrica</h3></div>
      <p class="cause-body"><strong>A2→A1</strong> cubre ~64 % reciente (+15.082 € desde N20) y, junto al Turno Libre, vacía A2 en Madrid. <strong>C1→A2</strong> estuvo casi desierta (9,3 % en 2014–26), pero los <strong>389 C1 TL (441 con PI)</strong> de 2023–26 crean cantera.</p>
      <div class="cause-foot">${epBadge('direct', 'BOE PI')} ${epBadge('interp', 'Cantera 27–29')}</div>
    </div>
    <div class="cause-card cc-5" data-ep="direct inferred interp">
      <div style="display:flex;align-items:center;gap:8px"><span class="cause-num">5</span><h3 class="cause-title">Baby Boom en la base + ciclo fiscal</h3></div>
      <p class="cause-body">El INE supera en <strong>+14,7 pp</strong> a la AGE en ≥50 años (67,4 % vs. 52,7 %), pero <strong>~80 % de las bajas a 10 años</strong> son base operativa. Las OEP 2025–26 en tránsito suman <strong>${totPipeA1} A1 y ${totPipeA2} A2</strong>.</p>
      <div class="cause-foot">${epBadge('direct', 'BEPSAP 26')} ${epBadge('interp', 'Simulador')}</div>
    </div>
  `;

  document.querySelector('#tbl-evidencia-externa tbody').innerHTML = (DM.evidencia_externa || []).map((ev) => `
    <tr>
      <td style="white-space:nowrap"><strong>${esc(ev.fecha)}</strong></td>
      <td><a class="link-boe" href="${esc(safeUrl(ev.url))}" target="_blank" rel="noopener noreferrer">${esc(ev.norma_medio)}</a><br/><span class="badge-inline ${String(ev.tipo).includes('Norma') || String(ev.tipo).includes('Plan') ? 'badge-blue' : 'badge-amber'}">${esc(ev.tipo)}</span></td>
      <td><strong>${esc(ev.tesis)}</strong></td>
      <td>${esc(ev.resumen)}</td>
      <td style="color:#065f46">${esc(ev.encaje_datos)}</td>
    </tr>
  `).join('');

  let rptScope = 'all';
  let rptMetric = 'ocupados';
  const rptScopeLabels = { all: 'Todo el INE', delegaciones: 'Solo 52 Delegaciones', sscc: 'Solo Sede Central (Madrid)' };
  const rptMetricLabels = { ocupados: 'Puestos ocupados', dotados: 'Puestos dotados', vacantes: 'Puestos vacantes' };
  function renderRptEvol() {
    document.getElementById('rpt-active-chip').textContent = `${rptScopeLabels[rptScope]} · ${rptMetricLabels[rptMetric]}`;
    const dates = DATA.rpt_timeline.map((s) => shortDate(s.vigencia));
    const getSeries = (grp) =>
      DATA.rpt_timeline.map((s) => {
        const src = rptScope === 'all' ? s : s[rptScope];
        return src && src[grp] ? src[grp][rptMetric] : 0;
      });
    getChart('chart-rpt-evol').setOption({
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, type: 'scroll' },
      grid: { left: 16, right: 20, top: 44, bottom: 54, containLabel: true },
      xAxis: { type: 'category', data: dates },
      yAxis: { type: 'value', name: rptMetricLabels[rptMetric], nameTextStyle: { align: 'left', padding: [0, 0, 0, -4] } },
      series: [
        { name: 'A1 (puro)', type: 'line', smooth: 0.25, symbolSize: 7, lineStyle: { width: 3 }, itemStyle: { color: COLORS.A1 }, data: getSeries('A1') },
        { name: 'A1A2 (doble)', type: 'line', smooth: 0.25, lineStyle: { width: 2, type: 'dashed' }, itemStyle: { color: COLORS.A1A2 }, data: getSeries('A1A2') },
        { name: 'A2 (puro)', type: 'line', smooth: 0.25, symbolSize: 7, lineStyle: { width: 3 }, itemStyle: { color: COLORS.A2 }, data: getSeries('A2') },
        { name: 'A2C1 (doble)', type: 'line', smooth: 0.25, lineStyle: { width: 2, type: 'dashed' }, itemStyle: { color: COLORS.A2C1 }, data: getSeries('A2C1') },
        { name: 'C1 (puro)', type: 'line', smooth: 0.25, symbolSize: 7, lineStyle: { width: 3 }, itemStyle: { color: COLORS.C1 }, data: getSeries('C1') },
        { name: 'Laborales M1/3G', type: 'line', smooth: 0.25, symbolSize: 7, lineStyle: { width: 3 }, itemStyle: { color: COLORS.M1 }, data: getSeries('M1_lab') },
      ],
    }, true);
  }
  document.querySelectorAll('#rpt-scope-pills .pill-btn').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#rpt-scope-pills .pill-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      rptScope = b.dataset.scope;
      renderRptEvol();
    });
  });
  document.querySelectorAll('#rpt-metric-pills .pill-btn').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#rpt-metric-pills .pill-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      rptMetric = b.dataset.metric;
      renderRptEvol();
    });
  });
  renderRptEvol();

  (function renderReconversion() {
    const rec = DM.reconversion_estructural;
    getChart('chart-reconversion').setOption({
      tooltip: { trigger: 'axis', valueFormatter: (v) => (typeof v === 'number' ? v.toFixed(1).replace('.', ',') + ' %' : v) },
      legend: { bottom: 0, type: 'scroll' },
      grid: { left: 16, right: 20, top: 40, bottom: 54, containLabel: true },
      xAxis: { type: 'category', data: rec.map((x) => shortDate(x.vigencia)) },
      yAxis: { type: 'value', max: 80, name: '% ocupados', nameTextStyle: { align: 'left' }, axisLabel: { formatter: '{value} %' } },
      series: [
        { name: 'Base operativa (C1+C2+Lab.)', type: 'line', smooth: 0.25, symbolSize: 7, lineStyle: { width: 3 }, itemStyle: { color: COLORS.M1 }, areaStyle: { color: 'rgba(124,58,237,0.08)' }, data: rec.map((x) => x.base_pct) },
        { name: 'A2 puro', type: 'line', smooth: 0.25, symbolSize: 6, lineStyle: { width: 3 }, itemStyle: { color: COLORS.A2 }, data: rec.map((x) => x.a2_pct) },
        { name: 'A1 puro', type: 'line', smooth: 0.25, symbolSize: 6, lineStyle: { width: 3 }, itemStyle: { color: COLORS.A1 }, data: rec.map((x) => x.a1_pct) },
        { name: 'A1A2 (doble)', type: 'line', smooth: 0.25, lineStyle: { width: 2, type: 'dashed' }, itemStyle: { color: COLORS.A1A2 }, data: rec.map((x) => x.a1a2_pct) },
      ],
    });
  })();

  (function renderC1M1() {
    const dates = DATA.rpt_timeline.map((s) => shortDate(s.vigencia));
    getChart('chart-c1-m1').setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, type: 'scroll' },
      grid: { left: 16, right: 20, top: 42, bottom: 54, containLabel: true },
      xAxis: { type: 'category', data: dates },
      yAxis: { type: 'value', name: 'Puestos ocupados', nameTextStyle: { align: 'left' } },
      series: [
        { name: 'Funcionarios C1', type: 'bar', stack: 'op', itemStyle: { color: COLORS.C1 }, data: DATA.rpt_timeline.map((s) => s.C1.ocupados) },
        { name: 'Laborales M1/3G', type: 'bar', stack: 'op', itemStyle: { color: COLORS.M1 }, data: DATA.rpt_timeline.map((s) => s.M1_lab.ocupados) },
        { name: 'Total combinado (C1+M1)', type: 'line', smooth: 0.2, lineStyle: { width: 3, color: COLORS.DARK }, itemStyle: { color: COLORS.DARK }, data: DATA.rpt_timeline.map((s) => s.C1_mas_M1.ocupados) },
      ],
    });
  })();

  (function renderRenovAnual() {
    const yrs = DATA.oep_vs_nombramientos.A1_CSEE.map((s) => s.anio);
    const ineOf = (body) => DATA.oep_vs_nombramientos[body].map((s) => s.dest_ine_deleg + s.dest_ine_sscc);
    const c1Op = DATA.oep_vs_nombramientos.C1_EST.map((s) => s.dest_ine_deleg + s.dest_ine_sscc - s.nomb_crj);
    const c1Crj = DATA.oep_vs_nombramientos.C1_EST.map((s) => s.nomb_crj);
    getChart('chart-renov-anual').setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, type: 'scroll' },
      grid: { left: 16, right: 16, top: 42, bottom: 54, containLabel: true },
      xAxis: { type: 'category', data: yrs },
      yAxis: { type: 'value', name: 'Altas en el INE', nameTextStyle: { align: 'left' } },
      series: [
        { name: 'A1 (INE)', type: 'bar', stack: 'n', itemStyle: { color: COLORS.A1 }, data: ineOf('A1_CSEE') },
        { name: 'A2 (INE)', type: 'bar', stack: 'n', itemStyle: { color: COLORS.A2 }, data: ineOf('A2_CDEE') },
        { name: 'C1 Oposición', type: 'bar', stack: 'n', itemStyle: { color: COLORS.C1 }, data: c1Op },
        { name: 'C1 Funcionarización (M1→C1)', type: 'bar', stack: 'n', itemStyle: { color: COLORS.M1 }, data: c1Crj },
      ],
    });
  })();

  (function renderRptTable() {
    const rowsDef = [
      ['A1', 'A1 — Estadísticos Superiores / Dirección (puro)'],
      ['A1A2', 'A1A2 — Doble adscripción (Jefaturas / Técnicos)'],
      ['A2', 'A2 — Diplomados en Estadística / Técnicos (puro)'],
      ['A2C1', 'A2C1 — Doble adscripción (Gestión / Secciones)'],
      ['C1', 'C1 — Administrativos Estadística (puro)'],
      ['C1C2', 'C1C2 — Doble adscripción administrativa'],
      ['C2', 'C2 — Auxiliar administrativo'],
      ['M1_lab', 'Laborales M1 / 3G (Campo / Encuestadores)'],
      ['C1_mas_M1', 'Combinado Operativo (C1 puro + Laborales M1)'],
    ];
    document.querySelector('#tbl-rpt-snapshot tbody').innerHTML = rowsDef.map(([k, label]) => {
      const t = lastRpt[k];
      const d = lastRpt.delegaciones[k];
      const sc = lastRpt.sscc[k];
      const pv = t.dotados ? (100 * t.vacantes) / t.dotados : 0;
      const badgeCls = pv >= 20 ? 'badge-red' : pv >= 12 ? 'badge-amber' : 'badge-green';
      const cr = DM.vacantes_cronicas[k];
      const crHtml = cr ? `<span class="badge-inline ${cr.total >= 20 ? 'badge-red' : cr.total >= 5 ? 'badge-amber' : 'badge-green'}">${cr.total}</span>` : '<span style="color:var(--ink-soft)">—</span>';
      return `<tr ${k === 'C1_mas_M1' ? 'style="background:#f8fafc;font-weight:700"' : ''}>
        <td>${label}</td>
        <td class="num">${fmt(t.dotados)}</td>
        <td class="num">${fmt(t.ocupados)}</td>
        <td class="num">${fmt(t.vacantes)}</td>
        <td class="num"><span class="badge-inline ${badgeCls}">${pct(pv)}</span></td>
        <td class="num">${crHtml}</td>
        <td class="num">${d ? `${fmt(d.dotados)} (${fmt(d.vacantes)} vac)` : '—'}</td>
        <td class="num">${sc ? `${fmt(sc.dotados)} (${fmt(sc.vacantes)} vac)` : '—'}</td>
      </tr>`;
    }).join('');
  })();

  // ==================== TAB 2: OEP, PROMOCIÓN INTERNA Y DESTINOS ====================
  let curOepBody = 'A1_CSEE';
  const BODY_NAMES = {
    A1_CSEE: 'A1 — Estadísticos Superiores (0606)',
    A2_CDEE: 'A2 — Diplomados en Estadística (0619)',
    C1_EST: 'C1 — Administrativos de Estadística (1135N)',
  };
  const BODY_SHORT = {
    A1_CSEE: 'A1 Estadísticos Superiores',
    A2_CDEE: 'A2 Diplomados Estadística',
    C1_EST: 'C1 Adm. Estadística',
  };

  function shortenOrg(s) {
    return (s || '')
      .replace('Economía — D.G. Seguros y Fondos Pensiones', 'D.G. Seguros y Pensiones')
      .replace('Economía — Tesoro y Análisis Macroeconómico', 'Tesoro y Análisis Macro')
      .replace('Transformación Digital y Función Pública', 'Transf. Digital y Func. Púb.')
      .replace('Derechos Sociales, Consumo y Juventud', 'Derechos Soc. y Consumo')
      .replace('Presidencia, Justicia y Pol. Territorial', 'Presidencia y Justicia')
      .replace('Transportes y Movilidad Sostenible', 'Transportes y Movilidad')
      .replace('Ciencia, Innovación y Universidades', 'Ciencia y Universidades')
      .replace('Educación, FP, Cultura y Deporte', 'Educación y Cultura')
      .replace('Agricultura, Pesca y Alimentación', 'Agricultura y Pesca')
      .replace('Economía (Otros centros fuera INE)', 'Economía (otros centros)')
      .replace('Agencia Tributaria (AEAT)', 'Agencia Tributaria (AEAT)');
  }

  function renderTabOep() {
    const ser = DATA.oep_vs_nombramientos[curOepBody];
    const k = DATA.body_kpis[curOepBody];
    const pipe = DM.pipeline_25_26[curOepBody];
    const piInfo = DM.ciclo_pi[curOepBody];
    const colMain = curOepBody === 'A1_CSEE' ? COLORS.A1 : curOepBody === 'A2_CDEE' ? COLORS.A2 : COLORS.C1;

    // Actualizar TODOS los indicadores visibles del cuerpo seleccionado
    document.getElementById('oep-active-pill').textContent = `Viendo ahora: ${BODY_NAMES[curOepBody]}`;
    document.querySelectorAll('.oep-body-chip').forEach((el) => { el.textContent = BODY_SHORT[curOepBody]; });
    document.getElementById('title-tbl-oep').textContent = `Tabla anual completa (2012–2026) — ${BODY_NAMES[curOepBody]}`;
    document.getElementById('title-otros-min').textContent = `Otros Ministerios que absorben ${BODY_SHORT[curOepBody]} (2019–2026)`;

    const pi2014Pct = piInfo.oep_pi_2014_2026 ? (100 * piInfo.nomb_pi_2014_2026) / piInfo.oep_pi_2014_2026 : 0;
    const piDescMap = {
      A1_CSEE: `Serie 2014–2026: ${piInfo.nomb_pi_2014_2026} aprobados de ${piInfo.oep_pi_2014_2026} ofertadas (${pct(pi2014Pct)}; sube al ${pct(k.cobertura_pi_pct)} en el ciclo reciente).`,
      A2_CDEE: `Serie 2014–2026: solo ${piInfo.nomb_pi_2014_2026} aprobados de ${piInfo.oep_pi_2014_2026} ofertadas (${pct(pi2014Pct)}, casi desierta).`,
      C1_EST: `Serie 2014–2026: ${piInfo.nomb_pi_2014_2026} aprobados de ${piInfo.oep_pi_2014_2026} ofertadas (${pct(pi2014Pct)}), aparte de los 301 de funcionarización CRJ en 2026.`,
    };
    document.getElementById('desc-ciclo-pi').textContent = piDescMap[curOepBody];

    const rec20 = ser.filter((x) => x.anio >= 2020);
    const nombEstab20 = rec20.reduce((a, x) => a + x.nomb_estab, 0);
    const destDel20 = rec20.reduce((a, x) => a + x.dest_ine_deleg, 0);
    const destSc20 = rec20.reduce((a, x) => a + x.dest_ine_sscc, 0);
    const destOm20 = rec20.reduce((a, x) => a + x.dest_otros_min, 0);
    const destTot20 = Math.max(1, destDel20 + destSc20 + destOm20);
    const pctIne20 = (100 * (destDel20 + destSc20)) / destTot20;
    const pctDel20 = (100 * destDel20) / destTot20;
    const pctSc20 = (100 * destSc20) / destTot20;
    const pctOm20 = (100 * destOm20) / destTot20;

    document.getElementById('kpi-oep').innerHTML = `
      <div class="kpi-card c-a1" data-ep="direct">
        <div class="kpi-top"><div class="kpi-label">Nombrados BOE 2020–2026 (${BODY_SHORT[curOepBody]})</div>${epBadge('direct', 'Directo')}</div>
        <div class="kpi-val">${fmt(k.nombrados_2020_2026)}</div>
        <div class="kpi-sub">TL: <strong>${fmt(k.nombrados_2020_2026_tl)}</strong> · PI: <strong>${fmt(k.nombrados_2020_2026_pi)}</strong>${nombEstab20 ? ` · Estab.: <strong>${fmt(nombEstab20)}</strong>` : ''}${k.nombrados_2020_2026_crj ? ` · CRJ: <strong>${fmt(k.nombrados_2020_2026_crj)}</strong>` : ''}</div>
      </div>
      <div class="kpi-card c-a2" data-ep="inferred">
        <div class="kpi-top"><div class="kpi-label">Cobertura OEP → BOE (ciclo reciente)</div>${epBadge('inferred', 'Cálculo')}</div>
        <div class="kpi-val">${k.cobertura_tl_pct != null ? pct(k.cobertura_tl_pct) : '—'} <span style="font-size:0.85rem;color:var(--ink-soft)">Turno Libre</span></div>
        <div class="kpi-sub">PI reciente: <span class="badge-inline ${k.cobertura_pi_pct < 30 ? 'badge-red' : 'badge-amber'}">${pct(k.cobertura_pi_pct)}</span> · Serie 2014–26: <strong>${pct(pi2014Pct)}</strong> (${piInfo.nomb_pi_2014_2026}/${piInfo.oep_pi_2014_2026})</div>
      </div>
      <div class="kpi-card c-c1" data-ep="direct">
        <div class="kpi-top"><div class="kpi-label">Destino real 2020–2026: INE vs. Otros</div>${epBadge('direct', 'Directo')}</div>
        <div class="kpi-val">${pct(pctIne20)} <span style="font-size:0.85rem;color:var(--ink-soft)">INE (${fmt(destDel20 + destSc20)})</span></div>
        <div class="kpi-sub">Deleg.: <strong>${pct(pctDel20)}</strong> · Madrid: <strong>${pct(pctSc20)}</strong> · Otros Min.: <strong>${pct(pctOm20)}</strong></div>
      </div>
      <div class="kpi-card c-m1" data-ep="direct">
        <div class="kpi-top"><div class="kpi-label">Plazas ya aprobadas (OEP 2025 + 2026)</div>${epBadge('direct', 'Directo')}</div>
        <div class="kpi-val">${fmt(pipe.total_pipeline)} plazas</div>
        <div class="kpi-sub">OEP 2025: <strong>${pipe.oep_2025_total}</strong> + OEP 2026: <strong>${pipe.oep_2026_total}</strong> (TL ${pipe.tl_pipeline} · PI ${pipe.pi_pipeline})</div>
      </div>
    `;

    const yrs = ser.map((s) => s.anio);
    getChart('chart-oep-vs-nomb').setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, type: 'scroll' },
      grid: { left: 16, right: 16, top: 42, bottom: 54, containLabel: true },
      xAxis: { type: 'category', data: yrs },
      yAxis: { type: 'value', name: 'Plazas', nameTextStyle: { align: 'left' } },
      series: [
        { name: 'OEP Turno Libre', type: 'bar', stack: 'oep', itemStyle: { color: colMain }, data: ser.map((s) => s.oep_tl) },
        { name: 'OEP Prom. Interna', type: 'bar', stack: 'oep', itemStyle: { color: '#93c5fd' }, data: ser.map((s) => s.oep_pi) },
        { name: 'OEP Estabilización', type: 'bar', stack: 'oep', itemStyle: { color: '#cbd5e1' }, data: ser.map((s) => s.oep_estab) },
        { name: 'Nombrados BOE (TL+PI+Estab.)', type: 'line', smooth: 0.2, symbolSize: 7, lineStyle: { width: 3, color: COLORS.DARK }, itemStyle: { color: COLORS.DARK }, data: ser.map((s) => s.nomb_tl + s.nomb_pi + s.nomb_estab) },
      ],
    }, true);

    getChart('chart-ciclo-pi').setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, type: 'scroll' },
      grid: { left: 16, right: 16, top: 42, bottom: 54, containLabel: true },
      xAxis: { type: 'category', data: piInfo.serie.map((x) => x.anio) },
      yAxis: { type: 'value', name: 'Plazas PI', nameTextStyle: { align: 'left' } },
      series: [
        { name: 'OEP PI ofertadas', type: 'bar', itemStyle: { color: '#cbd5e1' }, data: piInfo.serie.map((x) => x.oep_pi) },
        { name: 'Nombrados PI reales', type: 'bar', itemStyle: { color: colMain }, data: piInfo.serie.map((x) => x.nomb_pi) },
      ],
    }, true);

    const piNotes = {
      A1_CSEE: `${epBadge('inferred', 'Cascada A2 → A1')} <strong>A2 → A1 vacía puestos A2 por doble vía (PI y Turno Libre):</strong> Entre 2014 y 2026 se nombraron <strong>${DM.ciclo_pi.A1_CSEE.nomb_pi_2014_2026} A1 por Promoción Interna</strong> (47,6 % en 2014–26; 64,0 % reciente), y además numerosos A2 en activo aprueban A1 presentándose por <strong>Turno Libre</strong> (sin esperar 2 años). ${epBadge('interp', 'Efecto techo')} Como A1 no tiene grupo superior, concentra competencia en niveles N26 → N28/N29.`,
      A2_CDEE: `${epBadge('direct', 'PI casi desierta 2014–2026')} Solo <strong>${DM.ciclo_pi.A2_CDEE.nomb_pi_2014_2026} nombrados de ${DM.ciclo_pi.A2_CDEE.oep_pi_2014_2026} plazas ofertadas (9,3 %)</strong> porque hasta 2022 apenas había C1 jóvenes y saltar de C1 N16 provincial a A2 N20 Madrid deja ~+320 €/mes netos tras IRPF. ${epBadge('interp', 'Posible despertar 2027–29')} Los <strong>389 C1 de Turno Libre (441 con PI)</strong> ingresados en 2023–26 amplían la cantera.`,
      C1_EST: `${epBadge('direct', 'Doble vía en C1')} Junto a la oposición de 2023–26 (<strong>389 Turno Libre + 52 PI = 441 altas</strong>; 37,5 % cobertura PI en 2014–26 y 28,8 % reciente), en junio 2026 se nombraron <strong>301 C1 por funcionarización</strong> (laborales M1 que pasan a C1). ${epBadge('inferred', 'Matiz clave')} Esos 301 conservan la edad del colectivo M1 y no rejuvenecen la plantilla.`,
    };
    document.getElementById('callout-pi-ciclo').innerHTML = piNotes[curOepBody];

    getChart('chart-destinos-bloque').setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, type: 'scroll' },
      grid: { left: 16, right: 16, top: 42, bottom: 54, containLabel: true },
      xAxis: { type: 'category', data: yrs },
      yAxis: { type: 'value', name: 'Nombrados', nameTextStyle: { align: 'left' } },
      series: [
        { name: 'INE — Delegaciones', type: 'bar', stack: 'dest', itemStyle: { color: COLORS.A2 }, data: ser.map((s) => s.dest_ine_deleg) },
        { name: 'INE — Sede Central (Madrid)', type: 'bar', stack: 'dest', itemStyle: { color: COLORS.A1 }, data: ser.map((s) => s.dest_ine_sscc) },
        { name: 'Otros Ministerios / AGE', type: 'bar', stack: 'dest', itemStyle: { color: '#f59e0b' }, data: ser.map((s) => s.dest_otros_min) },
      ],
    }, true);

    const cardOm = document.getElementById('card-otros-min');
    const gridDest = document.getElementById('grid-destinos-oep');
    if (curOepBody === 'C1_EST') {
      cardOm.style.display = 'none';
      gridDest.style.gridTemplateColumns = '1fr';
    } else {
      cardOm.style.display = 'block';
      gridDest.style.gridTemplateColumns = '';
      const omList = (DATA.otros_ministerios_desglose[curOepBody] || []).slice(0, 12).reverse();
      getChart('chart-otros-min').setOption({
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          formatter: (p) => `<strong>${esc(omList[p[0].dataIndex].organismo)}</strong><br/>Nombrados (2019–26): <b>${fmt(p[0].value)}</b>`,
        },
        grid: { left: 12, right: 42, top: 18, bottom: 26, containLabel: true },
        xAxis: { type: 'value' },
        yAxis: { type: 'category', data: omList.map((x) => shortenOrg(x.organismo)), axisLabel: { fontSize: 10.5 } },
        series: [{
          name: 'Nombrados fuera del INE',
          type: 'bar',
          itemStyle: { color: curOepBody === 'A1_CSEE' ? '#3b82f6' : '#10b981', borderRadius: [0, 4, 4, 0] },
          label: { show: true, position: 'right', fontWeight: 700, color: '#0f172a' },
          data: omList.map((x) => x.plazas),
        }],
      }, true);
    }

    const sumCols = (list) => ({
      oep_tl: list.reduce((a, x) => a + x.oep_tl, 0),
      oep_pi: list.reduce((a, x) => a + x.oep_pi, 0),
      oep_estab: list.reduce((a, x) => a + x.oep_estab, 0),
      oep_total: list.reduce((a, x) => a + x.oep_total, 0),
      nomb_tl: list.reduce((a, x) => a + x.nomb_tl, 0),
      nomb_pi: list.reduce((a, x) => a + x.nomb_pi, 0),
      nomb_crj: list.reduce((a, x) => a + x.nomb_crj + x.nomb_estab, 0),
      nomb_total: list.reduce((a, x) => a + x.nomb_total, 0),
      dest_ine_deleg: list.reduce((a, x) => a + x.dest_ine_deleg, 0),
      dest_ine_sscc: list.reduce((a, x) => a + x.dest_ine_sscc, 0),
      dest_otros_min: list.reduce((a, x) => a + x.dest_otros_min, 0),
    });
    const totAll = sumCols(ser);
    const totRec = sumCols(ser.filter((x) => x.anio >= 2020));
    const sumRowHtml = (lbl, t) => `
      <tr class="summary-row">
        <td>${lbl}</td>
        <td class="num">${fmt(t.oep_tl)}</td>
        <td class="num">${fmt(t.oep_pi)}</td>
        <td class="num">${fmt(t.oep_estab)}</td>
        <td class="num">${fmt(t.oep_total)}</td>
        <td class="num">${fmt(t.nomb_tl)}</td>
        <td class="num">${fmt(t.nomb_pi)}</td>
        <td class="num">${fmt(t.nomb_crj)}</td>
        <td class="num">${fmt(t.nomb_total)}</td>
        <td class="num">${fmt(t.dest_ine_deleg)}</td>
        <td class="num">${fmt(t.dest_ine_sscc)}</td>
        <td class="num">${fmt(t.dest_otros_min)}</td>
      </tr>`;

    document.querySelector('#tbl-oep-detail tbody').innerHTML = ser.slice().reverse().map((s) => `
      <tr>
        <td><strong>${s.anio}</strong></td>
        <td class="num">${fmt(s.oep_tl)}</td>
        <td class="num">${fmt(s.oep_pi)}</td>
        <td class="num">${fmt(s.oep_estab)}</td>
        <td class="num"><strong>${fmt(s.oep_total)}</strong></td>
        <td class="num">${fmt(s.nomb_tl)}</td>
        <td class="num">${fmt(s.nomb_pi)}</td>
        <td class="num">${fmt(s.nomb_crj + s.nomb_estab)}</td>
        <td class="num"><strong>${fmt(s.nomb_total)}</strong></td>
        <td class="num">${fmt(s.dest_ine_deleg)}</td>
        <td class="num">${fmt(s.dest_ine_sscc)}</td>
        <td class="num">${fmt(s.dest_otros_min)}</td>
      </tr>
    `).join('') + sumRowHtml('Total 2020–2026', totRec) + sumRowHtml('Total 2012–2026', totAll);

    applyEpFilter();
  }

  document.querySelectorAll('#oep-body-pills .pill-btn').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#oep-body-pills .pill-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      curOepBody = b.dataset.body;
      renderTabOep();
      setTimeout(() => Object.values(charts).forEach((c) => c && c.resize()), 30);
    });
  });
  renderTabOep();

  // ==================== TAB 3: SALARIOS (A1, A2, C1), PRODUCTIVIDAD Y ALQUILER ====================
  (function renderTabCarrera() {
    const sh = DM.evolucion_salarial_2010_2026;
    const s26 = sh[sh.length - 1];
    const alqRows = DM.esfuerzo_residencial_2026 || [];
    let salProdMode = 'sin'; // 'sin' | 'con'
    let salNetoMode = 'bruto'; // 'bruto' | 'neto'
    let salBaseMode = '2010'; // '2010' | '2015'

    function valOfRow(r, conP, isNeto) {
      if (!isNeto) {
        return {
          a1: Math.round(conP ? r.a1_con_prod : r.a1_n26_sscc),
          a2d: Math.round(conP ? r.a2_n22_con_prod : r.a2_n22_deleg),
          a2s: Math.round(conP ? r.a2_n20_con_prod : r.a2_n20_sscc),
          c1: Math.round(conP ? r.c1_con_prod : r.c1_n15_16),
        };
      }
      const nObj = conP ? r.neto_con_prod : r.neto_sin_prod;
      return {
        a1: Math.round(nObj.a1),
        a2d: Math.round(nObj.a2_deleg),
        a2s: Math.round(nObj.a2_sscc),
        c1: Math.round(nObj.c1),
      };
    }

    function renderSalariosSection() {
      const conP = salProdMode === 'con';
      const isNeto = salNetoMode === 'neto';
      const narrowSal = isNarrow();

      const v26 = valOfRow(s26, conP, isNeto);
      const a1v = v26.a1, a2dv = v26.a2d, a2sv = v26.a2s, c1v = v26.c1;

      const kLossA1 = isNeto ? (conP ? s26.a1_p_neto_real_idx_2010 : s26.a1_neto_real_idx_2010) : (conP ? s26.a1_p_real_idx_2010 : s26.a1_real_idx_2010);
      const kLossA2 = isNeto ? (conP ? s26.a2_p_neto_real_idx_2010 : s26.a2_neto_real_idx_2010) : (conP ? s26.a2_p_real_idx_2010 : s26.a2_real_idx_2010);
      const kLossC1 = isNeto ? (conP ? s26.c1_p_neto_real_idx_2010 : s26.c1_neto_real_idx_2010) : (conP ? s26.c1_p_real_idx_2010 : s26.c1_real_idx_2010);
      const lossA1 = +(kLossA1 - 100).toFixed(1);
      const lossA2 = +(kLossA2 - 100).toFixed(1);
      const lossC1 = +(kLossC1 - 100).toFixed(1);

      const lossVivMadA1 = +((conP ? s26.a1_p_vs_viv_mad_2015 : s26.a1_vs_viv_mad_2015) - 100).toFixed(1);
      const lossVivMadA2 = +((conP ? s26.a2_p_vs_viv_mad_2015 : s26.a2_vs_viv_mad_2015) - 100).toFixed(1);
      const lossVivEspA2 = +((conP ? s26.a2_p_vs_vivienda_2015 : s26.a2_vs_vivienda_2015) - 100).toFixed(1);
      const lossVivEspC1 = +((conP ? s26.c1_p_vs_vivienda_2015 : s26.c1_vs_vivienda_2015) - 100).toFixed(1);

      const saltoC1A2s = a2sv - c1v;
      const saltoC1A2d = a2dv - c1v;
      const saltoA2sA1 = a1v - a2sv;
      const saltoA2dA1 = a1v - a2dv;

      const optLbl = `${isNeto ? 'Neto en mano' : 'Bruto'} · ${conP ? 'Con prod. INE' : 'Sin prod.'}`;
      document.getElementById('sal-prod-pill').textContent = `Viendo: ${optLbl}`;
      document.getElementById('sal-evol-chip').textContent = optLbl;
      const alqChip = document.getElementById('sal-alq-chip');
      if (alqChip) alqChip.textContent = conP ? '+ Con productividad INE (SS.CC. vs. Deleg.)' : 'Sin productividad';
      const titleEvol = document.getElementById('title-sal-evol');
      if (titleEvol) titleEvol.textContent = `Evolución salarial ${isNeto ? 'NETA en mano' : 'bruta'} anual: A1, A2 y C1 (2010–2026)`;

      const eb = document.getElementById('sal-evol-badge');
      eb.className = `ep-badge ${conP ? 'ep-interp' : 'ep-inferred'}`;
      eb.innerHTML = `<span class="ep-dot"></span>${conP ? 'Concepto 150 INE' : (isNeto ? 'IRPF + RGSS/MUFACE' : 'Hacienda + BOE')}`;
      const rb = document.getElementById('sal-real-badge');
      rb.className = `ep-badge ${conP ? 'ep-interp' : 'ep-inferred'}`;
      rb.innerHTML = `<span class="ep-dot"></span>${isNeto ? 'Neto real vs. precios' : (conP ? 'Estimación real' : 'Cálculo real')}`;

      const modeBadge = conP ? epBadge('interp', 'Con prod. INE') : (isNeto ? epBadge('inferred', 'Neto IRPF+SS') : epBadge('direct', 'RDL 14/2025'));
      const calcBadge = conP ? epBadge('interp', 'Con prod. INE') : epBadge('inferred', isNeto ? 'Neto real' : 'Cálculo real');

      document.getElementById('kpi-salarios-hist').innerHTML = `
        <div class="kpi-card c-a1" data-ep="${conP ? 'interp' : (isNeto ? 'inferred' : 'direct')}">
          <div class="kpi-top"><div class="kpi-label">${isNeto ? 'Neto anual 2026 (tras IRPF+SS)' : 'Bruto anual 2026 (0 trienios)'}</div>${modeBadge}</div>
          <div class="sal-mini-rows">
            <div class="sal-mini-row"><span><span class="sal-tag t-a1">A1</span>N26 Madrid</span><strong>${conP ? '~' : ''}${eur(a1v)}</strong></div>
            <div class="sal-mini-row"><span><span class="sal-tag t-a2">A2</span>N22 Del. / N20 Mad.</span><strong>${conP ? '~' : ''}${eur(a2dv)} / ${eur(a2sv)}</strong></div>
            <div class="sal-mini-row"><span><span class="sal-tag t-c1">C1</span>N16 Deleg.</span><strong>${conP ? '~' : ''}${eur(c1v)}</strong></div>
          </div>
          <div class="kpi-sub">${conP
            ? `Prod. 2026 (diluida −18 %): +${fmt(s26.prod_est.a1)} € A1 Mad · +${fmt(s26.prod_est.a2_sscc)} € A2 Mad · +${fmt(s26.prod_est.a2_deleg)} € A2 Del · +${fmt(s26.prod_est.c1)} € C1 Del`
            : (isNeto ? 'Descuenta RGSS 4,85 % (incl. MEI) + MUFACE 1,69 % + IRPF 2026' : '14 pagas oficiales (Base + CD + CE) · Sin productividad')}</div>
        </div>
        <div class="kpi-card c-alert" data-ep="${conP ? 'interp' : 'inferred'}">
          <div class="kpi-top"><div class="kpi-label">Poder compra ${isNeto ? 'NETO' : 'bruto'} vs. IPC (10–26)</div>${calcBadge}</div>
          <div class="sal-mini-rows">
            <div class="sal-mini-row"><span><span class="sal-tag t-a1">A1</span>N26 Madrid</span><strong style="color:var(--alert)">${pct(lossA1)}</strong></div>
            <div class="sal-mini-row"><span><span class="sal-tag t-a2">A2</span>Madrid N20</span><strong style="color:var(--alert)">${pct(lossA2)}</strong></div>
            <div class="sal-mini-row"><span><span class="sal-tag t-c1">C1</span>N15 → N16 (2024)</span><strong style="color:var(--c1)">${pct(lossC1)}</strong></div>
          </div>
          <div class="kpi-sub">${isNeto
            ? 'No deflactar el IRPF + pasar a RGSS añade ~−1,2 a −2,8 pp extra de caída real sobre el bruto'
            : `IPC 2010→26: <strong>+${pct(s26.ipc_idx_2010 - 100)}</strong>${conP ? ' · Prórrogas 24–26 diluyen la bolsa' : ' · Pulsa "Neto en mano" para ver mordida IRPF'}`}</div>
        </div>
        <div class="kpi-card c-a2" data-ep="${conP ? 'interp' : 'inferred'}">
          <div class="kpi-top"><div class="kpi-label">Saltos ${isNeto ? 'netos reales' : 'brutos'} al promocionar</div>${calcBadge}</div>
          <div class="sal-mini-rows">
            <div class="sal-mini-row"><span><span class="sal-tag t-c1">C1→A2</span>a Madrid N20</span><strong>+${eur(saltoC1A2s)}${isNeto ? ` (+${eur(Math.round(saltoC1A2s / 12))}/m)` : ''}</strong></div>
            <div class="sal-mini-row"><span><span class="sal-tag t-c1">C1→A2</span>a Deleg. N22</span><strong>+${eur(saltoC1A2d)}${isNeto ? ` (+${eur(Math.round(saltoC1A2d / 12))}/m)` : ''}</strong></div>
            <div class="sal-mini-row"><span><span class="sal-tag t-a2">A2→A1</span>Mad. / Del. a N26</span><strong>+${eur(saltoA2sA1)} / +${eur(saltoA2dA1)}</strong></div>
          </div>
          <div class="kpi-sub">${conP
            ? 'La mayor productividad de SS.CC. reduce la ventaja A2 Deleg. vs. Madrid (+2.339 € brutos) y dispara A2→A1 (+17.682 €)'
            : 'Pasar de C1 provincial a A2 N20 Madrid no cubre el sobrecoste de vivienda'}</div>
        </div>
        <div class="kpi-card c-m1" data-ep="${conP ? 'interp' : 'inferred'}">
          <div class="kpi-top"><div class="kpi-label">Vs. Vivienda Madrid / España (15–26)</div>${calcBadge}</div>
          <div class="sal-mini-rows">
            <div class="sal-mini-row"><span><span class="sal-tag t-a1">A1</span>/<span class="sal-tag t-a2">A2</span>en Madrid (IPV Mad.)</span><strong style="color:var(--alert)">${pct(lossVivMadA2)}</strong></div>
            <div class="sal-mini-row"><span><span class="sal-tag t-a2">A2</span>/<span class="sal-tag t-c1">C1</span>Deleg. (IPV Esp.)</span><strong style="color:var(--m1)">${pct(lossVivEspA2)} / ${pct(lossVivEspC1)}</strong></div>
          </div>
          <div class="kpi-sub">IPV 2015→26: <strong>Madrid +${pct(s26.ipv_mad_idx_2015 - 100)}</strong> vs. <strong>España +${pct(s26.ipv_idx_2015 - 100)}</strong> (Tabla 25171 INE)</div>
        </div>
      `;

      // Gráfica 3A: Evolución salario anual (Bruto o Neto) A1, A2 Deleg, A2 Madrid y C1
      const yMinEvol = isNeto ? 12000 : 15000;
      const yMaxEvol = isNeto ? (conP ? 38000 : 34000) : (conP ? 51000 : 46000);
      getChart('chart-sal-evol').setOption({
        tooltip: {
          trigger: 'axis',
          formatter: (params) => {
            const r = sh[params[0].dataIndex];
            const vr = valOfRow(r, conP, isNeto);
            return `<strong>${esc(r.etiqueta)} (${isNeto ? 'Neto en mano' : 'Bruto anual'})</strong> · <em>${esc(r.nota)}</em><br/>
              A1 N26 Madrid: <b>${eur(vr.a1)}</b>${conP ? ` (prod. bruta ~${eur(r.prod_est.a1)})` : ''}<br/>
              A2 N22 Delegaciones: <b>${eur(vr.a2d)}</b>${conP ? ` (prod. bruta ~${eur(r.prod_est.a2_deleg)})` : ''}<br/>
              A2 N20 Madrid: <b>${eur(vr.a2s)}</b>${conP ? ` (prod. bruta ~${eur(r.prod_est.a2_sscc)})` : ''}<br/>
              C1 Estadística (N${fmt(r.c1_nivel)} Del.): <b>${eur(vr.c1)}</b>${conP ? ` (prod. bruta ~${eur(r.prod_est.c1)})` : ''}`;
          },
        },
        legend: { bottom: 0, type: 'scroll' },
        grid: { left: 16, right: 18, top: 42, bottom: 56, containLabel: true },
        xAxis: { type: 'category', data: sh.map((x) => x.etiqueta), axisLabel: { fontSize: 10, rotate: 28 } },
        yAxis: { type: 'value', name: isNeto ? '€/año neto' : '€/año bruto', min: yMinEvol, max: yMaxEvol, nameTextStyle: { align: 'left' } },
        series: [
          {
            name: 'A1 N26 Madrid', type: 'line', smooth: 0.2, symbolSize: 6, lineStyle: { width: 3 }, itemStyle: { color: COLORS.A1 },
            data: sh.map((x) => valOfRow(x, conP, isNeto).a1),
            markLine: {
              silent: true,
              symbol: ['none', 'none'],
              lineStyle: { type: 'dashed', color: '#d97706', width: 1.5 },
              label: { formatter: conP ? 'C1→N16 + prórroga PGE' : 'C1 sube a N16', fontSize: 10, color: '#b45309', position: 'insideMiddleTop', backgroundColor: 'rgba(255,255,255,0.88)', padding: [2, 4], borderRadius: 3 },
              data: [{ xAxis: '2024' }],
            },
          },
          { name: 'A2 N22 Delegaciones', type: 'line', smooth: 0.2, symbolSize: 6, lineStyle: { width: 2.5 }, itemStyle: { color: '#0d9488' }, data: sh.map((x) => valOfRow(x, conP, isNeto).a2d) },
          { name: 'A2 N20 Madrid', type: 'line', smooth: 0.2, symbolSize: 6, lineStyle: { width: 3 }, itemStyle: { color: COLORS.A2 }, data: sh.map((x) => valOfRow(x, conP, isNeto).a2s) },
          { name: 'C1 Estadística (N15→N16)', type: 'line', smooth: 0.2, symbolSize: 6, lineStyle: { width: 3 }, itemStyle: { color: COLORS.C1 }, data: sh.map((x) => valOfRow(x, conP, isNeto).c1) },
        ],
      }, true);

      // Gráfica 3B: Poder adquisitivo real vs IPC, IPV España e IPV Comunidad de Madrid
      const rows = salBaseMode === '2015' ? sh.filter((x) => x.anio >= 2015) : sh;
      const is10 = salBaseMode === '2010';
      document.getElementById('sal-base-chip').textContent = `${is10 ? 'Base 100 = 2010' : 'Base 100 = 2015'} · ${isNeto ? 'Neto' : 'Bruto'}${conP ? '+Prod.' : ''}`;

      const pickIdx = (grp) => {
        const pMid = conP ? '_p' : '';
        const nMid = isNeto ? '_neto' : '';
        const yrSuf = is10 ? '2010' : '2015';
        return `${grp}${pMid}${nMid}_real_idx_${yrSuf}`;
      };
      const kC1 = pickIdx('c1');
      const kA2 = pickIdx('a2');
      const kA1 = pickIdx('a1');

      getChart('chart-sal-real').setOption({
        tooltip: {
          trigger: 'axis',
          formatter: (params) => {
            const r = rows[params[0].dataIndex];
            let h = `<strong>${esc(r.etiqueta)} (Base 100 = ${is10 ? '2010' : '2015'} · ${isNeto ? 'Neto' : 'Bruto'} ${conP ? 'con prod.' : 'sin prod.'})</strong><br/>`;
            params.forEach((p) => {
              const vFmt = typeof p.value === 'number' ? p.value.toFixed(1).replace('.', ',') : esc(p.value);
              h += `${p.marker} ${esc(p.seriesName)}: <b>${vFmt}</b><br/>`;
            });
            return h;
          },
        },
        legend: { bottom: 0, itemGap: narrowSal ? 6 : 9, textStyle: { fontSize: narrowSal ? 9.5 : 10.5 } },
        grid: { left: 16, right: 18, top: 42, bottom: narrowSal ? 84 : 62, containLabel: true },
        xAxis: { type: 'category', data: rows.map((x) => x.etiqueta), axisLabel: { fontSize: 10, rotate: 28 } },
        yAxis: { type: 'value', name: 'Índice (Base 100)', nameTextStyle: { align: 'left' } },
        series: [
          {
            name: 'IPC', type: 'line', smooth: 0.2, lineStyle: { width: 2.8, color: COLORS.ALERT }, itemStyle: { color: COLORS.ALERT },
            data: rows.map((x) => (is10 ? x.ipc_idx_2010 : x.ipc_idx_2015)),
            markLine: {
              silent: true,
              symbol: ['none', 'none'],
              lineStyle: { type: 'dashed', color: '#64748b', width: 1.5 },
              label: { formatter: 'Base 100 (sin pérdida)', fontSize: 10, color: '#475569', position: 'insideStartBottom', backgroundColor: 'rgba(255,255,255,0.9)', padding: [2, 4], borderRadius: 3 },
              data: [{ yAxis: 100 }],
            },
          },
          { name: 'Vivienda Madrid', type: 'line', smooth: 0.2, lineStyle: { width: 2.5, type: 'dotted', color: '#991b1b' }, itemStyle: { color: '#991b1b' }, data: rows.map((x) => (is10 ? x.ipv_mad_idx_2010 : x.ipv_mad_idx_2015)) },
          { name: 'Vivienda España', type: 'line', smooth: 0.2, lineStyle: { width: 2.2, type: 'dashed', color: COLORS.M1 }, itemStyle: { color: COLORS.M1 }, data: rows.map((x) => (is10 ? x.ipv_idx_2010 : x.ipv_idx_2015)) },
          { name: isNeto ? 'C1 neto real' : 'C1 real', type: 'line', smooth: 0.2, symbolSize: 5, lineStyle: { width: 3, color: COLORS.C1 }, itemStyle: { color: COLORS.C1 }, data: rows.map((x) => x[kC1]) },
          { name: isNeto ? 'A2 neto real' : 'A2 real', type: 'line', smooth: 0.2, symbolSize: 5, lineStyle: { width: 3, color: COLORS.A2 }, itemStyle: { color: COLORS.A2 }, data: rows.map((x) => x[kA2]) },
          { name: isNeto ? 'A1 neto real' : 'A1 real', type: 'line', smooth: 0.2, symbolSize: 5, lineStyle: { width: 3, color: COLORS.A1 }, itemStyle: { color: COLORS.A1 }, data: rows.map((x) => x[kA1]) },
        ],
      }, true);

      // Gráfica 3C NUEVA: Renta Neta Libre al mes después de alquilar 55 m² (ordenada por renta libre)
      const modeKey = conP ? 'con_prod' : 'sin_prod';
      const sortedAlq = alqRows.slice().sort((a, b) => a[modeKey].renta_libre_12m - b[modeKey].renta_libre_12m);
      const topAlq = sortedAlq[sortedAlq.length - 1];
      const a2MadAlq = alqRows.find((x) => x.id === 'a2_mad');
      const c1IntAlq = alqRows.find((x) => x.id === 'c1_int');
      const a1MadAlq = alqRows.find((x) => x.id === 'a1_mad');
      const a2IntAlq = alqRows.find((x) => x.id === 'a2_int');

      const alqCallout = document.getElementById('callout-renta-alquiler');
      if (alqCallout && a2MadAlq && c1IntAlq && a1MadAlq && a2IntAlq) {
        alqCallout.innerHTML = conP
          ? `<strong>Efecto real de la productividad asimétrica del INE:</strong> Con la bolsa de SS.CC. (+4.200 € brutos), <strong>A1 N26 Madrid pasa a liderar en renta libre (${eur(a1MadAlq.con_prod.renta_libre_12m)}/mes)</strong> ligeramente por delante de <strong>A2 N22 en provincia media (${eur(a2IntAlq.con_prod.renta_libre_12m)}/mes)</strong>. En cambio, un <strong>A2 N20 en Madrid (${eur(a2MadAlq.con_prod.renta_libre_12m)}/mes libres; 62,3 % del sueldo en alquiler)</strong> sigue viviendo con <strong>−${eur(c1IntAlq.con_prod.renta_libre_12m - a2MadAlq.con_prod.renta_libre_12m)}/mes menos</strong> de margen que un <strong>C1 N16 en provincia media (${eur(c1IntAlq.con_prod.renta_libre_12m)}/mes libres)</strong>.`
          : `<strong>Sin productividad (solo tablas BOE/Hacienda):</strong> Un <strong>A2 N22 en provincia media (${eur(a2IntAlq.sin_prod.renta_libre_12m)}/mes libres tras alquiler)</strong> dispone incluso de más renta libre al mes que un <strong>A1 N26 de entrada en Madrid (${eur(a1MadAlq.sin_prod.renta_libre_12m)}/mes libres)</strong> y <strong>2,4× más que un A2 N20 en Madrid (${eur(a2MadAlq.sin_prod.renta_libre_12m)}/mes libres)</strong>. Pulsa <em>"+ Con productividad INE"</em> arriba para ver cómo cambia el ranking.`;
      }

      if (sortedAlq.length) {
        getChart('chart-renta-alquiler').setOption({
          tooltip: {
            trigger: 'axis',
            axisPointer: { type: 'shadow' },
            formatter: (params) => {
              const r = sortedAlq[params[0].dataIndex];
              const m = r[modeKey];
              return `<strong>${esc(r.etiqueta)}</strong><br/>
                Bruto anual: <b>${eur(m.bruto_anual)}</b> → Neto anual: <b>${eur(m.neto_anual)}</b><br/>
                Neto mensual (÷12 m.): <b>${eur(m.neto_12m)}/mes</b> (mes ord. 14p: ${eur(m.neto_14p_ord)})<br/>
                Alquiler mercado 55 m²: <b style="color:#dc2626">−${eur(r.alquiler_55m2_mes)}/mes (${pct(m.esfuerzo_pct)} del neto)</b><br/>
                Renta neta libre para vivir: <b style="color:#047857">${eur(m.renta_libre_12m)}/mes</b><br/>
                <span style="color:#475569;font-size:11px">${esc(r.nota)}</span>`;
            },
          },
          legend: { bottom: 0, itemGap: 14 },
          grid: { left: narrowSal ? 6 : 12, right: narrowSal ? 56 : 165, top: 18, bottom: narrowSal ? 60 : 48, containLabel: true },
          xAxis: {
            type: 'value',
            max: 3200,
            splitNumber: narrowSal ? 3 : 5,
            name: narrowSal ? '' : '€/mes netos (12 m.)',
            nameTextStyle: { align: 'right' },
            axisLabel: {
              fontSize: narrowSal ? 9.5 : 10,
              hideOverlap: true,
              formatter: (v) => (narrowSal ? (v === 0 ? '0 €' : `${(v / 1000).toFixed(v % 1000 ? 1 : 0).replace('.', ',')}k €`) : fmt(v) + ' €'),
            },
          },
          yAxis: {
            type: 'category',
            data: sortedAlq.map((x) => {
              if (!narrowSal) return x.etiqueta;
              const s = x.etiqueta;
              if (s.includes('A1') && s.includes('Madrid')) return 'A1 N26\nMadrid';
              if (s.includes('A2') && s.includes('Madrid')) return 'A2 N20\nMadrid';
              if (s.includes('Tensionada') || s.includes('Islas')) return 'A2 N22\nTension./Islas';
              if (s.includes('Media') && s.includes('A2')) return 'A2 N22\nProv. Media';
              if (s.includes('C1') && s.includes('Madrid')) return 'C1 N16\nMadrid';
              if (s.includes('C1')) return 'C1 N16\nProv. Media';
              return s.replace(' • ', '\n').replace('Delegación ', 'Del. ');
            }),
            axisLabel: { fontSize: narrowSal ? 9.5 : 11, fontWeight: 600, lineHeight: 12 },
          },
          series: [
            {
              name: 'Alquiler 55 m² (nuevo contrato)',
              type: 'bar',
              stack: 'neto',
              barMaxWidth: 28,
              itemStyle: { color: '#fca5a5', borderColor: '#ef4444', borderWidth: 1 },
              label: {
                show: !narrowSal,
                position: 'inside',
                fontSize: 10,
                fontWeight: 700,
                color: '#7f1d1d',
                formatter: (p) => `−${fmt(sortedAlq[p.dataIndex].alquiler_55m2_mes)} €`,
              },
              data: sortedAlq.map((x) => x.alquiler_55m2_mes),
            },
            {
              name: 'Renta neta libre para vivir',
              type: 'bar',
              stack: 'neto',
              barMaxWidth: 28,
              data: sortedAlq.map((x) => ({
                value: x[modeKey].renta_libre_12m,
                itemStyle: {
                  color: x.grupo === 'A1' ? COLORS.A1 : x.grupo === 'A2' ? COLORS.A2 : COLORS.C1,
                  borderRadius: [0, 5, 5, 0],
                },
              })),
              label: {
                show: true,
                position: 'right',
                fontSize: narrowSal ? 9.5 : 10.5,
                fontWeight: 700,
                color: '#0f172a',
                formatter: (p) => {
                  const r = sortedAlq[p.dataIndex];
                  const m = r[modeKey];
                  return narrowSal
                    ? `${fmt(m.renta_libre_12m)} €`
                    : `Libre: ${fmt(m.renta_libre_12m)} €/m (alquiler ${pct(m.esfuerzo_pct)})`;
                },
              },
            },
          ],
        }, true);
      }

      // Tabla completa 2026: bruto, neto, neto/mes, IRPF medio, caída bruta vs caída neta y vivienda territorial
      const tblChip = document.getElementById('sal-tbl-chip');
      if (tblChip) tblChip.textContent = conP ? '+ Con productividad INE' : 'Sin productividad';
      const n26Obj = conP ? s26.neto_con_prod : s26.neto_sin_prod;
      const salRows26 = [
        {
          lbl: '<span class="sal-tag t-a1">A1</span> Estadísticos Superiores · N26 Sede Central (Madrid)',
          bruto: Math.round(conP ? s26.a1_con_prod : s26.a1_n26_sscc),
          neto: Math.round(n26Obj.a1),
          irpf: n26Obj.irpf_pct_a1,
          bReal: +((conP ? s26.a1_p_real_idx_2010 : s26.a1_real_idx_2010) - 100).toFixed(1),
          nReal: +((conP ? s26.a1_p_neto_real_idx_2010 : s26.a1_neto_real_idx_2010) - 100).toFixed(1),
          rViv: lossVivMadA1,
          vivTag: 'Mad.',
        },
        {
          lbl: '<span class="sal-tag t-a2">A2</span> Diplomados Estadística · N22 Delegaciones Provinciales',
          bruto: Math.round(conP ? s26.a2_n22_con_prod : s26.a2_n22_deleg),
          neto: Math.round(n26Obj.a2_deleg),
          irpf: n26Obj.irpf_pct_a2_deleg,
          bReal: +((conP ? s26.a2_del_p_real_idx_2010 : s26.a2_del_real_idx_2010) - 100).toFixed(1),
          nReal: +((conP ? s26.a2_del_p_neto_real_idx_2010 : s26.a2_del_neto_real_idx_2010) - 100).toFixed(1),
          rViv: lossVivEspA2,
          vivTag: 'Esp.',
        },
        {
          lbl: '<span class="sal-tag t-a2">A2</span> Diplomados Estadística · N20 Sede Central (Madrid)',
          bruto: Math.round(conP ? s26.a2_n20_con_prod : s26.a2_n20_sscc),
          neto: Math.round(n26Obj.a2_sscc),
          irpf: n26Obj.irpf_pct_a2_sscc,
          bReal: +((conP ? s26.a2_p_real_idx_2010 : s26.a2_real_idx_2010) - 100).toFixed(1),
          nReal: +((conP ? s26.a2_p_neto_real_idx_2010 : s26.a2_neto_real_idx_2010) - 100).toFixed(1),
          rViv: lossVivMadA2,
          vivTag: 'Mad.',
        },
        {
          lbl: '<span class="sal-tag t-c1">C1</span> Administrativos Estadística · N16 Delegaciones (N15 hasta 2023)',
          bruto: Math.round(conP ? s26.c1_con_prod : s26.c1_n15_16),
          neto: Math.round(n26Obj.c1),
          irpf: n26Obj.irpf_pct_c1,
          bReal: +((conP ? s26.c1_p_real_idx_2010 : s26.c1_real_idx_2010) - 100).toFixed(1),
          nReal: +((conP ? s26.c1_p_neto_real_idx_2010 : s26.c1_neto_real_idx_2010) - 100).toFixed(1),
          rViv: lossVivEspC1,
          vivTag: 'Esp.',
        },
      ];
      const tblSalBody = document.querySelector('#tbl-sal-2026 tbody');
      if (tblSalBody) {
        tblSalBody.innerHTML = salRows26.map((r) => `
          <tr>
            <td>${r.lbl}</td>
            <td class="num"><strong>${conP ? '~' : ''}${eur(r.bruto)}</strong></td>
            <td class="num" style="color:var(--a2);font-weight:700">${conP ? '~' : ''}${eur(r.neto)}</td>
            <td class="num">${eur(Math.round(r.neto / 12))} <span style="color:var(--ink-soft);font-size:0.76rem">/ ${eur(Math.round(r.neto / 13.7))}</span></td>
            <td class="num">${pct(r.irpf)}</td>
            <td class="num"><span class="badge-inline ${r.bReal <= -15 ? 'badge-red' : 'badge-amber'}">${pct(r.bReal)}</span></td>
            <td class="num"><span class="badge-inline badge-red">${pct(r.nReal)}</span></td>
            <td class="num"><span class="badge-inline badge-violet">${pct(r.rViv)} (${r.vivTag})</span></td>
          </tr>
        `).join('');
      }

      applyEpFilter();
    }

    document.querySelectorAll('#sal-prod-pills .pill-btn').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('#sal-prod-pills .pill-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        salProdMode = b.dataset.prod;
        renderSalariosSection();
      });
    });
    document.querySelectorAll('#sal-neto-pills .pill-btn').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('#sal-neto-pills .pill-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        salNetoMode = b.dataset.neto;
        renderSalariosSection();
      });
    });
    document.querySelectorAll('#sal-base-pills .pill-btn').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('#sal-base-pills .pill-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        salBaseMode = b.dataset.base;
        renderSalariosSection();
      });
    });
    renderSalariosSection();
    responsiveRenderers.push(renderSalariosSection);

    // 3C: KPIs de fuga (Turno Libre puro), choque Jul->Oct y vacantes crónicas
    const salA1 = DM.primer_destino_salario_24_26.A1_CSEE || [];
    const salA2 = DM.primer_destino_salario_24_26.A2_CDEE || [];
    const aeatA1 = salA1.find((x) => x.organismo.includes('AEAT')) || { ce_medio: 16029, pct_top15: 2.2, n: 1 };
    const ineA1 = salA1.find((x) => x.organismo.includes('SSCC')) || { ce_medio: 12833, pct_top15: 60.0, n_top15: 27 };
    const delA2 = salA2.find((x) => x.organismo.includes('Delegaciones')) || { ce_medio: 6499, pct_top15: 26.7, pct_total: 16.5 };
    const ssccA2 = salA2.find((x) => x.organismo.includes('SSCC')) || { ce_medio: 4844, pct_top15: 53.3 };
    const fl = DM.flujo_jul_oct_2026;
    const fmtDec = (v) => String(v == null ? '' : v).replace('.', ',');

    document.getElementById('kpi-carrera').innerHTML = `
      <div class="kpi-card c-a1" data-ep="inferred">
        <div class="kpi-top"><div class="kpi-label">Brecha CE 1er destino A1 TL (AEAT vs INE)</div>${epBadge('inferred', 'BOE 24–26 TL')}</div>
        <div class="kpi-val">+${eur(aeatA1.ce_medio - ineA1.ce_medio)}</div>
        <div class="kpi-sub">AEAT: <strong>${eur(aeatA1.ce_medio)}</strong> (solo ${aeatA1.n} plaza TL) vs. INE Madrid: ${eur(ineA1.ce_medio)} · <strong>${pct(ineA1.pct_top15)}</strong> de Top-15 TL elige INE Madrid</div>
      </div>
      <div class="kpi-card c-a2" data-ep="inferred">
        <div class="kpi-top"><div class="kpi-label">Paradoja A2 TL: Deleg. N22 vs Madrid N20</div>${epBadge('inferred', 'BOE 24–26 TL')}</div>
        <div class="kpi-val">+${eur(delA2.ce_medio - ssccA2.ce_medio)} <span style="font-size:0.82rem;color:var(--ink-soft)">CE (+3.239 € tot.)</span></div>
        <div class="kpi-sub">CE medio BOE 24–26: Deleg. <strong>${eur(delA2.ce_medio)}</strong> vs. Madrid <strong>${eur(ssccA2.ce_medio)}</strong> · Top-15 TL en Deleg.: ${pct(delA2.pct_top15)} (sobre ${pct(delA2.pct_total)} plazas)</div>
      </div>
      <div class="kpi-card c-alert" data-ep="inferred">
        <div class="kpi-top"><div class="kpi-label">Choque Jul → Oct 2026 (RPT)</div>${epBadge('inferred', 'Cálculo RPT')}</div>
        <div class="kpi-val">${fl.a2_pasaron_a_vacante} A2 vac. · +${fl.a1_creados_nuevos} A1</div>
        <div class="kpi-sub"><strong>${fl.a2_vac_nuevas_sscc} A2</strong> vaciados en Madrid (${fl.a2_vac_nuevas_n20} N20, por paso a A1 TL/PI y movilidad) · <strong>+${fl.a1_creados_n26} A1 N26</strong> creados</div>
      </div>
      <div class="kpi-card c-c1" data-ep="inferred">
        <div class="kpi-top"><div class="kpi-label">Vacantes crónicas (≥4/5 cortes)</div>${epBadge('inferred', 'Cálculo RPT')}</div>
        <div class="kpi-val">1 A1 · ${DM.vacantes_cronicas.A2.total} A2 · ${DM.vacantes_cronicas.C1.total} C1</div>
        <div class="kpi-sub">A2 crónicas: <strong>${DM.vacantes_cronicas.A2.sscc} Madrid</strong> + ${DM.vacantes_cronicas.A2.delegaciones} Deleg. · C1: ${DM.vacantes_cronicas.C1.delegaciones} Deleg.</div>
      </div>
    `;

    const fugaCallout = document.getElementById('callout-fuga-top15');
    if (fugaCallout) {
      fugaCallout.innerHTML = `
        <strong>¿Qué eligen los números 1–15 de Turno Libre puro (n=45 en 2024–2026)?</strong>
        En <strong>A1</strong>, la AEAT pagó más en Complemento Específico (<strong>${eur(aeatA1.ce_medio)}</strong> vs. ${eur(ineA1.ce_medio)} medio nominal 24–26 en INE Madrid), pero solo sacó <strong>${aeatA1.n} plaza en Turno Libre</strong> (las otras 3 fueron Promoción Interna <em>in situ</em>); <strong>INE Madrid captó ${ineA1.n_top15}/45 (${pct(ineA1.pct_top15)})</strong> y Tesoro/Macro estuvo sobre-elegido (8,9 % vs. 2,9 % de plazas).
        En <strong>A2</strong>, las <strong>Delegaciones N22 (${eur(delA2.ce_medio)} CE; +3.239 €/año totales en 2026 sumando Nivel CD)</strong> atraen al <strong>${pct(delA2.pct_top15)} de los Top-15</strong> siendo solo el ${pct(delA2.pct_total)} de las plazas.
      `;
    }

    // Salario 1er destino y preferencia Top-15
    function renderSalChart(domId, rows, barColor) {
      const sorted = rows.slice().reverse();
      const maxCe = Math.max(...sorted.map((x) => x.ce_medio), 1000);
      const narrow = isNarrow();
      getChart(domId).setOption({
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          formatter: (params) => {
            const r = sorted[params[0].dataIndex];
            return `<strong>${esc(r.organismo)}</strong> (n=${fmt(r.n)} plazas TL)<br/>
              CE medio nominal (BOE 24–26): <b>${eur(r.ce_medio)}</b> (Nivel medio N${esc(fmtDec(r.nivel_medio))})<br/>
              Cuota sobre Top-15 TL: <b>${pct(r.pct_top15)}</b> (${fmt(r.n_top15)} plazas) vs. peso total: <b>${pct(r.pct_total)}</b>`;
          },
        },
        grid: { left: 10, right: narrow ? 68 : 152, top: 22, bottom: 28, containLabel: true },
        xAxis: { type: 'value', max: Math.ceil((maxCe * 1.05) / 1000) * 1000, axisLabel: { fontSize: 10, formatter: (v) => (v / 1000) + 'k €' } },
        yAxis: {
          type: 'category',
          data: sorted.map((x) => x.organismo.replace('D.G. Seguros y Fondos Pensiones', 'D.G. Seguros').replace('AEAT (Agencia Tributaria)', 'AEAT (Hacienda)').replace('Inclusión y Seguridad Social', 'Seguridad Social')),
          axisLabel: { fontSize: narrow ? 9.5 : 10.5 },
        },
        series: [{
          name: 'CE medio 1er destino (€)',
          type: 'bar',
          barMaxWidth: 26,
          data: sorted.map((x) => ({
            value: x.ce_medio,
            itemStyle: { color: x.pct_top15 > x.pct_total * 1.15 ? barColor : '#94a3b8', borderRadius: [0, 5, 5, 0] },
          })),
          label: {
            show: true,
            position: 'right',
            fontSize: narrow ? 9.5 : 10.5,
            fontWeight: 700,
            color: '#0f172a',
            formatter: (p) => {
              const r = sorted[p.dataIndex];
              return narrow ? `${fmt(r.ce_medio)} €` : `${fmt(r.ce_medio)} € · Top15: ${pct(r.pct_top15)}`;
            },
          },
        }],
      }, true);
    }
    const renderBothSalCharts = () => {
      renderSalChart('chart-sal-a1', salA1, COLORS.A1);
      renderSalChart('chart-sal-a2', salA2, COLORS.A2);
    };
    renderBothSalCharts();
    responsiveRenderers.push(renderBothSalCharts);

    // 3E: Carrera RPT Oct 2026 (Madrid vs Delegaciones)
    const cr = DM.carrera_rpt_oct26;
    const grps = ['A1', 'A1A2', 'A2', 'A2C1', 'C1'];
    const findCr = (g, bl) => cr.find((x) => x.subgrupo === g && x.bloque === bl);
    getChart('chart-carrera-rpt').setOption({
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params) => {
          const g = params[0].axisValue;
          const sc = findCr(g, 'INE_SSCC');
          const dl = findCr(g, 'INE_DELEGACION');
          let h = `<strong>Subgrupo ${esc(g)} (RPT Oct 2026)</strong><br/>`;
          if (sc) h += `Sede Central Madrid: <b>${eur(sc.ce_medio)}</b> · N${esc(fmtDec(sc.nivel_medio))} (${fmt(sc.dotados)} dot., ${fmt(sc.vacantes)} vac.)<br/>`;
          if (dl) h += `52 Delegaciones: <b>${eur(dl.ce_medio)}</b> · N${esc(fmtDec(dl.nivel_medio))} (${fmt(dl.dotados)} dot., ${fmt(dl.vacantes)} vac.)`;
          return h;
        },
      },
      legend: { bottom: 0, type: 'scroll' },
      grid: { left: 16, right: 16, top: 44, bottom: 54, containLabel: true },
      xAxis: { type: 'category', data: grps },
      yAxis: { type: 'value', name: 'CE medio (€/año)', max: 26000, nameTextStyle: { align: 'left' } },
      series: [
        { name: 'Sede Central Madrid', type: 'bar', itemStyle: { color: COLORS.A1 }, label: { show: true, position: 'top', fontSize: 10, formatter: (p) => { const x = findCr(grps[p.dataIndex], 'INE_SSCC'); return x ? `N${fmtDec(x.nivel_medio)}` : ''; } }, data: grps.map((g) => (findCr(g, 'INE_SSCC') || {}).ce_medio || 0) },
        { name: '52 Delegaciones', type: 'bar', itemStyle: { color: COLORS.A2 }, label: { show: true, position: 'top', fontSize: 10, formatter: (p) => { const x = findCr(grps[p.dataIndex], 'INE_DELEGACION'); return x ? `N${fmtDec(x.nivel_medio)}` : ''; } }, data: grps.map((g) => (findCr(g, 'INE_DELEGACION') || {}).ce_medio || 0) },
      ],
    });

    // 3F: Vacantes crónicas (>=4/5 cortes)
    const vcKeys = ['A1', 'A1A2', 'A2', 'A2C1', 'C1'];
    getChart('chart-vac-cronicas').setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, type: 'scroll' },
      grid: { left: 16, right: 16, top: 44, bottom: 54, containLabel: true },
      xAxis: { type: 'category', data: vcKeys },
      yAxis: { type: 'value', name: 'Puestos crónicos', max: 66, nameTextStyle: { align: 'left' } },
      series: [
        { name: 'Sede Central Madrid', type: 'bar', stack: 'vc', itemStyle: { color: COLORS.ALERT }, data: vcKeys.map((k) => DM.vacantes_cronicas[k].sscc) },
        { name: '52 Delegaciones', type: 'bar', stack: 'vc', itemStyle: { color: '#f59e0b' }, label: { show: true, position: 'top', fontWeight: 700, formatter: (p) => DM.vacantes_cronicas[vcKeys[p.dataIndex]].total }, data: vcKeys.map((k) => DM.vacantes_cronicas[k].delegaciones) },
      ],
    });
  })();

  // ==================== TAB 4: MAPA DE DELEGACIONES ====================
  let delGrp = 'A2';
  let delMetric = 'vacantes';
  let delSearch = '';
  let delSortCol = 'a2_dot';
  let delSortDir = -1;
  let selectedUnitId = DATA.unidades[0].id;

  const GRP_LABELS = {
    A2: 'A2 (puro)',
    A1: 'A1 (puro)',
    A1A2: 'A1A2 (doble)',
    C1: 'C1 (puro)',
    C1_mas_M1: 'C1 + Laborales M1',
    pf_total: 'Total Funcionarios',
  };
  const METRIC_LABELS = {
    vacantes: 'Vacantes actuales (nº puestos)',
    pct_vac: '% Vacantes sobre dotados',
    dotados: 'Puestos dotados totales',
    ocupados: 'Puestos ocupados',
    delta: 'Cambio de puestos (2023→26)',
    nomb: 'Ingresos BOE (2020–26)',
  };

  function unitMetricVal(u, grp, metric) {
    const act = u.actual[grp] || { dotados: 0, ocupados: 0, vacantes: 0 };
    if (metric === 'dotados') return act.dotados;
    if (metric === 'ocupados') return act.ocupados;
    if (metric === 'vacantes') return act.vacantes;
    if (metric === 'pct_vac') return act.dotados > 0 ? +((100 * act.vacantes) / act.dotados).toFixed(1) : 0;
    if (metric === 'delta') {
      const ini = u.inicial[grp] || { dotados: 0 };
      return act.dotados - ini.dotados;
    }
    if (metric === 'nomb') {
      if (grp === 'A1' || grp === 'A1A2') return u.nombramientos_2020_2026.A1_CSEE;
      if (grp === 'A2') return u.nombramientos_2020_2026.A2_CDEE;
      if (grp === 'C1' || grp === 'C1_mas_M1') return u.nombramientos_2020_2026.C1_EST_op + u.nombramientos_2020_2026.C1_EST_crj;
      return u.nombramientos_2020_2026.total;
    }
    return 0;
  }

  function updateDelContextLabels() {
    const gl = GRP_LABELS[delGrp] || delGrp;
    const ml = METRIC_LABELS[delMetric] || delMetric;
    document.getElementById('del-active-pill').textContent = `Viendo ahora: ${gl} · ${ml}`;
    document.getElementById('map-context-chip').textContent = `${gl} · ${ml}`;
    document.getElementById('cmp-context-chip').textContent = gl;
  }

  function renderMapaDelegaciones() {
    updateDelContextLabels();
    const ch = getChart('chart-mapa-espana');
    const delegs = DATA.unidades.filter((u) => u.bloque === 'INE_DELEGACION');
    const pts = delegs.map((u) => {
      const isCan = u.ccaa === 'Canarias';
      const lon = isCan ? u.lon + 7.2 : u.lon;
      const lat = isCan ? u.lat + 6.8 : u.lat;
      const act = u.actual[delGrp] || { dotados: 0, ocupados: 0, vacantes: 0 };
      const val = unitMetricVal(u, delGrp, delMetric);
      return { name: u.nombre, unitId: u.id, value: [lon, lat, val, act.dotados, act.ocupados, act.vacantes], ccaa: u.ccaa };
    });

    // Etiquetar Top 6 de la métrica activa + unidad seleccionada
    const topIds = new Set(
      pts.slice().sort((a, b) => (b.value[2] - a.value[2]) || (b.value[3] - a.value[3])).slice(0, 6).map((p) => p.unitId)
    );
    topIds.add(selectedUnitId);

    const vals = pts.map((p) => p.value[2]);
    const minV = Math.min(...vals, 0);
    const maxV = Math.max(...vals, 1);
    const isAlertMetric = delMetric === 'vacantes' || delMetric === 'pct_vac';

    const shortProvName = (name) => ({
      'Santa Cruz de Tenerife': 'S.C. Tenerife',
      'Illes Balears': 'Baleares',
      'Palmas, Las': 'Las Palmas',
      'Rioja, La': 'La Rioja',
      'Coruña, A': 'A Coruña',
      'Ciudad Real': 'C. Real',
      'Guadalajara': 'Guadalajara',
    }[name] || (name.length > 13 ? name.slice(0, 12) + '…' : name));

    ch.setOption({
      tooltip: {
        trigger: 'item',
        formatter: (p) => {
          if (!p.data || !p.data.value) return '';
          const [, , val, dot, oc, vac] = p.data.value;
          const pv = dot ? ((100 * vac) / dot).toFixed(1).replace('.', ',') : '0,0';
          return `<strong>Delegación de ${esc(p.data.name)}</strong> (${esc(p.data.ccaa)})<br/>
            Colectivo <b>${esc(GRP_LABELS[delGrp])}</b> (Oct 2026):<br/>
            Dotados: <b>${fmt(dot)}</b> · Ocupados: <b>${fmt(oc)}</b> · Vacantes: <b>${fmt(vac)}</b> (${pv} %)<br/>
            ${esc(METRIC_LABELS[delMetric])}: <b>${esc(typeof val === 'number' ? val.toLocaleString('es-ES') : val)}${delMetric === 'pct_vac' ? ' %' : ''}</b><br/>
            <span style="color:#64748b;font-size:11px">Pulsa para abrir su ficha a la derecha</span>`;
        },
      },
      geo: {
        map: 'spain_ine',
        roam: false,
        layoutCenter: ['50%', '46%'],
        layoutSize: '94%',
        itemStyle: { areaColor: '#eef2f7', borderColor: '#94a3b8', borderWidth: 1.2 },
        emphasis: { disabled: true },
        silent: true,
      },
      visualMap: {
        dimension: 2, min: minV, max: maxV, orient: 'horizontal', left: 'center', bottom: 4, calculable: true,
        text: ['Mayor', 'Menor'],
        inRange: { color: isAlertMetric ? ['#86efac', '#fde047', '#f97316', '#dc2626'] : ['#bfdbfe', '#60a5fa', '#2563eb', '#1e3a8a'] },
      },
      series: [{
        type: 'scatter',
        coordinateSystem: 'geo',
        data: pts.slice().sort((a, b) => (a.unitId === selectedUnitId ? 1 : b.unitId === selectedUnitId ? -1 : 0)),
        symbolSize: (v) => Math.max(10, Math.min(34, 9 + Math.sqrt(Math.max(1, v[3] || 1)) * 2.8)),
        labelLayout: { hideOverlap: true },
        label: {
          show: true,
          formatter: (p) => (topIds.has(p.data.unitId) ? shortProvName(p.data.name) : ''),
          position: 'top',
          fontSize: 10.5,
          fontWeight: 700,
          color: '#0f172a',
          backgroundColor: 'rgba(255,255,255,0.88)',
          padding: [1, 4],
          borderRadius: 4,
        },
        itemStyle: { borderColor: '#ffffff', borderWidth: 1.6, opacity: 0.94 },
        emphasis: { scale: 1.35 },
      }],
    }, true);

    ch.off('click');
    ch.on('click', (params) => {
      if (params.data && params.data.unitId) {
        selectedUnitId = params.data.unitId;
        renderUnitDetail();
        renderDelegTable();
        renderMapaDelegaciones();
      }
    });
  }

  // Selector desplegable rápido de unidad + botón Sede Central Madrid
  const detUnitSel = document.getElementById('det-unit-sel');
  detUnitSel.innerHTML = DATA.unidades.map((u) =>
    `<option value="${esc(u.id)}">${u.bloque === 'INE_SSCC' ? '🏛️ Servicios Centrales (Madrid)' : `${esc(u.nombre)} (${esc(u.ccaa)})`}</option>`
  ).join('');
  detUnitSel.addEventListener('change', (e) => {
    selectedUnitId = e.target.value;
    renderUnitDetail();
    renderDelegTable();
    renderMapaDelegaciones();
  });
  document.getElementById('btn-goto-sscc').addEventListener('click', () => {
    selectedUnitId = DATA.unidades[0].id;
    renderUnitDetail();
    renderDelegTable();
    renderMapaDelegaciones();
  });

  function renderUnitDetail() {
    const u = DATA.unidades.find((x) => x.id === selectedUnitId) || DATA.unidades[0];
    detUnitSel.value = u.id;
    document.getElementById('det-nombre').textContent = u.bloque === 'INE_SSCC' ? 'Servicios Centrales (Sede Central Madrid)' : `Delegación Provincial de ${u.nombre}`;
    document.getElementById('det-sub').textContent = `${u.ccaa} · ${u.bloque === 'INE_SSCC' ? 'Sede Central INE' : 'Delegación Provincial'} · Último corte RPT: ${shortDate(u.actual.vigencia)}`;

    const a1 = u.actual.A1, a2 = u.actual.A2, c1 = u.actual.C1, m1 = u.actual.M1_lab;
    const i1 = u.inicial.A1, i2 = u.inicial.A2, ic1 = u.inicial.C1, im1 = u.inicial.M1_lab;
    const fmtDelta = (cur, ini) => {
      const d = cur - ini;
      if (d > 0) return `<span class="delta-up">+${d}</span>`;
      if (d < 0) return `<span class="delta-down">${d}</span>`;
      return `<span class="delta-flat">=</span>`;
    };
    const a2p = a2.dotados ? (100 * a2.vacantes) / a2.dotados : 0;
    const c1p = c1.dotados ? (100 * c1.vacantes) / c1.dotados : 0;
    const n = u.nombramientos_2020_2026;
    document.getElementById('det-kpis').innerHTML = `
      <div class="mini-kpi"><div class="lbl">A1 (puro)</div><div class="val">${a1.ocupados}/${a1.dotados}</div><div class="sub">${a1.vacantes} vac. · 23→26: ${fmtDelta(a1.ocupados, i1.ocupados)} · +${n.A1_CSEE} BOE</div></div>
      <div class="mini-kpi"><div class="lbl">A2 (puro)</div><div class="val">${a2.ocupados}/${a2.dotados}</div><div class="sub">${a2.vacantes} vac. (${pct(a2p, 0)}) · 23→26: ${fmtDelta(a2.ocupados, i2.ocupados)} · +${n.A2_CDEE} BOE</div></div>
      <div class="mini-kpi"><div class="lbl">C1 (puro)</div><div class="val">${c1.ocupados}/${c1.dotados}</div><div class="sub">${c1.vacantes} vac. · 23→26: ${fmtDelta(c1.ocupados, ic1.ocupados)} · +${n.C1_EST_op + n.C1_EST_crj} BOE</div></div>
      <div class="mini-kpi"><div class="lbl">Lab. M1/3G</div><div class="val">${m1.ocupados}/${m1.dotados}</div><div class="sub">${m1.vacantes} vac. · 23→26: ${fmtDelta(m1.ocupados, im1.ocupados)}</div></div>
    `;

    const benchEl = document.getElementById('det-benchmark');
    if (benchEl) {
      const dAllA2 = lastRpt.delegaciones.A2;
      const dAllC1 = lastRpt.delegaciones.C1;
      const avgA2Del = dAllA2.dotados ? (100 * dAllA2.vacantes) / dAllA2.dotados : 0;
      const avgC1Del = dAllC1.dotados ? (100 * dAllC1.vacantes) / dAllC1.dotados : 0;
      const refLbl = u.bloque === 'INE_SSCC' ? 'media de 52 Delegaciones' : 'media de Delegaciones';
      const diffA2 = a2p - avgA2Del;
      const diffTxt = Math.abs(diffA2) < 1.5
        ? 'en línea con la ' + refLbl
        : (diffA2 > 0 ? `<strong style="color:var(--alert)">+${diffA2.toFixed(1).replace('.', ',')} pp más vacantes</strong> que la ${refLbl}` : `<strong style="color:var(--a2)">${diffA2.toFixed(1).replace('.', ',')} pp menos vacantes</strong> que la ${refLbl}`);
      benchEl.innerHTML = `<strong>Comparativa rápida (Oct 2026):</strong> Vacantes A2: <strong>${pct(a2p)}</strong> (${diffTxt}, ${pct(avgA2Del)}) · Vacantes C1: <strong>${pct(c1p)}</strong> (media deleg.: ${pct(avgC1Del)}).`;
    }

    const dates = u.serie_rpt.map((s) => shortDate(s.vigencia));
    getChart('chart-det-evol').setOption({
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, type: 'scroll', textStyle: { fontSize: 11 } },
      grid: { left: 12, right: 14, top: 32, bottom: 48, containLabel: true },
      xAxis: { type: 'category', data: dates, axisLabel: { fontSize: 10 } },
      yAxis: { type: 'value', name: 'Puestos', nameTextStyle: { align: 'left' }, axisLabel: { fontSize: 10 } },
      series: [
        { name: 'A1 Oc.', type: 'line', smooth: 0.2, itemStyle: { color: COLORS.A1 }, data: u.serie_rpt.map((s) => s.A1.ocupados) },
        { name: 'A2 Oc.', type: 'line', smooth: 0.2, itemStyle: { color: COLORS.A2 }, data: u.serie_rpt.map((s) => s.A2.ocupados) },
        { name: 'A2 Vac.', type: 'line', smooth: 0.2, lineStyle: { type: 'dashed' }, itemStyle: { color: COLORS.ALERT }, data: u.serie_rpt.map((s) => s.A2.vacantes) },
        { name: 'C1 Oc.', type: 'line', smooth: 0.2, itemStyle: { color: COLORS.C1 }, data: u.serie_rpt.map((s) => s.C1.ocupados) },
        { name: 'M1 Oc.', type: 'line', smooth: 0.2, itemStyle: { color: COLORS.M1 }, data: u.serie_rpt.map((s) => s.M1_lab.ocupados) },
      ],
    }, true);

    const co = u.concursos_2022_2025;
    let bepStr = '';
    if (u.bepsap_provincia && u.bepsap_provincia['2026']) {
      const b26p = u.bepsap_provincia['2026'];
      bepStr = ` · <strong>Personas activas BEPSAP Ene-26:</strong> A1=${b26p.A1 || 0}, A2=${b26p.A2 || 0}, C1=${b26p.C1 || 0}, M1=${b26p.M1 || 0}`;
    } else if (u.bepsap_madrid_total && u.bepsap_madrid_total['2026']) {
      const bm = u.bepsap_madrid_total['2026'];
      bepStr = ` · <strong>BEPSAP Ene-26 (total Madrid SS.CC. + Deleg.):</strong> A1=${bm.A1 || 0}, A2=${bm.A2 || 0}, C1=${bm.C1 || 0}, M1=${bm.M1 || 0}`;
    }
    document.getElementById('det-concursos').innerHTML = `
      <strong>Concursos resueltos (2022–2025):</strong> Adjudicaciones=${co.entradas_total}, Ceses=${co.salidas_total}, Saldo neto=<strong>${co.saldo_total >= 0 ? '+' : ''}${co.saldo_total}</strong>
      (A1: +${co.entradas_A1}/−${co.salidas_A1} · A2: +${co.entradas_A2}/−${co.salidas_A2}; ~80 % consolidaciones en el mismo puesto)${bepStr}
    `;
  }

  const cmpIds = ['cmp-1', 'cmp-2', 'cmp-3', 'cmp-4'];
  const defaultCmp = ['INE_DELEGACION_Madrid', 'INE_DELEGACION_Barcelona', 'INE_DELEGACION_Valencia', 'INE_DELEGACION_Sevilla'];
  cmpIds.forEach((cid, idx) => {
    const sel = document.getElementById(cid);
    sel.innerHTML = DATA.unidades.map((u) => `<option value="${esc(u.id)}">${u.bloque === 'INE_SSCC' ? 'Sede Central Madrid' : esc(u.nombre)}</option>`).join('');
    sel.value = defaultCmp[idx];
    sel.addEventListener('change', renderComparador);
  });
  document.getElementById('cmp-metric').addEventListener('change', renderComparador);

  function renderComparador() {
    const metric = document.getElementById('cmp-metric').value;
    const palette = ['#2563eb', '#059669', '#d97706', '#dc2626'];
    const dates = DATA.rpt_timeline.map((s) => shortDate(s.vigencia));
    const series = cmpIds.map((cid, i) => {
      const uid = document.getElementById(cid).value;
      const u = DATA.unidades.find((x) => x.id === uid);
      if (!u) return null;
      return {
        name: u.bloque === 'INE_SSCC' ? 'Sede Central Madrid' : `Del. ${u.nombre}`,
        type: 'line', smooth: 0.25, symbolSize: 6, lineStyle: { width: 2.5 }, itemStyle: { color: palette[i] },
        data: u.serie_rpt.map((s) => {
          const g = s[delGrp] || { dotados: 0, ocupados: 0, vacantes: 0 };
          if (metric === 'pct_vac') return g.dotados ? +((100 * g.vacantes) / g.dotados).toFixed(1) : 0;
          return g[metric] || 0;
        }),
      };
    }).filter(Boolean);

    const mName = { vacantes: 'Vacantes', ocupados: 'Ocupados', pct_vac: '% Vacantes', dotados: 'Dotados' }[metric];
    getChart('chart-comparador').setOption({
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, type: 'scroll' },
      grid: { left: 16, right: 16, top: 40, bottom: 52, containLabel: true },
      xAxis: { type: 'category', data: dates, axisLabel: { fontSize: 10 } },
      yAxis: { type: 'value', name: mName, nameTextStyle: { align: 'left' } },
      series,
    }, true);
  }

  function renderPuertaGiratoria() {
    const pg = (DM.puerta_giratoria_a2 || []).slice().reverse();
    const narrow = isNarrow();
    getChart('chart-puerta-giratoria').setOption({
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (p) => {
          const r = pg[p[0].dataIndex];
          return `<strong>Delegación de ${esc(r.provincia)}</strong><br/>
            Ingresos A2 BOE (2020–26): <b>${fmt(r.ingresos_boe_20_26)}</b><br/>
            Dotados A2 (Oct 2026): <b>${fmt(r.dotados_a2)}</b> (${fmt(r.vacantes_a2)} vac.)<br/>
            Rotación de entrada: <b>${pct(r.rotacion_pct)}</b>`;
        },
      },
      grid: { left: 10, right: narrow ? 48 : 92, top: 16, bottom: 26, containLabel: true },
      xAxis: { type: 'value', splitNumber: narrow ? 3 : 5, axisLabel: { formatter: '{value} %', fontSize: narrow ? 9.5 : 10, hideOverlap: true } },
      yAxis: { type: 'category', data: pg.map((x) => x.provincia), axisLabel: { fontSize: narrow ? 9.5 : 10.5 } },
      series: [{
        type: 'bar',
        itemStyle: { color: '#f59e0b', borderRadius: [0, 4, 4, 0] },
        label: {
          show: true,
          position: 'right',
          fontSize: narrow ? 9.5 : 10.5,
          fontWeight: 700,
          color: '#0f172a',
          formatter: (p) => (narrow ? pct(pg[p.dataIndex].rotacion_pct) : `${pct(pg[p.dataIndex].rotacion_pct)} (${pg[p.dataIndex].ingresos_boe_20_26})`),
        },
        data: pg.map((x) => x.rotacion_pct),
      }],
    }, true);
  }
  renderPuertaGiratoria();
  responsiveRenderers.push(renderPuertaGiratoria);

  function renderDelegTable() {
    const q = delSearch.trim().toLowerCase();
    const rows = DATA.unidades
      .filter((u) => !q || u.nombre.toLowerCase().includes(q) || u.ccaa.toLowerCase().includes(q))
      .map((u) => ({
        u, nombre: u.nombre, ccaa: u.ccaa,
        a1_dot: u.actual.A1.dotados, a2_dot: u.actual.A2.dotados,
        a2_pct: u.actual.A2.dotados ? (100 * u.actual.A2.vacantes) / u.actual.A2.dotados : 0,
        c1_dot: u.actual.C1.dotados, m1_oc: u.actual.M1_lab.ocupados,
        nomb_a1a2: u.nombramientos_2020_2026.A1_CSEE + u.nombramientos_2020_2026.A2_CDEE,
        nomb_c1: u.nombramientos_2020_2026.C1_EST_op + u.nombramientos_2020_2026.C1_EST_crj,
        saldo_conc: u.concursos_2022_2025.saldo_total,
      }));

    rows.sort((a, b) => {
      const av = a[delSortCol], bv = b[delSortCol];
      if (typeof av === 'string') return av.localeCompare(bv, 'es') * delSortDir;
      return (av - bv) * delSortDir;
    });

    const cntEl = document.getElementById('del-table-count');
    if (cntEl) cntEl.textContent = `${rows.length} de ${DATA.unidades.length} unidades`;

    document.querySelectorAll('#tbl-delegaciones thead th[data-sort]').forEach((th) => {
      const col = th.dataset.sort;
      const baseLbl = th.dataset.baseLabel || th.textContent.replace(/\s*[↕↑↓]\s*$/, '');
      th.dataset.baseLabel = baseLbl;
      const isAct = col === delSortCol;
      th.classList.toggle('sort-active', isAct);
      th.textContent = `${baseLbl} ${isAct ? (delSortDir === -1 ? '↓' : '↑') : '↕'}`;
    });

    const tbody = document.querySelector('#tbl-delegaciones tbody');
    tbody.innerHTML = rows.map(({ u, a2_pct, saldo_conc }) => {
      const cls = u.id === selectedUnitId ? 'clickable selected-row' : 'clickable';
      const badgeA2 = a2_pct >= 30 ? 'badge-red' : a2_pct >= 15 ? 'badge-amber' : 'badge-green';
      const scBadge = saldo_conc < 0 ? 'badge-red' : saldo_conc > 0 ? 'badge-green' : '';
      return `<tr class="${cls}" data-uid="${esc(u.id)}">
        <td>${u.bloque === 'INE_SSCC' ? '🏛️ ' : ''}${esc(u.nombre)}</td>
        <td>${esc(u.ccaa)}</td>
        <td class="num">${u.actual.A1.dotados} <span style="color:var(--ink-soft)">(${u.actual.A1.vacantes})</span></td>
        <td class="num">${u.actual.A2.dotados} <span style="color:var(--ink-soft)">(${u.actual.A2.vacantes})</span></td>
        <td class="num"><span class="badge-inline ${badgeA2}">${pct(a2_pct, 0)}</span></td>
        <td class="num">${u.actual.C1.dotados} <span style="color:var(--ink-soft)">(${u.actual.C1.vacantes})</span></td>
        <td class="num">${u.actual.M1_lab.ocupados}</td>
        <td class="num">${u.nombramientos_2020_2026.A1_CSEE} / ${u.nombramientos_2020_2026.A2_CDEE}</td>
        <td class="num">${u.nombramientos_2020_2026.C1_EST_op} (+${u.nombramientos_2020_2026.C1_EST_crj})</td>
        <td class="num">${scBadge ? `<span class="badge-inline ${scBadge}">${saldo_conc >= 0 ? '+' : ''}${saldo_conc}</span>` : saldo_conc}</td>
      </tr>`;
    }).join('');

    tbody.querySelectorAll('tr').forEach((tr) => {
      tr.addEventListener('click', () => {
        selectedUnitId = tr.dataset.uid;
        renderUnitDetail();
        renderDelegTable();
        renderMapaDelegaciones();
        const card = document.getElementById('del-detail-card');
        if (card && typeof card.scrollIntoView === 'function') {
          card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });
    });
  }

  document.querySelectorAll('#del-group-pills .pill-btn').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#del-group-pills .pill-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      delGrp = b.dataset.grp;
      renderMapaDelegaciones();
      renderComparador();
    });
  });
  document.getElementById('del-metric-sel').addEventListener('change', (e) => { delMetric = e.target.value; renderMapaDelegaciones(); });
  document.getElementById('del-search').addEventListener('input', (e) => { delSearch = e.target.value; renderDelegTable(); });
  document.querySelectorAll('#tbl-delegaciones thead th[data-sort]').forEach((th) => {
    th.addEventListener('click', () => {
      const col = th.dataset.sort;
      if (delSortCol === col) delSortDir *= -1;
      else { delSortCol = col; delSortDir = -1; }
      renderDelegTable();
    });
  });
  renderMapaDelegaciones();
  renderUnitDetail();
  renderComparador();
  renderDelegTable();

  // ==================== BABY BOOM (TAB 1) E HISTÓRICO PIB (TAB 2) ====================
  (function renderMacroAndDemoCharts() {
    const jubSub = DM.jubilaciones_subgrupo_oct26;
    const baseJubPct = jubSub.filter((x) => x.es_base).reduce((s, x) => s + x.peso_pct, 0);
    const supJubPct = jubSub.filter((x) => !x.es_base).reduce((s, x) => s + x.peso_pct, 0);

    document.getElementById('callout-age-rectif').innerHTML = `
      ${epBadge('direct', 'Misma fecha: Enero 2026')}
      <strong>El INE envejece más rápido que el resto de la Administración del Estado:</strong>
      Con microdatos oficiales de enero 2026, la media AGE ya ha bajado al <strong>${pct(age26Row.age.pct_ge50)} ≥50 años</strong> y al <strong>${pct(age26Row.age.pct_ge60)} ≥60 años</strong>, mientras el INE sigue en <strong>${pct(age26Row.ine.pct_ge50)} ≥50</strong> (+${age26Row.brecha_ge50_pp.toFixed(1).replace('.', ',')} pp) y <strong>${pct(age26Row.ine.pct_ge60)} ≥60</strong> (+${age26Row.brecha_ge60_pp.toFixed(1).replace('.', ',')} pp).
      <br/>${epBadge('inferred', 'Dónde se jubilan')} El <strong>${pct(baseJubPct)}</strong> de las bajas estimadas a 10 años en colectivos puros ocurre en la <strong>base operativa (M1 + C1 + C2 + E1)</strong> y solo el <strong>${pct(supJubPct)}</strong> en A1 + A2.
    `;

    const iva = DM.ine_vs_age_misma_fecha;
    const fmtPct1 = (p) => pct(p.value, 1);
    getChart('chart-ine-vs-age').setOption({
      tooltip: { trigger: 'axis', valueFormatter: (v) => (typeof v === 'number' ? pct(v, 1) : v) },
      legend: { bottom: 0, type: 'scroll' },
      grid: { left: 16, right: 20, top: 42, bottom: 54, containLabel: true },
      xAxis: { type: 'category', data: iva.map((x) => 'Ene ' + x.anio) },
      yAxis: { type: 'value', max: 82, name: '% plantilla', nameTextStyle: { align: 'left' }, axisLabel: { formatter: '{value} %' } },
      series: [
        { name: 'INE ≥50 años', type: 'line', symbolSize: 8, lineStyle: { width: 3.5, color: COLORS.ALERT }, itemStyle: { color: COLORS.ALERT }, label: { show: true, position: 'top', formatter: fmtPct1 }, data: iva.map((x) => x.ine.pct_ge50) },
        { name: 'AGE ≥50 años', type: 'line', symbolSize: 8, lineStyle: { width: 3, type: 'dashed', color: COLORS.SLATE }, itemStyle: { color: COLORS.SLATE }, label: { show: true, position: 'bottom', formatter: fmtPct1 }, data: iva.map((x) => x.age.pct_ge50) },
        { name: 'INE ≥60 años', type: 'line', symbolSize: 7, lineStyle: { width: 3, color: '#f97316' }, itemStyle: { color: '#f97316' }, label: { show: true, position: 'top', formatter: fmtPct1 }, data: iva.map((x) => x.ine.pct_ge60) },
        { name: 'AGE ≥60 años', type: 'line', symbolSize: 7, lineStyle: { width: 2.5, type: 'dashed', color: '#94a3b8' }, itemStyle: { color: '#94a3b8' }, label: { show: true, position: 'bottom', formatter: fmtPct1 }, data: iva.map((x) => x.age.pct_ge60) },
      ],
    });

    const narrowDemo = isNarrow();
    const shortJubLbl = (s) => {
      if (s.includes('M1')) return narrowDemo ? 'M1\nLab.' : 'M1 Laboral\nFijo';
      if (s.includes('C1')) return narrowDemo ? 'C1\nFunc.' : 'C1 Func.\n(+301 CRJ)';
      if (s.includes('C2')) return 'C2 + E1';
      if (s.includes('A2')) return narrowDemo ? 'A2' : 'A2\n(Ene-26)';
      return narrowDemo ? 'A1' : 'A1\n(Ene-26)';
    };
    getChart('chart-jub-volumen').setOption({
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (p) => {
          const r = jubSub[p[0].dataIndex];
          return `<strong>${esc(r.subgrupo)}</strong><br/>
            Base evaluada: <b>${fmt(r.ef_oct26_est)}</b> efectivos (BEPSAP Ene-26: ${fmt(r.ef_ene26)})<br/>
            Tasa media 10 años: <b>${pct(r.tasa_rcp_pct)}</b><br/>
            Jubilaciones 10 años: <b>~${fmt(r.jub_10y_oct26)}</b> (<b>${pct(r.peso_pct)}</b> del total)`;
        },
      },
      grid: { left: 12, right: 14, top: 44, bottom: 42, containLabel: true },
      xAxis: { type: 'category', data: jubSub.map((x) => shortJubLbl(x.subgrupo)), axisLabel: { fontSize: narrowDemo ? 9.5 : 10.5, interval: 0 } },
      yAxis: { type: 'value', max: 820, name: 'Bajas 10 años', nameTextStyle: { align: 'left' } },
      series: [{
        type: 'bar',
        barMaxWidth: 48,
        data: jubSub.map((x) => ({
          value: x.jub_10y_oct26,
          itemStyle: { color: x.es_base ? COLORS.M1 : COLORS.A1, borderRadius: [5, 5, 0, 0] },
        })),
        label: { show: true, position: 'top', fontWeight: 700, fontSize: narrowDemo ? 9.5 : 10.5, color: '#0f172a', formatter: (p) => `${jubSub[p.dataIndex].jub_10y_oct26}\n(${pct(jubSub[p.dataIndex].peso_pct)})` },
      }],
    });

    const pirs = DATA.demografia.piramide_ine;
    const bands = ['<30', '30-39', '40-49', '50-59', '60-64', '>64'];
    const cols = ['#94a3b8', '#60a5fa', '#2563eb', '#dc2626'];
    getChart('chart-piramide').setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, type: 'scroll' },
      grid: { left: 12, right: 14, top: 42, bottom: 54, containLabel: true },
      xAxis: { type: 'category', data: bands, axisLabel: { interval: 0, fontSize: narrowDemo ? 9.5 : 11 } },
      yAxis: { type: 'value', name: 'Personas INE', nameTextStyle: { align: 'left' } },
      series: pirs.map((p, idx) => ({
        name: `Ene ${p.anio} (${fmt(p.total)})`, type: 'bar', itemStyle: { color: cols[idx % cols.length] },
        data: bands.map((b) => p.tramos[b] || 0),
      })),
    });

    const mc = DATA.macro_ciclos.filter((x) => x.anio <= 2026);
    getChart('chart-macro-hist').setOption({
      tooltip: {
        trigger: 'axis',
        formatter: (params) => {
          const yr = Number(params[0].axisValue);
          const row = mc.find((x) => x.anio === yr);
          let html = `<strong>${yr} (${esc(row.gobierno)} · ${esc(row.presupuesto)})</strong><br/><em>${esc(row.regimen_fiscal)} · Tasa reposición PGE: ${fmt(row.tasa_repos_gen)} %</em><br/>`;
          params.forEach((p) => {
            const isPib = String(p.seriesName).includes('PIB');
            const valStr = isPib && typeof p.value === 'number' ? pct(p.value, 1) : fmt(p.value);
            html += `${p.marker} ${esc(p.seriesName)}: <b>${valStr}</b><br/>`;
          });
          return html;
        },
      },
      legend: { bottom: 0, type: 'scroll' },
      grid: { left: 16, right: 18, top: 46, bottom: 54, containLabel: true },
      xAxis: { type: 'category', data: mc.map((x) => String(x.anio)) },
      yAxis: [
        { type: 'value', name: 'Plazas OEP', min: 0, max: 265, nameTextStyle: { align: 'left' } },
        { type: 'value', name: 'PIB real (%)', min: -12, max: 10, nameTextStyle: { align: 'right' }, axisLabel: { formatter: '{value} %' } },
      ],
      series: [
        {
          name: 'OEP A1', type: 'bar', stack: 'oep', itemStyle: { color: COLORS.A1 },
          data: mc.map((x) => x.oep_a1),
          markArea: {
            silent: true,
            itemStyle: { opacity: 0.08 },
            label: { position: 'insideTop', fontSize: 10, color: '#334155', fontWeight: 600 },
            data: [
              [{ name: '0 % repos.', xAxis: '2012', itemStyle: { color: '#ef4444' } }, { xAxis: '2014' }],
              [{ name: '50–100 %', xAxis: '2015', itemStyle: { color: '#f59e0b' } }, { xAxis: '2017' }],
              [{ name: '100–120 % (Baby Boom)', xAxis: '2019', itemStyle: { color: '#10b981' } }, { xAxis: '2026' }],
            ],
          },
        },
        { name: 'OEP A2', type: 'bar', stack: 'oep', itemStyle: { color: COLORS.A2 }, data: mc.map((x) => x.oep_a2) },
        { name: 'PIB real España (%)', type: 'line', yAxisIndex: 1, smooth: 0.25, symbolSize: 6, lineStyle: { width: 3, color: '#e11d48' }, itemStyle: { color: '#e11d48' }, data: mc.map((x) => x.pib_real_pct) },
      ],
    });
  })();

  // ==================== SIMULADOR MONTE CARLO (2 NIVELES) ====================
  function mulberry32(seed) {
    return function () {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function randn(rng) {
    const u = Math.max(1e-7, rng()), v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function quantile(sortedArr, q) {
    const pos = (sortedArr.length - 1) * q;
    const lo = Math.floor(pos), hi = Math.ceil(pos);
    return sortedArr[lo] + (sortedArr[hi] - sortedArr[lo]) * (pos - lo);
  }

  const sb = DATA.demografia.simulador_base;
  const slPib = document.getElementById('sl-pib');
  const selPol = document.getElementById('sel-politica');
  const selArqMin = document.getElementById('sel-arq-min');
  const selSesgoOrg = document.getElementById('sel-sesgo-org');
  const selAnioGiro = document.getElementById('sel-anio-giro');
  const selUe = document.getElementById('sel-ue');
  const slRepos = document.getElementById('sl-repos');
  const slEdad = document.getElementById('sl-edad');
  const slAbsVac = document.getElementById('sl-absvac');
  const slPiA1 = document.getElementById('sl-pia1');
  const slPiA2 = document.getElementById('sl-pia2');
  const slVol = document.getElementById('sl-vol');
  const chkCascada = document.getElementById('chk-cascada');
  const chkCompareScen = document.getElementById('chk-compare-scen');

  const STRUCT_SCENARIOS = {
    relevo_plan: {
      short: 'Relevo demográfico',
      lbl: 'Relevo demográfico (inercia actual)',
      desc: 'Se cubren las jubilaciones del Baby Boom manteniendo el peso actual de otros ministerios (~39 % A1 y ~30 % A2 fuera del INE).',
      arq: 'estable', sesgo: 'neutro', giro: '2028', absvacBase: 55, pia1: 25, pia2: 14, cascada: true, color: '#0f172a',
    },
    compactacion_min: {
      short: 'Fusión Ministerios',
      lbl: 'Fusión de Ministerios (22 → 14 carteras)',
      desc: 'Suprime subsecretarías y unidades sectoriales desde el año de giro; reasigna efectivos (frenazo de 2–3 años) y golpea mucho más a A1 que a A2.',
      arq: 'compactacion', sesgo: 'neutro', giro: '2028', absvacBase: 35, pia1: 22, pia2: 12, cascada: true, color: '#dc2626',
    },
    ia_dato_federado: {
      short: 'Giro IA y Dato',
      lbl: 'Giro IA y Oficinas del Dato',
      desc: 'Oficinas del dato en ministerios y reglamento europeo impulsan A1, mientras registros administrativos e IA automatizan tareas intermedias de A2.',
      arq: 'expansion_dato', sesgo: 'ia_registros', giro: '2028', absvacBase: 50, pia1: 28, pia2: 11, cascada: true, color: '#7c3aed',
    },
    red_territorial: {
      short: 'Refuerzo Delegaciones',
      lbl: 'Refuerzo de Delegaciones INE y Prom. Interna',
      desc: 'Frena ampliación en otros ministerios y prioriza cubrir las 122 vacantes provinciales A2 del INE junto con la promoción interna C1→A2→A1.',
      arq: 'prioridad_ine', sesgo: 'territorial_pi', giro: '2027', absvacBase: 85, pia1: 35, pia2: 22, cascada: true, color: '#059669',
    },
  };

  const FISCAL_SUBSCENARIOS = {
    austeridad: { lbl: 'Austeridad dura', pib: -0.2, pol: 'austeridad',     ue: 'pde',     repos: 95,  edad: 66.0, vacFactor: 0.0,  vol: 3 },
    contencion: { lbl: 'Contención',      pib:  1.5, pol: 'contencion',     ue: 'senda',   repos: 108, edad: 65.5, vacFactor: 0.50, vol: 2 },
    central:    { lbl: 'Central',         pib:  2.2, pol: 'mixto_incierto', ue: 'senda',   repos: 120, edad: 65.0, vacFactor: 1.00, vol: 2 },
    expansivo:  { lbl: 'Holgura fiscal',  pib:  2.8, pol: 'continuidad',    ue: 'holgado', repos: 130, edad: 64.5, vacFactor: 1.25, vol: 1 },
  };

  let activeStructKey = 'relevo_plan';
  let activeSubKey = 'central';
  let isCustomSim = false;

  function buildPresetParams(structKey, subKey) {
    const st = STRUCT_SCENARIOS[structKey] || STRUCT_SCENARIOS.relevo_plan;
    const sub = FISCAL_SUBSCENARIOS[subKey] || FISCAL_SUBSCENARIOS.central;
    const absvac = Math.min(100, Math.round((st.absvacBase * sub.vacFactor) / 5) * 5);
    return {
      pibMean: sub.pib,
      polMode: sub.pol,
      anioGiro: Number(st.giro),
      ueMode: sub.ue,
      reposBase: sub.repos / 100,
      edadJub: sub.edad,
      absVacBase: absvac / 100,
      piShareA1: st.pia1 / 100,
      piShareA2: st.pia2 / 100,
      volLevel: sub.vol,
      cascadaOn: st.cascada,
      arqMin: st.arq,
      sesgoOrg: st.sesgo,
    };
  }

  function applyPresetToControls(structKey, subKey) {
    const st = STRUCT_SCENARIOS[structKey] || STRUCT_SCENARIOS.relevo_plan;
    const sub = FISCAL_SUBSCENARIOS[subKey] || FISCAL_SUBSCENARIOS.central;
    const absvac = Math.min(100, Math.round((st.absvacBase * sub.vacFactor) / 5) * 5);
    slPib.value = sub.pib;
    selPol.value = sub.pol;
    if (selArqMin) selArqMin.value = st.arq;
    if (selSesgoOrg) selSesgoOrg.value = st.sesgo;
    selAnioGiro.value = st.giro;
    selUe.value = sub.ue;
    slRepos.value = sub.repos;
    slEdad.value = sub.edad;
    slAbsVac.value = absvac;
    slPiA1.value = st.pia1;
    slPiA2.value = st.pia2;
    slVol.value = sub.vol;
    chkCascada.checked = st.cascada;
  }

  function computeSimulation(p) {
    const cuotaOtrosA1 = sb.A1_CSEE.cuota_otros_min_pct / 100;
    const cuotaOtrosA2 = sb.A2_CDEE.cuota_otros_min_pct / 100;
    const ineActiveA1 = sb.A1_CSEE.efectivos_ine_2026;
    const ineActiveA2 = sb.A2_CDEE.efectivos_ine_2026;
    const bodyActiveA1 = ineActiveA1 / (1 - cuotaOtrosA1);
    const bodyActiveA2 = ineActiveA2 / (1 - cuotaOtrosA2);
    const otrosActiveA1 = bodyActiveA1 - ineActiveA1;
    const otrosActiveA2 = bodyActiveA2 - ineActiveA2;

    const ageFactor = 1 + (65 - p.edadJub) * 0.08;
    const totalJubA1 = bodyActiveA1 * (sb.A1_CSEE.jubilacion_10y_base_pct / 100) * 0.9 * ageFactor;
    const totalJubA2 = bodyActiveA2 * (sb.A2_CDEE.jubilacion_10y_base_pct / 100) * 0.9 * ageFactor;

    // Base C1 Estadística + reconversión de jubilaciones laborales M1 (98,3 % dentro del INE)
    const lastRpt = DATA.rpt_timeline[DATA.rpt_timeline.length - 1] || {};
    const c1Ocup = (lastRpt.C1 && lastRpt.C1.ocupados) || 692;
    const c1VacRaw = (lastRpt.C1 && lastRpt.C1.vacantes) || 199;
    const jubSubArr = DM.jubilaciones_subgrupo_oct26 || [];
    const jC1Obj = jubSubArr.find((x) => String(x.subgrupo).includes('C1')) || { jub_10y_oct26: 381 };
    const jM1Obj = jubSubArr.find((x) => String(x.subgrupo).includes('M1')) || { jub_10y_oct26: 698 };
    const totalJubC1 = jC1Obj.jub_10y_oct26 * 0.9 * ageFactor;
    const totalJubM1 = jM1Obj.jub_10y_oct26 * 0.9 * ageFactor;
    const c1Kpi = DATA.body_kpis.C1_EST || {};
    const cobTlC1 = (c1Kpi.cobertura_tl_pct || 96.2) / 100;
    const cobPiC1 = (c1Kpi.cobertura_pi_pct || 28.8) / 100;
    const c1Oep2526 = (DATA.oep_vs_nombramientos.C1_EST || []).filter((x) => x.anio >= 2025);
    const pipeC1Tl = c1Oep2526.reduce((s, x) => s + (x.oep_tl || 0), 0);
    const pipeC1Pi = c1Oep2526.reduce((s, x) => s + (x.oep_pi || 0), 0);
    const pipeC1Net = pipeC1Tl * cobTlC1 + pipeC1Pi * cobPiC1;
    const netVacC1 = Math.max(0, c1VacRaw + 45 - pipeC1Net * 0.72);
    const piShareC1 = 0.22;

    const baseWeights = sb.pesos_ola_babyboom_2027_2035.map((w, i) => Math.max(0.05, w.peso + (p.edadJub - 65) * 0.008 * (i - 4)));
    const wSum = baseWeights.reduce((a, b) => a + b, 0);
    const normWeights = baseWeights.map((w) => w / wSum);

    // Descontar del stock de vacantes las altas netas ya aprobadas en OEP 2025+2026 que aún no han tomado posesión
    const cobTlA1 = (sb.A1_CSEE.cobertura_tl_hist_pct || 90.4) / 100;
    const cobPiA1 = (sb.A1_CSEE.cobertura_pi_hist_pct || 64.0) / 100;
    const cobTlA2 = (sb.A2_CDEE.cobertura_tl_hist_pct || 96.3) / 100;
    const cobPiA2 = Math.max(0.10, (sb.A2_CDEE.cobertura_pi_hist_pct || 10.6) / 100);

    const pipeA1Ine = (DM.pipeline_25_26.A1_CSEE.tl_pipeline * cobTlA1 + DM.pipeline_25_26.A1_CSEE.pi_pipeline * cobPiA1) * (1 - cuotaOtrosA1);
    const pipeA2Ine = (DM.pipeline_25_26.A2_CDEE.tl_pipeline * cobTlA2 + DM.pipeline_25_26.A2_CDEE.pi_pipeline * cobPiA2) * (1 - cuotaOtrosA2);
    const rawVacA1Ine = sb.A1_CSEE.rpt_vacantes_ine_puro + Math.round(sb.A1_CSEE.rpt_vacantes_ine_doble * 0.5);
    const rawVacA2Ine = sb.A2_CDEE.rpt_vacantes_ine_puro + Math.round(sb.A2_CDEE.rpt_vacantes_ine_doble * 0.5);
    const netVacA1Ine = Math.max(0, rawVacA1Ine + 22 - pipeA1Ine * 0.55);
    const netVacA2Ine = Math.max(0, rawVacA2Ine + 38 - pipeA2Ine * 0.75);

    const ueMult = { holgado: 1.04, senda: 0.98, pde: 0.86 }[p.ueMode] || 0.98;
    const volScale = [0, 0.55, 1.0, 1.55][p.volLevel] || 1.0;

    const N_SIM = 300;
    const years = sb.pesos_ola_babyboom_2027_2035.map((w) => w.anio);
    const simA1 = years.map(() => []);
    const simA2 = years.map(() => []);
    const simC1 = years.map(() => []);
    const simReposEff = years.map(() => []);
    const simShareOtrosA1 = [];
    const cum5A1 = [];
    const cum5A2 = [];
    const cum5C1 = [];
    const rng = mulberry32(20261201);

    for (let s = 0; s < N_SIM; s++) {
      let trajPol = p.polMode;
      if (p.polMode === 'mixto_incierto') {
        const u = rng();
        trajPol = u < 0.52 ? 'continuidad' : (u < 0.88 ? 'contencion' : 'austeridad');
      }
      let pibPath = p.pibMean + randn(rng) * 0.75 * volScale;
      const jubShock = 1 + randn(rng) * 0.06 * volScale;
      let s5A1 = 0;
      let s5A2 = 0;
      let s5C1 = 0;
      let sumExtA1 = 0;
      let sumTotRawA1 = 0;

      for (let i = 0; i < years.length; i++) {
        const yr = years[i];
        pibPath = 0.65 * pibPath + 0.35 * p.pibMean + randn(rng) * 0.85 * volScale;

        let pibMult = 1.0;
        if (pibPath < 0) pibMult = Math.max(0.62, 0.86 + pibPath * 0.12);
        else if (pibPath < 2.0) pibMult = 0.88 + (pibPath / 2.0) * 0.12;
        else pibMult = Math.min(1.07, 1.0 + (pibPath - 2.0) * 0.035);

        let polMult = 1.0;
        let vacMult = 1.0;
        const inTurn = yr >= p.anioGiro;
        const preBlend = (!inTurn && p.polMode !== 'continuidad') ? 0.45 : 1.0;
        if (inTurn || preBlend < 1.0) {
          let targetPol = 1.0;
          let targetVac = 1.0;
          if (trajPol === 'contencion') {
            targetPol = 0.82 + randn(rng) * 0.05 * volScale;
            targetVac = 0.45;
          } else if (trajPol === 'austeridad') {
            targetPol = 0.54 + randn(rng) * 0.07 * volScale;
            targetVac = 0.0;
          } else {
            targetPol = 1.0 + randn(rng) * 0.04 * volScale;
            targetVac = 1.0;
          }
          const w = inTurn ? 1.0 : preBlend;
          polMult = (1 - w) + targetPol * w;
          vacMult = (1 - w) + targetVac * w;
        }

        const reposEff = Math.max(0.32, Math.min(1.38, p.reposBase * pibMult * polMult * ueMult));
        simReposEff[i].push(reposEff * 100);

        const peso = normWeights[i];
        const jubA1Ine = totalJubA1 * (1 - cuotaOtrosA1) * peso * jubShock;
        const jubA1Ext = totalJubA1 * cuotaOtrosA1 * peso * jubShock;
        const jubA2Ine = totalJubA2 * (1 - cuotaOtrosA2) * peso * jubShock;
        const jubA2Ext = totalJubA2 * cuotaOtrosA2 * peso * jubShock;

        // Vector 1: Arquitectura ministerial (planes ministerios / fusión de carteras vs oficinas del dato)
        let minMultA1 = 1.0;
        let minMultA2 = 1.0;
        let extVacMult = 1.0;
        let redeployA1 = 0;
        let redeployA2 = 0;
        let dataOfficeA1 = 0;

        if (p.arqMin === 'compactacion') {
          if (yr >= p.anioGiro) {
            minMultA1 = 0.40;
            minMultA2 = 0.62;
            extVacMult = 0.10;
            const d = yr - p.anioGiro;
            const digestW = d === 0 ? 0.48 : (d === 1 ? 0.34 : (d === 2 ? 0.18 : 0));
            redeployA1 = otrosActiveA1 * 0.14 * digestW * Math.min(1.0, reposEff + 0.15);
            redeployA2 = otrosActiveA2 * 0.06 * digestW * Math.min(1.0, reposEff + 0.15);
          } else {
            minMultA1 = 0.94;
            minMultA2 = 0.96;
          }
        } else if (p.arqMin === 'expansion_dato') {
          const ramp = Math.min(1.0, (i + 1) / 5);
          minMultA1 = 1.10 + 0.25 * ramp;
          minMultA2 = 0.92;
          extVacMult = 1.15;
          dataOfficeA1 = otrosActiveA1 * (0.020 + 0.035 * ramp) * Math.min(1.12, Math.max(0.38, reposEff));
        } else if (p.arqMin === 'prioridad_ine') {
          minMultA1 = 0.58;
          minMultA2 = 0.65;
          extVacMult = 0.15;
        }

        // Vector 2: Sesgo tecnológico (IA + Registros) vs Choque territorial en Delegaciones INE
        const techRamp = 0.20 + 0.80 * (i / 8);
        let vacScheduleA1 = i < 5 ? 0.20 : 0;
        let vacScheduleA2 = i < 5 ? 0.20 : 0;
        let vacScaleA1 = 1.0;
        let vacScaleA2 = 1.0;
        let vegRateA1 = 0.024;
        let vegRateA2 = 0.030;
        let autoDampA2 = 1.0;
        let expPctA1 = (sb.A1_CSEE.demanda_estructural_anual_pct || 2.2) / 100;
        let expPctA2 = (sb.A2_CDEE.demanda_estructural_anual_pct || 1.0) / 100;
        let extraTechA1 = 0;

        if (p.sesgoOrg === 'ia_registros') {
          extraTechA1 = bodyActiveA1 * (0.010 + 0.022 * techRamp) * Math.min(1.12, Math.max(0.40, reposEff));
          autoDampA2 = 1.0 - 0.34 * techRamp;
          vacScaleA2 = 0.45;
          expPctA2 = 0;
        } else if (p.sesgoOrg === 'territorial_pi') {
          const frontW = [0.30, 0.26, 0.21, 0.13, 0.10, 0, 0, 0, 0][i] || 0;
          vacScheduleA2 = frontW;
          vacScaleA2 = 1.25;
          vegRateA2 = i < 4 ? 0.039 : 0.028;
          vacScaleA1 = 0.55;
          expPctA1 = 0.006;
          expPctA2 = i < 4 ? 0.015 : 0.005;
        }

        const vegA1Ine = ineActiveA1 * vegRateA1 * Math.min(1.0, reposEff);
        const vegA1Ext = otrosActiveA1 * vegRateA1 * Math.min(1.0, reposEff) * minMultA1;
        const vegA2Ine = ineActiveA2 * vegRateA2 * Math.min(1.0, reposEff) * autoDampA2;
        const vegA2Ext = otrosActiveA2 * vegRateA2 * Math.min(1.0, reposEff) * minMultA2 * autoDampA2;

        const vacA1IneAn = netVacA1Ine * p.absVacBase * vacMult * vacScheduleA1 * vacScaleA1;
        const vacA1ExtAn = vacA1IneAn * (cuotaOtrosA1 / (1 - cuotaOtrosA1)) * extVacMult;
        const vacA2IneAn = netVacA2Ine * p.absVacBase * vacMult * vacScheduleA2 * vacScaleA2;
        const vacA2ExtAn = vacA2IneAn * (cuotaOtrosA2 / (1 - cuotaOtrosA2)) * extVacMult;

        const expMult = reposEff >= 0.90 ? Math.min(1.15, (reposEff - 0.80) / 0.40) : 0;
        const expA1Ine = ineActiveA1 * expPctA1 * expMult;
        const expA1Ext = otrosActiveA1 * expPctA1 * expMult * minMultA1 + dataOfficeA1;
        const expA2Ine = ineActiveA2 * expPctA2 * expMult * autoDampA2;
        const expA2Ext = otrosActiveA2 * expPctA2 * expMult * minMultA2 * autoDampA2;

        const needIneA1 = (jubA1Ine + vegA1Ine) * reposEff + vacA1IneAn + expA1Ine + extraTechA1 * 0.55;
        const needExtA1 = Math.max(0, (jubA1Ext * minMultA1 + vegA1Ext) * reposEff + vacA1ExtAn + expA1Ext + extraTechA1 * 0.45);
        const tlA1Raw = Math.max(4, needIneA1 + needExtA1 - redeployA1);
        if (i < 5) {
          sumExtA1 += Math.max(0, needExtA1 - redeployA1 * 0.7);
          sumTotRawA1 += tlA1Raw;
        }

        const totA1 = Math.max(5, Math.round(tlA1Raw / Math.max(0.55, 1 - p.piShareA1 * 0.85)));
        const piA1 = Math.round(totA1 * p.piShareA1);

        const cascadaA2 = p.cascadaOn ? piA1 * cobPiA1 * (sb.A2_CDEE.cascada_desde_a1_pi_pct / 100) : 0;
        const needIneA2 = (jubA2Ine * autoDampA2 + vegA2Ine) * reposEff + cascadaA2 * Math.min(1.0, reposEff) + vacA2IneAn + expA2Ine;
        const needExtA2 = Math.max(0, (jubA2Ext * minMultA2 * autoDampA2 + vegA2Ext) * reposEff + vacA2ExtAn + expA2Ext);
        const tlA2Raw = Math.max(7, needIneA2 + needExtA2 - redeployA2);
        const totA2 = Math.max(9, Math.round(tlA2Raw / Math.max(0.65, 1 - p.piShareA2 * 0.85)));
        const piA2 = Math.round(totA2 * p.piShareA2);

        // C1 Estadística (98,3 % en INE): bajas propias C1 + reconversión de jubilaciones laborales M1->C1 + cascada C1->A2
        let m1ToC1Rate = 0.34;
        let autoDampC1 = 1.0;
        let vacScaleC1 = 1.0;
        let vacSchedC1 = i < 5 ? 0.20 : 0;
        if (p.arqMin === 'compactacion' && yr >= p.anioGiro) {
          // Casi inmune al recorte de otros ministerios (solo 1,7 % externo), ligero ajuste de reconversión M1
          m1ToC1Rate = 0.24;
          vacScaleC1 = 0.60;
        }
        if (p.sesgoOrg === 'ia_registros') {
          // Registros administrativos + IA automatizan encuestas de campo y frenan la reconversión M1->C1
          m1ToC1Rate = 0.08;
          autoDampC1 = 1.0 - 0.40 * techRamp;
          vacScaleC1 = 0.25;
        } else if (p.sesgoOrg === 'territorial_pi') {
          // Prioridad Delegaciones: mayor reconversión M1->C1 y absorción temprana de vacantes provinciales
          m1ToC1Rate = 0.50;
          vacScaleC1 = 1.25;
          vacSchedC1 = [0.30, 0.26, 0.20, 0.14, 0.10, 0, 0, 0, 0][i] || 0;
        }
        const jubC1An = totalJubC1 * peso * jubShock;
        const m1ConvAn = totalJubM1 * peso * jubShock * m1ToC1Rate;
        const vegC1An = c1Ocup * 0.025 * Math.min(1.0, reposEff) * autoDampC1;
        const cascadaC1 = p.cascadaOn ? piA2 * Math.max(0.18, cobPiA2 * 2.0) * 0.70 : 0;
        const vacC1An = netVacC1 * p.absVacBase * vacMult * vacSchedC1 * vacScaleC1;
        const tlC1Raw = Math.max(8, (jubC1An * autoDampC1 + m1ConvAn + vegC1An) * reposEff + cascadaC1 * Math.min(1.0, reposEff) + vacC1An);
        const totC1 = Math.max(10, Math.round(tlC1Raw / Math.max(0.72, 1 - piShareC1 * 0.80)));

        simA1[i].push(totA1);
        simA2[i].push(totA2);
        simC1[i].push(totC1);
        if (i < 5) {
          s5A1 += totA1;
          s5A2 += totA2;
          s5C1 += totC1;
        }
      }
      cum5A1.push(s5A1);
      cum5A2.push(s5A2);
      cum5C1.push(s5C1);
      simShareOtrosA1.push(sumTotRawA1 > 0 ? (sumExtA1 / sumTotRawA1) * 100 : 0);
    }

    cum5A1.sort((a, b) => a - b);
    cum5A2.sort((a, b) => a - b);
    cum5C1.sort((a, b) => a - b);
    simShareOtrosA1.sort((a, b) => a - b);
    const c5A1 = { p10: Math.round(quantile(cum5A1, 0.10)), p50: Math.round(quantile(cum5A1, 0.50)), p90: Math.round(quantile(cum5A1, 0.90)) };
    const c5A2 = { p10: Math.round(quantile(cum5A2, 0.10)), p50: Math.round(quantile(cum5A2, 0.50)), p90: Math.round(quantile(cum5A2, 0.90)) };
    const c5C1 = { p10: Math.round(quantile(cum5C1, 0.10)), p50: Math.round(quantile(cum5C1, 0.50)), p90: Math.round(quantile(cum5C1, 0.90)) };
    const otrosShareA1 = Math.round(quantile(simShareOtrosA1, 0.50));

    const proj = years.map((yr, i) => {
      const a1s = simA1[i].slice().sort((a, b) => a - b);
      const a2s = simA2[i].slice().sort((a, b) => a - b);
      const c1s = simC1[i].slice().sort((a, b) => a - b);
      const reps = simReposEff[i].slice().sort((a, b) => a - b);
      const a1p10 = Math.round(quantile(a1s, 0.10));
      const a1p50 = Math.round(quantile(a1s, 0.50));
      const a1p90 = Math.round(quantile(a1s, 0.90));
      const a2p10 = Math.round(quantile(a2s, 0.10));
      const a2p50 = Math.round(quantile(a2s, 0.50));
      const a2p90 = Math.round(quantile(a2s, 0.90));
      const c1p10 = Math.round(quantile(c1s, 0.10));
      const c1p50 = Math.round(quantile(c1s, 0.50));
      const c1p90 = Math.round(quantile(c1s, 0.90));
      const a1Pi = Math.round(a1p50 * p.piShareA1);
      const a2Pi = Math.round(a2p50 * p.piShareA2);
      const c1Pi = Math.round(c1p50 * piShareC1);
      const jub1 = Math.round(totalJubA1 * normWeights[i]);
      const casc = p.cascadaOn ? Math.round(a1Pi * cobPiA1 * (sb.A2_CDEE.cascada_desde_a1_pi_pct / 100)) : 0;
      const jub2 = Math.round(totalJubA2 * normWeights[i]) + casc;
      const jubC1 = Math.round(totalJubC1 * normWeights[i]);
      return {
        anio: yr, reposEffP50: Math.round(quantile(reps, 0.50)),
        a1p10, a1p50, a1p90, a1Tl: a1p50 - a1Pi, a1Pi,
        a2p10, a2p50, a2p90, a2Tl: a2p50 - a2Pi, a2Pi,
        c1p10, c1p50, c1p90, c1Tl: c1p50 - c1Pi, c1Pi,
        jub1, jub2, jubC1, casc,
      };
    });

    return { proj, c5A1, c5A2, c5C1, otrosShareA1 };
  }

  function runSimulator() {
    const curParams = {
      pibMean: Number(slPib.value),
      polMode: selPol.value,
      anioGiro: Number(selAnioGiro.value),
      ueMode: selUe.value,
      reposBase: Number(slRepos.value) / 100,
      edadJub: Number(slEdad.value),
      absVacBase: Number(slAbsVac.value) / 100,
      piShareA1: Number(slPiA1.value) / 100,
      piShareA2: Number(slPiA2.value) / 100,
      volLevel: Number(slVol.value),
      cascadaOn: chkCascada.checked,
      arqMin: (selArqMin && selArqMin.value) || 'estable',
      sesgoOrg: (selSesgoOrg && selSesgoOrg.value) || 'neutro',
    };

    const polNames = { continuidad: 'Continuidad', contencion: 'Contención', austeridad: 'Austeridad', mixto_incierto: 'Incierto' };
    const arqNames = { estable: 'Estable', compactacion: 'Recorte Min.', expansion_dato: 'Oficinas Dato', prioridad_ine: 'Prioridad INE' };
    const sesgoNames = { neutro: 'Neutro', ia_registros: 'IA + Registros', territorial_pi: 'Deleg. + PI' };

    document.getElementById('val-pib').textContent = (curParams.pibMean >= 0 ? '+' : '') + curParams.pibMean.toFixed(1).replace('.', ',') + ' %';
    document.getElementById('val-ciclo').textContent = polNames[curParams.polMode] || curParams.polMode;
    if (document.getElementById('val-arq-min')) document.getElementById('val-arq-min').textContent = arqNames[curParams.arqMin] || curParams.arqMin;
    if (document.getElementById('val-sesgo-org')) document.getElementById('val-sesgo-org').textContent = sesgoNames[curParams.sesgoOrg] || curParams.sesgoOrg;
    document.getElementById('val-anio-giro').textContent = String(curParams.anioGiro);
    document.getElementById('val-ue').textContent = { holgado: 'Holgado', senda: 'Senda UE', pde: 'Ajuste PDE' }[curParams.ueMode];
    document.getElementById('val-repos').textContent = slRepos.value + ' %';
    document.getElementById('val-edad').textContent = curParams.edadJub.toFixed(1).replace('.', ',') + ' años';
    document.getElementById('val-absvac').textContent = slAbsVac.value + ' %';
    document.getElementById('val-pi').textContent = `${slPiA1.value} % / ${slPiA2.value} %`;
    document.getElementById('val-vol').textContent = ['', 'Baja', 'Media', 'Alta'][curParams.volLevel];

    const stObj = STRUCT_SCENARIOS[activeStructKey] || STRUCT_SCENARIOS.relevo_plan;
    const subObj = FISCAL_SUBSCENARIOS[activeSubKey] || FISCAL_SUBSCENARIOS.central;

    const { proj, c5A1, c5A2, c5C1, otrosShareA1 } = computeSimulation(curParams);
    const compareOn = !!(chkCompareScen && chkCompareScen.checked);
    const overlaySims = {};
    if (compareOn) {
      Object.keys(STRUCT_SCENARIOS).forEach((sk) => {
        overlaySims[sk] = computeSimulation(buildPresetParams(sk, activeSubKey)).proj;
      });
    }

    const p5 = proj.slice(0, 5);
    const avg = (arr, fn) => Math.round(arr.reduce((s, r) => s + fn(r), 0) / arr.length);
    const histA1 = DATA.oep_vs_nombramientos.A1_CSEE.filter((x) => x.anio >= 2022);
    const histA2 = DATA.oep_vs_nombramientos.A2_CDEE.filter((x) => x.anio >= 2022);
    const histC1 = DATA.oep_vs_nombramientos.C1_EST.filter((x) => x.anio >= 2022);
    const histAvgA1 = avg(histA1, (r) => r.oep_total);
    const histAvgA2 = avg(histA2, (r) => r.oep_total);
    const histAvgC1 = avg(histC1, (r) => r.oep_total);
    const repAvg5 = avg(p5, (r) => r.reposEffP50);
    const scenTitle = isCustomSim ? 'Personalizado' : `${stObj.lbl} · Margen ${subObj.lbl}`;

    document.getElementById('sim-live-summary').innerHTML = `
      <strong>Escenario activo:</strong> ${esc(scenTitle)} ·
      Reposición efectiva media (2027–31): <strong>${repAvg5} %</strong> ·
      Cuota est. <strong>Otros Ministerios en A1: ~${otrosShareA1} %</strong> (INE ~${100 - otrosShareA1} %; C1 ~98 % en el INE).
    `;

    document.getElementById('kpi-sim').innerHTML = `
      <div class="kpi-card c-a1" data-ep="interp">
        <div class="kpi-top"><div class="kpi-label">A1 medio anual 2027–2031 (P50)</div>${epBadge('interp', 'Proyección')}</div>
        <div class="kpi-val">~${Math.round(c5A1.p50 / 5)} <span style="font-size:0.82rem;color:var(--ink-soft)">plazas/año</span></div>
        <div class="kpi-sub">P10–P90: <strong>[${Math.round(c5A1.p10 / 5)} – ${Math.round(c5A1.p90 / 5)}]</strong> · TL ~${Math.round((c5A1.p50 / 5) * (1 - curParams.piShareA1))} · Media 22–26: ${histAvgA1}</div>
      </div>
      <div class="kpi-card c-a2" data-ep="interp">
        <div class="kpi-top"><div class="kpi-label">A2 medio anual 2027–2031 (P50)</div>${epBadge('interp', 'Proyección')}</div>
        <div class="kpi-val">~${Math.round(c5A2.p50 / 5)} <span style="font-size:0.82rem;color:var(--ink-soft)">plazas/año</span></div>
        <div class="kpi-sub">P10–P90: <strong>[${Math.round(c5A2.p10 / 5)} – ${Math.round(c5A2.p90 / 5)}]</strong> · TL ~${Math.round((c5A2.p50 / 5) * (1 - curParams.piShareA2))} · Media 22–26: ${histAvgA2}</div>
      </div>
      <div class="kpi-card c-c1" data-ep="interp">
        <div class="kpi-top"><div class="kpi-label">C1 medio anual 2027–2031 (P50)</div>${epBadge('interp', 'Proyección')}</div>
        <div class="kpi-val">~${Math.round(c5C1.p50 / 5)} <span style="font-size:0.82rem;color:var(--ink-soft)">plazas/año</span></div>
        <div class="kpi-sub">P10–P90: <strong>[${Math.round(c5C1.p10 / 5)} – ${Math.round(c5C1.p90 / 5)}]</strong> · TL ~${Math.round((c5C1.p50 / 5) * 0.78)} · Media 22–26: ${histAvgC1}</div>
      </div>
      <div class="kpi-card c-alert" data-ep="interp">
        <div class="kpi-top"><div class="kpi-label">Jubilaciones est. 2027–2031 (5 años)</div>${epBadge('interp', 'Proyección')}</div>
        <div class="kpi-val" style="font-size:1.18rem">${fmt(p5.reduce((s, r) => s + r.jub1, 0))} A1 · ${fmt(p5.reduce((s, r) => s + r.jub2, 0))} A2 · ${fmt(p5.reduce((s, r) => s + r.jubC1, 0))} C1</div>
        <div class="kpi-sub">Bajas directas por edad (en C1 se añade la reconversión parcial de bajas laborales M1)</div>
      </div>
    `;

    function renderFanChart(domId, bodyKey, colorMain, p10Key, p50Key, p90Key) {
      const hist = DATA.oep_vs_nombramientos[bodyKey].filter((x) => x.anio >= 2014);
      const yrsAll = [...hist.map((x) => String(x.anio)), ...proj.map((x) => String(x.anio) + '*')];
      const nH = hist.length;
      const lastHistVal = hist[nH - 1].oep_total;

      const histBars = [...hist.map((x) => x.oep_total), ...proj.map(() => null)];
      const p10Series = [...Array(nH - 1).fill(null), lastHistVal, ...proj.map((x) => x[p10Key])];
      const bandSpread = [...Array(nH - 1).fill(null), 0, ...proj.map((x) => Math.max(0, x[p90Key] - x[p10Key]))];
      const p50Series = [...Array(nH - 1).fill(null), lastHistVal, ...proj.map((x) => x[p50Key])];
      const p90Line = [...Array(nH - 1).fill(null), lastHistVal, ...proj.map((x) => x[p90Key])];

      const activeLineName = isCustomSim ? 'Activo (P50)' : `${stObj.short} (P50)`;
      const legendNames = ['OEP Real (2014–26)', 'Banda P10–P90', activeLineName];
      const extraSeries = [];

      if (compareOn) {
        Object.keys(STRUCT_SCENARIOS).forEach((sk) => {
          if (!isCustomSim && sk === activeStructKey) return;
          const st = STRUCT_SCENARIOS[sk];
          const sName = st.short;
          legendNames.push(sName);
          extraSeries.push({
            name: sName,
            type: 'line',
            smooth: 0.2,
            symbol: 'circle',
            symbolSize: 4,
            lineStyle: { width: 1.8, type: 'dashed', color: st.color, opacity: 0.78 },
            itemStyle: { color: st.color },
            data: [...Array(nH - 1).fill(null), lastHistVal, ...overlaySims[sk].map((x) => x[p50Key])],
          });
        });
      }

      getChart(domId).setOption({
        tooltip: {
          trigger: 'axis',
          formatter: (params) => {
            const lbl = params[0].axisValue;
            if (!lbl.endsWith('*')) {
              const h = hist.find((x) => String(x.anio) === lbl);
              return `<strong>${lbl} (OEP Real BOE)</strong><br/>Total: <b>${h.oep_total}</b> (TL: ${h.oep_tl} · PI: ${h.oep_pi}${h.oep_estab ? ` · Estab.: ${h.oep_estab}` : ''})`;
            }
            const r = proj.find((x) => String(x.anio) + '*' === lbl);
            const tl = bodyKey === 'A1_CSEE' ? r.a1Tl : (bodyKey === 'A2_CDEE' ? r.a2Tl : r.c1Tl);
            const pi = bodyKey === 'A1_CSEE' ? r.a1Pi : (bodyKey === 'A2_CDEE' ? r.a2Pi : r.c1Pi);
            let html = `<strong>${r.anio} · ${esc(isCustomSim ? 'Personalizado' : stObj.short)} (${esc(subObj.lbl)})</strong><br/>
              P90 Favorable: <b>${r[p90Key]}</b> · <b>P50: ${r[p50Key]}</b> (TL ~${tl} · PI ~${pi}) · P10: <b>${r[p10Key]}</b>`;
            if (compareOn) {
              html += `<br/><span style="font-size:11px;color:#cbd5e1">Cruces P50 (${esc(subObj.lbl)}):</span>`;
              Object.keys(STRUCT_SCENARIOS).forEach((sk) => {
                const ov = overlaySims[sk].find((x) => x.anio === r.anio);
                if (ov) html += `<br/>• ${esc(STRUCT_SCENARIOS[sk].short)}: <b>${ov[p50Key]}</b>`;
              });
            }
            return html;
          },
        },
        legend: {
          bottom: 0,
          type: 'scroll',
          data: legendNames,
        },
        grid: { left: 16, right: 16, top: 48, bottom: 64, containLabel: true },
        xAxis: { type: 'category', data: yrsAll, axisLabel: { fontSize: 10, rotate: 38 } },
        yAxis: { type: 'value', name: 'Plazas OEP', nameTextStyle: { align: 'left' } },
        series: [
          {
            name: 'OEP Real (2014–26)', type: 'bar', itemStyle: { color: colorMain, opacity: 0.88 }, data: histBars,
            markLine: {
              silent: true,
              symbol: ['none', 'none'],
              lineStyle: { type: 'dashed', color: '#64748b', width: 1.5 },
              label: { formatter: 'Real | Proy.', fontSize: 10, color: '#475569', position: 'end', distance: 4, backgroundColor: 'rgba(255,255,255,0.92)', padding: [2, 4], borderRadius: 3 },
              data: [{ xAxis: '2026' }],
            },
          },
          { name: '_p10_base', type: 'line', stack: 'fan', symbol: 'none', lineStyle: { width: 1, type: 'dotted', color: '#dc2626' }, areaStyle: { color: 'transparent' }, data: p10Series },
          { name: 'Banda P10–P90', type: 'line', stack: 'fan', symbol: 'none', lineStyle: { width: 0 }, itemStyle: { color: colorMain }, areaStyle: { color: colorMain, opacity: 0.20 }, data: bandSpread },
          { name: '_p90_top', type: 'line', symbol: 'none', lineStyle: { width: 1, type: 'dotted', color: colorMain }, data: p90Line },
          { name: activeLineName, type: 'line', smooth: 0.25, symbolSize: 6, lineStyle: { width: 3.2, color: isCustomSim ? COLORS.DARK : stObj.color }, itemStyle: { color: isCustomSim ? COLORS.DARK : stObj.color }, z: 5, data: p50Series },
          ...extraSeries,
        ],
      }, true);
    }

    renderFanChart('chart-sim-a1', 'A1_CSEE', COLORS.A1, 'a1p10', 'a1p50', 'a1p90');
    renderFanChart('chart-sim-a2', 'A2_CDEE', COLORS.A2, 'a2p10', 'a2p50', 'a2p90');
    renderFanChart('chart-sim-c1', 'C1_EST', COLORS.C1, 'c1p10', 'c1p50', 'c1p90');

    const sum5 = (fn) => p5.reduce((s, r) => s + fn(r), 0);
    document.querySelector('#tbl-sim tbody').innerHTML = proj.map((r) => `
      <tr>
        <td><strong>${r.anio}</strong></td>
        <td class="num"><span class="badge-inline ${r.reposEffP50 < 85 ? 'badge-red' : r.reposEffP50 < 105 ? 'badge-amber' : 'badge-green'}">${r.reposEffP50} %</span></td>
        <td class="num" style="color:var(--a1);font-weight:700">${r.a1p50} <span style="font-weight:400;color:var(--ink-soft);font-size:11px">(${r.a1Tl}+${r.a1Pi})</span></td>
        <td class="num">[${r.a1p10} – ${r.a1p90}]</td>
        <td class="num" style="color:var(--a2);font-weight:700">${r.a2p50} <span style="font-weight:400;color:var(--ink-soft);font-size:11px">(${r.a2Tl}+${r.a2Pi})</span></td>
        <td class="num">[${r.a2p10} – ${r.a2p90}]</td>
        <td class="num" style="color:var(--c1);font-weight:700">${r.c1p50} <span style="font-weight:400;color:var(--ink-soft);font-size:11px">(${r.c1Tl}+${r.c1Pi})</span></td>
        <td class="num">[${r.c1p10} – ${r.c1p90}]</td>
        <td class="num">${r.jub1} / ${r.jub2} / ${r.jubC1}</td>
      </tr>
    `).join('') + `
      <tr class="summary-row">
        <td>Acumulado 5 años (2027–31)*</td>
        <td class="num">${repAvg5} % (media)</td>
        <td class="num" style="color:var(--a1)">${fmt(c5A1.p50)} (~${Math.round(c5A1.p50 / 5)}/año)</td>
        <td class="num">[${fmt(c5A1.p10)} – ${fmt(c5A1.p90)}]</td>
        <td class="num" style="color:var(--a2)">${fmt(c5A2.p50)} (~${Math.round(c5A2.p50 / 5)}/año)</td>
        <td class="num">[${fmt(c5A2.p10)} – ${fmt(c5A2.p90)}]</td>
        <td class="num" style="color:var(--c1)">${fmt(c5C1.p50)} (~${Math.round(c5C1.p50 / 5)}/año)</td>
        <td class="num">[${fmt(c5C1.p10)} – ${fmt(c5C1.p90)}]</td>
        <td class="num">${fmt(sum5((r) => r.jub1))} / ${fmt(sum5((r) => r.jub2))} / ${fmt(sum5((r) => r.jubC1))}</td>
      </tr>
    `;

    applyEpFilter();
  }

  [slPib, selPol, selArqMin, selSesgoOrg, selAnioGiro, selUe, slRepos, slEdad, slAbsVac, slPiA1, slPiA2, slVol, chkCascada].filter(Boolean).forEach((el) => {
    const onManual = () => {
      document.querySelectorAll('.scen-btn, .subscen-btn').forEach((x) => x.classList.remove('active'));
      isCustomSim = true;
      runSimulator();
    };
    el.addEventListener('input', onManual);
    el.addEventListener('change', onManual);
  });

  if (chkCompareScen) {
    chkCompareScen.addEventListener('change', () => runSimulator());
  }

  document.querySelectorAll('.scen-btn').forEach((b) => {
    b.addEventListener('click', () => {
      if (!STRUCT_SCENARIOS[b.dataset.scen]) return;
      activeStructKey = b.dataset.scen;
      isCustomSim = false;
      document.querySelectorAll('.scen-btn').forEach((x) => x.classList.toggle('active', x.dataset.scen === activeStructKey));
      document.querySelectorAll('.subscen-btn').forEach((x) => x.classList.toggle('active', x.dataset.sub === activeSubKey));
      applyPresetToControls(activeStructKey, activeSubKey);
      runSimulator();
    });
  });

  document.querySelectorAll('.subscen-btn').forEach((b) => {
    b.addEventListener('click', () => {
      if (!FISCAL_SUBSCENARIOS[b.dataset.sub]) return;
      activeSubKey = b.dataset.sub;
      isCustomSim = false;
      document.querySelectorAll('.scen-btn').forEach((x) => x.classList.toggle('active', x.dataset.scen === activeStructKey));
      document.querySelectorAll('.subscen-btn').forEach((x) => x.classList.toggle('active', x.dataset.sub === activeSubKey));
      applyPresetToControls(activeStructKey, activeSubKey);
      runSimulator();
    });
  });

  applyPresetToControls(activeStructKey, activeSubKey);
  runSimulator();

  // ==================== TAB 5: METODOLOGÍA Y FUENTES ====================
  (function renderAudit() {
    const rectificaciones = [
      [
        'Comparativa INE vs. AGE en la misma fecha',
        'El Estudio de Envejecimiento AGE 2025 daba 57,16 % ≥50 años (1 año anterior a los microdatos INE Ene-2026).',
        `Cruce en la MISMA FECHA (BEPSAP Ene 2026): la AGE ya bajó a ${pct(age26Row.age.pct_ge50)} ≥50 y ${pct(age26Row.age.pct_ge60)} ≥60.`,
        `Muestra la brecha real del INE: +${age26Row.brecha_ge50_pp.toFixed(1).replace('.', ',')} pp en ≥50 y +${age26Row.brecha_ge60_pp.toFixed(1).replace('.', ',')} pp en ≥60.`,
      ],
      [
        'Alineación temporal BEPSAP Ene-26 vs. RPT Oct-26',
        'Entre ene y oct 2026 tomaron posesión en el INE 72 A1, 58 A2, 75 C1 y 301 funcionarizados CRJ (+90 C1 en nov-26; totales BOE AGE: 98 A1, 108 A2 y 76+91 C1).',
        'Separación explícita de fechas en cada KPI + descuento de ingresos jóvenes de 2026 en la proyección de jubilaciones.',
        'Evita mezclar efectivos INE con totales AGE y evita aplicar tasas de jubilación a recién ingresados.',
      ],
      [
        'Separación Carrera vs. Prácticas (BEPSAP 2024)',
        'Sumar todos los subtipos en enero 2024 incluía 90 A1 y 217 A2 en prácticas, creando una falsa caída en 2025.',
        'Serie limpia de funcionarios de carrera: A1 crece 233 → 266 → 310 (389 RPT oct-26); A2 397 → 529 → 508.',
        'Permite leer la tendencia real de cada cuerpo sin distorsiones puntuales.',
      ],
      [
        'Reconciliación RPT A2 puro vs. BEPSAP A2',
        'En enero 2026 había 391 puestos A2 puros ocupados en RPT frente a 508 personas A2 activas en BEPSAP (diferencia de 117).',
        '~117 funcionarios A2 ocupaban puestos dobles A1A2 y A2C1 (en oct-2026: 422 A2 puros, 196 A1A2 y 149 A2C1 ocupados).',
        'Evita subestimar el tamaño real del cuerpo A2 y visibiliza su carrera horizontal en A1A2.',
      ],
      [
        'Retribuciones 2010–2026 (A1, A2, C1) y preferencia Top-15 TL',
        'La productividad individual no es pública y mezclar Promoción Interna en Top-15 distorsionaba la preferencia inicial.',
        'Anclaje a tablas Hacienda + CE BOE 2019–2026 (retropolación 2010–18) y cálculo de Top-15 exclusivamente sobre Turno Libre puro.',
        'Mide sin sesgos el poder adquisitivo real vs. IPC/IPV y la preferencia revelada real al elegir primer destino.',
      ],
      [
        'Limpieza BOE y RPT de origen',
        'Plazas desiertas en concursos, 2 destinos Madrid sin provincia en 2019 y corte RPT PF dic-2024 incompleto en Transparencia.',
        '1.991 nombramientos BOE (2012–26), 230 adjudicaciones de concurso (+54 desiertas excluidas) y exclusión del corte PF dic-2024.',
        'Garantiza series temporales limpias y saldos provinciales 100 % trazables.',
      ],
    ];

    document.querySelector('#tbl-rectificaciones tbody').innerHTML = rectificaciones.map(([c, oldV, newV, imp]) => `
      <tr>
        <td><strong>${c}</strong></td>
        <td style="color:#991b1b">${oldV}</td>
        <td style="color:#065f46"><strong>${newV}</strong></td>
        <td>${imp}</td>
      </tr>
    `).join('');

    const rptRows = [
      ...DATA.auditoria.rpt_pf_archivos.map((x) => ({ tipo: 'Funcionarios (PF)', ...x })),
      ...DATA.auditoria.rpt_pl_archivos.map((x) => ({ tipo: 'Laborales (PL)', ...x })),
    ].sort((a, b) => b.vigencia.localeCompare(a.vigencia));

    document.querySelector('#tbl-audit-rpt tbody').innerHTML = rptRows.map((x) => `
      <tr>
        <td><span class="badge-inline ${x.tipo.includes('PF') ? 'badge-blue' : 'badge-violet'}">${esc(x.tipo)}</span></td>
        <td><strong>${esc(x.vigencia)}</strong></td>
        <td style="font-size:0.78rem">Transparencia AGE — Tabla Conjunta ${x.tipo.includes('PF') ? 'PF' : 'PL'} (${esc(x.vigencia)})</td>
        <td class="num">${fmt(x.dotados)}</td>
        <td class="num">${fmt(x.vacantes)}</td>
      </tr>
    `).join('');

    document.querySelector('#tbl-audit-bepsap tbody').innerHTML = DATA.demografia.efectivos_subgrupo_ine.map((x) => `
      <tr>
        <td><strong>Ene ${esc(x.anio)}</strong></td>
        <td class="num">${fmt(x.A1)}${x.A1_practicas ? ` <span style="color:var(--ink-soft)">(+${fmt(x.A1_practicas)})</span>` : ''}</td>
        <td class="num">${fmt(x.A2)}${x.A2_practicas ? ` <span style="color:var(--ink-soft)">(+${fmt(x.A2_practicas)})</span>` : ''}</td>
        <td class="num">${fmt(x.C1)}</td>
        <td class="num">${fmt(x.M1)}${x.M1_temporal ? ` <span style="color:var(--ink-soft)">(+${fmt(x.M1_temporal)})</span>` : ''}</td>
        <td class="num"><strong>${fmt(x.total)}</strong></td>
      </tr>
    `).join('');

    const boeDocs = DATA.auditoria.boe_documentos;
    function renderBoeAudit(q = '') {
      const ql = q.trim().toLowerCase();
      const filtered = boeDocs.filter((d) =>
        !ql || d.boe_id.toLowerCase().includes(ql) || d.cuerpo.toLowerCase().includes(ql) || d.titulo.toLowerCase().includes(ql) || d.tipo.toLowerCase().includes(ql)
      );
      const boeCnt = document.getElementById('boe-table-count');
      if (boeCnt) boeCnt.textContent = `${filtered.length} de ${boeDocs.length} documentos`;
      document.querySelector('#tbl-audit-boe tbody').innerHTML = filtered.map((d) => `
        <tr>
          <td style="white-space:nowrap"><a class="link-boe" href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener noreferrer">${esc(d.boe_id)}</a></td>
          <td style="white-space:nowrap">${esc(d.fecha)}</td>
          <td style="white-space:nowrap"><span class="badge-inline badge-blue">${esc(d.cuerpo)}</span></td>
          <td style="white-space:nowrap">${esc(d.tipo)}</td>
          <td class="num">${d.registros ? fmt(d.registros) : '—'}</td>
          <td style="min-width:220px;max-width:340px"><div title="${esc(d.titulo)}" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.35">${esc(d.titulo)}</div></td>
        </tr>
      `).join('');
    }
    renderBoeAudit();
    document.getElementById('audit-search').addEventListener('input', (e) => renderBoeAudit(e.target.value));
  })();
})();
