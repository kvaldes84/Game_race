// Weather presets and recycled instanced rain for Three.js r187.
import * as THREE from "three/webgpu";

export const RAIN_GRIP_MULTIPLIER = 0.85;

const PRESETS = {
  sunny: { ssr:0.20, fog:0xb7c7c9, density:0.00010, sun:2.7, sunColor:0xfff0d8, sunDir:[-0.48,0.78,0.42], ambient:0.8, ambientColor:0xdcecff, groundColor:0x526044, bloom:0, stars:0, skyCover:0, env:1.0, exposure:1.0, sky:0x91b4cb, head:false, rain:0, grip:1.0, shadows:true },
  foggy: { ssr:0.025, fog:0x9eafb3, density:0.0020, sun:0.48, sunColor:0xc5d0d4, sunDir:[-0.35,0.62,0.70], ambient:0.48, ambientColor:0xc5d0d4, groundColor:0x59636a, bloom:0.12, stars:0, skyCover:1, env:0.42, exposure:1.08, sky:0x9eafb3, head:true, rain:0, grip:1.0, shadows:false },
  rainy: { ssr:0.92, fog:0x737e84, density:0.00072, sun:0.62, sunColor:0x9ca8ae, sunDir:[-0.22,0.94,0.28], ambient:0.4, ambientColor:0x9ca8ae, groundColor:0x414b53, bloom:0.06, stars:0, skyCover:1, env:0.5, exposure:0.88, sky:0x626e76, head:true, rain:1, grip:RAIN_GRIP_MULTIPLIER, shadows:false },
  night: { ssr:0.56, fog:0x07101e, density:0.00022, sun:0.10, sunColor:0x9cb9ed, sunDir:[-0.3,0.9,0.2], ambient:0.12, ambientColor:0x7894cf, groundColor:0x111a35, bloom:0.22, stars:1, skyCover:1, env:0.12, exposure:1.35, sky:0x030817, head:true, rain:0, grip:1.0, shadows:false }
};

export class WeatherManager {
  constructor({scene,renderer,sunlight,ambient,hdrTexture,roadMaterial,headlights,bloomUniform,ssrUniform,lowQuality=()=>false}) {
    this.scene=scene; this.renderer=renderer; this.sunlight=sunlight; this.ambient=ambient;
    this.hdrTexture=hdrTexture; this.roadMaterial=roadMaterial; this.headlights=headlights;this.bloomUniform=bloomUniform;this.ssrUniform=ssrUniform;
    this.roadDryColor=roadMaterial?.color?.clone?.()||new THREE.Color(0xffffff);this.roadWetColor=new THREE.Color(0x777e83);
    this.lowQuality=lowQuality; this.name="sunny"; this.grip=1;
    this.current={...PRESETS.sunny}; this.from={...this.current}; this.target={...this.current};
    this.elapsed=1; this.duration=1;
    this.fog=new THREE.FogExp2(this.current.fog,this.current.density);
    scene.fog=this.fog;
    this.skyColor=new THREE.Color(this.current.sky);
    this.fogFrom=new THREE.Color(this.current.fog);this.fogTo=new THREE.Color(this.current.fog);
    this.skyFrom=new THREE.Color(this.current.sky);this.skyTo=new THREE.Color(this.current.sky);
    this.sunFrom=new THREE.Color(this.current.sunColor);this.sunTo=new THREE.Color(this.current.sunColor);
    this.ambientFrom=new THREE.Color(this.current.ambientColor);this.ambientTo=new THREE.Color(this.current.ambientColor);
    this.groundFrom=new THREE.Color(this.current.groundColor);this.groundTo=new THREE.Color(this.current.groundColor);
    this.sunDirection=new THREE.Vector3(-.48,.78,.42);this.sunDirectionFrom=this.sunDirection.clone();this.sunDirectionTarget=this.sunDirection.clone();
    scene.background=hdrTexture||this.skyColor;
    this.skyDome=new THREE.Mesh(
      new THREE.SphereGeometry(4500,32,16),
      new THREE.MeshBasicMaterial({color:this.current.sky,transparent:true,opacity:0,side:THREE.BackSide,depthWrite:false,fog:false})
    );
    this.skyDome.frustumCulled=false;this.scene.add(this.skyDome);
    this.rainCount=4000;
    const rainGeometry=new THREE.CylinderGeometry(0.006,0.006,0.42,4);
    const rainMaterial=new THREE.MeshBasicMaterial({color:0xb9d7e8,transparent:true,opacity:0.36,depthWrite:false});
    this.rain=new THREE.InstancedMesh(rainGeometry,rainMaterial,this.rainCount);
    this.rain.frustumCulled=false; this.rain.count=0; this.rainMaterial=rainMaterial; this.scene.add(this.rain);
    this.rainOffsets=Array.from({length:this.rainCount},()=>({
      x:(Math.random()-.5)*90, y:Math.random()*55+8, z:(Math.random()-.5)*90
    }));
    this.dummy=new THREE.Object3D();
    const starPositions=new Float32Array(900*3);
    for(let i=0;i<900;i++){
      const y=Math.random()*2-1,angle=Math.random()*Math.PI*2;
      const radial=Math.sqrt(1-y*y),radius=1800;
      starPositions[i*3]=Math.cos(angle)*radial*radius;
      starPositions[i*3+1]=y*radius;
      starPositions[i*3+2]=Math.sin(angle)*radial*radius;
    }
    const starGeometry=new THREE.BufferGeometry();
    starGeometry.setAttribute("position",new THREE.BufferAttribute(starPositions,3));
    const starMaterial=new THREE.PointsMaterial({color:0xdce8ff,size:3.5,sizeAttenuation:true,transparent:true,opacity:0,depthWrite:false});
    this.starField=new THREE.Points(starGeometry,starMaterial);this.starField.frustumCulled=false;this.scene.add(this.starField);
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
    this.sunFrom.copy(this.sunlight.color);this.sunTo.set(this.target.sunColor);this.ambientFrom.copy(this.ambient.color);this.ambientTo.set(this.target.ambientColor);this.groundFrom.copy(this.ambient.groundColor);this.groundTo.set(this.target.groundColor);this.sunDirectionFrom.copy(this.sunDirection);this.sunDirectionTarget.set(...this.target.sunDir).normalize();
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
    for(const k of ["density","sun","ambient","env","exposure","grip","bloom","ssr","rain","stars","skyCover"]) this.current[k]=THREE.MathUtils.lerp(this.from[k],this.target[k],t);
    this.fog.color.copy(this.fogFrom).lerp(this.fogTo,t);this.fog.density=this.current.density;
    this.skyColor.copy(this.skyFrom).lerp(this.skyTo,t);this.skyDome.material.color.copy(this.skyColor);this.skyDome.material.opacity=this.current.skyCover;this.skyDome.position.copy(camera.position);
    this.sunlight.intensity=this.current.sun;this.sunlight.color.copy(this.sunFrom).lerp(this.sunTo,t);this.sunDirection.copy(this.sunDirectionFrom).lerp(this.sunDirectionTarget,t).normalize();
    this.ambient.intensity=this.current.ambient;this.ambient.color.copy(this.ambientFrom).lerp(this.ambientTo,t);this.ambient.groundColor.copy(this.groundFrom).lerp(this.groundTo,t);
    if(this.bloomUniform)this.bloomUniform.value=this.current.bloom;
    if(this.ssrUniform)this.ssrUniform.value=this.current.ssr;
    this.starField.visible=this.current.stars>0.01;this.starField.material.opacity=.85*this.current.stars;this.starField.position.copy(camera.position);
    this.scene.environmentIntensity=this.current.env;this.renderer.toneMappingExposure=this.current.exposure;
    this.grip=this.current.grip;
    this.sunlight.position.copy(car.position).addScaledVector(this.sunDirection,250);
    this.sunlight.target.position.copy(car.position);this.sunlight.target.updateMatrixWorld();
    const headBlend=THREE.MathUtils.lerp(this.from.head?1:0,this.target.head?1:0,t);
    for(const light of this.headlights){light.intensity=1100*headBlend;light.visible=headBlend>0.01;}
    const shadowState=!!this.target.shadows;
    if(t>=0.98&&this.sunlight.castShadow!==shadowState){this.sunlight.castShadow=shadowState;this.sunlight.shadow.needsUpdate=true;}
    this.rainMaterial.opacity=.36*this.current.rain;
    if(this.current.rain>0.01){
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
    if(this.roadMaterial){this.roadMaterial.roughness=THREE.MathUtils.lerp(.88,.42,this.current.rain);this.roadMaterial.metalness=THREE.MathUtils.lerp(0,.12,this.current.rain);if(this.roadMaterial.color)this.roadMaterial.color.copy(this.roadDryColor).lerp(this.roadWetColor,this.current.rain);}
  }
}
