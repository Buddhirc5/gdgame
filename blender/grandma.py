import bpy, sys, glob, math
from mathutils import Vector
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
from bl_ext.user_default.mpfb.services.targetservice import TargetService as TS
T='/root/.config/blender/4.5/extensions/user_default/mpfb/data/targets/'
D='/root/.config/blender/4.5/extensions/.user/user_default/mpfb/data/'
def f(n): return glob.glob(D+'**/'+n, recursive=True)[0]
bpy.ops.wm.read_factory_settings(use_empty=False)
import addon_utils; addon_utils.enable('bl_ext.user_default.mpfb')
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
m=dict(gender=0.0,age=0.97,muscle=0.35,weight=0.66,proportions=0.35,height=0.32,cupsize=0.38,firmness=0.35,race=dict(asian=0.0,caucasian=1.0,african=0.0))
b=H.create_human(macro_detail_dict=m)
for t,v in {'head/head-age-incr':1,'neck/neck-double-incr':.55,'eyes/l-eye-bag-incr':.9,'eyes/r-eye-bag-incr':.9,'eyes/l-eye-corner2-down':.45,'eyes/r-eye-corner2-down':.45,'eyes/l-eye-eyefold-down':.6,'eyes/r-eye-eyefold-down':.6,'mouth/mouth-angles-down':.25,'head/head-fat-incr':.3}.items(): TS.load_target(b,T+t+'.target.gz',weight=v)
rig=H.add_builtin_rig(b,'game_engine')
H.set_character_skin(f('old_caucasian_female.mhmat'),b,skin_type='GAMEENGINE')
for n,t in [('high-poly.mhclo','Eyes'),('eyebrow001.mhclo','Eyebrows'),('eyelashes01.mhclo','Eyelashes'),('teeth_base.mhclo','Teeth'),('rehmanpolanski_hair_bun_brown.mhclo','Hair'),('toigo_long_full_skirt.mhclo','Clothes'),('toigo_fisherman_sweater.mhclo','Clothes'),('toigo_flats.mhclo','Clothes'),('spamrakuen_tbm_glasses_frames_01.mhclo','Clothes')]:
    o=H.add_mhclo_asset(f(n),b,asset_type=t,subdiv_levels=0,material_type='GAMEENGINE' if t!='Eyes' else 'MAKESKIN')
    print('ASSET',n,len(o.data.vertices) if o else None)

import bmesh, numpy as np
O={o.name:o for o in bpy.data.objects if o.type=='MESH'}
print('OBJS',list(O))
hair=[o for n,o in O.items() if 'hair' in n.lower() or 'bun' in n.lower()][0]
# silver hair / brows: rewrite texture pixels
def silver(im,lo,hi):
    a=np.array(im.pixels[:],dtype=np.float32).reshape(-1,4); g=a[:,:3]@np.array([.3,.6,.1],np.float32); q=np.percentile(g[a[:,3]>.2],[2,98]); g=np.clip((g-q[0])/(q[1]-q[0]+1e-4),0,1); v=lo+(hi-lo)*g
    a[:,0]=v*1.0;a[:,1]=v*.985;a[:,2]=v*.96; im.pixels[:]=a.ravel(); im.update(); im.pack()
def imgs(o): return [n.image for sl in o.material_slots if sl.material and sl.material.use_nodes for n in sl.material.node_tree.nodes if n.type=='TEX_IMAGE' and n.image]
for n,o in O.items():
    print(n,[(i.name,i.size[:]) for i in imgs(o)])
    if o is hair:
        for im in imgs(o):
            if 'norm' not in im.name.lower() and 'bump' not in im.name.lower(): silver(im,.3,.93)
    if 'eyebrow' in n.lower():
        for im in imgs(o): silver(im,.42,.7)
# bake macro shape, add expression keys to the body
TS.bake_targets(b)
def key(name,parts):
    ks=[TS.load_target(b,T+'expression/units/caucasian/'+p+'.target.gz',weight=w,name='tmp_'+p) for p,w in parts.items()]
    for k in b.data.shape_keys.key_blocks:
        k.value=parts.get(k.name[4:],0) if k.name.startswith('tmp_') else 0
    b.shape_key_add(name=name,from_mix=True)
    for k in [k for k in b.data.shape_keys.key_blocks if k.name.startswith('tmp_')]: b.shape_key_remove(k)
if not b.data.shape_keys: b.shape_key_add(name='Basis')
key('scream',{'mouth-open':1,'mouth-depression':.5,'eye-left-opened-up':1,'eye-right-opened-up':1,'eyebrows-left-up':1,'eyebrows-right-up':1})
key('grumpy',{'eyebrows-left-down':1,'eyebrows-right-down':1,'mouth-compression':.7,'mouth-depression':.6,'eye-left-slit':.6,'eye-right-slit':.6})
key('smile',{'mouth-corner-puller':1,'mouth-parling':.25,'eye-left-slit':.35,'eye-right-slit':.35})
key('blink',{'eye-left-closure':1,'eye-right-closure':1})
key('talk',{'mouth-open':.5})
for k in b.data.shape_keys.key_blocks: k.value=0
# drop helper geometry and skin hidden by clothes
for m in list(b.modifiers):
    if m.type in('MASK','SUBSURF'): b.modifiers.remove(m)
gi={g.index:g.name for g in b.vertex_groups}; bones={x.name for x in rig.data.bones}
keep=set(); bodyv={v.index for v in b.data.vertices if any(gi[g.group]=='body' for g in v.groups)}
mw=b.matrix_world
for v in b.data.vertices:
    if v.index not in bodyv: continue
    w=[(g.weight,gi[g.group]) for g in v.groups if gi[g.group] in bones]
    if not w: continue
    d=max(w)[1]
    if d.startswith(('head','neck','hand','index','middle','ring','pinky','thumb','foot','ball')) or (d.startswith('calf')) or (d.startswith('lowerarm') and dict((n,x) for x,n in w).get('hand_'+d[-1],0)>.12): keep.add(v.index)
bm=bmesh.new(); bm.from_mesh(b.data); bm.verts.ensure_lookup_table()
grow=set(keep)
for i in keep:
    if any(True for e in bm.verts[i].link_edges): 
        for e in bm.verts[i].link_edges: grow.add(e.other_vert(bm.verts[i]).index)
for _ in range(3): grow|={e.other_vert(bm.verts[i]).index for i in list(grow) if max(((g.weight,gi[g.group]) for g in b.data.vertices[i].groups if gi[g.group] in bones),default=(0,''))[1].startswith(('neck','head','spine_03','clav')) for e in bm.verts[i].link_edges}
grow&=bodyv
bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.index not in grow],context='VERTS'); bm.to_mesh(b.data); bm.free()
for o in O.values():
    for m in list(o.modifiers):
        if m.type in('SUBSURF','MASK'): o.modifiers.remove(m)
    if o is not b and len(o.data.vertices)>6000:
        d=o.modifiers.new('d','DECIMATE'); d.ratio=.12; bpy.context.view_layer.objects.active=o; o.modifiers.move(len(o.modifiers)-1,0); bpy.ops.object.modifier_apply(modifier='d')
    if 'teeth' in o.name.lower():
        d=o.modifiers.new('d','DECIMATE'); d.ratio=.35; bpy.context.view_layer.objects.active=o; o.modifiers.move(len(o.modifiers)-1,0); bpy.ops.object.modifier_apply(modifier='d')
# everything on the face is rigid to the head bone
for n,o in O.items():
    if any(k in n.lower() for k in('hair','glasses','teeth','eyebrow','eyelash','high-poly')):
        o.vertex_groups.clear(); g=o.vertex_groups.new(name='head'); g.add(range(len(o.data.vertices)),1.0,'REPLACE')
        if not any(m.type=='ARMATURE' for m in o.modifiers): m=o.modifiers.new('Armature','ARMATURE'); m.object=rig
    print('W',n,len(o.vertex_groups),[m.type for m in o.modifiers],[k.name for k in o.data.shape_keys.key_blocks] if o.data.shape_keys else None)
# lenses: nearly clear
for n,o in O.items():
    for sl in o.material_slots:
        m=sl.material
        print('MAT',n,m.name if m else None,len(o.data.polygons))
# palette: lavender-dusty cardigan keeps its knit, handled in engine
bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True)
for o in O.values(): o.select_set(True)
for im in bpy.data.images:
    if im.size[0]>1024 and im.has_data: k=1024/max(im.size); im.scale(int(im.size[0]*k),int(im.size[1]*k))
S='/tmp/claude-0/s/509944601991/scratchpad/'
bpy.ops.export_scene.gltf(filepath=S+'grandma.glb',use_selection=True,export_yup=True,export_morph=True,export_skins=True,export_animations=False,export_image_format='WEBP',export_image_quality=85)
print('BHEAD',{x.name:[round(c,3) for c in x.head_local] for x in rig.data.bones if x.name in('pelvis','spine_01','spine_02','spine_03','neck_01','head','clavicle_l','upperarm_l','lowerarm_l','hand_l','thigh_l','calf_l','foot_l','ball_l')})
