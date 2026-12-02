import * as THREE from 'three';

export function createGameRenderer() {
  const requested=new URLSearchParams(location.search).get('quality');
  const low=requested==='low' || (requested!=='high' && matchMedia('(pointer: coarse)').matches);
  const profiles=low?['low']:['high','low'];
  const failures=[];
  for(const profile of profiles) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=1;
    const options={antialias:profile==='high',powerPreference:profile==='high'?'high-performance':'default',alpha:false,depth:true,stencil:false};
    let context;
    try { context=canvas.getContext('webgl2',options); }
    catch(error) { failures.push(error.message); }
    if(!context) { failures.push(`${profile}: WebGL 2 context unavailable`);continue; }
    let renderer;
    try { renderer=new THREE.WebGLRenderer({canvas,context,...options}); }
    catch(error) { context.getExtension('WEBGL_lose_context')?.loseContext();throw error; }
    const hdr=renderer.extensions.has('EXT_color_buffer_float');
    return {renderer,profile:hdr?profile:'low',hdr};
  }
  const probe=document.createElement('canvas');
  let legacy;
  try { legacy=probe.getContext('webgl') || probe.getContext('experimental-webgl'); }
  catch(error) { failures.push(error.message); }
  legacy?.getExtension('WEBGL_lose_context')?.loseContext();
  const error=new Error(failures.join('; '));
  error.code=legacy?'WEBGL2_UNAVAILABLE':'GRAPHICS_UNAVAILABLE';
  throw error;
}

export function showGraphicsError(error) {
  const messages={
    WEBGL2_UNAVAILABLE:['当前浏览器未能启用 WebGL 2','游戏需要 WebGL 2。请尝试在系统浏览器打开；如果仍失败，请更新系统和浏览器。'],
    GRAPHICS_UNAVAILABLE:['浏览器未能启用 3D 图形','可能是应用内浏览器限制、图形资源不足或设备不支持。请关闭其他游戏页面后重试。'],
    CONTEXT_LOST:['3D 图形连接已中断','浏览器回收了图形资源。请关闭其他游戏页面，选择低画质重新进入。'],
    INIT_FAILED:['小岛启动遇到问题','请低画质重试。如果仍然失败，请把下方诊断信息发给开发者。'],
  };
  const code=Object.prototype.hasOwnProperty.call(messages,error.code)?error.code:'INIT_FAILED';
  const [title,message]=messages[code];
  let panel=document.getElementById('loading');
  if(!panel) { panel=document.createElement('div');panel.id='loading';document.getElementById('app').appendChild(panel); }
  panel.style.opacity='1';
  panel.className='graphics-error';
  panel.setAttribute('role','alert');
  panel.innerHTML='<strong></strong><p class="graphics-message"></p><p class="graphics-browser-tip">微信 / QQ 内打开时，请点右上角「…」，选择在 Safari 或系统浏览器打开。</p><div class="graphics-actions"><a href="./game.html?quality=low">低画质重试</a><a href="./">返回游戏大厅</a></div><details><summary>查看诊断信息（可截图反馈）</summary><pre id="graphics-diagnostics"></pre></details>';
  panel.querySelector('strong').textContent=title;
  panel.querySelector('.graphics-message').textContent=message;
  panel.querySelector('#graphics-diagnostics').textContent=[
    `Code: ${code}`,
    `Detail: ${error.message || String(error)}`,
    `Browser: ${navigator.userAgent}`,
    `Quality: ${new URLSearchParams(location.search).get('quality') || 'auto'}`,
    `Build: ${__BUILD_ID__}`,
  ].join('\n');
}
