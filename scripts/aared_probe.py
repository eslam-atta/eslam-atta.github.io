#!/usr/bin/env python3
"""فاحص وصول: بيختبر من سيرفر GitHub Actions هل المصادر التلاتة بتترد ولا لأ.

مش بيكتب أي ملف. بيطبع لكل مصدر: الحالة، الحجم، وأول مؤشرات على إن المحتوى
اللي محتاجينه موجود (عدد البرامج، لينكات السينمات، عدد الماتشات).
"""
import json
import re
import urllib.request
from datetime import datetime, timezone

UA = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    "Accept-Language": "ar,en;q=0.8",
}

TARGETS = [
    ("bein_guide", "https://www.beinsports.com/ar-mena/%D8%AC%D8%AF%D9%88%D9%84-%D8%A7%D9%84%D8%A8%D8%AB"),
    ("elcinema_now", "https://elcinema.com/now"),
    ("elcinema_theater", "https://elcinema.com/theater/1/"),
    ("espn_scoreboard", "https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard"),
]


def get(url, timeout=35):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status, r.read()


def hints(name, txt):
    out = []
    if name == "bein_guide":
        out.append("برنامج=" + str(txt.count("برنامج")))
        out.append("__NEXT_DATA__=" + str(txt.count("__NEXT_DATA__")))
        out.append("self.__next_f=" + str(txt.count("self.__next_f")))
        dates = re.findall(r"20\d\d-\d\d-\d\d", txt)
        out.append("dates=" + str(len(dates)) + (":" + ",".join(sorted(set(dates))[:4]) if dates else ""))
    elif name.startswith("elcinema"):
        out.append("/movie/=" + str(len(re.findall(r"/movie/\d+", txt))))
        out.append("/theater/=" + str(len(re.findall(r"/theater/\d+", txt))))
        out.append("time-ish=" + str(len(re.findall(r"\d{1,2}:\d{2}", txt))))
    elif name == "espn_scoreboard":
        try:
            j = json.loads(txt)
            ev = j.get("events") or []
            out.append("events=" + str(len(ev)))
            if ev:
                out.append("first=" + str(ev[0].get("date")))
        except Exception as e:
            out.append("json-error=" + str(e)[:80])
    return " ".join(out)


def main():
    results = {}
    for name, url in TARGETS:
        try:
            st, body = get(url)
            txt = body.decode("utf-8", "replace")
            title = re.search(r"<title[^>]*>([^<]{0,80})", txt)
            blocked = ""
            for w in ("Just a moment", "Access Denied", "captcha", "Attention Required"):
                if w.lower() in txt[:4000].lower():
                    blocked = w
                    break
            print(f"{name} OK status={st} bytes={len(body)} blocked={blocked or '-'} title={(title.group(1).strip() if title else '')[:60]}")
            print(f"  hints: {hints(name, txt)}")
            results[name] = {"url": url, "ok": True, "status": st, "bytes": len(body),
                             "blocked": blocked, "title": (title.group(1).strip() if title else ""),
                             "hints": hints(name, txt)}
        except Exception as e:
            print(f"{name} FAIL {type(e).__name__}: {str(e)[:160]}")
            results[name] = {"url": url, "ok": False, "error": f"{type(e).__name__}: {str(e)[:200]}"}
    out = {"meta": {"generated": datetime.now(timezone.utc).isoformat(), "note": "فاحص وصول للمصادر من سيرفر الأكشن. مفيش أي بيانات هنا غير الحالة والأحجام."},
           "sources": results}
    with open("aared/probe.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print("wrote aared/probe.json")


if __name__ == "__main__":
    main()
