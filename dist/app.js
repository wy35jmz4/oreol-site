const $ = selector => document.querySelector(selector);
const statuses = [
  ['Свободен','#10b97b','#53ffb4','<circle cx="16" cy="16" r="14"/><path d="M9 16l5 5 10-11"/>'],
  ['Занят','#f45250','#ff6868','<circle cx="16" cy="16" r="14"/><path d="M9 16h14"/>'],
  ['На чайной паузе','#e8a025','#ffcd64','<path d="M3 13h20v7a9 9 0 0 1-9 9h-2a9 9 0 0 1-9-9zm20 1h2a5 5 0 0 1 0 10h-3M9 9c3-3-3-4 0-7m7 7c3-3-3-4 0-7"/>']
];
// Orthogonal sections from Oreol_v09.step, one em per millimetre.
function layers(depth,content=''){
  let html='';
  const slices=Math.ceil(depth*1.5);
  for(let i=1;i<=slices;i++){
    html+='<div class="layer '+(i===slices?'rear':'')+'" style="transform:translateZ(-'+depth*i/slices+'em)"></div>';
  }
  return html+'<div class="face layer">'+content+'</div>';
}
const product='<div class="model"><div class="solid back">'+layers(3.7)+'<div class="port"></div>'+'</div><div class="solid">'+layers(4)+'</div><div class="display"></div></div>';
for(const stage of ['#hero','#side','#live','#wall','#meeting','#socket','.moving']) $(stage).innerHTML=product;
$('#laptop').innerHTML='<div class="machine"><div class="base">'+layers(9,'<div class="keys"></div><div class="track"></div>')+'</div><div class="lid">'+layers(4,'<svg class="badge" viewBox="0 0 40 48"><path d="M21 11Q21 2 30 1Q30 9 21 11 M20 14C4 6 -4 23 8 40Q12 47 17 44Q21 42 25 44Q32 47 38 33Q26 26 36 16Q30 9 20 14"/></svg>')+'</div>'+product+'</div>';
$('#side .model').style.transform='rotateZ(-12deg) rotateY(57deg) rotateX(-15deg)';

const builtInCount=statuses.length;
const icons=[
  ['Наушники','<path d="M4 20v-5a12 12 0 0 1 24 0v5M4 17h4a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm24 0h-4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2z"/>'],
  ['Фокус','<circle cx="16" cy="16" r="13"/><circle cx="16" cy="16" r="8"/><circle cx="16" cy="16" r="3"/>'],
  ['Код','<path d="M9 8l-7 8 7 8m14-16 7 8-7 8M19 4l-6 24"/>'],
  ['Звонок','<rect x="2" y="7" width="19" height="18" rx="4"/><path d="M21 13l9-5v16l-9-5z"/>'],
  ['Сообщение','<path d="M8 24H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h20a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H15l-7 5zM9 12h14M9 17h9"/>'],
  ['Кофе',statuses[2][3]],
  ['Обед','<path d="M4 3v8q0 5 5 5t5-5V3M9 3v26M26 3q-7 4-6 15h6m0-15v26"/>'],
  ['Прогулка','<circle cx="18" cy="5" r="3"/><path d="M6 17l3-6 7-1 5 7 5 1M16 10l-3 10 6 3 2 6M13 20l-5 9"/>'],
  ['Книга','<path d="M16 9Q11 4 2 6v20q9-2 14 2 5-4 14-2V6Q21 4 16 9v19"/>'],
  ['Луна','<path d="M28 20A13 13 0 0 1 12 3 13 13 0 1 0 28 20Z"/>'],
  ['Молния','<path d="M19 2 5 19h10l-2 11 14-17H17z"/>'],
  ['Время','<circle cx="16" cy="16" r="13"/><path d="M16 8v9l6 3"/>']
];
const colors=[
  ['Фиолетовый','#8160df','#bf9cff'],['Синий','#3572ed','#76aaff'],
  ['Бирюзовый','#079ca7','#53edff'],['Зелёный','#10b97b','#53ffb4'],
  ['Янтарный','#e8a025','#ffcd64'],['Красный','#f45250','#ff6868'],
  ['Розовый','#dc4694','#ff8cc9']
];
const custom=[];
function refreshStatuses(){
  statuses.length=builtInCount;
  for(const item of custom){
    const [,color,light]=colors[item.color];
    statuses.push([item.name,color,light,icons[item.icon][1]]);
  }
  const choices=$('#choices');
  choices.textContent='';
  for(const [id,[name,color,,icon]] of statuses.entries()){
    const button=document.createElement('button');
    button.className='round';
    button.title=name;
    button.setAttribute('aria-label',name);
    button.style.setProperty('--tone',color);
    button.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true">'+icon+'</svg>';
    button.onclick=()=>choose(id);
    choices.append(button);
  }
}
const minute=60000;
const key='oreol.demo.v1';
let state={id:0,end:0,mode:'off',note:''};
try{
  const saved=JSON.parse(localStorage.getItem(key));
  if(Array.isArray(saved?.custom)){
    for(const entry of saved.custom){
      if(typeof entry?.name!=='string'||!entry.name.trim())continue;
      if(!Number.isInteger(entry.icon)||!icons[entry.icon])continue;
      if(!Number.isInteger(entry.color)||!colors[entry.color])continue;
      custom.push({name:entry.name.trim().slice(0,18),icon:entry.icon,color:entry.color});
    }
  }
  if(Number.isInteger(saved?.id)&&saved.id>=0&&saved.id<builtInCount+custom.length&&Number.isFinite(saved.end)){
    state={id:saved.id,end:saved.id===2?0:saved.end,mode:saved.mode,
      note:typeof saved.note==='string'?saved.note.slice(0,18):''};
  }
}catch{}
refreshStatuses();
const editor=$('#status-editor');
const statusName=$('#status-name');
const removeButton=$('#remove-status');
let editing=-1;
let iconIndex=0;
let colorIndex=0;
function previewStatus(){
  const preview=$('#status-preview');
  preview.style.setProperty('--glow',colors[colorIndex][2]);
  preview.querySelector('svg').innerHTML=icons[iconIndex][1];
  preview.querySelector('strong').textContent=statusName.value.trim()||'Ваш статус';
  for(const [selector,selected] of [['#icons',iconIndex],['#colors',colorIndex]]){
    Array.from($(selector).children).forEach((button,index)=>button.setAttribute('aria-pressed',selected===index));
  }
  removeButton.textContent='Удалить';
}
for(const [selector,options] of [['#icons',icons],['#colors',colors]]){
  options.forEach(([title,value],index)=>{
    const button=document.createElement('button');
    button.type='button';
    button.title=title;
    button.setAttribute('aria-label',title);
    if(selector==='#icons')button.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true">'+value+'</svg>';
    else button.style.backgroundColor=value;
    button.onclick=()=>{
      if(selector==='#icons')iconIndex=index;
      else colorIndex=index;
      previewStatus();
    };
    $(selector).append(button);
  });
}
function openEditor(index){
  editing=index;
  const item=custom[index];
  statusName.value=item?.name||'';
  statusName.setCustomValidity('');
  iconIndex=item?.icon??0;
  colorIndex=item?.color??0;
  $('#editor-title').textContent=item?'Изменить статус':'Новый статус';
  $('#save-status').textContent=item?'Сохранить':'Добавить';
  removeButton.hidden=!item;
  previewStatus();
  editor.showModal();
  statusName.focus();
}
$('#new-status').onclick=()=>openEditor(-1);
$('#edit-status').onclick=()=>openEditor(state.id-builtInCount);
$('#close-editor').onclick=()=>editor.close();
statusName.oninput=()=>{
  statusName.setCustomValidity('');
  previewStatus();
};
$('#status-form').onsubmit=event=>{
  event.preventDefault();
  const name=statusName.value.trim();
  const duplicate=statuses.some(([title],index)=>{
    if(editing>=0&&index===editing+builtInCount)return false;
    return title.toLowerCase()===name.toLowerCase();
  });
  if(!name||duplicate){
    statusName.setCustomValidity(name?'Такой статус уже есть':'Введите название');
    statusName.reportValidity();
    return;
  }
  const index=editing<0?custom.length:editing;
  custom[index]={name,icon:iconIndex,color:colorIndex};
  refreshStatuses();
  editor.close();
  last='';
  const id=builtInCount+index;
  if(editing>=0&&state.id===id)choose(id,state.mode,state.end);
  else choose(id);
};
removeButton.onclick=()=>{
  if(removeButton.textContent==='Удалить'){
    removeButton.textContent='Подтвердить удаление';
    return;
  }
  custom.splice(editing,1);
  refreshStatuses();
  editor.close();
  last='';
  if(state.id===builtInCount+editing)choose(0);
  else choose(state.id,state.mode,state.end,state.note);
};
function advance(now){
  if(!state.end || now<state.end)return;
  state.note='';
  state.end+=Math.floor((now-state.end)/(75*minute))*75*minute;
  while(now>=state.end){
    state.id=state.id===0?1:0;
    state.end+=(state.id===1?60:15)*minute;
  }
  save();
}
function save(){
  try{localStorage.setItem(key,JSON.stringify({...state,custom}))}catch{}
}
function choose(id,mode='off',end=0,note=''){
  state={id,mode,end,note};
  save();
  setEditor(null);
  render();
}
$('#prev').onclick=()=>choose((state.id+statuses.length-1)%statuses.length);
$('#next').onclick=()=>choose((state.id+1)%statuses.length);
function setEditor(mode){
  $('#until').hidden=mode!=='until';
  $('#timer').hidden=mode!=='timer';
  for(const button of document.querySelectorAll('[data-mode]')){
    button.setAttribute('aria-pressed',button.dataset.mode===(mode||state.mode));
  }
}
for(const button of document.querySelectorAll('[data-mode]')){
  button.onclick=()=>{
    const mode=button.dataset.mode;
    if(mode==='off')return choose(state.id,'off',0,state.note);
    setEditor(mode);
    if(mode==='until'){
      const input=$('#until input');
      input.value=clock(state.end||Date.now()+30*minute);
      input.focus();
    }else{
      $('#minutes').focus();
      $('#minutes').select();
    }
  };
}
$('#timer').onsubmit=event=>{
  event.preventDefault();
  const duration=$('#minutes').valueAsNumber;
  if(!Number.isInteger(duration)||duration<1||duration>1440)return;
  choose(state.id,'timer',Date.now()+duration*minute,state.note);
};
$('#until').onsubmit=event=>{
  event.preventDefault();
  setDeadline($('#until input').value);
};
function setDeadline(value){
  const [hours,minutes]=value.split(':').map(Number);
  const target=new Date();
  target.setHours(hours,minutes,0,0);
  if(target<=Date.now())target.setDate(target.getDate()+1);
  choose(state.id,'until',target.getTime(),state.note);
}
function clock(ms){
  return new Date(ms).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
}
function attach(joined){
  $('#magnetic').classList.toggle('joined',joined);
  $('#attach').setAttribute('aria-pressed',joined);
  $('#attach').textContent=joined?'Снять индикатор':'Прикрепить';
}
$('#attach').onclick=()=>attach(!$('#magnetic').classList.contains('joined'));
const appNote=$('#app-note');
const descriptions={
  personal:$('#app-summary').textContent,
  team:'Посмотрите, кто свободен, прежде чем идти к коллеге на другой этаж. Попробуйте поиск по имени или отделу.',
};
const tabs=document.querySelectorAll('.app-tabs button');
for(const tab of tabs){
  tab.onclick=()=>{
    for(const button of tabs){
      const selected=button===tab;
      button.setAttribute('aria-pressed',selected);
      $('#'+button.getAttribute('aria-controls')).hidden=!selected;
    }
    $('#app-summary').textContent=descriptions[tab.getAttribute('aria-controls')];
  };
}
const colleagues=[
  ['Анна Смирнова','Дизайн · 2 этаж',0],
  ['Михаил Орлов','Разработка · 3 этаж',1],
  ['Алина Ким','Аналитика · 2 этаж',2],
  ['Илья Волков','Разработка · 3 этаж',0]
];
function filterTeam(){
  const term=$('#find-colleague').value.trim().toLowerCase();
  const list=$('#roster');
  list.textContent='';
  for(const [name,department,id] of colleagues){
    if($('#free-only').checked&&id!==0)continue;
    if(!(name+' '+department).toLowerCase().includes(term))continue;
    const person=document.createElement('div');
    person.className='person';
    person.innerHTML='<div>'+name+'<small>'+department+'</small></div><span><b style="--accent:'+statuses[id][1]+'"></b>'+statuses[id][0]+'</span>';
    list.append(person);
  }
  $('#empty-roster').hidden=list.children.length>0;
}
$('#find-colleague').oninput=$('#free-only').onchange=filterTeam;
appNote.oninput=()=>{
  state.note=appNote.value;
  save();
  render();
};
$('#clear-note').onclick=()=>{
  appNote.value='';
  appNote.oninput();
  appNote.focus();
};
let last='';
let lastFieldColor='';
function render(){
  const now=Date.now();
  advance(now);
  const {id,end,mode}=state;
  const [name,color,light,icon]=statuses[id];
  const seconds=Math.ceil((end-now)/1000);
  const remaining=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  const subtitle=end?(mode==='until'?'до '+clock(end):'ещё '+remaining):'';
  const signature=JSON.stringify([id,subtitle,end,state.note]);
  if(last===signature)return;
  last=signature;
  if(appNote.value!==state.note)appNote.value=state.note;
  $('#clear-note').hidden=!state.note;
  $('#selected-status').textContent=name;
  $('#edit-status').hidden=id<builtInCount;
  document.documentElement.style.setProperty('--accent',color);
  document.documentElement.style.setProperty('--light',light);
  if(lastFieldColor!==color){
    lastFieldColor=color;
    requestAnimationFrame(()=>{
      if(compact.matches||reduced.matches)drawField(demoField,0);
    });
  }
  const current=$('#current');
  current.textContent=name;
  current.prepend(document.createElement('b'));
  const note=state.note.trim();
  for(const display of document.querySelectorAll('.display:not(#meeting .display)')){
    display.innerHTML='<div class="screen '+(id===2?'tea':'')+'"><svg viewBox="0 0 32 32">'+icon+'</svg><div><strong></strong>'+(subtitle?'<em>'+subtitle+'</em>':'')+'</div></div>';
    const label=display.querySelector('strong');
    label.textContent=note||name;
    if(note||id>=builtInCount){
      label.style.fontSize=Math.min(10,52/Array.from(label.textContent).length)+'em';
    }
  }
  const choices=$('#choices');
  Array.from(choices.children).forEach((btn,i)=>btn.setAttribute('aria-pressed',i===id));
  if(choices.dataset.selected!==String(id)){
    choices.dataset.selected=String(id);
    const active=choices.children[id];
    const top=active.offsetTop;
    if(top<choices.scrollTop||top+active.offsetHeight>choices.scrollTop+choices.clientHeight){
      choices.scrollTop=top-5;
    }
  }
  $('#timing').hidden=id===2;
  $('#info').textContent=end?'В '+clock(end)+' статус сменится на «'+statuses[id===0?1:0][0]+'» на '+(id?'15 минут.':'1 час.'):id===2?'Пауза продлится до ручной смены статуса.':'Выберите время, чтобы статус сменился автоматически.';
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const compact=matchMedia('(max-width:850px)');
const root=document.documentElement;
const clamp=value=>Math.max(0,Math.min(1,value));
function ease(value){
  const u=clamp(value);
  return u*u*(3-2*u);
}

// The call is an isolated demonstration. The visitor's timer keeps running.
const conference=$('.conference');
const callButton=$('#call');
$('#meeting .display').innerHTML=`
  <div class="screen">
    <svg viewBox="0 0 32 32"><rect x="2" y="7" width="19" height="18" rx="4"/><path d="M21 13l9-5v16l-9-5z"/></svg>
    <strong>На созвоне</strong>
  </div>`;
let paused=reduced.matches;
let callTime=0;
function showCall(ms){
  const phase=ms%11500;
  let step='idle';
  let label='Коллеги на связи';
  if(phase>=8800){
    step='left';
    label='Вы вышли из встречи';
  }else if(phase>=3000){
    step='talking';
    label='На созвоне';
  }else if(phase>=1600){
    step='joining';
    label='Подключение…';
  }
  if(conference.dataset.step===step)return;
  conference.dataset.step=step;
  const connected=step==='talking';
  conference.classList.toggle('connected',connected);
  $('#participants').textContent=connected?'3 участника':'2 участника';
  $('#call-status').textContent=label;
}
function setPaused(value){
  paused=value;
  callButton.textContent=paused?'Продолжить показ':'Приостановить показ';
}
callButton.onclick=()=>setPaused(!paused);
setPaused(paused);
// Keep the camera on the top hinge. Only the front housing counters the lid rotation.
const lid=$('.tilt-lid');
lid.innerHTML=layers(4,'<div class="lid-line"></div>')+product;
const unit=$('.tilt-lid .model');
const front=document.createElement('div');
front.className='pivot';
front.append(unit.querySelector('.solid:not(.back)'),unit.querySelector('.display'));
unit.append(front);
filterTeam();
setEditor(null);
render();
setInterval(render,500);
document.addEventListener('visibilitychange',render);

const angle=$('#angle');
const compensate=$('#compensate');
const playTilt=$('#play-tilt');
let enabled=true;
let playing=!reduced.matches;
let cycle=0;
let correction=0;
let inclination=0;
function setPlaying(value){
  playing=value;
  playTilt.textContent=playing?'Приостановить показ':'Продолжить показ';
}
setPlaying(playing);
playTilt.onclick=()=>setPlaying(!playing);
compensate.onclick=()=>{
  enabled=!enabled;
  compensate.setAttribute('aria-checked',enabled);
};
function showInclination(value){
  inclination=value;
  lid.style.transform='rotateX('+(-value)+'deg)';
  const degrees=Math.round(90+value);
  if(Number(angle.value)!==degrees)angle.value=degrees;
  const label=degrees+'°';
  if($('#degrees').textContent!==label)$('#degrees').textContent=label;
}
angle.onpointerdown=()=>setPlaying(false);
angle.oninput=()=>{
  setPlaying(false);
  showInclination(Number(angle.value)-90);
  cycle=Math.acos(1-2*inclination/45);
};
function updateTilt(dt){
  if(playing){
    cycle=(cycle+dt*Math.PI/5400)%(2*Math.PI);
    showInclination(22.5*(1-Math.cos(cycle)));
  }
  const target=enabled?inclination:0;
  const weight=reduced.matches?1:1-Math.exp(-dt/145);
  correction+=(target-correction)*weight;
  if(Math.abs(target-correction)<.015)correction=target;
  front.style.transform='rotateX('+correction+'deg)';
}
const mountObserver=new IntersectionObserver(entries=>{
  if(entries.some(entry=>entry.intersectionRatio>=.5)){
    mountObserver.disconnect();
    if(!reduced.matches)attach(true);
  }
},{threshold:.5});
mountObserver.observe($('#magnetic'));
$('#attach').addEventListener('click',()=>mountObserver.disconnect());

const hero=$('#hero');
const demo=$('#live');
const liveModel=$('#live .model');
const heroModel=$('#hero .model');
const pointer={x:0,y:0,active:false};
const cursor={x:0,y:0,strength:0};
const tilt={x:0,y:0};
const heroTilt={x:0,y:0};
// Move attached parts together, leaving each hinge and scroll transform intact.
const reactiveModels=[
  ['#side','#side .model',5],
  ['#meeting','#meeting .model',5],
  ['#socket','#socket .model',4],
  ['#wall','#wall .model',3],
  ['#magnetic','#magnetic',3],
  ['#hinge-demo','#hinge-demo .tilt-view',2],
  ['#laptop','#laptop .machine',2]
].map(([stage,target,range])=>({
  area:$(stage),model:$(stage+' .model'),target:$(target),range,x:0,y:0
}));
function followDisplays(weight){
  for(const item of reactiveModels){
    let x=0,y=0;
    if(pointer.active&&!reduced.matches&&visible(item.area)){
      const rect=item.model.getBoundingClientRect();
      if(rect.width>0&&rect.height>0){
        const dx=(pointer.x-rect.left)/rect.width*2-1;
        const dy=(pointer.y-rect.top)/rect.height*2-1;
        const strength=1-ease((Math.max(Math.abs(dx),Math.abs(dy))-.82)/.62);
        x=dx*strength;
        y=dy*strength;
      }
    }
    if(!x&&!y&&!item.x&&!item.y)continue;
    item.x+=(x-item.x)*weight;
    item.y+=(y-item.y)*weight;
    const distance=Math.hypot(item.x,item.y);
    if(distance<.001){
      item.x=item.y=0;
      item.target.style.rotate='';
    }else{
      item.target.style.rotate=(-item.y)+' '+item.x+' 0 '+(distance*item.range)+'deg';
    }
  }
}
addEventListener('pointermove',event=>{
  if(event.pointerType==='touch')return;
  if(!pointer.active){
    cursor.x=event.clientX;
    cursor.y=event.clientY;
  }
  pointer.active=true;
  pointer.x=event.clientX;
  pointer.y=event.clientY;
},{passive:true});
function release(){pointer.active=false}
document.addEventListener('pointerleave',release);
addEventListener('blur',release);
function follow(dt){
  const weight=1-Math.exp(-dt/105);
  cursor.x+=(pointer.x-cursor.x)*weight;
  cursor.y+=(pointer.y-cursor.y)*weight;
  cursor.strength+=((pointer.active&&!reduced.matches?1:0)-cursor.strength)*weight;
  followDisplays(weight);
  if(visible(demo))trackPointer(demo,liveModel,tilt,weight);
  if(!opening&&visible(hero))trackPointer(hero,heroModel,heroTilt,weight);
  liveModel.style.transform='translate3d('+tilt.x*6+'px,'+tilt.y*4+'px,0) rotateY('+tilt.x*5+'deg) rotateX('+(-4-tilt.y*4)+'deg)';
  if(!opening&&visible(hero))pose(1);
}
function trackPointer(stage,model,offset,weight){
  let aimX=0,aimY=0;
  if(pointer.active&&!reduced.matches){
    const box=stage.getBoundingClientRect();
    const x=(pointer.x-box.left-box.width/2)/(model.offsetWidth/2);
    const y=(pointer.y-box.top-box.height/2)/(model.offsetHeight/2);
    const proximity=1-ease((Math.max(Math.abs(x),Math.abs(y))-.9)/.34);
    aimX=x*proximity;
    aimY=y*proximity;
  }
  offset.x+=(aimX-offset.x)*weight;
  offset.y+=(aimY-offset.y)*weight;
}

// Each canvas is local to its section, below the opaque body of the device.
function surface(selector){
  const element=$(selector);
  const ctx=element.getContext('2d');
  const field={element,ctx,width:0,height:0};
  field.resize=()=>{
    const dpr=Math.min(devicePixelRatio,1.25);
    field.width=element.clientWidth;
    field.height=element.clientHeight;
    element.width=Math.round(field.width*dpr);
    element.height=Math.round(field.height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
  };
  return field;
}
const homeField=surface('#waves');
const demoField=surface('#demo-waves');
function attraction(dx,dy){
  return .14*cursor.strength*clamp(1-(dx*dx+dy*dy)/32400)**2;
}
function drawWave(field,time,alpha){
  const {ctx,width,height,element}=field;
  const box=element.getBoundingClientRect();
  const isDemo=field===demoField;
  const cx=cursor.x-box.left,cy=cursor.y-box.top;
  const phase=time*.00023;
  const rows=compact.matches?8:11;
  const step=Math.max(13,width/105);
  ctx.fillStyle=isDemo?statuses[state.id][1]:'#8594a9';
  for(let row=0;row<rows;row++){
    const v=row/rows;
    ctx.globalAlpha=alpha*(.08+.31*Math.sin(Math.PI*v));
    ctx.beginPath();
    for(let i=0;i<width+step;i+=step){
      const u=i/width;
      const wave=Math.sin(6*u+v*1.7+phase)*.063+Math.sin(9*u-2*v-phase)*.034;
      const x=i+2*Math.cos(v*7+phase+u*5);
      const y=height*((isDemo ? .55 : .71)+v*.19+wave-u*.085);
      const dx=cx-x,dy=cy-y;
      const pull=attraction(dx,dy);
      const px=x+dx*pull,py=y+dy*pull;
      const radius=.68+v*.54;
      ctx.moveTo(px+radius,py);
      ctx.arc(px,py,radius,0,Math.PI*2);
    }
    ctx.fill();
  }
}
function drawField(field,time,alpha=1){
  field.ctx.clearRect(0,0,field.width,field.height);
  if(alpha>0)drawWave(field,time,alpha);
}

let opening=root.classList.contains('opening');
let elapsed=0;
let turn=0;
let startBox;
let grains=[];
function pose(amount){
  const followAmount=amount*(1-ease(turn/.35));
  const x=heroTilt.x*followAmount;
  const y=heroTilt.y*followAmount;
  const roll=(-11+11*turn)*amount;
  const yaw=(-24+384*turn)*amount+6*x;
  const pitch=(-12+12*turn)*amount-5*y;
  heroModel.style.translate=(8*x)+'px '+(6*y)+'px';
  heroModel.style.transform='rotateZ('+roll+'deg) rotateY('+yaw+'deg) rotateX('+pitch+'deg)';
  hero.style.setProperty('--shine-x',(50+x*38)+'%');
  hero.style.setProperty('--shine-y',(50+y*38)+'%');
}
function scrollFraction(selector){
  if(compact.matches||reduced.matches)return 0;
  const box=$(selector).getBoundingClientRect();
  return clamp(-box.top/Math.max(1,box.height-innerHeight));
}
function scrollScene(){
  turn=scrollFraction('#home');
  if(!opening)pose(1);
  const mac=scrollFraction('#mac');
  $('.machine').style.transform='rotateX(-10deg) rotateY('+(-36+75*mac)+'deg) rotateX(10deg)';
}

// Particles settle onto the exact front-face bounds. A feathered reveal passes
// over the actual 3D model before the same model moves into its scroll pose.
function seed(){
  pose(0);
  hero.style.transform='translateX(-20vw)';
  const rect=heroModel.getBoundingClientRect();
  const canvasRect=homeField.element.getBoundingClientRect();
  startBox={
    x:rect.left-canvasRect.left,
    y:rect.top-canvasRect.top,
    maskOrigin:rect.left-hero.getBoundingClientRect().left,
    w:rect.width,h:rect.height
  };
  grains=[];
  const spacing=Math.max(6,rect.width/114);
  for(let row=0;row<rect.height;row+=spacing){
    for(let col=0;col<rect.width;col+=spacing){
      const u=(col+Math.random()*spacing)/rect.width;
      const v=(row+Math.random()*spacing)/rect.height;
      const edgeX=Math.max(0,Math.abs(u-.5)-.46);
      const edgeY=Math.max(0,Math.abs(v-.5)*.39-.155);
      if(edgeX*edgeX+edgeY*edgeY>.0016)continue;
      const screen=u>.13&&u<.87&&v>.115&&v<.86;
      grains.push({u,v,screen,
        dx:(Math.random()-.5)*homeField.width*.92,
        dy:(Math.random()-.5)*homeField.height*.85,
        delay:.34*u+Math.random()*.32,
        size:spacing*(.14+Math.random()*.24)
      });
    }
  }
}
function drawAssembly(t){
  const {x,y,w,h,maskOrigin}=startBox;
  const ctx=homeField.ctx;
  const move=ease((t-2.15)/1.44);
  const copy=ease((t-2.64)/.94);
  const edge=(t-1.11)/.93;
  const left=maskOrigin+(edge-.18)*w;
  const right=maskOrigin+(edge+.18)*w;
  hero.style.maskImage=edge<1.2?'linear-gradient(to right,black '+left+'px,transparent '+right+'px)':'none';
  hero.style.transform='translateX('+(-20*(1-move))+'vw)';
  hero.style.setProperty('--body-opacity',ease((t-.86)/.4));
  hero.style.setProperty('--shadow-opacity',ease((t-1.58)/.96));
  root.style.setProperty('--copy-opacity',copy);
  root.style.setProperty('--copy-visibility',copy>0?'visible':'hidden');
  pose(move);
  drawField(homeField,t*1000,copy);
  if(t>2.35)return;
  ctx.globalAlpha=1;
  const bounds=homeField.element.getBoundingClientRect();
  for(const grain of grains){
    const spread=(1-clamp((t-grain.delay)/1.12))**3;
    const strength=ease((t-grain.delay*.55)/.4)*(1-ease((edge-grain.u+.12)/.37));
    if(strength<.01)continue;
    const px=x+grain.u*w+grain.dx*spread;
    const py=y+grain.v*h+grain.dy*spread;
    ctx.globalAlpha=strength*.78;
    ctx.fillStyle=grain.screen?'#202737':'#9ba6b7';
    const dx=cursor.x-bounds.left-px,dy=cursor.y-bounds.top-py;
    const pull=attraction(dx,dy)*(1-ease((t-1.05)/.7));
    ctx.fillRect(px+dx*pull,py+dy*pull,grain.size*1.6,grain.size*1.6);
  }
}
function finishOpening(){
  opening=false;
  grains=[];
  root.classList.remove('opening');
  hero.style.maskImage='';
  hero.style.transform='';
  pose(1);
}
function resize(){
  homeField.resize();
  demoField.resize();
  if(opening){
    if(reduced.matches||compact.matches)finishOpening();
    else seed();
  }
  scrollScene();
  drawField(homeField,0,opening?0:1);
  drawField(demoField,0);
}
function visible(element){
  const rect=element.getBoundingClientRect();
  return rect.bottom>0&&rect.top<innerHeight;
}
let lastFrame=0;
let lastPaint=-Infinity;
function animate(now){
  const dt=Math.min(64,now-lastFrame);
  lastFrame=now;
  follow(dt);
  const paint=now-lastPaint>=32;
  if(paint)lastPaint=now;
  const still=reduced.matches||compact.matches;
  const time=still?0:elapsed;
  if(opening){
    elapsed+=dt*(scrollY>0?3.5:1);
    if(paint)drawAssembly(elapsed/1000);
    if(elapsed>=3590)finishOpening();
  }else{
    elapsed+=dt;
    if(paint&&!still&&visible(homeField.element))drawField(homeField,time);
  }
  if(paint&&!still&&visible(demoField.element))drawField(demoField,time);
  if(visible($('#hinge-demo')))updateTilt(dt);
  const callBox=conference.getBoundingClientRect();
  if(!paused&&callBox.top<innerHeight*.85&&callBox.bottom>innerHeight*.25){
    callTime+=dt;
    showCall(callTime);
  }
  requestAnimationFrame(animate);
}
resize();
addEventListener('scroll',scrollScene,{passive:true});
addEventListener('resize',resize);
reduced.addEventListener('change',()=>{
  setPaused(reduced.matches);
  setPlaying(!reduced.matches);
  resize();
});
requestAnimationFrame(animate);

const photos=document.querySelectorAll('#office .photo');
const captions=document.querySelectorAll('#office .caption');
const photoArea=$('#office .photos');
let scene=0;
function changeScene(direction){
  scene=(scene+direction+photos.length)%photos.length;
  photos.forEach((photo,index)=>{
    const selected=index===scene;
    for(const element of [photo,captions[index]]){
      element.classList.toggle('active',selected);
      element.setAttribute('aria-hidden',!selected);
    }
  });
  $('#scene-position').textContent=(scene+1)+' / '+photos.length;
}
$('#scene-prev').onclick=()=>changeScene(-1);
$('#scene-next').onclick=()=>changeScene(1);
$('#office').addEventListener('keydown',event=>{
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
    event.preventDefault();
    changeScene(event.key==='ArrowLeft'?-1:1);
  }
});
let swipeStart=null;
photoArea.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0)return;
  photoArea.setPointerCapture(event.pointerId);
  swipeStart={id:event.pointerId,x:event.clientX,y:event.clientY};
});
photoArea.addEventListener('pointerup',event=>{
  if(!swipeStart||event.pointerId!==swipeStart.id)return;
  const dx=event.clientX-swipeStart.x;
  const dy=event.clientY-swipeStart.y;
  swipeStart=null;
  if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.4)changeScene(dx<0?1:-1);
});
photoArea.addEventListener('pointercancel',()=>{swipeStart=null});

const orderDialog=$('#order');
// Aggregate only, no cookies, visitor IDs, contact fields or raw referrers.
const oreolMetric=(()=>{
  const tag=(new URLSearchParams(location.search).get('utm_source')||'').toLowerCase();
  const source=tag==='qr'?'qr':['tg','telegram'].includes(tag)||/^https?:\/\/(?:t\.me|(?:web\.)?telegram\.org)(?:\/|$)/i.test(document.referrer)?'tg':tag||document.referrer&&!document.referrer.startsWith(location.origin+'/')?'other':'direct';
  const seen=new Set();
  return event=>{
    if(location.protocol!=='https:'||seen.has(event))return;
    seen.add(event);
    fetch('/api/metric?event='+event+'&source='+source,{method:'POST',credentials:'omit',referrerPolicy:'origin',keepalive:true}).catch(()=>{});
  };
})();
oreolMetric('view');
const orderForm=$('#request');
const orderError=$('#order-error');
const backup=$('#mail-backup');
function clearOrderError(){
  backup.hidden=true;
  backup.removeAttribute('href');
  orderError.hidden=true;
}
orderForm.oninput=clearOrderError;
function offerEmail(payload){
  const text=['Имя: '+payload.name,'Контакт: '+payload.contact,'Количество: '+payload.quantity].join('\n');
  backup.href='mailto:oreol.preorder@gmail.com?subject='+encodeURIComponent('Предзаказ Oreol')+'&body='+encodeURIComponent(text);
  backup.hidden=false;
}
const sendOrder=$('#request button[type=submit]');
for(const button of document.querySelectorAll('.preorder')){
  button.onclick=()=>{
    $('#order-title').textContent='Предзаказ Oreol';
    orderForm.hidden=false;
    $('#thank-you').hidden=true;
    clearOrderError();
    orderDialog.showModal();
    oreolMetric('open');
  };
}
$('#order-close').onclick=()=>orderDialog.close();
let orderId;
let previousOrder;
orderForm.onsubmit=async event=>{
  event.preventDefault();
  if(sendOrder.disabled)return;
  const values=new FormData(orderForm);
  const payload={
    name:values.get('name').trim(),
    contact:values.get('contact').trim().replace(/^@(?=[^@]+@)/,''),
    quantity:Number(values.get('quantity')),
    website:values.get('website')
  };
  clearOrderError();
  $('#reply').value=payload.contact;
  sendOrder.disabled=true;
  for(const input of orderForm.querySelectorAll('input'))input.readOnly=true;
  sendOrder.textContent='Отправляем…';
  try{
    if(location.protocol==='file:'){
      orderError.textContent='Отправка доступна на опубликованном сайте.';
      orderError.hidden=false;
      return;
    }
    const body=JSON.stringify(payload);
    if(previousOrder!==body){
      orderId=crypto.randomUUID();
      previousOrder=body;
    }
    const response=await fetch('/api/preorder',{
      method:'POST',headers:{'Content-Type':'application/json','X-Order-Id':orderId},
      body,signal:AbortSignal.timeout(18000)
    });
    const isJson=response.headers.get('content-type')?.includes('application/json');
    const data=isJson?await response.json():null;
    if(!response.ok||data?.accepted!==true){
      const unavailable='Форма не подключена к серверу. Напишите нам в Telegram.';
      const messages={
        403:'Откройте сайт напрямую в браузере и повторите отправку.',
        404:unavailable,
        405:unavailable,
        409:'Почта для заявок ещё не активирована. Напишите нам в Telegram.',
        502:'Почтовый сервис не подтвердил отправку. Напишите нам в Telegram.',
        503:'Приём заявок временно недоступен. Попробуйте позже.',
        422:'Проверьте имя, контакт (@username или email) и количество от 1 до 999.',
        429:'Слишком много попыток. Попробуйте через минуту.'
      };
      orderError.textContent=messages[response.status]||(response.ok?unavailable:'Отправку подтвердить не удалось.');
      if(data?.code==='contact')orderError.textContent='Укажите Telegram в формате @username или email вида name@example.ru.';
      if(response.status===502&&data?.code)orderError.textContent+=' Код '+data.code;
      if(response.status===409||response.status>=500)offerEmail(payload);
      orderError.hidden=false;
      return;
    }
    oreolMetric('converted');
    previousOrder=null;
    orderForm.reset();
    orderForm.hidden=true;
    $('#order-title').textContent='Заявка сохранена';
    $('#thank-you').hidden=false;
  }catch{
    offerEmail(payload);
    orderError.textContent='Нет подтверждения отправки. Проверьте соединение или свяжитесь с нами в Telegram.';
    orderError.hidden=false;
  }finally{
    for(const input of orderForm.querySelectorAll('input'))input.readOnly=false;
    sendOrder.disabled=false;
    sendOrder.textContent='Отправить заявку ↗';
  }
};
