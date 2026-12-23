import json,urllib.request,os,sys
from concurrent.futures import ThreadPoolExecutor
R='/tmp/claude-0/s/509944601991/scratchpad/ph/'
def api(a): 
    r=urllib.request.Request('https://api.polyhaven.com/files/'+a,headers={'User-Agent':'asset-fetch'}); return json.load(urllib.request.urlopen(r,timeout=30))
def dl(u,p):
    os.makedirs(os.path.dirname(p),exist_ok=True)
    if not os.path.exists(p): 
        r=urllib.request.Request(u,headers={'User-Agent':'asset-fetch'}); open(p,'wb').write(urllib.request.urlopen(r,timeout=60).read())
def model(a):
    f=api(a)['gltf']; g=f.get('1k') or f['2k']; g=g['gltf']; dl(g['url'],R+f'models/{a}/{a}.gltf')
    for k,v in g['include'].items(): dl(v['url'],R+f'models/{a}/{k}')
    return a
def tex(a):
    f=api(a)
    for m in ('Diffuse','nor_gl','arm'):
        if m in f: dl(f[m]['1k']['jpg']['url'],R+f'tex/{a}_{m}.jpg')
    return a
def hdri(a):
    f=api(a); dl(f['hdri']['2k']['hdr']['url'],R+f'hdri/{a}.hdr'); return a
jobs=[(model,x) for x in 'sofa_02 sofa_03 Sofa_01 painted_wooden_sofa street_lamp_01 street_lamp_02 fire_hydrant metal_trash_can modular_electricity_poles trashbag cardboard_box_01 planter_box_01 potted_plant_02 tea_set_01 painted_wooden_bench plastic_monobloc_chair_01 WetFloorSign_01 concrete_road_barrier jacaranda_tree island_tree_01 tree_small_02 shrub_01 shrub_02 shrub_04 grass_medium_01 grass_bermuda_01 old_tyre covered_car'.split()]
jobs+=[(tex,x) for x in 'asphalt_02 worn_asphalt clean_asphalt concrete_pavement_02 leafy_grass grass_path_2 weathered_plank_siding painted_plaster_wall white_plaster_02 yellow_plaster clay_roof_tiles_02 roof_slates_02 red_slate_roof_tiles_01 grey_roof_01 oak_wood_planks brick_4 gravel_floor'.split()]
jobs+=[(hdri,x) for x in 'kloofendal_48d_partly_cloudy_puresky belfast_sunset_puresky citrus_orchard_road_puresky industrial_sunset_puresky'.split()]
def run(j):
    try: j[0](j[1]); return None
    except Exception as e: return j[1]+': '+repr(e)[:90]
with ThreadPoolExecutor(12) as p: print([x for x in p.map(run,jobs) if x])
