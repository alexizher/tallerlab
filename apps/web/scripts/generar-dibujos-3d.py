"""Dibuja la moto y la cadena de las fichas técnicas en 3D y las deja como SVG.

Uso: python3 apps/web/scripts/generar-dibujos-3d.py (solo biblioteca estándar).
x: atrás (+) y adelante (-); y: arriba; z: lado izquierdo de la moto, hacia quien mira.
"""
from math import acos,atan2,cos,hypot,pi,radians,sin,sqrt
from pathlib import Path

A,P=radians(24),radians(14)
def sub(a,b): return tuple(i-j for i,j in zip(a,b))
def cross(a,b): return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def uni(a):
    n=sqrt(sum(i*i for i in a)) or 1; return tuple(i/n for i in a)
def rot(p):
    x,y,z=p; u=x*cos(A)+z*sin(A); d=-x*sin(A)+z*cos(A)
    return (u,y*cos(P)-d*sin(P),y*sin(P)+d*cos(P))
class Escena:
    def __init__(s): s.f=[]
    def cara(s,pts,zona=None,tono=1,doble=False,sesgo=0,trazo=True):
        q=[rot(p) for p in pts]; n=(0,0,0)
        for i in range(1,len(q)-1):
            c=cross(sub(q[i],q[0]),sub(q[i+1],q[0])); n=tuple(a+b for a,b in zip(n,c))
        n=uni(n)
        if n[2]<=0.001:
            if not doble: return
            n=tuple(-i for i in n)
        luz=max(0,n[0]*-.35+n[1]*.75+n[2]*.45)
        s.f.append((sum(p[2] for p in q)/len(q)+sesgo,[(p[0],-p[1]) for p in q],luz*tono,zona,trazo))
    def loft(s,secs,zona=None,tono=1,sesgo=0):
        for a,b in zip(secs,secs[1:]):
            for i in range(len(a)):
                j=(i+1)%len(a); q=[a[i],a[j],b[j],b[i]]
                s.cara(q,zona,tono,sesgo=sesgo)
        s.cara(list(reversed(secs[0])),zona,tono,sesgo=sesgo); s.cara(secs[-1],zona,tono,sesgo=sesgo)
    def tubo(s,pts,r,zona=None,n=6,tono=1,sesgo=0):
        secs=[]
        for i,p in enumerate(pts):
            t=uni(sub(pts[min(i+1,len(pts)-1)],pts[max(i-1,0)])); up=(0,0,1) if abs(t[2])<.9 else (0,1,0)
            a=uni(cross(up,t)); b=cross(t,a)
            secs.append([tuple(p[k]+r*(cos(2*pi*j/n)*a[k]+sin(2*pi*j/n)*b[k]) for k in range(3)) for j in range(n)])
        s.loft(secs,zona,tono,sesgo)
    def disco(s,x,y,z0,z1,r,zona=None,n=20,tono=1,sesgo=0):
        c=lambda z:[(x+r*cos(2*pi*i/n),y+r*sin(2*pi*i/n),z) for i in range(n)]
        s.loft([c(z0),c(z1)],zona,tono,sesgo)
    def anillo(s,x,y,z,r0,r1,n=30,tono=1,sesgo=0,zona=None):
        for i in range(n):
            a,b=2*pi*i/n,2*pi*(i+1)/n
            s.cara([(x+r1*cos(a),y+r1*sin(a),z),(x+r1*cos(b),y+r1*sin(b),z),(x+r0*cos(b),y+r0*sin(b),z),(x+r0*cos(a),y+r0*sin(a),z)],zona,tono,True,sesgo,False)
    def prisma(s,perfil,z0,z1,zona=None,tono=1,sesgo=0):
        s.loft([[(x,y,z) for x,y in perfil] for z in (z0,z1)],zona,tono,sesgo)

def seccion(x,y,h,w,n=10,e=.75):
    s=lambda v:(abs(v)**e)*(1 if v>=0 else -1)
    return [(x,y+h*s(sin(2*pi*i/n+.3)),w*s(cos(2*pi*i/n+.3))) for i in range(n)]
def rueda(E,x,R,w,zeje,zona):
    y=30; n=30
    for i in range(n):
        a,b=2*pi*i/n,2*pi*(i+1)/n; p=lambda t,z,r=R:(x+r*cos(t),y+r*sin(t),z)
        E.cara([p(a,w),p(a,-w),p(b,-w),p(b,w)],None,.55,trazo=False); E.cara([p(a,-w,R*.74),p(a,w,R*.74),p(b,w,R*.74),p(b,-w,R*.74)],None,.6,trazo=False)
    E.anillo(x,y,w,R*.74,R,tono=.5); E.anillo(x,y,-w,R*.74,R,tono=.5)
    for r,z in ((R,w),(R*.74,w)):
        E.f.append((rot((x,y,z))[2]+3,[(rot((x+r*cos(2*pi*i/40),y+r*sin(2*pi*i/40),z))[0],-rot((x+r*cos(2*pi*i/40),y+r*sin(2*pi*i/40),z))[1]) for i in range(40)],0,'_linea',True))
    for k in range(5):
        a=2*pi*k/5+.3; E.tubo([(x+4*cos(a),y+4*sin(a),0),(x+R*.76*cos(a),y+R*.76*sin(a),0)],2,None,4,.8)
    E.disco(x,y,-w,w,5,None,12); E.tubo([(x,y,-zeje),(x,y,zeje)],2.6,None,8,1.3,sesgo=6); E.disco(x,y,zeje-1,zeje+3,4.6,zona,6,1.5,sesgo=14)
def moto():
    E=Escena(); R=30
    rueda(E,0,R,7.5,15,'eje_tras'); rueda(E,-136,R,5.5,13,'eje_del')
    for z in (-9.5,9.5):
        E.tubo([(-136,30,z),(-119,68,z)],3.2,None,8); E.tubo([(-119,68,z),(-104,101,z)],2.3,None,8)
        E.tubo([(-34,38,z),(-14,35,z),(1,30,z)],3,None,6)
        E.tubo([(-101,90,z*.3),(-70,72,z),(-36,60,z),(-34,38,z)],2,None,6); E.tubo([(-36,64,z),(8,83,z*.7)],1.8,None,6)
    E.tubo([(-103,103,-6),(-98,107,-16),(-90,106,-34)],1.7); E.tubo([(-103,103,6),(-98,107,16),(-90,106,34)],1.7)
    for z in (24,-24): E.tubo([(-94,106.5,z),(-88,105.5,z*1.5)],2.6,None,8,.6)
    E.loft([seccion(-126,86,5,6),seccion(-122,87,9,10),seccion(-112,90,10,11),seccion(-104,94,6,8)],None,1.1)
    E.loft([[(-136+34*cos(t),30+34*sin(t),z) for z in (-7,7)]+[(-136+32*cos(t),30+32*sin(t),z) for z in (7,-7)] for t in [radians(k) for k in (55,75,95,115,135)]],None,.9)
    E.loft([seccion(-98,88,5,6),seccion(-90,91,11,13),seccion(-76,92,13,16),seccion(-62,88,11,14),seccion(-50,81,6,10)],None,1.25)
    E.loft([seccion(-52,81,4,10),seccion(-34,79,4,12),seccion(-14,83,4,11),seccion(4,90,4,10),seccion(24,96,2.5,5)],None,.65)
    E.tubo([(-30,68,0),(-20,40,0)],4,None,8,1.1)
    # motor
    E.prisma([(-88,30),(-80,23),(-44,23),(-34,32),(-36,48),(-52,54),(-82,48)],-13,12,None,.95)
    ax=(-.26,.966)
    def losa(t0,t1,l,w,zona=None,tono=1):
        c=lambda t:(-68+ax[0]*t,50+ax[1]*t); a,b=c(t0),c(t1); px,py=ax[1]*l,-ax[0]*l
        E.prisma([(a[0]-px,a[1]-py),(a[0]+px,a[1]+py),(b[0]+px,b[1]+py),(b[0]-px,b[1]-py)],-w,w,zona,tono)
    losa(0,16,7,8,None,.5)
    for i in range(4): losa(1.5+i*3.7,3.4+i*3.7,10.5,11.5,None,1.05)
    losa(16.5,20,11,12,'culata',1.2); losa(20,27,8.5,10,'culata',1.1)
    E.tubo([(-77,71,9),(-81,73,18)],1.7,'bujia',8,1.5,8); E.tubo([(-81,73,18),(-82.5,73.7,21.5)],2.7,'bujia',8,1.5,9)
    E.disco(-70,38,12,17,11.5,'volante',20,1.15,4); E.disco(-70,38,17,18.5,5,'volante',14,1.3,6)
    E.tubo([(-60,24.5,5),(-60,19,5)],2.8,'drenaje',6,1.6,12)
    E.tubo([(-84,66,-3),(-93,56,-4),(-92,34,-8),(-80,18,-12),(-30,18,-17)],2.4,None,7,.8)
    E.loft([seccion(-32,20,3,3),seccion(-22,24,5,5),seccion(14,42,5.5,5.5)] and [[(p[0],p[1],p[2]-19) for p in s] for s in (seccion(-32,20,3,3),seccion(-22,24,5,5),seccion(14,42,5.5,5.5))],None,.8)
    # corona, piñón y cadena
    E.anillo(0,30,11,6,14,24,1.5,8,'corona'); E.disco(0,30,9,11,7,'corona',14,1.2,7); E.disco(-42,38,10,13,5,None,14,1.3,4)
    return E
def cadena(xc,yc,R,xp,yp,r,z,caida=0,n=8):
    """Contorno de la cadena: tramo de arriba, piñón, tramo de abajo con caída y corona."""
    d=hypot(xp-xc,yp-yc); b=atan2(yp-yc,xp-xc); k=acos((R-r)/d)
    arriba,abajo=b-k,b+k  # el piñón está hacia x negativo
    pt=lambda x,y,q,t:(x+q*cos(t),y+q*sin(t),z)
    a1,a2=pt(xc,yc,R,arriba),pt(xp,yp,r,arriba); b1,b2=pt(xc,yc,R,abajo),pt(xp,yp,r,abajo)
    if a1[1]<b1[1]: a1,a2,b1,b2,arriba,abajo=b1,b2,a1,a2,abajo,arriba
    o=[a1,a2]
    vuelta=lambda t0,t1,s:[t0+((t1-t0)*s%(2*pi))*s*i/12 for i in range(1,12)]
    o+=[pt(xp,yp,r,t) for t in vuelta(arriba,abajo,1)]+[b2]
    o+=[tuple(b2[j]+(b1[j]-b2[j])*i/n+(-caida*4*(i/n)*(1-i/n) if j==1 else 0) for j in range(3)) for i in range(1,n)]+[b1]
    o+=[pt(xc,yc,R,t) for t in vuelta(abajo,arriba,1)]
    return o
def linea(pts,dx,dy,esc=1): return 'M'+' '.join(f'{(u+dx)*esc:.1f} {(-v+dy)*esc:.1f}' for u,v,_ in map(rot,pts))
def punto(p,dx,dy,esc=1):
    u,v,_=rot(p); return ((u+dx)*esc,(-v+dy)*esc)


# Salida: el dibujo base, las piezas que se iluminan y los puntos donde llegan las líneas.
ANCHO = 400
WEB = Path(__file__).resolve().parent.parent
PUNTOS = {
    "bujia": (-82, 74, 22), "culata": (-72, 72, 10), "ejeDelantero": (-136, 30, 17), "volante": (-70, 38, 19),
    "drenaje": (-60, 20, 7), "corona": (8, 40, 12), "ejeTrasero": (0, 30, 19),
}
ZONAS = {"ejeDelantero": "eje_del", "ejeTrasero": "eje_tras"}


def caras(E, dx, dy, esc, zona=None):
    o = []
    for _, p, l, z, tr in sorted(E.f, key=lambda f: f[0]):
        if zona and z != zona:
            continue
        pts = " ".join(f"{(x + dx) * esc:.1f} {(y + dy) * esc:.1f}" for x, y in p)
        if z == "_linea":
            o.append(f'<path d="M{pts}Z" fill="none" stroke="#cfd8df" stroke-width="1.5"/>')
            continue
        l = min(1, l)
        m = lambda a, b: round(a + (b - a) * l)
        c = "#%02x%02x%02x" % ((m(0x2f, 0x6a), m(0x6f, 0xa8), m(0xC9, 0xF2)) if zona else (m(0x22, 0x5A), m(0x2B, 0x69), m(0x33, 0x76)))
        s = "#fff" if zona else ("#8896a1" if tr else c)
        o.append(f'<path d="M{pts}Z" fill="{c}" stroke="{s}"/>')
    return "".join(o)


def archivo(nombre, ancho, alto, cuerpo):
    destino = WEB / "public" / "dibujos" / nombre
    destino.parent.mkdir(exist_ok=True)
    destino.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {ancho} {alto}" width="{ancho}" height="{alto}" stroke-linejoin="round">{cuerpo}</svg>\n')


def dibujar_moto():
    E = moto()
    xs, ys = [x for f in E.f for x, _ in f[1]], [y for f in E.f for _, y in f[1]]
    dx, dy = 3 - min(xs), 3 - min(ys)
    esc = ANCHO / (max(xs) + dx + 3)
    alto = round((max(ys) + dy + 3) * esc)
    lin = linea(cadena(0, 30, 14, -42, 38, 5, 11), dx, dy, esc)
    cad = f'<path d="{lin}Z" fill="none" stroke="#cfd8df" stroke-width="{1.7 * esc:.1f}" stroke-dasharray="{2 * esc:.1f} {esc:.1f}"/>'
    archivo("moto.svg", ANCHO, alto, f'<g stroke-width=".8">{caras(E, dx, dy, esc)}</g>{cad}')
    piezas = "".join(f'<g id="{k}" stroke-width="1.4">{caras(E, dx, dy, esc, ZONAS.get(k, k))}</g>' for k in PUNTOS)
    archivo("moto-piezas.svg", ANCHO, alto, f"<defs>{piezas}</defs>")
    puntos = "\n".join("  %s: { x: %d, y: %d }," % (k, *map(round, punto(p, dx, dy, esc))) for k, p in PUNTOS.items())
    (WEB / "src/components/fichas/moto-3d.ts").write_text(
        "/** Lo escribe apps/web/scripts/generar-dibujos-3d.py junto con public/dibujos: no se edita a mano. */\n"
        f"export const LIENZO_MOTO = {{ ancho: {ANCHO}, alto: {alto} }} as const;\n\n"
        f"/** Dónde queda cada punto de apriete en el dibujo. */\nexport const PUNTOS_MOTO = {{\n{puntos}\n}} as const;\n")


def dibujar_cadena():
    """Rueda trasera de cerca. La cadena se mueve en la mitad del tramo de abajo."""
    alto = 300
    esc = ANCHO / 92
    dx, dy = 52 * cos(A) + 6, 62
    E = Escena()
    for z in (-9.5, 9.5):
        E.tubo([(-52, 40, z * 0.9), (-34, 38, z), (-14, 35, z), (3, 30, z)], 3, None, 10, 1.1)
    rueda(E, 0, 30, 7.5, 15, None)
    dientes = lambda x, y, r0, r1, n: [(x + (r1 if i % 2 else r0) * cos(pi * i / n), y + (r1 if i % 2 else r0) * sin(pi * i / n)) for i in range(2 * n)]
    plano = lambda pts, z, c: f'<path d="{linea([(x, y, z) for x, y in pts], dx, dy, esc)}Z" fill="{c}" stroke="#dfe5ea" stroke-width="1.5"/>'
    corona, pinon = dientes(0, 30, 12.6, 14.6, 30), dientes(-42, 38, 4, 5.6, 12)
    ruedas = "".join(plano(p, z, c) for p, zs in ((corona, (9.6, 11)), (pinon, (9, 11.5))) for z, c in zip(zs, ("#2b353e", "#4d5b67")))
    lin = lambda caida: linea(cadena(0, 30, 14, -42, 38, 5, 11, caida), dx, dy, esc) + "Z"
    fantasma = "".join(f'<path d="{lin(c)}" stroke="#7fb2f0" stroke-width="3" stroke-dasharray="7 6"/>' for c in (6, -3))
    x, y = punto((-21, 24.8, 11), dx, dy, esc)
    flecha = lambda y0, y1, s: f"M{x:.0f} {y0:.0f}V{y1:.0f}M{x - 9:.0f} {y1 + s * 11:.0f}L{x:.0f} {y1:.0f}L{x + 9:.0f} {y1 + s * 11:.0f}"
    archivo("cadena.svg", ANCHO, alto,
        f'<g opacity=".55" stroke-width=".8">{caras(E, dx, dy, esc)}</g>{ruedas}<g fill="none">{fantasma}'
        f'<path d="{lin(1.5)}" stroke="#1b2228" stroke-width="{3.6 * esc:.1f}"/>'
        f'<path d="{lin(1.5)}" stroke="#edeff0" stroke-width="{2.6 * esc:.1f}" stroke-dasharray="{2.6 * esc:.1f} {1.1 * esc:.1f}"/>'
        f'<path d="{flecha(y - 12, y - 46, 1)}{flecha(y + 18, y + 48, -1)}" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g>')
    print("textos de la cadena:", *(tuple(map(round, punto(p, dx, dy, esc))) for p in ((0, 30, 11), (-42, 38, 11))), (round(x), round(y)))


if __name__ == "__main__":
    dibujar_moto()
    dibujar_cadena()
