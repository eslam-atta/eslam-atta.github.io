#!/usr/bin/env python3
"""بيحدّث مواعيد السينما في التطبيق من elcinema.com ويكتبها بنفس صيغة pack.

المصدر صفحات HTML عادية بتترندر على السيرفر، مفيش API ولا JSON:
  /theater/<CC>?order=rating&page=N        → سينمات البلد (اسم + محافظة)
  /theater/<id>/?date=YYYY-MM-DD           → مواعيد سينما واحدة في يوم واحد
كل صفحة سينما فيها مبدّل تاريخ فيه الأيام المتاحة، وسياق كل فيلم فيه جدول
مواعيد لكل فئة (Standard، IMAX، إلخ) بالساعة والسعر.

بنمشي على السينمات واحدة واحدة بفاصل زمني بين الطلبات، وبنجمع كله على مستوى
الفيلم زي النسخة اللي التطبيق بيقراها (joinPack في aared/index.html).

لو أي فحص من الفحوصات فشل، السكريبت بيخرج بكود غير صفر وما بيلمسش أي ملف،
فالنسخة القديمة تفضل زي ما هي والتطبيق يعرض إن البيانات خلصت بدل ما يعرض
مواعيد غلط.
"""
import hashlib
import json
import os
import random
import re
import shutil
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

CAIRO = timezone(timedelta(hours=2))
BASE = "https://elcinema.com"
OUT_DIR = os.environ.get("AARED_CINEMA_OUT", "aared/cinema")
TEST = bool(os.environ.get("AARED_CINEMA_TEST"))
PART_CHARS = 130000

# البلدان اللي التطبيق بيعرضها. (كود الموقع، الاسم اللي التطبيق بيعرضه)
COUNTRIES = [("EG", "مصر"), ("SA", "السعودية"), ("AE", "الإمارات")]

DAYS = 4                 # النهارده + 3
DELAY = float(os.environ.get("AARED_CINEMA_DELAY", "1.5"))  # ثانية بين كل طلب
TIMEOUT = 40
ATTEMPTS = 3             # محاولات لكل صفحة قبل ما نعدّها فاشلة
MAX_FAIL_RATIO = 0.10    # لو أكتر من 10% من طلبات السينمات فشلت، بنلغي التحديث

UA = "aared-cinema-refresh/1.0 (+https://eslam-atta.github.io/aared/)"

# الحد الأدنى المقبول قبل ما نكتب أي ملف. لو البيانات أقل من كده يبقى حصل حاجة
# في المصدر أو في القراءة، وبنفضل نعرض النسخة القديمة.
MIN_SHOWINGS = 1200
MIN_CINEMAS = 50
MIN_FILMS = 12
MIN_DAYS = 3

HDRS = {
    "User-Agent": UA,
    "Accept": "text/html,application/xhtml+xml",
    "Accept-Language": "ar,en;q=0.8",
}

# صباحا = AM، ظهرا/عصرا/مساء = PM. نص ساعة الليل 12 مساء يعني 00.
MERIDIEM = {"صباحا": "am", "صباحاً": "am", "ظهرا": "pm", "ظهراً": "pm",
            "عصرا": "pm", "عصراً": "pm", "مساء": "pm", "مساءً": "pm"}

ARABIC_RE = re.compile(r"[\u0600-\u06FF]")


def log(msg):
    print(msg, flush=True)


def fetch(url):
    """بترجع HTML الصفحة. بتحاول ATTEMPTS مرات بفاصل متزايد، وبعدين ترفع استثناء."""
    last = None
    for i in range(ATTEMPTS):
        try:
            req = urllib.request.Request(url, headers=HDRS)
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                if r.status != 200:
                    raise RuntimeError("HTTP %s" % r.status)
                return r.read().decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001 - أي فشل شبكة بنعيد المحاولة عليه
            last = e
            time.sleep(2 + i * 4)
    raise RuntimeError("%s: %s" % (url, str(last)[:120]))


def polite_sleep():
    time.sleep(DELAY + random.uniform(0, 0.4))


def to24(raw):
    """'01:20 ظهرا' → '13:20'. بيرجع None لو الصيغة مش مفهومة."""
    m = re.match(r"\s*(\d{1,2}):(\d{2})\s*(\S*)", raw or "")
    if not m:
        return None
    hh, mm, mer = int(m.group(1)), m.group(2), m.group(3)
    kind = MERIDIEM.get(mer)
    if kind is None:
        # من غير كلمة صباحا/مساء: لو الساعة 12 أو أقل من 12 ومفيش كلمة، بنسيبها زي ما هي
        if 0 <= hh <= 23:
            return "%02d:%s" % (hh, mm)
        return None
    if kind == "am":
        hh = 0 if hh == 12 else hh
    else:
        hh = 12 if hh == 12 else (hh % 12) + 12
    if not (0 <= hh <= 23):
        return None
    return "%02d:%s" % (hh, mm)


def parse_theater_list(html):
    """سينمات صفحة قائمة واحدة: [(id, name, region)]."""
    out = []
    for chunk in html.split('<div class="jumbo-theater')[1:]:
        m = re.search(r'<a href="/theater/(\d+)/">([^<]+)</a>', chunk)
        if not m:
            continue
        tid, name = m.group(1), " ".join(m.group(2).split())
        # المحافظة/المدينة: لينك /theater/CC/<region>، ولو مش موجود بناخد الحي
        # /theater/CC/<region>/<district>، ولو الاتنين مش موجودين بنسيبها فاضية.
        city = ""
        c = re.search(r'<a href="/theater/[A-Z]{2}/\d+">([^<]+)</a>', chunk)
        if c:
            city = " ".join(c.group(1).split())
        else:
            c = re.search(r'<a href="/theater/[A-Z]{2}/\d+/\d+">([^<]+)</a>', chunk)
            if c:
                city = " ".join(c.group(1).split())
        out.append((tid, name, city))
    return out


def parse_cinema_day(html):
    """مواعيد سينما واحدة في يوم واحد.

    بترجع [(work_id, title, poster, booking_url, format, time24, price)]
    كل بلوك بيبدأ ببوستر الفيلم (لينك /work/<id>/ جواه الصورة) وبعده العنوان
    وجدول المواعيد، فبنقطع الصفحة على البوسترات عشان كل حاجة تتنسب لفيلمها.
    """
    marks = list(re.finditer(r'<a href="/work/(\d+)/"><img[^>]*data-src="(https://media[^"]+)"', html))
    rows = []
    for n, m in enumerate(marks):
        wid = m.group(1)
        poster = m.group(2)
        e = marks[n + 1].start() if n + 1 < len(marks) else len(html)
        seg = html[m.start():e]
        tm = re.search(r'<h3><a href="/work/%s/">(.*?)</a></h3>' % wid, seg, re.S)
        title = " ".join(re.sub(r"<[^>]+>", "", tm.group(1)).split()) if tm else ""
        if not title:
            continue
        bm = re.search(r'href="(/booking/%s/\d+/)"' % wid, seg)
        booking = (BASE + bm.group(1)) if bm else ""
        for tbl in re.finditer(
            r'<table[^>]*class="showtimes"[^>]*>(.*?)</table>', seg, re.S
        ):
            body = tbl.group(1)
            fm = re.search(r"<h6[^>]*><strong>(.*?)</strong></h6>", body, re.S)
            fmt = " ".join(re.sub(r"<[^>]+>", "", fm.group(1)).split()) if fm else "Standard"
            for tr in re.finditer(r"<tr[^>]*>(.*?)</tr>", body, re.S):
                row = tr.group(1)
                t = re.search(r"<strong>\s*(\d{1,2}:\d{2}[^<]*)</strong>", row)
                if not t:
                    continue
                hhmm = to24(t.group(1))
                if not hhmm:
                    continue
                pr = re.search(r'<span class="price">(.*?)</span>', row, re.S)
                price = " ".join(re.sub(r"<[^>]+>", "", pr.group(1)).split()) if pr else ""
                rows.append((wid, title, poster, booking, fmt, hhmm, price))
    return rows


def available_dates(html):
    """الأيام اللي مبدّل التاريخ في صفحة السينما بيعرضها."""
    return sorted(set(re.findall(r'<option value="(\d{4}-\d{2}-\d{2})"', html)))


def poster_big(url):
    """نسخة أكبر من البوستر: الصفحة بتعرض 150x200 والتطبيق بيستعمل 320x."""
    if not url:
        return ""
    if "/_150x200_" in url:
        return url.replace("/_150x200_", "/_320x_", 1)
    return url


def cinema_pages_for(country_code):
    """كل صفحات قايمة سينمات بلد: [(id, name, region)]."""
    found = {}
    page = 1
    seen_pages = set()
    while page <= (2 if TEST else 40):
        url = "%s/theater/%s?order=rating&page=%d" % (BASE, country_code, page)
        try:
            html = fetch(url)
        except Exception as e:  # noqa: BLE001
            log("WARN listing %s page %d: %s" % (country_code, page, str(e)[:100]))
            break
        seen_pages.add(page)
        got = parse_theater_list(html)
        new = 0
        for tid, name, city in got:
            if tid not in found:
                found[tid] = (tid, name, city)
                new += 1
        nums = {int(x) for x in re.findall(r"[?&]page=(\d+)", html)}
        nxt = [n for n in sorted(nums) if n > page and n not in seen_pages]
        polite_sleep()
        if not nxt:
            break
        page = nxt[0]
    return list(found.values())


def build(days):
    started = datetime.now(timezone.utc)
    errors = []
    fetch_fail = 0
    fetch_ok = 0

    cinemas = []          # [[name, region, country]]
    cinema_index = {}     # (country_code, theater_id) -> index
    formats, format_index = [], {}
    prices, price_index = [], {}
    bookings, booking_index = [], {}
    films, film_index = {}, {}
    per_country = {}
    window_checked = None

    for code, country_name in COUNTRIES:
        listed = cinema_pages_for(code)
        if TEST:
            listed = listed[:3]
        log("%s: %d cinema(s) listed" % (code, len(listed)))
        if not listed:
            errors.append("no cinemas listed for %s" % code)
            continue

        for tid, name, region in listed:
            ci = None
            for d_i, day in enumerate(days):
                url = "%s/theater/%s/?date=%s" % (BASE, tid, day)
                try:
                    html = fetch(url)
                    fetch_ok += 1
                except Exception as e:  # noqa: BLE001
                    fetch_fail += 1
                    errors.append("%s %s %s: %s" % (code, tid, day, str(e)[:80]))
                    polite_sleep()
                    continue
                if window_checked is None:
                    window_checked = available_dates(html)
                rows = parse_cinema_day(html)
                polite_sleep()
                if not rows:
                    continue
                if ci is None:
                    ci = len(cinemas)
                    cinemas.append([name, region, country_name])
                    cinema_index[(code, tid)] = ci
                for wid, title, poster, booking, fmt, hhmm, price in rows:
                    if wid not in film_index:
                        is_ar = bool(ARABIC_RE.search(title))
                        film_index[wid] = len(films)
                        films[wid] = {
                            "id": wid,
                            "title": title,
                            "title_ar": title if is_ar else "",
                            "poster": poster_big(poster),
                            "lang": "ar" if is_ar else "en",
                            "page": title,
                            "n": 0,
                            "s": [],
                        }
                    if fmt not in format_index:
                        format_index[fmt] = len(formats)
                        formats.append(fmt)
                    if price and price not in price_index:
                        price_index[price] = len(prices)
                        prices.append(price)
                    b_i = 0
                    if booking:
                        if booking not in booking_index:
                            booking_index[booking] = len(bookings)
                            bookings.append(booking)
                        b_i = booking_index[booking] + 1
                    f = films[wid]
                    f["s"].append([
                        ci,
                        d_i,
                        hhmm,
                        format_index[fmt],
                        price_index.get(price, 0),
                        b_i,
                    ])
                    f["n"] += 1

    total_showings = sum(f["n"] for f in films.values())
    for f in films.values():
        f["s"].sort(key=lambda x: (x[0], x[1], x[2]))

    by_country = {}
    for f in films.values():
        for s in f["s"]:
            c = cinemas[s[0]][2]
            by_country[c] = by_country.get(c, 0) + 1

    # ---------- الفحوصات: لو أي واحد فشل بنخرج من غير ما نلمس أي ملف ----------
    problems = []
    if not days or days[0] != datetime.now(CAIRO).strftime("%Y-%m-%d"):
        problems.append("window does not start today: %s" % (days[:1],))
    if len(days) < MIN_DAYS:
        problems.append("window too short: %d day(s)" % len(days))
    if total_showings < MIN_SHOWINGS:
        problems.append("only %d showings (min %d)" % (total_showings, MIN_SHOWINGS))
    if len(cinemas) < MIN_CINEMAS:
        problems.append("only %d cinemas (min %d)" % (len(cinemas), MIN_CINEMAS))
    if len(films) < MIN_FILMS:
        problems.append("only %d films (min %d)" % (len(films), MIN_FILMS))
    if len(by_country) < len(COUNTRIES):
        problems.append("missing countries: %s" % sorted(set(c for _, c in COUNTRIES) - set(by_country)))
    if fetch_ok and fetch_fail / float(fetch_ok + fetch_fail) > MAX_FAIL_RATIO:
        problems.append("%d of %d page fetches failed" % (fetch_fail, fetch_ok + fetch_fail))
    if problems and TEST:
        log("TEST MODE: ignoring gates -> " + "; ".join(problems))
        problems = []
    if problems:
        log("FATAL: " + "; ".join(problems))
        if errors:
            log("first errors: %s" % errors[:5])
        sys.exit(1)

    first, last = days[0], days[-1]
    doc = {
        "v": 1,
        "meta": {
            "checked": datetime.now(CAIRO).strftime("%Y-%m-%d"),
            "source": BASE + "/",
            "window": "%s إلى %s (%d أيام)" % (first, last, len(days)),
            "method": "قراءة صفحات elcinema مباشرة بـ HTTP من غير متصفح: سينمات كل بلد من /theater/<CC>?order=rating&page=N، ومواعيد كل سينما من /theater/<id>/?date=YYYY-MM-DD، والتجميع على مستوى الفيلم.",
            "days": days,
            "films": len(films),
            "films_with_showtimes": sum(1 for f in films.values() if f["n"]),
            "films_without_showtimes": sum(1 for f in films.values() if not f["n"]),
            "cinemas": len(cinemas),
            "showings": total_showings,
            "by_country": by_country,
            "time_note": "الوقت زي ما هو على elcinema (12 ساعة + صباحا/مساء) ومحول لـ 24 ساعة. التوقيت بتوقيت البلد نفسه.",
            "title_note": "title_ar مليان للأفلام اللي عنوانها عربي على الموقع. الأفلام الأجنبية ملهاش عنوان عربي، فبيبقى title_ar فاضي و lang = en.",
            "booking_note": "لينك الحجز هو /booking/<film>/<cinema>/ اللي عليه زرار «احجز» في صفحة السينما، وبيتحط على كل عروض الفيلم في السينما دي. مش كل سينما عندها لينك حجز.",
            "scope_note": "الأفلام اللي هنا هي اللي ليها مواعيد منشورة في الفترة دي. مفيش أفلام من غير مواعيد.",
            "refresh": "بيتحدّث تلقائيًا كل يوم عن طريق .github/workflows/aared-cinema.yml",
            "robots": "elcinema.com/robots.txt بيسمح للزوار كلهم (Allow: /)، والقراءة بفاصل %.1f ثانية بين كل طلب." % DELAY,
            "generated": datetime.now(timezone.utc).isoformat(),
            "run": {
                "ok": True,
                "started": started.isoformat(),
                "finished": datetime.now(timezone.utc).isoformat(),
                "fetches_ok": fetch_ok,
                "fetches_failed": fetch_fail,
                "errors": errors[:10],
            },
        },
        "days": days,
        "cinemas": cinemas,
        "formats": formats,
        "prices": prices,
        "bookings": bookings,
        "films": [films[wid] for wid in film_index],
    }

    text = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
    write_pack(text)
    log("films=%d cinemas=%d showings=%d days=%s..%s parts=see manifest"
        % (len(films), len(cinemas), total_showings, first, last))


def write_pack(text):
    """بيكتب الأجزاء والمانيفست. البارتات بتتقري بـ joinPack، وكل جزء بينتهي
    بسطر جديد التطبيق بيشيله، فالتقسيم آمن في أي مكان."""
    os.makedirs(OUT_DIR, exist_ok=True)
    tmp = os.path.join(OUT_DIR, ".tmp")
    if os.path.isdir(tmp):
        shutil.rmtree(tmp)
    os.makedirs(tmp)
    chunks = [text[i:i + PART_CHARS] for i in range(0, len(text), PART_CHARS)]
    names = []
    for i, chunk in enumerate(chunks):
        fn = "c-%02d.part" % i
        with open(os.path.join(tmp, fn), "w", encoding="utf-8") as f:
            f.write(chunk + "\n")
        names.append(fn)
    man = {"cinema": {
        "sha256": hashlib.sha256(text.encode("utf-8")).hexdigest(),
        "bytes": len(text.encode("utf-8")),
        "parts": names,
        "parts_count": len(names),
    }}
    with open(os.path.join(tmp, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(man, f, ensure_ascii=False, indent=1)

    # بنمسح الأجزاء القديمة اللي مش في المانيفست الجديد، وبعدين بننقل الجديد مكانه
    for fn in os.listdir(OUT_DIR):
        if fn.endswith(".part") and fn not in names:
            os.remove(os.path.join(OUT_DIR, fn))
    for fn in names + ["manifest.json"]:
        os.replace(os.path.join(tmp, fn), os.path.join(OUT_DIR, fn))
    os.rmdir(tmp)
    log("manifest sha256=%s parts=%d bytes=%d"
        % (man["cinema"]["sha256"], len(names), man["cinema"]["bytes"]))


def main():
    today = datetime.now(CAIRO).date()
    days = [(today + timedelta(days=i)).strftime("%Y-%m-%d") for i in range(DAYS)]
    build(days)


if __name__ == "__main__":
    main()
