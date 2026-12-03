import './style.css';
import { World, WEATHER } from './world.js';
import { Game } from './game.js';
import { AudioEngine } from './audio.js';
import { TOWERS, towerStats, upgradeCost, waveSpec } from './rules.js';
import { showGraphicsError } from './graphics.js';

const byId=id=>document.getElementById(id);
const icon=name=>`<svg><use href="#i-${name}"/></svg>`;
let selectedSlot=null;
let buildType='pea';
let game;
let toastTimer;
let lastResult=null;
let helpPaused=false;

function plantArt(type) {
  const color=type==='pea'?'#b5cd70':type==='mortar'?'#efb96b':'#93d7e1';
  const back=type==='pea'?'#8ea958':type==='mortar'?'#df924d':'#65a7b4';
  return `<svg class="plant-art" viewBox="0 0 64 70" aria-hidden="true"><ellipse cx="31" cy="64" rx="24" ry="4" fill="#45653d15"/><path d="M31 60V35" fill="none" stroke="#668649" stroke-width="6"/><ellipse cx="20" cy="55" rx="14" ry="5" fill="#8ba653" transform="rotate(22 20 55)"/><ellipse cx="43" cy="58" rx="14" ry="5" fill="#6b914d" transform="rotate(-23 43 58)"/>${type==='mortar'?'<circle cx="24" cy="24" r="21" fill="#e19a55"/>':''}<ellipse cx="29" cy="28" rx="21" ry="19" fill="${color}"/><path d="M28 10Q27 0 36 2Q39 9 28 10" fill="#6b914d"/><path d="M39 24 58 22v18L39 39Z" fill="${color}"/><ellipse cx="56" cy="31" rx="6" ry="10" fill="${back}"/><ellipse cx="57" cy="31" rx="3" ry="6" fill="#426a50"/><ellipse cx="27" cy="25" rx="2.2" ry="3.5" fill="#354d35"/><circle cx="27.5" cy="24" r=".8" fill="white"/><ellipse cx="25" cy="34" rx="4" ry="2" fill="${type==='frost'?'#76bfc9':'#dfb77b'}"/>${type==='frost'?'<path d="m31 2 5 7-5 8-5-8Z" fill="#ceeff5"/>':''}</svg>`;
}

byId('plant-cards').innerHTML=Object.entries(TOWERS).map(([type,config],index)=>`<button class="plant-card ${type===buildType?'active':''}" data-tower="${type}" aria-pressed="${type===buildType}">${plantArt(type)}<strong>${config.name}</strong><small>${config.subtitle}</small><span class="cost">✦ ${config.cost}</span><kbd>${index+1}</kbd></button>`).join('');

function notice(message) {
  byId('toast').textContent=message;
  byId('toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>byId('toast').classList.remove('visible'),3200);
}

function render() {
  if(!game) return;
  const state=game.state;
  const active=state.status==='playing';
  const terminal=['won','lost'].includes(state.status);
  byId('energy').textContent=Math.floor(state.energy);
  byId('lives').textContent=state.lives;
  byId('wave').textContent=String(Math.min(6,active||terminal?state.wave:state.wave+1)).padStart(2,'0');
  byId('phase').textContent=state.paused?'时光暂停':state.status==='won'?'小岛已守护':state.status==='lost'?'防线失守':active?'守护进行中':'准备布防';
  byId('kills').textContent=`击退 ${state.kills}`;
  const airborne=active?game.enemies.filter(enemy=>enemy.flying && enemy.hp>0).length:0;
  const briefing=active || terminal?'':waveSpec(state.wave+1).briefing;
  byId('enemy-count').textContent=active?`已出现 ${game.spawned} / ${game.spec.count} · 存活 ${game.enemies.length}${airborne?` · 飞行 ${airborne}`:''}`:terminal?`共击退 ${state.kills} 只敌人`:briefing;
  document.querySelectorAll('.wave-track i').forEach((item,index)=>{item.className=index<state.wave-(active?1:0)?'done':index===(active?state.wave-1:state.wave)?`current ${active&&!state.paused?'pulse':''}`:'';});
  byId('start-wave').disabled=active||terminal;
  byId('start-label').textContent=terminal?(state.status==='won'?'小岛安然无恙':'防线失守'):active?(state.paused?'战斗已暂停':'守护进行中'):state.wave===0?'迎接第一波':`迎接第 ${state.wave+1} 波`;
  byId('start-caption').textContent=terminal?'重新开始，再守一束光':active?`第 ${state.wave} / 6 波 · ${game.enemies.length} 只敌人在途中`:briefing;
  byId('speed').textContent=`${state.speed}×`;
  byId('speed').setAttribute('aria-label',`切换到${state.speed===1?'二':'一'}倍速`);
  byId('pause').innerHTML=icon(state.paused?'play':'pause');
  byId('pause').setAttribute('aria-label',state.paused?'继续':'暂停');
  byId('pause').classList.toggle('is-active',state.paused);
  document.querySelectorAll('[data-tower]').forEach(button=>{button.classList.toggle('active',button.dataset.tower===buildType);button.classList.toggle('unaffordable',state.energy<TOWERS[button.dataset.tower].cost);button.setAttribute('aria-pressed',String(button.dataset.tower===buildType));});
  const tower=state.towers.find(item=>item.slot===selectedSlot);
  byId('selection').hidden=!tower;
  if(tower) {
    const stats=towerStats(tower);
    byId('plant-name').textContent=stats.name;
    byId('plant-level').textContent=`Lv. ${tower.level}`;
    byId('plant-desc').textContent=stats.subtitle;
    byId('plant-damage').textContent=Math.round(stats.damage);
    byId('plant-range').textContent=stats.range.toFixed(1);
    byId('plant-interval').textContent=`${stats.interval.toFixed(2)}s`;
    byId('upgrade').textContent=tower.level>=3?'✦ 已达最高等级':`强化到 Lv.${tower.level+1}  ·  ✦ ${upgradeCost(tower)}`;
    byId('upgrade').disabled=tower.level>=3||state.energy<upgradeCost(tower)||terminal;
    world.select(selectedSlot,stats.range);
  }
  if(terminal && lastResult!==state.status) {lastResult=state.status;showResult();}
}

let world;
let renderingFailed=false;
function failRendering(error) {
  renderingFailed=true;
  if(game) game.state.paused=true;
  console.error(error);
  showGraphicsError(error);
}
try {
  world=new World(byId('world'));
  const audio=new AudioEngine();
  game=new Game(world,audio,render,notice);
  world.onThunder=()=>audio.play('thunder');
  if(import.meta.env.DEV) window.__lightbean={game,world};
  render();

  document.querySelectorAll('[data-tower]').forEach(button=>button.addEventListener('click',()=>chooseTower(button.dataset.tower)));
  document.querySelectorAll('[data-weather]').forEach(button=>button.addEventListener('click',()=>{
    const mode=button.dataset.weather;
    world.setWeather(mode);
    document.querySelectorAll('[data-weather]').forEach(item=>{item.classList.toggle('active',item===button);item.setAttribute('aria-pressed',String(item===button));});
    document.body.classList.toggle('storm-theme',mode==='storm');
    byId('atmosphere').textContent={sun:'暮色降临 · 灯火初燃',rain:'夜雨渐起 · 雾锁石径',storm:'风卷浪涌 · 守住微光'}[mode];
    notice(`${WEATHER[mode].label}已到来`);
  }));
  byId('start-wave').addEventListener('click',()=>game.startWave());
  byId('pause').addEventListener('click',togglePause);
  byId('speed').addEventListener('click',()=>{game.state.speed=game.state.speed===1?2:1;render();});
  byId('upgrade').addEventListener('click',()=>game.upgrade(selectedSlot));
  byId('inspect').addEventListener('click',()=>{world.inspect(selectedSlot);notice('拖动环绕观察，滚轮可继续靠近 · F 返回全景');});
  byId('overview').addEventListener('click',()=>{world.overview();clearSelection();});
  byId('scenery-inspect').addEventListener('click',()=>{clearSelection();notice(world.inspectScenery());});
  byId('close-selection').addEventListener('click',clearSelection);
  byId('zoom-in').addEventListener('click',()=>zoom(0.8));
  byId('zoom-out').addEventListener('click',()=>zoom(1.25));
  byId('sound').addEventListener('click',async()=>{try{const enabled=await audio.toggle();byId('sound-state').textContent=enabled?'音效开':'音效关';byId('sound').classList.toggle('is-active',enabled);byId('sound').setAttribute('aria-pressed',String(enabled));byId('sound').setAttribute('aria-label',enabled?'关闭音效':'开启音效');byId('sound').title=enabled?'关闭音效':'开启音效';audio.play('build');}catch{notice('当前浏览器暂时无法启用音效');}});
  byId('restart').addEventListener('click',()=>{
    helpPaused=game.state.paused;
    game.state.paused=true;
    showModal(`<div class="eyebrow">重新启程</div><h2>再守一次小岛？</h2><p>本局进度会清空，已选择的天气会保留。</p><button id="confirm-restart" class="modal-action">重新开始</button>`);
    byId('confirm-restart').addEventListener('click',restart);
    render();
  });
  byId('help').addEventListener('click',()=>{
    helpPaused=game.state.paused;
    game.state.paused=true;
    showModal(`<div class="eyebrow">欢迎来到暮光小岛</div><h2>守住海风中的城堡。</h2><p>虫群从紫色石环奔向城门。六波攻势逐渐加入疾行虫、重甲虫与飞翼虫，最后迎战虫王；每秒获得 4 点能量，击退敌人也会获得能量。</p><p>光豆射手与霜蓝铃兰可以对空，烈焰花蕾只轰炸地面。第 3 波起注意天空，混搭火力并及时升级。岛边有游人和野餐区，海上还有海豚、鲨鱼、鲸鱼和飞鸟编队，用叶片按钮近看它们。</p><ul><li><span>种植植物</span><span>选卡片 → 点空位</span></li><li><span>升级 / 观察</span><span>点已种植的植物</span></li><li><span>环绕 / 缩放</span><span>拖动 / 滚轮或双指</span></li><li><span>开始 / 暂停</span><span>空格</span></li><li><span>选择植物 / 返回全景</span><span>1 2 3 / F</span></li></ul><button class="modal-action" id="help-done">去守护小岛</button>`);
    byId('help-done').addEventListener('click',closeModal);
    render();
  });
  byId('close-modal').addEventListener('click',closeModal);
  byId('modal').addEventListener('click',event=>{if(event.target===byId('modal'))closeModal();});
  let down=null;
  const canvas=world.renderer.domElement;
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    const error=new Error('WebGL context lost');
    error.code='CONTEXT_LOST';
    failRendering(error);
  });
  canvas.addEventListener('pointerdown',event=>{if(event.button===0)down={x:event.clientX,y:event.clientY};});
  canvas.addEventListener('pointerup',event=>{
    if(!down || event.button!==0) return;
    const distance=Math.hypot(event.clientX-down.x,event.clientY-down.y);
    down=null;
    if(distance>6 || !byId('modal').hidden) return;
    const slot=world.pick(event.clientX,event.clientY,[...game.towerModels.values()]);
    if(slot===null) {clearSelection();return;}
    const occupied=game.state.towers.find(tower=>tower.slot===slot);
    if(occupied) {selectedSlot=slot;world.select(slot,towerStats(occupied).range);render();}
    else if(buildType) {
      const result=game.build(slot,buildType);
      if(result.ok) {selectedSlot=slot;render();}
    } else notice('先选择下方的一株植物');
  });
  canvas.addEventListener('pointercancel',()=>{down=null;});
  world.controls.addEventListener('start',()=>{world.cameraMove=null;});
  canvas.addEventListener('pointermove',event=>{if(down)return;const slot=world.pick(event.clientX,event.clientY,[...game.towerModels.values()]);canvas.style.cursor=slot===null?'grab':'pointer';});
  window.addEventListener('keydown',event=>{
    if(event.repeat || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement || event.target.isContentEditable) return;
    if(event.code==='Escape') {if(!byId('modal').hidden)closeModal();else clearSelection();return;}
    if(!byId('modal').hidden)return;
    if(event.code==='Space') {event.preventDefault();if(game.state.status==='ready')game.startWave();else togglePause();}
    if(['Digit1','Digit2','Digit3'].includes(event.code)) chooseTower(Object.keys(TOWERS)[Number(event.code.slice(-1))-1]);
    if(event.code==='KeyF') {world.overview();clearSelection();}
  });
  document.addEventListener('visibilitychange',()=>{previous=performance.now();if(document.hidden && game.state.status==='playing'){game.state.paused=true;render();}});
  let previous=performance.now();
  function frame(now) {
    if(renderingFailed) return;
    const delta=Math.min((now-previous)/1000,0.05);
    previous=now;
    try {
      game.update(delta);
      world.update(delta);
    } catch(error) { failRendering(error);return; }
    requestAnimationFrame(frame);
  }
  world.update(0);
  requestAnimationFrame(frame);
  setTimeout(()=>{if(renderingFailed)return;byId('loading').style.opacity='0';setTimeout(()=>{if(!renderingFailed)byId('loading')?.remove();},650);},300);
} catch(error) {
  failRendering(error);
}

function chooseTower(type) {buildType=type;clearSelection();render();notice(`已选择${TOWERS[type].name} · 点击岛上的圆形空位种植`);}
function clearSelection() {selectedSlot=null;world.select(null);byId('selection').hidden=true;}
function togglePause() {if(['won','lost'].includes(game.state.status))return;game.state.paused=!game.state.paused;render();}
function zoom(factor) {world.cameraMove=null;const offset=world.camera.position.clone().sub(world.controls.target);const distance=Math.min(world.controls.maxDistance,Math.max(world.controls.minDistance,offset.length()*factor));world.camera.position.copy(world.controls.target).add(offset.setLength(distance));world.controls.update();}
function showModal(content) {byId('modal-content').innerHTML=content;byId('modal').hidden=false;document.querySelector('.modal-card').focus();}
function closeModal() {byId('modal').hidden=true;if(!['won','lost'].includes(game.state.status))game.state.paused=helpPaused;render();}
function restart() {lastResult=null;selectedSlot=null;world.select(null);game.reset();world.overview();byId('modal').hidden=true;notice('海风依旧。新的防线从这里开始。');}
function showResult() {
  const won=game.state.status==='won';
  showModal(`<div class="modal-emblem">${won?'✦':'◇'}</div><div class="eyebrow">${won?'六波虫潮，全数守住':'城堡需要你'}</div><h2>${won?'微光不熄，小岛无恙。':'下一次，守得更远。'}</h2><p>${won?'海风穿过叶梢，城堡的窗灯依然温暖。感谢你守护了这座小岛。':'用光豆射手和霜蓝铃兰拦截飞翼虫，把烈焰花蕾放在弯道旁处理重甲虫。及时升级，才能扛住混合虫潮。'}</p><div class="result-stats">${game.state.kills} <small>击退</small>　${game.state.lives} <small>城堡生命</small></div><button id="play-again" class="modal-action">再守一次小岛</button>`);
  byId('play-again').addEventListener('click',restart);
}
