#!/usr/bin/env python3
"""يجمع عناوين الأخبار من خلاصات aared/news.json ويحفظها في aared/news_stories.json

بيشتغل جوه GitHub Action (سيرفر، مش متصفح) عشان كده مفيش مشكلة CORS.
بياخد العنوان والمقتطف والصورة ولينك الخبر من الخلاصة نفسها، ومش بينسخ نص المقال.
"""
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from html import unescape

UA = {"User-Agent": "Mozilla/5.0 (compatible; AaredNewsBot/1.0; +https://eslam-atta.github.io/aared/)"}
MAX_PER_FEED = 12
MAX_TOTAL = 240


def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=25) as r:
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


def main():
    with open("aared/news.json", encoding="utf-8") as f:
        cfg = json.load(f)
    feeds = cfg.get("feeds", [])
    stories, ok, failed = [], 0, []
    for f in feeds:
        try:
            raw = fetch(f["feed"])
            got = parse_feed(raw)
        except Exception as e:
            failed.append({"name": f.get("name", ""), "feed": f.get("feed", ""), "error": str(e)[:120]})
            continue
        if not got:
            failed.append({"name": f.get("name", ""), "feed": f.get("feed", ""), "error": "no items"})
            continue
        ok += 1
        for s in got[:MAX_PER_FEED]:
            s["source"] = f.get("name", "")
            s["region"] = f.get("region", "")
            s["cat"] = f.get("cat", "")
            stories.append(s)
    stories.sort(key=lambda s: s.get("time") or "", reverse=True)
    stories = stories[:MAX_TOTAL]
    out = {
        "meta": {
            "generated": datetime.now(timezone.utc).isoformat(),
            "feeds_total": len(feeds),
            "feeds_ok": ok,
            "feeds_failed": failed,
            "count": len(stories),
            "note": "عناوين ومقتطفات من خلاصات المواقع نفسها. النص الكامل عند المصدر، ومفيش أي مقال منسوخ هنا.",
        },
        "stories": stories,
    }
    with open("aared/news_stories.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print("feeds ok:", ok, "stories:", len(stories), "failed:", len(failed))


if __name__ == "__main__":
    main()
