'use strict';
// تقدّم العمل الحي: سطر stream-json من Claude → خطوة عربية. الأدوات تُترجم من هذا الجدول، ونص Hussein العربي القصير
// (يكتب سطراً قبل كل خطوة حسب إجرائه) يظهر كما هو. يُحفظ في الذاكرة فقط ويُعرض في GET /feedback ما دامت المهمة تعمل.
const AGENT_STEP = { get_feedback: 'يقرأ طلبك', get_report: 'يفتح التقرير', update_report: 'يحفظ التعديل في التقرير', resolve_feedback: 'يكتب الرد',
  Read: 'يراجع ملفاً', Grep: 'يبحث في الملفات', Glob: 'يبحث في الملفات', Bash: 'يفرّغ التسجيل الصوتي' };
function agentSteps(line) {
  let ev; try { ev = JSON.parse(line); } catch { return []; }
  if (!ev || ev.type !== 'assistant' || !ev.message || !Array.isArray(ev.message.content)) return [];
  const out = [];
  for (const b of ev.message.content) {
    if (b.type === 'tool_use') { const n = String(b.name || '').replace(/^mcp__.+?__/, ''); if (AGENT_STEP[n]) out.push({ text: AGENT_STEP[n], tool: true }); }
    else if (b.type === 'text') for (const t of String(b.text || '').split('\n')) { const x = t.trim().replace(/^[-*•]\s*/, ''); if (/[؀-ۿ]/.test(x) && x.length <= 200) out.push({ text: x, tool: false }); }
  }
  return out;
}
// يضيف خطوات السطر إلى سجل التقدّم: خطوة الأداة تُهمَل إن كان Hussein قد وصف الخطوة نفسها بسطره قبلها مباشرة
function addSteps(progress, steps, at = new Date().toISOString()) {
  for (const s of steps) {
    const last = progress[progress.length - 1];
    if (last && last.text === s.text) continue;
    if (s.tool && last && !last.tool) { last.tool = true; continue; }   // سطره يغطي هذه الأداة وحدها، لا ما بعدها
    progress.push({ at, text: s.text, tool: s.tool });
  }
  if (progress.length > 60) progress.splice(0, progress.length - 60);
  return progress;
}
module.exports = { agentSteps, addSteps, AGENT_STEP };
