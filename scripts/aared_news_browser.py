#!/usr/bin/env python3
"""يقرا صفحات المواقع اللي مش عندها خلاصة (browser_fallbacks) بمتصفح حقيقي،
ويضيف اللي بيوصل منه على aared/news_stories.json.

بيشتغل بعد aared_news.py جوه الـ Action. محتاج Playwright + Chromium.
"""
import json
import re
from datetime import datetime, timezone

EXTRACT_JS = r"""
() => {
  var BAD_HREF = /(\/tag\/|\/tags\/|\/search|\/author|\/writer|\/category|\/section|\/video\b|\/videos|\/live\b|\/photos|\/gallery|\.pdf$|login|subscribe|#)/i;
  var CSSJUNK = /\{[^}]*\}|var\(--|color:|font-|\.pulse/;
  function relTime(s){
    var m = s.match(/^(منذ\s+(?:\d+\s+)?(?:لحظات|لحظة|دقيقة|دقائق|دقيقتين|ساعة|ساعات|ساعتين|يوم|أيام|يومين|أسبوع|أسابيع|شهر|أشهر|سنة|سنوات)(?:\s+و?\s*\d+\s*\S+)?)\s*/);
    return m ? m[1] : "";
  }
  var out=[], seenU={}, seenT={};
  var nodes=document.querySelectorAll("a[href]");
  for(var i=0;i<nodes.length&&out.length<60;i++){
    var a=nodes[i], href=a.href||"";
    var txt=(a.textContent||"").replace(/\s+/g," ").trim();
    if(CSSJUNK.test(txt)) continue;
    var rt=relTime(txt); if(rt) txt=txt.slice(rt.length).trim();
    txt=txt.replace(/\s*\|\s*$/,"").replace(/^[-–—\s]+/,"").trim();
    if(txt.length<25||txt.length>200) continue;
    if(!/^https?:/.test(href)) continue;
    if(/(facebook|twitter|x\.com|instagram|youtube|whatsapp|telegram|mailto|tiktok|linkedin|snapchat|apple\.com|play\.google)/i.test(href)) continue;
    if(BAD_HREF.test(href)) continue;
    if(seenU[href]||seenT[txt]) continue;
    var img=a.querySelector("img");
    if(!img&&a.parentElement)img=a.parentElement.querySelector("img");
    if(!img&&a.parentElement&&a.parentElement.parentElement)img=a.parentElement.parentElement.querySelector("img");
    var src=img?(img.currentSrc||img.src||img.getAttribute("data-src")||img.getAttribute("data-lazy-src")||img.getAttribute("data-original")||""):"";
    if(/logo|icon|sprite|placeholder|default\.(jpg|png)/i.test(src)) src="";
    var tm=rt, tel=a.closest("article,li,div,section");
    if(tel){ var tEl=tel.querySelector("time"); if(tEl){ var dt=tEl.getAttribute("datetime")||""; if(dt) tm=dt; else if(!tm) tm=(tEl.textContent||"").trim().slice(0,25);} }
    if(!tm && tel){ var m=(tel.innerText||"").match(/(\d{1,2}:\d{2}\s*(?:ص|م|AM|PM)?)/); if(m) tm=m[1]; }
    seenU[href]=1; seenT[txt]=1;
    out.push({title:txt,url:href,img:src,time:tm||""});
  }
  return out;
}
"""

EXTRA_BROWSER = [
    {"name": "العربي الجديد", "region": "عربي", "cat": "أخبار", "url": "https://www.alaraby.co.uk/"},
]


def ntitle(t):
    """مفتاح مقارنة للعناوين: من غير تشكيل ولا علامات، عشان نمسك التكرار بين
    خلاصة جوجل وصفحة الموقع لنفس الخبر."""
    t = (t or "").lower()
    t = re.sub(r"[\u064B-\u0652]", "", t)
    t = re.sub(r"[^\w\u0600-\u06FF]+", " ", t)
    return re.sub(r"\s+", " ", t).strip()[:80]


def main():
    from playwright.sync_api import sync_playwright

    cfg = json.load(open("aared/news.json", encoding="utf-8"))
    targets = list(cfg.get("browser_fallbacks", []))
    names = {t.get("name") for t in targets}
    for e in EXTRA_BROWSER:
        if e["name"] not in names:
            targets.append(e)

    try:
        data = json.load(open("aared/news_stories.json", encoding="utf-8"))
    except Exception:
        data = {"meta": {}, "stories": []}
    stories = data.get("stories", [])
    have = {s.get("link") for s in stories}
    have_t = {ntitle(s.get("title")) for s in stories}
    by_title = {ntitle(s.get("title")): s for s in stories}

    ok, failed, diag = [], [], []
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        ctx = browser.new_context(
            locale="ar-EG",
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
            viewport={"width": 1280, "height": 900},
        )
        for t in targets:
            page = ctx.new_page()
            try:
                page.goto(t["url"], wait_until="domcontentloaded", timeout=45000)
                page.wait_for_timeout(3500)
                items = page.evaluate(EXTRACT_JS)
            except Exception as e:
                failed.append({"name": t.get("name"), "url": t.get("url"), "error": str(e)[:140]})
                diag.append({"name": t.get("name"), "url": t.get("url"), "error": str(e)[:140]})
                page.close()
                continue
            try:
                d = page.evaluate(
                    "() => { var b=document.body?document.body.innerText:'';"
                    " return {title: document.title||'', len: b.length,"
                    " anchors: document.querySelectorAll('a[href]').length,"
                    " txt: b.slice(0,180)}; }"
                )
            except Exception as e:
                d = {"title": "", "len": 0, "anchors": 0, "txt": "", "error": str(e)[:100]}
            block = ""
            blob = (d.get("title") or "") + " " + (d.get("txt") or "")
            for w in ("Access Denied", "Forbidden", "Just a moment", "Cloudflare", "captcha", "403 Forbidden", "not available in your country", "Service Unavailable"):
                if w.lower() in blob.lower():
                    block = w
                    break
            if not block and (d.get("len") or 0) < 400:
                block = "empty page"
            diag.append({"name": t.get("name"), "url": t.get("url"), "title": (d.get("title") or "")[:80],
                         "len": d.get("len"), "anchors": d.get("anchors"), "blocked": block,
                         "txt": (d.get("txt") or "")[:120]})
            n = 0
            for it in items:
                link = it.get("url") or ""
                if not link or link in have:
                    continue
                key = ntitle(it.get("title"))
                if key in by_title:
                    # نفس الخبر موجود (غالبًا من خلاصة جوجل): بناخد منه الصورة بس
                    ex = by_title[key]
                    if not ex.get("image") and it.get("img"):
                        ex["image"] = it["img"]
                    continue
                raw_time = it.get("time") or ""
                iso = ""
                if re.match(r"^\d{4}-\d{2}-\d{2}", raw_time):
                    try:
                        iso = datetime.fromisoformat(raw_time.replace("Z", "+00:00")).astimezone(timezone.utc).isoformat()
                    except Exception:
                        iso = ""
                have.add(link)
                have_t.add(key)
                by_title[key] = stories[-1]
                stories.append({
                    "title": it.get("title", ""),
                    "summary": "",
                    "link": link,
                    "image": it.get("img", ""),
                    "video": "",
                    "time": iso,
                    "time_text": "" if iso else raw_time,
                    "source": t.get("name", ""),
                    "region": t.get("region", ""),
                    "cat": t.get("cat", ""),
                    "via": "browser",
                })
                n += 1
            ok.append({"name": t.get("name"), "items": n})
            page.close()
        browser.close()

    stories.sort(key=lambda s: s.get("time") or "", reverse=True)
    data["stories"] = stories[:320]
    meta = data.setdefault("meta", {})
    meta["browser_ok"] = ok
    meta["browser_failed"] = failed
    meta["browser_diag"] = diag
    meta["browser_updated"] = datetime.now(timezone.utc).isoformat()
    meta["count"] = len(data["stories"])
    json.dump(data, open("aared/news_stories.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("browser ok:", ok, "failed:", failed)
    print("browser diag:", diag)


if __name__ == "__main__":
    main()
