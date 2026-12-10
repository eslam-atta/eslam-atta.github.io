/* الميزان — قسم الشكاوي
   بيشتغل مع محرّك الأدلة (directory.js): التسجيل هناك، والرسم هنا.
   القاعدة: مفيش رابط أو رقم أو مدة مخترعة. اللي الجهة منشوراه بنقله، واللي مش منشور بنقوله صريح.
   والتطبيق بيجهّز ويوجّه بس، الإرسال من المستخدم. */
(function(){
'use strict';

var AR_DATE = null;
try { AR_DATE = new Intl.DateTimeFormat('ar-EG-u-nu-latn',{day:'numeric',month:'long',year:'numeric'}); } catch(e){ AR_DATE = null; }

function esc(s){
  return String(s==null?'':s).replace(/[&<>"']/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}
function fmtDate(v){
  if (!v) return '';
  var p = String(v).slice(0,10).split('-');
  if (p.length === 3 && AR_DATE){
    var d = new Date(+p[0], +p[1]-1, +p[2]);
    if (!isNaN(d)) return AR_DATE.format(d);
  }
  return String(v);
}
function norm(s){
  return String(s==null?'':s).toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g,'')
    .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
    .replace(/\s+/g,' ').trim();
}
function icon(){
  return '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 10h26a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H24l-9 8v-8h-4a3 3 0 0 1-3-3V13a3 3 0 0 1 3-3z"/><path d="M17 18h14M17 24h9"/></svg>';
}

var ONLINE = {
  yes:     {t:'التقديم أونلاين متاح', cls:'ok'},
  partial: {t:'التقديم أونلاين جزئي', cls:'mid'},
  no:      {t:'مفيش تقديم أونلاين منشور', cls:'no'},
  unknown: {t:'مش واضح إن كان فيه تقديم أونلاين', cls:'no'}
};

function chanHref(c){
  var v = c.value || '';
  if (/^https?:\/\//i.test(v)) return v;
  if (/^[\d\+\-\s()]{6,}$/.test(v)) return 'tel:'+v.replace(/\s/g,'');
  if (/@/.test(v)) return 'mailto:'+v;
  return '';
}

function chanHTML(c){
  var href = chanHref(c);
  var badge = c.verified
    ? '<span class="tag" style="color:var(--gold)">اتأكدنا منه</span>'
    : '<span class="tag" style="color:#e0a33a">غير قابل للتحقق اليوم</span>';
  var val = href
    ? '<a href="'+esc(href)+'" target="_blank" rel="noopener" class="ltr" style="word-break:break-all">'+esc(c.value)+'</a>'
    : '<span class="ltr" style="word-break:break-all">'+esc(c.value)+'</span>';
  return '<div class="dircard" style="margin-top:10px">'+
    '<div class="dirrowmain"><div class="nm">'+esc(c.label)+'</div><div class="no">'+esc(c.type)+'</div></div>'+
    '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px">'+badge+val+'</div>'+
    (c.seen ? '<div class="dirhint" style="margin-top:8px">'+esc(c.seen)+'</div>' : '')+
    '</div>';
}

function listHTML(title, items, cls){
  if (!items || !items.length) return '';
  var li = [];
  for (var i=0;i<items.length;i++) li.push('<li>'+esc(items[i])+'</li>');
  return '<div class="field"><div class="k">'+esc(title)+'</div><ul class="'+esc(cls||'')+'" style="margin:6px 0 0;padding-inline-start:18px;font-size:13.5px;line-height:1.9">'+li.join('')+'</ul></div>';
}

/* ============ صفحة جهة ============ */
function authorityHTML(d, aid){
  var a = (d.auth || {})[aid];
  if (!a) return '<div class="wrap"><a class="back" href="#/s/complaints">‹ الشكاوي</a><div class="empty"><h4>الجهة مش موجودة في الدليل</h4><p>ارجع لقائمة الشكاوي واختار تاني.</p></div></div>';

  var on = ONLINE[a.online] || ONLINE.unknown;
  var h = '<div class="wrap">'+
    '<a class="back" href="#/s/complaints">‹ الشكاوي</a>'+
    '<div class="art-head"><h1>'+esc(a.name)+'</h1><div class="tags">'+
      '<span class="tag">'+esc(on.t)+'</span>'+
    '</div></div>';

  if (a.handles) h += '<div class="field" style="margin-top:14px"><div class="k">بتستقبل إيه</div><div class="v" style="font-size:13.5px">'+esc(a.handles)+'</div></div>';
  if (a.pick) h += '<div class="field"><div class="k">امتى تختارها</div><div class="v" style="font-size:13.5px">'+esc(a.pick)+'</div></div>';

  /* الشروط المطلوبة قبل الشكوى — قبل القالب بالترتيب */
  if (a.prereq && a.prereq.length){
    var items = [];
    for (var i=0;i<a.prereq.length;i++){
      items.push('<div class="dirnote" style="margin-top:8px"><b>'+esc(a.prereq[i].from)+':</b> '+esc(a.prereq[i].text)+'</div>');
    }
    h += '<div class="dirwarn" style="margin-top:14px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 3l9 16H3z"/><path d="M12 9v5M12 17.2v.1"/></svg><div><b>قبل ما تبعت الشكوى للجهة دي</b>'+
      '<div style="font-size:12.5px;margin-top:4px;opacity:.85">الجهة نفسها بتشترط الخطوات دي. نفّذها الأول، وإلا الشكوى ممكن تترفض.</div>'+
      items.join('')+'</div></div>';
  }

  /* القنوات */
  h += '<div class="sechead" style="margin-top:22px"><h2>قنوات التقديم</h2></div>';
  if (!a.channels || !a.channels.length){
    h += '<div class="empty"><h4>مفيش قناة منشورة للجهة دي</h4><p>الجهة مش ناشرة قناة شكاوى على صفحاتها الرسمية المفحوصة.</p></div>';
  } else {
    for (var c=0;c<a.channels.length;c++) h += chanHTML(a.channels[c]);
  }

  /* المدة */
  h += '<div class="field" style="margin-top:16px"><div class="k">مدة الرد</div><div class="v" style="font-size:13.5px">'+
    (a.timeline ? esc(a.timeline) : '<span class="nophone">مفيش مدة رد منشورة</span>')+'</div></div>';

  /* أونلاين */
  if (a.online_details) h += '<div class="field"><div class="k">التقديم أونلاين</div><div class="v" style="font-size:13.5px">'+esc(a.online_details)+'</div></div>';

  h += listHTML('اللي لازم يكون جاهز معاك', a.required);
  h += listHTML('بيانات الاستمارة', a.form_fields);

  /* القالب */
  if (a.template && a.template.body_ar){
    var body = a.template.body_ar;
    h += '<div class="sechead" style="margin-top:24px"><h2>نص الشكوى جاهز</h2></div>'+
      '<div class="dirhint" style="margin-top:6px">الميزان بيجهّز النص وبيوجّهك للقناة. <b>الإرسال منك انت</b> — التطبيق مش بيرسل ولا بيفتح حساب بدالك.</div>'+
      (a.template.title_ar ? '<div class="field" style="margin-top:12px"><div class="k">الموضوع</div><div class="v">'+esc(a.template.title_ar)+'</div></div>' : '')+
      '<div class="dircard" style="margin-top:10px"><pre id="cmpbody" style="white-space:pre-wrap;font-family:inherit;font-size:13px;line-height:2;margin:0">'+esc(body)+'</pre>'+
      '<div class="diracts" style="margin-top:12px"><button class="btn sm gold" type="button" data-copy="cmpbody">انسخ النص</button></div>'+
      '<div class="dirhint" style="margin-top:8px">بدّل الأقواس المربعة [ ] ببياناتك الحقيقية، وشيل أي سطر مش مناسب لك.</div></div>';
  }

  if (a.caveats && a.caveats.length) h += listHTML('خد بالك', a.caveats);

  /* المصادر */
  if (a.sources && a.sources.length){
    var s = [];
    for (var k=0;k<a.sources.length;k++){
      var src = a.sources[k];
      s.push('<li style="margin-top:6px">'+esc(src.name)+
        (src.url ? ' — <a class="ltr" href="'+esc(src.url)+'" target="_blank" rel="noopener" style="word-break:break-all">'+esc(src.url)+'</a>' : '')+'</li>');
    }
    h += '<details class="dirmore" style="margin-top:20px" open><summary>المصادر وتاريخ التحقق</summary>'+
      '<ul style="margin:8px 0 0;padding-inline-start:18px;font-size:12.5px;line-height:1.9">'+s.join('')+'</ul>'+
      '<div class="dirhint" style="margin-top:8px">اتفحصت يوم '+esc(fmtDate(d.v))+'</div></details>';
  }

  h += '<p style="font-size:11px;color:var(--dim);margin-top:22px;line-height:1.9">المواعيد والمهل المنقولة هي اللي الجهة ناشرها بس. أي حاجة مش منشورة مكتوب عنها كده. ده مش فتوى قانونية.</p>';
  return h + '</div>';
}

/* ============ الصفحة الرئيسية ============ */
function landingHTML(cfg, d){
  var h = '<div class="wrap">'+
    '<a class="back" href="#/">‹ الأقسام</a>'+
    '<div class="band"><div class="emw">'+icon()+'</div><div>'+
      '<h1>'+esc(cfg.title)+'</h1><p>'+esc(cfg.desc)+'</p>'+
      '<div class="meta">آخر تحقق: '+esc(fmtDate(d.v))+'</div>'+
    '</div></div>';

  if (d.notice) h += '<div class="dirwarn" style="margin-top:16px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 3l9 16H3z"/><path d="M12 9v5M12 17.2v.1"/></svg><div>'+esc(d.notice)+'</div></div>';

  h += '<div class="search" style="margin-top:16px"><input id="cmpq" type="search" placeholder="دوّر على جهة أو نوع شكوى…" autocomplete="off" aria-label="بحث"></div><div id="cmpres"></div>';

  var r = d.routing || [];
  h += '<div id="cmpbody">';
  h += '<div class="sechead" style="margin-top:20px"><h2>من إيه اللي حصل؟</h2></div>'+
       '<p class="dirhint" style="margin-top:6px">اختار أقرب حالة للي حصل لك، وإحنا نوديك للجهة الصح.</p>'+
       '<div class="dirlist" style="margin-top:12px">';
  for (var i=0;i<r.length;i++){
    var a = (d.auth||{})[r[i].id] || {};
    h += '<a class="dirrow reveal" href="#/s/complaints/a/'+encodeURIComponent(r[i].id)+'">'+
      '<div class="dirrowmain"><div class="nm">'+esc(r[i].case)+'</div>'+
      '<div class="no">'+esc(a.name||'')+'</div></div><span class="arw">‹</span></a>';
  }
  h += '</div>';

  /* كل الجهات */
  var ids = [];
  for (var id in d.auth) if (Object.prototype.hasOwnProperty.call(d.auth,id)) ids.push(id);
  ids.sort(function(x,y){ return String(d.auth[x].name).localeCompare(String(d.auth[y].name),'ar'); });
  h += '<div class="sechead" style="margin-top:26px"><h2>أو اختار الجهة بنفسها</h2></div><div class="dirlist" style="margin-top:12px">';
  for (var j=0;j<ids.length;j++){
    var au = d.auth[ids[j]];
    var on = ONLINE[au.online] || ONLINE.unknown;
    h += '<a class="dirrow reveal" href="#/s/complaints/a/'+encodeURIComponent(ids[j])+'">'+
      '<div class="dirrowmain"><div class="nm">'+esc(au.name)+'</div><div class="no">'+esc(on.t)+'</div></div><span class="arw">‹</span></a>';
  }
  h += '</div>';

  h += '<p style="font-size:11px;color:var(--dim);margin-top:22px;line-height:1.9">الميزان بيجهّز نص الشكوى ويوجّهك لقناة الجهة الرسمية. الإرسال منك انت، والتطبيق مش بيرسل ولا بيفتح حساب بدالك.</p>';
  return h + '</div></div>';
}

/* ============ البحث ============ */
function bindSearch(d){
  var q = document.getElementById('cmpq');
  if (!q || q.getAttribute('data-bound')) return;
  q.setAttribute('data-bound','1');
  q.addEventListener('input', function(){
    var res = document.getElementById('cmpres'), body = document.getElementById('cmpbody');
    if (!res || !body) return;
    var v = norm(this.value);
    if (v.length < 2){ res.innerHTML=''; body.style.display=''; return; }
    body.style.display = 'none';
    var out = [], n = 0, i, id;
    for (i=0;i<(d.routing||[]).length;i++){
      var rc = d.routing[i], au = (d.auth||{})[rc.id] || {};
      if (norm(rc.case + ' ' + au.name + ' ' + (au.handles||'')).indexOf(v) > -1){
        out.push('<a class="dirrow" href="#/s/complaints/a/'+encodeURIComponent(rc.id)+'">'+
          '<div class="dirrowmain"><div class="nm">'+esc(rc.case)+'</div><div class="no">'+esc(au.name||'')+'</div></div><span class="arw">‹</span></a>');
        n++;
      }
    }
    for (id in d.auth){
      if (!Object.prototype.hasOwnProperty.call(d.auth,id)) continue;
      var a = d.auth[id];
      if (norm(a.name + ' ' + (a.handles||'') + ' ' + (a.pick||'')).indexOf(v) > -1){
        out.push('<a class="dirrow" href="#/s/complaints/a/'+encodeURIComponent(id)+'">'+
          '<div class="dirrowmain"><div class="nm">'+esc(a.name)+'</div><div class="no">جهة</div></div><span class="arw">‹</span></a>');
        n++;
      }
    }
    if (!n){ res.innerHTML = '<div class="empty" style="margin-top:14px"><h4>مفيش نتايج</h4><p>جرّب اسم جهة أو نوع شكوى تاني.</p></div>'; return; }
    res.innerHTML = '<div class="dirlist" style="margin-top:14px">'+out.join('')+'</div>';
  });
}

/* ============ نسخ النص ============ */
document.addEventListener('click', function(e){
  var t = e.target;
  while (t && t !== document.body){
    if (t.getAttribute && t.getAttribute('data-copy')){
      var el = document.getElementById(t.getAttribute('data-copy'));
      if (!el) return;
      var txt = el.innerText || el.textContent || '';
      var done = function(){
        var old = t.textContent; t.textContent = 'اتنسخ ✓';
        setTimeout(function(){ t.textContent = old; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(txt).then(done, function(){ fallbackCopy(txt, done); });
      } else { fallbackCopy(txt, done); }
      return;
    }
    t = t.parentNode;
  }
});
function fallbackCopy(txt, done){
  try {
    var ta = document.createElement('textarea');
    ta.value = txt; ta.setAttribute('readonly','');
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    done();
  } catch(e){}
}

window.MIZAN_COMPLAINTS = {
  render: function(cfg, d, id){
    if (!d) return '<div class="wrap"><a class="back" href="#/">‹ الأقسام</a><div class="empty"><h4>البيانات لسه بتحمّل</h4><p>استنى لحظة وجرّب تاني.</p></div></div>';
    var parts = location.hash.replace(/^#/,'').split('/').filter(Boolean);
    var sub = parts.slice(2);
    if (sub[0] === 'a' && sub[1]) return authorityHTML(d, decodeURIComponent(sub[1]));
    return landingHTML(cfg, d);
  },
  bind: function(d){ if (d) bindSearch(d); }
};
})();
