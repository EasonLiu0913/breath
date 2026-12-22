'use strict';
const MODES = Object.freeze({
  balanced: {description:'均勻吸氣與吐氣，每分鐘六輪。', phases:[{label:'吸氣',seconds:5,from:.68,to:1.04,hz:523},{label:'吐氣',seconds:5,from:1.04,to:.68,hz:330}]},
  extended: {description:'縮短吸氣，給吐氣多一點時間。', phases:[{label:'吸氣',seconds:4,from:.68,to:1.04,hz:523},{label:'吐氣',seconds:6,from:1.04,to:.68,hz:330}]},
  sigh: {description:'吸氣後再輕輕補吸一口，接著緩慢吐氣。', phases:[{label:'吸氣',seconds:3,from:.68,to:.95,hz:523},{label:'補吸',seconds:1,from:.95,to:1.08,hz:659},{label:'吐氣',seconds:6,from:1.08,to:.68,hz:330}]}
});
function position(mode, elapsed, duration){
  const phases=MODES[mode].phases, cycle=phases.reduce((s,p)=>s+p.seconds,0), t=Math.max(0,Math.min(elapsed,duration));
  if(t>=duration) return {done:true,cycles:Math.floor(t/cycle),remaining:0,progress:1};
  const cycles=Math.floor(t/cycle);let offset=t%cycle;
  for(let i=0;i<phases.length;i++){const p=phases[i];if(offset<p.seconds){const x=offset/p.seconds,ease=(1-Math.cos(Math.PI*x))/2;return {done:false,index:i,cycles,phase:p,phaseRemaining:p.seconds-offset,scale:p.from+(p.to-p.from)*ease,remaining:duration-t,progress:t/duration,key:cycles+':'+i};}offset-=p.seconds;}
}
function clock(seconds){const s=Math.max(0,Math.ceil(seconds));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}
if(typeof module!=='undefined') module.exports={MODES,position,clock};
if(typeof document!=='undefined'){
  const $=id=>document.getElementById(id), modes=[...document.querySelectorAll('[data-mode]')], durations=[...document.querySelectorAll('[data-minutes]')];
  let mode='balanced', minutes=3, state='idle', elapsed=0, started=0, raf=0, lastKey='', audioContext=null, nodes=[];
  const speech=window.speechSynthesis, reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const options={audio:$('audio'),voice:$('voice'),vibrate:$('vibrate')};
  if(!navigator.vibrate){options.vibrate.disabled=true;options.vibrate.title='此裝置或瀏覽器不支援震動';}
  if(!speech){options.voice.disabled=true;options.voice.title='此瀏覽器不支援語音口令';}
  function unlock(){if(!options.audio.checked)return;try{audioContext??=new (window.AudioContext||window.webkitAudioContext)();audioContext.resume().catch(()=>{});}catch{$('status').textContent='目前瀏覽器無法播放音效。';}}
  function stopSound(){for(const n of nodes){try{n.stop();}catch{}}nodes=[];if(speech)speech.cancel();if(navigator.vibrate)navigator.vibrate(0);}
  function guide(p){stopSound();if(options.audio.checked&&audioContext?.state==='running'){
    const now=audioContext.currentTime,d=Math.max(.08,Math.min(p.phaseRemaining,.9));
    for(const [ratio,volume] of [[1,.055],[2,.014]]){const osc=audioContext.createOscillator(),gain=audioContext.createGain();osc.type='sine';osc.frequency.value=p.phase.hz*ratio;gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(volume,now+.035);gain.gain.exponentialRampToValueAtTime(.0001,now+d);osc.connect(gain).connect(audioContext.destination);osc.start(now);osc.stop(now+d+.02);nodes.push(osc);}
    if(p.phaseRemaining>.35){const pad=audioContext.createOscillator(),env=audioContext.createGain(),length=p.phaseRemaining;pad.type='sine';pad.frequency.setValueAtTime(p.phase.label==='吐氣'?220:174.61,now);pad.frequency.linearRampToValueAtTime(p.phase.label==='吐氣'?174.61:220,now+length);env.gain.setValueAtTime(.0001,now);env.gain.linearRampToValueAtTime(.011,now+Math.min(.6,length/2));env.gain.linearRampToValueAtTime(.0001,now+length);pad.connect(env).connect(audioContext.destination);pad.start(now);pad.stop(now+length+.01);nodes.push(pad);}
  }if(options.voice.checked&&speech){const u=new SpeechSynthesisUtterance(p.phase.label==='補吸'?'再吸一小口':p.phase.label);u.lang='zh-TW';u.rate=.85;u.volume=.7;speech.speak(u);}if(options.vibrate.checked&&navigator.vibrate)navigator.vibrate(p.phase.label==='補吸'?[70,50,70]:p.phase.label==='吐氣'?180:90);}
  function settings(){modes.forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.mode===mode));b.disabled=state==='running'||state==='paused';});durations.forEach(b=>{b.setAttribute('aria-pressed',String(+b.dataset.minutes===minutes));b.disabled=state==='running'||state==='paused';});$('modeDescription').textContent=MODES[mode].description;$('start').textContent=state==='running'?'暫停':state==='paused'?'繼續':state==='done'?'再練習一次':'開始練習';$('stop').disabled=state==='idle'||state==='done';}
  function render(p){$('cycles').textContent=p.cycles+' 次呼吸';$('remaining').textContent=clock(p.remaining);$('progress').style.width=p.progress*100+'%';$('progress').parentElement.setAttribute('aria-valuenow',String(Math.round(p.progress*100)));if(p.done){$('phase').textContent='完成';$('phaseTime').textContent='慢慢回到自然呼吸';$('orb').style.transform='scale(.85)';return;}if($('phase').textContent!==p.phase.label)$('phase').textContent=p.phase.label;$('phaseTime').textContent=Math.ceil(p.phaseRemaining)+' 秒';$('orb').style.transform='scale('+(reduced.matches?.85:p.scale)+')';[...$('phaseTrack').children].forEach((el,i)=>el.classList.toggle('active',i===p.index));}
  function initTrack(){$('phaseTrack').replaceChildren(...MODES[mode].phases.map(p=>{const el=document.createElement('span');el.style.width=p.seconds*10+'px';return el;}));}
  function reset(){cancelAnimationFrame(raf);stopSound();state='idle';elapsed=0;lastKey='';initTrack();render(position(mode,0,minutes*60));$('phase').textContent='準備';$('phaseTime').textContent='放鬆肩膀';$('status').textContent='選擇一種適合此刻的節奏。';settings();}
  function tick(now){if(state!=='running')return;const t=elapsed+(now-started)/1000,p=position(mode,t,minutes*60);render(p);if(p.done){state='done';elapsed=minutes*60;stopSound();$('status').textContent='做得很好。讓呼吸回到自然的速度。';settings();return;}if(p.key!==lastKey){lastKey=p.key;guide(p);}raf=requestAnimationFrame(tick);}
  function pause(){if(state!=='running')return;elapsed=Math.min(minutes*60,elapsed+(performance.now()-started)/1000);cancelAnimationFrame(raf);stopSound();state='paused';$('status').textContent='已暫停，準備好時再繼續。';settings();}
  function start(){if(state==='running'){pause();return;}if(state==='idle'||state==='done')reset();unlock();state='running';lastKey='';started=performance.now();$('status').textContent='輕鬆跟隨節奏，不必用力。';settings();tick(started);}
  modes.forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.mode;reset();}));durations.forEach(b=>b.addEventListener('click',()=>{minutes=+b.dataset.minutes;reset();}));$('start').addEventListener('click',start);$('stop').addEventListener('click',reset);document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});window.addEventListener('pagehide',pause);for(const option of Object.values(options))option.addEventListener('change',()=>{if(state==='running'){stopSound();unlock();lastKey='';}});$('fullScreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else $('status').textContent='此瀏覽器不支援全螢幕模式。';}catch{$('status').textContent='無法切換全螢幕，仍可正常練習。';}});document.addEventListener('fullscreenchange',()=>{$('fullScreen').textContent=document.fullscreenElement?'離開全螢幕':'全螢幕';});reset();
}
