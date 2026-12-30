# DISABLED: Never overwrite approved Market Center source GLB files with procedural geometry.\nraise SystemExit("Procedural Market Center GLB generation is disabled; import the approved original models.")\n\nimport os, math
import numpy as np
import trimesh
from trimesh.visual.material import PBRMaterial

ROOT="apps/web/assets/market-library"
MODELS=os.path.join(ROOT,"models")
IMAGES=os.path.join(ROOT,"images")
os.makedirs(MODELS,exist_ok=True); os.makedirs(IMAGES,exist_ok=True)
C={"navy":[7,24,58,255],"blue":[12,104,196,255],"cyan":[35,205,232,255],"gold":[242,190,55,255],"silver":[184,204,220,255],"white":[235,243,250,255],"dark":[18,29,47,255],"green":[48,174,123,255],"red":[205,66,76,255]}
def add(s,g,n,c):
 g.visual.material=PBRMaterial(name=n,baseColorFactor=c,metallicFactor=.35,roughnessFactor=.32,doubleSided=True)
 s.add_geometry(g,node_name=n,geom_name=n)
def box(s,n,e,p,c):
 g=trimesh.creation.box(extents=e);g.apply_translation(p);add(s,g,n,c)
def cyl(s,n,r,h,p,c,axis=(0,0,1)):
 g=trimesh.creation.cylinder(radius=r,height=h,sections=32)
 g.apply_transform(trimesh.geometry.align_vectors([0,0,1],axis));g.apply_translation(p);add(s,g,n,c)
def ball(s,n,r,p,c):
 g=trimesh.creation.icosphere(subdivisions=2,radius=r);g.apply_translation(p);add(s,g,n,c)
def ring(s,n,r,t,p,c):
 g=trimesh.creation.torus(major_radius=r,minor_radius=t,major_sections=48,minor_sections=10);g.apply_translation(p);add(s,g,n,c)
def build(name):
 s=trimesh.Scene()
 cyl(s,"pedestal_core",1.65,.16,(0,0,.08),C["navy"]);ring(s,"pedestal_gold_trim",1.62,.04,(0,0,.18),C["gold"]);ring(s,"pedestal_cyan_light",1.48,.018,(0,0,.20),C["cyan"])
 if name=="world-hub":
  ball(s,"world_globe",.82,(0,0,1.45),C["blue"]);ring(s,"gold_orbit",1.04,.035,(0,0,1.45),C["gold"]);ring(s,"cyan_orbit",.91,.025,(0,0,1.45),C["cyan"])
  for i in range(12):
   a=i*math.pi/6;x=1.18*math.cos(a);y=1.18*math.sin(a);h=.25+(i%4)*.16
   box(s,f"skyline_tower_{i}",(.14,.14,h),(x,y,.30+h/2),C["gold"] if i%3==0 else C["silver"])
  for i in range(6): ball(s,f"network_node_{i}",.075,(.98*math.cos(i*math.pi/3),.98*math.sin(i*math.pi/3),1.48),C["cyan"])
 elif name=="products":
  box(s,"laptop_base",(1.05,.68,.07),(-.45,-.05,.48),C["silver"]);box(s,"laptop_screen",(1.04,.07,.78),(-.45,.24,.88),C["dark"]);box(s,"laptop_display",(.94,.025,.66),(-.45,.19,.88),C["blue"])
  box(s,"premium_box",(.5,.48,.78),(.75,.22,.72),C["blue"]);box(s,"gold_package_ribbon",(.53,.035,.8),(.75,-.04,.72),C["gold"])
  cyl(s,"smartwatch_case",.21,.1,(.72,-.55,.48),C["gold"]);box(s,"smartwatch_strap",(.12,.13,.45),(.72,-.55,.25),C["dark"])
  for i in range(2): ball(s,f"wireless_earbud_{i}",.085,(.15+i*.2,-.65,.5),C["white"])
 elif name=="services":
  ring(s,"service_gear_outer",.55,.09,(0,0,1.05),C["silver"])
  cyl(s,"gear_hub",.25,.2,(0,0,1.05),C["gold"])
  for i in range(10):
   a=i*math.pi/5;box(s,f"gear_tooth_{i}",(.18,.18,.18),(.59*math.cos(a),.59*math.sin(a),1.05),C["silver"])
  box(s,"support_console",(.42,.3,.6),(-.88,.15,.64),C["blue"]);box(s,"console_screen",(.34,.025,.32),(-.88,-.02,.72),C["cyan"])
  ring(s,"headset_band",.28,.055,(.78,.1,1.15),C["dark"])
  for x in [.52,1.04]: ball(s,"headset_cup_"+str(x),.14,(x,.1,1.12),C["silver"])
  cyl(s,"service_wrench_handle",.07,.62,(-.48,-.5,.6),C["gold"],(1,0,0));box(s,"wrench_jaw",(.25,.1,.14),(-.14,-.5,.6),C["silver"])
 elif name=="platforms":
  for i,(x,h) in enumerate([(-.7,.68),(0,.92),(.7,.62)]):
   box(s,f"device_{i}",(.48,.34,h),(x,0,.45+h/2),C["dark"]);box(s,f"device_screen_{i}",(.42,.025,h*.82),(x,-.18,.45+h/2),C["blue"])
  ball(s,"cloud_service",.31,(0,.55,1.7),C["white"])
  for i in range(5): ball(s,f"cloud_node_{i}",.11,(-.32+i*.16,.55,1.76+(i%2)*.12),C["cyan"])
  for i in range(4): box(s,f"server_rack_{i}",(.24,.32,.62),(1.15,.25,.5+i*.04),C["silver"])
 elif name=="solutions":
  ball(s,"innovation_bulb_glass",.4,(0,0,1.35),C["gold"]);cyl(s,"bulb_neck",.2,.34,(0,0,.92),C["silver"])
  for i in range(8):
   a=i*math.pi/4;box(s,f"light_ray_{i}",(.15,.05,.05),(.58*math.cos(a),.58*math.sin(a),1.35),C["cyan"])
  box(s,"robot_arm_base",(.45,.42,.22),(-.85,.12,.42),C["dark"]);cyl(s,"robot_arm_lower",.09,.58,(-.85,.12,.82),C["silver"])
  ball(s,"robot_joint",.14,(-.85,.12,1.13),C["gold"]);cyl(s,"robot_arm_upper",.075,.5,(-.55,.12,1.35),C["silver"],(1,0,1))
 elif name=="digital":
  box(s,"vr_headset_shell",(.98,.4,.56),(0,0,1.0),C["dark"]);box(s,"vr_glass",(.8,.035,.38),(0,-.22,1.0),C["blue"])
  for x in [-.28,.28]: ball(s,"vr_lens_"+str(x),.13,(x,-.25,1.0),C["cyan"])
  ring(s,"vr_headband",.48,.05,(0,.15,1.0),C["silver"])
  box(s,"smartphone",(.3,.15,.58),(.95,.08,.72),C["silver"]);box(s,"phone_screen",(.25,.025,.48),(.95,-.01,.72),C["blue"])
  for i in range(4): ball(s,f"digital_node_{i}",.075,(-.9+i*.2,.4,1.5+(i%2)*.15),C["cyan"])
 elif name=="experts":
  for i,x in enumerate([-.72,0,.72]):
   cyl(s,f"expert_{i}_torso",.22,.62,(x,0,.73),C["blue"]);cyl(s,f"expert_{i}_neck",.07,.15,(x,0,1.12),C["gold"]);ball(s,f"expert_{i}_head",.22,(x,0,1.36),C["silver"])
   box(s,f"expert_{i}_laptop",(.34,.16,.25),(x,-.35,.48),C["dark"])
  ring(s,"expert_network_ring",1.0,.02,(0,.3,1.5),C["cyan"])
 elif name=="businesses":
  for i,(x,h,w) in enumerate([(-.85,1.5,.48),(-.2,2.2,.55),(.5,1.8,.5),(1.05,1.2,.38)]):
   box(s,f"office_tower_{i}",(w,.45,h),(x,0,.3+h/2),C["blue"] if i%2==0 else C["silver"])
   for j,z in enumerate(np.arange(.5,h+.2,.28)):
    for k,xx in enumerate([-.12,.12]): box(s,f"window_{i}_{j}_{k}",(.07,.025,.11),(x+xx,-.24,.3+z),C["cyan"] if j%2==0 else C["gold"])
  for i,x in enumerate([-1.25,1.3]): cyl(s,f"tree_trunk_{i}",.05,.38,(x,-.28,.48),C["dark"]);ball(s,f"tree_crown_{i}",.22,(x,-.28,.78),C["green"])
 elif name=="partners":
  for i,x in enumerate([-.65,.65]):
   box(s,f"business_sleeve_{i}",(.82,.35,.4),(x,0,.82),C["blue"] if i==0 else C["dark"])
   box(s,f"shirt_cuff_{i}",(.18,.4,.43),(x*.38,-.02,.83),C["gold"])
   ball(s,f"hand_palm_{i}",.22,(x*.15,-.06,1.02),[C["white"],C["silver"]][i])
  box(s,"handshake_join",(.5,.24,.18),(0,-.05,1.04),C["white"])
  for i in range(3): cyl(s,f"hand_finger_{i}",.045,.36,(0,-.18,1.0+i*.06),C["white"],(1,0,0))
  ball(s,"partnership_globe",.3,(0,.55,1.5),C["blue"]);ring(s,"partnership_orbit",.46,.025,(0,.55,1.5),C["gold"])
 elif name=="offers":
  box(s,"gift_body",(1,.84,.75),(0,0,.72),C["blue"]);box(s,"gift_lid",(1.1,.94,.16),(0,0,1.17),C["gold"])
  box(s,"gift_front_ribbon",(.14,.03,.78),(0,-.44,.75),C["gold"]);box(s,"gift_top_ribbon",(.14,.96,.025),(0,0,1.27),C["gold"])
  ring(s,"gift_bow_left",.18,.05,(-.2,0,1.44),C["gold"]);ring(s,"gift_bow_right",.18,.05,(.2,0,1.44),C["gold"])
  for i,x in enumerate([-.9,.9]): box(s,f"discount_tag_{i}",(.28,.05,.38),(x,-.2,.82),C["red"])
 elif name=="opportunities":
  for i,h in enumerate([.28,.46,.68,.9,1.15,1.42]): box(s,f"growth_bar_{i}",(.23,.3,h),(-1+i*.38,.05,.28+h/2),C["gold"] if i%2 else C["blue"])
  cyl(s,"growth_arrow_shaft",.055,1.65,(.08,.05,1.45),C["gold"],(.65,0,.75))
  ball(s,"growth_arrow_head",.18,(.78,.05,2.0),C["gold"])
  cyl(s,"seedling_stem",.035,.42,(-1.2,.5,.6),C["green"]);ball(s,"seedling_leaf_left",.14,(-1.34,.5,.84),C["green"]);ball(s,"seedling_leaf_right",.14,(-1.06,.5,.9),C["green"])
 for i in range(4): ball(s,f"accent_node_{i}",.045,(1.25*math.cos(i*math.pi/2),1.25*math.sin(i*math.pi/2),.35),C["cyan"])
 return s

# Standalone SVG card art, independent from the 3D files.
themes={
"world-hub":("WORLD HUB","globe","A connected global trade district"),
"products":("PRODUCTS","cart","Curated physical goods and collections"),
"services":("SERVICES","gear","Professional and operational services"),
"platforms":("PLATFORMS","devices","Connected software platforms"),
"solutions":("SOLUTIONS","bulb","Integrated technology and expertise"),
"digital":("DIGITAL","vr","Digital tools and experiences"),
"experts":("EXPERTS","people","Specialist knowledge and capabilities"),
"businesses":("BUSINESSES","buildings","Verified commercial organizations"),
"partners":("PARTNERS","hands","Trusted collaboration network"),
"offers":("OFFERS","gift","Published promotions and bundles"),
"opportunities":("OPPORTUNITIES","growth","Projects and growth pathways")}
def svg_card(key,title,kind,desc):
 shapes={
 "globe":'<circle cx="300" cy="185" r="86" fill="#0b5fa9" stroke="#eebf43" stroke-width="7"/><path d="M220 185h160M300 99c-45 48-45 124 0 172M300 99c45 48 45 124 0 172" fill="none" stroke="#55d7ef" stroke-width="5"/><ellipse cx="300" cy="185" rx="125" ry="38" fill="none" stroke="#eebf43" stroke-width="5" transform="rotate(-20 300 185)"/>',
 "cart":'<path d="M190 135h28l25 115h155l25-85H235" fill="none" stroke="#eebf43" stroke-width="13" stroke-linecap="round"/><circle cx="270" cy="278" r="17" fill="#37c9e9"/><circle cx="380" cy="278" r="17" fill="#37c9e9"/><rect x="255" y="155" width="135" height="65" rx="10" fill="#1268bd" stroke="#52d8ed" stroke-width="5"/><path d="M275 155v65m35-65v65m35-65v65" stroke="#eebf43" stroke-width="4"/>',
 "gear":'<circle cx="300" cy="185" r="78" fill="#1268bd" stroke="#eebf43" stroke-width="12"/><circle cx="300" cy="185" r="30" fill="#081d40" stroke="#55d7ef" stroke-width="8"/><path d="M300 75v-25m0 245v-25M190 185h-25m245 0h-25M222 107l-18-18m192 192-18-18m0-156 18-18M204 299l18-18" stroke="#eebf43" stroke-width="20" stroke-linecap="round"/>',
 "devices":'<rect x="170" y="100" width="170" height="115" rx="12" fill="#0a244d" stroke="#55d7ef" stroke-width="8"/><rect x="185" y="115" width="140" height="82" fill="#1268bd"/><path d="M145 225h220l-25 18H170z" fill="#eebf43"/><rect x="370" y="145" width="65" height="115" rx="12" fill="#1268bd" stroke="#eebf43" stroke-width="6"/>',
 "bulb":'<path d="M300 85a78 78 0 0 0-48 140c18 15 22 30 22 45h52c0-15 4-30 22-45A78 78 0 0 0 300 85z" fill="#eebf43" stroke="#fff0a0" stroke-width="6"/><path d="M275 275h50m-45 18h40" stroke="#55d7ef" stroke-width="12" stroke-linecap="round"/><path d="M300 40v-25m-100 65-20-18m220 18 20-18" stroke="#55d7ef" stroke-width="8"/>',
 "vr":'<rect x="175" y="135" width="250" height="105" rx="35" fill="#10294e" stroke="#eebf43" stroke-width="8"/><rect x="198" y="155" width="90" height="65" rx="20" fill="#1268bd"/><rect x="312" y="155" width="90" height="65" rx="20" fill="#1268bd"/><circle cx="243" cy="187" r="18" fill="#55d7ef"/><circle cx="357" cy="187" r="18" fill="#55d7ef"/>',
 "people":'<circle cx="225" cy="130" r="34" fill="#e7bd8e"/><circle cx="300" cy="112" r="40" fill="#e7bd8e"/><circle cx="375" cy="130" r="34" fill="#e7bd8e"/><path d="M170 250q5-75 55-75t55 75M235 260q5-105 65-105t65 105M335 250q5-75 55-75t55 75" fill="#1268bd" stroke="#eebf43" stroke-width="7"/>',
 "buildings":'<rect x="175" y="120" width="70" height="150" fill="#1268bd" stroke="#55d7ef" stroke-width="5"/><rect x="260" y="70" width="90" height="200" fill="#0b3972" stroke="#eebf43" stroke-width="5"/><rect x="365" y="145" width="70" height="125" fill="#1268bd" stroke="#55d7ef" stroke-width="5"/><path d="M190 145h40m-40 35h40m-40 35h40M280 100h50m-50 35h50m-50 35h50m-50 35h50" stroke="#eebf43" stroke-width="7"/>',
 "hands":'<path d="M165 170l80-40 70 50 65-38 65 40-70 70-65-20-55 20z" fill="#eebf43" stroke="#fff0a0" stroke-width="6"/><path d="M230 180l65 40 55-18 45 20" fill="none" stroke="#55d7ef" stroke-width="13" stroke-linecap="round"/>',
 "gift":'<rect x="210" y="145" width="180" height="125" rx="12" fill="#1268bd" stroke="#55d7ef" stroke-width="7"/><rect x="195" y="120" width="210" height="42" rx="8" fill="#eebf43"/><path d="M300 120v150m-1-150q-90-85-80 0q35 25 80 0q85-85 80 0q-35 25-80 0" fill="none" stroke="#fff0a0" stroke-width="12"/>',
 "growth":'<path d="M180 270h260" stroke="#eebf43" stroke-width="8"/><rect x="205" y="220" width="38" height="50" fill="#1268bd"/><rect x="260" y="190" width="38" height="80" fill="#55d7ef"/><rect x="315" y="155" width="38" height="115" fill="#1268bd"/><rect x="370" y="115" width="38" height="155" fill="#eebf43"/><path d="M190 210l90-45 65-20 85-75" fill="none" stroke="#eebf43" stroke-width="12"/><path d="M385 70h45v45" fill="none" stroke="#eebf43" stroke-width="12"/>'
 }
 return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 360"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#06172f"/><stop offset="1" stop-color="#0d4e88"/></linearGradient><radialGradient id="glow"><stop stop-color="#1b8bce" stop-opacity=".55"/><stop offset="1" stop-color="#071a39" stop-opacity="0"/></radialGradient></defs><rect width="600" height="360" rx="26" fill="url(#bg)"/><circle cx="300" cy="170" r="180" fill="url(#glow)"/><ellipse cx="300" cy="290" rx="190" ry="22" fill="none" stroke="#eebf43" stroke-width="3" opacity=".8"/>{shapes[kind]}<text x="34" y="45" fill="#eebf43" font-family="Arial,sans-serif" font-size="17" font-weight="700" letter-spacing="3">{title}</text><text x="34" y="330" fill="#e8f3ff" font-family="Arial,sans-serif" font-size="17">{desc}</text></svg>'''
for name in themes:
 scene=build(name); path=os.path.join(MODELS,name+".glb")
 with open(path,"wb") as f:f.write(scene.export(file_type="glb"))
 title,kind,desc=themes[name]
 with open(os.path.join(IMAGES,name+".svg"),"w") as f:f.write(svg_card(name,title,kind,desc))
 print(name,len(scene.geometry),sum(len(g.faces) for g in scene.geometry.values()),os.path.getsize(path))
