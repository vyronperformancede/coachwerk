#!/usr/bin/env python3
"""Fiktives Kamerabild für den KI-Formcheck (Hilfe-Screenshots, Funktionsvideos, manuelle Tests) – keine echten Personen.

Eine gezeichnete Gliederpuppe macht Übungen; die Pose-Erkennung (MediaPipe) erkennt sie wie eine Person.
Erzeugt in .tmp/videos/demo/ (je ~0,6 GB, Y4M für Chromium --use-file-for-fake-video-capture):
  formcheck-squat-side.y4m   – Kniebeugen seitlich: sauber, sauber, zu flach, Oberkörper zu weit vorne, sauber
  formcheck-squat-front.y4m  – Kniebeugen frontal: sauber, sauber, Knie fallen nach innen, sauber
  formcheck-pushup.y4m       – Liegestütze seitlich: sauber, sauber, Hüfte hängt durch, sauber

  python3 scripts/videos/formcheck-media.py [squat-side squat-front pushup]
Benötigt Pillow und ffmpeg.
"""
import math, os, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFilter

OUT = ".tmp/videos/demo"

SKIN=(222,170,138); SKIN_D=(190,140,110); SHIRT=(28,28,32); SHIRT_D=(18,18,22); SHORTS=(70,72,80); SHORTS_D=(50,52,58)
SHOE=(235,235,235); HAIR=(40,30,25)

def rot(v, deg):
    a=math.radians(deg); return (v[0]*math.cos(a)-v[1]*math.sin(a), v[0]*math.sin(a)+v[1]*math.cos(a))
def add(a,b,s=1): return (a[0]+b[0]*s, a[1]+b[1]*s)
def polar(origin, length, deg_from_down):
    """Winkel 0 = senkrecht nach unten, positiv = nach rechts drehend (gegen Uhrzeigersinn im Bild)."""
    a=math.radians(deg_from_down); return (origin[0]+length*math.sin(a), origin[1]+length*math.cos(a))

def capsule(d, a, b, w, col):
    d.line([a,b], fill=col, width=int(w))
    for p in (a,b): d.ellipse([p[0]-w/2,p[1]-w/2,p[0]+w/2,p[1]+w/2], fill=col)

def background(W,H, floor):
    im=Image.new("RGB",(W,H)); d=ImageDraw.Draw(im)
    for y in range(H):
        t=y/H; c=int(70+40*t) if y<floor else int(95-30*(y-floor)/max(1,H-floor))
        d.line([0,y,W,y], fill=(c,c-2,c-6) if y<floor else (c+10,c+4,c-4))
    return im, d

def head(d, c, r, facing):
    d.ellipse([c[0]-r*0.9,c[1]-r,c[0]+r*0.9,c[1]+r], fill=SKIN)
    if facing==0:
        d.chord([c[0]-r*0.95,c[1]-r*1.08,c[0]+r*0.95,c[1]+r*0.5], 180, 360, fill=HAIR)
        for sx in (-1,1):
            d.ellipse([c[0]+sx*r*0.35-4,c[1]-4,c[0]+sx*r*0.35+4,c[1]+4], fill=(40,30,30))
            d.ellipse([c[0]+sx*r*0.95-6,c[1]-8,c[0]+sx*r*0.95+6,c[1]+12], fill=SKIN_D)
        d.line([c[0],c[1]+2,c[0],c[1]+r*0.35], fill=SKIN_D, width=3)
        d.line([c[0]-r*0.25,c[1]+r*0.55,c[0]+r*0.25,c[1]+r*0.55], fill=(150,80,80), width=3)
    else:
        f=facing
        d.chord([c[0]-r*0.95,c[1]-r*1.08,c[0]+r*0.95,c[1]+r*0.6], 180, 360, fill=HAIR)
        d.pieslice([c[0]-r*0.95,c[1]-r*1.08,c[0]+r*0.95,c[1]+r*0.9], 90 if f>0 else 180, 180 if f>0 else 270, fill=HAIR)
        d.ellipse([c[0]-6,c[1]-6,c[0]+6,c[1]+10], fill=SKIN_D)  # Ohr
        d.ellipse([c[0]+f*r*0.5-4,c[1]-6,c[0]+f*r*0.5+4,c[1]+2], fill=(40,30,30))
        d.polygon([(c[0]+f*r*0.85,c[1]-2),(c[0]+f*r*1.1,c[1]+r*0.3),(c[0]+f*r*0.85,c[1]+r*0.35)], fill=SKIN)

def torso_poly(d, sh, hip, w_sh, w_hip, col):
    v=(hip[0]-sh[0], hip[1]-sh[1]); L=math.hypot(*v) or 1; n=(-v[1]/L, v[0]/L)
    d.polygon([add(sh,n,w_sh/2), add(sh,n,-w_sh/2), add(hip,n,-w_hip/2), add(hip,n,w_hip/2)], fill=col)

def draw_side(J, W=1280, H=720, floor=640, facing=1):
    """J: dict mit Punkten fuer die nahe (n) und ferne (f) Seite: shoulder, elbow, wrist, hip, knee, ankle, toe, head, neck."""
    im,d=background(W,H,floor)
    # Schatten
    d.ellipse([J["ankle_n"][0]-150, floor-8, J["ankle_n"][0]+150, floor+14], fill=(60,58,54))
    # ferne Seite (dunkler)
    capsule(d,J["hip_f"],J["knee_f"],50,SHORTS_D); capsule(d,J["knee_f"],J["ankle_f"],36,SKIN_D)
    capsule(d,J["ankle_f"],J["toe_f"],26,(200,200,200))
    capsule(d,J["shoulder_f"],J["elbow_f"],30,SHIRT_D); capsule(d,J["elbow_f"],J["wrist_f"],24,SKIN_D)
    # Rumpf
    torso_poly(d,J["shoulder_n"],J["hip_n"],70,64,SHIRT); capsule(d,J["shoulder_n"],J["hip_n"],62,SHIRT)
    capsule(d,J["neck"],J["shoulder_n"],26,SKIN)
    head(d,J["head"],40,facing)
    capsule(d,J["hip_n"],J["knee_n"],52,SHORTS); 
    mid=add(J["hip_n"],(J["knee_n"][0]-J["hip_n"][0],J["knee_n"][1]-J["hip_n"][1]),0.62)
    capsule(d,mid,J["knee_n"],44,SKIN); capsule(d,J["knee_n"],J["ankle_n"],38,SKIN)
    capsule(d,J["ankle_n"],J["toe_n"],28,SHOE)
    capsule(d,J["shoulder_n"],J["elbow_n"],32,SHIRT); 
    mid=add(J["shoulder_n"],(J["elbow_n"][0]-J["shoulder_n"][0],J["elbow_n"][1]-J["shoulder_n"][1]),0.55)
    capsule(d,mid,J["elbow_n"],28,SKIN); capsule(d,J["elbow_n"],J["wrist_n"],26,SKIN)
    d.ellipse([J["wrist_n"][0]-15,J["wrist_n"][1]-15,J["wrist_n"][0]+15,J["wrist_n"][1]+15], fill=SKIN)
    return im.filter(ImageFilter.GaussianBlur(0.8))

def draw_front(J, W=1280, H=720, floor=640):
    im,d=background(W,H,floor)
    d.ellipse([J["ankle_l"][0]-60, floor-8, J["ankle_r"][0]+60, floor+14], fill=(60,58,54))
    for s in ("l","r"):
        capsule(d,J["hip_"+s],J["knee_"+s],56,SHORTS)
        mid=add(J["hip_"+s],(J["knee_"+s][0]-J["hip_"+s][0],J["knee_"+s][1]-J["hip_"+s][1]),0.6)
        capsule(d,mid,J["knee_"+s],46,SKIN); capsule(d,J["knee_"+s],J["ankle_"+s],40,SKIN)
        capsule(d,J["ankle_"+s],J["toe_"+s],30,SHOE)
    sl,sr,hl,hr=J["shoulder_l"],J["shoulder_r"],J["hip_l"],J["hip_r"]
    d.polygon([add(sl,(-14,-8)),add(sr,(14,-8)),add(hr,(18,10)),add(hl,(-18,10))], fill=SHIRT)
    capsule(d,J["neck"],add(J["neck"],(0,30)),34,SKIN)
    head(d,J["head"],42,0)
    for s in ("l","r"):
        capsule(d,J["shoulder_"+s],J["elbow_"+s],34,SHIRT)
        mid=add(J["shoulder_"+s],(J["elbow_"+s][0]-J["shoulder_"+s][0],J["elbow_"+s][1]-J["shoulder_"+s][1]),0.5)
        capsule(d,mid,J["elbow_"+s],30,SKIN); capsule(d,J["elbow_"+s],J["wrist_"+s],26,SKIN)
        w=J["wrist_"+s]; d.ellipse([w[0]-16,w[1]-16,w[0]+16,w[1]+16], fill=SKIN)
    return im.filter(ImageFilter.GaussianBlur(0.8))

# ---------- Posen ----------
SHIN, THIGH, TORSO, UPPER, FORE, NECK = 150, 160, 185, 115, 105, 40

def squat_side(depth, x0=600, floor=640, lean_extra=0.0, facing=1):
    f=facing
    ankle=(x0, floor-20)
    shin_a = f*(8+30*depth)          # Schienbein nach vorne
    knee = (ankle[0]+f*SHIN*math.sin(math.radians(abs(shin_a))), ankle[1]-SHIN*math.cos(math.radians(abs(shin_a))))
    knee_angle = 176-110*depth
    thigh_dir = abs(shin_a) - (180-knee_angle)   # Winkel des Oberschenkels (Knie->Hüfte) von der Senkrechten, nach vorne positiv
    hip = (knee[0]+f*THIGH*math.sin(math.radians(thigh_dir)), knee[1]-THIGH*math.cos(math.radians(thigh_dir)))
    lean = 6+38*depth+lean_extra
    sh = (hip[0]+f*TORSO*math.sin(math.radians(lean)), hip[1]-TORSO*math.cos(math.radians(lean)))
    neck=(sh[0]+f*8, sh[1]-NECK*0.6); headc=(sh[0]+f*14, sh[1]-NECK-30)
    arm = 10+75*depth
    el = (sh[0]+f*UPPER*math.sin(math.radians(arm)), sh[1]+UPPER*math.cos(math.radians(arm)))
    wr = (el[0]+f*FORE*math.sin(math.radians(arm+5)), el[1]+FORE*math.cos(math.radians(arm+5)))
    toe=(ankle[0]+f*55, floor-8)
    o=(-f*14, -4)
    J={"head":headc,"neck":neck}
    for k,v in dict(shoulder=sh,elbow=el,wrist=wr,hip=hip,knee=knee,ankle=ankle,toe=toe).items():
        J[k+"_n"]=v; J[k+"_f"]=add(v,o)
    return J

def squat_front(depth, cx=640, floor=640, valgus=0.0):
    J={}
    for s,sx in (("l",-1),("r",1)):
        ankle=(cx+sx*95, floor-20); toe=(cx+sx*112, floor-6)
        knee_x = cx+sx*(100+40*depth - 75*valgus*depth)
        knee=(knee_x, ankle[1]-SHIN*(1-0.18*depth))
        hip=(cx+sx*62, knee[1]-THIGH*(1-0.8*depth))
        sh=(cx+sx*92, hip[1]-TORSO*(1-0.12*depth))
        el=(cx+sx*112, sh[1]+UPPER*(1-0.9*depth)); wr=(cx+sx*95, el[1]+FORE*(1-1.6*depth) if depth<0.6 else el[1]-FORE*0.2)
        J.update({"ankle_"+s:ankle,"toe_"+s:toe,"knee_"+s:knee,"hip_"+s:hip,"shoulder_"+s:sh,"elbow_"+s:el,"wrist_"+s:wr})
    J["neck"]=(cx, J["shoulder_l"][1]-30); J["head"]=(cx, J["shoulder_l"][1]-70)
    return J

def ik(sh, wr, l1, l2, bend_dir):
    """Ellbogen zwischen Schulter und Handgelenk (bend_dir: +1/-1 waehlt die Knickrichtung)."""
    dx, dy = wr[0]-sh[0], wr[1]-sh[1]; d = min(math.hypot(dx,dy), l1+l2-1e-3)
    a = math.acos(max(-1,min(1,(l1*l1+d*d-l2*l2)/(2*l1*d))))
    base = math.atan2(dy, dx) + bend_dir*a
    return (sh[0]+l1*math.cos(base), sh[1]+l1*math.sin(base))

def pushup_side(depth, x0=380, floor=640, sag=0.0):
    wr=(x0, floor-14)
    sh=(x0+6, wr[1]-(UPPER+FORE-8)*(1-0.68*depth))
    ankle=(x0+560, floor-22)
    L=math.hypot(ankle[0]-sh[0], ankle[1]-sh[1])
    t=TORSO/L
    hip=(sh[0]+(ankle[0]-sh[0])*t, sh[1]+(ankle[1]-sh[1])*t+sag)
    knee=((hip[0]+ankle[0])/2, (hip[1]+ankle[1])/2+sag*0.3)
    el=ik(sh, wr, UPPER, FORE, -1)
    headc=(sh[0]-62, sh[1]-14); neck=(sh[0]-30, sh[1]-8)
    toe=(ankle[0]+18, floor-6)
    o=(0,-5)
    J={"head":headc,"neck":neck}
    for k,v in dict(shoulder=sh,elbow=el,wrist=wr,hip=hip,knee=knee,ankle=ankle,toe=toe).items():
        J[k+"_n"]=v; J[k+"_f"]=add(v,o)
    return J


# ---------- Clips ----------
FPS = 30

def ease(i, n):
    return (1 - math.cos(math.pi * 2 * i / n)) / 2  # 0 → 1 → 0

def seq(render, plan, name, stand=36, pause=18, rep=78):
    os.makedirs(OUT, exist_ok=True)
    frames = [(0, {})] * stand
    for peak, kw in plan:
        frames += [(peak * ease(i, rep), kw) for i in range(rep)]
        frames += [(0, {})] * pause
    with tempfile.TemporaryDirectory() as tmp:
        for i, (dep, kw) in enumerate(frames):
            render(dep, kw).save(f"{tmp}/f{i:04d}.png")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", f"{tmp}/f%04d.png",
                        "-pix_fmt", "yuv420p", f"{OUT}/formcheck-{name}.y4m"], check=True)
    print(f"✓ {OUT}/formcheck-{name}.y4m ({len(frames) / FPS:.1f} s)")

if __name__ == "__main__":
    which = sys.argv[1:] or ["squat-side", "squat-front", "pushup"]
    if "squat-side" in which:
        seq(lambda d, kw: draw_side(squat_side(d, lean_extra=kw.get("lean", 0) * d)),
            [(1, {}), (1, {}), (0.75, {}), (1, {"lean": 32}), (1, {})], "squat-side")
    if "squat-front" in which:
        seq(lambda d, kw: draw_front(squat_front(d, valgus=kw.get("valgus", 0))),
            [(1, {}), (1, {}), (1, {"valgus": 1}), (1, {})], "squat-front")
    if "pushup" in which:
        seq(lambda d, kw: draw_side(pushup_side(d, sag=kw.get("sag", 0) * (0.5 + 0.5 * d)), facing=-1),
            [(1, {}), (1, {}), (1, {"sag": 48}), (1, {})], "pushup")
