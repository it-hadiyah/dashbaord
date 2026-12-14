/* Hadiyah official ECharts theme (دليل الهوية p.11 type, p.14 colours).
   Browser: load after echarts.min.js, then echarts.init(el, 'hadiyah').
   Node:    require('./hadiyah-theme.js') returns { THEME, OFFICIAL } — used by the self-check:
            node -e "const {THEME,OFFICIAL}=require('<path>/hadiyah-theme.js');const s=JSON.stringify(THEME).match(/#[0-9A-Fa-f]{6}/g);const bad=s.filter(c=>!OFFICIAL.includes(c.toUpperCase()));if(bad.length)throw Error('off-palette '+bad);console.log('PASS',s.length,'colours')" */
(function (root) {
  'use strict';
  // Core #00746B #00A195 #CEB26B · additional #E2E3E2 #E0C890 #84D3A4 #009670 #3C454E · white.
  // Seasonal colours (#005A8A رمضان, #622F75 العيد, #A4755C الحج) are left out on purpose: only on that season's material.
  const OFFICIAL = ['#00746B', '#00A195', '#CEB26B', '#E2E3E2', '#E0C890', '#84D3A4', '#009670', '#3C454E', '#FFFFFF'];
  const INK = '#3C454E', GRID = '#E2E3E2', FONT = "'IBM Plex Sans Arabic', 'IBM Plex Sans', sans-serif";
  const axis = { axisLine: { lineStyle: { color: GRID } }, axisTick: { lineStyle: { color: GRID } }, axisLabel: { color: INK }, splitLine: { lineStyle: { color: GRID } }, nameTextStyle: { color: INK } };
  const THEME = {
    color: ['#00746B', '#00A195', '#CEB26B', '#84D3A4', '#3C454E', '#E0C890', '#009670'],
    backgroundColor: 'transparent',
    // Only Regular/Medium/Bold exist in the identity: titles bold, everything else regular.
    textStyle: { fontFamily: FONT, color: INK, fontWeight: 'normal' },
    title: { textStyle: { color: INK, fontWeight: 'bold', fontFamily: FONT }, subtextStyle: { color: INK, fontFamily: FONT } },
    legend: { textStyle: { color: INK, fontFamily: FONT } },
    tooltip: { backgroundColor: '#FFFFFF', borderColor: GRID, textStyle: { color: INK, fontFamily: FONT } },
    categoryAxis: axis, valueAxis: axis, logAxis: axis, timeAxis: axis,
    line: { symbol: 'circle', symbolSize: 6, lineStyle: { width: 2 } },
    bar: { itemStyle: { borderRadius: [3, 3, 0, 0] } },
    pie: { itemStyle: { borderColor: '#FFFFFF', borderWidth: 2 } },
    gauge: { axisLine: { lineStyle: { color: [[1, GRID]] } }, progress: { itemStyle: { color: '#00746B' } } },
    visualMap: { inRange: { color: ['#E2E3E2', '#84D3A4', '#00A195', '#00746B'] }, textStyle: { color: INK }, backgroundColor: 'transparent', borderColor: GRID },
    dataZoom: { borderColor: GRID, fillerColor: 'rgba(0,161,149,0.15)', handleStyle: { color: '#00A195' }, textStyle: { color: INK } },
    markLine: { lineStyle: { color: '#CEB26B' } },
    // dashboard addition (job setup/dashbaord): ECharts defaults these to #333/#314656/#000/#ccc, outside the identity
    sankey: { label: { color: INK }, lineStyle: { color: 'source', opacity: 0.3 } },
    treemap: { itemStyle: { borderColor: '#FFFFFF' } },
    calendar: { splitLine: { lineStyle: { color: INK, width: 1 } }, itemStyle: { color: '#FFFFFF', borderColor: GRID }, dayLabel: { color: INK }, monthLabel: { color: INK }, yearLabel: { color: INK } },
  };
  if (root && root.echarts) root.echarts.registerTheme('hadiyah', THEME);
  if (typeof module === 'object' && module.exports) module.exports = { THEME, OFFICIAL };
})(typeof window !== 'undefined' ? window : globalThis);
