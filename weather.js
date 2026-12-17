// Weather presets and recycled instanced rain for Three.js r187.
import * as THREE from "three/webgpu";

const PRESETS = {
  sunny: { fog:0xb7c7c9, density:0.00010, sun:2.7, sunColor:0xfff0d8, env:1.0, exposure:1.0, sky:0x91b4cb, head:false, rain:0, grip:1.0, shadows:true },
  foggy: { fog:0x9eafb3, density:0.0020, sun:0.48, sunColor:0xc5d0d4, env:0.42, exposure:1.08, sky:0x9eafb3, head:true, rain:0, grip:1.0, shadows:false },
  rainy: { fog:0x737e84, density:0.00072, sun:0.62, sunColor:0x9ca8ae, env:0.5, exposure:0.88, sky:0x626e76, head:true, rain:1, grip:0.85, shadows:false },
  night: { fog:0x07101e, density:0.00022, sun:0.10, sunColor:0x9cb9ed, env:0.12, exposure:1.35, sky:0x030817, head:true, rain:0, grip:1.0, shadows:false }
};

export class WeatherManager {
  constructor({scene,renderer,sunlight,ambient,hdrTexture,roadMaterial,headlights,lowQuality=()=>false}) {
    this.scene=scene; this.renderer=renderer; this.sunlight=sunlight; this.ambient=ambient;
    this.hdrTexture=hdrTexture; this.roadMaterial=roadMaterial; this.headlights=headlights;
    this.lowQuality=lowQuality; this.name="sunny"; this.grip=1;
    this.current={...PRESETS.sunny}; this.from={...this.current}; this.target={...this.current};
    this.elapsed=1; this.duration=1;
    this.fog=new THREE.FogExp2(this.current.fog,this.current.density);
    scene.fog=this.fog;
    this.skyColor=new THREE.Color(this.current.sky);
    this.fogFrom=new THREE.Color(this.current.fog);this.fogTo=new THREE.Color(this.current.fog);
    this.skyFrom=new THREE.Color(this.current.sky);this.skyTo=new THREE.Color(this.current.sky);
    this.sunFrom=new THREE.Color(this.current.sunColor);this.sunTo=new THREE.Color(this.current.sunColor);
    this.sunDirection=new THREE.Vector3(-.48,.78,.42);this.sunDirectionTarget=this.sunDirection.clone();
    scene.background=this.skyColor;
    this.rainCount=4000;
    const rainGeometry=new THREE.CylinderGeometry(0.006,0.006,0.42,4);
    const rainMaterial=new THREE.MeshBasicMaterial({color:0xb9d7e8,transparent:true,opacity:0.36,depthWrite:false});
    this.rain=new THREE.InstancedMesh(rainGeometry,rainMaterial,this.rainCount);
    this.rain.frustumCulled=false; this.rain.count=0; this.scene.add(this.rain);
    this.rainOffsets=Array.from({length:this.rainCount},()=>({
      x:(Math.random()-.5)*90, y:Math.random()*55+8, z:(Math.random()-.5)*90
    }));
    this.dummy=new THREE.Object3D();
    this.headlights.forEach(light=>{light.visible=false;});
    this.applyWeather("sunny",{transition:0});
  }
  applyWeather(name,{transition=1.6}={}) {
    const key=String(name).toLowerCase();
    if(!PRESETS[key]) { console.warn("[Weather] Unknown preset:",name); return; }
    this.name=key; this.from={...this.current}; this.target={...PRESETS[key]};
    this.elapsed=0; this.duration=Math.max(0.01,transition);
    this.fogFrom.copy(this.fog.color);this.fogTo.set(this.target.fog);
    this.skyFrom.copy(this.skyColor);this.skyTo.set(this.target.sky);
    this.sunFrom.copy(this.sunlight.color);this.sunTo.set(this.target.sunColor);
    if(transition<=0){this.elapsed=this.duration;this.current={...this.target};}
  }
  setQuality(low) {
    this.rain.count=low?1500:this.rainCount;
    this.sunlight.shadow.mapSize.set(low?1024:2048,low?1024:2048);
    this.sunlight.shadow.needsUpdate=true;
  }
  update(delta,camera,car,speed=0) {
    this.elapsed=Math.min(this.duration,this.elapsed+delta);
    const t=THREE.MathUtils.smoothstep(this.elapsed/this.duration,0,1);
    for(const k of ["density","sun","env","exposure","grip"]) this.current[k]=THREE.MathUtils.lerp(this.from[k],this.target[k],t);
    this.fog.color.copy(this.fogFrom).lerp(this.fogTo,t);this.fog.density=this.current.density;
    this.skyColor.copy(this.skyFrom).lerp(this.skyTo,t);
    this.sunlight.intensity=this.current.sun;this.sunlight.color.copy(this.sunFrom).lerp(this.sunTo,t);
    this.scene.environmentIntensity=this.current.env;this.renderer.toneMappingExposure=this.current.exposure;
    this.grip=this.current.grip;
    this.sunlight.position.copy(car.position).addScaledVector(this.sunDirection,250);
    this.sunlight.target.position.copy(car.position);this.sunlight.target.updateMatrixWorld();
    for(const light of this.headlights) light.visible=!!this.target.head;
    const shadowState=!!this.target.shadows;
    if(this.sunlight.castShadow!==shadowState){this.sunlight.castShadow=shadowState;this.sunlight.shadow.needsUpdate=true;}
    if(this.target.rain>0){
      this.rain.count=this.lowQuality()?1500:4000;this.rain.visible=true;
      for(let i=0;i<this.rain.count;i++){
        const o=this.rainOffsets[i];o.y-=delta*(34+Math.min(Math.abs(speed)*.24,20));
        if(o.y < -4){o.y=48+Math.random()*12;o.x=(Math.random()-.5)*90;o.z=(Math.random()-.5)*90;}
        this.dummy.position.set(camera.position.x+o.x,camera.position.y+o.y,camera.position.z+o.z);
        this.dummy.scale.set(1,.42+Math.min(Math.abs(speed)*.008,.7),1);this.dummy.rotation.set(0,0,0);
        this.dummy.updateMatrix();this.rain.setMatrixAt(i,this.dummy.matrix);
      }
      this.rain.instanceMatrix.needsUpdate=true;
    } else this.rain.visible=false;
    if(this.roadMaterial){this.roadMaterial.roughness=this.target.rain>0?.42:.88;this.roadMaterial.metalness=this.target.rain>0?.12:0;}
  }
}
