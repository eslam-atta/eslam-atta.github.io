/* عرفني — كتالوج الموبايلات والأجهزة: كل نوع بيتحمّل لوحده */
(function(){
  'use strict';
  var IDX = null, CACHE = {}, CUR = null, ST = {q:'', brand:'', sort:'cheap', min:'', max:'', shown:40};
  var NA = 'غير متوفر';

  function H(){ return window.__erfni || {}; }
  function $(id){ return document.getElementById(id); }
  function esc(s){ return H().esc ? H().esc(s) : String(s == null ? '' : s); }
  function fmtNum(v){ return H().fmtNum ? H().fmtNum(v) : String(v); }
  function fmtDate(v){ return H().fmtDate ? H().fmtDate(v) : String(v); }


  /* ---------- تعريب المتاجر والوحدات ---------- */
  var STORE_AR = {
    'Carrefour Egypt':'كارفور مصر', 'Carrefour':'كارفور', 'btech.com':'بي تك', 'B.TECH':'بي تك',
    'rayashop.com':'راية شوب', 'Raya Shop':'راية شوب', 'Amazon.eg':'أمازون مصر',
    'Jumia':'جُميا', 'Noon':'نون', '2B':'٢ بي', 'Elaraby':'العربي', 'Raya':'راية',
    'Mobile Shop':'موبايل شوب', 'Smart Mobile':'سمارت موبايل', 'El-Badr':'البلد'
  };
  function storeAr(v){
    var t = String(v || '').trim();
    if (!t) return '';
    if (STORE_AR[t]) return STORE_AR[t];
    if (/[\u0600-\u06FF]/.test(t)) return t;
    if (/\.(com|eg|net)$/i.test(t)) return t;
    return t;
  }
  var UNIT_AR = {'g':'جم','gram':'جم','grams':'جم','gm':'جم','kg':'كجم','kgs':'كجم','kilogram':'كجم',
    'ml':'مل','l':'لتر','lt':'لتر','liter':'لتر','litre':'لتر','cl':'سل','piece':'قطعة','pieces':'قطعة',
    'pcs':'قطعة','pc':'قطعة','pack':'عبوة','packs':'عبوة','sachet':'كيس','sachets':'كيس','roll':'رول',
    'rolls':'رول','tablet':'قرص','tablets':'قرص','capsule':'كبسولة','capsules':'كبسولة','sheet':'شريط',
    'dozen':'دستة','bottle':'زجاجة','can':'علبة','box':'علبة','bag':'كيس','unit':'وحدة'};
  function sizeAr(v){
    var t = String(v || '').trim();
    if (!t) return '';
    return t.replace(/^([0-9.,]+)\s*([A-Za-z]+)$/g, function(m, n, u){
      var k = UNIT_AR[u.toLowerCase()];
      return k ? (n + ' ' + k) : m;
    }).replace(/^([0-9.,]+)\s*x\s*([0-9.,]+)\s*([A-Za-z]+)$/g, function(m, a, b, u){
      var k = UNIT_AR[u.toLowerCase()];
      return k ? (a + ' × ' + b + ' ' + k) : m;
    });
  }

  /* شكل مضغوط: قاموس للماركات/الموديلات/المتاجر/الملاحظات، وصفوف على شكل مصفوفة */
  function decode(doc){
    var d = doc.d || {}, pre = doc.pre || [];
    return (doc.rows || []).map(function(r){
      var price = (r[3] == null || r[3] < 0) ? null : r[3];
      var other = (r[9] && r[9].length) ? r[9].map(function(o){
        return {store: storeAr(o[0] || ''), url: o[1] >= 0 ? ((d.purl || [])[o[1]] || '') : '', price: o[2] > 0 ? o[2] : null};
      }) : [];
      return {
        name: r[0] || '', brand: (d.brand || [])[r[1]] || '', model: (d.model || [])[r[2]] || '',
        price: price, store: storeAr((d.store || [])[r[4]] || ''),
        url: (r[5] >= 0 ? (pre[r[5]] || '') : '') + (((d.purl || [])[r[6]]) || ''),
        stock: !!r[7], notes: (d.note || [])[r[8]] || '', other: other,
        verified: doc.v, src: doc.src
      };
    });
  }

  function loadIndex(cb){
    if (IDX) return cb(IDX);
    fetch('index.json', {cache: 'no-store'}).then(function(r){ return r.json(); })
      .then(function(j){ IDX = j; cb(j); }).catch(function(){ cb(null); });
  }
  function loadFile(file, cb){
    if (CACHE[file]) return cb(CACHE[file]);
    fetch(file, {cache: 'no-store'}).then(function(r){
      if (!r.ok) throw new Error('missing'); return r.json();
    }).then(function(j){ var rows = decode(j); CACHE[file] = rows; cb(rows); })
      .catch(function(){ cb(null); });
  }

  function injectCss(){
    if (document.getElementById('catCss')) return;
    var st = document.createElement('style');
    st.id = 'catCss';
    st.textContent =
      '.cattiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:14px 0}' +
      '.cattile{text-align:right;background:#fff;border:1px solid #ecdfc9;border-radius:16px;padding:12px 13px;display:flex;flex-direction:column;gap:4px;font:inherit;cursor:pointer}' +
      '.cattile b{font-size:15px;font-weight:700;color:#3f3527}' +
      '.cattile small{font-size:11.5px;color:#8a7760;font-weight:500}' +
      '.cattile:active{background:#fdf7ec}' +
      '.catmeta{font-size:11.5px;color:#8a7760;font-weight:500;display:block;margin-top:3px;line-height:1.5}' +
      '.catprice{font-size:14px;font-weight:700;color:#7a5c2e;white-space:nowrap}';
    document.head.appendChild(st);
  }

  function head(s, sub){
    var h = '<div class="pagehead">';
    h += sub
      ? '<button class="back" id="catBack" aria-label="رجوع">›</button>'
      : '<button class="back" data-go="__back" aria-label="رجوع">›</button>';
    h += '<div class="pt"><h2 id="catTitle">' + esc(s.title) + '</h2>' +
         '<div class="ps" id="catMeta">' + esc(sub ? 'بيتم التحميل…' : ('آخر تحقق ' + fmtDate(s.updated))) + '</div></div></div>';
    return h;
  }

  function render(s, sub){
    injectCss();
    var view = $('view');
    if (!view) return;
    if (s.id === 'supermarket') return renderGrocery(s, sub ? decodeURIComponent(sub) : '', view);
    if (!sub) return renderTiles(s, view);
    return renderType(s, decodeURIComponent(sub), view);
  }

  function renderTiles(s, view){
    view.innerHTML = head(s, '') + '<div class="note">' + esc(s.intro || '') + '</div>' +
      '<div id="catBox"><div class="empty">بيتم تحميل فهرس الكتالوج…</div></div>';
    var back = view.querySelector('[data-go="__back"]');
    if (back) back.addEventListener('click', function(){ if (history.length > 1) history.back(); else location.hash = '#/'; });
    loadIndex(function(j){
      var box = $('catBox');
      if (!box) return;
      if (!j){ box.innerHTML = '<div class="empty">مش قادر أجيب فهرس الكتالوج دلوقتي. جرّب تحديث الصفحة.</div>'; return; }
      var files = (j.files || []).filter(function(f){ return f.section === s.id; })
        .sort(function(a, b){ return b.count - a.count; });
      var html = '<div class="ccount"><b>' + fmtNum(j.total_rows) + '</b> صنف في الكتالوج · ' + files.length +
                 ' نوع · آخر تحقق ' + fmtDate(j.generated_at) + '</div><div class="cattiles">';
      files.forEach(function(f){
        html += '<button class="cattile" data-file="' + esc(f.file) + '"><b>' + esc(f.subcategory) + '</b>' +
                '<small>' + fmtNum(f.count) + ' صنف</small>' +
                '<small>من ' + fmtNum(f.min_price) + ' ج.م</small></button>';
      });
      html += '</div>';
      box.innerHTML = html;
      box.querySelectorAll('[data-file]').forEach(function(b){
        b.addEventListener('click', function(){
          location.hash = '#/s/' + s.id + '/' + b.getAttribute('data-file');
        });
      });
    });
  }

  function renderType(s, file, view){
    ST = {q: '', brand: '', sort: 'cheap', min: '', max: '', shown: 40};
    CUR = null;
    view.innerHTML = head(s, file) +
      '<div class="cctrls">' +
      '<input id="catQ" type="search" placeholder="دوّر بالاسم أو الماركة…" autocomplete="off">' +
      '<select id="catBrand"><option value="">كل الماركات</option></select>' +
      '<select id="catSort"><option value="cheap">الأرخص أولًا</option><option value="pricey">الأغلى أولًا</option><option value="name">الاسم</option></select>' +
      '<input id="catMin" type="number" inputmode="numeric" placeholder="أقل سعر">' +
      '<input id="catMax" type="number" inputmode="numeric" placeholder="أعلى سعر">' +
      '</div><div id="catCount" class="ccount"></div>' +
      '<div id="catList" class="carlist"><div class="empty">بيتم تحميل النوع ده…</div></div>' +
      '<button class="morebtn" id="catMore" hidden>اعرض المزيد</button>';

    var back = $('catBack');
    if (back) back.addEventListener('click', function(){ location.hash = '#/s/' + s.id; });

    loadIndex(function(j){
      if (!j) return;
      var m = (j.files || []).filter(function(f){ return f.file === file; })[0];
      if (m && $('catTitle')) $('catTitle').textContent = m.subcategory;
    });

    loadFile(file, function(rows){
      if (!rows){
        $('catList').innerHTML = '<div class="empty">بيانات النوع ده لسه بتترفع أو مش موجودة. جرّب تحديث الصفحة بعد شوية.</div>';
        return;
      }
      CUR = rows;
      var seen = {}, o = '<option value="">كل الماركات</option>';
      rows.forEach(function(r){ if (r.brand && !seen[r.brand]) { seen[r.brand] = 1; } });
      Object.keys(seen).sort(function(a, b){ return a.localeCompare(b, 'ar'); }).forEach(function(b){
        o += '<option value="' + esc(b) + '">' + esc(brandAr(b)) + (brandAr(b) !== b ? ' — ' + esc(b) : '') + '</option>';
      });
      $('catBrand').innerHTML = o;
      paint();
    });

    $('catQ').addEventListener('input', function(e){ ST.q = e.target.value.trim(); ST.shown = 40; paint(); });
    $('catBrand').addEventListener('change', function(e){ ST.brand = e.target.value; ST.shown = 40; paint(); });
    $('catSort').addEventListener('change', function(e){ ST.sort = e.target.value; ST.shown = 40; paint(); });
    $('catMin').addEventListener('input', function(e){ ST.min = e.target.value; ST.shown = 40; paint(); });
    $('catMax').addEventListener('input', function(e){ ST.max = e.target.value; ST.shown = 40; paint(); });
    $('catMore').addEventListener('click', function(){ ST.shown += 40; paint(); });
  }

  function filtered(){
    var q = ST.q.toLowerCase();
    var lo = ST.min === '' ? null : Number(ST.min);
    var hi = ST.max === '' ? null : Number(ST.max);
    var rows = (CUR || []).filter(function(r){
      if (ST.brand && r.brand !== ST.brand) return false;
      if (lo != null && !isNaN(lo) && (r.price == null || r.price < lo)) return false;
      if (hi != null && !isNaN(hi) && (r.price == null || r.price > hi)) return false;
      if (!q) return true;
      return ((r.name || '') + ' ' + (r.brand || '') + ' ' + (r.model || '')).toLowerCase().indexOf(q) >= 0;
    });
    if (ST.sort === 'cheap') rows.sort(function(a, b){ return (a.price == null ? 1e12 : a.price) - (b.price == null ? 1e12 : b.price); });
    else if (ST.sort === 'pricey') rows.sort(function(a, b){ return (b.price == null ? -1 : b.price) - (a.price == null ? -1 : a.price); });
    else rows.sort(function(a, b){ return (a.name || '').localeCompare(b.name || '', 'ar'); });
    return rows;
  }

  function paint(){
    if (!CUR) return;
    var rows = filtered(), box = $('catList'), cnt = $('catCount'), more = $('catMore');
    if (!box) return;
    var priced = rows.filter(function(r){ return r.price != null; }).length;
    cnt.innerHTML = '<b>' + fmtNum(rows.length) + '</b> صنف' +
      (rows.length ? ' · ' + fmtNum(priced) + ' بسعر منشور · الأرخص ' + fmtNum(Math.min.apply(null, rows.filter(function(r){ return r.price != null; }).map(function(r){ return r.price; }).concat([1e12]))) + ' ج.م' : '') +
      ' · آخر تحقق ' + fmtDate((CUR[0] && CUR[0].verified) || '');
    if (!rows.length){ box.innerHTML = '<div class="empty">مفيش نتايج بالفلتر ده.</div>'; more.hidden = true; return; }
    var show = ST.shown, html = '';
    for (var i = 0; i < rows.length && i < show; i++){
      var r = rows[i];
      html += '<button class="citem" data-cat="' + i + '">' +
        '<span class="ct">' + esc(r.name) +
        '<small class="catmeta">' + esc(brandShow(r) || '—') + (r.store ? ' · ' + esc(r.store) : '') +
        (r.stock ? '' : ' · غير متوفر حاليًا') + '</small></span>' +
        '<span class="catprice">' + (r.price == null ? 'السعر غير منشور' : fmtNum(r.price) + ' ج.م') + '</span></button>';
    }
    box.innerHTML = html;
    box.querySelectorAll('[data-cat]').forEach(function(b){
      b.addEventListener('click', function(){ open(rows[parseInt(b.getAttribute('data-cat'), 10)]); });
    });
    more.hidden = rows.length <= show;
    more.textContent = 'اعرض المزيد (' + Math.min(40, rows.length - show) + ' كمان)';
  }

  var BR_AR = {"ATA": "إيه تي إيه", "AUX": "أوكس", "Action": "أكشن", "Akai": "أكاي", "Alaska": "ألاسكا", "All Call": "أول كول", "Apple": "آبل", "Ariston": "أريستون", "Armadillo": "أرماديلو", "Arshia": "أرشيا", "Atlantic": "أتلانتيك", "Aura": "أورا", "Beko": "بيكو", "Black & Decker": "بلاك أند ديكر", "Bosch": "بوش", "Brandt": "برانت", "Braun": "براون", "Brefix": "بريفيكس", "Candy": "كاندي", "Carrier": "كاريير", "Castle": "كاسل", "Catel": "كاتيل", "Celtal": "سيلتال", "Chitel": "شيتل", "Cometel": "كوميتل", "Condor": "كوندور", "DSP": "دي إس بي", "Danta": "دانطة", "DeLonghi": "ديلونجي", "Digit": "ديجيت", "Dinex": "دينكس", "Dream": "دريم", "Ecomatic": "إيكوماتيك", "Eisberg": "أيزبرج", "Elba": "إلبا", "Electrostar": "إلكتروستار", "First Cook": "فيرست كوك", "Free Air": "فري إير", "Fresh": "فريش", "Galanz": "جالانز", "General Electric": "جنرال إلكتريك", "Global Electronics": "جلوبال إلكترونيكس", "Gold": "جولد", "Gorenje": "جورينيه", "Gozal": "جوزال", "HMD": "إتش إم دي", "Haier": "هاير", "Hamburg": "هامبورج", "Heller": "هيلر", "Hisense": "هايسنس", "Hitachi": "هيتاشي", "Home": "هوم", "Honor": "هونر", "Hoover": "هوفر", "Hop": "هوب", "Huawei": "هواوي", "Ideal": "أيديال", "Indesit": "إنديزيت", "Infinix": "إنفينيكس", "JAC": "جاك", "Karcher": "كارشر", "Kelvinator": "كلفيناتور", "Kenwood": "كينوود", "Kiriazi": "كريازي", "Kisag": "كيساج", "Kislekt": "كيسلكت", "Koldair": "كولدير", "LG": "إل جي", "La Germania": "لا جيرمانيا", "Lava": "لافا", "Levohn": "ليفون", "Luma": "لوما", "Micromax": "مايكروماكس", "Midea": "ميديا", "Mienta": "مينتا", "Moulinex": "مولينكس", "National": "ناشونال", "Ninja": "نينجا", "Nokia": "نوكيا", "Noor": "نور", "Nothing": "ناثينج", "Novagas": "نوفاجاز", "Ocean": "أوشن", "Olympic": "أوليمبيك", "Oppo": "أوبو", "Oraimo": "أورايمو", "Orca": "أوركا", "Osha": "أوشا", "Panasonic": "باناسونيك", "Passap": "باساب", "Penguin": "بنجوين", "Philips": "فيليبس", "Pluto": "بلوتو", "Premium": "بريميوم", "Purity": "بيوريتي", "RAF": "راف", "Real Tech": "ريال تك", "Realme": "ريلمي", "Relamon": "ريلامون", "Rovo": "روفو", "Royal": "رويال", "Royal Gas": "رويال جاز", "S Smart": "إس سمارت", "SM": "إس إم", "Samsung": "سامسونج", "Sharp": "شارب", "Smart": "سمارت", "Sokany": "سوكاني", "Sonai": "سوناي", "Sonifer": "سونيفر", "Sonlian": "سونليان", "Star": "ستار", "Sylvee": "سيلفي", "Tank": "تانك", "Techno Fire": "تكنو فاير", "Techno Galaxy": "تكنو جالاكسي", "Techno Gas": "تكنو جاز", "Tecno": "تكنو", "Tefal": "تيفال", "Tornado": "تورنادو", "Toshiba": "توشيبا", "Touch": "تاتش", "Touch Alzenouki": "تاتش الزنوكي", "Trane": "ترين", "Ultra": "ألترا", "Union Gas": "يونيون جاز", "Unionaire": "يونيون إير", "Universal": "يونيفرسال", "Vivo": "فيفو", "W.Alaska": "دبليو ألاسكا", "WINNING": "ويننج", "Weber": "ويبر", "Whirlpool": "ويرلبول", "White Line": "وايت لاين", "White Point": "وايت بوينت", "White Whale": "وايت ويل", "Xiaomi": "شاومي", "ZTE": "زد تي إي", "Zahran": "زهران", "Zanussi": "زانوسي", "iDo": "آي دو", "itel": "آيتل"};
  function brandAr(b){ return BR_AR[b] || b; }
  function brandShow(r){ var b = brandOf(r); return b ? brandAr(b) : ''; }
  function brandOf(r){
    var b = (r && r.brand) || '';
    return b === 'غير محدد' ? '' : b;
  }

  function open(r){
    if (!r) return;
    var h = '<div class="grab"></div><h3>' + esc(r.name) + '</h3>' +
      '<div class="ssub">' + esc(brandShow(r)) + (r.model && r.model !== r.name ? ' · ' + esc(r.model) : '') + '</div>';
    h += '<div class="blk"><div class="bh">السعر</div><div class="pgrid"><div class="pcell">' +
      '<div class="pk">' + esc(r.store || 'المتجر') + '</div>' +
      (r.price != null ? '<div class="pval">' + fmtNum(r.price) + ' ج.م</div>' : '<div class="pval na">السعر غير منشور</div>') +
      '</div></div></div>';
    var rows = '';
    function row(k, v){ rows += '<div class="kv"><span class="k">' + k + '</span><span class="v' + (v ? '' : ' na') + '">' + (v ? esc(v) : NA) + '</span></div>'; }
    row('الماركة', brandShow(r)); row('الموديل', r.model); row('المتجر', r.store);
    row('التوفر', r.stock ? 'متوفر على الصفحة' : 'غير متوفر حاليًا');
    row('تاريخ التحقق', fmtDate(r.verified));
    h += '<div class="blk"><div class="bh">بيانات المنتج</div>' + rows + '</div>';
    if (r.notes) h += '<div class="note">' + esc(r.notes) + '</div>';
    if (r.other && r.other.length){
      var oh = '<div class="blk"><div class="bh">متاجر تانية</div>';
      r.other.forEach(function(o){
        oh += '<div class="kv"><span class="k">' + esc(o.store || 'متجر') + '</span><span class="v' +
          (o.price == null ? ' na' : '') + '">' + (o.price != null ? fmtNum(o.price) + ' ج.م' : NA) + '</span></div>';
      });
      h += oh + '</div>';
    }
    if (r.url) h += '<div class="srcbox">المصدر: ' + esc(r.src || '') + '<a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.url) + '</a></div>';
    h += '<button class="closebtn" id="sheetClose">قفل</button>';
    var sh = $('sheet');
    sh.innerHTML = h;
    $('sheetWrap').hidden = false;
    document.body.style.overflow = 'hidden';
    $('sheetClose').addEventListener('click', function(){ if (H().closeSheet) H().closeSheet(); });
    sh.scrollTop = 0;
  }


  /* ---------- السلع: 6 مجموعات، كل مجموعة ملفات بتتحمّل عند الفتح ---------- */
  var GIDX = null, GCACHE = {}, GST = {q:'', sub:'', sort:'cheap', min:'', max:'', shown:40}, GCUR = null;

  function loadGroceryIndex(cb){
    if (GIDX) return cb(GIDX);
    fetch('grocery-index.json', {cache: 'no-store'}).then(function(r){ return r.json(); })
      .then(function(j){ GIDX = j; cb(j); }).catch(function(){ cb(null); });
  }
  function decodeGrocery(doc){
    var d = doc.d || {}, pre = doc.pre || [];
    return (doc.rows || []).map(function(r){
      return {name: r[0] || '', name_en: (r.length > 8 && r[8]) ? r[8] : (r[0] || ''), brand: (d.brand || [])[r[1]] || '', size: sizeAr((d.size || [])[r[2]] || ''),
              price: (r[3] == null || r[3] < 0) ? null : r[3], store: storeAr((d.store || [])[r[4]] || ''),
              url: (pre[0] || '') + (r[5] || ''), sub: (d.sub || [])[r[6]] || '', group: (d.grp || [])[r[7]] || '',
              verified: doc.v, src: doc.src};
    });
  }
  function loadGroceryFiles(files, cb){
    var out = [], left = files.length, failed = false;
    if (!left) return cb([]);
    files.forEach(function(f){
      if (GCACHE[f]) { out = out.concat(GCACHE[f]); if (--left === 0) cb(out); return; }
      fetch(f, {cache: 'no-store'}).then(function(r){ if (!r.ok) throw 0; return r.json(); })
        .then(function(j){ var rows = decodeGrocery(j); GCACHE[f] = rows; out = out.concat(rows); if (--left === 0) cb(out); })
        .catch(function(){ failed = true; if (--left === 0) cb(failed ? null : out); });
    });
  }

  function renderGrocery(s, sub, view){
    if (!sub){
      view.innerHTML = head(s, '') + '<div class="note">' + esc(s.intro || '') + '</div>' +
        '<div id="gBox"><div class="empty">بيتم تحميل فهرس السلع…</div></div>';
      var back = view.querySelector('[data-go="__back"]');
      if (back) back.addEventListener('click', function(){ if (history.length > 1) history.back(); else location.hash = '#/'; });
      loadGroceryIndex(function(j){
        var box = $('gBox');
        if (!box) return;
        if (!j){ box.innerHTML = '<div class="empty">مش قادر أجيب فهرس السلع دلوقتي. جرّب تحديث الصفحة.</div>'; return; }
        var g = {}, order = [];
        j.forEach(function(e){
          if (!g[e.group]) { g[e.group] = {count: 0, subs: {}}; order.push(e.group); }
          g[e.group].count += e.count;
          (e.subs || []).forEach(function(x){ g[e.group].subs[x] = 1; });
        });
        var total = 0; order.forEach(function(k){ total += g[k].count; });
        var html = '<div class="ccount"><b>' + fmtNum(total) + '</b> صنف · ' + order.length + ' مجموعة · آخر تحقق ' + fmtDate((j[0] || {}).v || '2026-12-09') + '</div><div class="cattiles">';
        order.forEach(function(k){
          html += '<button class="cattile" data-grp="' + esc(k) + '"><b>' + esc(k) + '</b><small>' + fmtNum(g[k].count) + ' صنف</small>' +
                  '<small>' + Object.keys(g[k].subs).length + ' قسم فرعي</small></button>';
        });
        html += '</div>';
        box.innerHTML = html;
        box.querySelectorAll('[data-grp]').forEach(function(b){
          b.addEventListener('click', function(){ location.hash = '#/s/' + s.id + '/' + encodeURIComponent(b.getAttribute('data-grp')); });
        });
      });
      return;
    }

    GST = {q: '', sub: '', sort: 'cheap', min: '', max: '', shown: 40};
    GCUR = null;
    view.innerHTML = head(s, sub) +
      '<div class="cctrls">' +
      '<input id="gQ" type="search" placeholder="دوّر بالاسم أو الماركة…" autocomplete="off">' +
      '<select id="gSub"><option value="">كل الأقسام</option></select>' +
      '<select id="gSort"><option value="cheap">الأرخص أولًا</option><option value="pricey">الأغلى أولًا</option><option value="name">الاسم</option></select>' +
      '<input id="gMin" type="number" inputmode="numeric" placeholder="أقل سعر">' +
      '<input id="gMax" type="number" inputmode="numeric" placeholder="أعلى سعر">' +
      '</div><div id="gCount" class="ccount"></div>' +
      '<div id="gList" class="carlist"><div class="empty">بيتم تحميل ' + esc(sub) + '…</div></div>' +
      '<button class="morebtn" id="gMore" hidden>اعرض المزيد</button>';

    var gb = $('catBack');
    if (gb) gb.addEventListener('click', function(){ location.hash = '#/s/' + s.id; });
    var t = $('catTitle'); if (t) t.textContent = sub;

    loadGroceryIndex(function(j){
      if (!j) return;
      var files = j.filter(function(e){ return e.group === sub; }).map(function(e){ return e.file; });
      var subs = {}, tot = 0;
      j.filter(function(e){ return e.group === sub; }).forEach(function(e){
        tot += e.count; (e.subs || []).forEach(function(x){ subs[x] = 1; });
      });
      var o = '<option value="">كل الأقسام (' + fmtNum(tot) + ')</option>';
      Object.keys(subs).sort(function(a, b){ return a.localeCompare(b, 'ar'); }).forEach(function(k){ o += '<option value="' + esc(k) + '">' + esc(k) + '</option>'; });
      if ($('gSub')) $('gSub').innerHTML = o;
      loadGroceryFiles(files, function(rows){
        if (!rows){
          $('gList').innerHTML = '<div class="empty">بيانات المجموعة دي لسه بتترفع. جرّب تحديث الصفحة بعد شوية.</div>';
          return;
        }
        GCUR = rows;
        gPaint();
      });
    });

    if ($('gQ')) $('gQ').addEventListener('input', function(e){ GST.q = e.target.value.trim(); GST.shown = 40; gPaint(); });
    if ($('gSub')) $('gSub').addEventListener('change', function(e){ GST.sub = e.target.value; GST.shown = 40; gPaint(); });
    if ($('gSort')) $('gSort').addEventListener('change', function(e){ GST.sort = e.target.value; GST.shown = 40; gPaint(); });
    if ($('gMin')) $('gMin').addEventListener('input', function(e){ GST.min = e.target.value; GST.shown = 40; gPaint(); });
    if ($('gMax')) $('gMax').addEventListener('input', function(e){ GST.max = e.target.value; GST.shown = 40; gPaint(); });
    if ($('gMore')) $('gMore').addEventListener('click', function(){ GST.shown += 40; gPaint(); });
  }

  function gFiltered(){
    var q = GST.q.toLowerCase();
    var lo = GST.min === '' ? null : Number(GST.min), hi = GST.max === '' ? null : Number(GST.max);
    var rows = (GCUR || []).filter(function(r){
      if (GST.sub && r.sub !== GST.sub) return false;
      if (lo != null && !isNaN(lo) && (r.price == null || r.price < lo)) return false;
      if (hi != null && !isNaN(hi) && (r.price == null || r.price > hi)) return false;
      if (!q) return true;
      return ((r.name || '') + ' ' + (r.name_en || '') + ' ' + (r.brand || '') + ' ' + (r.sub || '')).toLowerCase().indexOf(q) >= 0;
    });
    if (GST.sort === 'cheap') rows.sort(function(a, b){ return (a.price == null ? 1e12 : a.price) - (b.price == null ? 1e12 : b.price); });
    else if (GST.sort === 'pricey') rows.sort(function(a, b){ return (b.price == null ? -1 : b.price) - (a.price == null ? -1 : a.price); });
    else rows.sort(function(a, b){ return (a.name || '').localeCompare(b.name || '', 'ar'); });
    return rows;
  }

  function gPaint(){
    if (!GCUR) return;
    var rows = gFiltered(), box = $('gList'), cnt = $('gCount'), more = $('gMore');
    if (!box) return;
    cnt.innerHTML = '<b>' + fmtNum(rows.length) + '</b> صنف · كلهم بسعر منشور على صفحة كارفور · آخر تحقق ' + fmtDate((GCUR[0] || {}).verified || '');
    if (!rows.length){ box.innerHTML = '<div class="empty">مفيش نتايج بالفلتر ده.</div>'; more.hidden = true; return; }
    var show = GST.shown, html = '', lastSub = '';
    for (var i = 0; i < rows.length && i < show; i++){
      var r = rows[i];
      if (r.sub !== lastSub){ html += '<div class="cbrand">' + esc(r.sub || 'غير مصنف') + '</div>'; lastSub = r.sub; }
      var meta = [];
      if (brandShow(r)) meta.push(brandShow(r));
      if (r.size) meta.push(r.size);
      if (r.store) meta.push(r.store);
      html += '<button class="citem" data-g="' + i + '">' +
        '<span class="ct">' + esc(r.name) + '<small class="catmeta">' + esc(meta.join(' · ')) + '</small></span>' +
        '<span class="catprice">' + (r.price == null ? 'السعر غير منشور' : fmtNum(r.price) + ' ج.م') + '</span></button>';
    }
    box.innerHTML = html;
    box.querySelectorAll('[data-g]').forEach(function(b){
      b.addEventListener('click', function(){ gOpen(rows[parseInt(b.getAttribute('data-g'), 10)]); });
    });
    more.hidden = rows.length <= show;
    more.textContent = 'اعرض المزيد (' + Math.min(40, rows.length - show) + ' كمان)';
  }

  function gOpen(r){
    if (!r) return;
    var h = '<div class="grab"></div><h3>' + esc(r.name) + '</h3><div class="ssub">' + esc(r.group) + ' · ' + esc(r.sub) + '</div>';
    h += '<div class="blk"><div class="bh">السعر</div><div class="pgrid"><div class="pcell"><div class="pk">' + esc(r.store || 'المتجر') + '</div>' +
      (r.price != null ? '<div class="pval">' + fmtNum(r.price) + ' ج.م</div>' : '<div class="pval na">السعر غير منشور</div>') + '</div></div></div>';
    var rows = '';
    function row(k, v){ rows += '<div class="kv"><span class="k">' + k + '</span><span class="v' + (v ? '' : ' na') + '">' + (v ? esc(v) : NA) + '</span></div>'; }
    if (brandShow(r)) row('الماركة', brandShow(r));
    if (r.name_en && r.name_en !== r.name) row('الاسم بالإنجليزي', r.name_en);
    row('الحجم', r.size); row('القسم', r.sub); row('المجموعة', r.group); row('المتجر', r.store);
    row('تاريخ التحقق', fmtDate(r.verified));
    h += '<div class="blk"><div class="bh">بيانات الصنف</div>' + rows + '</div>';
    if (r.url) h += '<div class="srcbox">المصدر: ' + esc(r.src || '') + '<a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.url) + '</a></div>';
    h += '<button class="closebtn" id="sheetClose">قفل</button>';
    var sh = $('sheet');
    sh.innerHTML = h; $('sheetWrap').hidden = false; document.body.style.overflow = 'hidden';
    $('sheetClose').addEventListener('click', function(){ if (H().closeSheet) H().closeSheet(); });
    sh.scrollTop = 0;
  }

  window.ErfniCatalog = {render: render};
})();
