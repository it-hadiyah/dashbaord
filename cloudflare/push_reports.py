"""push_reports.py [updates reports on the Cloudflare copy from local report JSON files, without overwriting edits made online:
after every push it saves the server's own copy as .baseline/<id>.json; the next push goes ahead only if the online report
still equals that baseline, otherwise it stops for that report and saves the online version to .baseline/<id>.online.json]

usage:  GATE_PASSWORD=... python push_reports.py <id>=<path to {"report": {...}} json> [...]
        python push_reports.py --create <path> ...   (new report online; prints its id and link)
        python push_reports.py --pull <id> ...   (save the online version, e.g. to bring reviewers' edits back to the PC)
"""
import json, os, sys, urllib.request
from pathlib import Path

URL = "https://hadiyah-reports.tilawa-tajweed-marker.workers.dev"
BASE = Path(__file__).resolve().parent / ".baseline"
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}
FIELDS = ("title", "subtitle", "period", "department", "date", "palette", "template", "options", "sections", "employee", "version")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


def login(pw):
    req = urllib.request.Request(URL + "/__gate", data=urllib.parse.urlencode({"p": pw, "next": "/"}).encode(), headers=UA, method="POST")
    try:
        urllib.request.build_opener(NoRedirect).open(req)
    except urllib.error.HTTPError as e:
        if e.code == 303 and e.headers.get("set-cookie"):
            return e.headers["set-cookie"].split(";")[0]
        raise SystemExit(f"login failed ({e.code}) — wrong GATE_PASSWORD?")
    raise SystemExit("login failed")


def call(cookie, path, body=None):
    req = urllib.request.Request(URL + path, data=body, method="PUT" if body else "GET", headers=dict(UA, cookie=cookie, **({"content-type": "application/json"} if body else {})))
    return json.load(urllib.request.urlopen(req, timeout=60))


def same(a, b):
    k = lambda r: json.dumps([r.get(f) for f in FIELDS], ensure_ascii=False, sort_keys=True)
    return k(a) == k(b)


if __name__ == "__main__":
    import urllib.parse
    sys.stdout.reconfigure(encoding="utf-8")
    pw = os.environ.get("GATE_PASSWORD") or sys.exit("set GATE_PASSWORD")
    BASE.mkdir(exist_ok=True)
    cookie = login(pw)
    args = sys.argv[1:]
    if args and args[0] == "--create":                          # new report online: POST, then baseline it
        for path in args[1:]:
            loc = json.loads(Path(path).read_text(encoding="utf-8"))["report"]
            req = urllib.request.Request(URL + "/api/reports", data=json.dumps(loc, ensure_ascii=False).encode(), method="POST", headers=dict(UA, cookie=cookie, **{"content-type": "application/json"}))
            rid = json.load(urllib.request.urlopen(req, timeout=60))["id"]
            (BASE / f"{rid}.json").write_text(json.dumps(call(cookie, f"/api/reports/{rid}"), ensure_ascii=False, indent=1), encoding="utf-8")
            print("created", rid, f"{URL}/reports/{rid}.html")
        sys.exit(0)
    if args and args[0] == "--pull":
        for rid in args[1:]:
            (BASE / f"{rid}.online.json").write_text(json.dumps(call(cookie, f"/api/reports/{rid}"), ensure_ascii=False, indent=1), encoding="utf-8")
            print("pulled", rid, "->", BASE / f"{rid}.online.json")
        sys.exit(0)
    bad = 0
    for a in args:
        rid, path = a.split("=", 1)
        now = call(cookie, f"/api/reports/{rid}")
        base = BASE / f"{rid}.json"
        if base.exists() and not same(now, json.loads(base.read_text(encoding="utf-8"))):
            (BASE / f"{rid}.online.json").write_text(json.dumps(now, ensure_ascii=False, indent=1), encoding="utf-8")
            print(f"STOP {rid}: edited online since the last push — saved to {BASE / (rid + '.online.json')}; merge first, nothing was overwritten")
            bad += 1
            continue
        loc = json.loads(Path(path).read_text(encoding="utf-8"))["report"]
        now.update({f: loc[f] for f in FIELDS if f in loc})
        call(cookie, f"/api/reports/{rid}", json.dumps(now, ensure_ascii=False).encode())
        base.write_text(json.dumps(call(cookie, f"/api/reports/{rid}"), ensure_ascii=False, indent=1), encoding="utf-8")
        print("pushed", rid)
    sys.exit(1 if bad else 0)
