// Mobile-first race menu, preferences, and performance overlay.
export function mountGameUI({onStart,onWeather,onQuality,onMenu,onCarChange=()=>Promise.resolve(),onAudioMute=()=>{},onAudioVolume=()=>{},initialWeather="sunny",initialCar="bmw",initialLow=false,initialMuted=false,initialVolume=0.32}) {
  try {
    initialWeather=localStorage.getItem("race-weather")||initialWeather;
    const savedQuality=localStorage.getItem("race-quality");
    if(savedQuality==="low")initialLow=true;
    if(savedQuality==="high")initialLow=false;
  } catch(error) { console.warn("[UI] Could not read saved preferences.",error); }
  if(!["sunny","foggy","rainy","night"].includes(initialWeather))initialWeather="sunny";
  const carOptions={bmw:"2020 BMW M8",gt40:"Ford GT40",supra:"Toyota Supra MK4 A80"};
  if(!Object.prototype.hasOwnProperty.call(carOptions,initialCar))initialCar="bmw";
  const style=document.createElement("style");
  style.textContent=`
  #raceMenu{position:fixed;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;padding:env(safe-area-inset-top) 18px env(safe-area-inset-bottom);background:linear-gradient(130deg,rgba(4,11,18,.94),rgba(14,27,37,.82));color:#fff;font-family:Arial,sans-serif}
  #raceMenu[hidden]{display:none} #racePanel{width:min(620px,100%);max-height:94vh;max-height:94dvh;overflow:auto;padding:clamp(20px,4vw,34px);border:1px solid #ffffff30;border-radius:18px;background:#07111cdd;box-shadow:0 24px 90px #0009}
  #raceEyebrow{font-size:11px;letter-spacing:.28em;color:#ff6b61;font-weight:800} #raceTitle{font-size:clamp(34px,8vw,62px);line-height:.95;margin:12px 0 8px;font-weight:900;font-style:italic;letter-spacing:.035em}
  #raceSub{color:#b8c7d0;font-size:13px;margin-bottom:18px}
  #carSelectTitle{margin:0 0 9px;color:#dce7ed;font-size:11px;font-weight:800;letter-spacing:.16em}
  #carChoices{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:18px}
  .carChoice{min-height:64px;padding:8px 6px;border:1px solid #ffffff30;border-radius:10px;background:#ffffff0c;color:#fff;font-size:12px;font-weight:800;line-height:1.25;touch-action:manipulation}
  .carChoice[aria-pressed=true]{border:2px solid #ff655c;background:#ff655c22;box-shadow:inset 0 0 0 1px #ff655c}
  #carLoadStatus{min-height:16px;margin:-10px 0 12px;color:#a9bac4;font-size:11px}
  #carLoadStatus.error{color:#ff9b91}
  #weatherChoices{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}
  .weatherChoice{min-height:78px;border:1px solid #ffffff30;border-radius:12px;background:#ffffff0c;color:white;font-weight:700;font-size:13px;touch-action:manipulation}
  .weatherChoice[aria-pressed=true]{border:2px solid #ff655c;background:#ff655c22;box-shadow:inset 0 0 0 1px #ff655c}
  #raceActions{display:flex;gap:10px;align-items:center;margin-top:18px;flex-wrap:wrap}
  #audioHud{position:fixed;z-index:35;top:calc(env(safe-area-inset-top) + 12px);right:64px;display:flex;gap:7px;align-items:center;padding:6px 8px;border:1px solid #ffffff55;border-radius:12px;background:#07111ccc;color:white}
  #muteAudio{min-width:76px;min-height:48px;padding:0 12px;border:1px solid #ffffff55;border-radius:9px;background:#ffffff16;color:white;font-weight:800;touch-action:manipulation}
  #audioVolume{width:92px;min-height:40px;accent-color:#ff655c;touch-action:pan-x}
  #audioHud label{font:10px Arial,sans-serif;color:#d4e0e7}
  @media(max-width:520px){#audioHud{right:10px;top:calc(env(safe-area-inset-top) + 62px)}#audioVolume{width:76px}}
  #startRace{flex:1;min-height:56px;border:0;border-radius:12px;background:#e63c35;color:white;font-size:17px;font-weight:900;letter-spacing:.04em;touch-action:manipulation}
  #startRace:disabled{opacity:.48;cursor:wait}
  #qualityChoice{min-height:48px;padding:0 16px;border:1px solid #ffffff55;border-radius:10px;background:#ffffff12;color:white;font-weight:700;touch-action:manipulation}
  #raceMenuHint{margin-top:16px;color:#93a6b2;font-size:11px;line-height:1.5}
  #backMenu{position:fixed;z-index:12;top:calc(env(safe-area-inset-top) + 12px);right:12px;width:42px;height:42px;border:1px solid #ffffff55;border-radius:50%;background:#07111caa;color:white;font-size:21px;display:none;touch-action:manipulation}
  #backMenu.visible{display:block} #perfDebug{position:fixed;z-index:40;left:10px;bottom:calc(env(safe-area-inset-bottom) + 10px);padding:7px 9px;border:1px solid #ffffff44;border-radius:7px;background:#06101dcc;color:#cfe4ef;font:11px/1.5 monospace;white-space:pre;pointer-events:none}
  #perfDebug[hidden]{display:none}
  @media(max-width:520px){#weatherChoices{grid-template-columns:repeat(2,minmax(0,1fr))}.weatherChoice{min-height:62px}#carChoices{grid-template-columns:1fr;gap:6px}.carChoice{min-height:48px}#racePanel{padding:20px}#raceSub{margin-bottom:12px}}
  @media(orientation:landscape) and (max-height:520px){#racePanel{max-width:760px;padding:14px 20px}#raceTitle{font-size:34px;margin:6px 0}#raceSub{margin:0 0 10px} .weatherChoice{min-height:52px}#raceMenuHint{margin-top:8px}}
  `;
  document.head.append(style);
  const menu=document.createElement("section"); menu.id="raceMenu"; menu.setAttribute("aria-label","Race setup");
  menu.innerHTML=`<div id="racePanel"><div id="raceEyebrow">GRID START // CIRCUIT SERIES</div><div id="raceTitle">GRID RACER</div><div id="raceSub">Choose your car and race conditions.</div><div id="carSelectTitle">SELECT VEHICLE</div><div id="carChoices">
  <button class="carChoice" data-car="bmw" aria-pressed="false">2020 BMW M8</button><button class="carChoice" data-car="gt40" aria-pressed="false">FORD GT40</button><button class="carChoice" data-car="supra" aria-pressed="false">TOYOTA SUPRA<br>MK4 A80</button></div><div id="carLoadStatus" aria-live="polite"></div><div id="weatherChoices">
  <button class="weatherChoice" data-weather="sunny" aria-pressed="true">☀ SUNNY</button><button class="weatherChoice" data-weather="foggy" aria-pressed="false">FOGGY</button><button class="weatherChoice" data-weather="rainy" aria-pressed="false">RAINY</button><button class="weatherChoice" data-weather="night" aria-pressed="false">NIGHT</button></div><div id="raceActions"><button id="startRace">START RACE</button><button id="qualityChoice" type="button">QUALITY: HIGH</button></div><div id="raceMenuHint">PC: WASD / arrow keys to drive · P toggles performance data<br>Mobile: hold the on-screen controls. Landscape gives the widest view.</div></div>`;
  const back=document.createElement("button"); back.id="backMenu"; back.type="button"; back.title="Back to menu"; back.setAttribute("aria-label","Back to menu"); back.textContent="☰";
  const debug=document.createElement("div"); debug.id="perfDebug"; debug.hidden=true;
  const audioHud=document.createElement("div");audioHud.id="audioHud";
  audioHud.innerHTML='<button id="muteAudio" type="button" aria-pressed="false">SOUND: ON</button><label for="audioVolume">VOL</label><input id="audioVolume" type="range" min="0" max="1" step="0.01" value="0.32" aria-label="Master volume">';
  document.body.append(menu,back,debug,audioHud);
  let weather=initialWeather,car=initialCar,low=initialLow,started=false,carLoading=false,muted=!!initialMuted,volume=Math.max(0,Math.min(1,Number(initialVolume)||0));
  try{const m=localStorage.getItem("race-muted"),v=localStorage.getItem("race-volume");if(m!==null)muted=m==="1";if(v!==null&&Number.isFinite(Number(v)))volume=Math.max(0,Math.min(1,Number(v)));}catch(error){console.warn("[UI] Audio preferences unavailable.",error);}
  const save=()=>{try{localStorage.setItem("race-weather",weather);localStorage.setItem("race-car",car);localStorage.setItem("race-quality",low?"low":"high");}catch(e){console.warn("[UI] Preferences could not be saved.",e);}};
  const selectWeather=name=>{weather=name;menu.querySelectorAll("[data-weather]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.weather===weather)));save();onWeather(weather);};
  menu.querySelectorAll("[data-weather]").forEach(b=>b.addEventListener("click",()=>selectWeather(b.dataset.weather)));
  const carStatus=menu.querySelector("#carLoadStatus");
  const startButton=menu.querySelector("#startRace");
  const paintCar=()=>menu.querySelectorAll("[data-car]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.car===car)));
  const selectCar=async name=>{
    if(!carOptions[name]||name===car||carLoading)return;
    const previous=car;
    car=name;carLoading=true;paintCar();startButton.disabled=true;
    carStatus.classList.remove("error");carStatus.textContent="Loading "+carOptions[name]+"…";
    try{
      await onCarChange(name);
      carStatus.textContent=carOptions[name]+" ready";
      save();
    }catch(error){
      car=previous;paintCar();carStatus.classList.add("error");
      carStatus.textContent="Could not load "+carOptions[name]+". Previous car restored.";
      console.error("[Vehicle] Selection failed:",error);
    }finally{
      carLoading=false;startButton.disabled=false;
    }
  };
  menu.querySelectorAll("[data-car]").forEach(b=>b.addEventListener("click",()=>selectCar(b.dataset.car)));
  paintCar();
  const qualityButton=menu.querySelector("#qualityChoice");
  const paintQuality=()=>qualityButton.textContent="QUALITY: "+(low?"LOW":"HIGH");
  qualityButton.addEventListener("click",()=>{low=!low;paintQuality();save();onQuality(low);});
  startButton.addEventListener("click",()=>{
    started=true;menu.hidden=true;back.classList.add("visible");
    onStart(); // AudioManager creates/resumes AudioContext synchronously in this gesture.
  });
  back.addEventListener("click",()=>{started=false;menu.hidden=false;back.classList.remove("visible");onMenu();});
  const muteButton=audioHud.querySelector("#muteAudio"),volumeInput=audioHud.querySelector("#audioVolume");
  const paintAudio=()=>{muteButton.textContent=muted?"SOUND: OFF":"SOUND: ON";muteButton.setAttribute("aria-pressed",String(muted));volumeInput.value=String(volume);};
  muteButton.addEventListener("click",()=>{muted=!muted;try{localStorage.setItem("race-muted",muted?"1":"0");}catch{}paintAudio();onAudioMute(muted);});
  volumeInput.addEventListener("input",()=>{volume=Math.max(0,Math.min(1,Number(volumeInput.value)));try{localStorage.setItem("race-volume",String(volume));}catch{}onAudioVolume(volume);});
  let taps=0,lastTap=0;
  document.addEventListener("pointerdown",e=>{if(e.pointerType!=="touch")return;const now=performance.now();taps=now-lastTap<420?taps+1:1;lastTap=now;if(taps>=3){debug.hidden=!debug.hidden;taps=0;}},{passive:true});
  window.addEventListener("keydown",e=>{if(e.key.toLowerCase()==="p"&&!e.repeat)debug.hidden=!debug.hidden;});
  paintQuality();paintAudio();selectWeather(weather);onQuality(low);onAudioMute(muted);onAudioVolume(volume);
  return {showMenu(){started=false;menu.hidden=false;back.classList.remove("visible");},hideMenu(){started=true;menu.hidden=true;back.classList.add("visible");},get started(){return started;},get weather(){return weather;},get selectedCar(){return car;},get lowQuality(){return low;},setDebug(v){debug.textContent=v;},get debugVisible(){return !debug.hidden;},get muted(){return muted;},get volume(){return volume;}};
}
