import logo from '../vendor/logo';
import font from '../vendor/font';

/** Root class: every selector is scoped under it so the SharePoint page is untouched. */
const R = 'sco-imp';

const CSS = `
@font-face{font-family:"Corporatus";src:url("data:font/otf;base64,${font}") format("opentype");font-display:swap}
.${R}{color-scheme:light dark;--or:#FF6B00;--orp:#E85F00;--bg:light-dark(#ECF2ED,#151718);--panel:light-dark(#FAFCFA,#1F2123);--ink:light-dark(#1F2123,#F1F3F1);--mut:light-dark(#53575A,#A9AEB1);--line:light-dark(rgba(83,87,90,.2),rgba(220,225,228,.14));--field:light-dark(#fff,#151718);--c1:light-dark(#1F2123,#F1F3F1);--c2:light-dark(#53575A,#A9AEB1);--c3:light-dark(#9ea3a6,#5f6467);--c4:#ffb27a;--bad:light-dark(#c4122f,#ff6b81);--display:"Corporatus","Michroma",sans-serif;
  container-type:inline-size;background:var(--bg);color:var(--ink);font:16px/1.5 "Nunito Sans","Segoe UI",system-ui,sans-serif;border-radius:12px;overflow:hidden}
.${R}[data-mode=light]{color-scheme:light}.${R}[data-mode=dark]{color-scheme:dark}
.${R} *{box-sizing:border-box;min-width:0}
.${R} [hidden],.${R} .hide{display:none!important}
.${R} h1,.${R} h2{line-height:1.1;margin:0;font-weight:800;color:var(--ink)}
.${R} .top{background:#FAFCFA;border-bottom:3px solid var(--or);padding:18px 20px}
.${R} .brand{display:flex;flex-wrap:wrap;align-items:center;gap:12px 20px}
.${R} .brand img{height:42px;width:auto;max-width:60%}
.${R} .top h1{color:#1F2123;font-family:var(--display);font-weight:400;font-size:clamp(18px,2.4vw,26px);flex:1 1 300px}
.${R} .top p{margin:0;flex-basis:100%;font-size:14px;color:#53575A}
.${R} .units{display:flex;border:1px solid rgba(83,87,90,.3);border-radius:99px;overflow:hidden}
.${R} .units button{border:0;background:transparent;color:#53575A;font:800 14px "Nunito Sans","Segoe UI",sans-serif;padding:8px 14px;min-height:40px;cursor:pointer;margin:0}
.${R} .units button[aria-pressed=true]{background:#1F2123;color:#fff}
.${R} :focus-visible{outline:3px solid var(--or);outline-offset:2px}
.${R} main{padding:20px}
.${R} .grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:20px;align-items:start}
@container (max-width:860px){.${R} .grid{grid-template-columns:minmax(0,1fr)}}
.${R} .card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:18px}
.${R} .card+.card{margin-top:16px}
.${R} .card h2{font-size:18px;margin-bottom:12px}
.${R} .row{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
.${R} label{display:flex;flex-direction:column;justify-content:flex-end;gap:4px;font-size:14px;color:var(--mut);margin:0}
.${R} .lt{display:flex;align-items:center;gap:6px}
.${R} input{width:100%;font:16px "Nunito Sans","Segoe UI",sans-serif;color:var(--ink);background:var(--field);border:1px solid var(--line);border-radius:8px;padding:9px 10px;min-height:44px;height:auto;margin:0;box-shadow:none}
.${R} input[type=number]{-moz-appearance:textfield;appearance:textfield}.${R} input::-webkit-outer-spin-button,.${R} input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
.${R} .unit{position:relative;display:block}.${R} .unit input{padding-right:52px}.${R} .unit span{position:absolute;right:10px;bottom:12px;font-size:13px;color:var(--mut);pointer-events:none}
.${R} .tip{position:relative;flex:none;width:22px;height:22px;border-radius:50%;border:1.5px solid var(--mut);background:transparent;color:var(--mut);font:800 12px/1 "Nunito Sans","Segoe UI",sans-serif;cursor:help;padding:0;display:inline-grid;place-items:center;min-height:0}
.${R} .tip::before{content:"";position:absolute;inset:-11px}
.${R} .tip:hover,.${R} .tip:focus-visible,.${R} .tip.open{border-color:var(--or);color:var(--or)}
.${R}-pop{position:fixed;z-index:100000;max-width:min(320px,calc(100vw - 24px));background:#1F2123;color:#F1F3F1;font:14px/1.45 "Nunito Sans","Segoe UI",sans-serif;padding:10px 12px;border-radius:8px;border-top:3px solid #FF6B00;box-shadow:0 8px 24px rgba(0,0,0,.25);pointer-events:none;white-space:pre-line}
.${R}-pop[hidden]{display:none}
.${R} .seg{display:flex;border:1px solid var(--line);border-radius:99px;padding:3px;gap:3px;background:var(--field);margin-bottom:12px}
.${R} .seg button{flex:1;min-height:40px;border:0;border-radius:99px;background:transparent;color:var(--mut);font:800 14px "Nunito Sans","Segoe UI",sans-serif;cursor:pointer}
.${R} .seg button[aria-pressed=true]{background:var(--ink);color:var(--panel)}
.${R} .big{font:400 clamp(40px,6.4vw,64px)/1 var(--display);color:var(--or);white-space:nowrap;margin:8px 0 6px}
.${R} .big.neg{color:var(--bad)}
.${R} .k{font-size:14px;color:var(--mut);font-weight:600}
.${R} .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(9em,1fr));gap:10px;margin-top:14px}
.${R} .kpi{border-top:2px solid var(--line);padding-top:6px}
.${R} .kpi b{display:block;font-size:22px;font-weight:800;white-space:nowrap}
.${R} .kpi span{font-size:13px;color:var(--mut)}
.${R} .bar{display:flex;height:30px;border-radius:8px;overflow:hidden;margin:18px 0 8px;background:var(--line)}
.${R} .bar div{height:100%;transition:width .25s}
@media(prefers-reduced-motion:reduce){.${R} .bar div{transition:none}}
.${R} .keys{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:13px;color:var(--mut)}
.${R} .keys i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.${R} .scroll{overflow-x:auto}
.${R} table{width:100%;border-collapse:collapse;font-size:14px}
.${R} td,.${R} th{padding:8px;border-bottom:1px solid var(--line);text-align:right;font-variant-numeric:tabular-nums}
.${R} td:first-child,.${R} th:first-child{text-align:left}
.${R} th{font-size:13px;color:var(--mut);font-weight:800}
.${R} tr.tot td{font-weight:800;border-bottom:2px solid var(--ink)}
.${R} tr.tot:last-of-type td{color:var(--or)}
.${R} .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
.${R} .b{font:800 15px "Nunito Sans","Segoe UI",sans-serif;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--ink);padding:10px 16px;min-height:44px;cursor:pointer}
.${R} .b:hover{border-color:var(--ink)}
.${R} .b.p{background:var(--or);border-color:var(--or);color:#1F2123}
.${R} .b.p:hover{background:var(--orp)}
.${R} .note{font-size:13px;color:var(--mut);margin:8px 0 0}
.${R} .warn{color:var(--bad);font-size:14px;font-weight:800;margin-top:8px}
.${R} .formula{font-size:13px;color:var(--mut);background:var(--bg);border-radius:8px;padding:10px 12px;margin-top:14px}
.${R} .formula summary{color:var(--ink);cursor:pointer;font-weight:800}
`;

const TIP_SOURCES = 'Origen de cada campo en Costeo 2026:\n' +
  '\u2022 Costo proveedor: COSTEO-INT col. O, o Costos productos col. F (J/K/L: costo mar\u00edtimo puesto en Ensenada / Long Beach / Manzanillo).\n' +
  '\u2022 Cantidad a costear: COSTEO-INT col. H.\n' +
  '\u2022 Cantidad por contenedor: Costos productos col. H.\n' +
  '\u2022 IGI: COSTEO-INT col. T (%); el monto es la col. BC.\n' +
  '\u2022 Flete: COSTEO-INT col. V + W + X.\n' +
  '\u2022 Incrementables: COSTEO-INT col. U + BA a BI sin IGI. La col. Y es el total con flete e IGI.\n' +
  '\u2022 Precio / margen: COSTEO-INT col. AC / AB; desde margen, col. AK.';

interface IField { k: string; label: string; tip: string; unit?: string; type?: string; value: string; hide?: boolean }

const F = (f: IField): string =>
  `<label${f.hide ? ' class="hide"' : ''} data-l="${f.k}"><span class="lt">${f.label}<button type="button" class="tip" data-tip="${f.tip}">i</button></span>` +
  (f.unit
    ? `<span class="unit"><input data-k="${f.k}" type="number" inputmode="decimal" step="any" value="${f.value}"><span>${f.unit}</span></span>`
    : `<input data-k="${f.k}" type="${f.type || 'number'}" ${f.type === 'text' ? '' : 'inputmode="decimal" step="any"'} value="${f.value}">`) +
  '</label>';

const HTML = `
<header class="top"><div class="brand">
<img src="data:image/webp;base64,${logo}" alt="SmartCo Packaging" width="553" height="140">
<h1>Calculadora de margen importaci\u00f3n</h1>
<div class="units" role="group" aria-label="Tema"><button type="button" data-th="light" aria-pressed="false">Claro</button><button type="button" data-th="dark" aria-pressed="false">Oscuro</button></div>
<p>Costo puesto con IGI, flete e incrementables por contenedor, y el margen o precio de venta resultante. Basada en la hoja COSTEO-INT de Costeo 2026.</p>
</div></header>
<main><div class="grid">
<form autocomplete="off">
<section class="card"><h2>Producto</h2><div class="row">
${F({ k: 'desc', label: 'Descripci\u00f3n / No. parte', type: 'text', value: '', tip: 'Texto libre para identificar el costeo, por ejemplo el n\u00famero de parte y la descripci\u00f3n de BD-ITEMS. Solo aparece en el resumen copiado; no afecta el c\u00e1lculo.' })}
${F({ k: 'cost', label: 'Costo proveedor', unit: 'USD/u', value: '', tip: 'Precio unitario que cobra el proveedor, en USD por pieza, seg\u00fan el Incoterm de su cotizaci\u00f3n (COSTEO-INT col. O). Si el producto ya est\u00e1 en Costos productos, usa la col. F.' })}
</div></section>
<section class="card"><h2>Cantidades</h2><div class="row">
${F({ k: 'qty', label: 'Cantidad a costear', value: '', tip: 'Piezas totales del pedido que se van a cotizar (COSTEO-INT col. H, Cantidad para cotizar). Puede ser distinta a la cantidad que pide el cliente en el CRM.' })}
${F({ k: 'perc', label: 'Cantidad por contenedor', value: '', tip: 'Piezas que caben en un contenedor o cami\u00f3n completo de este producto (Costos productos col. H). Con este dato se calcula cu\u00e1ntos contenedores se pagan; el \u00faltimo se cobra completo aunque vaya parcial.' })}
</div><p class="note" data-o="contN"></p></section>
<section class="card"><h2>Costos de importaci\u00f3n</h2><div class="row">
${F({ k: 'igi', label: 'IGI', unit: '%', value: '', tip: 'Arancel de importaci\u00f3n (Impuesto General de Importaci\u00f3n) en porcentaje, seg\u00fan la fracci\u00f3n arancelaria del producto (COSTEO-INT col. T). Se aplica sobre cantidad \u00d7 costo proveedor. Captura 0 si el producto entra libre de arancel o con certificado de origen.' })}
${F({ k: 'flete', label: 'Flete por contenedor', unit: 'USD', value: '', tip: 'Suma de fletes en USD por cada contenedor: internacional (barco o avi\u00f3n), puerto a bodega y bodega a cliente (COSTEO-INT col. V + W + X). Si el Incoterm es CIF, el internacional normalmente es 0.' })}
${F({ k: 'inc', label: 'Incrementables por contenedor', unit: 'USD', value: '', tip: 'Gastos de importaci\u00f3n en USD por contenedor, sin IGI ni flete: agente aduanal (servicios, gastos generales y honorarios), DTA, PRB, CNT, descarga manual, broker de Long Beach y costos extras (COSTEO-INT col. U + BA a BI). Referencia: unos 1,700 USD en Ensenada o Manzanillo a granel; Long Beach suma 2,800 USD de broker.' })}
</div></section>
<section class="card"><h2>Precio</h2>
<div class="seg" role="group" aria-label="Modo de c\u00e1lculo">
<button type="button" data-m="price" aria-pressed="true">Tengo el precio \u2192 margen</button>
<button type="button" data-m="margin" aria-pressed="false">Tengo el margen \u2192 precio</button>
</div><div class="row">
${F({ k: 'price', label: 'Precio unitario de venta', unit: 'USD/u', value: '', tip: 'Precio por pieza en USD que se le va a cotizar al cliente (COSTEO-INT col. AC). La calculadora devuelve el margen que deja.' })}
${F({ k: 'margin', label: 'Margen deseado', unit: '%', value: '25', hide: true, tip: 'Margen sobre precio de venta que se quiere obtener, en porcentaje (COSTEO-INT col. AJ). La calculadora devuelve el precio: costo \u00f7 (1 \u2212 margen).' })}
${F({ k: 'target', label: 'Precio target cliente', unit: 'USD/u', value: '', tip: 'Opcional. Precio por pieza que el cliente espera o tiene hoy (COSTEO-INT col. J). Si lo capturas, se muestra el margen que dejar\u00eda ese precio.' })}
</div></section>
</form>
<section aria-live="polite">
<div class="card">
<div class="k" data-o="kLabel">Margen</div>
<div class="big" data-o="big">\u2013</div>
<div class="k" data-o="kSub">\u2013</div>
<div class="kpis">
<div class="kpi"><b data-o="cu">\u2013</b><span>Costo unitario puesto</span></div>
<div class="kpi"><b data-o="other">\u2013</b><span data-o="otherL">Precio de venta</span></div>
<div class="kpi"><b data-o="nc">\u2013</b><span>Contenedores</span></div>
</div>
<div class="warn" data-o="warn"></div>
<div class="bar" data-o="bar" aria-label="Composici\u00f3n del precio unitario"></div>
<div class="keys" data-o="keys"></div>
</div>
<div class="card">
<h2 class="lt">Desglose<button type="button" class="tip" data-tip="${TIP_SOURCES}">i</button></h2>
<div class="scroll"><table>
<thead><tr><th>Concepto</th><th>Total USD</th><th>USD/u</th></tr></thead>
<tbody data-o="tb"></tbody>
</table></div>
<div class="acts">
<button type="button" class="b p" data-a="copy">Copiar resumen</button>
<button type="button" class="b" data-a="reset">Limpiar</button>
</div>
<details class="formula"><summary>F\u00f3rmulas</summary>Contenedores = cantidad \u00f7 cantidad por contenedor, redondeado hacia arriba. Costo unitario = (cantidad \u00d7 costo + IGI + contenedores \u00d7 (flete + incrementables)) \u00f7 cantidad. Margen = (precio \u2212 costo) \u00f7 precio. Precio desde margen = costo \u00f7 (1 \u2212 margen).</details>
</div>
</section>
</div></main>`;

const FIELDS = ['desc', 'cost', 'qty', 'perc', 'igi', 'flete', 'inc', 'price', 'margin', 'target'];
const STORE = 'sco-imp-v1';

const fmt = (v: number, d = 2): string => isFinite(v) ? v.toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d }) : '\u2013';
const u = (v: number): string => isFinite(v) ? (Math.abs(v) < 1 ? v.toFixed(4) : fmt(v, 3)) : '\u2013';
const pct = (v: number): string => isFinite(v) ? (v * 100).toFixed(1) + '%' : '\u2013';

function ensureStyles(): void {
  if (!document.getElementById(R + '-css')) {
    const st = document.createElement('style');
    st.id = R + '-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  if (!document.getElementById(R + '-font')) {
    const l = document.createElement('link');
    l.id = R + '-font';
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Michroma&family=Nunito+Sans:opsz,wght@6..12,400;6..12,600;6..12,800&display=swap';
    document.head.appendChild(l);
  }
}

export type Theme = 'auto' | 'light' | 'dark';
export interface ICalcOptions { theme?: Theme }
const THEME_KEY = 'sco-imp-theme';

export function mountCalculator(host: HTMLElement, opts: ICalcOptions = {}): { dispose: () => void; setDefaultTheme: (t: Theme) => void } {
  ensureStyles();
  const root = document.createElement('div');
  root.className = R;
  root.innerHTML = HTML;
  host.appendChild(root);
  const pop = document.createElement('div');
  pop.className = R + '-pop';
  pop.setAttribute('role', 'tooltip');
  pop.hidden = true;
  document.body.appendChild(pop);

  // Theme: the user's choice (stored) wins over the page default set in the web part pane; 'auto' follows the system.
  let defTheme: Theme = opts.theme || 'auto';
  const stored = (): Theme | null => { try { const t = localStorage.getItem(THEME_KEY); return t === 'light' || t === 'dark' ? t : null; } catch { return null; } };
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : undefined;
  const applyTheme = (): void => {
    const th = stored() || defTheme;
    if (th === 'auto') root.removeAttribute('data-mode'); else root.setAttribute('data-mode', th);
    const eff = th === 'auto' ? (mq && mq.matches ? 'dark' : 'light') : th;
    root.querySelectorAll('[data-th]').forEach(b => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.th === eff)));
  };
  root.querySelectorAll('[data-th]').forEach(b => b.addEventListener('click', () => {
    try { localStorage.setItem(THEME_KEY, (b as HTMLElement).dataset.th || 'light'); } catch { /* sin almacenamiento */ }
    applyTheme();
  }));
  const onScheme = (): void => applyTheme();
  if (mq && mq.addEventListener) mq.addEventListener('change', onScheme);
  applyTheme();

  const inp = (k: string): HTMLInputElement => root.querySelector(`[data-k="${k}"]`) as HTMLInputElement;
  const out = (k: string): HTMLElement => root.querySelector(`[data-o="${k}"]`) as HTMLElement;
  const n = (k: string): number => { const v = parseFloat(inp(k).value); return isFinite(v) ? v : 0; };
  let mode: 'price' | 'margin' = 'price';
  let summary = '';

  // restore last inputs for this user
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null') as { v?: Record<string, string>; m?: string } | null;
    if (saved && saved.v) FIELDS.forEach(k => { if (typeof saved.v![k] === 'string') inp(k).value = saved.v![k]; });
    if (saved && (saved.m === 'price' || saved.m === 'margin')) mode = saved.m;
  } catch { /* sin almacenamiento */ }

  const save = (): void => {
    try {
      const v: Record<string, string> = {};
      FIELDS.forEach(k => { v[k] = inp(k).value; });
      localStorage.setItem(STORE, JSON.stringify({ v, m: mode }));
    } catch { /* sin almacenamiento */ }
  };

  const calc = (): void => {
    root.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.m === mode)));
    (root.querySelector('[data-l="price"]') as HTMLElement).classList.toggle('hide', mode !== 'price');
    (root.querySelector('[data-l="margin"]') as HTMLElement).classList.toggle('hide', mode !== 'margin');

    const q = n('qty'), pc = n('perc'), c = n('cost');
    const nc = q > 0 && pc > 0 ? Math.ceil(q / pc) : 0;
    const fill = nc ? Math.round((q / pc - (nc - 1)) * 100) : 0;
    out('contN').textContent = nc ? `${nc} contenedor${nc > 1 ? 'es' : ''}` + (fill < 100 ? ` (el \u00faltimo al ${fill}%)` : '') : '';
    out('nc').textContent = nc ? String(nc) : '\u2013';
    const mat = q * c, igi = mat * n('igi') / 100, fr = n('flete') * nc, ix = n('inc') * nc;
    const tinc = igi + fr + ix;
    const cu = q > 0 ? (tinc + mat) / q : NaN;
    const isP = mode === 'price';
    let price: number, margin: number;
    if (isP) { price = n('price'); margin = price > 0 ? (price - cu) / price : NaN; }
    else { margin = n('margin') / 100; price = margin < 1 ? cu / (1 - margin) : NaN; }

    out('kLabel').textContent = isP ? 'Margen' : 'Precio de venta';
    out('big').textContent = isP ? pct(margin) : (isFinite(price) ? '$' + u(price) : '\u2013');
    out('big').classList.toggle('neg', isP && margin < 0);
    const profit = (price - cu) * q;
    out('kSub').textContent = isFinite(profit) ? 'Utilidad del pedido: $' + fmt(profit) + ' USD' : 'Captura cantidad, costo y precio para ver el resultado.';
    out('cu').textContent = isFinite(cu) ? '$' + u(cu) : '\u2013';
    out('otherL').textContent = isP ? 'Precio de venta' : 'Margen';
    out('other').textContent = isP ? (isFinite(price) && price > 0 ? '$' + u(price) : '\u2013') : pct(margin);

    const t = n('target'); let w = '';
    if (inp('qty').value && q <= 0) w = 'Captura una cantidad mayor a cero.';
    else if (q > 0 && pc <= 0) w = 'Captura la cantidad por contenedor.';
    else if (isP && price > 0 && margin < 0) w = 'El precio no cubre el costo puesto.';
    if (t > 0 && isFinite(cu)) w += (w ? ' ' : '') + 'Al precio target ($' + u(t) + ') el margen ser\u00eda ' + pct((t - cu) / t) + '.';
    out('warn').textContent = w;

    const per = (v: number): number => q > 0 ? v / q : 0;
    const segs: [string, number, string][] = [['Costo proveedor', c, 'var(--c1)'], ['IGI', per(igi), 'var(--c4)'], ['Flete', per(fr), 'var(--c2)'], ['Incrementables', per(ix), 'var(--c3)'], ['Margen', Math.max(0, price - cu), 'var(--or)']];
    const tot = segs.reduce((s, x) => s + (isFinite(x[1]) ? Math.max(0, x[1]) : 0), 0) || 1;
    out('bar').innerHTML = segs.map(s => `<div style="width:${(Math.max(0, isFinite(s[1]) ? s[1] : 0) / tot * 100).toFixed(2)}%;background:${s[2]}" title="${s[0]}"></div>`).join('');
    out('keys').innerHTML = segs.map(s => `<span><i style="background:${s[2]}"></i>${s[0]} ${isFinite(price) && price > 0 && isFinite(s[1]) ? Math.round(Math.max(0, s[1]) / price * 100) + '%' : ''}</span>`).join('');

    const pu = (v: number): string => q > 0 ? u(v / q) : '\u2013';
    const rows: [string, number][] = [['Material (cantidad \u00d7 costo)', mat], ['IGI (' + fmt(n('igi')) + '%)', igi], ['Flete (' + nc + ' \u00d7 $' + fmt(n('flete')) + ')', fr], ['Incrementables (' + nc + ' \u00d7 $' + fmt(n('inc')) + ')', ix]];
    let h = rows.map(r => `<tr><td>${r[0]}</td><td>${fmt(r[1])}</td><td>${pu(r[1])}</td></tr>`).join('');
    h += `<tr class="tot"><td>Total incrementables (IGI + flete + incrementables)</td><td>${fmt(tinc)}</td><td>${pu(tinc)}</td></tr>`;
    h += `<tr class="tot"><td>Costo total puesto</td><td>${fmt(tinc + mat)}</td><td>${pu(tinc + mat)}</td></tr>`;
    h += `<tr><td>Venta total</td><td>${fmt(price * q)}</td><td>${u(price)}</td></tr>`;
    out('tb').innerHTML = h;

    summary = [`Costeo importaci\u00f3n \u2014 ${inp('desc').value || '(sin descripci\u00f3n)'}`,
      `Cantidad: ${fmt(q, 0)} | Por contenedor: ${fmt(pc, 0)} | Contenedores: ${nc}`,
      `Costo proveedor: $${u(c)} USD/u | IGI ${fmt(n('igi'))}%: $${fmt(igi)}`,
      `Flete: $${fmt(fr)} | Incrementables: $${fmt(ix)} | Total incrementables: $${fmt(tinc)} USD`,
      `Costo unitario puesto: $${u(cu)} USD/u`,
      `Precio de venta: $${u(price)} USD/u | Margen: ${pct(margin)}`,
      `Utilidad del pedido: $${fmt(profit)} USD`].join('\n');
    save();
  };

  // tooltips: hover, keyboard focus or tap
  let cur: HTMLElement | undefined, at = 0;
  const show = (b: HTMLElement): void => {
    if (cur !== b) at = Date.now();
    if (cur) cur.classList.remove('open');
    cur = b; b.classList.add('open');
    pop.textContent = b.dataset.tip || ''; pop.hidden = false;
    const r = b.getBoundingClientRect(), w = pop.offsetWidth, ht = pop.offsetHeight;
    const x = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), window.innerWidth - w - 12);
    let y = r.top - ht - 8; if (y < 8) y = r.bottom + 8;
    pop.style.left = x + 'px'; pop.style.top = y + 'px';
  };
  const hide = (): void => { if (cur) cur.classList.remove('open'); cur = undefined; pop.hidden = true; };
  root.querySelectorAll('.tip').forEach(el => {
    const b = el as HTMLElement;
    b.setAttribute('aria-label', 'Ayuda: ' + (b.dataset.tip || ''));
    b.addEventListener('mouseenter', () => show(b));
    b.addEventListener('mouseleave', hide);
    b.addEventListener('focus', () => show(b));
    b.addEventListener('blur', hide);
    b.addEventListener('click', e => { e.preventDefault(); if (cur === b && !pop.hidden) { if (Date.now() - at > 400) hide(); } else show(b); });
  });
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') hide(); };
  const onDown = (e: PointerEvent): void => { if (!(e.target as HTMLElement).closest || !(e.target as HTMLElement).closest('.tip')) hide(); };
  document.addEventListener('keydown', onKey);
  document.addEventListener('scroll', hide, true);
  document.addEventListener('pointerdown', onDown);

  const form = root.querySelector('form') as HTMLFormElement;
  form.addEventListener('input', calc);
  form.addEventListener('submit', e => e.preventDefault());
  root.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => { mode = (b as HTMLElement).dataset.m === 'margin' ? 'margin' : 'price'; calc(); }));
  (root.querySelector('[data-a="reset"]') as HTMLElement).addEventListener('click', () => { FIELDS.forEach(k => { inp(k).value = k === 'margin' ? '25' : ''; }); calc(); });
  const copyBtn = root.querySelector('[data-a="copy"]') as HTMLButtonElement;
  copyBtn.addEventListener('click', () => {
    const done = (ok: boolean): void => { copyBtn.textContent = ok ? 'Copiado' : 'No se pudo copiar'; setTimeout(() => { copyBtn.textContent = 'Copiar resumen'; }, 1800); };
    if (navigator.clipboard) navigator.clipboard.writeText(summary).then(() => done(true), () => done(false));
    else done(false);
  });

  calc();

  return {
    setDefaultTheme: (t: Theme): void => { defTheme = t; applyTheme(); },
    dispose: (): void => {
    if (mq && mq.removeEventListener) mq.removeEventListener('change', onScheme);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('scroll', hide, true);
    document.removeEventListener('pointerdown', onDown);
    pop.remove();
    root.remove();
    }
  };
}
