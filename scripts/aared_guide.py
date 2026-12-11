#!/usr/bin/env python3
"""بيحدّث جدول beIN من الـ API الرسمي بتاع beinsports.com ويكتبه كـ pack للـ app.

المصدر مش صفحة HTML: الصفحة بترندر الجدول client-side من API:
  /api/opta/tv-channel?region=ar-mena            → القنوات ومعاها الـ id
  /api/opta/tv-event?startBefore=&endAfter=&...   → كل برامج الفترة لكل قناة
عشان كده التحديث مش محتاج متصفح خالص.

بيغطي 9 أيام من النهارده (بتوقيت القاهرة)، زي النسخة اللي في التطبيق.
بيكتب aared/guide/g-XX.part + aared/guide/manifest.json (نفس صيغة joinPack).
لو حصل خطأ، بيرجع بكود غير صفر وبيسيب الملفات القديمة زي ما هي.
"""
import hashlib
import json
import os
import sys
import urllib.request
from datetime import datetime, timedelta, timezone

CAIRO = timezone(timedelta(hours=2))
UA = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    "Accept-Language": "ar,en;q=0.8",
}
API_CH = "https://www.beinsports.com/api/opta/tv-channel?region=ar-mena"
API_EV = "https://www.beinsports.com/api/opta/tv-event?searchKey=&startBefore={end}&endAfter={start}&limit=3000"
OUT_DIR = "aared/guide"
DAYS = 9
PART_CHARS = 130000
WEEKDAYS = ["الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"]

COMP_AR = {
    "UEFA Champions League": "دوري أبطال أوروبا لكرة القدم",
    "UEFA Europa League": "الدوري الأوروبي",
    "UEFA Conference League": "دوري المؤتمر الأوروبي",
    "English Premier League": "الدوري الإنجليزي الممتاز",
    "Spanish La Liga": "الدوري الإسباني",
    "Italian Serie A": "الدوري الإيطالي",
    "German Bundesliga": "الدوري الألماني",
    "French Ligue 1": "الدوري الفرنسي",
    "Saudi Pro League": "دوري روشن السعودي",
    "AFC Champions League": "دوري أبطال آسيا",
    "Africa Cup of Nations": "كأس أمم أفريقيا",
    "NBA": "دوري كرة السلة الأمريكي",
}


def get_json(url, timeout=45):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", "replace"))


def main():
    started = datetime.now(timezone.utc)
    errors = []
    try:
        chans = get_json(API_CH).get("rows", [])
    except Exception as e:
        print("FATAL channels:", e)
        sys.exit(1)
    bein = sorted({c["name"] for c in chans if "beIN" in (c.get("name") or "")})
    if not bein:
        print("FATAL: no beIN channels in the API response")
        sys.exit(1)

    today = datetime.now(CAIRO).date()
    last = today + timedelta(days=DAYS - 1)
    # يوم بيوم: الـ API بيرجّع 3000 صف كحد أقصى في الطلب، وفترة 9 أيام بتعدّي الحد ده
    rows = []
    for i in range(DAYS):
        d0 = today + timedelta(days=i)
        s0 = datetime(d0.year, d0.month, d0.day, tzinfo=CAIRO).astimezone(timezone.utc)
        e0 = datetime(d0.year, d0.month, d0.day, 23, 59, 59, tzinfo=CAIRO).astimezone(timezone.utc)
        url = API_EV.format(start=s0.strftime("%Y-%m-%dT%H:%M:%S.000Z"), end=e0.strftime("%Y-%m-%dT%H:%M:%S.000Z"))
        try:
            got = get_json(url).get("rows", [])
        except Exception as e:
            errors.append("day %s: %s" % (d0, str(e)[:80]))
            continue
        if not got:
            errors.append("day %s: zero rows" % d0)
        rows.extend(got)
    if not rows:
        print("FATAL: zero events for the window")
        sys.exit(1)

    days = {}
    total = 0
    for r in rows:
        name = ((r.get("channel") or {}).get("name") or "").strip()
        if name not in bein:
            continue
        sd = r.get("startDate") or ""
        ed = r.get("endDate") or ""
        try:
            s = datetime.fromisoformat(sd.replace("Z", "+00:00")).astimezone(CAIRO)
            e = datetime.fromisoformat(ed.replace("Z", "+00:00")).astimezone(CAIRO)
        except Exception:
            errors.append("bad date: " + sd)
            continue
        d = s.strftime("%Y-%m-%d")
        cat = (r.get("category") or "").strip()
        title = (r.get("title") or "").strip()
        if not title:
            continue
        day = days.setdefault(d, {"weekday": WEEKDAYS[s.weekday()], "channels": {}})
        day["channels"].setdefault(name, []).append({
            "start": s.strftime("%H:%M"),
            "end": e.strftime("%H:%M"),
            "title": title,
            "comp": COMP_AR.get(cat, cat),
            "live": bool(r.get("live")),
        })
        total += 1

    # بنشيل أي يوم قبل النهارده (الـ API بيرجّع برامج الليل اللي بدأت امبارح)
    for k in [k for k in days if k < today.strftime("%Y-%m-%d")]:
        del days[k]
    total = sum(len(v) for d in days.values() for v in d["channels"].values())
    # القنوات اللي مالهاش أي برنامج في الفترة مش بنعرضها
    used = sorted({n for d in days.values() for n in d["channels"]})
    for d in days.values():
        for name in list(d["channels"]):
            if not d["channels"][name]:
                del d["channels"][name]
            else:
                d["channels"][name].sort(key=lambda p: p["start"])
    bein = used

    if not days:
        print("FATAL: nothing grouped")
        sys.exit(1)

    doc = {
        "bein_schedule": {
            "channel_count": len(bein),
            "channels": bein,
            "days": days,
            "total_programmes": total,
            "source": "https://www.beinsports.com/api/opta/tv-event (نفس اللي صفحة جدول البث بتقرأ منه)",
            "method": "API مباشر من غير متصفح: /api/opta/tv-channel للقنوات و /api/opta/tv-event للبرامج",
            "timezone": "Africa/Cairo",
            "timezone_note": "الأوقات اتحوّلت من UTC لتوقيت القاهرة (UTC+2).",
            "checked": today.strftime("%Y-%m-%d"),
        },
        "meta": {
            "generated": datetime.now(timezone.utc).isoformat(),
            "window": {"first": today.strftime("%Y-%m-%d"), "last": last.strftime("%Y-%m-%d"), "days": len(days)},
            "run": {
                "ok": len(errors) == 0,
                "started": started.isoformat(),
                "finished": datetime.now(timezone.utc).isoformat(),
                "channels": len(bein),
                "programmes": total,
                "errors": errors[:10],
            },
        },
    }
    text = json.dumps(doc, ensure_ascii=False, indent=1)
    os.makedirs(OUT_DIR, exist_ok=True)
    parts = [text[i:i + PART_CHARS] for i in range(0, len(text), PART_CHARS)]
    names = []
    for i, chunk in enumerate(parts):
        fn = "g-%02d.part" % i
        # بنضيف سطر جديد في آخر كل جزء: joinPack في التطبيق بيشيل سطر واحد
        # من آخر كل جزء، فلو الجزء نفسه بينتهي بسطر جديد مايتشالش بالغلط.
        with open(os.path.join(OUT_DIR, fn), "w", encoding="utf-8") as f:
            f.write(chunk + "\n")
        names.append(fn)
    man = {"guide": {
        "sha256": hashlib.sha256(text.encode("utf-8")).hexdigest(),
        "bytes": len(text.encode("utf-8")),
        "parts": names,
        "parts_count": len(names),
    }}
    with open(os.path.join(OUT_DIR, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(man, f, ensure_ascii=False, indent=1)
    print("channels=%d days=%d programmes=%d parts=%d bytes=%d" % (len(bein), len(days), total, len(names), man["guide"]["bytes"]))
    if errors:
        print("errors:", errors[:5])


if __name__ == "__main__":
    main()
