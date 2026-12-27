"""Draws the key pictures. Run: python scripts/draw_keys.py (needs Pillow, on Windows for the Segoe UI font)."""
import math
import os
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

F='C:/Windows/Fonts/'; font=lambda n,s: ImageFont.truetype(F+n,int(s))
K=144; SS=6; N=K*SS; PAD=.185; U=N*(1-2*PAD)/24; O=N*PAD
class Ink:
    def __init__(s): s.m=Image.new('L',(N,N)); s.d=ImageDraw.Draw(s.m)
    def P(s,p): return (O+p[0]*U,O+p[1]*U)
    def dot(s,p,r,v=255): x,y=s.P(p); r*=U; s.d.ellipse([x-r,y-r,x+r,y+r],fill=v)
    def line(s,pts,w=2,v=255):
        q=[s.P(p) for p in pts]; s.d.line(q,fill=v,width=int(w*U))
        for p in pts: s.dot(p,w/2,v)
    def poly(s,pts,r=.9,v=255): s.d.polygon([s.P(p) for p in pts],fill=v); s.line(pts+[pts[0]],r*2,v)
    def arc(s,c,r,a,b,w=2): s.line([(c[0]+r*math.cos(math.radians(t)),c[1]+r*math.sin(math.radians(t))) for t in [a+(b-a)*i/80 for i in range(81)]],w)
    def text(s,p,t,size,fn='segoeuib.ttf'): s.d.text(s.P(p),t,font=font(fn,size*U),fill=255,anchor='mm')
def flip(m): return m.transpose(Image.FLIP_LEFT_RIGHT)
def ic(name):
    i=Ink()
    if name=='play': i.poly([(7.5,4),(7.5,20),(20,12)],1.2)
    if name=='pause': i.poly([(6.5,4.5),(8.5,4.5),(8.5,19.5),(6.5,19.5)],1.1); i.poly([(15.5,4.5),(17.5,4.5),(17.5,19.5),(15.5,19.5)],1.1)
    if name in('next','previous'):
        i.poly([(5,5),(5,19),(15.8,12)],1.1); i.line([(19.5,4.9),(19.5,19.1)],2.4)
        if name=='previous': return flip(i.m)
    if name=='shuffle':
        w=2.1
        def curve(y0,y1,t0,t1): return [(5.5+11*t,y0+(y1-y0)*(3*t*t-2*t*t*t)) for t in [t0+(t1-t0)*k/40 for k in range(41)]]
        i.line([(2.5,17.5)]+curve(17.5,6.5,0,1)+[(21,6.5)],w)
        i.line([(2.5,6.5)]+curve(6.5,17.5,0,.36),w); i.line(curve(6.5,17.5,.64,1)+[(21,17.5)],w)
        for y in(6.5,17.5): i.line([(18,y-3),(21.2,y),(18,y+3)],w)
    if name.startswith('repeat'):
        w=2.1; c=[(3+4*(1-math.cos(math.radians(a))),10.5-4*math.sin(math.radians(a))) for a in range(0,91,6)]
        top=[(3,12)]+c+[(21,6.5)]; i.line(top,w); i.line([(24-x,24-y) for x,y in top],w)
        i.line([(18,3.5),(21.2,6.5),(18,9.5)],w); i.line([(6,20.5),(2.8,17.5),(6,14.5)],w)
    if name in('forward10','back10'):
        i.arc((12,13),8.8,-28,268,2.1); i.poly([(12.2,1.7),(12.2,6.7),(16.3,4.2)],.7)
        return i.m if name=='forward10' else flip(i.m)
    if name in('like','liked'):
        def bez(p,q,r,s): return [tuple((1-u)**3*p[k]+3*(1-u)**2*u*q[k]+3*(1-u)*u*u*r[k]+u**3*s[k] for k in(0,1)) for u in [v/30 for v in range(31)]]
        half=bez((12,20.2),(6.2,15.4),(2.8,12.3),(2.8,8.7))+bez((2.8,8.7),(2.8,5.9),(4.9,3.9),(7.4,3.9))+bez((7.4,3.9),(9.3,3.9),(11,4.9),(12,6.6))
        pts=half+[(24-x,y) for x,y in reversed(half)]
        if name=='liked': i.poly(pts,1.05)
        else: i.line(pts,2.1)
    if name in('mute','muted'):
        i.poly([(3,9.3),(6.4,9.3),(11,5.3),(11,18.7),(6.4,14.7),(3,14.7)],.9)
        if name=='mute': i.arc((11.5,12),4.6,-45,45,2.1); i.arc((11.5,12),9,-48,48,2.1)
        else: i.line([(15.5,9),(21.5,15)],2.2); i.line([(21.5,9),(15.5,15)],2.2)
    return i.m
def grad(a,b,size=K):
    im=Image.new('RGB',(size,size)); im.putdata([tuple(round(p+(q-p)*(x+y)/(2*size-2)) for p,q in zip(a,b)) for y in range(size) for x in range(size)]); return im
def key(name,bg,fg):
    im=bg.copy(); im.paste(Image.new('RGB',(K,K),fg),(0,0),ic(name).resize((K,K),Image.LANCZOS)); return im
WHITE, GREEN, BRIGHT, GLOW = (255, 255, 255), (30, 200, 84), (60, 245, 120), (20, 190, 80)
DARK = grad((24, 24, 27), (16, 16, 18))

def note():  # shown while there is no cover
    i = Ink(); i.line([(9, 18), (9, 5), (19, 3), (19, 16)], 2.1); i.dot((6.6, 18), 3); i.dot((16.6, 16), 3); return i.m
def playlist():  # shown until the playlist's own cover is there
    i = Ink()
    for y, x in ((5, 21), (11, 21), (17, 11)): i.line([(3, y), (x, y)], 2.1)
    i.poly([(15.5, 14.5), (15.5, 21), (21, 17.75)], .8); return i.m
def grow(mask, by):  # the shape, made bigger by the same amount all round
    out = mask
    for a in range(0, 360, 6): out = ImageChops.lighter(out, ImageChops.offset(mask, round(by*SS*math.cos(math.radians(a))), round(by*SS*math.sin(math.radians(a)))))
    return out
def number(name):  # the small numbers stay plain, an outline would crowd them
    i = Ink()
    if name.endswith('10'): i.text((12, 12.9), '10', 9)
    if name == 'repeat-one': i.text((12, 11.7), '1', 8.5)
    return i.m
def paint(mask, on=False, plain=None):  # white with a green outline, which glows when it's on
    im = DARK.copy()
    if on:
        wide = grow(mask, 8).resize((K, K), Image.LANCZOS)
        for blur, strength in ((13, .8), (6, .5)):
            glow = wide.filter(ImageFilter.GaussianBlur(blur)).point(lambda v: min(255, int(v*strength)))
            im = ImageChops.screen(im, Image.composite(Image.new('RGB', (K, K), GLOW), Image.new('RGB', (K, K)), glow))
    for shape, color in ((grow(mask, 5), BRIGHT if on else GREEN), (mask, WHITE)): im.paste(Image.new('RGB', (K, K), color), (0, 0), shape.resize((K, K), Image.LANCZOS))
    if plain: im.paste(Image.new('RGB', (K, K), WHITE), (0, 0), plain.resize((K, K), Image.LANCZOS))
    return im
def dj():
    n = K * 4; im = Image.new('RGB', (n, n), (22, 82, 170)); d = ImageDraw.Draw(im)
    d.ellipse([n*.12, n*.12, n*.88, n*.88], outline=GREEN, width=round(n*.055))
    d.text((n*.5, n*.5), 'DJ', font=font('segoeuib.ttf', n*.29), fill='white', anchor='mm')
    return im.resize((K, K), Image.LANCZOS)

if __name__ == '__main__':
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'com.soalverse.deckhelper.sdPlugin', 'static', 'keys')
    pictures = {n: paint(ic(n), plain=number(n)) for n in ('play', 'pause', 'previous', 'next', 'back10', 'forward10', 'shuffle', 'repeat', 'like', 'mute')}
    pictures |= {n + '-on': paint(ic(p), on=True, plain=number(p)) for n, p in (('shuffle', 'shuffle'), ('repeat', 'repeat'), ('repeat-one', 'repeat-one'), ('like', 'liked'), ('mute', 'muted'))}
    title = Ink(); title.text((12, 12), 'Aa', 15)
    pictures |= {'cover': paint(note()), 'playlist': paint(playlist()), 'title': paint(Image.new('L', (N, N)), plain=title.m), 'dj': dj()}
    for name, im in pictures.items(): im.save(os.path.join(out, name + '.png'), optimize=True)
