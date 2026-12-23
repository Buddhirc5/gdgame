# Original suburban houses + the bingo hall. Geometry only: materials are assigned in the game by name.
import bpy,bmesh,math,random
from mathutils import Vector,Matrix
R='/tmp/claude-0/s/509944601991/scratchpad/'
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; MATS={}
def mt(n):
    if n not in MATS: MATS[n]=bpy.data.materials.new(n)
    return MATS[n]
class H:
    def __init__(s,n): s.n=n; s.b={}
    def bm(s,m): return s.b.setdefault(m,bmesh.new())
    def quad(s,m,*p,uv=None):
        b=s.bm(m); f=b.faces.new([b.verts.new(q) for q in p]); return f
    def box(s,m,c,d,rz=0,rx=0):
        b=s.bm(m); v=bmesh.ops.create_cube(b,size=1)['verts']; bmesh.ops.scale(b,vec=d,verts=v)
        if rx: bmesh.ops.rotate(b,matrix=Matrix.Rotation(rx,3,'X'),verts=v)
        if rz: bmesh.ops.rotate(b,matrix=Matrix.Rotation(rz,3,'Z'),verts=v)
        bmesh.ops.translate(b,vec=c,verts=v)
    # a wall in the XZ plane at y, normal -y (front) with rectangular openings
    def wall(s,m,o,ux,w,h,holes,n):
        o=Vector(o); ux=Vector(ux); up=Vector((0,0,1)); xs=sorted({0,w}|{a for q in holes for a in(q[0],q[0]+q[2])}); zs=sorted({0,h}|{a for q in holes for a in(q[1],q[1]+q[3])})
        for i in range(len(xs)-1):
            for j in range(len(zs)-1):
                cx=(xs[i]+xs[i+1])/2; cz=(zs[j]+zs[j+1])/2
                if any(q[0]<cx<q[0]+q[2] and q[1]<cz<q[1]+q[3] for q in holes): continue
                p=[o+ux*x+up*z for x,z in((xs[i],zs[j]),(xs[i+1],zs[j]),(xs[i+1],zs[j+1]),(xs[i],zs[j+1]))]
                s.quad(m,*p)
        n=Vector(n)
        for x,z,ww,hh,kind in holes: s.opening(o+ux*x+up*z,ux,n,ww,hh,kind)
    def obox(s,m,c,ux,n,a,b_,h):  # oriented box: along ux, along n, up
        b=s.bm(m); v=bmesh.ops.create_cube(b,size=1)['verts']; M=Matrix((ux*a,n*b_,Vector((0,0,1))*h)).transposed()
        for q in v: q.co=M@q.co+c
    def opening(s,o,ux,n,w,h,kind):
        up=Vector((0,0,1)); c=o+ux*w/2+up*h/2; t=.09
        for sg in(0,1): s.obox('trim',o+ux*(w*sg)+up*h/2+n*.02,ux,n,t,.12,h+t); s.obox('trim',o+ux*w/2+up*(h*sg)+n*.02,ux,n,w+t*(2.4 if sg==0 else 1.4),.12 if sg else .2,t)
        if kind=='win':
            s.quad('glass',*(o+ux*a*w+up*b*h-n*.05 for a,b in((0,0),(1,0),(1,1),(0,1))))
            s.obox('trim',c-n*.02,ux,n,.045,.05,h); s.obox('trim',c-n*.02,ux,n,w,.05,.05)
            for a in(.13,.87): s.quad('curtain',*(o+ux*(a+q*.12)*w+up*b*h-n*.12 for q,b in((-1,0),(1,0),(1,1),(-1,1))))
            s.quad('dark',*(o+ux*a*w+up*b*h-n*.3 for a,b in((0,0),(1,0),(1,1),(0,1))))
        elif kind=='door':
            s.obox('door',c-n*.05,ux,n,w,.06,h)
            for a,b in((.3,.3),(.7,.3),(.3,.72),(.7,.72)): s.obox('door',o+ux*w*a+up*h*b-n*.01,ux,n,w*.27,.03,h*.3)
            s.obox('metal',o+ux*w*.9+up*h*.47+n*.03,ux,n,.05,.06,.05)
        elif kind=='garage':
            for i in range(4): s.obox('garage',o+ux*w/2+up*h*(i+.5)/4-n*.06,ux,n,w,.05,h/4-.02)
    def gable(s,x0,x1,y0,y1,z,rise,wall_m,over=.45,axis='x',roof='roof'):
        # ridge along axis
        t=.14
        if axis=='x':
            ym=(y0+y1)/2; k=rise/((y1-y0)/2)
            for x,q in((x0,-1),(x1,1)): s.quad(wall_m,(x,y0,z),(x,y1,z),(x,ym,z+rise))if 0 else s.tri(wall_m,(x,y0,z),(x,y1,z),(x,ym,z+rise),q>0)
            for sg,ye in((-1,y0),(1,y1)):
                e=(ye+sg*over); ze=z-over*k; A=[(x0-over,e,ze),(x1+over,e,ze),(x1+over,ym,z+rise),(x0-over,ym,z+rise)]
                s.slab(roof,A if sg<0 else A[::-1],t); s.box('trim',((x0+x1)/2,e,ze+.02),(x1-x0+2*over,.05,.2)); s.box('gutter',((x0+x1)/2,e+sg*.06,ze+.06),(x1-x0+2*over,.12,.1))
                for x in(x0-over,x1+over): s.beam('trim',(x,e,ze),(x,ym,z+rise),.05,.2)
        else:
            xm=(x0+x1)/2; k=rise/((x1-x0)/2)
            for y,q in((y0,-1),(y1,1)): s.tri(wall_m,(x0,y,z),(x1,y,z),(xm,y,z+rise),q<0)
            for sg,xe in((-1,x0),(1,x1)):
                e=xe+sg*over; ze=z-over*k; A=[(e,y0-over,ze),(xm,y0-over,z+rise),(xm,y1+over,z+rise),(e,y1+over,ze)]
                s.slab(roof,A if sg<0 else A[::-1],t); s.box('trim',(e,(y0+y1)/2,ze+.02),(.05,y1-y0+2*over,.2))
                for y in(y0-over,y1+over): s.beam('trim',(e,y,ze),(xm,y,z+rise),.05,.2)
    def tri(s,m,a,b,c,flip=False): s.quad(m,*((a,b,c) if flip else (b,a,c)))
    def slab(s,m,p,t):
        p=[Vector(q) for q in p]; n=(p[1]-p[0]).cross(p[2]-p[0]).normalized(); n=n if n.z>0 else -n; u=[q+n*t for q in p]
        s.quad(m,*u); s.quad('trim',*p[::-1])
        for i in range(4): s.quad(m,p[i],p[(i+1)%4],u[(i+1)%4],u[i])
    def beam(s,m,a,b,w,h):
        a=Vector(a);b=Vector(b);d=(b-a);x=d.normalized();y=Vector((0,0,1)).cross(x).normalized();z=x.cross(y); q=s.bm(m); v=bmesh.ops.create_cube(q,size=1)['verts']; M=Matrix((d,y*w,z*h)).transposed()
        for r in v: r.co=M@r.co+(a+b)/2
    def block(s,x0,x1,y0,y1,z0,z1,m,front=(),back=(),left=(),right=()):
        w,d,h=x1-x0,y1-y0,z1-z0
        s.wall(m,(x0,y0,z0),(1,0,0),w,h,front,(0,-1,0)); s.wall(m,(x1,y1,z0),(-1,0,0),w,h,back,(0,1,0)); s.wall(m,(x0,y1,z0),(0,-1,0),d,h,left,(-1,0,0)); s.wall(m,(x1,y0,z0),(0,1,0),d,h,right,(1,0,0))
        for x in(x0,x1):
            for y in(y0,y1): s.box('trim',(x,y,(z0+z1)/2),(.16,.16,h))
        s.box('found',((x0+x1)/2,(y0+y1)/2,z0-.6),(w+.1,d+.1,1.24))
    def porch(s,x0,x1,y,d,z,h):
        s.box('deck',((x0+x1)/2,y-d/2,z-.08),(x1-x0,d,.16)); s.box('found',((x0+x1)/2,y-d/2,z-.7),(x1-x0-.2,d-.2,1.1)); n=max(2,round((x1-x0)/2.2)+1)
        for i in range(n):
            x=x0+.15+(x1-x0-.3)*i/(n-1); s.box('trim',(x,y-d+.15,z+h/2),(.14,.14,h)); s.box('trim',(x,y-d+.15,z+.08),(.22,.22,.16)); s.box('trim',(x,y-d+.15,z+h-.08),(.22,.22,.16))
        s.slab('roof',[(x0-.3,y-d-.35,z+h),(x1+.3,y-d-.35,z+h),(x1+.3,y+.05,z+h+.75),(x0-.3,y+.05,z+h+.75)],.1); s.box('trim',((x0+x1)/2,y-d-.32,z+h-.02),(x1-x0+.6,.06,.2)); s.box('trim',((x0+x1)/2,y-d+.15,z+h-.06),(x1-x0,.12,.16))
        xm=(x0+x1)/2
        for sg in(-1,1):
            a=xm+sg*.75; b=x0+.15 if sg<0 else x1-.15; s.box('trim',((a+b)/2,y-d+.15,z+.88),(abs(b-a),.07,.06)); k=int(abs(b-a)/.16)
            for i in range(k): s.box('trim',(min(a,b)+.08+i*abs(b-a)/max(1,k),y-d+.15,z+.45),(.035,.035,.84))
        for i in range(4): s.box('found',(xm,y-d-.15-i*.28,z-.16-i*.17-.15),(1.4,.3,.3+.02))
    def chimney(s,x,y,z0,z1): s.box('brick',(x,y,(z0+z1)/2),(.75,.55,z1-z0)); s.box('found',(x,y,z1+.04),(.9,.7,.1)); s.box('gutter',(x,y,z1+.2),(.24,.24,.24))
    def out(s,x):
        obs=[]
        for m,b in s.b.items():
            uv=b.loops.layers.uv.new('UVMap'); b.normal_update()
            for f in b.faces:
                n=f.normal; a=max(range(3),key=lambda i:abs(n[i]))
                sl=math.hypot(n.x,n.y)>.05 and abs(n.z)>.2
                for l in f.loops:
                    p=l.vert.co
                    if sl and m=='roof': 
                        if abs(n.y)>=abs(n.x): l[uv].uv=(p.x,math.copysign(1,-n.y)*p.y/max(.2,abs(n.z)))
                        else: l[uv].uv=(p.y,math.copysign(1,-n.x)*p.x/max(.2,abs(n.z)))
                    else: l[uv].uv=((p.y,p.z),(p.x,p.z),(p.x,p.y))[a]
            me=bpy.data.meshes.new(s.n+'_'+m); b.to_mesh(me); b.free(); me.materials.append(mt(m)); o=bpy.data.objects.new(s.n+'_'+m,me); sc.collection.objects.link(o); obs.append(o)
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active=obs[0]; bpy.ops.object.join(); o=bpy.context.object; o.name=s.n; print('HOUSE',s.n,len(o.data.polygons),[round(q,1) for q in o.dimensions]); return o
W=lambda x,z,w=1.1,h=1.45:(x,z,w,h,'win'); out=[]
Z=.55
h=H('house_a')  # two-storey gable with porch
h.block(-4.6,4.6,0,8,Z,Z+5.7,'wall',front=[W(.9,.85),W(2.5,.85),(4.15,0,1.0,2.15,'door'),W(6.7,.85,1.6),W(.9,3.6),W(4.05,3.6),W(7.1,3.6)],back=[W(1.5,.9),W(5.5,.9,1.8),W(1.5,3.6),W(6,3.6)],left=[W(1.5,.9),W(5.2,.9),W(3.4,3.6)],right=[W(1.5,.9),W(5.2,.9),W(3.4,3.6)])
h.gable(-4.6,4.6,0,8,Z+5.7,3.0,'wall'); h.porch(-4.6,4.6,0,2.1,Z,2.55); h.chimney(3.0,5.2,Z+5,Z+9.6); out.append(h.out(0))
h=H('house_b')  # bungalow, front-facing gable, garage
h.block(-5.2,1.6,0,9,Z,Z+3.0,'wall',front=[W(.8,.8,1.9),(3.6,0,1.0,2.15,'door'),W(5.15,.8)],back=[W(1.2,.9),W(4.4,.9)],left=[W(1.4,.9),W(4.2,.9),W(6.8,.9)],right=[])
h.gable(-5.2,1.6,0,9,Z+3.0,2.5,'wall',axis='y'); h.block(1.6,6.2,1.6,8,Z-.3,Z+2.7,'wall',front=[(.75,.0,3.1,2.3,'garage')],back=[W(1.5,1)],right=[W(2.5,1)]); h.gable(1.6,6.2,1.6,8,Z+2.7,1.9,'wall',axis='y',over=.35); h.porch(-2.4,1.5,0,1.5,Z,2.45); h.chimney(-3.9,6,Z+2.5,Z+6.2); out.append(h.out(0))
h=H('house_c')  # L-shaped two storey
h.block(-5,0,-1.2,7.5,Z,Z+5.6,'wall',front=[W(.8,.8,1.5),W(2.9,.8),W(1.0,3.5),W(3.0,3.5)],back=[W(1.2,.9),W(1.2,3.5)],left=[W(1.5,.9),W(5,.9),W(3,3.5),W(6,3.5)],right=[W(6,3.5)])
h.gable(-5,0,-1.2,7.5,Z+5.6,2.3,'wall',axis='y'); h.block(0,5.4,1.2,7.5,Z,Z+3.1,'wall',front=[(.7,0,1.0,2.15,'door'),W(2.5,.8,2.1)],back=[W(1.5,.9)],right=[W(1,.9),W(4,.9)]); h.gable(0,5.4,1.2,7.5,Z+3.1,2.2,'wall',axis='x'); h.porch(.05,5.4,1.2,1.7,Z,2.4); h.chimney(4.4,5,Z+3,Z+6.6); out.append(h.out(0))
h=H('hall')  # St. Mildred's bingo hall
h.block(-11,11,0,16,.3,6.1,'brick',front=[W(1.2,1.5,1.7,2.4),W(4.2,1.5,1.7,2.4),(9.2,0,1.75,2.7,'door'),(11.05,0,1.75,2.7,'door'),W(16.1,1.5,1.7,2.4),W(19.1,1.5,1.7,2.4)],left=[W(2+i*3.4,1.5,1.7,2.4) for i in range(4)],right=[W(2+i*3.4,1.5,1.7,2.4) for i in range(4)])
h.gable(-11,11,0,16,6.1,3.6,'brick',axis='y',over=.5); h.box('trim',(0,-.9,3.55),(6.2,2.0,.22)); h.box('trim',(0,-.05,6.1),(22.2,.16,.35))
for x in(-2.8,2.8): h.box('trim',(x,-1.7,1.75),(.24,.24,3.4))
h.box('sign',(0,-.32,5.05),(8.6,.34,1.9)); h.box('trim',(0,-.3,6.02),(8.9,.42,.12)); h.box('trim',(0,-.3,4.08),(8.9,.42,.12)); h.box('found',(0,-1.6,.12),(7.4,3.4,.3)); o=h.out(0)
import os
def text(t,size,loc,mat):
    c=bpy.data.curves.new('t','FONT'); c.body=t; c.size=size; c.extrude=.05; c.bevel_depth=.012; c.align_x='CENTER'; c.align_y='CENTER'; c.space_character=1.12; c.resolution_u=4; q=bpy.data.objects.new('t',c); sc.collection.objects.link(q); q.location=loc; q.rotation_euler=(math.pi/2,0,0); bpy.context.view_layer.update(); me=bpy.data.meshes.new_from_object(q); w=bpy.data.objects.new('hall_'+mat,me); w.matrix_world=q.matrix_world; sc.collection.objects.link(w); me.materials.clear(); me.materials.append(mt(mat)); bpy.data.objects.remove(q); return w
ts=[text('BINGO',1.55,(0,-.52,5.15),'neon'),text("ST. MILDRED'S  -  EVERY DAY  -  NO RUNNING",.26,(0,-.52,4.3),'neon2')]
bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in ts+[o]]; bpy.context.view_layer.objects.active=o; bpy.ops.object.join(); o.name='hall'
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=R+'grandma/public/assets/houses.glb',use_selection=True,export_yup=True)
