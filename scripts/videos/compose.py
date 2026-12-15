#!/usr/bin/env python3
"""Fertige Funktionsvideos aus den Aufnahmen von record.mjs rendern (ohne Ton).

    npx tsx scripts/videos/texts.ts                      # Kartentexte de/en/tr -> .tmp/videos/texts.json
    python3 scripts/videos/compose.py [--only=coach-clients] [--locales=de] [--reels=<ordner>]

16:9: public/videos/funktionen/<sprache>/<clip>.mp4 + Vorschaubild <clip>.webp (Startseite, Endlosschleife),
      dazu <clip>-hoch.mp4 (720×1280, für schmale Bildschirme).
9:16: <reels-ordner>/<sprache>/<clip>-9x16.mp4 mit Abschlusskarte (für Reels; nur wenn --reels gesetzt).
Logo nur unverändert bzw. proportional verkleinert (Markenregeln).
"""
import json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REC = os.path.join(ROOT, ".tmp/videos/rec")
WORK = os.path.join(ROOT, ".tmp/videos/work")
OUT = os.path.join(ROOT, "public/videos/funktionen")
FONTS = "/usr/share/fonts/opentype/inter"
LOGO = os.path.join(ROOT, "assets/brand/ai1/ci-logo-2048-transparent.png")
GOLD = (207, 174, 90); WHITE = (245, 245, 245); GREY = (178, 178, 178); BG = (8, 8, 8)
CLAIM = "ONE BRAND. ONE VISION. ONE SYSTEM."
# Domain ist live: Reels enden mit der URL statt „Link in Bio“ (Wunsch 15.12.2026).
CTA_URL = os.environ.get("CTA_URL", "a-i-1.de")

args = {a.split("=")[0][2:]: a.split("=", 1)[1] for a in sys.argv[1:] if "=" in a}
LOCALES = args.get("locales", "de,en,tr").split(",")
ONLY = args["only"].split(",") if "only" in args else None
REELS = args.get("reels")
TEXTS = json.load(open(os.path.join(ROOT, ".tmp/videos/texts.json")))


def font(name, size): return ImageFont.truetype(f"{FONTS}/Inter-{name}.otf", size)


def wrap(d, text, f, maxw):
    out, cur = [], ""
    for w in text.split(" "):
        t = (cur + " " + w).strip()
        if d.textlength(t, font=f) <= maxw: cur = t
        else:
            if cur: out.append(cur)
            cur = w
    out.append(cur); return out


def block(img, x, y, text, f, fill, maxw, lh=1.22, anchor="la"):
    d = ImageDraw.Draw(img)
    for i, line in enumerate(wrap(d, text, f, maxw)):
        d.text((x, y + i * f.size * lh), line, font=f, fill=fill, anchor=anchor)
        last = i
    return y + (last + 1) * f.size * lh


def background(W, H, glow):
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    r = np.sqrt(((x - glow[0] * W) / W) ** 2 + ((y - glow[1] * H) / H) ** 2)
    g = np.clip(1 - r * 1.7, 0, 1) ** 2.2
    arr = np.zeros((H, W, 3), np.float32) + np.array(BG, np.float32) + g[..., None] * np.array([62, 46, 16], np.float32)
    arr += np.random.default_rng(7).normal(0, 1.6, arr.shape)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert("RGBA")


def logo(width):
    im = Image.open(LOGO).convert("RGBA"); a = np.array(im.split()[-1]); ys, xs = np.where(a > 8)
    im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    return im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)


def frame_for(img, box, radius):
    """Schatten und Goldrahmen um die Fläche, in die das Video gelegt wird."""
    x, y, w, h = box
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((x + 8, y + 24, x + w + 8, y + h + 24), radius, fill=(0, 0, 0, 200))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(26)))
    ImageDraw.Draw(img).rounded_rectangle((x - 3, y - 3, x + w + 2, y + h + 2), radius + 3, outline=GOLD + (255,), width=3)


def mask(path, w, h, radius):
    m = Image.new("L", (w, h), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), radius, fill=255); m.save(path)


def probe(path):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "stream=width,height:format=duration", "-of", "json", path])
    j = json.loads(out); s = j["streams"][0]; return s["width"], s["height"], float(j["format"]["duration"])


def texts(locale, clip):
    t = TEXTS[locale]; path = "coach" if clip.startswith("coach-") else "self"
    feat = clip.split("-", 1)[1]
    return t["paths"]["coach" if path == "coach" else "selbst"], t[path][feat]["title"], t[path][feat]["text"], t["trialCoach" if path == "coach" else "trialSelf"]


def layout(fmt, rw, rh):
    """Zielgröße und Position des Videos sowie Textbereich je Format."""
    mobile = rh > rw
    if fmt == "16x9":
        W, H = 1920, 1080
        if mobile: h = 940; w = round(rw * h / rh) // 2 * 2; return W, H, (1290 - w // 2, 70, w, h), 44
        w = 1180; h = round(rh * w / rw) // 2 * 2; return W, H, (680, (H - h) // 2, w, h), 18
    return 1080, 1920, None, (44 if mobile else 16)


def fit_vertical(rw, rh, top, bottom, W=1080):
    """9:16: Video so groß wie möglich zwischen Text (top) und Logo (bottom), mittig."""
    maxw = 1000; avail = bottom - top
    w = min(maxw, round(rw * avail / rh)); h = round(rh * w / rw) // 2 * 2; w = w // 2 * 2
    return ((W - w) // 2, top + (avail - h) // 2, w, h)


def render(locale, clip, fmt, out, web=False):
    rec = os.path.join(REC, locale, clip + ".mp4")
    rw, rh, dur = probe(rec)
    # Hochformat: bei Desktop-Aufnahmen die Seitenleiste (260 CSS-px × 1,5) abschneiden, damit der Inhalt größer wird
    crop = "crop=iw-390:ih:390:0," if fmt == "9x16" and rw > rh else ""
    if crop: rw -= 390
    W, H, box, radius = layout(fmt, rw, rh)
    kicker, title, text, trial = texts(locale, clip)
    os.makedirs(WORK, exist_ok=True)
    bg = background(W, H, (0.68, 0.5) if fmt == "16x9" else (0.5, 0.62))
    txt = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(txt)
    if fmt == "16x9":
        tx, maxw = 110, (box[0] - 110 - 70)
        d.text((tx, 300), kicker.upper(), font=font("Bold", 24), fill=GOLD)
        yb = block(txt, tx, 344, title, font("Bold", 58), WHITE, maxw, 1.12)
        d.rectangle((tx, yb + 22, tx + 70, yb + 26), fill=GOLD)
        block(txt, tx, yb + 54, text, font("Regular", 28), GREY, maxw, 1.38)
        lg = logo(210); txt.alpha_composite(lg, (tx, H - lg.height - 90))
    else:
        d.text((W // 2, 150), kicker.upper(), font=font("Bold", 30), fill=GOLD, anchor="ma")
        yb = block(txt, W // 2, 200, title, font("Bold", 70), WHITE, 940, 1.1, "ma")
        yb = block(txt, W // 2, yb + 26, text, font("Regular", 32), GREY, 900, 1.35, "ma")
        lg = logo(200); txt.alpha_composite(lg, ((W - lg.width) // 2, H - lg.height - 60))
        box = fit_vertical(rw, rh, int(yb) + 60, H - lg.height - 60 - 50)
    x, y, w, h = box
    frame_for(bg, box, radius); bg.alpha_composite(txt)
    base = os.path.join(WORK, f"{locale}-{clip}-{fmt}")
    bg.convert("RGB").save(base + "-bg.png"); mask(base + "-mask.png", w, h, radius)
    inputs = ["-loop", "1", "-framerate", "30", "-i", base + "-bg.png", "-i", rec, "-loop", "1", "-framerate", "30", "-i", base + "-mask.png"]
    fc = (f"[1:v]{crop}scale={w}:{h}:flags=lanczos,format=rgba[r];[2:v]format=gray[m];[r][m]alphamerge[rm];"
          f"[0:v][rm]overlay={x}:{y}:shortest=1,format=yuv420p")
    total = dur
    if fmt == "9x16" and web:
        fc += ",scale=720:1280:flags=lanczos"
    elif fmt == "9x16":
        end = Image.new("RGBA", (W, H)); end.alpha_composite(background(W, H, (0.5, 0.42)))
        lg = logo(560); ly = 420; end.alpha_composite(lg, ((W - lg.width) // 2, ly))
        de = ImageDraw.Draw(end); yy = ly + lg.height + 80
        de.text((W // 2, yy), CLAIM, font=font("Bold", 34), fill=GOLD, anchor="ma")
        yy = block(end, W // 2, yy + 110, trial, font("Bold", 46), WHITE, 900, 1.25, "ma")
        de.text((W // 2, yy + 70), CTA_URL, font=font("Medium", 36), fill=GREY, anchor="ma")
        end.convert("RGB").save(base + "-end.png")
        inputs += ["-loop", "1", "-framerate", "30", "-t", "3", "-i", base + "-end.png"]
        fc = fc.replace(",format=yuv420p", ",format=yuv420p,settb=AVTB,fps=30[v0]")
        fc += f";[3:v]format=yuv420p,settb=AVTB,fps=30[e];[v0][e]xfade=transition=fade:duration=0.5:offset={dur - 0.5:.3f}"
        total = dur + 2.5
    fc += f",fade=in:st=0:d=0.4,fade=out:st={total - 0.4:.3f}:d=0.4" if fmt == "9x16" and not web else ""
    crf = "27" if fmt == "16x9" or web else "20"
    os.makedirs(os.path.dirname(out), exist_ok=True)
    subprocess.check_call(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", fc, "-an", "-c:v", "libx264",
                           "-preset", "slow", "-crf", crf, "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-t", f"{total:.3f}", out])
    if fmt == "16x9":
        # Vorschaubild für die Startseite (Bild nach 1,2 s)
        subprocess.check_call(["ffmpeg", "-y", "-loglevel", "error", "-ss", "1.2", "-i", out, "-frames:v", "1", "-vf", "scale=960:-2",
                               "-c:v", "libwebp", "-quality", "80", out[:-4] + ".webp"])
    print("✓", out)


for locale in LOCALES:
    for f in sorted(os.listdir(os.path.join(REC, locale))):
        clip = f[:-4]
        if not f.endswith(".mp4") or (ONLY and clip not in ONLY): continue
        render(locale, clip, "16x9", os.path.join(OUT, locale, clip + ".mp4"))
        render(locale, clip, "9x16", os.path.join(OUT, locale, clip + "-hoch.mp4"), web=True)  # Startseite auf dem Smartphone
        if REELS: render(locale, clip, "9x16", os.path.join(REELS, locale, clip + "-9x16.mp4"))
