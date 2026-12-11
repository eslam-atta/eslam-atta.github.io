#!/usr/bin/env python3
"""يجمع عناوين الأخبار من خلاصات aared/news.json ويحفظها في aared/news_stories.json

بيشتغل جوه GitHub Action (سيرفر، مش متصفح) عشان كده مفيش مشكلة CORS.
بياخد العنوان والمقتطف والصورة ولينك الخبر من الخلاصة نفسها، ومش بينسخ نص المقال.

في نوعين خلاصات:
1. خلاصة الموقع نفسه (RSS عادي): العنوان + المقتطف + الصورة + اللينك.
2. خلاصة جوجل لموقع واحد (news.google.com/rss/search?q=site:...): بتتقرا من أي IP
   حتى لو الموقع نفسه بيمنع القراءة الآلية. بترجّع عنوان + وقت + لينك بس (مفيش
   صورة ولا مقتطف)، واللينك تحويل جوجل بيتحوّل للرابط الأصلي على الموقع.
   الخلاصة دي مش مرتبة وفيها بنود قديمة، فبنفلتر على آخر 48 ساعة ونرتب من الأحدث.
"""
import json
import re
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape

UA = {"User-Agent": "Mozilla/5.0 (compatible; AaredNewsBot/1.0; +https://eslam-atta.github.io/aared/)"}
UA_BROWSER = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    "Accept-Language": "ar,en;q=0.8",
}
MAX_PER_FEED = 12
MAX_TOTAL = 300
GOOGLE_PER_SITE = 20
GOOGLE_MAX_AGE_HOURS = 48
GOOGLE_MARK = "news.google.com/rss/search"


def fetch(url, headers=None, data=None, timeout=25):
    req = urllib.request.Request(url, data=data, headers=headers or UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def clean(txt, limit=320):
    if not txt:
        return ""
    txt = re.sub(r"<[^>]+>", " ", txt)
    txt = unescape(txt)
    txt = re.sub(r"\s+", " ", txt).strip()
    return txt[:limit]


def parse_date(raw):
    if not raw:
        return None
    raw = raw.strip()
    try:
        return parsedate_to_datetime(raw).astimezone(timezone.utc)
    except Exception:
        pass
    for fmt in ("%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
        try:
            dt = datetime.strptime(raw, fmt)
            return dt.replace(tzinfo=timezone.utc)
        except Exception:
            continue
    return None


def media_urls(item):
    img, vid = "", ""
    for child in list(item):
        tag = child.tag.split("}")[-1].lower()
        url = child.get("url") or ""
        typ = (child.get("type") or "").lower()
        if tag in ("content", "thumbnail") and url and not img and "image" in typ or (tag in ("content", "thumbnail") and url and not typ and not img):
            img = img or url
        if tag == "enclosure":
            if "video" in typ:
                vid = vid or url
            elif "image" in typ:
                img = img or url
    return img, vid


def parse_feed(raw):
    try:
        root = ET.fromstring(raw)
    except Exception:
        return []
    items = root.findall(".//item")
    if not items:
        items = [e for e in root.iter() if e.tag.split("}")[-1] == "entry"]
    out = []
    for it in items:
        def txt(*names):
            for n in names:
                for child in list(it):
                    if child.tag.split("}")[-1].lower() == n:
                        return (child.text or "").strip()
            return ""
        title = clean(txt("title"), 200)
        if not title:
            continue
        summary = clean(txt("description", "summary", "content"), 320)
        link = txt("link")
        if not link:
            for child in list(it):
                if child.tag.split("}")[-1].lower() == "link" and child.get("href"):
                    link = child.get("href")
                    break
        date_raw = txt("pubdate", "published", "updated", "date")
        img, vid = media_urls(it)
        if not vid and ("youtube.com" in link or "youtu.be" in link):
            vid = link
        out.append({
            "title": title,
            "summary": summary,
            "link": link,
            "image": img,
            "video": vid,
            "time": parse_date(date_raw).isoformat() if parse_date(date_raw) else "",
        })
    return out


# ---------- خلاصة جوجل لموقع واحد ----------

def fetch_google_feed(url, tries=3):
    """جوجل بترد 429 لو الطلبات كتير ورا بعض، فبنعيد المحاولة بهدوء."""
    last = None
    for i in range(tries):
        try:
            return fetch(url, headers=UA_BROWSER, timeout=30)
        except Exception as e:
            last = e
            time.sleep(4 * (i + 1))
    raise last


def is_google_feed(url):
    return GOOGLE_MARK in (url or "")


def parse_google_feed(raw, max_age_hours=GOOGLE_MAX_AGE_HOURS):
    """بيرجّع بنود آخر 48 ساعة مرتبة من الأحدث. عنوان + وقت + لينك جوجل بس."""
    try:
        root = ET.fromstring(raw)
    except Exception:
        return []
    cutoff = datetime.now(timezone.utc) - timedelta(hours=max_age_hours)
    out = []
    for it in root.findall(".//item"):
        title = (it.findtext("title") or "").strip()
        link = (it.findtext("link") or "").strip()
        if not title or not link:
            continue
        dt = parse_date(it.findtext("pubDate") or "")
        if dt and dt < cutoff:
            continue
        src = it.find("source")
        src_name = (src.text or "").strip() if src is not None else ""
        if src_name and title.endswith(" - " + src_name):
            title = title[: -(len(src_name) + 3)].strip()
        out.append({
            "title": clean(title, 200),
            "summary": "",
            "link": link,
            "image": "",
            "video": "",
            "time": dt.isoformat() if dt else "",
        })
    out.sort(key=lambda s: s.get("time") or "", reverse=True)
    return out


def _decode_garturl(resp):
    """الرد من batchexecute جواه JSON نصي فيه garturlres والرابط الأصلي."""
    try:
        arr = json.loads(resp.split("\n\n", 1)[-1])
    except Exception:
        return ""
    for row in arr:
        if isinstance(row, list) and len(row) > 2 and row[0] == "wrb.fr":
            try:
                inner = json.loads(row[2])
            except Exception:
                continue
            if isinstance(inner, list) and inner and inner[0] == "garturlres":
                return (inner[1] or "").strip()
    return ""


def resolve_google_link(link, tries=3):
    """بيحوّل لينك news.google.com/rss/articles/... للرابط الأصلي على الموقع.

    لو التحويل فشل بيرجّع لينك جوجل زي ما هو (بيفتح الخبر عادي في المتصفح).
    """
    if "news.google.com" not in link:
        return link
    for _ in range(tries):
        try:
            html = fetch(link, headers=UA_BROWSER, timeout=25).decode("utf-8", "replace")
            sg = re.search(r'data-n-a-sg="([^"]+)"', html)
            ts = re.search(r'data-n-a-ts="([^"]+)"', html)
            if not (sg and ts):
                continue
            aid = link.split("/articles/")[1].split("?")[0]
            inner = json.dumps(
                [
                    "garturlreq",
                    [
                        ["X", "X", ["X", "X"], None, None, 1, 1, "EG:ar", None, 1, None, None, None, None, None, 0, 1],
                        "X", "X", 1, [1, 1, 1], 1, 1, None, 0, 0, None, 0,
                    ],
                    aid, ts.group(1), sg.group(1),
                ],
                ensure_ascii=False, separators=(",", ":"),
            )
            body = "f.req=" + urllib.parse.quote(
                json.dumps([[["Fbv4je", inner]]], ensure_ascii=False, separators=(",", ":")), safe=""
            )
            resp = fetch(
                "https://news.google.com/_/DotsSplashUi/data/batchexecute",
                headers=dict(UA_BROWSER, **{"Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"}),
                data=body.encode(),
                timeout=25,
            ).decode("utf-8", "replace")
            url = _decode_garturl(resp)
            if url and looks_like_article(url):
                return url
        except Exception:
            continue
    return link


def looks_like_article(url):
    """جوجل ساعات بترجّع صفحة القسم بدل الخبر (مثال: shorouknews.com/mobile/).
    بنرفض الرابط اللي مالوش مسار حقيقي، وبنرجع للينك جوجل في الحالة دي."""
    if not re.match(r"^https?://", url or ""):
        return False
    rest = re.sub(r"^https?://[^/]+", "", url).strip("/")
    if len(rest) < 12:
        return False
    if not re.search(r"(news|details|articles?|story|\d{4,}|\.aspx|\.html)", rest, re.I):
        return False
    return True


def main():
    with open("aared/news.json", encoding="utf-8") as f:
        cfg = json.load(f)
    feeds = cfg.get("feeds", [])
    stories, ok, failed, google_log = [], 0, [], []
    seen_links = set()
    for f in feeds:
        name = f.get("name", "")
        try:
            if is_google_feed(f.get("feed")):
                raw = fetch_google_feed(f["feed"])
                got = parse_google_feed(raw)
                if not got:
                    failed.append({"name": name, "feed": f.get("feed", ""), "error": "no fresh items"})
                    continue
                ok += 1
                n = resolved = fallback = 0
                for s in got:
                    if n >= GOOGLE_PER_SITE:
                        break
                    url = resolve_google_link(s["link"])
                    if "/Tags/" in url or url in seen_links:
                        continue
                    if url == s["link"]:
                        fallback += 1
                    else:
                        resolved += 1
                    s["link"] = url
                    s["via"] = "google_news_site"
                    s["source"] = name
                    s["region"] = f.get("region", "")
                    s["cat"] = f.get("cat", "")
                    seen_links.add(url)
                    stories.append(s)
                    n += 1
                google_log.append({"name": name, "items": n, "resolved": resolved, "google_link_fallback": fallback})
                time.sleep(1.2)
                continue
            raw = fetch(f["feed"])
            got = parse_feed(raw)
        except Exception as e:
            failed.append({"name": name, "feed": f.get("feed", ""), "error": str(e)[:120]})
            continue
        if not got:
            failed.append({"name": name, "feed": f.get("feed", ""), "error": "no items"})
            continue
        ok += 1
        for s in got[:MAX_PER_FEED]:
            s["source"] = name
            s["region"] = f.get("region", "")
            s["cat"] = f.get("cat", "")
            stories.append(s)
            seen_links.add(s.get("link") or "")
    stories.sort(key=lambda s: s.get("time") or "", reverse=True)
    uniq, seen_u = [], set()
    for s in stories:
        k = (s.get("link") or "").strip()
        if k and k in seen_u:
            continue  # نفس الخبر بيطلع في أكتر من خلاصة لنفس الموقع
        if k:
            seen_u.add(k)
        uniq.append(s)
    dupes = len(stories) - len(uniq)
    stories = uniq[:MAX_TOTAL]
    out = {
        "meta": {
            "generated": datetime.now(timezone.utc).isoformat(),
            "feeds_total": len(feeds),
            "feeds_ok": ok,
            "feeds_failed": failed,
            "count": len(stories),
            "dupes_removed": dupes,
            "google_news": google_log,
            "note": "عناوين ومقتطفات من خلاصات المواقع نفسها. النص الكامل عند المصدر، ومفيش أي مقال منسوخ هنا.",
        },
        "stories": stories,
    }
    with open("aared/news_stories.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print("feeds ok:", ok, "stories:", len(stories), "failed:", len(failed))
    print("google:", google_log)


if __name__ == "__main__":
    main()
