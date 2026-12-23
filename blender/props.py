# Slims scanned CC0 props to web size. Run: blender -b --python props.py -- <name>
import bpy,sys,numpy as np,random
R='/tmp/claude-0/s/509944601991/scratchpad/'; name=sys.argv[-1]
def load(m): bpy.ops.import_scene.gltf(filepath=f'{R}ph/models/{m}/{m}.gltf'); return [o for o in bpy.context.selected_objects if o.type=='MESH']
bpy.ops.wm.read_factory_settings(use_empty=True)
def dec(o,n):
    k=len(o.data.polygons)
    if k>n: d=o.modifiers.new('d','DECIMATE'); d.ratio=n/k; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='d')

def tree(m,out,ncard,csize,perc,ntrunk,height):
    # 1) render a sprig of the real scanned leaves to an alpha card  2) cover the crown with those cards
    import bmesh,math
    from mathutils import Vector,Matrix
    o=load(m)[0]; me=o.data; nv=len(me.vertices); co=np.empty(nv*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
    leaf=[i for i,s in enumerate(o.material_slots) if 'leaves' in s.material.name][0]; lm=o.material_slots[leaf].material; n=len(me.polygons)
    mi=np.empty(n,np.int32); me.polygons.foreach_get('material_index',mi); c=np.empty(n*3,np.float32); me.polygons.foreach_get('center',c); c=c.reshape(-1,3)[mi==leaf]; rng=np.random.default_rng(5)
    crown=c[rng.choice(len(c),ncard*4,replace=False)]
    # spread: farthest-point-ish thinning so cards cover the crown evenly
    keep=[crown[0]]; r=csize*.25
    for p in crown[1:]:
        if len(keep)>=ncard: break
        if min(np.linalg.norm(np.array(keep)-p,axis=1))>r: keep.append(p)
    crown=np.array(keep)
    trunk=[i for i,s in enumerate(o.material_slots) if 'leaves' not in s.material.name and 'branch' not in s.material.name][0]
    # the sprig: a dense real patch of crown
    q=c[rng.integers(len(c))]; best=max((c[k] for k in rng.integers(0,len(c),60)),key=lambda q:(np.linalg.norm(c-q,axis=1)<perc).sum())
    bm=bmesh.new(); bm.from_mesh(me); B=Vector(best); bmesh.ops.delete(bm,geom=[f for f in bm.faces if (f.calc_center_median()-B).length>perc or f.material_index==trunk],context='FACES'); sm=bpy.data.meshes.new('sprig'); bm.to_mesh(sm); bm.free()
    for sl in o.material_slots: sm.materials.append(sl.material)
    so=bpy.data.objects.new('sprig',sm); sc=bpy.context.scene; sc.collection.objects.link(so); o.hide_render=True
    for ma in sm.materials:
        nt=ma.node_tree; bs=[x for x in nt.nodes if x.type=='BSDF_PRINCIPLED'][0]; em=nt.nodes.new('ShaderNodeEmission'); src=bs.inputs['Base Color'].links; ou=[x for x in nt.nodes if x.type=='OUTPUT_MATERIAL'][0]
        if src: nt.links.new(src[0].from_socket,em.inputs[0])
        nt.links.new(em.outputs[0],ou.inputs[0])
    cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=perc*2; co_=bpy.data.objects.new('c',cam); sc.collection.objects.link(co_); co_.location=B+Vector((0,-3,.0)); co_.rotation_euler=(math.pi/2,0,0); sc.camera=co_
    sc.render.film_transparent=True; sc.render.engine='CYCLES'; sc.cycles.samples=12; sc.view_settings.view_transform='Standard'; sc.render.resolution_x=sc.render.resolution_y=1024; sc.render.filepath=R+f'card_{out}.png'; sc.render.image_settings.color_mode='RGBA'; bpy.ops.render.render(write_still=True)
    # cards
    bm=bmesh.new(); uv=bm.loops.layers.uv.new('UVMap'); mid=crown.mean(0); mid[2]-=.8; nor=[]
    for p in crown:
        d=p-mid; d/=np.linalg.norm(d); a=rng.uniform(0,6.283)
        for t in(0,1):
            M=Matrix.Rotation(a+t*1.57,3,'Z')@Matrix.Rotation(rng.uniform(-.6,.6),3,'X'); w=csize*rng.uniform(.8,1.25)/2; vs=[bm.verts.new(Vector(p)+M@Vector((x*w,0,z*w))) for x,z in((-1,-1),(1,-1),(1,1),(-1,1))]; f=bm.faces.new(vs)
            for l,u in zip(f.loops,((0,0),(1,0),(1,1),(0,1))): l[uv].uv=u
            for v in vs: e=np.array(v.co)-mid; nor.append(tuple(e/np.linalg.norm(e)))
    lmesh=bpy.data.meshes.new('leaves'); bm.to_mesh(lmesh); bm.free(); lmesh.polygons.foreach_set('use_smooth',[True]*len(lmesh.polygons)); lmesh.normals_split_custom_set_from_vertices(nor)
    cm=bpy.data.materials.new(out+'_leaves'); cm.use_nodes=True; ti=cm.node_tree.nodes.new('ShaderNodeTexImage'); ti.image=bpy.data.images.load(R+f'card_{out}.png'); b=cm.node_tree.nodes['Principled BSDF']; cm.node_tree.links.new(ti.outputs[0],b.inputs['Base Color']); cm.node_tree.links.new(ti.outputs[1],b.inputs['Alpha']); lmesh.materials.append(cm); lo=bpy.data.objects.new('leaves',lmesh); sc.collection.objects.link(lo)
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index!=trunk],context='FACES'); bm.to_mesh(me); bm.free(); dec(o,ntrunk); o.name='wood'
    k=height/co[:,2].max(); print('CARDS',len(crown),'k',k)
    # restore wood materials to principled
    for ma in sm.materials:
        nt=ma.node_tree; nt.links.new([x for x in nt.nodes if x.type=='BSDF_PRINCIPLED'][0].outputs[0],[x for x in nt.nodes if x.type=='OUTPUT_MATERIAL'][0].inputs[0])
    bpy.data.objects.remove(so)
    for x in(o,lo): x.scale=(k,k,k)
    return [o,lo]
def pick(m,pred,n,s=1):
    out=[]
    for o in load(m):
        if pred(o.name): dec(o,360 if 'wheel' in o.name or 'handle' in o.name else n); o.scale=[s*x for x in o.scale]; out.append(o)
    return out
J={
 'tree_a':lambda:tree('island_tree_01','tree_a',420,.95,.42,1400,7.2),
 'tree_b':lambda:tree('tree_small_02','tree_b',420,.8,.42,1200,8.4),
 'shrub':lambda:pick('shrub_02',lambda n:n[-1] in 'bd',800),
 'grass':lambda:pick('grass_medium_01',lambda n:any(k in n for k in('tall_a','tall_b','tall_c','small_b','tiny_a')),330),
 'sofa':lambda:pick('sofa_02',lambda n:1,9999),
 'lamp':lambda:pick('street_lamp_01',lambda n:1,1700),
 'hydrant':lambda:pick('fire_hydrant',lambda n:'aged' not in n and 'chain' not in n and 'cap' not in n,1500),
 'trash':lambda:pick('metal_trash_can',lambda n:'rust' not in n,1000),
 'bag':lambda:pick('trashbag',lambda n:1,1800),
 'box':lambda:pick('cardboard_box_01',lambda n:1,600),
 'barrier':lambda:pick('concrete_road_barrier',lambda n:1,900),
 'covered':lambda:pick('covered_car',lambda n:1,2400 ),
 'planter':lambda:pick('planter_box_01',lambda n:1,1500),
 'chair':lambda:pick('plastic_monobloc_chair_01',lambda n:1,1400),
 'wetsign':lambda:pick('WetFloorSign_01',lambda n:1,900),
 'tea':lambda:pick('tea_set_01',lambda n:1,900),
}
objs=J[name](); objs=[o for o in objs if o]
for o in objs:
    if name in('hydrant','trash','covered','bag','box') : pass
px={'tree_a':1024,'tree_b':1024,'covered':1024,'sofa':1024}.get(name,512)
for im in bpy.data.images:
    if im.size[0]>px: im.scale(px,px)
bpy.ops.object.select_all(action='DESELECT')
for o in objs: o.select_set(True)
print('OUT',name,[(o.name,len(o.data.polygons),[round(x,2) for x in o.dimensions],[round(x,2) for x in o.location]) for o in objs])
bpy.ops.export_scene.gltf(filepath=R+f'grandma/public/assets/{name}.glb',use_selection=True,export_yup=True,export_apply=True,export_image_format='WEBP',export_image_quality=80)
