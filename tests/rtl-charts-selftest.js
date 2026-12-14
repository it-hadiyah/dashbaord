// one runnable check: ECharts and built-in bar charts put the FIRST category on the RIGHT
const R = require('../public/shared/render.js');
const rep = { version: 2, template: 'hadiyah-identity', palette: 'hadiyah', title: 't', options: {}, sections: [
  { id: 'a', type: 'chart', title: 'bar', content: { kind: 'bar', data: [{ label: 'أولى', value: 1 }, { label: 'أخيرة', value: 2 }] } },
  { id: 'b', type: 'echart', title: 'ec', content: { option: JSON.stringify({ xAxis: { type: 'category', data: ['أولى', 'أخيرة'] }, yAxis: { type: 'value' }, series: [{ type: 'bar', data: [1, 2] }] }) } }] };
const html = R.renderPage(rep, { config: {} });
const xOf = (chunk, label) => { const m = new RegExp(String.raw`x="([0-9.]+)"[^>]*>` + label).exec(chunk) || new RegExp(String.raw`translate[(]([0-9.]+)[^"]*"[^>]*>` + label).exec(chunk); return m ? +m[1] : NaN; };
for (const sid of ['a', 'b']) {
  const i = html.indexOf('data-sid="' + sid + '"'), chunk = html.slice(i, i + 60000);
  const f = xOf(chunk, 'أولى'), l = xOf(chunk, 'أخيرة');
  console.log(sid, 'first x', f, 'last x', l, f > l ? 'RTL ok' : 'NOT RTL');
  if (!(f > l)) process.exitCode = 1;
}
