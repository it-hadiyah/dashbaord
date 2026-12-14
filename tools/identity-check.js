/* فحص الهوية الرسمية لقالب «hadiyah-identity» (دليل الهوية ص11 وص14).
   1) ثابت: ألوان اللوحة وكل لون hex في HTML المولّد وفي قواعد .idn داخل report.css من القائمة الرسمية.
   2) حي: يفتح الصفحة في Chrome بلا واجهة (الأنماط والخطوط من الخادم http://localhost:3000) ويقرأ الألوان والخط والوزن
      المحسوبة لكل عنصر داخل الصفحات (ومع ::before/::after). المسموح: الألوان الرسمية، الأبيض، والتدرجات الفاتحة
      المشتقة من لون رسمي ممزوج بالأبيض (color-mix في الجداول الحرارية وجانت). الظلال وشريط العرض خارج الورقة غير مفحوصة.
   الاستخدام: node tools/identity-check.js [--static] [--shots]   (--shots يحفظ صور الغلاف وصفحة محتوى في data/identity-shots) */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), T = require('../public/shared/templates.js'), R = require('../public/shared/render.js');
const OFFICIAL = ['#00746B', '#00A195', '#CEB26B', '#E2E3E2', '#E0C890', '#84D3A4', '#009670', '#3C454E'];
const OK_HEX = new Set([...OFFICIAL.map((h) => h.toLowerCase()), '#fff', '#ffffff']);
const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const OFF_RGB = OFFICIAL.map(rgbOf);
const SERVER = process.env.RB_URL || 'http://localhost:3000';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = path.join(ROOT, 'data', 'identity-shots');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };

// اللون مسموح إن كان رسمياً أو أبيض أو مزيج لون رسمي مع الأبيض (تدرج مشتق)
function allowed([r, g, b]) {
  const near = (x, y) => Math.abs(x - y) <= 2;
  if ([r, g, b].every((v) => v >= 253)) return true;
  return OFF_RGB.some((o) => {
    if (o.every((v, i) => near(v, [r, g, b][i]))) return true;
    const ws = o.map((v, i) => (v === 255 ? null : (255 - [r, g, b][i]) / (255 - v))).filter((w) => w !== null);
    return ws.length && ws.every((w) => w > 0 && w <= 1 && Math.abs(w - ws[0]) < 0.03) && o.every((v, i) => near(Math.round(ws[0] * v + (1 - ws[0]) * 255), [r, g, b][i]));
  });
}

/* ---------- 1) الفحص الثابت ---------- */
const t = T.byId('hadiyah-identity');
ok(t.id === 'hadiyah-identity' && t.identity === true && t.palette === 'hadiyah', 'القالب hadiyah-identity غير موجود أو بلا identity');
const p = T.PALETTES.hadiyah;
[p.a, p.d, p.s, p.x, ...(p.series || [])].forEach((c) => ok(OK_HEX.has(c.toLowerCase()), 'لون خارج الهوية في اللوحة: ' + c));
ok((p.series || []).length >= 6, 'اللوحة بلا series');
const report = T.createReport('hadiyah-identity', { sample: true });
report.title = 'التقرير الرسمي'; report.employee = 'فحص الهوية'; report.department = 'البحث والتطوير';
// أقسام ECharts (عرض خادمي SSR عبر render.js): قوالب البداية الثلاثة + بيانات اختبار غير صفرية (أرقام فحص لا تقرير) تُظهر كل الألوان
const fx = (n) => Array.from({ length: n }, (_, i) => i + 1);
const EC_FIX = [
  { series: [{ type: 'sankey', data: [{ name: 'T' }].concat(fx(9).map((i) => ({ name: 'n' + i }))), links: fx(9).map((i) => ({ source: 'T', target: 'n' + i, value: i })) }] },
  { series: [{ type: 'treemap', data: fx(9).map((i) => ({ name: 'b' + i, value: i, children: i < 3 ? [{ name: 'c' + i, value: i }] : undefined })) }] },
  { visualMap: { type: 'piecewise', min: 0, max: 9, splitNumber: 4 }, calendar: { range: '2026-01' }, series: [{ type: 'heatmap', coordinateSystem: 'calendar', data: fx(9).map((i) => ['2026-01-0' + i, i]) }] },
].map((o) => JSON.stringify(o)).concat(T.ECHART_PRESETS.map((p) => p.option()));
EC_FIX.forEach((option, i) => report.sections.push(T.makeSection('echart', 'ECharts ' + (i + 1), { width: i % 2 ? 'half' : 'full' })) && Object.assign(report.sections[report.sections.length - 1].content, { option }));
const toHex = (c) => (c[0] === '#' ? c : '#' + (c.match(/\d+/g) || []).slice(0, 3).map((v) => (+v).toString(16).padStart(2, '0')).join(''));
const ecHtml = R.makeRenderer(report, {}).body;
report.sections.filter((s) => s.type === 'echart').forEach((s) => {
  const h = ecHtml(s);
  ok(/<figure class="chart echart"><svg[\s\S]+<\/svg><\/figure>/.test(h), 'قسم ECharts لم يُخرج SVG: ' + s.title + ' ' + h.slice(0, 160));
  (h.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]*\)/g) || []).forEach((c) => ok(OK_HEX.has(toHex(c).toLowerCase()), 'لون ECharts خارج الهوية في ' + s.title + ': ' + c));
});
ok(/ec-err/.test(ecHtml({ type: 'echart', content: { option: '{bad json' } })), 'JSON غير صالح لا يُظهر صندوق خطأ');
console.log('echart: ' + EC_FIX.length + ' sections rendered to SVG via render.js (SSR) and colour-checked');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const html = R.renderPage(report, { config: cfg, shared: true });
const a = R.makeRenderer(report, { config: cfg }).rootAttrs();
ok(/\bidn\b/.test(a.cls), 'الفئة idn لا تُضاف إلى جسم التقرير');
(html.match(/#[0-9a-fA-F]{3,6}\b/g) || []).forEach((h) => ok(OK_HEX.has(h.toLowerCase()), 'لون خارج الهوية في HTML: ' + h));
const css = fs.readFileSync(path.join(ROOT, 'public/css/report.css'), 'utf8').split(/\r?\n/).filter((l) => l.includes('.idn'));
ok(css.length > 5, 'قواعد .idn غير موجودة في report.css');
css.forEach((l) => (l.match(/#[0-9a-fA-F]{3,6}\b/g) || []).forEach((h) => ok(OK_HEX.has(h.toLowerCase()), 'لون خارج الهوية في .idn: ' + h)));
css.filter((l) => /font-family/.test(l)).forEach((l) => ok(/font-family:\s*'IBM Plex Sans Arabic';/.test(l), 'الخط في .idn ليس Plex وحده: ' + l.slice(0, 80)));
console.log(`static: palette + ${(html.match(/#[0-9a-fA-F]{3,6}\b/g) || []).length} hex in HTML + ${css.length} .idn rules checked`);

/* ---------- 2) الفحص الحي في Chrome ---------- */
// يعمل بعد ترقيم الصفحات: يجمع الألوان/الخط/الوزن المحسوبة، و#pN يُبقي الصفحة N وحدها للتصوير
const AUDIT = `<script>
addEventListener('load', () => setTimeout(() => {
  const n = +(location.hash.match(/^#p(\\d+)$/) || [])[1];
  const sheets = [...document.querySelectorAll('.sheet')];
  if (n) { sheets.forEach((s, i) => { if (i !== n - 1) s.remove(); }); document.querySelector('.pages').style.cssText = 'padding:0;gap:0'; document.body.style.background = '#fff'; document.querySelector('.viewbar').remove(); document.head.insertAdjacentHTML('beforeend', '<style>.sheet{zoom:1!important;box-shadow:none!important}</style>'); return; }
  const out = { sheets: sheets.length, colors: {}, fonts: {}, weights: {}, plex: document.fonts.check("700 16px 'IBM Plex Sans Arabic'") };
  const add = (k, v, where) => { if (!out[k][v]) out[k][v] = where; };
  const tag = (el, ps) => (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || el.tagName) + (ps || '');
  const scan = (el, ps) => {
    const s = getComputedStyle(el, ps); if (ps && (s.content === 'none' || s.content === 'normal')) return;
    if (s.display === 'none' || s.visibility === 'hidden') return;
    const svg = el instanceof SVGElement, cols = [['color', s.color]];
    if (!svg) cols.push(['background-color', s.backgroundColor]);
    ['Top', 'Right', 'Bottom', 'Left'].forEach((d) => { if (s['border' + d + 'Style'] !== 'none' && parseFloat(s['border' + d + 'Width']) > 0) cols.push(['border', s['border' + d + 'Color']]); });
    if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) cols.push(['outline', s.outlineColor]);
    if (svg && !['svg', 'g'].includes(el.tagName)) { if (s.fill !== 'none') cols.push(['fill', s.fill]); if (s.stroke !== 'none') cols.push(['stroke', s.stroke]); }
    (s.backgroundImage.match(/(rgba?|color)\\([^)]*\\)/g) || []).forEach((c) => cols.push(['background-image', c]));
    cols.forEach(([k, c]) => add('colors', c, k + ' @ ' + tag(el, ps)));
    add('fonts', s.fontFamily, tag(el, ps));
    if (ps || [...el.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) add('weights', s.fontWeight, tag(el, ps));
  };
  scan(document.body);
  document.querySelectorAll('#pages *').forEach((el) => { scan(el); scan(el, '::before'); scan(el, '::after'); });
  const pre = document.createElement('pre'); pre.id = 'audit'; pre.textContent = JSON.stringify(out); document.body.appendChild(pre);
}, 600));
</script>`;
const page = html.replace(/(href|src)="\/(?!\/)/g, `$1="${SERVER}/`).replace('</body>', AUDIT + '</body>');
fs.mkdirSync(OUT, { recursive: true });
const file = path.join(OUT, 'identity-check.html'); fs.writeFileSync(file, page);
const url = 'file:///' + file.replace(/\\/g, '/');
// الصفحة محلية والأنماط والخطوط من الخادم، فنعطّل CORS لتحميل الخطوط (لهذا الفحص فقط) في ملف تعريف مؤقت
const chrome = (args) => execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--disable-web-security', '--user-data-dir=' + path.join(OUT, '.chrome'), '--virtual-time-budget=8000', ...args], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });

if (!process.argv.includes('--static')) {
  const dom = chrome(['--window-size=900,1200', '--dump-dom', url]);
  const m = dom.match(/<pre id="audit">([\s\S]*?)<\/pre>/);
  ok(m, 'تعذر الفحص الحي (هل الخادم يعمل على ' + SERVER + '؟)');
  if (m) {
    const r = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
    ok(r.sheets >= 3, 'عدد الصفحات ' + r.sheets + ' (المتوقع 3 على الأقل: غلاف، محتوى، ختام)');
    ok(r.plex, 'خط IBM Plex Sans Arabic 700 لم يُحمّل');
    let n = 0;
    for (const [c, where] of Object.entries(r.colors)) {
      const v = (c.match(/[\d.]+/g) || []).map(Number), srgb = c.startsWith('color(');
      const rgb = srgb ? v.slice(0, 3).map((x) => Math.round(x * 255)) : v.slice(0, 3), alpha = srgb ? (c.includes('/') ? v[3] : 1) : v.length > 3 ? v[3] : 1;
      if (alpha === 0) continue; n++;
      ok(allowed(rgb), `لون محسوب خارج الهوية: ${c} (${where})`);
    }
    Object.entries(r.fonts).forEach(([f, where]) => ok(f.replace(/"/g, "'") === "'IBM Plex Sans Arabic'", `خط غير Plex: ${f} (${where})`));
    Object.entries(r.weights).forEach(([w, where]) => ok(['400', '500', '700'].includes(w), `وزن غير مسموح: ${w} (${where})`));
    console.log(`live: ${r.sheets} sheets, ${n} distinct colours, fonts ${JSON.stringify(Object.keys(r.fonts))}, weights ${JSON.stringify(Object.keys(r.weights))}, Plex loaded ${r.plex}`);
  }
}
if (process.argv.includes('--shots')) {
  [['cover', 1], ['content', 2]].forEach(([name, i]) => { chrome(['--window-size=794,1123', '--screenshot=' + path.join(OUT, name + '.png'), url + '#p' + i]); console.log('shot: ' + path.join(OUT, name + '.png')); });
}
if (fails.length) { console.error('FAIL (' + fails.length + '):\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('PASS: hadiyah-identity uses only official colours, IBM Plex Sans Arabic, weights 400/500/700');
