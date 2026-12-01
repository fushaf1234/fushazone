/* محرك تمارين «العربية بين يديك»: يرسم التمارين التفاعلية، يصحّح تلقائيًا، يحفظ محليًا، ويسلّم إلى Firestore.
   الطالب يرى ✓/✗ فقط، والإدارة والمعلمة يرون الإجابات الصحيحة وإجابات الطلاب وملاحظاتهم. */
(function(){
  "use strict";
  var BOOK = 'abyy3';
  var D = window.ABYY3 || {};
  var S = { staff:false, user:null, db:null, name:'', review:null, viewing:null, checked:{} };

  /* ---------- أدوات ---------- */
  function bare(s){ return String(s == null ? '' : s).replace(/[ً-ْٰـ]/g, '').replace(/[«»"'﴿﴾().,،؛;:!؟?]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function loose(s){ return bare(s).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').split(' ').map(function(w){ return w.replace(/^(و|ف)?(ال)/, '$1'); }).join(' '); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }
  function ar(n){ return String(n).replace(/[0-9]/g, function(d){ return '٠١٢٣٤٥٦٧٨٩'[d]; }); }
  function words(s){ return bare(s).split(' ').filter(Boolean).length; }
  var ROLE_C = ['#E9B949', '#F05252', '#4F9CF9', '#34D399'];

  /* ---------- آيات القرآن: تُجلب من alquran.cloud ولا تُكتب باليد ----------
     الصيغة: { q:'3:31' } الآية كاملة · { q:'2:7', s:7, n:3 } من الكلمة ٧ ثلاث كلمات · { q:'65:1', a:'لعل الله', n:6 } من أول موضع يطابق a (و o: إزاحة بعده، و h: كلمة تُعرض بعد الآية) */
  var QC = {};
  function isQ(x){ return !!(x && typeof x === 'object' && !Array.isArray(x) && x.q); }
  function qKey(x){ return x.q + '|' + (x.s || '') + '|' + (x.a || '') + '|' + (x.o || '') + '|' + (x.n || '') + '|' + (x.h || ''); }
  function sk(w){ return loose(String(w).replace(/[\u0653-\u065F\u06D6-\u06ED]/g, '')); }
  function qAyah(ref){
    if(QC[ref]) return QC[ref];
    var ls = 'fz_q_' + ref, t = null; try { t = localStorage.getItem(ls); } catch(e){}
    QC[ref] = t ? Promise.resolve(t) : fetch('https://api.alquran.cloud/v1/ayah/' + ref + '/quran-uthmani').then(function(r){ return r.json(); }).then(function(j){
      var x = j && j.data && j.data.text; if(!x) throw new Error('q'); try { localStorage.setItem(ls, x); } catch(e){} return x; });
    QC[ref].catch(function(){ delete QC[ref]; });
    return QC[ref];
  }
  function qWords(x){
    return qAyah(x.q).then(function(t){
      var w = t.split(/\s+/).filter(function(v){ return /[\u0621-\u063A\u0641-\u064A\u0671]/.test(v); }), st = 0;
      if(x.s) st = x.s - 1;
      else if(x.a){ var an = x.a.split(' ').map(sk); for(var i = 0; i + an.length <= w.length; i++){ if(an.every(function(v, j){ return sk(w[i + j]) === v; })){ st = i + (x.o || 0); break; } } }
      return w.slice(st, x.n ? st + x.n : w.length);
    });
  }
  function qSpan(x){ return '<span class="qv" data-qk="' + esc(qKey(x)) + '">﴿ … ﴾</span>'; }
  function txt(x){ return isQ(x) ? qSpan(x) : esc(x); }

  /* ---------- التخزين ---------- */
  var cache = {};
  function lsKey(u){ return 'fz_' + BOOK + '_u' + u; }
  function getAns(u){
    if(S.viewing) return S.viewing.answers || {};
    if(!cache[u]){ try { cache[u] = JSON.parse(localStorage.getItem(lsKey(u)) || '{}'); } catch(e){ cache[u] = {}; } }
    return cache[u];
  }
  function setAns(u, k, v){ if(S.viewing) return; var a = getAns(u); a[k] = v; try { localStorage.setItem(lsKey(u), JSON.stringify(a)); } catch(e){} }
  function docId(u){ return S.user.uid + '_u' + u; }

  /* ---------- التصحيح ---------- */
  function isAuto(ex, it){
    if(ex.type === 'tf' || ex.type === 'mcq' || ex.type === 'sel' || ex.type === 'tag') return true;
    if(ex.type === 'text') return !!(it[1] && it[1].length);
    return false;
  }
  function right(ex, it, a){
    if(a === undefined || a === null || a === '') return false;
    switch(ex.type){
      case 'tf': return a === it[1];
      case 'mcq': return a === it[2];
      case 'sel': return a === it[1];
      case 'text': var f = ex.strict ? bare : loose; return it[1].some(function(x){ return f(x) === f(a); });
      case 'tag':
        var want = it[1], ks = Object.keys(want), got = a || {};
        if(Object.keys(got).length !== ks.length) return false;
        return ks.every(function(k){ return got[k] === want[k]; });
    }
    return false;
  }
  function keyOf(l, ex, i){ return l + '.' + ex.id + '.' + i; }
  // علامات المعلمة اليدوية تتقدّم على التصحيح الآلي
  function marks(){ return S.viewing ? ((S.viewing.review = S.viewing.review || {}).marks = (S.viewing.review.marks || {})) : ((S.review && S.review.marks) || {}); }
  function eff(ex, it, k, v, mk){ if(mk[k] !== undefined) return mk[k] === 1; if(isAuto(ex, it)) return right(ex, it, v); return null; }
  function grade(u, answers, mk){
    var U = D[u], g = 0, m = 0, pend = 0; mk = mk || {};
    Object.keys(U.lessons).forEach(function(l){ U.lessons[l].forEach(function(ex){ if(ex.type === 'oral') return;
      ex.items.forEach(function(it, i){ var k = keyOf(l, ex, i), r = eff(ex, it, k, answers[k], mk); m++; if(r === true) g++; else if(r === null) pend++; }); }); });
    return { got:g, max:m, pend:pend };
  }
  function unitScore(u){
    var U = D[u], got = 0, max = 0, done = 0, total = 0, a = getAns(u);
    if(!U) return null;
    Object.keys(U.lessons).forEach(function(l){
      U.lessons[l].forEach(function(ex){
        if(ex.type === 'oral') return;
        ex.items.forEach(function(it, i){
          var k = keyOf(l, ex, i), v = a[k]; total++;
          if(v !== undefined && v !== '' && !(v && typeof v === 'object' && !Object.keys(v).length)) done++;
          if(isAuto(ex, it)){ max++; if(right(ex, it, v)) got++; }
        });
      });
    });
    return { got:got, max:max, done:done, total:total };
  }

  /* ---------- الرسم ---------- */
  function exHtml(u, l, ex){
    var a = getAns(u), ro = !!S.viewing, chk = S.checked[u + '.' + l + '.' + ex.id] || ro || !!S.review;
    var h = '<article class="ex" data-ex="' + ex.id + '" data-l="' + l + '"><header class="ex-h"><h3>' + esc(ex.t) + '</h3>' +
      (ex.type !== 'oral' && ex.type !== 'open' ? '<span class="ex-score" data-score></span>' : '') + '</header>';
    if(ex.type === 'tag') h += '<div class="legend">' + ex.roles.map(function(r, ri){ return '<span><i style="background:' + ROLE_C[ri] + '"></i>' + esc(r) + '</span>'; }).join('') + '</div>';
    if(ex.type === 'sel' && ex.opts.length > 4) h += '<div class="bankline">' + ex.opts.map(function(o){ return '<span>' + esc(o) + '</span>'; }).join('') + '</div>';
    h += '<div class="ex-b">';
    ex.items.forEach(function(it, i){
      var k = keyOf(l, ex, i), v = a[k], n = '<span class="n">' + ar(i + 1) + '</span>';
      var auto = isAuto(ex, it), cls = '', mk = marks();
      if(ex.type !== 'oral'){ var r = (chk || mk[k] !== undefined) ? eff(ex, it, k, v, mk) : null; if(!chk && mk[k] === undefined) r = null; if(r !== null) cls = r ? ' ok' : ' no'; }
      h += '<div class="it' + cls + '" data-k="' + k + '">';
      if(ex.type === 'tf'){
        h += n + '<p class="q">' + txt(it[0]) + '</p><div class="tf"><button type="button" data-v="1" class="' + (v === 1 ? 'on' : '') + '">✓</button><button type="button" data-v="0" class="' + (v === 0 ? 'on' : '') + '">✗</button></div>';
        if(ex.fix){ h += '<input class="fix" type="text" data-fix="' + k + '.fix" placeholder="✏️ التصحيح (إن كانت خطأ)" value="' + esc(a[k + '.fix'] || '') + '"' + (ro ? ' readonly' : '') + '>'; }
      } else if(ex.type === 'mcq'){
        h += n + '<p class="q">' + txt(it[0]) + '</p><div class="ch">' + it[1].map(function(o, oi){ return '<button type="button" data-v="' + oi + '" class="' + (v === oi ? 'on' : '') + '"><b>' + 'أبج'[oi] + '</b>' + esc(o) + '</button>'; }).join('') + '</div>';
      } else if(ex.type === 'sel'){
        h += n + '<p class="q">' + txt(it[0]) + '</p><select data-sel' + (ro ? ' disabled' : '') + '><option value="">— اختر —</option>' + ex.opts.map(function(o){ return '<option' + (v === o ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>';
      } else if(ex.type === 'text'){
        h += n + '<p class="q">' + txt(it[0]) + '</p><input type="text" data-txt value="' + esc(v || '') + '" placeholder="اكتب إجابتك"' + (ro ? ' readonly' : '') + ' autocomplete="off">';
        if(!auto) h += '<span class="pend" title="تراجعها المعلمة">👩‍🏫</span>';
      } else if(ex.type === 'tag'){
        var got = v || {};
        h += n + (isQ(it[0]) ? '<div class="toks qv" data-qk="' + esc(qKey(it[0])) + '" data-qtok="1">﴿ … ﴾</div>' : '<div class="toks">' + toks(ex, it[0], got) + '</div>');
      } else if(ex.type === 'open'){
        h += '<textarea data-txt rows="9" placeholder="اكتب هنا…"' + (ro ? ' readonly' : '') + '>' + esc(v || '') + '</textarea><div class="wc"><span data-wc>' + ar(words(v)) + '</span> / ' + ar(ex.min) + ' كلمة على الأقل</div>';
      } else if(ex.type === 'oral'){
        h += n + '<p class="q">' + esc(it) + '</p>';
      }
      if(S.staff && ex.type !== 'oral') h += '<div class="key"' + (ex.type === 'tag' && isQ(it[0]) ? ' data-qkey="' + esc(qKey(it[0])) + '"' : '') + '>✔ ' + esc(keyText(ex, it)) + '</div>';
      if(S.viewing && ex.type !== 'oral'){ var mv = marks()[k]; h += '<div class="mk"><span>تصحيحك:</span><button type="button" data-mk="1" class="' + (mv === 1 ? 'on' : '') + '">✓ صح</button><button type="button" data-mk="0" class="' + (mv === 0 ? 'on' : '') + '">✗ خطأ</button>' + (mv !== undefined ? '<button type="button" data-mk="x">↺ آلي</button>' : '') + '</div>'; }
      h += '</div>';
    });
    h += '</div>';
    if(ex.type === 'oral') h += '<p class="ex-note">🗣️ يُنفَّذ في الحصة مع الزميل أو المعلمة.</p>';
    else if(!ro && !S.staff) h += '<div class="ex-f"><button type="button" class="btn-check" data-check="1">✨ تحقّق من إجاباتي</button></div>';
    return h + '</article>';
  }
  function toks(ex, words, got){ return words.map(function(w, wi){ var r = got[wi]; return '<button type="button" class="tok" data-w="' + wi + '"' + (r !== undefined ? ' style="--rc:' + ROLE_C[r] + '" data-r="' + esc(ex.roles[r]) + '"' : '') + '>' + esc(w) + '</button>'; }).join(''); }
  function tagKey(ex, it, words){ return Object.keys(it[1]).map(function(w){ return ex.roles[it[1][w]] + ': ' + (words ? words[w] : '﴿…﴾'); }).join(' · '); }
  // يملأ الآيات بعد الرسم
  function fillQ(root, u){
    var a = getAns(u);
    root.querySelectorAll('[data-qk]').forEach(function(el){
      if(el.__q) return; el.__q = true;
      var itEl = el.closest('.it'), exEl = el.closest('.ex'), ex = find(u, exEl.dataset.l, exEl.dataset.ex), i = [].indexOf.call(itEl.parentNode.children, itEl), it = ex.items[i];
      qWords(it[0]).then(function(w){
        if(el.dataset.qtok){ el.innerHTML = toks(ex, w, a[itEl.dataset.k] || {}); el.classList.remove('qv'); var kd = itEl.querySelector('[data-qkey]'); if(kd) kd.textContent = '✔ ' + tagKey(ex, it, w); }
        else el.textContent = '﴿' + w.join(' ') + '﴾' + (it[0].h ? '  ← ' + it[0].h : '');
      }, function(){ el.__q = false; el.textContent = '⚠️ تعذّر تحميل الآية، حدّث الصفحة'; });
    });
  }
  function keyText(ex, it){
    switch(ex.type){
      case 'tf': return (it[1] ? '✓ صحيحة' : '✗ خطأ') + (it[2] ? ' — ' + it[2] : '');
      case 'mcq': return it[1][it[2]];
      case 'sel': return it[1];
      case 'text': return it[2] || (it[1] ? it[1][0] : 'تراجعها المعلمة');
      case 'tag': return tagKey(ex, it, isQ(it[0]) ? null : it[0]);
      case 'open': return 'إجابة حرة تراجعها المعلمة (' + ex.min + ' كلمة على الأقل)';
    }
    return '';
  }
  function paintScore(root, u){
    root.querySelectorAll('.ex').forEach(function(exEl){
      var sp = exEl.querySelector('[data-score]'); if(!sp) return;
      var l = exEl.dataset.l, ex = find(u, l, exEl.dataset.ex);
      var shown = S.checked[u + '.' + l + '.' + ex.id] || S.viewing; if(!shown){ sp.textContent = ''; return; }
      var a = getAns(u), g = 0, m = 0, mk = marks();
      ex.items.forEach(function(it, i){ var k = keyOf(l, ex, i), r = eff(ex, it, k, a[k], mk); if(r !== null || S.viewing){ m++; if(r === true) g++; } });
      sp.textContent = m ? ar(g) + ' / ' + ar(m) : '👩‍🏫';
      sp.className = 'ex-score' + (m && g === m ? ' full' : '');
    });
  }
  function find(u, l, id){ return D[u].lessons[l].filter(function(e){ return e.id === id; })[0]; }

  function lessonHtml(u, l){
    var U = D[u], list = U && U.lessons[l]; if(!list) return '';
    var h = '<section class="stage" data-u="' + u + '"><div class="stage-glow"></div>';
    if(S.viewing) h += '<div class="viewing">👁️ تعرض الآن إجابات: <b>' + esc(S.viewing.name || S.viewing.email || '') + '</b> <button type="button" data-unview>إغلاق</button></div>';
    if(U.rules && U.rules[l]) h += '<div class="rulebox"><b>📌 القاعدة</b><p>' + esc(U.rules[l]) + '</p></div>';
    var part = 0;
    list.forEach(function(ex){
      if(ex.part && ex.part !== part){ part = ex.part; h += '<div class="part-h">🎧 القسم ' + (part === 1 ? 'الأول' : 'الثاني') + '</div>'; }
      h += exHtml(u, l, ex);
    });
    h += submitBar(u) + '</section>';
    return h;
  }
  function submitBar(u){
    if(S.viewing) return reviewBox(u);
    if(S.staff) return '<div class="subbar staff">🔐 أنتِ في وضع الإدارة/المعلمة: الإجابات الصحيحة ظاهرة باللون الأخضر. لعرض إجابات طالب افتحي «📥 إجابات الطلاب» من الصفحة الرئيسية.</div>';
    var sc = unitScore(u);
    return '<div class="subbar"><div class="prog"><div style="width:' + Math.round(sc.done / Math.max(1, sc.total) * 100) + '%"></div></div>' +
      '<span>أنجزت ' + ar(sc.done) + ' من ' + ar(sc.total) + ' سؤالًا في ' + (u > 8 ? 'الاختبار' : 'الوحدة') + '</span>' +
      '<button type="button" class="btn-sub" data-submit="' + u + '">📤 ' + (u > 8 ? 'تسليم الاختبار للمعلمة' : 'تسليم واجب الوحدة للمعلمة') + '</button><span class="subnote" data-subnote></span>' +
      (S.review ? '<div class="review-in">👩‍🏫 تصحيح المعلمة — الدرجة: ' + esc(S.review.grade || (ar(S.review.score || 0) + ' / ' + ar(S.review.max || 0))) + (S.review.note ? '<br>📝 ' + esc(S.review.note) : '') + '</div>' : '') + '</div>';
  }
  function reviewBox(u){
    var r = S.viewing.review || {}, gr = grade(u, S.viewing.answers || {}, marks());
    return '<div class="subbar staff"><div data-total>📊 الدرجة الحالية: ' + ar(gr.got) + ' / ' + ar(gr.max) + (gr.pend ? ' — ⏳ بانتظار تصحيحك: ' + ar(gr.pend) + ' سؤال' : ' — ✅ اكتمل التصحيح') + '</div>' +
      '<div style="font-size:13px;opacity:.85">التصحيح الآلي يضع ✓/✗ تلقائيًا، ويمكنك تغيير أي سؤال بزرّي «✓ صح / ✗ خطأ»، والأسئلة المفتوحة تصحّحينها بنفسك.</div>' +
      '<label>ملاحظة للطالب<textarea data-rnote rows="3">' + esc(r.note || '') + '</textarea></label>' +
      '<label>الدرجة النهائية (اتركيها فارغة لتُحسب تلقائيًا)<input type="text" data-rgrade value="' + esc(r.grade || '') + '" placeholder="' + ar(gr.got) + ' / ' + ar(gr.max) + '"></label>' +
      '<button type="button" class="btn-sub" data-rsave="' + u + '">💾 حفظ المراجعة</button><span class="subnote" data-subnote></span></div>';
  }

  /* ---------- التفاعل ---------- */
  function bind(root, u, rerender){
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function(es){ es.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold:.08 }) : null;
    root.querySelectorAll('.ex, .it').forEach(function(el){ if(io) io.observe(el); else el.classList.add('in'); });
    paintScore(root, u); fillQ(root, u);
    if(root.__bound) return; root.__bound = true;
    root.addEventListener('click', function(e){
      var t = e.target.closest('button'); if(!t) return;
      var it = t.closest('.it'), k = it && it.dataset.k;
      if(t.hasAttribute('data-unview')){ S.viewing = null; rerender(); return; }
      if(S.viewing && t.dataset.mk !== undefined && k){
        var mk = marks(); if(t.dataset.mk === 'x') delete mk[k]; else mk[k] = +t.dataset.mk;
        var ex0 = find(u, t.closest('.ex').dataset.l, t.closest('.ex').dataset.ex), i0 = [].indexOf.call(it.parentNode.children, it);
        var tmp = document.createElement('div'); tmp.innerHTML = exHtml(u, t.closest('.ex').dataset.l, ex0);
        var fresh = tmp.querySelectorAll('.it')[i0]; fresh.classList.add('in'); it.replaceWith(fresh); fillQ(root, u);
        paintScore(root, u); var tot = root.querySelector('[data-total]'); if(tot){ var gr = grade(u, S.viewing.answers || {}, mk); tot.textContent = '📊 الدرجة الحالية: ' + ar(gr.got) + ' / ' + ar(gr.max) + (gr.pend ? ' — ⏳ بانتظار تصحيحك: ' + ar(gr.pend) + ' سؤال' : ' — ✅ اكتمل التصحيح'); }
        return;
      }
      if(S.viewing && !t.dataset.rsave) return;
      if(k && t.dataset.v !== undefined){ setAns(u, k, +t.dataset.v); t.parentNode.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b === t); }); it.classList.remove('ok', 'no'); return; }
      if(k && t.dataset.w !== undefined){
        var exEl = t.closest('.ex'), ex = find(u, exEl.dataset.l, exEl.dataset.ex), a = Object.assign({}, getAns(u)[k] || {}), w = t.dataset.w;
        var r = a[w] === undefined ? 0 : a[w] + 1; if(r >= ex.roles.length) delete a[w]; else a[w] = r;
        setAns(u, k, a);
        if(a[w] === undefined){ t.removeAttribute('style'); t.removeAttribute('data-r'); } else { t.style.setProperty('--rc', ROLE_C[a[w]]); t.setAttribute('data-r', ex.roles[a[w]]); }
        it.classList.remove('ok', 'no'); return;
      }
      if(t.dataset.check){
        var exEl2 = t.closest('.ex'), l = exEl2.dataset.l, ex2 = find(u, l, exEl2.dataset.ex);
        S.checked[u + '.' + l + '.' + ex2.id] = true;
        var a2 = getAns(u), g = 0, m = 0;
        exEl2.querySelectorAll('.it').forEach(function(el, i){
          var itm = ex2.items[i]; if(!isAuto(ex2, itm)) return; m++;
          var ok = right(ex2, itm, a2[el.dataset.k]); if(ok) g++;
          el.classList.remove('ok', 'no'); void el.offsetWidth; el.classList.add(ok ? 'ok' : 'no');
        });
        paintScore(root, u);
        if(m && g === m) burst(exEl2);
        return;
      }
      if(t.dataset.submit){ submit(u, root); return; }
      if(t.dataset.rsave){ saveReview(u, root); return; }
    });
    root.addEventListener('input', function(e){
      var el = e.target, it = el.closest('.it'); if(!it || S.viewing) return;
      if(el.dataset.fix){ setAns(u, el.dataset.fix, el.value); return; }
      if(el.hasAttribute('data-txt')){ setAns(u, it.dataset.k, el.value); it.classList.remove('ok', 'no'); var wc = it.querySelector('[data-wc]'); if(wc) wc.textContent = ar(words(el.value)); }
    });
    root.addEventListener('change', function(e){
      var el = e.target, it = el.closest('.it'); if(!it || S.viewing) return;
      if(el.hasAttribute('data-sel')){ setAns(u, it.dataset.k, el.value); it.classList.remove('ok', 'no'); }
    });
  }
  function burst(el){
    var b = document.createElement('div'); b.className = 'burst';
    for(var i = 0; i < 18; i++){ var s = document.createElement('i'); s.style.setProperty('--a', (i * 20) + 'deg'); s.style.background = ROLE_C[i % 3]; b.appendChild(s); }
    el.appendChild(b); setTimeout(function(){ b.remove(); }, 1100);
  }
  function note(root, msg, bad){ var n = root.querySelector('[data-subnote]'); if(n){ n.textContent = msg; n.style.color = bad ? '#FCA5A5' : '#86EFAC'; } }

  function submit(u, root){
    if(!S.user || !S.db){ note(root, 'سجّل دخولك أولًا ليصل الواجب إلى المعلمة.', true); return; }
    var sc = unitScore(u);
    note(root, '⏳ جارٍ التسليم…');
    S.db.collection('abyyHomework').doc(docId(u)).set({
      uid:S.user.uid, name:S.name || S.user.displayName || '', email:S.user.email || '', book:BOOK, unit:u,
      answers:getAns(u), auto:sc.got, autoMax:sc.max, submitted:true, updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    }).then(function(){ note(root, '✅ تم التسليم! تستطيع التعديل والتسليم مرة أخرى في أي وقت.'); }, function(err){ note(root, '⚠️ تعذّر التسليم: ' + (err && err.code || ''), true); });
  }
  function saveReview(u, root){
    var v = S.viewing; if(!v || !S.db) return;
    var mk = marks(), gr = grade(u, v.answers || {}, mk);
    var r = { note:root.querySelector('[data-rnote]').value, grade:root.querySelector('[data-rgrade]').value, marks:mk, score:gr.got, max:gr.max, pending:gr.pend,
      uid:v.uid, name:v.name || '', email:v.email || '', unit:u, book:BOOK, by:S.user.uid, at:firebase.firestore.FieldValue.serverTimestamp() };
    S.db.collection('abyyHomeworkReview').doc(v.uid + '_u' + u).set(r).then(function(){ v.review = r; note(root, '✅ حُفظت المراجعة، وسيراها الطالب.'); }, function(err){ note(root, '⚠️ ' + (err && err.code || ''), true); });
  }

  /* ---------- لوحة إجابات الطلاب (للإدارة والمعلمة) ---------- */
  function listSubmissions(){
    if(!S.db) return Promise.resolve([]);
    return S.db.collection('abyyHomework').where('book', '==', BOOK).get().then(function(q){
      var arr = []; q.forEach(function(d){ arr.push(d.data()); });
      arr.sort(function(a, b){ return ((b.updatedAt && b.updatedAt.seconds) || 0) - ((a.updatedAt && a.updatedAt.seconds) || 0); });
      return arr;
    });
  }
  function listResults(){
    if(!S.db) return Promise.resolve({ subs:[], revs:{} });
    return Promise.all([listSubmissions(), S.db.collection('abyyHomeworkReview').get().then(function(q){ var m = {}; q.forEach(function(d){ m[d.id] = d.data(); }); return m; })])
      .then(function(r){ return { subs:r[0], revs:r[1] }; });
  }
  function openSubmission(sub){
    S.viewing = sub;
    return S.db.collection('abyyHomeworkReview').doc(sub.uid + '_u' + sub.unit).get().then(function(d){ sub.review = d.exists ? d.data() : null; }, function(){});
  }

  /* ---------- البدء ---------- */
  function init(){
    if(!window.FZAccess || !FZAccess.session) return Promise.resolve();
    return FZAccess.session().then(function(s){
      S.staff = s.tier === 'staff'; S.user = s.user; S.db = s.db;
      if(!S.user || !S.db) return;
      return S.db.collection('users').doc(S.user.uid).get().then(function(d){ var x = d.exists ? d.data() : {}; S.name = x.name || x.fullName || x.displayName || S.user.displayName || ''; }, function(){});
    });
  }
  function loadMine(u){
    if(!S.user || !S.db || S.staff) return Promise.resolve();
    var p1 = S.db.collection('abyyHomework').doc(docId(u)).get().then(function(d){
      if(d.exists){ var remote = d.data().answers || {}, local = getAns(u); Object.keys(remote).forEach(function(k){ if(local[k] === undefined) local[k] = remote[k]; }); try { localStorage.setItem(lsKey(u), JSON.stringify(local)); } catch(e){} }
    }, function(){});
    var p2 = S.db.collection('abyyHomeworkReview').doc(docId(u)).get().then(function(d){ S.review = d.exists ? d.data() : null; }, function(){ S.review = null; });
    return Promise.all([p1, p2]);
  }

  window.ABHW = { has:function(u, l){ return !!(D[u] && (l === undefined || D[u].lessons[l])); }, pages:function(u, l){ return D[u] && D[u].pages ? D[u].pages[l] : null; },
    lessonHtml:lessonHtml, bind:bind, unitScore:unitScore, init:init, loadMine:loadMine, listSubmissions:listSubmissions, listResults:listResults, openSubmission:openSubmission, grade:grade,
    state:S, esc:esc, ar:ar };
})();
