// لوحة «الوكيل» في المحرر: يكتب حسام (أو يُملي) طلب تعديل على القسم المفتوح، فيُحفظ كملاحظة kind=agent في /feedback،
// وفي الوضع المحلي يشغّل الخادم Hussein ليطبّقه فوراً ويرد. الإملاء والتسجيل من review.js (window.RBTalk).
import { $, el, btn, toast } from './ui.js';
import * as T from './templates.js';
import * as S from './store.js';
import { store, on, select } from './store.js';

const ST = { open: 'قيد الانتظار', working: 'يعمل الوكيل', applied: 'طُبّق', skipped: 'لم يُطبّق' };

export function mountAgentPanel() {
  const api = async (method, body, q = '') => {
    const r = await fetch('/api/reports/' + encodeURIComponent(store.serverId) + '/feedback' + q, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'تعذّر الإرسال'); return d;
  };
  const mode = el('small', { class: 'muted' }), list = el('div', { class: 'ag-list', 'aria-live': 'polite' });
  const to = el('div', { class: 'ag-to' }), live = el('div', { class: 'rv-live', 'aria-live': 'polite' });
  const text = el('textarea', { placeholder: 'ماذا تريد أن يتغيّر في هذا القسم؟ اكتب أو اضغط «تحدّث»…', 'aria-label': 'طلب التعديل' });
  const talk = el('button', { type: 'button', class: 'btn sm' }, '🎙 تحدّث');
  const clips = [], voice = window.RBTalk(text, live, talk, clips, (m) => toast(m, { tone: 'err' }), 'اضغط «إرسال»');
  talk.onclick = () => voice.toggle();
  const send = btn('إرسال', { cls: 'primary sm', onclick: () => doSend() });
  // نطاق الطلب: القسم المفتوح، أو التقرير كله (مثل: «هذه الكلمة صعبة، غيّرها في كل مكان»)
  let scope = 'section';
  const scopeBtn = (v, label) => el('button', { type: 'button', class: 'btn sm ag-scope', 'aria-pressed': String(scope === v), onclick: () => { scope = v; for (const b of scopeBar.children) b.setAttribute('aria-pressed', String(b.dataset.v === scope)); text.placeholder = PH[scope]; target(); }, 'data-v': v }, label);
  const PH = { section: 'ماذا تريد أن يتغيّر في هذا القسم؟ اكتب أو اضغط «تحدّث»…', report: 'ماذا تريد أن يتغيّر في التقرير كله؟ مثل: «هذه الكلمة صعبة، استبدلها في كل الأقسام»…' };
  const scopeBar = el('div', { class: 'ag-row', role: 'group', 'aria-label': 'نطاق الطلب' }, scopeBtn('section', 'هذا القسم'), scopeBtn('report', 'التقرير كله'));
  const panel = el('aside', { class: 'ag-panel', 'aria-label': 'الوكيل', hidden: true },
    el('div', { class: 'ag-head' }, el('b', {}, 'الوكيل'), el('button', { type: 'button', class: 'ibtn ag-x', title: 'إغلاق', 'aria-label': 'إغلاق', onclick: () => toggle(false) }, '×'), mode),
    list, el('div', { class: 'ag-ed' }, scopeBar, to, text, live, el('div', { class: 'ag-row' }, talk, send)));
  // اللوحة تأخذ مكان عمود التحرير (يُغلق تلقائياً وهي مفتوحة) فتبقى معاينة PDF كاملة
  $('#pane-edit').after(panel);
  const tbtn = btn('الوكيل', { icon: 'callout', cls: 'ghost', title: 'اطلب تعديلاً من الوكيل (Hussein)', onclick: () => toggle() });
  tbtn.setAttribute('aria-pressed', 'false');
  $('#b-save').before(tbtn);

  let fb = null, sig = '', timer = null;
  function toggle(open = panel.hidden) {
    panel.hidden = !open; tbtn.setAttribute('aria-pressed', String(open));
    if (open) $('#panes').dataset.agent = 'open'; else delete $('#panes').dataset.agent;
    if (!open) return;
    target(); load();
    // يستمر التحديث بعد الإغلاق ما دامت هناك رسالة لم تُحسم، حتى يُعاد تحميل التقرير حين يطبّقها الوكيل
    timer = timer || setInterval(() => { if (!document.hidden && !voice.on && (!panel.hidden || (fb && fb.comments.some((c) => c.kind === 'agent' && (c.status === 'open' || c.status === 'working'))))) load(); }, 4000);
  }

  // الهدف: القسم المفتوح في المحرر، والنص المظلّل في المعاينة (إن وُجد) وقسمه
  function target() {
    const fr = $('#frame'), sel = fr && fr.contentWindow ? fr.contentWindow.getSelection() : null, q = String(sel || '').trim();
    const node = q && sel.anchorNode ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement) : null;
    const box = node && node.closest('[data-sid]');
    const s = box ? store.report.sections.find((x) => x.id === box.dataset.sid) : S.current();
    const t = s && scope === 'section' ? { sid: s.id, section: s.title || T.BLOCKS[s.type].name } : { sid: '__overall', section: 'التقرير كله' };
    t.quote = box || scope === 'report' ? q.slice(0, 1000) : '';      // في «التقرير كله» النص المظلّل = ما يُغيَّر في كل مكان
    to.replaceChildren('على: ', el('b', {}, t.section), t.quote ? el('q', {}, t.quote.slice(0, 160)) : '');
    return t;
  }
  on((kind) => { if (kind === 'select' && !panel.hidden) target(); });
  text.addEventListener('focus', target);

  async function doSend() {
    if (!store.serverId || store.dirty) { toast('احفظ التقرير أولاً — حتى لا يكتب الوكيل فوق تعديلاتك غير المحفوظة', { tone: 'err', action: { label: 'حفظ', run: () => $('#b-save').click() } }); return; }
    if (!text.value.trim() && !clips.length) return toast('اكتب طلبك أولاً', { tone: 'err' });
    voice.stop();
    send.disabled = true;
    try {
      const t = target();
      const c = await api('POST', { comment: { kind: 'agent', sid: t.sid, section: t.section, quote: t.quote, text: text.value.trim() } });
      for (const b of clips.splice(0)) {
        const r = await fetch('/api/reports/' + encodeURIComponent(store.serverId) + '/feedback/audio?cid=' + c.id, { method: 'POST', headers: { 'Content-Type': b.type.split(';')[0] }, body: b });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'تعذّر رفع التسجيل');
      }
      text.value = ''; live.textContent = ''; await load();
    } catch (e) { toast(e.message, { tone: 'err' }); } finally { send.disabled = false; }
  }

  async function load() {
    if (!store.serverId) { mode.textContent = 'احفظ التقرير أولاً لتراسل الوكيل.'; list.replaceChildren(); return; }
    let d; try { d = await api('GET'); } catch (e) { return; }
    const s = JSON.stringify(d); if (s === sig) return;
    const was = fb; fb = d; sig = s;
    mode.textContent = d.agent && d.agent.auto ? 'يطبّق Hussein طلبك تلقائياً على هذا التقرير ويرد هنا.' : 'التطبيق التلقائي متاح في التشغيل المحلي فقط: تبقى الطلبات «قيد الانتظار» حتى تطلب من Hussein تطبيق ملاحظاتك.';
    const mine = d.comments.filter((c) => c.kind === 'agent');
    list.replaceChildren(...(mine.length ? mine.map((c) => el('div', { class: 'ag-c ' + c.status },
      el('div', { class: 'ag-row' }, el('span', { class: 'sec' }, c.section || 'التقرير'), el('span', { class: 'st' }, ST[c.status] || '')),
      c.quote ? el('q', {}, c.quote) : null, c.text ? el('div', {}, c.text) : null,
      ...(c.voice || []).map((v) => el('audio', { controls: '', preload: 'none', src: '/api/reports/' + encodeURIComponent(store.serverId) + '/feedback/audio/' + encodeURIComponent(v) })),
      c.status === 'working' && d.agent && d.agent.running ? progress(d.agent) : null,
      c.reply ? el('div', { class: 'rep' }, 'الوكيل: ' + c.reply) : null,
      c.status === 'open' && c.reply && d.agent && d.agent.auto ? btn('إعادة المحاولة', { cls: 'ghost sm', onclick: () => api('POST', { comment: { id: c.id, text: c.text } }).then(load, (e) => toast(e.message, { tone: 'err' })) }) : null))
      : [el('div', { class: 'muted' }, 'لا رسائل بعد. اختر قسماً واكتب ما تريد تغييره.')]));
    list.scrollTop = list.scrollHeight;
    // طُبّقت رسالة جديدة ← أعد تحميل التقرير من الخادم، إلا إن كانت هناك تعديلات غير محفوظة
    if (was && mine.some((c) => c.status === 'applied' && !was.comments.some((o) => o.id === c.id && o.status === 'applied'))) reloadReport();
  }

  // تقدّم عمل Hussein: الخطوات التي يرسلها الخادم من بث Claude، وآخرها هي الجارية، مع الزمن المنقضي
  function progress(ag) {
    const steps = ag.progress || [];
    return el('div', { class: 'ag-prog' },
      el('div', { class: 'ag-row' }, el('b', {}, 'يعمل الآن'), el('span', { class: 'ag-el', 'data-t': ag.startedAt || '' }, elapsed(ag.startedAt))),
      el('ol', {}, ...(steps.length ? steps : [{ text: 'يبدأ…' }]).map((p, i, a) => el('li', { class: i === a.length - 1 ? 'now' : 'done' }, p.text))));
  }
  const elapsed = (t) => { const s = Math.max(0, Math.round((Date.now() - Date.parse(t || Date.now())) / 1000)); return s < 60 ? s + ' ث' : Math.floor(s / 60) + ' د ' + (s % 60) + ' ث'; };
  setInterval(() => { for (const n of panel.querySelectorAll('.ag-el')) n.textContent = elapsed(n.dataset.t); }, 1000);

  async function reloadReport() {
    if (store.dirty) { toast('طبّق الوكيل تعديلاً، ولديك تعديلات غير محفوظة: احفظها ثم أعد تحميل الصفحة لترى تعديله', { tone: 'err', ms: 8000 }); return; }
    try {
      const r = await (await fetch('/api/reports/' + encodeURIComponent(store.serverId))).json();
      const keep = store.sel, rep = T.migrate(r); rep.id = store.serverId;
      S.load(rep, { serverId: store.serverId, workflow: r.workflow, access: r.access, savedAt: Date.parse(r.updatedAt || 0) || null });
      if (keep.kind === 'section' && rep.sections.some((s) => s.id === keep.id)) select('section', keep.id);
      toast('طبّق الوكيل التعديل — حُدّث التقرير', { tone: 'ok' });
    } catch (e) { toast('تعذّر تحديث التقرير: ' + e.message, { tone: 'err' }); }
  }
  return { toggle };
}
