// شريط إجراءات صفحة التقرير المحفوظ: الحالة، التعديل، المشاركة مع المدير، الاعتماد، السجل
import { el, btn } from './ui.js';
import { STATUS, shareDialog, decideDialog, simple, historyDialog, commentsDialog, versionsDialog, call, baseOf } from './workflow-ui.js';

const kind = document.body.dataset.kind === 'deck' ? 'deck' : 'report', noun = kind === 'deck' ? 'العرض' : 'التقرير';
const rid = document.body.dataset.rid;
const box = document.getElementById('vb-actions');
// القسم الذي يقرؤه المستخدم الآن: قسم النص المظلّل إن وُجد، وإلا أول قسم يظهر في أعلى الشاشة
function here() {
  const sel = window.getSelection(), q = String(sel || '').trim();
  const inSel = q && sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement).closest('#pages [data-sid]');
  if (inSel) return { sid: inSel.dataset.sid, section: inSel.dataset.title || '', quote: q.slice(0, 1000) };
  const top = 90;   // تحت شريط الأدوات
  const vis = Array.from(document.querySelectorAll('#pages [data-sid]')).find((s) => { const r = s.getBoundingClientRect(); return r.bottom > top && r.height > 0; });
  return vis ? { sid: vis.dataset.sid, section: vis.dataset.title || '', quote: '' } : {};
}
if (rid && box) {
  fetch(baseOf(kind) + encodeURIComponent(rid)).then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!d) return;
    const a = d.access, w = d.workflow || { status: 'draft' };
    const chip = document.getElementById('vb-status');
    chip.textContent = STATUS[w.status] || ''; chip.className = 'chip-status ' + w.status;
    const who = document.createElement('span'); who.className = 'muted'; who.style.fontSize = '13px';
    who.textContent = (d.ownerName ? 'صاحب ' + noun + ': ' + d.ownerName : '') + (w.sharedWithName && w.status !== 'draft' ? ' · عند: ' + w.sharedWithName : '');
    chip.after(who);
    const reload = () => location.reload();
    const items = [];
    // «تعديل» يفتح المحرر على القسم الظاهر الآن (أو القسم الذي فيه النص المظلّل) بدل أول التقرير
    if (a.edit) items.push(el('a', { class: 'btn', href: (kind === 'deck' ? '/deck.html?id=' : '/?edit=') + encodeURIComponent(rid),
      onclick: (e) => { const sid = kind === 'report' && here().sid; if (sid) e.currentTarget.href += '&sid=' + encodeURIComponent(sid); } }, 'تعديل'));
    if (a.share) items.push(btn('إرسال للاعتماد', { cls: 'primary', onclick: async () => { if (await shareDialog(rid, kind)) reload(); } }));
    if (a.withdraw) items.push(btn('سحب من الاعتماد', { cls: 'ghost', onclick: async () => { if (await simple(rid, 'withdraw', 'سحب ' + noun, 'سيعود ' + noun + ' مسودة ويمكنك تعديله ثم إرساله مجدداً.', 'سحب', kind)) reload(); } }));
    if (a.decide) { items.push(btn('اعتماد', { cls: 'primary', onclick: async () => { if (await decideDialog(rid, 'approve', kind)) reload(); } })); items.push(btn('إعادة للتعديل', { cls: 'ghost', onclick: async () => { if (await decideDialog(rid, 'return', kind)) reload(); } })); }
    if (a.reopen) items.push(btn('إعادة فتح', { cls: 'ghost', onclick: async () => { if (await simple(rid, 'reopen', 'إعادة فتح ' + noun, 'سيعود ' + noun + ' مسودة لصاحبه.', 'إعادة فتح', kind)) reload(); } }));
    let comments = d.comments || [];
    const cbtn = btn('التعليقات (' + comments.length + ')', { cls: 'ghost', onclick: () => commentsDialog(rid, comments, (c) => { comments = c; cbtn.querySelector('span').textContent = 'التعليقات (' + c.length + ')'; }, kind) });
    items.push(cbtn);
    // المراجعة تُفتح في الصفحة نفسها وعلى الموضع نفسه (لا انتقال لصفحة أخرى)، وتبدأ بالقسم الظاهر أو النص المظلّل
    if (kind === 'report' && !location.pathname.startsWith('/review/')) {
      const rv = btn('مراجعة بالصوت أو الكتابة', { onclick: () => {
        window.RV_START = here(); rv.disabled = true;
        const sc = document.createElement('script'); sc.src = '/js/review.js'; document.body.append(sc);
      } });
      items.push(rv);
    }
    items.push(btn('النسخ (' + (d.versionCount || 0) + ')', { cls: 'ghost', onclick: () => versionsDialog(rid, a.edit, reload, kind) }));
    if (a.owner || a.admin) items.push(btn('حفظ نسخة', { cls: 'ghost', onclick: async () => { try { await call(rid, 'snapshot', { label: 'نسخة يدوية' }, kind); reload(); } catch (e) { alert(e.message); } } }));
    if ((a.owner || a.admin) && w.status !== 'submitted') items.push(btn(d.archived ? 'إلغاء الأرشفة' : 'أرشفة', { cls: 'ghost', onclick: async () => { try { await call(rid, d.archived ? 'unarchive' : 'archive', {}, kind); reload(); } catch (e) { alert(e.message); } } }));
    items.push(btn('السجل', { cls: 'ghost', onclick: () => historyDialog(d.history) }));
    box.prepend(...items);
  });
}
