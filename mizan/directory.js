/* الميزان — محرّك الأدلة الوطنية
   دليل واحد = ملف JSON + إعداد مسجَّل هنا. الشرطة الآن، والمحاكم والنيابات بعد كده
   بنفس الشكل بدون أي تعديل على المحرّك. */
(function(){
'use strict';

var REG = {};   /* id -> إعداد */
var DATA = {};  /* id -> بيانات محمّلة */
var LOAD = {};  /* id -> {state:'loading'|'ok'|'err', err:''} */

var ICONS = {
  police: '<path d="M24 6.5l14 5v11.4c0 9.1-5.9 15.6-14 19.1-8.1-3.5-14-10-14-19.1V11.5z"/><path d="M24 17.6l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1-5.4-2.9-5.4 2.9 1.1-6.1-4.5-4.3 6.1-.8z"/>',
  courts: '<path d="M8 40h32"/><path d="M15 40V16M33 40V16"/><path d="M11 16h26l-3-6H14z"/><circle cx="24" cy="25" r="3.4"/><path d="M24 28.4V34"/>',
  courts: '<path d="M8 40h32"/><path d="M15 40V16M33 40V16"/><path d="M11 16h26l-3-6H14z"/><circle cx="24" cy="25" r="3.4"/><path d="M24 28.4V34"/>',
  complaints: '<path d="M11 10h26a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H24l-9 8v-8h-4a3 3 0 0 1-3-3V13a3 3 0 0 1 3-3z"/><path d="M17 18h14M17 24h9"/>'
};

function icon(id){
  var p = ICONS[id];
  if (!p) return '';
  return '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
}

function esc(s){
  return String(s==null?'':s).replace(/[&<>"']/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}

var AR_DATE = null;
try { AR_DATE = new Intl.DateTimeFormat('ar-EG-u-nu-latn',{day:'numeric',month:'long',year:'numeric'}); } catch(e){ AR_DATE = null; }
function fmtDate(v){
  if (!v) return '';
  var p = String(v).slice(0,10).split('-');
  if (p.length === 3 && AR_DATE){
    var d = new Date(+p[0], +p[1]-1, +p[2]);
    if (!isNaN(d)) return AR_DATE.format(d);
  }
  return String(v);
}
function telHref(n){ return 'tel:' + String(n||'').replace(/[^0-9+]/g,''); }

/* تطبيع عربي للبحث: تشكيل، همزات، تاء مربوطة، ياء */
function norm(s){
  return String(s==null?'':s)
    .replace(/[\u064B-\u0652\u0640]/g,'')
    .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
    .replace(/\s+/g,' ')
    .toLowerCase()
    .trim();
}
function shortAddr(a){
  var parts = String(a||'').split(',').map(function(x){ return x.trim(); }).filter(Boolean);
  return parts.slice(0,2).join('، ');
}

var CSS = [
'.dircard{border:1px solid var(--line);border-radius:14px;background:var(--card);padding:12px 14px;margin-top:9px}',
'.dirnumhd{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:9px}',
'.dirnumhd b{font-family:var(--serif);font-size:16px;font-weight:700;color:var(--txt)}',
'.dirtels{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
'.dirtel{display:inline-flex;align-items:center;gap:6px}',
'.ttype{font-size:10.5px;color:var(--dim)}',
'.ltr{font-variant-numeric:tabular-nums;unicode-bidi:isolate;direction:ltr}',
'.dirnote{font-size:11.5px;color:var(--dim);margin-top:9px;line-height:1.85}',
'.srcline{font-size:11px;color:var(--dim);margin-top:9px;line-height:1.9;border-top:1px dashed var(--line);padding-top:8px}',
'.srcline a{color:var(--gold);border-bottom:1px dotted var(--gold3)}',
'.srcline b{color:var(--mut);font-weight:600}',
'.dirrow{display:flex;align-items:center;gap:10px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:var(--card);transition:.3s;margin-top:9px}',
'.dirrow:hover{border-color:var(--line2);background:var(--card2)}',
'.dirrowmain{flex:1;min-width:0;display:block}',
'.dirrow .nm{font-family:var(--serif);font-size:15.5px;line-height:1.55;color:var(--txt)}',
'.dirrow .no{font-size:11px;color:var(--dim);display:block;margin-top:3px;line-height:1.7}',
'.dirrow .arw{color:var(--gold);opacity:.5;font-size:18px;padding:2px 4px}',
'.dirflag{font-size:10px;border:1px solid var(--line);border-radius:999px;padding:2px 8px;color:var(--gold);background:rgba(198,146,63,.06);white-space:nowrap}',
'.dirflag.ok{color:#93b89e;border-color:rgba(147,184,158,.32);background:rgba(147,184,158,.07)}',
'.nophone{font-size:11px;color:var(--dim);border:1px dashed rgba(198,146,63,.2);border-radius:999px;padding:3px 9px;white-space:nowrap}',
'.dirstats{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}',
'.dirstats span{font-size:10.5px;color:var(--gold);border:1px solid var(--line);border-radius:999px;padding:1px 9px;background:rgba(198,146,63,.06)}',
'.dirlist{margin-top:10px}',
'.dirhint{font-size:11px;color:var(--dim);margin:8px 0 0;line-height:1.85}',
'.dirwarn{display:flex;gap:10px;align-items:flex-start;margin:14px 0 0;border:1px dashed var(--line2);border-radius:14px;background:linear-gradient(160deg,rgba(198,146,63,.10),rgba(198,146,63,.02));padding:12px 14px;font-size:12px;color:#e7d6b6;line-height:1.85}',
'.dirwarn svg{width:18px;height:18px;color:var(--gold2);flex:0 0 auto;margin-top:2px}',
'.diracts{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}',
'.diracts .btn{flex:1 1 auto}',
'.dirmore{margin-top:26px}',
'.dirmore summary{font-family:var(--serif);font-size:15.5px;color:var(--gold2);cursor:pointer;outline:none}',
'.dirmore ul{margin:12px 0 0;padding-inline-start:18px}',
'.dirmore li{font-size:12px;color:var(--mut);line-height:1.95;margin-bottom:5px}',
'.dirstatus{font-size:10px;border:1px solid;border-radius:999px;padding:2px 9px;white-space:nowrap;font-weight:600}',
'.dirstatus.confirmed{color:#93b89e;border-color:rgba(147,184,158,.34);background:rgba(147,184,158,.08)}',
'.dirstatus.conflict{color:#e2a07a;border-color:rgba(226,160,122,.42);background:rgba(226,160,122,.09)}',
'.dirstatus.secondary{color:#d9b06a;border-color:rgba(217,176,106,.34);background:rgba(217,176,106,.08)}',
'.dirstatus.maps{color:#93a9b8;border-color:rgba(147,169,184,.34);background:rgba(147,169,184,.08)}',
'.dirconflict{margin-top:12px;border:1px dashed rgba(226,160,122,.42);border-radius:14px;background:linear-gradient(160deg,rgba(226,160,122,.10),rgba(226,160,122,.02));padding:12px 14px;font-size:12px;color:#e8cdb8;line-height:1.85}',
'.dirconflict b{color:#f0c9a8}',
'.dirsk{border:1px solid var(--line);border-radius:14px;height:58px;margin-top:9px;background:linear-gradient(100deg,#14141a,#1c1c24,#14141a);background-size:220% 100%;animation:dirsk 1.3s linear infinite}',
'@keyframes dirsk{0%{background-position:120% 0}100%{background-position:-20% 0}}',
'@media(prefers-reduced-motion:reduce){.dirsk{animation:none}}'
].join('');

function mountCSS(){
  if (document.getElementById('dirCSS')) return;
  var s = document.createElement('style');
  s.id = 'dirCSS'; s.textContent = CSS;
  (document.head || document.documentElement).appendChild(s);
}

/* ============ تحميل ============ */
function load(id){
  var cfg = REG[id];
  if (!cfg || LOAD[id]) return;
  LOAD[id] = {state:'loading'};
  var url = cfg.file + '?v=' + (cfg.v || '1');
  fetch(url, {cache:'no-store'}).then(function(r){
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(function(d){
    DATA[id] = d; LOAD[id] = {state:'ok'};
    ready(id);
  }).catch(function(e){
    LOAD[id] = {state:'err', err:String((e && e.message) || e)};
    ready(id);
  });
}
function curDirId(){
  var h = location.hash.replace(/^#/,'');
  if (h.indexOf('s/') !== 0) return '';
  var parts = h.split('/').filter(Boolean);
  var id = parts[1] || '';
  return REG[id] ? id : '';
}
function paint(id){
  var app = document.getElementById('app');
  if (!app || !DATA[id] || curDirId() !== id) return;
  app.innerHTML = render(id);
  var rels = app.querySelectorAll('.reveal');
  for (var i=0;i<rels.length;i++){ rels[i].style.animation='none'; rels[i].style.opacity='1'; rels[i].classList.add('in'); }
  bind();
  if (window.MIZAN_COMPLAINTS) MIZAN_COMPLAINTS.bind(DATA[id]);
}
function watch(){
  var app = document.getElementById('app');
  if (!app || app.getAttribute('data-dirwatch')) return;
  app.setAttribute('data-dirwatch','1');
  if (typeof MutationObserver === 'undefined') return;
  var mo = new MutationObserver(function(){
    var id = curDirId();
    if (!id || !DATA[id]) return;
    var sk = app.querySelector('[data-dirskel]');
    if (sk) paint(id);
  });
  mo.observe(app, {childList:true});
}
function ready(id){
  var app = document.getElementById('app');
  if (!app) return;
  if (curDirId() !== id) return;
  if (app.querySelector('[data-dirskel]')) paint(id);
}

/* ============ مساعدات عرض ============ */
function srcLine(it){
  var s = it.source || [], names = [];
  for (var i=0;i<s.length;i++){
    var x = s[i];
    names.push(x.url ? '<a href="'+esc(x.url)+'" target="_blank" rel="noopener">'+esc(x.name || x.url)+'</a>' : esc(x.name||''));
  }
  var out = '';
  if (names.length) out += '<b>المصدر:</b> ' + names.join(' · ');
  if (it.verified_date) out += (out ? ' · ' : '') + '<b>تاريخ التحقق:</b> ' + esc(fmtDate(it.verified_date));
  if (!out) return '';
  return '<div class="srcline">' + out + '</div>';
}
function callBtn(p, cls){
  return '<a class="btn '+(cls||'gold')+' sm" href="'+esc(telHref(p.number))+'" aria-label="اتصل بـ '+esc(p.number)+'">'+
    '<span class="ltr">'+esc(p.number)+'</span></a>';
}
function phonesRow(it, inline){
  var ph = it.phones || it.numbers || [];
  if (!ph.length) return '<span class="nophone">مفيش رقم منشور</span>';
  var out = [];
  for (var i=0;i<ph.length;i++) out.push('<span class="dirtel">'+callBtn(ph[i])+'<span class="ttype">'+esc(ph[i].type||'')+'</span></span>');
  return out.join('');
}
function mapBtn(it){
  var m = it.map;
  if (!m || !m.url) return '';
  if (m.type === 'search'){
    return '<a class="btn wide" href="'+esc(m.url)+'" target="_blank" rel="noopener" aria-label="ابحث على خرائط جوجل بالاسم">ابحث على الخريطة</a>'+
      '<div class="dirhint">ده بحث بالاسم على خرائط جوجل، مش موقع مؤكد للقسم.</div>';
  }
  return '<a class="btn gold wide" href="'+esc(m.url)+'" target="_blank" rel="noopener" aria-label="افتح موقع المكان على خرائط جوجل">الاتجاهات على الخريطة</a>'+
    '<div class="dirhint">الرابط لموقع على خرائط جوجل، وبياناته مجتمعية مش من مصدر رسمي.</div>';
}
function statusOf(it){ return (it.status && it.status.code) ? it.status : null; }
function statusBadge(it){
  var st = statusOf(it);
  if (!st) return '';
  return '<span class="dirstatus '+esc(st.code)+'">'+esc(st.label)+'</span>';
}
function needsConfirm(it){
  var st = statusOf(it);
  return !!(st && (st.code === 'secondary' || st.code === 'maps' || st.code === 'conflict'));
}
function stateFlag(it){
  if (statusOf(it)) return statusBadge(it);
  if ((it.address||'').trim()) return '<span class="dirflag ok">عنوان منشور</span>';
  if (it.map && it.map.type === 'search') return '<span class="dirflag">بحث على الخريطة</span>';
  return '<span class="dirflag">مفيش عنوان</span>';
}
function hoursText(it){
  if (it.hours) return esc(it.hours);
  return '<span style="color:var(--dim)">مفيش مواعيد منشورة</span>';
}

/* ============ الصفحة الرئيسية للدليل ============ */
function landing(cfg, d){
  var m = d.meta || {}, c = m.counts || {};
  var stats = [];
  if (c.emergency) stats.push('<span>'+c.emergency+' رقم طوارئ</span>');
  if (c.departments_with_phone) stats.push('<span>'+c.departments_with_phone+' إدارة برقم وعنوان</span>');
  if (c.stations) stats.push('<span>'+c.stations+' مدخل قسم</span>');
  if (c.governorates) stats.push('<span>'+c.governorates+' محافظة</span>');

  var h = '<div class="wrap">'+
    '<a class="back" href="#/">‹ الأقسام</a>'+
    '<div class="band"><div class="emw">'+icon(cfg.id)+'</div><div>'+
      '<h1>'+esc(cfg.title)+'</h1><p>'+esc(cfg.desc)+'</p>'+
      '<div class="meta">آخر تحقق: '+esc(fmtDate(m.verified_date))+'</div>'+
    '</div></div>'+
    (stats.length ? '<div class="dirstats">'+stats.join('')+'</div>' : '');

  if (m.warning) h += '<div class="dirwarn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 3l9 16H3z"/><path d="M12 9v5M12 17.2v.1"/></svg><div>'+esc(m.warning)+'</div></div>';

  h += '<div class="search" style="margin-top:16px"><input id="dirq" data-dir="'+esc(cfg.id)+'" type="search" placeholder="'+esc(cfg.searchPlaceholder||'دوّر بالاسم')+'" autocomplete="off" aria-label="بحث"></div>'+
    '<div id="dirres"></div><div id="dirbody">';

  var lists = d.lists || [];
  for (var i=0;i<lists.length;i++) h += listHTML(cfg, d, lists[i]);

  if (m.coverage) h += '<p class="dirhint" style="margin-top:20px">'+esc(m.coverage)+'</p>';
  var nv = m.not_verified || [];
  if (nv.length){
    var items = [];
    for (var k=0;k<nv.length;k++) items.push('<li>'+esc(nv[k])+'</li>');
    h += '<details class="dirmore"><summary>اللي مش اتأكدنا منه في الدليل ده</summary><ul>'+items.join('')+'</ul></details>';
  }
  h += '<p style="font-size:11px;color:var(--dim);margin-top:22px;line-height:1.9">الأرقام والعناوين منقولة من مصادرها المنشورة. في الطوارئ اتصل بـ 122 الأول.</p>';
  return h + '</div></div>';
}

function listHTML(cfg, d, L){
  var h = '<div class="sechead" style="margin-top:26px"><h2>'+esc(L.title)+'</h2><i></i></div>';
  if (L.desc) h += '<p class="dirhint" style="margin:-6px 0 0">'+esc(L.desc)+'</p>';

  if (L.type === 'numbers'){
    for (var i=0;i<(L.items||[]).length;i++){
      var it = L.items[i];
      var tel = [];
      for (var j=0;j<(it.numbers||[]).length;j++){
        var n = it.numbers[j];
        tel.push('<span class="dirtel"><a class="btn gold sm" href="'+esc(telHref(n.number))+'" aria-label="اتصل بـ '+esc(n.number)+'"><span class="ltr">'+esc(n.number)+'</span></a><span class="ttype">'+esc(n.type||'')+'</span></span>');
      }
      h += '<div class="dircard">'+
        '<div class="dirnumhd"><b>'+esc(it.name)+'</b>'+(it.scope?'<span class="tag">'+esc(it.scope)+'</span>':'')+'</div>'+
        '<div class="dirtels">'+tel.join('')+'</div>'+
        (it.note?'<div class="dirnote">'+esc(it.note)+'</div>':'')+
        srcLine(it)+
      '</div>';
    }
    return h;
  }

  if (L.type === 'entries'){
    var ids = L.items || [];
    h += '<div class="dirlist">';
    for (var a=0;a<ids.length;a++){
      var e = (d.entries||{})[ids[a]];
      if (!e) continue;
      var first = (e.phones||[])[0];
      h += '<div class="dirrow reveal">'+
        '<a class="dirrowmain" href="'+entryHref(cfg,e)+'">'+
          '<div class="nm">'+esc(e.name)+'</div>'+
          '<div class="no">'+esc(e.address ? shortAddr(e.address) : 'مفيش عنوان منشور')+'</div>'+
        '</a>'+
        (first ? callBtn(first) : '<span class="nophone">مفيش رقم منشور</span>')+
        '<a class="arw" href="'+entryHref(cfg,e)+'">‹</a>'+
      '</div>';
    }
    return h + '</div>';
  }

  if (L.type === 'groups'){
    var gs = (d.groups || []).filter(function(g){
      return !L.groupKind || g.kind === L.groupKind;
    });
    h += '<div class="dirlist">';
    for (var b=0;b<gs.length;b++){
      var g = gs[b];
      h += '<a class="dirrow reveal" href="'+groupHref(cfg,g)+'">'+
        '<div class="dirrowmain"><div class="nm">'+esc(g.name)+'</div>'+
        '<div class="no">'+esc(g.sub||'')+'</div></div>'+
        '<span class="arw">‹</span></a>';
    }
    return h + '</div>';
  }
  return h;
}

/* ============ صفحة محافظة/مجموعة ============ */
function groupHTML(cfg, d, gid){
  var g = null, gs = d.groups || [];
  for (var i=0;i<gs.length;i++){ if (gs[i].id === gid){ g = gs[i]; break; } }
  if (!g) return notFound(cfg);

  var h = '<div class="wrap">'+
    '<a class="back" href="#/s/'+esc(cfg.id)+'">‹ '+esc(cfg.title)+'</a>'+
    '<div class="band"><div class="emw">'+icon(cfg.id)+'</div><div>'+
      '<h1>'+esc(g.name)+'</h1><p>'+esc(g.sub||'')+'</p>'+
    '</div></div>';

  var lead = g.lead ? (d.entries||{})[g.lead] : null;
  if (lead){
    h += '<div class="sechead" style="margin-top:20px"><h2>مديرية الأمن</h2><i></i></div>'+
      '<div class="dircard">'+
        '<div class="dirnumhd"><b>'+esc(lead.name)+'</b>'+(lead.type?'<span class="tag">'+esc(lead.type)+'</span>':'')+'</div>'+
        '<div class="field" style="margin-top:10px"><div class="k">العنوان</div><div class="v">'+
          (lead.address ? esc(lead.address) : '<span style="color:var(--dim)">مفيش عنوان منشور</span>')+'</div></div>'+
        '<div class="field" style="margin-top:12px"><div class="k">التليفون</div><div class="v">'+phonesRow(lead)+'</div></div>'+
        (mapBtn(lead) ? '<div class="diracts">'+mapBtn(lead)+'</div>' : '')+
        srcLine(lead)+
      '</div>'+
      '<a class="btn sm" style="margin-top:10px" href="'+entryHref(cfg,lead)+'">تفاصيل المديرية ›</a>';
  }

  var ex = g.extras || [];
  if (ex.length){
    h += '<div class="sechead" style="margin-top:24px"><h2>أرقام رسمية في المحافظة</h2><i></i></div>';
    for (var x=0;x<ex.length;x++){
      h += '<div class="dircard"><div class="dirnumhd"><b>'+esc(ex[x].name)+'</b></div>'+
        '<div class="dirtels">'+phonesRow(ex[x])+'</div>'+
        (ex[x].note?'<div class="dirnote">'+esc(ex[x].note)+'</div>':'')+
        srcLine(ex[x])+'</div>';
    }
  }

  var items = g.items || [];
  h += '<div class="sechead" style="margin-top:26px"><h2>الأقسام والمراكز</h2><i></i>'+
    '<span style="font-size:10.5px;color:var(--dim)">'+items.length+' مدخل</span></div>'+
    '<div class="dirlist">';
  for (var k=0;k<items.length;k++){
    var e = (d.entries||{})[items[k]];
    if (!e) continue;
    h += '<a class="dirrow reveal" href="'+entryHref(cfg,e)+'">'+
      '<div class="dirrowmain"><div class="nm">'+esc(e.name)+'</div>'+
      '<div class="no">'+esc(e.type||'')+(e.address?' — '+esc(shortAddr(e.address)):'')+'</div></div>'+
      stateFlag(e)+'<span class="arw">‹</span></a>';
  }
  h += '</div>'+
    '<p style="font-size:11px;color:var(--dim);margin-top:22px;line-height:1.9">مفيش رقم تليفون منشور لأي قسم في الجمهورية. في الطوارئ اتصل بـ 122.</p>'+
  '</div>';
  return h;
}

/* ============ صفحة مدخل ============ */
function entryHTML(cfg, d, eid){
  var e = (d.entries||{})[eid];
  if (!e) return notFound(cfg);
  var back = e.group ? '#/s/'+cfg.id+'/g/'+encodeURIComponent(e.group) : '#/s/'+cfg.id;
  var backLabel = e.group_name || cfg.title;

  var h = '<div class="wrap">'+
    '<a class="back" href="'+esc(back)+'">‹ '+esc(backLabel)+'</a>'+
    '<div class="art-head"><h1>'+esc(e.name)+'</h1><div class="tags">'+
      (e.type?'<span class="tag">'+esc(e.type)+'</span>':'')+
      (e.gov?'<span class="tag">'+esc(e.gov)+'</span>':'')+
      statusBadge(e)+
    '</div></div>';

  var st = statusOf(e);
  if (st && st.code === 'conflict' && e.address2){
    h += '<div class="field" style="margin-top:16px"><div class="k">العنوان — المصدر المنشور</div><div class="v">'+
      (e.address ? esc(e.address) : '<span style="color:var(--dim)">مفيش عنوان في المصدر المنشور.</span>')+'</div></div>';
    h += '<div class="field"><div class="k">العنوان — حسب خرائط جوجل</div><div class="v">'+esc(e.address2)+'</div></div>';
    h += '<div class="dirconflict"><b>العنوانان مختلفان.</b> المصدر المنشور وخرائط جوجل بيعطوا عنوانين مختلفين، والدليل مش بيختار واحد فيهم. أكد العنوان مع المحكمة أو النيابة قبل ما تروح.</div>';
  } else {
    h += '<div class="field" style="margin-top:16px"><div class="k">العنوان</div><div class="v">'+
      (e.address ? esc(e.address)
        : '<span style="color:var(--dim)">مفيش عنوان منشور للمكان ده في المصادر الرسمية المفحوصة.</span>')+'</div></div>';
    if (st && (st.code === 'secondary' || st.code === 'maps')){
      h += '<div class="dirhint" style="margin-top:6px">العنوان ده من '+esc(st.code === 'maps' ? 'خرائط جوجل فقط' : 'مصدر ثانوي منشور')+
        ' ومتأكدش من مصدر رسمي. أكد العنوان مع المحكمة أو النيابة قبل ما تروح.</div>';
    }
  }

  h += '<div class="field"><div class="k">التليفون</div><div class="v">'+
    (e.phones && e.phones.length ? phonesRow(e) : '<span class="nophone">مفيش رقم منشور</span>')+'</div></div>';

  h += '<div class="field"><div class="k">مواعيد العمل</div><div class="v">'+hoursText(e)+
    '<div class="dirhint">'+esc(e.hoursNote || 'مفيش مواعيد عمل منشورة في المصادر الرسمية المفحوصة، والحقل فاضي في كل مدخلات الدليل. ده مش معناه إن المكان شغال ٢٤ ساعة.')+'</div></div></div>';

  if (e.note) h += '<div class="field"><div class="k">ملاحظات</div><div class="v" style="font-size:13.5px">'+esc(e.note)+'</div></div>';

  var acts = mapBtn(e);
  if (acts) h += '<div class="diracts">'+acts+'</div>';
  else h += '<div class="dirhint" style="margin-top:14px">مفيش رابط خريطة منشور للمدخل ده.</div>';

  h += srcLine(e);
  h += '<p style="font-size:11px;color:var(--dim);margin-top:22px;line-height:1.9">في الطوارئ اتصل بـ 122. العنوان المنقول من خرائط جوجل بيانات مجتمعية مش موثقة رسميًا، راجع الخريطة قبل التوجه.</p>';
  return h + '</div>';
}

function notFound(cfg){
  return '<div class="wrap"><a class="back" href="#/s/'+esc(cfg.id)+'">‹ '+esc(cfg.title)+'</a>'+
    '<div class="empty"><h4>المدخل مش موجود</h4><p>يمكن الرابط قديم. ارجع للدليل واختار تاني.</p></div></div>';
}

function loadingHTML(cfg){
  var rows = '';
  for (var i=0;i<5;i++) rows += '<div class="dirsk"'+(i===0?' data-dirskel="1"':'')+'></div>';
  return '<div class="wrap"><a class="back" href="#/">‹ الأقسام</a>'+
    '<div class="band"><div class="emw">'+icon(cfg.id)+'</div><div><h1>'+esc(cfg.title)+'</h1><p>'+esc(cfg.desc)+'</p></div></div>'+
    rows+'</div>';
}
function errorHTML(cfg, err){
  return '<div class="wrap"><a class="back" href="#/">‹ الأقسام</a>'+
    '<div class="empty"><h4>الدليل مش محمّل</h4><p>ملف الدليل مش اتفتح دلوقتي ('+esc(err||'')+'). جرّب تحديث الصفحة، ولو النت فصل هيفتح من الكاش بعد أول مرة.</p></div></div>';
}

function entryHref(cfg, e){ return '#/s/'+cfg.id+'/e/'+encodeURIComponent(e.id); }
function groupHref(cfg, g){ return '#/s/'+cfg.id+'/g/'+encodeURIComponent(g.id); }

/* ============ التوجيه ============ */
function render(id){
  var cfg = REG[id];
  if (!cfg) return '';
  mountCSS();
  var st = LOAD[id];
  if (!st){ load(id); return loadingHTML(cfg); }
  if (st.state === 'loading') return loadingHTML(cfg);
  if (st.state === 'err') return errorHTML(cfg, st.err);
  var d = DATA[id] || {};
  if (cfg.kind === 'complaints' && window.MIZAN_COMPLAINTS) return window.MIZAN_COMPLAINTS.render(cfg, d, id);
  var parts = location.hash.replace(/^#/,'').split('/').filter(Boolean);
  var sub = parts.slice(2);
  if (sub[0] === 'g') return groupHTML(cfg, d, decodeURIComponent(sub[1]||''));
  if (sub[0] === 'e') return entryHTML(cfg, d, decodeURIComponent(sub[1]||''));
  return landing(cfg, d);
}

/* ============ البحث ============ */
function bind(){
  var q = document.getElementById('dirq');
  if (!q || q.getAttribute('data-bound')) return;
  q.setAttribute('data-bound','1');
  q.addEventListener('input', function(){
    var id = this.getAttribute('data-dir');
    var cfg = REG[id], d = DATA[id];
    var res = document.getElementById('dirres'), body = document.getElementById('dirbody');
    if (!res || !cfg || !d) return;
    var v = norm(this.value);
    if (v.length < 2){ res.innerHTML=''; if (body) body.style.display=''; return; }
    if (body) body.style.display = 'none';
    var ents = d.entries || {}, hits = [], n = 0;
    for (var k in ents){
      if (!Object.prototype.hasOwnProperty.call(ents, k)) continue;
      var e = ents[k];
      var hay = norm(e.name + ' ' + (e.type||'') + ' ' + (e.gov||'') + ' ' + (e.address||'') + ' ' + (e.group_name||''));
      if (hay.indexOf(v) > -1){
        hits.push(e); n++;
        if (hits.length >= 30) break;
      }
    }
    if (!hits.length){
      res.innerHTML = '<div class="empty" style="margin-top:14px"><h4>مفيش نتايج</h4><p>جرّب اسم القسم أو المركز أو المحافظة.</p></div>';
      return;
    }
    var out = [];
    for (var i=0;i<hits.length;i++){
      var e = hits[i];
      out.push('<a class="dirrow" href="'+entryHref(cfg,e)+'">'+
        '<div class="dirrowmain"><div class="nm">'+esc(e.name)+'</div>'+
        '<div class="no">'+esc(e.type||'')+(e.group_name?' · '+esc(e.group_name):'')+'</div></div>'+
        stateFlag(e)+'<span class="arw">‹</span></a>');
    }
    res.innerHTML = '<div class="dirlist" style="margin-top:14px">'+out.join('')+'</div>'+
      (n>30?'<p class="dirhint">أول ٣٠ نتيجة. قرّب البحث أكتر.</p>':'');
  });
}

window.MIZAN_DIR = {
  register: function(cfg){ if (cfg && cfg.id){ REG[cfg.id] = cfg; } },
  has: function(id){ return !!REG[id]; },
  icon: icon,
  render: render,
  bind: bind
};

/* ============ التسجيل ============ */
window.MIZAN_DIR.register({
  id: 'police',
  file: 'police.json',
  v: '2026-12-10',
  title: 'الشرطة والمديريات',
  desc: 'أرقام الطوارئ الرسمية، الإدارات العامة اللي لها رقم وعنوان منشور، وأقسام الشرطة في كل محافظة.',
  searchPlaceholder: 'دوّر على قسم أو إدارة أو محافظة…'
});
window.MIZAN_DIR.register({
  id: 'courts',
  file: 'courts.json',
  v: '2026-12-10',
  title: 'المحاكم والنيابات',
  desc: 'كل محكمة ونيابة في الجمهورية بعنوانها ومصدره وحالة التحقق منه، بالمحافظة وبنوع المحكمة.',
  searchPlaceholder: 'دوّر على محكمة أو نيابة أو محافظة…'
});
window.MIZAN_DIR.register({
  id: 'complaints',
  kind: 'complaints',
  file: 'complaints.json',
  v: '2026-12-10',
  title: 'الشكاوي',
  desc: 'من إيه اللي حصل؟ اختار الحالة، ونوديك لقناة الجهة الرسمية، مع نص شكوى جاهز وقبلها أي شرط بتشترطه الجهة.',
  searchPlaceholder: 'دوّر على جهة أو نوع شكوى…'
});
/* شغّل المراقب وحمّل الأدلة المسجلة بدري */
(function(){
  watch();
  for (var k in REG){ if (Object.prototype.hasOwnProperty.call(REG, k)) load(k); }
})();
})();
