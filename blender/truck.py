# Original boxy 80s-style 4x4 wagon. +X forward, Z up, metres. Origin on ground between axles.
import bpy,bmesh,math,sys
from mathutils import Vector,Matrix
S='/tmp/claude-0/s/509944601991/scratchpad/'
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def mat(n,c,met=0,r=.5,coat=0,em=None,es=0,alpha=1):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*c,1); b.inputs['Metallic'].default_value=met; b.inputs['Roughness'].default_value=r
    b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.05; b.inputs['Alpha'].default_value=alpha
    if em: b.inputs['Emission Color'].default_value=(*em,1); b.inputs['Emission Strength'].default_value=es
    return m
M=dict(paint=mat('Paint',(.035,.13,.15),.25,.36,1),cream=mat('Cream',(.62,.55,.42),0,.38,1),glass=mat('Glass',(.02,.03,.03),0,.04,alpha=.42),trim=mat('Trim',(.018,.018,.018),0,.62),chrome=mat('Chrome',(.62,.62,.6),1,.16),rubber=mat('Rubber',(.02,.02,.021),0,.86),steel=mat('SteelWheel',(.55,.52,.45),.3,.42),head=mat('Headlight',(.85,.87,.88),.1,.08,em=(1,.93,.78),es=.6),tail=mat('Taillight',(.4,.008,.006),0,.2,em=(1,.02,.01),es=.4),amber=mat('Amber',(.7,.22,.01),0,.2),inter=mat('Interior',(.075,.055,.04),0,.8),plate=mat('Plate',(.75,.73,.66),0,.5),under=mat('Under',(.012,.012,.012),0,.95))
def obj(n,bm,m,bev=0,seg=3,smooth=True):
    me=bpy.data.meshes.new(n); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    o=bpy.data.objects.new(n,me); sc.collection.objects.link(o); me.materials.append(M[m])
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=.5; b.harden_normals=True
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return o
def box(n,c,s,m,bev=.01,rot=None,seg=2):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=s,verts=bm.verts)
    if rot: bmesh.ops.rotate(bm,matrix=Matrix.Rotation(rot[1],3,rot[0]),verts=bm.verts)
    bmesh.ops.translate(bm,vec=c,verts=bm.verts); return obj(n,bm,m,bev,seg)
def cyl(n,c,r,d,m,axis='Y',seg=32,bev=0,r2=None):
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r2 or r,depth=d)
    R={'Y':Matrix.Rotation(math.pi/2,3,'X'),'X':Matrix.Rotation(math.pi/2,3,'Y'),'Z':Matrix.Identity(3)}[axis]
    bmesh.ops.rotate(bm,matrix=R,verts=bm.verts); bmesh.ops.translate(bm,vec=c,verts=bm.verts); return obj(n,bm,m,bev)
def prism(n,pts,w,m,bev=.02,taper=None,seg=3):
    # side profile (x,z) extruded in y; taper(z)-> half width
    bm=bmesh.new(); hw=taper or (lambda z:w/2)
    L=[bm.verts.new((x,-hw(z),z)) for x,z in pts]; R=[bm.verts.new((x,hw(z),z)) for x,z in pts]
    bm.faces.new(L); bm.faces.new(R[::-1]); k=len(pts)
    for i in range(k): bm.faces.new((L[i],R[i],R[(i+1)%k],L[(i+1)%k]))
    return obj(n,bm,m,bev,seg)
def cut(o,c):
    # booleans run before the bevel so cut edges get highlights
    b=o.modifiers.new('c','BOOLEAN'); b.object=c; b.solver='EXACT'; o.modifiers.move(len(o.modifiers)-1,max(0,[i for i,x in enumerate(o.modifiers) if x.type=='BEVEL'][0]) if any(x.type=='BEVEL' for x in o.modifiers) else 0)
    c.hide_render=True; c.hide_viewport=True; c['cut']=1
W=1.78; AX=(1.38,-1.32); WR=.39
# lower tub: slab sides with a shoulder crease
def sh(z): return W/2
pts=[(-2.18,.46),(2.13,.46),(2.2,.6),(2.2,.98),(2.12,1.06),(.86,1.1),(-2.2,1.1),(-2.24,.98),(-2.24,.6)]
body=prism('Body',pts,W,'paint',.028,sh)
# wheel arches
for ax in AX:
    a=[(ax+math.cos(t)*.5,WR+math.sin(t)*.5) for t in [math.pi*i/16 for i in range(17)]]+[(ax-.5,.2),(ax+.5,.2)]
    a=[(x,z) for x,z in a]
    for s in(-1,1):
        c=prism('cut',a,.36,'under',0); c.location.y=s*(W/2-.05); cut(body,c)
        # flared lip
        bm=bmesh.new(); n=17
        for i in range(n):
            t=math.pi*i/(n-1)*1.0
            for r,y in((.5,W/2-.03),(.5,W/2+.045),(.575,W/2+.035),(.585,W/2-.03)): bm.verts.new((ax+math.cos(t)*r,s*y,WR+math.sin(t)*r))
        bm.verts.ensure_lookup_table()
        for i in range(n-1):
            for j in range(4): bm.faces.new([bm.verts[i*4+j],bm.verts[i*4+(j+1)%4],bm.verts[(i+1)*4+(j+1)%4],bm.verts[(i+1)*4+j]])
        for e in(0,n-1): bm.faces.new([bm.verts[e*4+j] for j in range(4)])
        obj('Flare',bm,'trim',.006)
    for s in(-1,1): cyl('Well',(ax,s*(W/2-.29),WR+.02),.52,.12,'under','Y')
# seams: doors, hood, tailgate
def groove(c,s,rot=None):
    o=box('cut',c,s,'under',0,rot); cut(body,o)
for s in(-1,1):
    y=s*W/2
    for x in(.83,-.12,-1.02): groove((x,y,.83),(.009,.05,.6))
    groove((-.1,y,.53),(1.86,.05,.009))
groove((1.5,0,1.09),(.009,1.6,.05)) if 0 else None
for s in(-1,1): groove((1.5,s*.8,1.09),(1.3,.008,.05))
for z in(.66,1.03): groove((-2.24,0,z),(.05,1.5,.008))
for s in(-1,1): groove((-2.24,s*.75,.845),(.05,.008,.37))
# greenhouse
def gh(z): return .84-(z-1.08)*.2
G=[(-2.2,1.08),(.84,1.08),(.56,1.68),(.47,1.72),(-2.06,1.74),(-2.12,1.7)]
cab=prism('Cab',G,1.7,'cream',.03,gh)
inner=prism('cut',[(-2.1,1.0),(.72,1.0),(.45,1.665),(-2.02,1.675)],1.6,'under',0,lambda z:gh(z)-.045); cut(cab,inner)
wins=[[(-.03,1.15),(.70,1.15),(.49,1.61),(-.03,1.61)],[(-1.0,1.15),(-.11,1.15),(-.11,1.61),(-1.0,1.61)],[(-1.98,1.15),(-1.09,1.15),(-1.09,1.61),(-1.94,1.61)]]
for w in wins:
    c=prism('cut',w,2.2,'under',0); cut(cab,c)
    prism('Glass',[(x*1.0,z) for x,z in w],1,'glass',0,lambda z:gh(z)-.022)
    # rubber frame
    for s in(-1,1):
        bm=bmesh.new(); cx=sum(p[0] for p in w)/len(w); cz=sum(p[1] for p in w)/len(w); A=[];B=[]
        for x,z in w:
            for lst,k in((A,1.0),(B,.945)):
                X=cx+(x-cx)*k; Z=cz+(z-cz)*(k-.02 if k<1 else 1); lst.append(bm.verts.new((X,s*(gh(Z)+.004),Z)))
        for i in range(4): bm.faces.new((A[i],A[(i+1)%4],B[(i+1)%4],B[i]))
        o=obj('Rubber',bm,'trim',0,smooth=False); so=o.modifiers.new('s','SOLIDIFY'); so.thickness=.014; so.offset=0
wc=box('cut',(.68,0,1.39),(.42,1.36,.5),'under',0); cut(cab,wc)
rc=box('cut',(-2.12,0,1.4),(.5,1.3,.44),'under',0); cut(cab,rc)
bm=bmesh.new(); v=[bm.verts.new(p) for p in((.80,-.72,1.12),(.80,.72,1.12),(.555,.7,1.65),(.555,-.7,1.65))]; bm.faces.new(v); obj('Windshield',bm,'glass')
bm=bmesh.new(); v=[bm.verts.new(p) for p in((-2.17,-.7,1.15),(-2.17,.7,1.15),(-2.11,.66,1.64),(-2.11,-.66,1.64))]; bm.faces.new(v); obj('RearGlass',bm,'glass')
for s in(-1,1): box('Wiper',(.825,s*.32-.05,1.135),(.012,.52,.012),'trim',.003,('X',.1*s))
# hood bulge, cowl vents, waistline trim, mud flaps, antenna
box('Bulge',(1.45,0,1.095),(1.15,.62,.05),'paint',.022,('Y',.028),4)
for i in range(6): box('Vent',(.95,-.36+i*.145,1.112),(.05,.1,.008),'trim',.003)
for s in(-1,1):
    box('Waist',(-.02,s*(W/2+.001),1.035),(4.2,.012,.012),'chrome',.004); box('Flap',(-1.86,s*.77,.33),(.02,.26,.3),'under',.004)
    cyl('Latch',(1.95,s*.62,1.09),.02,.03,'trim','Z',12)
cyl('Antenna',(.98,-.8,1.5),.004,.85,'trim','Z',6)
# front end
box('GrilleBack',(2.19,0,.84),(.05,1.42,.25),'trim',.01)
for i in range(7): box('Slat',(2.222,0,.75+i*.03),(.016,.86,.011),'chrome',.003)
box('GrilleFrameT',(2.225,0,.965),(.02,1.44,.018),'chrome',.005); box('GrilleFrameB',(2.225,0,.715),(.02,1.44,.018),'chrome',.005)
for s in(-1,1):
    cyl('Bezel',(2.215,s*.57,.84),.112,.05,'chrome','X',40,.008); cyl('Head',(2.232,s*.57,.84),.093,.05,'head','X',40,.012)
    box('Ind',(2.2,s*.79,.84),(.05,.1,.15),'amber',.012); box('Tail',(-2.235,s*.79,.86),(.04,.11,.26),'tail',.012); box('TailA',(-2.238,s*.79,.7),(.04,.11,.06),'amber',.01)
    box('Handle',(-.02,s*(W/2+.012),1.0),(.15,.022,.022),'chrome',.008); box('Handle2',(-.92,s*(W/2+.012),1.0),(.15,.022,.022),'chrome',.008)
    box('Strip',(-.1,s*(W/2+.002),.8),(1.84,.014,.035),'trim',.005)
    box('Step',(.03,s*.86,.42),(1.66,.2,.045),'trim',.014)
    box('MArm',(.6,s*.88,1.17),(.03,.12,.025),'trim',.006); box('Mirror',(.61,s*.985,1.2),(.075,.15,.19),'trim',.022); box('MGlass',(.57,s*.985,1.2),(.006,.12,.155),'chrome',.004)
    box('Gutter',(-.8,s*.735,1.725),(2.5,.022,.02),'chrome',.006)
for x,n in((2.3,'F'),(-2.33,'R')):
    box('Bumper'+n,(x,0,.56),(.13,1.86,.17),'chrome',.03,seg=4); 
    for s in(-1,1): box('BEnd',(x*.985,s*.9,.56),(.17,.1,.18),'trim',.025); box('BMount',(x*.95,s*.5,.54),(.2,.08,.1),'under',.01)
box('PlateF',(2.37,0,.56),(.012,.44,.11),'plate',.004); box('PlateR',(-2.4,0,.57),(.012,.44,.11),'plate',.004)
for s in(-1,1): cyl('Fog',(2.42,s*.42,.68),.075,.07,'chrome','X',28,.01); cyl('FogL',(2.45,s*.42,.68),.064,.02,'head','X',28,.004)
box('Floor',(-.1,0,.5),(3.9,1.42,.1),'under',.02); cyl('Exh',(-2.3,-.55,.4),.03,.3,'chrome','X',16); box('Axle1',(AX[0],0,.39),(.09,1.3,.09),'under'); box('Axle2',(AX[1],0,.39),(.09,1.3,.09),'under'); box('Tank',(-1.9,0,.42),(.5,.9,.16),'under',.03)
# interior silhouettes
for s in(-1,1): box('Seat',(-.1,s*.36,.98),(.5,.5,.16),'inter',.05); box('SeatB',(-.36,s*.36,1.24),(.14,.48,.5),'inter',.05,('Y',-.15)); box('Rest',(-.42,s*.36,1.53),(.08,.24,.13),'inter',.03)
box('Bench',(-1.1,0,.98),(.5,1.3,.16),'inter',.05); box('BenchB',(-1.36,0,1.22),(.14,1.3,.44),'inter',.05); box('Dash',(.55,0,1.08),(.3,1.4,.14),'inter',.04)
bm=bmesh.new(); 
bpy.ops.mesh.primitive_torus_add(major_radius=.18,minor_radius=.016,location=(.3,.36,1.2),rotation=(0,-1.1,0)); o=bpy.context.object; o.name='SteeringWheel'; o.data.materials.append(M['trim'])
# roof rack platform (top surface z=1.90)
for s in(-1,1):
    box('Rail',(-.82,s*.74,1.93),(2.56,.032,.032),'trim',.01); box('Rail0',(-.82,s*.74,1.85),(2.56,.026,.026),'trim',.008)
    for x in(.36,-.45,-1.25,-2.02): box('Foot',(x,s*.74,1.82),(.05,.035,.2),'trim',.008)
for i in range(12): box('Bar',(.42-i*.226,0,1.862),(.075,1.46,.022),'trim',.006)
box('RailF',(.455,0,1.93),(.032,1.5,.032),'trim',.01); box('RailB',(-2.095,0,1.93),(.032,1.5,.032),'trim',.01)
# wheel (separate, centred at origin, axle along Y, outer side = -Y)
def lathe(n,prof,m,seg=56):
    bm=bmesh.new(); rings=[]
    for i in range(seg):
        t=2*math.pi*i/seg; rings.append([bm.verts.new((math.cos(t)*r,y,math.sin(t)*r)) for r,y in prof])
    for i in range(seg):
        a,b=rings[i],rings[(i+1)%seg]
        for j in range(len(prof)-1): bm.faces.new((a[j],a[j+1],b[j+1],b[j]))
    return obj(n,bm,m)
wh=[lathe('Tyre',[(.225,-.1),(.25,-.122),(.315,-.13),(.362,-.12),(.381,-.095),(.384,0),(.381,.095),(.362,.12),(.315,.13),(.25,.122),(.225,.1)],'rubber')]
bm=bmesh.new()
for i in range(30):
    t=2*math.pi*i/30
    for y,off in((-.082,0),(-.027,.5),(.027,0),(.082,.5)):
        a=t+off*2*math.pi/30; r=bmesh.ops.create_cube(bm,size=1)['verts']; bmesh.ops.scale(bm,vec=(.02,.044,.052),verts=r); bmesh.ops.translate(bm,vec=(.385,y,0),verts=r); bmesh.ops.rotate(bm,matrix=Matrix.Rotation(-a,3,'Y'),verts=r)
wh.append(obj('Tread',bm,'rubber',smooth=False))
wh.append(lathe('Rim',[(.226,.1),(.21,.06),(.205,-.03),(.21,-.085),(.236,-.112),(.238,-.104)],'steel'))
wh.append(lathe('Disc',[(.207,-.03),(.18,-.05),(.15,-.078),(.115,-.082),(.085,-.06),(.075,-.075),(.055,-.098),(.02,-.106),(0.001,-.107)],'steel'))
bm=bmesh.new()
for i in range(8):
    t=2*math.pi*(i+.5)/8; r=bmesh.ops.create_cone(bm,cap_ends=True,segments=14,radius1=.02,radius2=.02,depth=.012)['verts']; bmesh.ops.rotate(bm,matrix=Matrix.Rotation(math.pi/2,3,'X'),verts=r); bmesh.ops.translate(bm,vec=(math.cos(t)*.165,-.069,math.sin(t)*.165),verts=r)
wh.append(obj('Vents',bm,'under',smooth=False))
wh.append(lathe('Hub',[(.056,-.09),(.052,-.128),(.03,-.138),(.001,-.139)],'chrome',28))
bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get()
def join(objs,n):
    out=[]
    for o in objs:
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); q=bpy.data.objects.new(n,me); q.matrix_world=o.matrix_world; sc.collection.objects.link(q); out.append(q)
    bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in out]; bpy.context.view_layer.objects.active=out[0]; bpy.ops.object.join(); return bpy.context.object
old=[o for o in sc.objects]; bodyobjs=[o for o in old if o.type=='MESH' and not o.get('cut') and o not in wh]
truck=join(bodyobjs,'TruckBody'); wheel=join(wh,'Wheel')
for o in old: bpy.data.objects.remove(o)
print('TRIS',sum(len(p.vertices)-2 for p in truck.data.polygons),sum(len(p.vertices)-2 for p in wheel.data.polygons))
bpy.ops.object.select_all(action='DESELECT'); truck.select_set(True); wheel.select_set(True)
bpy.ops.export_scene.gltf(filepath=S+'truck.glb',use_selection=True,export_yup=True)
# preview
for ax in AX:
    for s in(-1,1):
        w=wheel.copy(); sc.collection.objects.link(w); w.location=(ax,s*.76,WR); w.rotation_euler=(0,.3,math.pi if s>0 else 0)
wheel.hide_render=True
bpy.ops.mesh.primitive_plane_add(size=80); g=bpy.context.object; M['g']=mat('g',(.16,.155,.15),0,.85); g.data.materials.append(M['g'])
sc.world=bpy.data.worlds.new('w'); sc.world.use_nodes=True; n=sc.world.node_tree; e=n.nodes.new('ShaderNodeTexEnvironment'); e.image=bpy.data.images.load(S+'ph/hdri/kloofendal_48d_partly_cloudy_puresky.hdr'); n.links.new(e.outputs[0],n.nodes['Background'].inputs[0])
sc.render.engine='CYCLES'; sc.cycles.samples=32; sc.cycles.use_denoising=True; sc.render.resolution_x,sc.render.resolution_y=960,540; sc.view_settings.view_transform='AgX'
for k,(l,t,f) in enumerate((((5.2,-4.6,2.0),(0,0,.95),42),((-5.2,-4.4,2.6),(0,0,1),42))):
    bpy.ops.object.camera_add(location=l); c=bpy.context.object; sc.camera=c; c.data.lens=f; c.rotation_euler=(Vector(t)-c.location).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=S+f'truck{k}.png'; bpy.ops.render.render(write_still=True)
