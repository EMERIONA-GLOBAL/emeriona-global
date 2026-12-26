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
if (!supplied || !fs.existsSync(supplied)) throw new Error("Extracted market asset directory is missing.");
const source = fs.existsSync(path.join(supplied, "emeriona-market-assets"))
  ? path.join(supplied, "emeriona-market-assets") : supplied;
const names = ["businesses","digital","experts","offers","opportunities","partners","platforms","products","services","solutions"];
const imageDir = fs.existsSync(path.join(source,"images")) ? path.join(source,"images") : source;
const modelDir = path.join(source,"models");
const targetImages = path.join(root,"apps/web/assets/market-library/images");
const targetModels = path.join(root,"apps/web/assets/market-library/models");
const referenceDir = path.join(root,"apps/web/assets/market-library/references");
fs.mkdirSync(targetImages,{recursive:true});
fs.mkdirSync(targetModels,{recursive:true});
fs.mkdirSync(referenceDir,{recursive:true});
const manifest = {schemaVersion:1,source:"approved EMERIONA Market Center asset package",images:[],models:[],references:[]};
for (const name of names) {
  const src = path.join(imageDir,name+".webp");
  if (!fs.existsSync(src)) throw new Error("Missing approved world image: "+src);
  const bytes = fs.readFileSync(src);
  if (bytes.subarray(0,4).toString()!=="RIFF" || bytes.subarray(8,12).toString()!=="WEBP") throw new Error("Invalid WebP signature: "+src);
  const meta = await sharp(src).metadata();
  if (!meta.width || !meta.height || meta.width < 256 || meta.height < 256) throw new Error("Invalid/small image dimensions: "+src);
  const dest = path.join(targetImages,name+".webp");
  fs.copyFileSync(src,dest);
  manifest.images.push({name:name+".webp",path:path.relative(root,dest),width:meta.width,height:meta.height,bytes:bytes.length,sha256:crypto.createHash("sha256").update(bytes).digest("hex")});
}
{
  const name="world-hub";
  const src=path.join(imageDir,name+".webp");
  if (!fs.existsSync(src)) throw new Error("Missing world-hub.webp");
  const bytes=fs.readFileSync(src), meta=await sharp(src).metadata();
  const dest=path.join(targetImages,name+".webp"); fs.copyFileSync(src,dest);
  manifest.images.push({name:name+".webp",path:path.relative(root,dest),width:meta.width,height:meta.height,bytes:bytes.length,sha256:crypto.createHash("sha256").update(bytes).digest("hex")});
}
for (const name of [...names,"world-hub"]) {
  const src = path.join(modelDir,name+".glb");
  if (!fs.existsSync(src)) throw new Error("Missing GLB model: "+src);
  const bytes = fs.readFileSync(src);
  if (bytes.toString("ascii",0,4)!=="glTF" || bytes.readUInt32LE(4)!==2 || bytes.readUInt32LE(8)!==bytes.length) throw new Error("Invalid GLB container: "+src);
  const jsonLength=bytes.readUInt32LE(12), jsonType=bytes.toString("ascii",16,20);
  if (jsonType!=="JSON" || jsonLength<2 || 20+jsonLength>bytes.length) throw new Error("Invalid GLB JSON chunk: "+src);
  const doc=JSON.parse(bytes.toString("utf8",20,20+jsonLength).replace(/[\u0000\u0020]+$/g,""));
  if (!Array.isArray(doc.meshes) || !doc.meshes.length) throw new Error("GLB has no mesh geometry: "+src);
  const dest=path.join(targetModels,name+".glb"); fs.copyFileSync(src,dest);
  manifest.models.push({name:name+".glb",path:path.relative(root,dest),bytes:bytes.length,meshes:doc.meshes.length,primitives:doc.meshes.reduce((n,m)=>n+(m.primitives?.length||0),0),materials:doc.materials?.length||0,embeddedImages:doc.images?.length||0,animations:doc.animations?.length||0,sha256:crypto.createHash("sha256").update(bytes).digest("hex"),visualReview:"not certified by structural validation"});
}
const refs=[["market-center-homepage-reference.webp","homepage-reference.webp"],["market-center-category-source-reference.webp","category-source-reference.webp"],["market-center-hero-panorama.webp","hero-panorama.webp"]];
for(const [srcName,destName] of refs){
 const src=path.join(source,srcName); if(!fs.existsSync(src)) throw new Error("Missing reference image: "+srcName);
 const bytes=fs.readFileSync(src),meta=await sharp(src).metadata(),dest=path.join(referenceDir,destName);
 fs.copyFileSync(src,dest);
 manifest.references.push({name:destName,path:path.relative(root,dest),width:meta.width,height:meta.height,bytes:bytes.length,sha256:crypto.createHash("sha256").update(bytes).digest("hex")});
}
fs.writeFileSync(path.join(root,"apps/web/assets/market-library/asset-manifest.json"),JSON.stringify(manifest,null,2)+"\n");
console.log(JSON.stringify({images:manifest.images.length,models:manifest.models.length,references:manifest.references.length,legacySvgCleanup:"deferred until replacement paths are wired and verified"},null,2));
