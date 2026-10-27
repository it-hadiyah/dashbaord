/* اسم الملف عند الحفظ (PDF / Word / PowerPoint / HTML): «YYYYMMDD العنوان» بتاريخ يوم الحفظ.
   مشترك بين الخادم والمتصفح؛ وفي المتصفح يبدّل document.title أثناء الطباعة فقط، لأن Chrome/Edge يقترحان العنوان اسمًا لملف PDF. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RBF = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function docFileName(title, date) {
    const d = date || new Date(), p = (n) => String(n).padStart(2, '0');
    const t = String(title || 'تقرير').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120).replace(/[\s.]+$/, '') || 'تقرير';
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())} ${t}`;
  }
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    let saved = null;
    const on = () => { if (saved === null) { saved = document.title; document.title = docFileName((document.body && document.body.dataset.docTitle) || saved); } };
    const off = () => { if (saved !== null) { document.title = saved; saved = null; } };
    window.addEventListener('beforeprint', on); window.addEventListener('afterprint', off);
    const print = window.print;   // زر «طباعة / حفظ PDF» وCtrl+P كلاهما يمرّان من هنا
    window.print = function () { on(); return print.apply(window, arguments); };   // يُعاد العنوان عند afterprint (يقع حتى عند الإلغاء)
  }
  return { docFileName };
});
