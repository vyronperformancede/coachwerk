#!/usr/bin/env python3
"""Fiktive Demo-Medien für die Funktionsvideos der Trainings-Werkzeuge (nur lokal, ohne echte Personen).

Erzeugt in .tmp/videos/demo/:
  kniebeuge.mp4     – stilisierte Technik-Animation (Strichfigur mit Langhantel), ohne Text, als „eigenes Übungsvideo“
  pose-camera.y4m   – Fake-Kamerabild für Chromium (--use-file-for-fake-video-capture): Silhouette vor neutralem Hintergrund
  pose-guide.jpg    – letztes Fortschrittsfoto (Silhouette, leicht versetzt) als Vorlage für die Posen-Hilfe
"""
import math, os, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFilter

OUT = ".tmp/videos/demo"
os.makedirs(OUT, exist_ok=True)

def squat_frames(tmp):
    W, H = 1280, 720
    for i in range(180):
        depth = (1 - math.cos(i / 30 * math.pi * 2 / 3)) / 2  # eine Wiederholung je 3 s
        im = Image.new("RGB", (W, H), (16, 16, 18)); d = ImageDraw.Draw(im)
        d.rectangle([0, 620, W, 624], fill=(60, 60, 64))
        cx = 640; hip_y = 380 + int(depth * 120); knee_x = cx + int(depth * 70); knee_y = 500 + int(depth * 20)
        head_y = hip_y - 210 + int(depth * 30); sh_y = head_y + 50; hx = cx - int(depth * 40)
        body = (230, 230, 230)
        d.ellipse([cx - 30, head_y - 30, cx + 30, head_y + 30], outline=body, width=8)
        d.line([cx, sh_y, hx, hip_y], fill=body, width=14)
        d.line([hx, hip_y, knee_x, knee_y], fill=body, width=14)
        d.line([knee_x, knee_y, cx, 620], fill=body, width=14)
        by = sh_y + 5
        d.rectangle([cx - 260, by - 6, cx + 260, by + 6], fill=(180, 180, 185))
        for sx in (-1, 1):
            d.rounded_rectangle([cx + sx * 200 - 18, by - 70, cx + sx * 200 + 18, by + 70], radius=6, fill=(200, 40, 40))
            d.rounded_rectangle([cx + sx * 232 - 12, by - 55, cx + sx * 232 + 12, by + 55], radius=6, fill=(40, 90, 200))
        # Bewegungsbahn der Stange (Goldlinie)
        d.line([cx, 260, cx, 400], fill=(207, 174, 90), width=3)
        im.save(f"{tmp}/s{i:04d}.png")

def silhouette(W, H, dx=0, sway=0.0, bg=(58, 60, 66), fg=(24, 24, 28)):
    im = Image.new("RGB", (W, H), bg); d = ImageDraw.Draw(im)
    # Raum: Wand und Boden
    d.rectangle([0, int(H * 0.82), W, H], fill=tuple(max(0, c - 18) for c in bg))
    cx = W // 2 + dx + int(sway * 6)
    s = H / 1000
    def r(x0, y0, x1, y1): return [cx + x0 * s, y0 * s, cx + x1 * s, y1 * s]
    d.ellipse(r(-55, 120, 55, 245), fill=fg)                       # Kopf
    d.rounded_rectangle(r(-28, 235, 28, 280), radius=10, fill=fg)  # Hals
    d.rounded_rectangle(r(-150, 270, 150, 560), radius=70, fill=fg)  # Oberkörper
    d.rounded_rectangle(r(-120, 520, 120, 640), radius=50, fill=fg)  # Hüfte
    d.rounded_rectangle(r(-205, 290, -140, 600), radius=32, fill=fg)  # Arme
    d.rounded_rectangle(r(140, 290, 205, 600), radius=32, fill=fg)
    d.rounded_rectangle(r(-115, 600, -15, 940), radius=40, fill=fg)  # Beine
    d.rounded_rectangle(r(15, 600, 115, 940), radius=40, fill=fg)
    return im.filter(ImageFilter.GaussianBlur(1.2))

with tempfile.TemporaryDirectory() as tmp:
    squat_frames(tmp)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", "30", "-i", f"{tmp}/s%04d.png", "-c:v", "libx264",
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart", f"{OUT}/kniebeuge.mp4"], check=True)
    W, H = 720, 960
    for i in range(90):
        silhouette(W, H, dx=0, sway=math.sin(i / 90 * 2 * math.pi)).save(f"{tmp}/c{i:04d}.png")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", "30", "-i", f"{tmp}/c%04d.png", "-pix_fmt", "yuv420p",
                    f"{OUT}/pose-camera.y4m"], check=True)
silhouette(720, 960, dx=-38, bg=(70, 66, 60), fg=(36, 34, 32)).save(f"{OUT}/pose-guide.jpg", quality=88)
print("Demo-Medien in", OUT)
