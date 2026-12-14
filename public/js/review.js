// صفحة مراجعة التقرير (/review/<id>.html): انقر أي قسم ← اكتب أو تحدّث ← تُحفظ الملاحظة مع التسجيل الصوتي.
// زر «تحدّث» يسجّل الصوت ويكتب الكلام مباشرة في الملاحظة (إملاء عربي من المتصفح) في الوقت نفسه؛ التسجيل نسخة احتياطية يُفرّغها الوكيل بدقة أعلى.
// «إنهاء المراجعة» يُعلم الوكيل (Hussein) أن الملاحظات جاهزة؛ يقرؤها عبر MCP get_feedback ويطبّقها ثم يعلّم كل ملاحظة «طُبّقت» مع رده.
// زر «تحدّث»: يسجّل الصوت ويُملي الكلام في text معاً. clips = مصفوفة تُضاف إليها التسجيلات (يرفعها المستدعي).
// تستعمله لوحة «الوكيل» في المحرر أيضاً (agent-panel.js) — window.RBTalk.
window.RBTalk = function (text, live, talk, clips, note, ready) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, recog = null, stream = null;
  async function startTalk() {
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return note('لم يُسمح بالميكروفون'); }
    const chunks = [];
    rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => { if (chunks.length) clips.push(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })); stream.getTracks().forEach((t) => t.stop()); rec = null; talk.classList.remove('rv-rec'); talk.textContent = '🎙 تحدّث'; live.textContent = clips.length ? 'التسجيل جاهز (' + clips.length + ') — ' + ready : ''; };
    rec.start();
    talk.classList.add('rv-rec'); talk.textContent = '⏹ إيقاف';
    if (SR) {
      const base = text.value ? text.value.trimEnd() + ' ' : '';
      let done = '';
      recog = new SR(); recog.lang = 'ar-SA'; recog.continuous = true; recog.interimResults = true;
      recog.onresult = (e) => { let tmp = ''; for (let i = e.resultIndex; i < e.results.length; i++) { if (e.results[i].isFinal) done += e.results[i][0].transcript + ' '; else tmp += e.results[i][0].transcript; } text.value = base + done; live.textContent = tmp; };
      recog.onend = () => { if (rec) try { recog.start(); } catch (e) { /* أُوقف */ } };   // Chrome يتوقف بعد الصمت؛ نستأنف ما دام التسجيل مستمراً
      try { recog.start(); } catch (e) { /* إملاء غير متاح؛ التسجيل يكفي */ }
      live.textContent = 'أستمع…';
    } else live.textContent = 'يُسجَّل الصوت (الإملاء المباشر غير متاح في هذا المتصفح؛ سيُفرَّغ لاحقاً)';
  }
  function stopTalk() { const r = recog; recog = null; if (rec) rec.stop(); if (r) { r.onend = null; r.stop(); } }
  return { toggle: () => (rec ? stopTalk() : startTalk()), stop: stopTalk, get on() { return !!rec; } };
};
(function () {
  const rid = document.body.dataset.rid;
  if (!rid) return;
  const API = '/api/reports/' + encodeURIComponent(rid) + '/feedback';
  const ST = { open: 'بانتظار التطبيق', working: 'يعمل الوكيل', applied: 'طُبّقت', skipped: 'لم تُطبّق' };
  let fb = { submittedAt: '', comments: [] }, sig = '';

  document.head.insertAdjacentHTML('beforeend', `<style>
  body.rv{padding-inline-start:min(380px,40vw)}
  body.rv #pages [data-sid]{cursor:pointer;transition:outline-color .15s}
  body.rv #pages [data-sid]:hover{outline:2px dashed var(--st-gold,#CEB26B);outline-offset:4px}
  body.rv #pages [data-sid].rv-on{outline:3px solid var(--brand,#00746B);outline-offset:4px}
  .rv-badge{position:absolute;inset-inline-end:-10px;top:-10px;background:var(--st-gold,#CEB26B);color:#2b2b2b;border-radius:99px;font:600 12px/22px var(--font);min-width:22px;text-align:center;padding:0 6px;z-index:2}
  .rv-badge.done{background:var(--ok,#1F7A4D);color:#fff}
  .rv-panel{position:fixed;inset-block:0;inset-inline-start:0;width:min(380px,40vw);background:var(--surface,#fff);border-inline-end:1px solid var(--border,#ddd);display:flex;flex-direction:column;z-index:50;font-family:var(--font);color:var(--text)}
  .rv-head{padding:12px 14px;border-bottom:1px solid var(--border,#ddd);display:grid;gap:8px}
  .rv-head b{font-size:16px;color:var(--brand,#00746B)} .rv-head small{color:var(--muted,#667)}
  .rv-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  .rv-list{flex:1;overflow:auto;padding:10px 12px;display:grid;gap:10px;align-content:start}
  .rv-c{border:1px solid var(--border,#ddd);border-radius:10px;padding:10px;display:grid;gap:6px;font-size:14px;line-height:1.7}
  .rv-c.applied{border-color:var(--ok,#1F7A4D)} .rv-c.skipped{border-color:var(--warn,#A86B00)}
  .rv-c .sec{font-weight:600;color:var(--brand,#00746B);cursor:pointer} .rv-c q{color:var(--text-2,#445);background:var(--warn-soft,#fff6e0);border-radius:6px;padding:0 4px}
  .rv-c .st{font-size:12px;color:var(--muted,#667)} .rv-c .rep{background:var(--brand-soft,#e4f1ef);border-radius:8px;padding:6px 8px;font-size:13px}
  .rv-c audio{width:100%;height:32px}
  .rv-ed{border-top:1px solid var(--border,#ddd);padding:12px 14px;display:grid;gap:8px;background:var(--surface-2,#f7f8f7)}
  .rv-ed textarea{width:100%;min-height:96px;font:inherit;font-size:15px;line-height:1.7;border:1px solid var(--border-strong,#bbb);border-radius:8px;padding:8px;background:var(--surface,#fff);color:var(--text);resize:vertical}
  .rv-ed .to{font-size:13px;color:var(--muted,#667)} .rv-ed .to b{color:var(--brand,#00746B)}
  .rv-rec{color:#fff!important;background:#B3261E!important;border-color:#B3261E!important}
  .rv-live{font-size:13px;color:var(--muted,#667);min-height:1.4em}
  @media (max-width:820px){body.rv{padding-inline-start:0;padding-bottom:55vh}.rv-panel{inset-block:auto 0;width:100%;height:55vh;border-inline-end:0;border-top:1px solid var(--border,#ddd)}}
  @media print{.rv-panel,.rv-badge{display:none!important}body.rv{padding:0}}
  </style>`);
  document.body.classList.add('rv');

  const h = (tag, attrs, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v != null) e.setAttribute(k, v); } for (const k of kids) if (k != null) e.append(k); return e; };
  const btn = (label, cls, onclick) => h('button', { type: 'button', class: 'btn sm ' + (cls || ''), onclick }, label);
  const note = (m) => { const t = document.getElementById('toasts'); if (!t) return alert(m); const x = h('div', { class: 'toast', role: 'status' }, h('span', {}, m)); t.append(x); setTimeout(() => x.remove(), 4000); };
  const api = async (method, body, q) => { const r = await fetch(API + (q || ''), { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'تعذّر الحفظ'); return d; };

  // ---------- اللوحة ----------
  const count = h('small'), list = h('div', { class: 'rv-list' });
  const submitBtn = btn('إنهاء المراجعة وإرسالها للوكيل', 'primary', async () => {
    try { await saveDraft(); fb.submittedAt = (await api('POST', { action: fb.submittedAt ? 'reopen' : 'submit' })).submittedAt; paint(); note(fb.submittedAt ? 'أُرسلت الملاحظات. اطلب من Hussein تطبيقها.' : 'أُعيد فتح المراجعة'); } catch (e) { note(e.message); }
  });
  const to = h('div', { class: 'to' }), text = h('textarea', { placeholder: 'اكتب ملاحظتك، أو اضغط «تحدّث» وقلها بصوتك…', 'aria-label': 'الملاحظة' });
  const live = h('div', { class: 'rv-live', 'aria-live': 'polite' });
  const talk = btn('🎙 تحدّث', '', () => { if (!cur && !voice.on) return note('اختر قسماً أولاً'); voice.toggle(); });
  const save = btn('حفظ الملاحظة', 'primary', () => saveDraft(true));
  const overall = btn('ملاحظة عامة', 'ghost', () => target({ sid: '__overall', section: 'ملاحظة عامة على التقرير' }));
  const cancel = btn('مسح', 'ghost', () => { voice.stop(); reset(); });
  document.body.append(h('aside', { class: 'rv-panel noprint', 'aria-label': 'ملاحظات المراجعة' },
    h('div', { class: 'rv-head' }, h('b', {}, 'مراجعة التقرير'), h('small', {}, 'انقر أي قسم في التقرير لتكتب أو تقول ملاحظتك عليه. ظلّل نصاً قبل النقر لاقتباسه.'), h('div', { class: 'rv-row' }, count, submitBtn)),
    list,
    h('div', { class: 'rv-ed' }, to, text, live, h('div', { class: 'rv-row' }, talk, save, overall, cancel))));

  // ---------- الملاحظة الحالية ----------
  let cur = null; const clips = [];         // cur = { id?, sid, section, quote }; clips = تسجيلات لم تُرفع بعد
  const voice = window.RBTalk(text, live, talk, clips, note, 'اضغط «حفظ الملاحظة»');
  function target(t) {
    if (cur && (text.value.trim() || clips.length) && !cur.id && t.sid !== cur.sid) saveDraft();
    cur = Object.assign({}, t); clips.length = 0;
    if (!t.id) text.value = '';
    to.replaceChildren('على: ', h('b', {}, t.section || 'قسم'), t.quote ? h('div', {}, h('q', {}, t.quote.slice(0, 160))) : '');
    document.querySelectorAll('#pages .rv-on').forEach((e) => e.classList.remove('rv-on'));
    document.querySelectorAll('#pages [data-sid="' + CSS.escape(t.sid) + '"]').forEach((e) => e.classList.add('rv-on'));
    text.focus();
  }
  function reset() { cur = null; clips.length = 0; text.value = ''; live.textContent = ''; to.textContent = 'انقر قسماً في التقرير، أو «ملاحظة عامة».'; document.querySelectorAll('#pages .rv-on').forEach((e) => e.classList.remove('rv-on')); }
  async function saveDraft(explicit) {
    if (!cur) { if (explicit) note('اختر قسماً أولاً'); return; }
    if (!text.value.trim() && !clips.length) { if (explicit) note('الملاحظة فارغة'); return; }
    try {
      const c = await api('POST', { comment: { id: cur.id, sid: cur.sid, section: cur.section, quote: cur.quote || '', text: text.value.trim() } });
      for (const b of clips.splice(0)) {
        const r = await fetch(API + '/audio?cid=' + c.id, { method: 'POST', headers: { 'Content-Type': b.type.split(';')[0] }, body: b });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'تعذّر رفع التسجيل');
      }
      reset(); await load(); note('حُفظت الملاحظة');
    } catch (e) { note(e.message); }
  }

  // ---------- نقر الأقسام ----------
  document.addEventListener('click', (e) => {
    const s = e.target.closest('#pages [data-sid]');
    if (!s || e.target.closest('a,button,input,textarea,audio')) return;
    const sel = String(window.getSelection() || '').trim();
    target({ sid: s.dataset.sid, section: s.dataset.title || 'قسم بلا عنوان', quote: sel && s.contains(window.getSelection().anchorNode) ? sel.slice(0, 1000) : '' });
  });

  // ---------- القائمة والشارات ----------
  function paint() {
    const open = fb.comments.filter((c) => c.status === 'open').length;
    count.textContent = fb.comments.length + ' ملاحظة · ' + open + ' بانتظار التطبيق' + (fb.submittedAt ? ' · أُرسلت للوكيل' : '');
    submitBtn.textContent = fb.submittedAt ? 'إعادة فتح المراجعة' : 'إنهاء المراجعة وإرسالها للوكيل';
    list.replaceChildren(...(fb.comments.length ? fb.comments.slice().reverse().map((c) => h('div', { class: 'rv-c ' + c.status },
      h('div', { class: 'rv-row' }, h('span', { class: 'sec', onclick: () => { const s = document.querySelector('#pages [data-sid="' + CSS.escape(c.sid) + '"]'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, c.section || 'ملاحظة عامة'), h('span', { class: 'st' }, '· ' + (ST[c.status] || ''))),
      c.quote ? h('q', {}, c.quote) : null,
      c.text ? h('div', {}, c.text) : null,
      ...(c.voice || []).map((v) => h('audio', { controls: '', preload: 'none', src: API + '/audio/' + encodeURIComponent(v) })),
      c.reply ? h('div', { class: 'rep' }, 'الوكيل: ' + c.reply) : null,
      h('div', { class: 'rv-row' },
        btn('تعديل', 'ghost', () => { target({ id: c.id, sid: c.sid, section: c.section, quote: c.quote }); text.value = c.text; }),
        btn('حذف', 'ghost', async () => { if (!confirm('حذف هذه الملاحظة وتسجيلاتها؟')) return; try { await api('DELETE', null, '?cid=' + c.id); await load(); } catch (e) { note(e.message); } }))))
      : [h('div', { class: 'st' }, 'لا ملاحظات بعد.')]));
    document.querySelectorAll('#pages .rv-badge').forEach((b) => b.remove());
    const by = {};
    for (const c of fb.comments) (by[c.sid] = by[c.sid] || []).push(c);
    for (const [sid, cs] of Object.entries(by)) {
      const s = document.querySelector('#pages [data-sid="' + CSS.escape(sid) + '"]');
      if (!s) continue;
      if (getComputedStyle(s).position === 'static') s.style.position = 'relative';
      s.append(h('span', { class: 'rv-badge' + (cs.every((c) => c.status !== 'open') ? ' done' : ''), title: cs.length + ' ملاحظة' }, String(cs.length)));
    }
  }
  async function load() {
    const d = await api('GET'), s = JSON.stringify(d);
    if (s === sig) return;                  // لا تغيير: لا نعيد الرسم (حتى لا يتوقف تشغيل تسجيل)
    const agentActed = sig && d.comments.some((c) => c.status !== 'open' && !fb.comments.some((o) => o.id === c.id && o.status === c.status));
    fb = d; sig = s; paint();
    if (agentActed) note('طبّق الوكيل ملاحظات — أعد تحميل الصفحة لترى التقرير المعدّل');
  }
  reset();
  // فُتحت المراجعة من صفحة التقرير: ابدأ بالقسم الذي كان ظاهراً (أو النص المظلّل) دون تحريك الصفحة
  if (window.RV_START && window.RV_START.sid) target(window.RV_START);
  // ظلّل نصاً في أي قسم ← يصبح هو هدف الملاحظة مباشرة (بلا نقرة إضافية)
  document.addEventListener('mouseup', (e) => {
    if (e.target.closest('.rv-panel')) return;
    const sel = window.getSelection(), q = String(sel || '').trim();
    if (!q || !sel.anchorNode) return;
    const s = (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement).closest('#pages [data-sid]');
    if (s) target({ sid: s.dataset.sid, section: s.dataset.title || 'قسم بلا عنوان', quote: q.slice(0, 1000) });
  });
  // paginate.js يبني الصفحات بعد التحميل؛ ننتظره ثم نرسم الشارات، ثم نتابع ردود الوكيل كل 10 ثوانٍ
  const start = () => load().catch((e) => note(e.message));
  if (document.querySelector('#pages [data-sid]')) start(); else new MutationObserver((m, o) => { if (document.querySelector('#pages [data-sid]')) { o.disconnect(); start(); } }).observe(document.getElementById('pages'), { childList: true, subtree: true });
  setInterval(() => { if (!document.hidden && !voice.on) load().catch(() => {}); }, 10000);
})();
