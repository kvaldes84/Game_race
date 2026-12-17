// ground-materials.js - Three.js WebGPU PBR material builders.
import * as THREE from 'three/webgpu';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { texture, uv, mix, smoothstep, normalMap, positionGeometry, normalLocal } from 'three/tsl';

function loaders(manager) {
  return { standard: new THREE.TextureLoader(manager), exr: new EXRLoader(manager) };
}
async function tryLoad(url, { srgb = false, manager = null } = {}) {
  if (!url) return null;
  try {
    const { standard, exr } = loaders(manager);
    const t = /\.exr(?:$|[?#])/i.test(url) ? await exr.loadAsync(url) : await standard.loadAsync(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    return t;
  } catch (e) {
    console.warn('Optional PBR map not loaded; continuing with material fallback:', url, e);
    return null;
  }
}
function setRepeat(map, repeat) { if (map) map.repeat.set(repeat, repeat); }

export async function buildSurfaceMaterial(files, opts = {}) {
  const { repeat = 1, displacementScale = 0.05, quality = 'high', manager = null } = opts;
  const m = new THREE.MeshStandardNodeMaterial();
  const color = await tryLoad(files.color, { srgb: true, manager });
  let normal=null,rough=null,ao=null,disp=null;
  let qualityRevision=0;
  const loadHighMaps = async () => {
    const maps = await Promise.all([
      normal || tryLoad(files.normal, { manager }),
      rough || tryLoad(files.roughness, { manager }),
      ao || tryLoad(files.ao, { manager }),
      disp || tryLoad(files.displacement, { manager })
    ]);
    [normal,rough,ao,disp] = maps;
    for (const map of [normal,rough,ao,disp]) setRepeat(map,repeat);
  };
  const setQuality = async next => {
    const revision=++qualityRevision;
    if (next === 'high') await loadHighMaps();
    else {
      for(const map of [normal,rough,ao,disp]) map?.dispose();
      normal=rough=ao=disp=null;
    }
    if(revision!==qualityRevision)return;
    m.map=color;m.normalMap=normal;m.roughnessMap=rough;
    m.roughness=rough?1:.9;m.aoMap=ao;m.displacementMap=disp;
    if(disp){m.displacementScale=displacementScale;m.displacementBias=-displacementScale*.5;}
    m.needsUpdate=true;
  };
  setRepeat(color,repeat);m.metalness=0;m.setQuality=setQuality;
  await setQuality(quality);
  return m;
}

export async function buildBlendedGroundMaterial(asphaltFiles, grassFiles, maskUrl, opts = {}) {
  const {
    asphaltRepeat=40,grassRepeat=60,maskSharpness=[.4,.6],displacementScale=.12,
    quality='high',manager=null,invertMask=false
  }=opts;
  const [aC,gC,mask]=await Promise.all([
    tryLoad(asphaltFiles.color,{srgb:true,manager}),
    tryLoad(grassFiles.color,{srgb:true,manager}),
    tryLoad(maskUrl,{manager})
  ]);
  if(!mask||!aC||!gC){
    console.warn('Blend inputs missing; falling back to asphalt only.');
    return buildSurfaceMaterial(asphaltFiles,{repeat:asphaltRepeat,quality,manager});
  }
  let aN=null,aR=null,aD=null,gN=null,gR=null,gD=null;
  const baseUV=uv(),aUV=baseUV.mul(asphaltRepeat),gUV=baseUV.mul(grassRepeat);
  const rawMask=texture(mask,baseUV).r;
  const grassMask=invertMask?rawMask.oneMinus():rawMask;
  const blendWeight=smoothstep(maskSharpness[0],maskSharpness[1],grassMask);
  const m=new THREE.MeshStandardNodeMaterial();
  m.colorNode=mix(texture(aC,aUV),texture(gC,gUV),blendWeight);
  let qualityRevision=0;
  const loadHighMaps=async()=>{
    const maps=await Promise.all([
      aN||tryLoad(asphaltFiles.normal,{manager}),
      aR||tryLoad(asphaltFiles.roughness,{manager}),
      aD||tryLoad(asphaltFiles.displacement,{manager}),
      gN||tryLoad(grassFiles.normal,{manager}),
      gR||tryLoad(grassFiles.roughness,{manager}),
      gD||tryLoad(grassFiles.displacement,{manager})
    ]);
    [aN,aR,aD,gN,gR,gD]=maps;
  };
  const setQuality=async next=>{
    const revision=++qualityRevision;
    if(next==='high')await loadHighMaps();
    else {
      for(const map of [aN,aR,aD,gN,gR,gD]) map?.dispose();
      aN=aR=aD=gN=gR=gD=null;
    }
    if(revision!==qualityRevision)return;
    m.normalNode=aN&&gN?normalMap(mix(texture(aN,aUV),texture(gN,gUV),blendWeight)):null;
    m.roughness=.9;
    m.roughnessNode=aR&&gR?mix(texture(aR,aUV).g,texture(gR,gUV).g,blendWeight):null;
    if(aD&&gD){
      const height=mix(texture(aD,aUV).r,texture(gD,gUV).r,blendWeight);
      m.positionNode=positionGeometry.add(normalLocal.mul(height.sub(.5).mul(displacementScale)));
    }else m.positionNode=null;
    m.metalness=0;m.needsUpdate=true;
  };
  m.setQuality=setQuality;
  await setQuality(quality);
  return m;
}
