# DISABLED: Never overwrite approved Market Center source GLB files with procedural geometry.\nraise SystemExit("Procedural Market Center GLB generation is disabled; import the approved original models.")\n\nimport os, math
import numpy as np
import trimesh
from trimesh.visual.material import PBRMaterial

OUT = "apps/web/assets/market-library/models"
os.makedirs(OUT, exist_ok=True)
C = {"navy":[8,28,72,255],"blue":[18,104,220,255],"cyan":[35,210,245,255],"gold":[255,190,45,255],"glass":[65,155,220,190],"white":[220,235,255,255],"dark":[18,24,38,255],"green":[40,190,130,255],"red":[230,65,75,255]}
def material(c, metal=.3, rough=.34):
    return PBRMaterial(name="emeriona_"+str(c[0])+"_"+str(c[1]),baseColorFactor=c,metallicFactor=metal,roughnessFactor=rough,doubleSided=True)
def add(s,g,n,c):
    g.visual.material=material(c); g.metadata["name"]=n; s.add_geometry(g,node_name=n,geom_name=n)
def box(s,n,e,p,c):
    g=trimesh.creation.box(extents=e); g.apply_translation(p); add(s,g,n,c)
def cylinder(s,n,r,h,p,c,sections=24):
    g=trimesh.creation.cylinder(radius=r,height=h,sections=sections); g.apply_translation(p); add(s,g,n,c)
def sphere(s,n,r,p,c,sub=2):
    g=trimesh.creation.icosphere(subdivisions=sub,radius=r); g.apply_translation(p); add(s,g,n,c)
def torus(s,n,r,t,p,c):
    g=trimesh.creation.torus(major_radius=r,minor_radius=t,major_sections=40,minor_sections=8); g.apply_translation(p); add(s,g,n,c)
def building(s,n,x,h,w=.8):
    box(s,n+"_tower",(w,h,.8),(x,0,h/2),C["navy"])
    for z in np.arange(.3,h-.1,.34): box(s,n+"_window_"+str(round(z,2)),(w+.02,.04,.82),(x,-.42,z),C["cyan"])
    box(s,n+"_roof",(w+.12,.9,.1),(x,0,h+.05),C["gold"])
def worldhub(s):
    sphere(s,"world_earth",1.3,(0,0,1.7),[15,70,150,255],3)
    for i,a in enumerate([0,45,90,135]):
        g=trimesh.creation.torus(major_radius=1.34,minor_radius=.018,major_sections=56,minor_sections=8)
        g.apply_transform(trimesh.transformations.rotation_matrix(math.radians(a),[0,0,1])); g.apply_translation((0,0,1.7)); add(s,g,"earth_orbit_"+str(i),C["gold"] if i%2 else C["cyan"])
    for i,(x,y,z,r) in enumerate([(-.42,.3,2.55,.38),(.4,.28,2.62,.32),(.52,-.35,2.25,.36),(-.4,-.35,2.18,.29)]): sphere(s,"continent_"+str(i),r,(x,y,z),C["green"],1)
    box(s,"market_hall_base",(4.8,.32,2.8),(0,0,.2),C["dark"])
    box(s,"market_glass_facade",(2.5,1.15,.1),(0,-.62,1.65),C["glass"])
    for i,x in enumerate(np.linspace(-1.15,1.15,7)): box(s,"facade_mullion_"+str(i),(.035,1.2,.14),(x,-.7,1.65),C["gold"])
    for i,x in enumerate(np.linspace(-2.1,2.1,11)): box(s,"roof_rib_"+str(i),(.06,.2,2.7),(x,.1,3.1),C["gold"])
    box(s,"hall_roof",(4.8,.24,2.9),(0,.1,3.22),C["navy"])
    for i,(x,h) in enumerate([(-3,2.4),(-2.35,3.1),(2.35,2.7),(3,3.4)]): building(s,"city_tower_"+str(i),x,h,.65)
    # airplane, wings, engines, tail and fuselage
    body=trimesh.creation.cylinder(radius=.14,height=2.8,sections=24); body.apply_transform(trimesh.transformations.rotation_matrix(math.pi/2,[0,1,0])); body.apply_translation((0,1,2.1)); add(s,body,"aircraft_fuselage",C["white"])
    box(s,"aircraft_wing",(1.7,.12,.48),(0,1,2.12),C["blue"])
    for i,y in enumerate([.55,1.45]): cylinder(s,"aircraft_engine_"+str(i),.13,.48,(0,y,1.85),C["gold"])
    box(s,"aircraft_tail",(.48,.08,.42),(-1.12,1,2.18),C["cyan"])
    # cargo vessel and containers
    box(s,"cargo_hull",(3.8,.95,.55),(0,-2,.45),C["navy"])
    for i in range(5):
        for j in range(2): box(s,"cargo_container_"+str(i)+"_"+str(j),(.65,.4,.42),(-1.35+i*.68,-2.0+j*.42,.94),[C["red"],C["blue"],C["gold"],C["green"]][(i+j)%4])
    box(s,"cargo_bridge",(.55,.55,.75),(-1.4,-2,1.52),C["white"])
def make(name):
    s=trimesh.Scene()
    if name=="world-hub": worldhub(s)
    elif name=="businesses":
        for i,(x,h) in enumerate([(-1.05,2.2),(0,3.1),(1.05,2.55)]): building(s,"business_tower_"+str(i),x,h,.72)
        for i,x in enumerate([-1.05,0,1.05]): box(s,"business_podium_"+str(i),(.82,.9,.12),(x,0,.06),C["gold"])
    elif name=="offers":
        box(s,"offer_gift",(1.25,1,1),(0,0,.65),C["red"]); box(s,"gift_ribbon_x",(1.3,.12,1.05),(0,-.52,.65),C["gold"]); box(s,"gift_ribbon_z",(.14,1.05,1.05),(0,0,.65),C["gold"])
        for i,x in enumerate([-.68,.68]): torus(s,"discount_coin_"+str(i),.28,.07,(x,-.1,1.55),C["gold"])
        sphere(s,"offer_sparkle",.18,(0,.45,1.55),C["cyan"],1)
    elif name=="opportunities":
        for i,h in enumerate([.5,.85,1.25,1.7]): box(s,"growth_column_"+str(i),(.42,.5,h),(-.9+i*.6,0,h/2),[C["blue"],C["cyan"],C["gold"],C["green"]][i])
        cylinder(s,"growth_arrow_shaft",.09,1.4,(1.25,0,1.25),C["gold"])
        g=trimesh.creation.cone(radius=.28,height=.55,sections=16); g.apply_translation((1.25,0,2.15)); add(s,g,"growth_arrow_head",C["gold"])
    elif name=="digital":
        box(s,"digital_monitor",(2.1,.16,1.35),(0,0,1.12),C["dark"]); box(s,"digital_display",(1.9,.035,1.15),(0,-.1,1.12),C["cyan"])
        box(s,"monitor_stand",(.2,.25,.6),(0,.05,.35),C["gold"]); box(s,"monitor_foot",(.8,.45,.1),(0,0,.08),C["navy"])
        for i,c in enumerate([C["gold"],C["blue"],C["green"],C["red"]]): box(s,"app_tile_"+str(i),(.34,.12,.34),(-.65+i*.43,-.22,1.12),c)
        cylinder(s,"digital_data_orbit",.72,.025,(0,.3,1.9),C["gold"],40)
    elif name=="platforms":
        for i in range(4): box(s,"platform_layer_"+str(i),(2.7-i*.3,.22,1.55-i*.18),(0,0,.24+i*.42),[C["navy"],C["blue"],C["cyan"],C["gold"]][i])
        for i in range(5): box(s,"server_module_"+str(i),(.34,.34,.42),(-.82+i*.41,.25,1.8),C["white"])
        for i in range(3): cylinder(s,"cloud_node_"+str(i),.2,.12,(-.6+i*.6,.2,2.5),C["cyan"])
    elif name=="solutions":
        sphere(s,"solution_core",.52,(0,0,1.25),C["gold"],2)
        for i,a in enumerate(np.linspace(0,2*math.pi,8,endpoint=False)):
            x=1.05*math.cos(a); y=1.05*math.sin(a); cylinder(s,"solution_link_"+str(i),.07,.95,(x/2,y/2,1.25),C["cyan"])
            sphere(s,"solution_node_"+str(i),.17,(x,y,1.25),C["blue"],1)
        torus(s,"solution_orbit",1.32,.035,(0,0,1.25),C["gold"])
    elif name=="products":
        box(s,"camera_body",(1,.65,.58),(-1.2,0,.72),C["dark"]); cylinder(s,"camera_lens",.28,.32,(-1.2,-.42,.72),C["cyan"]); torus(s,"camera_lens_ring",.31,.045,(-1.2,-.6,.72),C["gold"])
        box(s,"phone_body",(.52,.12,1.05),(0,0,.62),C["dark"]); box(s,"phone_screen",(.46,.025,.9),(0,-.075,.62),C["blue"])
        box(s,"laptop_base",(1.2,.72,.07),(1.3,0,.22),C["white"]); box(s,"laptop_lid",(1.2,.08,.85),(1.3,.32,.68),C["navy"]); box(s,"laptop_panel",(1.08,.025,.7),(1.3,.27,.72),C["cyan"])
        torus(s,"headphone_arc",.43,.075,(1.35,-.5,1.2),C["dark"])
        for i,x in enumerate([.94,1.76]): box(s,"headphone_cup_"+str(i),(.22,.24,.36),(x,-.5,.82),C["gold"])
    elif name=="services":
        cylinder(s,"service_base",1.2,.2,(0,0,.12),C["navy"],40); sphere(s,"service_core",.46,(0,0,1.15),C["cyan"],2)
        for i,a in enumerate(np.linspace(0,2*math.pi,8,endpoint=False)):
            x=1.15*math.cos(a); y=1.15*math.sin(a); cylinder(s,"service_pillar_"+str(i),.12,1.05,(x,y,.68),C["gold"])
            sphere(s,"service_endpoint_"+str(i),.18,(x,y,1.32),C["blue"],1)
    elif name=="experts":
        for i,x in enumerate([-.85,0,.85]):
            cylinder(s,"expert_torso_"+str(i),.3,1.05,(x,0,.72),[C["blue"],C["navy"],C["gold"]][i])
            sphere(s,"expert_head_"+str(i),.23,(x,0,1.42),[ [190,145,110,255],[220,180,145,255],[170,125,95,255] ][i],2)
            box(s,"expert_badge_"+str(i),(.18,.04,.18),(x,-.29,.88),C["gold"])
            box(s,"expert_shoulder_"+str(i),(.72,.3,.22),(x,0,1.12),C["blue"])
    elif name=="partners":
        for i,x in enumerate([-.72,.72]):
            box(s,"partner_forearm_"+str(i),(1.05,.32,.32),(x,0,1.0),[C["blue"],C["gold"]][i])
            box(s,"partner_hand_"+str(i),(.42,.38,.34),(x*.32,-.04,1.03),[C["white"],C["cyan"]][i])
        sphere(s,"partner_globe",.4,(0,.25,1.85),C["cyan"],2); torus(s,"partner_ring",.55,.06,(0,.25,1.85),C["gold"])
    # consistent presentation base and metallic trim
    cylinder(s,name+"_pedestal",1.85,.16,(0,0,-.14),C["navy"],40)
    torus(s,name+"_pedestal_trim",1.8,.045,(0,0,-.035),C["gold"])
    return s
for n in ["world-hub","products","services","platforms","solutions","digital","experts","businesses","partners","offers","opportunities"]:
    sc=make(n); path=os.path.join(OUT,n+".glb"); open(path,"wb").write(sc.export(file_type="glb"))
    print(n,len(sc.geometry),sum(len(g.faces) for g in sc.geometry.values()),os.path.getsize(path))
