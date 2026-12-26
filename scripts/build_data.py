#!/usr/bin/env python3
"""Build data/geo.js and data/fish.js for the Ontario fish run map.

Downloads are cached in .cache/, so a second run is quick. Delete .cache/gl_*.csv
to refresh the Great Lakes temperatures. Needs: numpy, openpyxl, curl.
"""
import heapq
import collections, concurrent.futures as cf, csv, datetime as dt, hashlib, html, json, math, re, subprocess, urllib.parse
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
C = ROOT / ".cache"
C.mkdir(exist_ok=True)
MOE = "https://files.ontario.ca/moe_mapping/downloads/2Water/"
LIO = "https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/"
NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
PWQMN = ["PWQMN-2000_2009", "PWQMN_2010_2018a", "PWQMN_2019-2021Marn", "PWQMN_March22_2021-2024", "PWQMN_2025"]
WQP = {"lotw": "-95.3,48.8,-94.4,49.4", "rainy": "-94.7,48.55,-93.3,48.75", "stmarys": "-84.7,46.1,-84.1,46.6",
       "niagara": "-79.1,42.85,-78.85,43.3", "detroit": "-83.2,42.0,-82.9,42.4",
       "stclair": "-82.55,42.55,-82.4,43.02", "stlaw": "-76.4,44.0,-74.7,45.02"}

# the boxes also catch side creeks, ponds and sewers: keep only stations on the main water
MAIN = {"lotw": r"woods|low:|traverse bay|muskeg bay|buffalo bay", "rainy": r"^rainy r", "stmarys": r"mary's river|gumshoe|ballpark|back bay|sugar island",
        "niagara": r"^niagara r", "detroit": r"detroit r", "stclair": r"^st\.? clair r", "stlaw": r"st\.? lawrence"}


def curl(url, out=None, data=None, timeout=300):
    a = ["curl", "-sSfL", "--retry", "2", "-m", str(timeout), url]
    if out: a += ["-o", str(out)]
    if data: a += ["-d", urllib.parse.urlencode(data)]
    return subprocess.run(a, check=True, capture_output=not out).stdout


def cached(name, url):
    p = C / name
    if not p.exists():
        p.parent.mkdir(exist_ok=True)
        curl(url, p)
    return p


def lio(layer, where, bbox=None, fields="OGF_ID", geom=True, tol=0.0012, prec=4):
    """Query a Land Information Ontario layer, following pages, with an on-disk cache."""
    d = dict(where=where, outFields=fields, returnGeometry=str(geom).lower(), outSR=4326,
             maxAllowableOffset=tol, geometryPrecision=prec, f="json")
    if bbox: d.update(geometry=",".join(map(str, bbox)), geometryType="esriGeometryEnvelope", inSR=4326,
                      spatialRel="esriSpatialRelIntersects")
    key = C / "lio" / (hashlib.sha1((layer + str(sorted(d.items()))).encode()).hexdigest() + ".json")
    if key.exists(): return json.loads(key.read_text())
    out, off = [], 0
    while True:
        j = json.loads(curl(LIO + layer + "/query", data={**d, "resultOffset": off}, timeout=90))
        if "features" not in j: raise RuntimeError(f"{layer} {where}: {j}")
        out += j["features"]; off += len(j["features"])
        if not j.get("exceededTransferLimit"): break
    key.parent.mkdir(exist_ok=True)
    key.write_text(json.dumps(out))
    return out


# ---------- projection: Lambert conformal conic, 100 m units, y down ----------
R = 63710
P1, P2, P0, L0 = map(math.radians, (44.5, 53.5, 48, -85))
_n = math.log(math.cos(P1) / math.cos(P2)) / math.log(math.tan(math.pi/4+P2/2) / math.tan(math.pi/4+P1/2))
_F = math.cos(P1) * math.tan(math.pi/4+P1/2)**_n / _n
_r0 = R * _F / math.tan(math.pi/4+P0/2)**_n


def proj(lon, lat):
    r = R * _F / math.tan(math.pi/4 + math.radians(lat)/2)**_n
    t = _n * (math.radians(lon) - L0)
    return r * math.sin(t), r * math.cos(t) - _r0


def simplify(pts, tol):
    """Douglas-Peucker, iterative."""
    if len(pts) < 3: return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    st = [(0, len(pts) - 1)]
    while st:
        a, b = st.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        L = math.hypot(x2 - x1, y2 - y1); m, k = 0, None
        for i in range(a + 1, b):
            x, y = pts[i]
            d = abs((x2-x1)*(y1-y) - (x1-x)*(y2-y1)) / L if L else math.hypot(x-x1, y-y1)
            if d > m: m, k = d, i
        if m > tol: keep[k] = True; st += [(a, k), (k, b)]
    return [p for p, q in zip(pts, keep) if q]


def path(parts, tol, close=False, min_span=0):
    s = ""
    for p in parts:
        q = [proj(*c[:2]) for c in p]
        xs, ys = [c[0] for c in q], [c[1] for c in q]
        if max(xs)-min(xs) + max(ys)-min(ys) < min_span: continue
        q = [(round(x), round(y)) for x, y in simplify(q, tol)]
        q = [c for i, c in enumerate(q) if not i or c != q[i-1]]
        if len(q) < (3 if close else 2): continue
        s += "M%d,%dl" % q[0] + " ".join("%d,%d" % (b[0]-a[0], b[1]-a[1]) for a, b in zip(q, q[1:])) + ("z" if close else "")
    return s


# ---------- temperature ----------
def doy(d): return min((dt.date(2001, d.month, min(d.day, 28) if d.month == 2 else d.day) - dt.date(2001, 1, 1)).days + 1, 365)


def parse_date(s):
    s = str(s).replace("-", "")[:8]
    try: return dt.date(int(s[:4]), int(s[4:6]), int(s[6:8]))
    except ValueError: return None


def stream_temps():
    st = {r["STATION"].strip("'").zfill(11): r for r in csv.DictReader(
        open(cached("PWQMN-Stations.csv", MOE + "PWQMN/PWQMN-Stations.csv"), encoding="utf-8-sig", errors="replace"))}
    out = collections.defaultdict(list)
    for f in PWQMN:
        for r in csv.DictReader(open(cached(f + ".csv", MOE + f"PWQMN/{f}.csv"), encoding="utf-8-sig", errors="replace")):
            if (r.get("PARM_DESCRIPTION") or r.get("Analyte") or "").upper() not in ("TEMPERATURE, WATER", "WATER TEMPERATURE"): continue
            s = st.get((r.get("STATION") or r.get("Collection Site")).strip("'").zfill(11))
            d = parse_date(r.get("DATE_YYYYMMDD") or r.get("Collection Date"))
            try: v = float(r.get("RESULT") or r.get("Result"))
            except (TypeError, ValueError): continue
            if s and s["LONGITUDE"] and d and -1 <= v <= 33:
                out[s["NAME"]].append((doy(d), max(v, 0), float(s["LONGITUDE"]), float(s["LATITUDE"])))
    return out


def lake_temps():
    import openpyxl
    out = collections.defaultdict(list)
    ws = openpyxl.load_workbook(C / "simcoe.xlsx", read_only=True).worksheets[0]
    for i, r in enumerate(ws.iter_rows(values_only=True)):
        if i and r[1] and r[2] >= 2000 and all(isinstance(x, (int, float)) for x in r[3:5]) and r[3] <= 1:
            out["simcoe"].append((doy(r[1]), max(r[4], 0)))
    p = cached("musk.xlsx", MOE + "inlandlakes/Muscoka/Muskoka_Lakes_Temp_Dssolved_O2_1976-2025.xlsx")
    for i, r in enumerate(openpyxl.load_workbook(p, read_only=True).worksheets[0].iter_rows(values_only=True)):
        if not i or not r[5]: continue
        d = dt.datetime.strptime(r[5], "%d-%b-%Y") if isinstance(r[5], str) else r[5]
        if d.year >= 2000 and all(isinstance(x, (int, float)) for x in r[6:8]) and r[6] <= 1: out["dorset"].append((doy(d), max(r[7], 0)))
    for k, bb in WQP.items():
        q = urllib.parse.urlencode({"bBox": bb, "characteristicName": "Temperature, water", "startDateLo": "01-01-2000",
                                    "mimeType": "csv", "dataProfile": "narrowResult"})
        U = lambda t: f"https://www.waterqualitydata.us/data/{t}/search?" + (q if t == "Result" else q.replace("&dataProfile=narrowResult", ""))
        ok = {r["MonitoringLocationIdentifier"] for r in csv.DictReader(open(cached(f"wqp_{k}_stations.csv", U("Station")), errors="replace"))
              if re.search(MAIN[k], r["MonitoringLocationName"], re.I)}
        for r in csv.DictReader(open(cached(f"wqp_{k}.csv", U("Result")), errors="replace")):
            if r["MonitoringLocationIdentifier"] not in ok: continue
            d = parse_date(r["ActivityStartDate"])
            try: v = float(r["ResultMeasureValue"])
            except ValueError: continue
            if "F" in r["ResultMeasure/MeasureUnitCode"]: v = (v - 32) / 1.8
            try:
                if float(r["ResultDepthHeightMeasure/MeasureValue"]) > 2: continue
            except (KeyError, ValueError): pass
            if d and -1 <= v <= 33: out["wqp:" + k].append((doy(d), max(v, 0)))
    return out


def basis(x):
    w = 2 * np.pi * np.asarray(x, float) / 365
    return np.stack([np.ones_like(w), np.cos(w), np.sin(w), np.cos(2*w), np.sin(2*w)], 1)


def fit(rows):
    """Two-harmonic seasonal curve floored at 0 °C. Returns coefficients, scatter (SD) and sample count."""
    # near-zero in summer is a blank stored as 0, not a reading; also drop values far outside their month's spread
    rows = [r for r in rows if r[1] > 4 or not 130 < r[0] < 290]
    m = collections.defaultdict(list)
    for r in rows: m[(r[0]-1)*12//365].append(r[1])
    med = {k: np.median(v) for k, v in m.items()}
    lim = {k: 4 * max(1.5, 1.4826*np.median(np.abs(np.array(v) - med[k]))) for k, v in m.items()}
    rows = [r for r in rows if abs(r[1] - med[k := (r[0]-1)*12//365]) < lim[k]]
    x = np.array([r[0] for r in rows]); y = np.array([r[1] for r in rows], float); w = np.ones(len(y))
    if ((x < 60) | (x > 350)).sum() < 8:   # rivers are rarely sampled in winter: pin January-February near freezing
        x = np.r_[x, 10, 20, 30, 40, 50]; y = np.r_[y, [.2]*5]; w = np.r_[w, [max(2, len(rows)/60)]*5]
    target = y.copy()
    for _ in range(25):   # let the curve dip below 0 in winter, since water stops at freezing
        B = basis(x); c = np.linalg.solve(B.T @ (B * w[:, None]) + 1e-6*np.eye(5), B.T @ (target * w))
        p = B @ c; target = np.where(y < .8, np.minimum(y, p), y)
    n = len(rows); warm = (x[:n] > 90) & (x[:n] < 330)
    return [round(float(v), 3) for v in c], round(float(np.std((y - np.maximum(p, 0))[:n][warm])), 1), n


def great_lake(k):
    f = cached(f"gl_{k}.csv", f"https://apps.glerl.noaa.gov/coastwatch/webdata/statistic/csv/all_year_glsea_avg_{k}_C.csv")
    R_ = list(csv.reader(open(f))); yrs = R_[0][1:]; cur = yrs[-1]
    a = np.array([[float(v) if v.strip() else np.nan for v in r[1:]] for r in R_[1:366]])
    past = a[:, :-1]
    sm = lambda v: np.convolve(np.r_[v[-7:], v, v[:7]], np.ones(15)/15, "valid")
    q = lambda v: [round(float(t), 1) for t in v]
    now = a[:, -1]; last = int(np.where(~np.isnan(now))[0][-1])
    return dict(mean=q(sm(np.nanmean(past, 1))), lo=q(sm(np.nanpercentile(past, 10, axis=1))), hi=q(sm(np.nanpercentile(past, 90, axis=1))),
                now=[None if np.isnan(v) else round(float(v), 1) for v in now[:last+1]], year=int(cur), years=[int(yrs[0]), int(yrs[-2])])


# ---------- species ----------
def species():
    J = json.loads((ROOT / "data/species.json").read_text())["species"]
    mon = {m: i for i, m in enumerate("January February March April May June July August September October November December".split(), 1)}
    rng = lambda s: [float(v) for v in re.findall(r"\d+(?:\.\d+)?", s)[:2]]
    for s in J:
        t = cached(f"of/{s['fid']}.html", f"https://www.ontariofishes.ca/fish_detail.php?FID={s['fid']}").read_text(errors="ignore")
        L = [x.strip() for x in html.unescape(re.sub(r"</?[A-Za-z][^>]*>", "\n", t)).split("\n") if x.strip()]
        g = lambda k: next(L[i+1] for i, x in enumerate(L) if x.startswith(k))
        hab = g("Habitat Preference"); m = re.search(r"prefer\w+(?: water)? temperature range (\d+)-(\d+)", hab)
        ms = [mon[v] for v in g("Spawning Month").split("-")]
        a = dt.date(2001, ms[0], 1); b = dt.date(2001, ms[-1] % 12 + 1, 1) - dt.timedelta(1)
        b = dt.date(2001, ms[-1], b.day)
        s.update(sci=g("Species"), regime=g("Thermal Regime"), habitat=hab.split("; preferred")[0], pref=[int(v) for v in m.groups()] if m else None,
                 months=g("Spawning Month"), spawn=rng(g("Spawning Temperature")), clip=[doy(a), doy(b)], length=g("Adult Length"),
                 life=g("Lifespan"), record=g("Record Weight"), origin=g("Ontario Origin"), status=g("SARO Status"))
    return J


ARA = {"rainbow": "Rainbow Trout", "chinook": "Chinook Salmon", "coho": "Coho Salmon", "pink": "Pink Salmon", "atlantic": "Atlantic Salmon",
       "brown": "Brown Trout", "brook": "Brook Trout", "laketrout": "Lake Trout", "whitefish": "Lake Whitefish", "cisco": "Cisco",
       "walleye": "Walleye", "sauger": "Sauger", "perch": "Yellow Perch", "pike": "Northern Pike", "musky": "Muskellunge",
       "smallmouth": "Smallmouth Bass", "largemouth": "Largemouth Bass", "crappie": "Black Crappie", "whitebass": "White Bass",
       "catfish": "Channel Catfish", "sturgeon": "Lake Sturgeon", "burbot": "Burbot", "smelt": "Rainbow Smelt", "bluegill": "Bluegill"}


def ara(w):
    n = w.get("match", w["name"]); r = []
    for l in (1, 2):
        r += lio(f"LIO_Open07/MapServer/{l}", f"OFFICIAL_WATERBODY_NAME='{n}'", w.get("bbox"),
                 "FISHERIES_MANAGEMENT_ZONE_ID,FISH_SPECIES_SUMMARY", geom=w.get("geom") == "ara")
    names = set(x.strip().split(" (")[0] for f in r for x in (f["attributes"]["FISH_SPECIES_SUMMARY"] or "").split(","))
    z = collections.Counter(f["attributes"]["FISHERIES_MANAGEMENT_ZONE_ID"] for f in r if f["attributes"]["FISHERIES_MANAGEMENT_ZONE_ID"])
    return [k for k, v in ARA.items() if v in names], (z.most_common(1)[0][0] if z else None), r


def shape(w):
    if w.get("geom") == "ara":
        gs = [f["geometry"] for f in ara(w)[2] if f.get("geometry")]
    else:
        c = []
        for n in [w.get("match", w["name"])] + w.get("alias", []):
            c += [f"OFFICIAL_NAME_LABEL='{n}'", f"OFFICIAL_NAME_LABEL LIKE '{n} (r%'"]
            if n == "French River": c += ["OFFICIAL_NAME_LABEL LIKE 'Main Channel (French%'", "OFFICIAL_NAME_LABEL LIKE 'Western Channel (French%'"]
        gs = [f["geometry"] for l in (21, 14) for f in lio(f"LIO_Open02/MapServer/{l}", " OR ".join(c), w["bbox"]) if f.get("geometry")]
    return [p for g in gs for p in g.get("paths", [])], [p for g in gs for p in g.get("rings", [])]


def regs(z):
    """General zone season per species, as worded in the Ontario Fishing Regulations Summary."""
    u = f"https://www.ontario.ca/document/ontario-fishing-regulations-summary/fisheries-management-zone-{z}"
    t = cached(f"fmz/{z}.html", u).read_text(errors="ignore")
    t = re.sub(r"(?s)<(script|style).*?</\1>", "", t)
    t = html.unescape(re.sub(r"<[^>]+>", "\n", t)).replace("\xa0", " ")
    L = [x.strip() for x in t.split("\n") if x.strip()]
    first = L.index("Season")
    end = next((i for i, x in enumerate(L) if i > first and x.lower().startswith("species exceptions")), len(L))
    out = {}
    for i, x in enumerate(L[:end]):
        if x != "Season" or i < 1: continue
        head = L[i-1].lower(); txt = L[i+1].lstrip(": ").strip()
        j = i + 2
        while j < len(L)-1 and L[j] != "Limits" and L[j+1] != "Season" and len(txt) < 160: txt += " " + L[j]; j += 1
        for k, ids in KEY.items():
            if k in head:
                for s in ids: out.setdefault(s, re.sub(r"\s+", " ", txt))
    return out


KEY = {"rainbow trout": ["rainbow"], "pacific salmon": ["chinook", "coho", "pink"], "atlantic salmon": ["atlantic"], "brown trout": ["brown"],
       "brook trout": ["brook"], "lake trout": ["laketrout"], "lake whitefish": ["whitefish"], "lake herring": ["cisco"], "walleye": ["walleye"], "sauger": ["sauger"],
       "yellow perch": ["perch"], "northern pike": ["pike"], "muskellunge": ["musky"], "largemouth": ["largemouth"], "smallmouth": ["smallmouth"],
       "crappie": ["crappie"], "channel catfish": ["catfish"], "lake sturgeon": ["sturgeon"], "sunfish": ["bluegill"]}
ids_in = lambda s: [i for k, v in KEY.items() if k in s.lower() for i in v]


def rules(w):
    """Exceptions and sanctuaries that name this water, word for word from the zone page. k is
    extra (added open season), own (season that replaces the zone's; all=1 for a whole lake), closed (sanctuary dates) or other (limits, gear)."""
    t = re.sub(r"(?s)<(script|style|nav|footer).*?</\1>", "", cached(f"fmz/{w['fmz']}.html", "").read_text(errors="ignore")).replace("\xa0", " ").replace("&nbsp;", " ")
    B = []
    for m in re.finditer(r"(?s)<(h2|h3|h4|p|li)\b[^>]*>(.*?)(?=</\1>|<(?:h2|h3|h4|p|li|ul)\b)", t):
        s = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", m[2])))
        s = re.sub(r" ([,.;)′″])", r"\1", s).replace("( ", "(").strip()
        if s: B.append((m[1], s))
    base = re.escape(re.sub(r" \(.*", "", w["name"]))
    yes, no = re.compile(w.get("rule", "")), re.compile(w.get("notrule", "(?!)"))
    also = re.compile(w["also"]) if w.get("also") else None
    def mine(s):
        head = s.split("—")[0].split(" – ")[0]
        if "refer to" in s or no.search(s): return False
        if also and also.match(s) and not re.search(r"except the " + base, s): return True
        return bool(re.search(rf"(^|, |and ){base}\b(?! [Tt]ribut)", head) and yes.search(s))
    cut = lambda s: re.sub(r"\s*\([^()]*[°º][^()]*\)", "", s)
    whole = {"all": 1} if w.get("lake") and not w.get("gl") else {}
    out, h2, h3, extra, season, body, when, fresh = [], "", "", False, "", None, None, False
    def put(at, k, t, sp=(), **x):
        t = t.strip()
        if t: out.append(dict(at=at, k=k, t=t, **({"sp": list(sp)} if sp else {}), **x))
    for k, s in B:
        if k == "h2": h2, h3, season, body = s.lower(), "", "", None
        elif k == "h3": h3, extra, body, season = s, False, None, ""
        elif k == "h4": extra, season = s.startswith("Additional"), ""
        elif k == "p":
            if s.startswith("Season"): season, fresh = s[6:].lstrip(" :"), True
            elif s.startswith("Limits") and "species exceptions" in h2:             # limits alone: a new group, unless it completes the season just above
                season, fresh = (season + " " if fresh and "Limits" not in season else "") + s, True
            elif "waterbody" in h2: body, when = cut(s) if mine(s) else None, None
        elif "species exceptions" in h2:
            sp = ids_in(h3)
            fresh = False
            if not sp or not mine(s): continue
            m = re.match(r"(.*?) ?Limits ?: ?(.*)", season); a, lim = (m[1], m[2]) if m else (season, "")
            if "Zone-wide" not in a: put(cut(s), "extra" if extra else "own", re.sub(r"^open from ", "", a), sp)
            if lim and "Zone-wide" not in lim: put(cut(s), "other", "Limits: " + lim, sp)
        elif "waterbody" in h2 and body:
            a, _, b = s.partition(" — "); sp = ids_in(a); shut = re.match(r"(?i)no fishing from (.*?)( in the following areas:)?$", b if a == "Fish sanctuary" else s)
            if when: put(body + " — " + cut(s), "closed", when)
            elif shut and shut[2]: when = shut[1]
            elif shut: put(body, "closed", shut[1])
            elif a == "Fish sanctuary": put(body, "closed", "all year") if b == "closed all year" else put(body, "other", b[0].upper() + b[1:])
            elif a == "Closed to all species": put(body, "closed", re.sub("^from ", "", b), **whole)
            elif sp and re.match("open from |closed all|open all", b): put(body, "own", re.sub("^open from ", "", b), sp, **whole)
            else: put(body, "other", s, sp)
        elif "sanctuar" in h2 and mine(s) and "—" in s:
            m = re.match(r"(?i)no fishing — (.*)", h3)
            if m: put(cut(s), "closed", re.sub("(?i)^closed all year", "all year", m[1]))
    return out


def track(lines, mouth):
    """One route up the main stem, from the mouth to the farthest point of the mapped river, for the moving fish on the map."""
    P = [np.array(q, float) for q in lines if len(q) > 1]; V = np.concatenate(P); E = [[] for _ in V]; k = 0
    def join(a, b, w): E[a].append((b, w)); E[b].append((a, w))
    for q in P:
        for i in range(len(q) - 1): join(k + i, k + i + 1, float(np.hypot(*(q[i+1] - q[i]))))
        k += len(q)
    for i in range(len(V)):
        d = np.hypot(*(V - V[i]).T)
        for j in np.nonzero((d < 8) & (np.arange(len(V)) > i))[0]: join(i, int(j), float(d[j]) * 1.2 + .1)
    src = int(np.hypot(*(V - mouth).T).argmin()); D = np.full(len(V), np.inf); D[src] = 0; prev = {}; H = [(0.0, src)]
    while True:
        while H:
            d, i = heapq.heappop(H)
            if d > D[i]: continue
            for j, w in E[i]:
                if d + w < D[j]: D[j] = d + w; prev[j] = i; heapq.heappush(H, (d + w, j))
        far = np.nonzero(np.isinf(D))[0]; near = np.nonzero(~np.isinf(D))[0]
        if not len(far): break
        G = np.hypot(V[far, None, 0] - V[None, near, 0], V[far, None, 1] - V[None, near, 1]); a, b = np.unravel_index(G.argmin(), G.shape)
        if G[a, b] > 120: break                                                     # leave out pieces more than 12 km away
        j, i = int(far[a]), int(near[b]); D[j] = D[i] + 3 * G[a, b]; prev[j] = i; H = [(D[j], j)]
    i = int(np.where(np.isinf(D), -1, D).argmax()); out = [i]
    while i in prev: i = prev[i]; out.append(i)
    return simplify(V[out[::-1]].tolist(), 3)


def flow(w):
    """Normal daily flow at the farthest-downstream Water Survey of Canada gauge on the main stem, in five-day steps."""
    n = re.sub(r" \(.*", "", w["name"]).upper(); b = w["bbox"]; best = []
    S = json.loads(cached("wsc_stations.json", "https://api.weather.gc.ca/collections/hydrometric-stations/items?f=json&limit=3000&PROV_TERR_STATE_LOC=ON").read_text())["features"]
    for f in S:
        p, (x, y) = f["properties"], f["geometry"]["coordinates"][:2]
        if re.match(rf"{re.escape(n)}\b", p["STATION_NAME"].replace(" BROOK", " CREEK") if "CREEK" in n else p["STATION_NAME"]) and b[0]-.2 <= x <= b[2]+.2 and b[1]-.2 <= y <= b[3]+.2:
            best.append((p["DRAINAGE_AREA_GROSS"] or 0, p["REAL_TIME"], p["IDENTIFIER"], p["STATION_NAME"]))
    for area, live, i, name in sorted(best, key=lambda s: (-(s[1] or 0), -s[0]))[:6]:
        u = f"https://api.weather.gc.ca/collections/hydrometric-daily-mean/items?f=json&limit=10000&STATION_NUMBER={i}&datetime=1998-01-01/2025-12-31&properties=DATE,DISCHARGE&skipGeometry=true"
        Q = {}
        for f in json.loads(cached(f"wsc/{i}.json", u).read_text())["features"]:
            d, q = f["properties"]["DATE"], f["properties"]["DISCHARGE"]
            if q is not None and d[5:] != "02-29": Q.setdefault(int(d[:4]), {})[doy(dt.date(2001, int(d[5:7]), int(d[8:10])))] = q
        Q = {y: v for y, v in Q.items() if len(v) > 330}
        if len(Q) < 8: continue
        A = np.array([[v.get(d, np.nan) for d in range(1, 366)] for v in Q.values()])
        R = A >= 1.5 * np.fmax(np.fmin.reduce([np.roll(A, k, 1) for k in (1, 2, 3)]), .01)        # flow up by half within three days
        c = range(3, 366, 5); win = lambda M, d, h: M[:, [(d - 1 + k) % 365 for k in range(-h, h + 1)]]
        q3 = [np.nanpercentile(win(A, d, 4), [25, 50, 75]) for d in c]
        r = lambda v: float(f"{v:.3g}")
        return dict(stn=i, name=name.title(), yrs=len(Q), lo=[r(v[0]) for v in q3], q=[r(v[1]) for v in q3], hi=[r(v[2]) for v in q3],
                    up=[round(float(win(R, d, 5).any(1).mean()), 2) for d in c])
    return None


def main():
    W = json.loads((ROOT / "data/waters.json").read_text())
    rivers, lakes = W["rivers"], W["lakes"]
    with cf.ThreadPoolExecutor(8) as ex:
        A = dict(zip([w["id"] for w in rivers + lakes], ex.map(ara, rivers + lakes)))
        G = dict(zip([w["id"] for w in rivers], ex.map(shape, rivers)))
        ctx = list(ex.map(lambda a: lio(*a[0], **a[1]), [
            (("LIO_Open02/MapServer/15", "POLITICAL_SUBDIVISION_CODE='CA-ON'"), dict(tol=.01, prec=3)),
            (("LIO_Open02/MapServer/11", "SYSTEM_CALCULATED_AREA>6000000"), dict(tol=.004, prec=3, fields="OFFICIAL_NAME_LABEL,SYSTEM_CALCULATED_AREA"))]))
        FL = dict(zip([w["id"] for w in rivers], ex.map(flow, rivers)))
    tc = C / "temps.json"   # parsed readings; delete it after adding a source
    if not tc.exists(): tc.write_text(json.dumps([stream_temps(), lake_temps()]))
    S, L = json.loads(tc.read_text())

    def rows(specs, bbox=None):
        r = []
        for s in specs:
            n, _, bb = s.partition("@"); bb = [float(v) for v in bb.split(",")] if bb else bbox
            if n in L: r += L[n]; continue
            m = [t for t in S.get(n, []) if not bb or (bb[0]-.1 <= t[2] <= bb[2]+.1 and bb[1]-.1 <= t[3] <= bb[3]+.1)]
            assert m, f"no readings for {n} inside {bb}"
            r += m
        return r

    ne = json.loads(cached("ne_10m_lakes.json", NE + "ne_10m_lakes.geojson").read_text())["features"]
    big = {}
    for n in ["Lake Superior", "Lake Michigan", "Lake Huron", "Lake Erie", "Lake Ontario", "Lake Saint Clair", "Lake St. Clair"]:
        for f in ne:
            if f["properties"]["name"] == n:
                g = f["geometry"]; big[n] = [r for p in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]) for r in p]
    shore = np.array([c for v in big.values() for r in v for c in simplify([proj(*c) for c in r], 5)], np.float32)

    out = []
    for w in rivers + lakes:
        isR = w in rivers; found, z, _ = A[w["id"]]
        o = dict(id=w["id"], name=w["name"], region=w["region"], kind="river" if isR else "lake", fmz=w.get("fmz") or z)
        drop = set(w.get("drop", [])) | ({"laketrout", "cisco"} - set(w.get("add", [])) if isR else set())
        o["sp"] = [k for k in ARA if (k in found or k in w.get("add", [])) and k not in drop]
        if x := rules(dict(w, fmz=o["fmz"], lake=not isR)): o["rules"] = x
        if isR and FL.get(w["id"]): o["flow"] = FL[w["id"]]
        o["added"] = [k for k in w.get("add", []) if k not in found]
        if w.get("est"): o["est"] = w["est"]
        if w.get("deep"): o["deep"] = 1
        if w.get("gl"):
            o["gl"] = w["gl"]
            if w.get("bay"): o["c"], o["sd"], o["n"] = fit(rows(w["bay"])); o["bay"] = w["bayname"]
        else:
            r = rows(w["temp"], w.get("bbox") if isR and not w.get("est") else None)
            assert len(r) >= 60, (w["id"], len(r))
            o["c"], o["sd"], o["n"] = fit(r)
        if isR:
            l, p = G[w["id"]]
            o["l"], o["p"] = path(l, 1.5), path(p, 1.5, True)
            pts = np.array([proj(*c) for q in l + p for c in q], np.float32)
            if "Lake" in w["region"] or w["region"] in ("Georgian Bay", "North Channel"):
                d = ((pts[:, None, 0] - shore[None, :, 0])**2 + (pts[:, None, 1] - shore[None, :, 1])**2).min(1)
                at = pts[d.argmin()]
            else: at = pts[((pts - np.median(pts, 0))**2).sum(1).argmin()]
            o["t"] = "M" + "L".join(f"{round(x)},{round(y)}" for x, y in track([[proj(*c) for c in q] for q in l + p], proj(*w["mouth"]) if w.get("mouth") else at))
        elif w.get("at"): at = proj(*w["at"])
        else:
            n = w.get("match", w["name"]); bb = w["bbox"]
            cand = [r for f in ctx[1] if (f["attributes"]["OFFICIAL_NAME_LABEL"] or "").split(" (")[0] == n for r in f["geometry"]["rings"]
                    if bb[0] <= r[0][0] <= bb[2] and bb[1] <= r[0][1] <= bb[3]]
            r = max(cand, key=len); q = [proj(*c) for c in r]
            at = ((min(c[0] for c in q) + max(c[0] for c in q)) / 2, (min(c[1] for c in q) + max(c[1] for c in q)) / 2)
        o["x"], o["y"] = round(float(at[0])), round(float(at[1]))
        out.append(o)

    adm = json.loads(cached("ne_10m_admin_1_states_provinces.json", NE + "ne_10m_admin_1_states_provinces.geojson").read_text())["features"]
    ont, oth = [], []
    for f in adm:
        if f["properties"]["admin"] not in ("Canada", "United States of America") or not f["geometry"]: continue
        g = f["geometry"]
        for p in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]):
            r = p[0]; xs = [c[0] for c in r]; ys = [c[1] for c in r]
            if max(xs) < -101 or min(xs) > -68 or max(ys) < 38 or min(ys) > 60: continue
            (ont if f["properties"]["name"] == "Ontario" else oth).append(r)
    lat = lambda f, k: f["geometry"][k][0][0][1]
    inland = [r for f in ctx[1] if (a := f["attributes"]["SYSTEM_CALCULATED_AREA"]) > (12e6 if lat(f, "rings") < 47 else 40e6 if lat(f, "rings") < 51.5 else 150e6)
              and not re.match(r"Lake (Superior|Huron|Ontario|Erie|St\. Clair)|Georgian Bay", f["attributes"]["OFFICIAL_NAME_LABEL"] or "") for r in f["geometry"]["rings"]]
    geo = dict(ontario=path(ont, 6, True, 25), other=path(oth, 14, True, 60), great={{"Lake Saint Clair": "c", "Lake St. Clair": "c"}.get(n, n[5].lower()): path(v, 4, True, 20) for n, v in big.items()},
               lakes=path(inland, 5, True, 45), rivers=path([p for f in ctx[0] for p in f["geometry"]["paths"] if p[0][1] < 55], 7, min_span=40),
               waters={o["id"]: [o.pop("l"), o.pop("p")] for o in out if "l" in o},
               tracks={o["id"]: o.pop("t") for o in out if "t" in o},
               cities=[[n, *map(round, proj(x, y))] for n, x, y in [
                   ("Toronto", -79.38, 43.65), ("Ottawa", -75.70, 45.42), ("Hamilton", -79.87, 43.26), ("London", -81.25, 42.98), ("Windsor", -83.03, 42.31),
                   ("Kingston", -76.49, 44.23), ("Peterborough", -78.32, 44.30), ("Barrie", -79.69, 44.39), ("Owen Sound", -80.94, 44.57), ("Port Hope", -78.29, 43.95),
                   ("Sudbury", -80.99, 46.49), ("North Bay", -79.46, 46.31), ("Sault Ste. Marie", -84.34, 46.52), ("Thunder Bay", -89.25, 48.38),
                   ("Kenora", -94.49, 49.77), ("Fort Frances", -93.40, 48.61), ("Timmins", -81.33, 48.48), ("Goderich", -81.71, 43.74), ("Marathon", -86.38, 48.72)]],
               views={k: [*map(round, proj(b[0], b[3])), *map(round, proj(b[2], b[1]))] for k, b in {
                   "south": (-83.2, 41.9, -75.9, 45.6), "ontario": (-80.2, 43.0, -76.2, 44.9), "erie": (-83.4, 41.8, -79.2, 43.7),
                   "huron": (-83.0, 43.0, -79.2, 46.6), "superior": (-90.4, 46.3, -83.6, 50.2), "northwest": (-95.4, 48.2, -87.6, 51.0),
                   "east": (-79.4, 44.0, -74.3, 46.6), "all": (-95.6, 42.2, -75.4, 54.8)}.items()})
    zones = sorted({o["fmz"] for o in out if o["fmz"]})
    fish = dict(built=dt.date.today().isoformat(), species=species(), waters=out, regs={z: regs(z) for z in zones},
                lakes={k: great_lake(k) for k in "sheoc"})
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    (ROOT / "data/geo.js").write_text("window.GEO={\n" + ",\n".join(f"{dump(k)}:{dump(v)}" for k, v in geo.items()) + "\n};\n")
    (ROOT / "data/fish.js").write_text("window.FISH={\n" + ",\n".join(
        f"{dump(k)}:" + ("[\n" + ",\n".join(map(dump, v)) + "\n]" if isinstance(v, list) else dump(v)) for k, v in fish.items()) + "\n};\n")
    for f in ("geo.js", "fish.js"): print(f, (ROOT / "data" / f).stat().st_size // 1024, "KB")
    for o in out: print(f"{o['id']:14} z{o['fmz']} n={o.get('n')} sd={o.get('sd')} sp={len(o['sp'])} added={o['added']}")
    for z in zones: print("FMZ", z, len(fish["regs"][z]), fish["regs"][z].get("walleye"), "|", fish["regs"][z].get("rainbow"))


if __name__ == "__main__":
    main()
