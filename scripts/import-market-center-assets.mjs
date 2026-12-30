import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";

const root = process.cwd();
const toolsModules = process.env.MARKET_TOOLS_NODE_MODULES;
if (!toolsModules) throw new Error("MARKET_TOOLS_NODE_MODULES is required.");
const require = createRequire(path.join(toolsModules, "__market_import__.cjs"));
const sharp = require("sharp");
const supplied = process.argv[2];
if (!supplied || !fs.existsSync(supplied)) throw new Error("Extracted final Market Center package directory is missing.");

const packageRoot = path.join(supplied, "previous-model-and-world-assets", "emeriona-market-assets");
const visualRoot = path.join(supplied, "visual-assets");
const sourceModels = path.join(packageRoot, "models");
const sourceWorldImages = path.join(packageRoot, "images");
const sourceRootImages = packageRoot;
const sourcePng = path.join(visualRoot, "standalone-png");
const sourceHomepage = path.join(visualRoot, "homepage");
const sourceSheets = path.join(visualRoot, "reference-sheets");
const packageManifestPath = path.join(supplied, "PACKAGE-MANIFEST.json");
if (!fs.existsSync(sourceModels) || !fs.existsSync(sourceWorldImages) || !fs.existsSync(sourcePng) || !fs.existsSync(packageManifestPath)) {
  throw new Error("The uploaded file is not the consolidated final package containing the original GLB, 25 WebP and 27 PNG assets.");
}
const packageManifest = JSON.parse(fs.readFileSync(packageManifestPath, "utf8"));
if (packageManifest.verification?.glb_count !== 11 || packageManifest.verification?.glb_all_passed !== true) {
  throw new Error("Source package manifest does not certify all eleven original GLB containers.");
}
const names = ["partners","services","platforms","solutions","products","experts","businesses","offers","opportunities","digital"];
const modelNames = ["world-hub", ...names];
const targetRoot = path.join(root, "apps/web/assets/market-library");
const targetImages = path.join(targetRoot, "images");
const targetWorlds = path.join(targetImages, "worlds");
const targetThumbnails = path.join(targetImages, "world-thumbnails");
const targetSections = path.join(targetImages, "sections");
const targetReferences = path.join(targetRoot, "references");
const targetSheets = path.join(targetReferences, "sheets");
const targetModels = path.join(targetRoot, "models");
for (const dir of [targetWorlds,targetThumbnails,targetSections,targetReferences,targetSheets,targetModels]) fs.mkdirSync(dir,{recursive:true});

const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const gitBlobSha = bytes => {
  const hash = crypto.createHash("sha1");
  hash.update(Buffer.from("blob " + bytes.length + "\0","utf8"));
  hash.update(bytes);
  return hash.digest("hex");
};
const records = {models:[],webp:[],png:[]};
const copyImage = async (src,dest,format,sourceName) => {
  if (!fs.existsSync(src)) throw new Error("Missing approved image asset: " + src);
  const bytes = fs.readFileSync(src);
  if (format === "webp" && (bytes.toString("ascii",0,4)!=="RIFF" || bytes.toString("ascii",8,12)!=="WEBP")) throw new Error("Invalid WebP signature: " + src);
  if (format === "png" && bytes.subarray(0,8).toString("hex")!=="89504e470d0a1a0a") throw new Error("Invalid PNG signature: " + src);
  const meta = await sharp(src).metadata();
  if (!meta.width || !meta.height || meta.width < 200 || meta.height < 100) throw new Error("Image dimensions are invalid or too small: " + src);
  fs.copyFileSync(src,dest);
  const record = {
    name:path.basename(dest),path:path.relative(root,dest).split(path.sep).join("/"),
    bytes:bytes.length,sha256:sha256(bytes),gitBlobSha:gitBlobSha(bytes),
    width:meta.width,height:meta.height,source:sourceName
  };
  records[format].push(record);
  return record;
};

for (const name of modelNames) {
  const src = path.join(sourceModels,name+".glb");
  if (!fs.existsSync(src)) throw new Error("Missing original GLB model: " + src);
  const bytes = fs.readFileSync(src);
  if (bytes.toString("ascii",0,4)!=="glTF" || bytes.readUInt32LE(4)!==2 || bytes.readUInt32LE(8)!==bytes.length) throw new Error("Invalid GLB binary header or length: " + src);
  const jsonLength = bytes.readUInt32LE(12);
  if (bytes.toString("ascii",16,20)!=="JSON" || jsonLength < 2 || 20+jsonLength > bytes.length) throw new Error("Invalid GLB JSON chunk: " + src);
  const doc = JSON.parse(bytes.toString("utf8",20,20+jsonLength).replace(/[\u0000\u0020]+$/g,""));
  const meshCount = Array.isArray(doc.meshes) ? doc.meshes.length : 0;
  const nodeMeshCount = Array.isArray(doc.nodes) ? doc.nodes.filter(node => Number.isInteger(node.mesh)).length : 0;
  if (meshCount < 17 || nodeMeshCount < 17 || !Array.isArray(doc.materials) || doc.materials.length < 3) {
    throw new Error(name + ".glb is not the approved detailed original model (meshes=" + meshCount + ", mesh-nodes=" + nodeMeshCount + ").");
  }
  const expected = packageManifest.verification.glb_files.find(item => item.file.endsWith("/"+name+".glb"));
  if (!expected || expected.bytes !== bytes.length || expected.valid_glb_header_and_length !== true) {
    throw new Error("GLB source does not match the consolidated package manifest: " + name);
  }
  const dest = path.join(targetModels,name+".glb");
  fs.copyFileSync(src,dest);
  records.models.push({
    name:name+".glb",path:path.relative(root,dest).split(path.sep).join("/"),
    bytes:bytes.length,sha256:sha256(bytes),gitBlobSha:gitBlobSha(bytes),
    meshes:meshCount,meshNodes:nodeMeshCount,materials:doc.materials.length,
    source:"previous-model-and-world-assets/emeriona-market-assets/models/"+name+".glb"
  });
}

const rootWebpNames = fs.readdirSync(sourceRootImages).filter(name => name.toLowerCase().endsWith(".webp"));
if (rootWebpNames.length !== 14) throw new Error("Expected 14 root WebP files in the approved source package; found " + rootWebpNames.length);
for (const name of rootWebpNames) {
  const src = path.join(sourceRootImages,name);
  let dest;
  if (name === "market-center-hero-panorama.webp") dest = path.join(targetImages,"hero-panorama.webp");
  else if (name === "market-center-homepage-reference.webp") dest = path.join(targetReferences,name);
  else if (name === "market-center-category-source-reference.webp") dest = path.join(targetReferences,name);
  else dest = path.join(targetThumbnails,name);
  await copyImage(src,dest,"webp","previous-model-and-world-assets/emeriona-market-assets/"+name);
}
const worldWebpNames = fs.readdirSync(sourceWorldImages).filter(name => name.toLowerCase().endsWith(".webp"));
if (worldWebpNames.length !== 11) throw new Error("Expected 11 world WebP files in the approved source package; found " + worldWebpNames.length);
for (const name of worldWebpNames) {
  const src = path.join(sourceWorldImages,name);
  const dest = name === "world-hub.webp"
    ? path.join(targetReferences,"world-hub-source.webp")
    : path.join(targetWorlds,name);
  await copyImage(src,dest,"webp","previous-model-and-world-assets/emeriona-market-assets/images/"+name);
}

const pngGroups = [
  {dir:sourcePng,target:targetSections,sourcePrefix:"visual-assets/standalone-png/",rename:name=>name.replace(/_/g,"-")},
  {dir:sourceHomepage,target:targetReferences,sourcePrefix:"visual-assets/homepage/",rename:name=>name},
  {dir:sourceSheets,target:targetReferences,sourcePrefix:"visual-assets/reference-sheets/",rename:name=>name}
];
for (const group of pngGroups) {
  const files = fs.readdirSync(group.dir).filter(name => name.toLowerCase().endsWith(".png"));
  for (const name of files) {
    const dest = path.join(group.target,group.rename(name));
    await copyImage(path.join(group.dir,name),dest,"png",group.sourcePrefix+name);
  }
}
if (records.models.length !== 11 || records.webp.length !== 25 || records.png.length !== 27) {
  throw new Error("Approved package inventory mismatch: " + JSON.stringify({models:records.models.length,webp:records.webp.length,png:records.png.length}));
}

const manifestPath = path.join(targetRoot,"asset-manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath,"utf8"));
const byName = new Map(records.models.map(item => [path.basename(item.name,".glb"),item]));
for (const world of manifest.worlds || []) {
  const model = byName.get(world.world);
  if (!model) throw new Error("Existing world manifest entry has no approved GLB: " + world.world);
  world.glb = model.path;
  world.glbBytes = model.bytes;
  world.glbSha256 = model.sha256;
  world.glbMeshCount = model.meshes;
  const worldImage = records.webp.find(item => item.path === world.image);
  if (!worldImage) throw new Error("Approved world image is missing from the source package: " + world.image);
  world.sourceSha = worldImage.gitBlobSha;
  world.bytes = worldImage.bytes;
  delete world.gltf;
}
const hub = byName.get("world-hub");
manifest.hero = manifest.hero || {};
manifest.hero.image = "apps/web/assets/market-library/images/hero-panorama.webp";
manifest.hero.worldModel = hub.path;
manifest.hero.worldModelBytes = hub.bytes;
manifest.hero.worldModelSha256 = hub.sha256;
manifest.hero.worldModelMeshCount = hub.meshes;
delete manifest.hero.worldModelGltf;

const imageByPath = new Map([...records.webp,...records.png].map(item => [item.path,item]));
for (const section of manifest.sections || []) {
  const item = imageByPath.get(section.file);
  if (!item) throw new Error("Section asset missing from approved package import: " + section.file);
  section.sourceSha = item.gitBlobSha;
  section.bytes = item.bytes;
}
for (const reference of manifest.references || []) {
  const item = imageByPath.get(reference.file);
  if (!item) throw new Error("Reference asset missing from approved package import: " + reference.file);
  reference.sourceSha = item.gitBlobSha;
  reference.bytes = item.bytes;
}
const heroImage = imageByPath.get(manifest.hero.image);
if (!heroImage) throw new Error("Approved hero panorama was not imported.");
manifest.hero.sourceSha = heroImage.gitBlobSha;
manifest.hero.bytes = heroImage.bytes;
manifest.approvedPackage = {
  name:"EMERIONA_GLOBAL_MARKET_CENTER_FINAL_COMPLETE_PACKAGE.zip",
  provenance:"Consolidated source package containing the original 11 GLB, 25 WebP and 27 PNG assets.",
  counts:{glb:records.models.length,webp:records.webp.length,png:records.png.length},
  models:records.models,webp:records.webp,png:records.png,
  generatedModelsAllowed:false
};
manifest.policy = "Only source-package GLB binaries and their checksummed independent image assets are approved. Procedurally generated replacements are prohibited. Separate legacy GLTF sidecars are not source-package originals and are not loaded by the Market Center runtime.";
fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2)+"\n");
console.log(JSON.stringify({imported:{glb:records.models.length,webp:records.webp.length,png:records.png.length},modelMeshCounts:records.models.map(item=>({name:item.name,meshes:item.meshes,meshNodes:item.meshNodes,bytes:item.bytes})),manifest:manifestPath},null,2));
