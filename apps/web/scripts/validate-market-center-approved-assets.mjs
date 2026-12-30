import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const manifestPath = path.resolve("assets/market-library/asset-manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath,"utf8"));
const approved = manifest.approvedPackage;
if (!approved || approved.generatedModelsAllowed !== false) throw new Error("Approved Market Center source-package manifest is missing or does not prohibit generated replacements.");
if (approved.counts?.glb !== 11 || approved.counts?.webp !== 25 || approved.counts?.png !== 27) {
  throw new Error("Approved Market Center inventory must be exactly 11 GLB, 25 WebP and 27 PNG files.");
}
const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const resolveRepoPath = value => {
  const relative = value.startsWith("apps/web/") ? value.slice("apps/web/".length) : value;
  return path.resolve(process.cwd(),relative);
};
function validateRecord(record,kind) {
  const file = resolveRepoPath(record.path);
  if (!fs.existsSync(file)) throw new Error("Missing approved " + kind + " asset: " + record.path);
  const bytes = fs.readFileSync(file);
  if (bytes.length !== record.bytes) throw new Error("Approved " + kind + " byte length mismatch: " + record.path);
  if (sha256(bytes) !== record.sha256) throw new Error("Approved " + kind + " SHA-256 mismatch: " + record.path);
  if (kind === "WebP" && (bytes.toString("ascii",0,4)!=="RIFF" || bytes.toString("ascii",8,12)!=="WEBP")) throw new Error("Invalid WebP signature: " + record.path);
  if (kind === "PNG" && bytes.subarray(0,8).toString("hex")!=="89504e470d0a1a0a") throw new Error("Invalid PNG signature: " + record.path);
  if (kind === "GLB") {
    if (bytes.toString("ascii",0,4)!=="glTF" || bytes.readUInt32LE(4)!==2 || bytes.readUInt32LE(8)!==bytes.length) throw new Error("Invalid GLB header or declared length: " + record.path);
    const jsonLength = bytes.readUInt32LE(12);
    if (bytes.toString("ascii",16,20)!=="JSON" || jsonLength < 2 || 20+jsonLength > bytes.length) throw new Error("Invalid GLB JSON chunk: " + record.path);
    const doc = JSON.parse(bytes.toString("utf8",20,20+jsonLength).replace(/[\u0000\u0020]+$/g,""));
    const meshCount = Array.isArray(doc.meshes) ? doc.meshes.length : 0;
    const nodeMeshCount = Array.isArray(doc.nodes) ? doc.nodes.filter(node => Number.isInteger(node.mesh)).length : 0;
    if (meshCount !== record.meshes || nodeMeshCount !== record.meshNodes || meshCount < 17 || nodeMeshCount < 17) {
      throw new Error("Original detailed geometry mismatch for " + record.name + ": " + meshCount + " meshes / " + nodeMeshCount + " mesh nodes.");
    }
    if (!Array.isArray(doc.materials) || doc.materials.length < 3) throw new Error("GLB materials missing: " + record.path);
  }
}
const expectedNames = ["world-hub.glb","products.glb","services.glb","platforms.glb","solutions.glb","digital.glb","experts.glb","businesses.glb","partners.glb","offers.glb","opportunities.glb"];
const actualNames = approved.models.map(item=>item.name).sort();
if (JSON.stringify(actualNames) !== JSON.stringify([...expectedNames].sort())) throw new Error("Approved model inventory does not match the eleven required worlds.");
for (const item of approved.models) validateRecord(item,"GLB");
for (const item of approved.webp) validateRecord(item,"WebP");
for (const item of approved.png) validateRecord(item,"PNG");
if (approved.models.length !== 11 || approved.webp.length !== 25 || approved.png.length !== 27) throw new Error("Approved source asset inventory is incomplete.");
console.log("PASS: all 11 original GLB, 25 WebP and 27 PNG assets match their source-package SHA-256 fingerprints.");
console.log("PASS: every original GLB contains at least 17 mesh definitions and matching mesh nodes; generated substitutes are rejected.");
