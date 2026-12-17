// Procedural Web Audio engine, tyre and environment sound. No downloaded audio assets.
export const idleRpm=900; // Warm idle speed in revolutions per minute.
export const redlineRpm=7200; // Soft shift point; the synth stays below this limit.
export const gearRatios=[3.20,2.15,1.58,1.24,1.00,0.82]; // Six forward gears.
export const masterVolume=0.32; // Conservative default master level.
const FINAL_DRIVE=3.45, TYRE_ON=0.30, TYRE_OFF=0.19;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export class AudioManager {
  constructor({lowQuality=false,initialMuted=false,initialVolume=masterVolume}={}) {
    this.lowQuality=!!lowQuality;this.muted=!!initialMuted;this.volume=clamp(Number(initialVolume)||0,0,1);
    this.context=null;this.nodes=null;this.oscillators=[];this.retiringOscillators=[];this.active=false;this.unavailable=false;
    this.rpm=idleRpm;this.gear=1;this.slip=0;this.tyreActive=false;this.shiftTime=0;this.pauseToken=0;
  }
  start() {
    try {
      if(!this.context){const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error("Web Audio is unsupported.");this.context=new C();this.createGraph();}
      this.active=true;this.unavailable=false;this.pauseToken++;this.resume();this.applyMaster();return true;
    } catch(error){this.unavailable=true;this.active=false;const failedContext=this.context;this.context=null;this.nodes=null;this.oscillators.length=0;this.retiringOscillators.length=0;if(failedContext&&failedContext.state!=="closed")failedContext.close().catch(()=>{});console.warn("[Audio] Could not start procedural audio; continuing silently.",error);return false;}
  }
  createGraph() {
    const c=this.context,buffer=c.createBuffer(1,c.sampleRate*2,c.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.22;
    const compressor=c.createDynamicsCompressor();compressor.threshold.value=-12;compressor.knee.value=8;compressor.ratio.value=8;compressor.attack.value=.004;compressor.release.value=.18;
    const master=c.createGain();master.gain.value=0;compressor.connect(master);master.connect(c.destination);
    const engineFilter=c.createBiquadFilter();engineFilter.type="lowpass";engineFilter.frequency.value=900;engineFilter.Q.value=.75;
    const engineGain=c.createGain();engineGain.gain.value=0;engineFilter.connect(engineGain);engineGain.connect(compressor);
    const intakeFilter=c.createBiquadFilter();intakeFilter.type="lowpass";intakeFilter.frequency.value=1800;
    const intakeGain=c.createGain();intakeGain.gain.value=0;intakeFilter.connect(intakeGain);intakeGain.connect(compressor);
    const tyreFilter=c.createBiquadFilter();tyreFilter.type="bandpass";tyreFilter.frequency.value=1900;tyreFilter.Q.value=5.5;
    const tyreGain=c.createGain();tyreGain.gain.value=0;tyreFilter.connect(tyreGain);tyreGain.connect(compressor);
    const windFilter=c.createBiquadFilter();windFilter.type="lowpass";windFilter.frequency.value=300;
    const windGain=c.createGain();windGain.gain.value=0;windFilter.connect(windGain);windGain.connect(compressor);
    const rainFilter=c.createBiquadFilter();rainFilter.type="highpass";rainFilter.frequency.value=850;
    const rainGain=c.createGain();rainGain.gain.value=0;rainFilter.connect(rainGain);rainGain.connect(compressor);
    const noiseSource=c.createBufferSource();noiseSource.buffer=buffer;noiseSource.loop=true;
    noiseSource.connect(intakeFilter);noiseSource.connect(tyreFilter);noiseSource.connect(windFilter);noiseSource.connect(rainFilter);noiseSource.start();
    const squealOsc=c.createOscillator();squealOsc.type="sine";squealOsc.frequency.value=1250;
    const squealToneGain=c.createGain();squealToneGain.gain.value=0;squealOsc.connect(squealToneGain);squealToneGain.connect(compressor);squealOsc.start();
    this.nodes={compressor,master,engineFilter,engineGain,intakeFilter,intakeGain,tyreFilter,tyreGain,windFilter,windGain,rainFilter,rainGain,noiseSource,squealOsc,squealToneGain};
    this.ensureOscillatorCount(this.lowQuality?2:3);
  }
  ensureOscillatorCount(count) {
    if(!this.context||!this.nodes)return;
    while(this.oscillators.length<count){
      const i=this.oscillators.length,o=this.context.createOscillator(),g=this.context.createGain();
      o.type=i===1?"square":"sawtooth";o.detune.value=i===0?-4:i===1?5:9;
      const targetGain=i===0?.15:i===1?.045:.022;g.gain.value=0;
      o.connect(g);g.connect(this.nodes.engineFilter);o.start();
      g.gain.setTargetAtTime(targetGain,this.context.currentTime,.055);
      this.oscillators.push({oscillator:o,gain:g});
    }
    while(this.oscillators.length>count){
      const x=this.oscillators.pop();
      x.gain.gain.setTargetAtTime(0,this.context.currentTime,.025);
      this.retiringOscillators.push(x);
      window.setTimeout(()=>{
        const index=this.retiringOscillators.indexOf(x);
        if(index<0)return;
        try{x.oscillator.stop();}catch{}
        x.oscillator.disconnect();x.gain.disconnect();this.retiringOscillators.splice(index,1);
      },180);
    }
  }
  setQuality(low){this.lowQuality=!!low;if(this.nodes)this.ensureOscillatorCount(this.lowQuality?2:3);}
  setMuted(value){this.muted=!!value;try{localStorage.setItem("race-muted",this.muted?"1":"0");}catch{}this.applyMaster();}
  setVolume(value){this.volume=clamp(Number(value),0,1);try{localStorage.setItem("race-volume",String(this.volume));}catch{}this.applyMaster();}
  applyMaster(){if(this.nodes&&this.context)this.nodes.master.gain.setTargetAtTime(this.active&&!this.muted?this.volume:0,this.context.currentTime,.055);}
  resume(){
    if(!this.context||this.context.state==="closed")return;this.active=true;this.pauseToken++;
    if(this.context.state==="suspended")this.context.resume().then(()=>this.applyMaster()).catch(e=>console.warn("[Audio] Resume after tab return failed.",e));
    else this.applyMaster();
  }
  pause(){
    if(!this.context||this.context.state==="closed")return;this.active=false;this.pauseToken++;this.applyMaster();const token=this.pauseToken;
    window.setTimeout(()=>{if(token===this.pauseToken&&!this.active&&this.context&&this.context.state==="running")this.context.suspend().catch(e=>console.warn("[Audio] Suspend failed.",e));},220);
  }
  stop(){this.pause();}
  update(delta,speed,throttle,slip,onTarmac,rain){
    if(!this.active||!this.context||!this.nodes||this.context.state!=="running")return;
    const c=this.context,t=c.currentTime,dt=clamp(delta,0,.1),v=Math.abs(speed),wheelRpm=v/(2*Math.PI*.34)*60;
    let calculated=wheelRpm*gearRatios[this.gear-1]*FINAL_DRIVE;
    if(this.gear<6&&calculated>redlineRpm*.96){this.gear++;this.shiftTime=.22;}
    else if(this.gear>1&&calculated<2550){this.gear--;this.shiftTime=.14;}
    calculated=wheelRpm*gearRatios[this.gear-1]*FINAL_DRIVE;this.shiftTime=Math.max(0,this.shiftTime-dt);
    const shiftDip=this.shiftTime>0?.78+.22*(1-this.shiftTime/.22):1;
    const target=clamp(Math.max(idleRpm,calculated)*shiftDip,idleRpm,redlineRpm);
    this.rpm+=(target-this.rpm)*(1-Math.exp(-dt*7.5));
    const load=clamp(throttle,0,1),shiftLoad=this.shiftTime>0?.52:1,effectiveLoad=load*shiftLoad,base=Math.max(22,this.rpm/60*1.8);
    for(let i=0;i<this.oscillators.length;i++){
      const oscillator=this.oscillators[i].oscillator;
      oscillator.frequency.setTargetAtTime(i===0?base:i===1?base*1.51:base*2.04,t,.045);
    }
    const n=this.nodes;
    n.engineFilter.frequency.setTargetAtTime(520+effectiveLoad*2900,t,.07);
    n.engineGain.gain.setTargetAtTime(.035+effectiveLoad*.19,t,.075);
    n.intakeFilter.frequency.setTargetAtTime(900+effectiveLoad*2600,t,.09);n.intakeGain.gain.setTargetAtTime(.012+effectiveLoad*.045,t,.09);
    const s=clamp(slip,0,1);this.slip=s;
    if(!this.tyreActive&&s>=TYRE_ON)this.tyreActive=true;else if(this.tyreActive&&s<=TYRE_OFF)this.tyreActive=false;
    const tyre=this.tyreActive?Math.pow(clamp((s-TYRE_OFF)/.72,0,1),1.25):0,surface=onTarmac?1:.34;
    n.tyreFilter.frequency.setTargetAtTime((onTarmac?1700:1050)+tyre*(onTarmac?2400:900),t,.08);
    n.tyreFilter.Q.setTargetAtTime(onTarmac?5.5:2.2,t,.12);
    n.tyreGain.gain.setTargetAtTime(tyre*surface*.105,t,tyre>0?.055:.18);
    n.squealOsc.frequency.setTargetAtTime(1050+tyre*1150,t,.08);n.squealToneGain.gain.setTargetAtTime(tyre*surface*.009,t,.1);
    const sf=clamp(v/75,0,1);
    n.windFilter.frequency.setTargetAtTime(250+sf*950,t,.12);n.windGain.gain.setTargetAtTime(sf*.035,t,.15);
    n.rainGain.gain.setTargetAtTime(clamp(rain,0,1)*.018,t,.22);
  }
  getTelemetry(){return {rpm:Math.round(this.rpm),gear:this.gear,slip:this.slip,state:this.unavailable?"unavailable":!this.context?"locked":this.muted?"muted":this.active&&this.context.state==="running"?"playing":"paused"};}
  dispose(){
    this.pause();if(!this.context)return;const c=this.context;
    this.oscillators.concat(this.retiringOscillators).forEach(x=>{try{x.oscillator.stop();}catch{}x.oscillator.disconnect();x.gain.disconnect();});this.oscillators.length=0;this.retiringOscillators.length=0;
    if(this.nodes)Object.values(this.nodes).forEach(n=>{try{n.stop?.();}catch{}try{n.disconnect?.();}catch{}});
    this.nodes=null;this.context=null;c.close().catch(e=>console.warn("[Audio] Close failed.",e));
  }
}
