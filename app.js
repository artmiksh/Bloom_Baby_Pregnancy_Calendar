(function(){
const $=id=>document.getElementById(id);
const canvas=$('fetusCanvas'),ctx=canvas.getContext('2d');
const introCanvas=$('introCanvas'),ictx=introCanvas.getContext('2d');
let W,H,dpr,iW,iH;
let currentWeek=1,targetWeek=1,animWeek=1;
let isPlaying=false,playTimer=null,isDragging=false,time=0;
let soundOn=false,audioCtx=null,gainNode=null,oscillators=[];
let startDate=null; // user-entered start date
const themes=['dark','light','warm','moonlight'];
const themeNames=['Dark','Light','Warm','Moon'];
let themeIdx=2;
const particles=[];
for(let i=0;i<18;i++)particles.push({x:Math.random(),y:Math.random(),vx:(Math.random()-.5)*.002,vy:(Math.random()-.5)*.002,s:Math.random()*2.5+.8,a:Math.random()*.25,p:Math.random()*Math.PI*2});

// ═══ RESIZE ═══
function resize(){
  dpr=window.devicePixelRatio||1;
  const r=canvas.parentElement.getBoundingClientRect();
  W=r.width;H=r.height;
  canvas.width=W*dpr;canvas.height=H*dpr;
  canvas.style.width=W+'px';canvas.style.height=H+'px';
  ctx.setTransform(dpr,0,0,dpr,0,0);
}
function resizeIntro(){
  dpr=window.devicePixelRatio||1;
  iW=window.innerWidth;iH=window.innerHeight;
  introCanvas.width=iW*dpr;introCanvas.height=iH*dpr;
  introCanvas.style.width=iW+'px';introCanvas.style.height=iH+'px';
  ictx.setTransform(dpr,0,0,dpr,0,0);
}
window.addEventListener('resize',()=>{resize();resizeIntro()});

// ═══ INTRO PARTICLES ═══
resizeIntro();
const iParticles=[];
for(let i=0;i<30;i++)iParticles.push({x:Math.random()*iW,y:Math.random()*iH,vx:(Math.random()-.5)*.4,vy:(Math.random()-.5)*.4,s:Math.random()*2+1,a:Math.random()*.2+.05,p:Math.random()*Math.PI*2});

function renderIntro(ts){
  if(!$('introScreen')||$('introScreen').classList.contains('fade-out')&&ts>introFadeStart+1000)return;
  const t=ts*.001;
  ictx.clearRect(0,0,iW,iH);
  const grd=ictx.createRadialGradient(iW/2,iH*.4,0,iW/2,iH*.4,iW*.5);
  const alpha=.04+Math.sin(t*.5)*.02;
  grd.addColorStop(0,`rgba(201,160,220,${alpha})`);
  grd.addColorStop(1,'rgba(201,160,220,0)');
  ictx.fillStyle=grd;ictx.fillRect(0,0,iW,iH);
  iParticles.forEach(p=>{
    p.x+=p.vx+Math.sin(t+p.p)*.15;
    p.y+=p.vy+Math.cos(t*.7+p.p)*.15;
    if(p.x<0)p.x=iW;if(p.x>iW)p.x=0;
    if(p.y<0)p.y=iH;if(p.y>iH)p.y=0;
    const a=p.a*(1+Math.sin(t*1.5+p.p)*.4);
    ictx.beginPath();ictx.arc(p.x,p.y,p.s,0,Math.PI*2);
    ictx.fillStyle=`rgba(201,160,220,${a})`;ictx.fill();
  });
  requestAnimationFrame(renderIntro);
}
let introFadeStart=0;
requestAnimationFrame(renderIntro);

// ═══ START BUTTON ═══
$('startBtn').addEventListener('click',()=>{
  // Read optional date
  const dateVal=$('startDateInput').value;
  if(dateVal){
    startDate=new Date(dateVal+'T00:00:00');
  }
  const intro=$('introScreen');
  intro.classList.add('fade-out');
  introFadeStart=performance.now();
  setTimeout(()=>{
    intro.style.display='none';
    $('app').classList.remove('hidden');
    resize();
    updateUI(currentWeek);
    requestAnimationFrame(render);
  },800);
});

// ═══ DATE HELPERS ═══
function getWeekDateRange(week){
  if(!startDate)return null;
  const start=new Date(startDate);
  start.setDate(start.getDate()+(week-1)*7);
  const end=new Date(start);
  end.setDate(end.getDate()+6);
  return formatDate(start)+' — '+formatDate(end);
}
function formatDate(d){
  const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return d.getDate()+' '+months[d.getMonth()]+' '+d.getFullYear();
}

// ═══ THEME ═══
$('themeToggle').addEventListener('click',()=>{
  themeIdx=(themeIdx+1)%themes.length;
  document.documentElement.dataset.theme=themes[themeIdx];
  $('themeName').textContent=themeNames[themeIdx];
});

// ═══ AUDIO — Fixed Web Audio API ═══
function startAudio(){
  if(oscillators.length>0)return;
  try{
    audioCtx=new(window.AudioContext||window.webkitAudioContext)();
  }catch(e){console.warn('Audio not available');return}
  if(audioCtx.state==='suspended')audioCtx.resume();
  // Master gain — start silent, fade in
  gainNode=audioCtx.createGain();
  gainNode.gain.setValueAtTime(0.001,audioCtx.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.35,audioCtx.currentTime+2);
  gainNode.connect(audioCtx.destination);
  // Warm ambient pad: layered sine waves
  const voices=[
    {f:130.81,g:0.18,dt:0},    // C3
    {f:164.81,g:0.14,dt:3},    // E3
    {f:196.00,g:0.12,dt:-2},   // G3
    {f:261.63,g:0.08,dt:5},    // C4
    {f:329.63,g:0.06,dt:-4},   // E4
  ];
  voices.forEach(v=>{
    const osc=audioCtx.createOscillator();
    osc.type='sine';
    osc.frequency.value=v.f;
    osc.detune.value=v.dt;
    const g=audioCtx.createGain();
    g.gain.value=v.g;
    // Slow LFO tremolo
    const lfo=audioCtx.createOscillator();
    lfo.type='sine';
    lfo.frequency.value=0.08+Math.random()*0.06;
    const lfoAmp=audioCtx.createGain();
    lfoAmp.gain.value=v.g*0.3;
    lfo.connect(lfoAmp);
    lfoAmp.connect(g.gain);
    osc.connect(g);
    g.connect(gainNode);
    osc.start();
    lfo.start();
    oscillators.push({osc,lfo});
  });
}
function stopAudio(){
  if(!audioCtx)return;
  if(gainNode){
    try{gainNode.gain.exponentialRampToValueAtTime(0.001,audioCtx.currentTime+0.8)}catch(e){}
  }
  setTimeout(()=>{
    oscillators.forEach(o=>{try{o.osc.stop();o.lfo.stop()}catch(e){}});
    oscillators=[];
    try{audioCtx.close()}catch(e){}
    audioCtx=null;gainNode=null;
  },900);
}

$('soundToggle').addEventListener('click',()=>{
  soundOn=!soundOn;
  $('soundToggle').classList.toggle('sound-off',!soundOn);
  if(soundOn)startAudio();else stopAudio();
});

// ═══ UI UPDATE ═══
function updateUI(w){
  const d=WEEK_DATA[w];if(!d)return;
  $('weekNumber').textContent=w;
  // Show date if available
  const dateRange=getWeekDateRange(w);
  if(dateRange){
    $('weekDateLine').style.display='block';
    $('weekDateText').textContent='('+dateRange+')';
  }else{
    $('weekDateLine').style.display='none';
  }
  $('trimesterBadge').textContent=['','First Trimester','Second Trimester','Third Trimester'][d.tr];
  $('monthLabel').textContent='Month '+d.m;
  const pct=((w-1)/39)*100;
  $('progressFill').style.width=pct+'%';
  $('progressGlow').style.left=pct+'%';
  $('fetalSize').textContent=d.sz;
  $('fetalWeight').textContent=d.wt;
  $('sizeIcon').innerHTML=SIZE_ICONS[d.icon]||'';
  $('sizeNameEN').textContent=d.nameEN||'Size';
  $('sizeNameRU').textContent=d.nameRU||'';
  $('descEN').textContent=d.en;
  $('descRU').textContent=d.ru;
  $('highlightText').textContent=d.hi;
  $('detailTextEN').textContent=d.det;
  $('detailTextRU').textContent=DETAIL_RU[w]||'';
  $('thumbLabel').textContent='W'+w;
  updateSlider(w);
  // Close expand on week change
  const btn=$('expandBtn'),content=$('expandContent');
  btn.classList.remove('open');
  content.style.maxHeight='0';
}

function updateSlider(w){
  const track=$('sliderTrack');
  const tw=track.offsetWidth,pad=21;
  const pct=(w-1)/39;
  const px=pad+pct*(tw-pad*2);
  $('sliderThumb').style.left=(px-17)+'px';
  $('sliderFill').style.width=px+'px';
}

function setWeek(w){
  w=Math.max(1,Math.min(40,Math.round(w)));
  if(w===currentWeek)return;
  currentWeek=w;targetWeek=w;
  const card=$('infoCard');
  card.classList.add('updating');
  setTimeout(()=>{updateUI(w);card.classList.remove('updating')},100);
}

// ═══ EXPAND ═══
$('expandBtn').addEventListener('click',()=>{
  const btn=$('expandBtn'),content=$('expandContent');
  btn.classList.toggle('open');
  content.style.maxHeight=btn.classList.contains('open')?content.scrollHeight+'px':'0';
});

// ═══ SLIDER ═══
function weekFromX(cx){
  const r=$('sliderTrack').getBoundingClientRect(),pad=21;
  return Math.round(Math.max(0,Math.min(1,(cx-r.left-pad)/(r.width-pad*2)))*39)+1;
}
const thumb=$('sliderThumb'),track=$('sliderTrack');
function dStart(e){isDragging=true;thumb.classList.add('dragging');setWeek(weekFromX(e.touches?e.touches[0].clientX:e.clientX))}
function dMove(e){if(!isDragging)return;e.preventDefault();setWeek(weekFromX(e.touches?e.touches[0].clientX:e.clientX))}
function dEnd(){isDragging=false;thumb.classList.remove('dragging')}
track.addEventListener('pointerdown',dStart);
window.addEventListener('pointermove',dMove);
window.addEventListener('pointerup',dEnd);
track.addEventListener('touchstart',dStart,{passive:false});
window.addEventListener('touchmove',dMove,{passive:false});
window.addEventListener('touchend',dEnd);

// ═══ AUTOPLAY ═══
$('playBtn').addEventListener('click',()=>{
  isPlaying=!isPlaying;
  $('playBtn').classList.toggle('playing',isPlaying);
  if(isPlaying){playTimer=setInterval(()=>{let n=currentWeek+1;if(n>40)n=1;setWeek(n)},1800)}
  else clearInterval(playTimer);
});

// ═══ CANVAS ═══
function lerp(a,b,t){return a+(b-a)*t}
function drawParticles(t){
  particles.forEach(p=>{
    p.x+=p.vx+Math.sin(t+p.p)*.0003;p.y+=p.vy+Math.cos(t*.7+p.p)*.0003;
    if(p.x<0)p.x=1;if(p.x>1)p.x=0;if(p.y<0)p.y=1;if(p.y>1)p.y=0;
    const a=p.a*(1+Math.sin(t*1.5+p.p)*.4);
    ctx.beginPath();ctx.arc(p.x*W,p.y*H,p.s,0,Math.PI*2);
    ctx.fillStyle=`rgba(201,160,220,${a})`;ctx.fill();
  });
}
function drawCell(cx,cy,sc,t){
  const n=Math.min(16,Math.max(2,Math.floor(currentWeek*4)));
  const br=sc*.12;
  for(let i=0;i<n;i++){
    const ang=(i/n)*Math.PI*2+t*.3;
    const d=br*(.5+.5*Math.sin(i*1.5+t));
    const x=cx+Math.cos(ang)*d,y=cy+Math.sin(ang)*d;
    const r=br*(.25+.15*Math.sin(i+t*2));
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba(220,180,200,.6)');g.addColorStop(1,'rgba(180,140,170,.1)');
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=g;ctx.fill();
    ctx.strokeStyle='rgba(200,160,190,.2)';ctx.lineWidth=.5;ctx.stroke();
  }
}
function drawEmbryo(cx,cy,sc,t,wk){
  const sz=sc*(.15+wk*.015);
  const curve=Math.max(0,1-(wk-4)/6);
  ctx.save();ctx.translate(cx,cy);ctx.rotate(Math.sin(t*.5)*.05);
  const headR=sz*lerp(.5,.35,(wk-4)/8);
  const bodyLen=sz*lerp(.3,.8,(wk-4)/8);
  const gl=ctx.createRadialGradient(0,0,0,0,0,sz*1.5);
  gl.addColorStop(0,'rgba(210,170,195,.07)');gl.addColorStop(1,'rgba(210,170,195,0)');
  ctx.fillStyle=gl;ctx.fillRect(-sz*2,-sz*2,sz*4,sz*4);
  ctx.beginPath();ctx.moveTo(0,-bodyLen*.5);
  ctx.quadraticCurveTo(curve*bodyLen*.5,0,0,bodyLen*.5);
  ctx.strokeStyle='rgba(220,185,200,.5)';ctx.lineWidth=sz*.25;ctx.lineCap='round';ctx.stroke();
  const hy=-bodyLen*.5;
  const hg=ctx.createRadialGradient(0,hy,0,0,hy,headR);
  hg.addColorStop(0,'rgba(230,200,215,.7)');hg.addColorStop(.7,'rgba(210,175,195,.4)');hg.addColorStop(1,'rgba(200,165,185,.1)');
  ctx.beginPath();ctx.arc(0,hy,headR,0,Math.PI*2);ctx.fillStyle=hg;ctx.fill();
  if(wk>=5){
    const ll=sz*.1*Math.min(1,(wk-5)/3),ly=-bodyLen*.1;
    ctx.strokeStyle='rgba(220,185,200,.35)';ctx.lineWidth=sz*.08;
    ctx.beginPath();ctx.moveTo(-sz*.1,ly);ctx.lineTo(-sz*.1-ll,ly+ll*.5);ctx.stroke();
    ctx.beginPath();ctx.moveTo(sz*.1,ly);ctx.lineTo(sz*.1+ll,ly+ll*.5);ctx.stroke();
  }
  ctx.restore();
}
function drawFetus(cx,cy,sc,t,wk){
  const prog=Math.min(1,(wk-8)/32);
  const sz=sc*(.25+prog*.45);
  ctx.save();ctx.translate(cx,cy);
  ctx.translate(Math.cos(t*.4)*sz*.02,Math.sin(t*.6)*sz*.04);
  ctx.rotate(Math.sin(t*.3)*.06+(wk>30?-.15:0));
  ctx.scale(1+Math.sin(t*1.2)*.008,1+Math.sin(t*1.2)*.008);
  const d=WEEK_DATA[Math.round(wk)]||WEEK_DATA[12];
  const headR=sz*lerp(.38,.22,prog);
  const bw=sz*lerp(.2,.32,prog),bh=sz*lerp(.4,.7,prog);
  const ll=sz*d.ll*1.5;
  const sa=lerp(.3,.55,prog);
  const ag=ctx.createRadialGradient(0,0,0,0,0,sz*1.8);
  ag.addColorStop(0,'rgba(210,170,195,.05)');ag.addColorStop(1,'rgba(210,170,195,0)');
  ctx.fillStyle=ag;ctx.beginPath();ctx.arc(0,0,sz*1.8,0,Math.PI*2);ctx.fill();
  const curl=wk>28?(wk-28)/12*.4:0;
  ctx.save();ctx.rotate(curl);
  const bg=ctx.createRadialGradient(0,bh*.15,bw*.2,0,bh*.15,bw);
  bg.addColorStop(0,`rgba(235,210,220,${sa+.15})`);bg.addColorStop(.6,`rgba(220,190,205,${sa})`);bg.addColorStop(1,`rgba(200,170,185,${sa*.3})`);
  ctx.beginPath();ctx.ellipse(0,bh*.15,bw,bh*.55,0,0,Math.PI*2);ctx.fillStyle=bg;ctx.fill();
  ctx.strokeStyle=`rgba(200,170,185,${sa*.3})`;ctx.lineWidth=.8;ctx.stroke();
  ctx.restore();
  const hy=-bh*.35-headR*.5;
  const hg=ctx.createRadialGradient(headR*-.15,hy-headR*.1,0,0,hy,headR);
  hg.addColorStop(0,`rgba(240,220,230,${sa+.2})`);hg.addColorStop(.6,`rgba(225,200,215,${sa+.1})`);hg.addColorStop(1,`rgba(205,180,195,${sa*.4})`);
  ctx.beginPath();ctx.arc(0,hy,headR,0,Math.PI*2);ctx.fillStyle=hg;ctx.fill();
  ctx.strokeStyle=`rgba(200,170,185,${sa*.25})`;ctx.lineWidth=.6;ctx.stroke();
  if(wk>=10){
    const fa=Math.min(.35,(wk-10)/30),es=headR*.28,ey=hy-headR*.05,er=headR*lerp(.06,.09,prog);
    ctx.fillStyle=`rgba(80,60,70,${fa})`;
    if(wk<26){ctx.beginPath();ctx.arc(-es,ey,er,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(es,ey,er,0,Math.PI*2);ctx.fill()}
    else{ctx.strokeStyle=`rgba(80,60,70,${fa})`;ctx.lineWidth=er*.8;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-es-er,ey);ctx.lineTo(-es+er,ey);ctx.stroke();ctx.beginPath();ctx.moveTo(es-er,ey);ctx.lineTo(es+er,ey);ctx.stroke()}
    if(wk>=16){ctx.strokeStyle=`rgba(200,160,175,${fa*.5})`;ctx.lineWidth=.6;ctx.beginPath();ctx.arc(0,ey+headR*.38,headR*.1,.1*Math.PI,.9*Math.PI);ctx.stroke()}
  }
  if(wk>=12){const ea=Math.min(.25,(wk-12)/20),er=headR*.15;ctx.fillStyle=`rgba(215,190,205,${ea})`;ctx.beginPath();ctx.ellipse(-headR*.95,hy,er*.6,er,0,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.ellipse(headR*.95,hy,er*.6,er,0,0,Math.PI*2);ctx.fill()}
  if(wk>=7){
    const aa=Math.min(.4,(wk-7)/15),aw=bw*.08,ay=-bh*.15;
    ctx.strokeStyle=`rgba(225,200,215,${aa})`;ctx.lineWidth=aw*5;ctx.lineCap='round';
    const ab=wk>20?-ll*.3:ll*.3;
    ctx.beginPath();ctx.moveTo(-bw*.9,ay);ctx.quadraticCurveTo(-bw-ll*.5,ay+ab,-bw-ll*.3,ay+ll*.8);ctx.stroke();
    ctx.beginPath();ctx.moveTo(bw*.9,ay);ctx.quadraticCurveTo(bw+ll*.5,ay+ab,bw+ll*.3,ay+ll*.8);ctx.stroke();
  }
  if(wk>=8){
    const la=Math.min(.4,(wk-8)/12),lw=bw*.09,ly=bh*.45,lc=wk>28?.6:.2;
    ctx.strokeStyle=`rgba(225,200,215,${la})`;ctx.lineWidth=lw*5;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(-bw*.4,ly);ctx.quadraticCurveTo(-bw*.8,ly+ll*.5,-bw*.3-ll*lc,ly+ll);ctx.stroke();
    ctx.beginPath();ctx.moveTo(bw*.4,ly);ctx.quadraticCurveTo(bw*.8,ly+ll*.5,bw*.3+ll*lc,ly+ll);ctx.stroke();
  }
  if(wk>=6){
    const ca=Math.min(.2,(wk-6)/20);
    ctx.strokeStyle=`rgba(200,170,185,${ca})`;ctx.lineWidth=lerp(1,2.5,prog);ctx.lineCap='round';
    const cs=bh*.3,ct=t*.4;
    ctx.beginPath();ctx.moveTo(0,cs);
    ctx.bezierCurveTo(sz*.3*Math.sin(ct),cs+sz*.3,-sz*.2*Math.cos(ct),cs+sz*.5,sz*.15*Math.sin(ct+1),cs+sz*.7);
    ctx.stroke();
  }
  ctx.restore();
}
function render(ts){
  time=ts*.001;
  animWeek=lerp(animWeek,targetWeek,.08);
  ctx.clearRect(0,0,W,H);
  drawParticles(time);
  const cx=W/2,cy=H/2,sc=Math.min(W,H)*.8;
  const wk=Math.round(animWeek);
  const d=WEEK_DATA[Math.max(1,Math.min(40,wk))];
  if(d){
    if(d.st==='cell')drawCell(cx,cy,sc,time);
    else if(d.st==='early'||d.st==='embryo')drawEmbryo(cx,cy,sc,time,animWeek);
    else drawFetus(cx,cy,sc,time,animWeek);
  }
  requestAnimationFrame(render);
}

// ═══ KEYBOARD ═══
document.addEventListener('keydown',e=>{
  if(e.key==='ArrowRight')setWeek(currentWeek+1);
  if(e.key==='ArrowLeft')setWeek(currentWeek-1);
  if(e.key===' '){e.preventDefault();$('playBtn').click()}
});

// ═══ INIT ═══
updateUI(currentWeek);
})();
