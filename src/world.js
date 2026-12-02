import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SLOTS } from './rules.js';
import { createGameRenderer } from './graphics.js';
import { detailedRock, updateNature } from './nature.js';
import { mesh, ball, cylinder, material, tree, lighthouse, stoneLantern, brazier, ruinPillar, mushroom } from './models.js';

export const WEATHER = {
  sun: { label: '暮色', sky: 0x101722, fog: 0x162029, sun: 1.8, ambient: 1.3, rain: 0, wind: 0.45, sea: 0x173e49 },
  rain: { label: '细雨', sky: 0x0d151e, fog: 0x131f27, sun: 0.9, ambient: 1.12, rain: 450, wind: 0.85, sea: 0x143640 },
  storm: { label: '风暴', sky: 0x070c14, fog: 0x0b141c, sun: 0.35, ambient: 0.88, rain: 1000, wind: 2.8, sea: 0x0d2832 },
};

function makeMottleTexture(base, tones, seed=1) {
  const size=256;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const context=canvas.getContext('2d');
  context.fillStyle=base;
  context.fillRect(0,0,size,size);
  let value=seed*9301;
  const random=()=>{value=(value*9301+49297)%233280;return value/233280;};
  for(let index=0;index<950;index++) {
    context.globalAlpha=0.06+random()*0.16;
    context.fillStyle=tones[Math.floor(random()*tones.length)];
    context.beginPath();
    context.ellipse(random()*size,random()*size,1+random()*9,0.6+random()*4,random()*Math.PI,0,Math.PI*2);
    context.fill();
  }
  context.globalAlpha=1;
  const texture=new THREE.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

function makeCobbleTexture() {
  const size=512;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const context=canvas.getContext('2d');
  context.fillStyle='#2a2722';
  context.fillRect(0,0,size,size);
  let value=17;
  const random=()=>{value=(value*1103515245+12345)%2147483648;return value/2147483648;};
  const stoneColors=['#615f57','#6d685e','#52544e','#787266','#5d5e56','#696156'];
  const columns=7;
  const rows=7;
  const cell=size/columns;
  for(let row=0;row<rows;row++) {
    for(let column=0;column<columns;column++) {
      const centerX=(column+0.5)*cell+(random()-0.5)*cell*0.3;
      const centerY=(row+0.5)*cell+(random()-0.5)*cell*0.3;
      const sides=5+Math.floor(random()*3);
      context.beginPath();
      for(let side=0;side<sides;side++) {
        const angle=side/sides*Math.PI*2;
        const radius=cell*(0.35+random()*0.08);
        const px=centerX+Math.cos(angle)*radius;
        const py=centerY+Math.sin(angle)*radius;
        if(side===0) context.moveTo(px,py); else context.lineTo(px,py);
      }
      context.closePath();
      context.fillStyle=stoneColors[Math.floor(random()*stoneColors.length)];
      context.fill();
      context.strokeStyle='#282720';
      context.lineWidth=4;
      context.stroke();
      context.strokeStyle='rgba(226,218,198,.2)';
      context.lineWidth=1.5;
      context.beginPath();
      context.arc(centerX-3,centerY-5,cell*0.24,Math.PI*1.05,Math.PI*1.72);
      context.stroke();
    }
  }
  context.globalAlpha=0.2;
  context.fillStyle='#192b2b';
  for(let index=0;index<30;index++) {
    context.beginPath();
    context.ellipse(random()*size,random()*size,8+random()*32,4+random()*12,random()*Math.PI,0,Math.PI*2);
    context.fill();
  }
  context.globalAlpha=1;
  const texture=new THREE.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=8;
  return texture;
}

function makeEnvironment(renderer) {
  const canvas=document.createElement('canvas');
  canvas.width=1024;
  canvas.height=512;
  const context=canvas.getContext('2d');
  const sky=context.createLinearGradient(0,0,0,512);
  sky.addColorStop(0,'#060b16');
  sky.addColorStop(0.45,'#17243a');
  sky.addColorStop(0.66,'#4b3b38');
  sky.addColorStop(0.8,'#171515');
  sky.addColorStop(1,'#080a0d');
  context.fillStyle=sky;
  context.fillRect(0,0,1024,512);
  for(const [x,y,radius,color] of [[400,318,150,'rgba(255,145,63,.6)'],[745,335,105,'rgba(255,187,99,.42)'],[170,330,80,'rgba(90,135,170,.22)']]) {
    const glow=context.createRadialGradient(x,y,0,x,y,radius);
    glow.addColorStop(0,color);
    glow.addColorStop(1,'rgba(0,0,0,0)');
    context.fillStyle=glow;
    context.fillRect(x-radius,y-radius,radius*2,radius*2);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.mapping=THREE.EquirectangularReflectionMapping;
  texture.colorSpace=THREE.SRGBColorSpace;
  const pmrem=new THREE.PMREMGenerator(renderer);
  const environment=pmrem.fromEquirectangular(texture).texture;
  texture.dispose();
  pmrem.dispose();
  return environment;
}

function makeGlowTexture() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const context=canvas.getContext('2d');
  const gradient=context.createRadialGradient(32,32,0,32,32,31);
  gradient.addColorStop(0,'rgba(255,246,205,1)');
  gradient.addColorStop(0.18,'rgba(255,210,135,.9)');
  gradient.addColorStop(0.5,'rgba(255,151,62,.25)');
  gradient.addColorStop(1,'rgba(255,120,35,0)');
  context.fillStyle=gradient;
  context.fillRect(0,0,64,64);
  return new THREE.CanvasTexture(canvas);
}

export class World {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(WEATHER.sun.sky);
    this.scene.fog = new THREE.FogExp2(WEATHER.sun.fog, 0.0062);
    const graphics=createGameRenderer();
    this.renderer = graphics.renderer;
    this.graphicsProfile = graphics.profile;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, graphics.profile==='low'?1:1.7));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);
    if(graphics.hdr && graphics.profile==='high') this.scene.environment=makeEnvironment(this.renderer);
    this.scene.environmentIntensity=0.8;
    this.camera = new THREE.PerspectiveCamera(39, 1, 0.1, 230);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 125;
    this.controls.minPolarAngle = Math.PI * 0.12;
    this.controls.maxPolarAngle = Math.PI * 0.43;
    this.controls.enablePan = true;
    this.controls.maxTargetRadius = 15;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.overview(false);
    this.ambient = new THREE.HemisphereLight(0x8fa5d3, 0x30201a, 1.25);
    this.scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight(0xaabbef, 1.8);
    this.sun.position.set(-12,24,15);
    this.sun.castShadow = true;
    const shadowSize=graphics.profile==='low'?1024:2048;
    this.sun.shadow.mapSize.set(shadowSize,shadowSize);
    Object.assign(this.sun.shadow.camera, { left:-23, right:23, top:23, bottom:-23, near:1, far:70 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.radius = 4;
    this.scene.add(this.sun);
    this.fill = new THREE.DirectionalLight(0xffa765,0.55);
    this.fill.position.set(14,7,-14);
    this.scene.add(this.fill);
    this.focusLight=new THREE.PointLight(0xffe0b2,0,5.5,2);
    this.scene.add(this.focusLight);
    this.flash = new THREE.PointLight(0xd4e4ff,0,120,0);
    this.flash.position.set(0,18,0);
    this.scene.add(this.flash);
    this.path = new THREE.CatmullRomCurve3([[12,-5],[8,-5],[4.8,-4],[4,0.7],[0,3],[-3.8,1.5],[-5,-2.8],[-9,-3],[-11,0],[-10,4.7]].map(([x,z])=>new THREE.Vector3(x,0.22,z)));
    this.pathLength = this.path.getLength();
    this.trees = [];
    this.clouds = [];
    this.slotMeshes = [];
    this.fires = [];
    this.fireLights = [];
    this.fireflySeeds = [];
    this.wetness = 0;
    this.makeIsland();
    this.makeSea();
    this.makeRain();
    this.weather = 'sun';
    this.weatherMix = { ...WEATHER.sun };
    if(graphics.hdr && graphics.profile==='high') {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene,this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(1,1),0.52,0.62,0.8);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
      this.gradePass=new ShaderPass({
        uniforms:{tDiffuse:{value:null},time:{value:0},resolution:{value:new THREE.Vector2(1,1)}},
        vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
        fragmentShader:`varying vec2 vUv;uniform sampler2D tDiffuse;uniform float time;uniform vec2 resolution;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        void main(){vec3 color=texture2D(tDiffuse,vUv).rgb;vec2 centered=vUv-.5;float vignette=smoothstep(.86,.24,length(centered*vec2(1.15,1.0)));color*=mix(.55,1.0,vignette);float luminance=dot(color,vec3(.299,.587,.114));color=mix(vec3(luminance),color,1.08);color.rgb+=vec3(.012,.002,-.011)*(1.0-vignette);color+=(hash(vUv*resolution+time)-.5)*.012;gl_FragColor=vec4(max(color,0.0),1.0);}`
      });
      this.composer.addPass(this.gradePass);
    }
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.clock = 0;
    this.nextLightning = 7;
    this.lightning = 0;
    this.resizeObserver = new ResizeObserver(()=>this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  makeIsland() {
    const outline = new THREE.Shape();
    for(let index=0;index<=96;index++) {
      const angle=index/96*Math.PI*2;
      const wobble=1+0.035*Math.sin(angle*5)+0.027*Math.cos(angle*7);
      const horizontal=Math.cos(angle)*14.3*wobble;
      const vertical=Math.sin(angle)*10.2*wobble;
      if(index===0) outline.moveTo(horizontal,vertical); else outline.lineTo(horizontal,vertical);
    }
    const grassTexture=makeMottleTexture('#364a35',['#23362a','#526344','#62704a','#1b2d24'],4);
    grassTexture.repeat.set(5,4);
    const cliffTexture=makeMottleTexture('#3b3630',['#24211d','#62594a','#4f483c','#1d1b18'],9);
    cliffTexture.repeat.set(7,2);
    const cliffMaterial=new THREE.MeshStandardMaterial({map:cliffTexture,color:0xb8ae9d,roughness:0.94,metalness:0.04});
    const grassMaterial=new THREE.MeshStandardMaterial({map:grassTexture,color:0xd8d9c2,roughness:0.9,metalness:0.03});
    const cliff=mesh(new THREE.ExtrudeGeometry(outline,{depth:1.5,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:0.5,bevelThickness:0.5,curveSegments:64}),cliffMaterial,this.scene,[0,-1.95,0]);
    cliff.rotation.x=-Math.PI/2;
    const grass=mesh(new THREE.ExtrudeGeometry(outline,{depth:0.27,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:0.24,bevelThickness:0.18}),grassMaterial,this.scene,[0,-0.35,0]);
    grass.rotation.x=-Math.PI/2;
    for(let index=0;index<18;index++) {
      const angle=index/18*Math.PI*2;
      const x=Math.cos(angle)*(10.5+Math.sin(index*2.7)*2.6);
      const z=Math.sin(angle)*(7.5+Math.cos(index*3.1)*2.1);
      const moss=mesh(new THREE.CircleGeometry(0.7+index%3*0.34,18),new THREE.MeshStandardMaterial({color:index%2?0x1c2f25:0x243a29,roughness:1,transparent:true,opacity:0.38,depthWrite:false}),this.scene,[x,0.02,z]);
      moss.rotation.x=-Math.PI/2;
      moss.rotation.z=angle;
    }
    const cobbleTexture=makeCobbleTexture();
    cobbleTexture.repeat.set(1.1,1.05);
    const pathCount=180;
    const vertices=[];
    const uvs=[];
    const indices=[];
    const borderPoints=[[],[]];
    for(let index=0;index<=pathCount;index++) {
      const progress=index/pathCount;
      const position=this.path.getPointAt(progress);
      const tangent=this.path.getTangentAt(progress);
      for(const [sideIndex,side] of [-1,1].entries()) {
        const x=position.x+tangent.z*side*1.06;
        const z=position.z-tangent.x*side*1.06;
        vertices.push(x,0.16,z);
        uvs.push(sideIndex,progress*9.5);
        borderPoints[sideIndex].push(new THREE.Vector3(x,0.18,z));
      }
      if(index<pathCount) {const offset=index*2;indices.push(offset,offset+2,offset+1,offset+1,offset+2,offset+3);}
    }
    const pathGeometry=new THREE.BufferGeometry();
    pathGeometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    pathGeometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    pathGeometry.setIndex(indices);
    pathGeometry.computeVertexNormals();
    const roadMaterial=new THREE.MeshStandardMaterial({map:cobbleTexture,color:0xbdbeb2,roughness:0.68,metalness:0.08,side:THREE.DoubleSide,envMapIntensity:1.2});
    const road=mesh(pathGeometry,roadMaterial,this.scene);
    road.castShadow=false;
    for(const points of borderPoints) this.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0x8c8066,transparent:true,opacity:0.65})));
    const puddleMaterial=new THREE.MeshPhysicalMaterial({color:0x07171d,roughness:0.09,metalness:0.5,transparent:true,opacity:0.66,envMapIntensity:1.7,clearcoat:1,clearcoatRoughness:0.08,depthWrite:false});
    for(let index=0;index<15;index++) {
      const progress=0.03+index/16;
      const position=this.path.getPointAt(progress);
      const tangent=this.path.getTangentAt(progress);
      const side=(index%3-1)*0.52;
      const puddle=mesh(new THREE.CircleGeometry(0.26+(index%4)*0.08,24),puddleMaterial,this.scene,[position.x+tangent.z*side,0.18,position.z-tangent.x*side],[1.8,1,0.7]);
      puddle.rotation.x=-Math.PI/2;
      puddle.rotation.z=index*1.7;
      puddle.castShadow=false;
    }
    SLOTS.forEach(([x,z],index)=>{
      const pad=new THREE.Group();
      pad.position.set(x,0.05,z);
      const stone=cylinder(pad,0x4b4e43,1.02,1.08,0.14,[0,0,0],40);
      stone.userData.slot=index;
      const runeMaterial=new THREE.MeshStandardMaterial({color:0x9b8154,emissive:0x9d5a22,emissiveIntensity:0.72,roughness:0.55,metalness:0.3});
      const ring=mesh(new THREE.TorusGeometry(0.83,0.035,8,48),runeMaterial,pad,[0,0.09,0]);
      ring.rotation.x=-Math.PI/2;
      ring.userData.slot=index;
      const plus=mesh(new THREE.BoxGeometry(0.4,0.018,0.07),0xd4bd8e,pad,[0,0.08,0]);
      plus.userData.slot=index;
      const plusCross=mesh(new THREE.BoxGeometry(0.07,0.018,0.4),0xd4bd8e,pad,[0,0.08,0]);
      plusCross.userData.slot=index;
      for(let marker=0;marker<8;marker++) {
        const angle=marker/8*Math.PI*2;
        const glyph=mesh(new THREE.BoxGeometry(0.12,0.025,0.18),runeMaterial,pad,[Math.cos(angle)*0.62,0.075,Math.sin(angle)*0.62]);
        glyph.rotation.y=-angle;
        glyph.userData.slot=index;
      }
      pad.userData.slot=index;
      this.scene.add(pad);
      this.slotMeshes.push(pad);
    });
    this.selection=mesh(new THREE.TorusGeometry(1.12,0.055,10,64),new THREE.MeshBasicMaterial({color:0xffd487}),this.scene,[0,0.18,0]);
    this.selection.rotation.x=-Math.PI/2;
    this.selection.visible=false;
    this.range=mesh(new THREE.RingGeometry(0.98,1,96),new THREE.MeshBasicMaterial({color:0xffc66f,transparent:true,opacity:0.32,side:THREE.DoubleSide,depthWrite:false}),this.scene,[0,0.14,0]);
    this.range.rotation.x=-Math.PI/2;
    this.range.visible=false;
    for(const [x,z,height] of [[-10.5,-6.7,2.6],[-8,-8,3],[-4,-8,2.4],[0,-8,3.1],[9,-7,2.6],[12,0,2.2],[11,5,3],[8,7,2.6],[3,8,2.8],[-3,8,2.4],[-11,7,2.4]]) {
      const item=tree(height,this.trees.length*113+29);
      item.position.set(x,0,z);
      this.scene.add(item);
      this.trees.push(item);
    }
    const mushroomMaterial=new THREE.MeshStandardMaterial({color:0xd39a59,emissive:0x6f3218,emissiveIntensity:0.38,roughness:0.48});
    for(let index=0;index<24;index++) {
      const angle=index/24*Math.PI*2+0.2;
      const radius=10.3+index%3*0.7;
      const x=Math.cos(angle)*radius;
      const z=Math.sin(angle)*(radius*0.73);
      if(this.path.getSpacedPoints(60).some(point=>Math.hypot(point.x-x,point.z-z)<1.35)) continue;
      const cluster=new THREE.Group();
      cluster.position.set(x,0.06,z);
      for(let stem=0;stem<2+index%3;stem++) {
        const item=mushroom(0.55+((index+stem)%3)*0.2);
        item.position.set((stem-1)*0.12,0,Math.sin(stem*2)*0.12);
        item.traverse(child=>{if(child.isMesh&&child.material&&child.material.color&&child.material.color.getHex()===0xd88a3e)child.material=mushroomMaterial;});
        cluster.add(item);
      }
      this.scene.add(cluster);
    }
    for(let index=0;index<68;index++) {
      const angle=index/68*Math.PI*2;
      const radius=0.98+Math.sin(index*1.7)*0.025;
      const x=Math.cos(angle)*14.3*radius;
      const z=Math.sin(angle)*10.2*radius;
      const rock=detailedRock(0.5+(index%4)*.15,index);
      rock.position.set(x,-.25,z);
      rock.scale.set(1.4,.9,1);
      rock.rotation.y=index*1.7;
      this.scene.add(rock);
    }
    const grassGeometry=new THREE.ConeGeometry(0.045,0.3,3);
    const grassBlades=new THREE.InstancedMesh(grassGeometry,new THREE.MeshStandardMaterial({color:0x5c7142,roughness:0.96,flatShading:true}),320);
    const grassDummy=new THREE.Object3D();
    let grassIndex=0;
    for(let index=0;index<105 && grassIndex<320;index++) {
      const x=Math.sin(index*127.1)*12.6;
      const z=Math.cos(index*311.7)*8.7;
      if(Math.pow(x/13,2)+Math.pow(z/9,2)>1) continue;
      if(this.path.getSpacedPoints(90).some(point=>Math.hypot(point.x-x,point.z-z)<1.4)) continue;
      if(SLOTS.some(([sx,sz])=>Math.hypot(sx-x,sz-z)<1.2)) continue;
      for(let leaf=0;leaf<3 && grassIndex<320;leaf++) {
        grassDummy.position.set(x+leaf*0.1,0.15,z);
        grassDummy.rotation.set((leaf-1)*0.16,index*1.3,(leaf-1)*0.36);
        grassDummy.scale.setScalar(0.85+(index%3)*0.17);
        grassDummy.updateMatrix();
        grassBlades.setMatrixAt(grassIndex,grassDummy.matrix);
        grassIndex++;
      }
      if(index%4===0) {
        const flowerMaterial=new THREE.MeshStandardMaterial({color:index%3===0?0xffd088:0xc7bda5,emissive:index%3===0?0xa86124:0x403728,emissiveIntensity:index%3===0?0.7:0.2,roughness:0.55});
        ball(this.scene, flowerMaterial,[x,0.33,z],[0.075,0.075,0.075]);
      }
    }
    grassBlades.count=grassIndex;
    grassBlades.instanceMatrix.needsUpdate=true;
    grassBlades.castShadow=false;
    this.scene.add(grassBlades);
    const home=lighthouse();
    home.position.set(-10,0.2,5.5);
    this.scene.add(home);
    const beacon=new THREE.PointLight(0xffc275,34,13,2);
    beacon.position.set(-10,3.5,5.5);
    this.scene.add(beacon);
    this.fireLights.push({light:beacon,base:34,phase:1.2});
    const beamPivot=new THREE.Group();
    beamPivot.position.set(-10,3.45,5.5);
    const beam=new THREE.Mesh(new THREE.ConeGeometry(1.35,15,28,1,true),new THREE.MeshBasicMaterial({color:0xffd69c,transparent:true,opacity:0.026,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
    beam.position.set(7.4,0,0);
    beam.rotation.z=Math.PI/2;
    beamPivot.add(beam);
    this.scene.add(beamPivot);
    this.beamPivot=beamPivot;
    for(const [progress,side,scale] of [[0.06,-1,0.82],[0.22,1,0.9],[0.37,-1,0.86],[0.53,1,0.8],[0.69,-1,0.92],[0.86,1,0.82]]) {
      const position=this.path.getPointAt(progress);
      const tangent=this.path.getTangentAt(progress);
      const lantern=stoneLantern();
      lantern.scale.setScalar(scale);
      lantern.position.set(position.x+tangent.z*side*1.72,0.13,position.z-tangent.x*side*1.72);
      lantern.rotation.y=Math.atan2(tangent.x,tangent.z);
      this.scene.add(lantern);
      const light=new THREE.PointLight(0xffbd7b,10,6.5,2);
      light.position.copy(lantern.position).add(new THREE.Vector3(0,1.15,0));
      this.scene.add(light);
      this.fireLights.push({light,base:10,phase:progress*17});
    }
    for(const [x,z,scale] of [[-3.7,4.9,1.02],[5.6,4.3,0.88]]) {
      const fire=brazier();
      fire.position.set(x,0.12,z);
      fire.scale.setScalar(scale);
      this.scene.add(fire);
      const light=new THREE.PointLight(0xffa65e,50,13,2);
      light.position.set(x,2.1,z);
      this.scene.add(light);
      this.fires.push({model:fire,light,base:50,phase:x*1.7+z});
      this.fireLights.push({light,base:50,phase:x*1.7+z});
    }
    for(const [x,z,height,rotation] of [[-3.8,-7.4,2.1,-0.2],[0.8,-8.2,1.7,0.35],[-8.3,-6.8,2.5,-0.15]]) {
      const pillar=ruinPillar(height,true);
      pillar.position.set(x,0.08,z);
      pillar.rotation.y=rotation;
      this.scene.add(pillar);
    }
    const wall=mesh(new THREE.BoxGeometry(4.1,1.25,0.55),0x46453c,this.scene,[-5.6,-0.2,-7.1]);
    wall.rotation.y=0.2;
    const brokenWall=mesh(new THREE.DodecahedronGeometry(0.72,0),0x4b493f,this.scene,[-3.25,0.45,-7.2],[1.2,0.8,0.55]);
    brokenWall.rotation.set(0.2,0.4,0.35);
    for(const [x,z,size,seed] of [[9.7,6.5,.85,3],[10.9,6.1,.5,5],[-11.7,-5.1,.9,7],[-11.3,-4.3,.4,8],[2.2,8.5,.65,2]]) {
      const rock=detailedRock(size,seed);
      rock.position.set(x,.15,z);
      rock.rotation.y=seed*1.7;
      this.scene.add(rock);
    }
    const spawn=mesh(new THREE.TorusGeometry(0.9,0.11,12,40),new THREE.MeshStandardMaterial({color:0x5e456c,emissive:0x6e3c92,emissiveIntensity:1.1,roughness:0.4}),this.scene,[12,0.13,-5]);
    spawn.rotation.x=-Math.PI/2;
    const portalLight=new THREE.PointLight(0x8152a4,22,7,2);
    portalLight.position.set(12,1.2,-5);
    this.scene.add(portalLight);
    for(let index=0;index<6;index++) {
      const angle=index/6*Math.PI*2;
      const rock=detailedRock(.45,index+1);
      rock.position.set(12+Math.cos(angle),.25,-5+Math.sin(angle));
      rock.scale.set(.7,1.5,.7);
      rock.rotation.y=angle;
      this.scene.add(rock);
    }
    for(let index=0;index<6;index++) {
      const cloud=new THREE.Group();
      const cloudMaterial=new THREE.MeshStandardMaterial({color:0x68747a,roughness:1,transparent:true,opacity:0.18,depthWrite:false});
      for(let puff=0;puff<4;puff++) ball(cloud,cloudMaterial,[(puff-1.5)*1.3,Math.sin(puff*2)*0.2,0],[1.45,0.55+puff%2*0.22,0.85]);
      cloud.position.set((index-2.5)*13,10+index%3*2,-27-index%2*12);
      this.scene.add(cloud);
      this.clouds.push(cloud);
    }
    const fireflyPositions=new Float32Array(46*3);
    this.fireflySeeds=[];
    for(let index=0;index<46;index++) {
      const angle=index*2.4;
      const radius=2+Math.sin(index*1.7)*8;
      const x=Math.cos(angle)*radius;
      const z=Math.sin(angle)*(radius*0.7);
      const y=0.4+Math.random()*3.1;
      fireflyPositions.set([x,y,z],index*3);
      this.fireflySeeds.push({x,y,z,phase:Math.random()*Math.PI*2,speed:0.35+Math.random()*0.7});
    }
    const fireflyGeometry=new THREE.BufferGeometry();
    fireflyGeometry.setAttribute('position',new THREE.BufferAttribute(fireflyPositions,3));
    this.fireflies=new THREE.Points(fireflyGeometry,new THREE.PointsMaterial({map:makeGlowTexture(),color:0xffcf86,size:0.22,transparent:true,opacity:0.8,depthWrite:false,blending:THREE.AdditiveBlending,sizeAttenuation:true}));
    this.fireflies.frustumCulled=false;
    this.scene.add(this.fireflies);
    const mistMaterial=new THREE.MeshBasicMaterial({color:0x6e8490,transparent:true,opacity:0.035,depthWrite:false,side:THREE.DoubleSide});
    for(let index=0;index<4;index++) {
      const mist=mesh(new THREE.CircleGeometry(13+index*2.2,48),mistMaterial,this.scene,[0,-0.65+index*0.2,0]);
      mist.rotation.x=-Math.PI/2;
      mist.castShadow=false;
    }
  }

  makeSea() {
    this.waterMaterial=new THREE.ShaderMaterial({
      uniforms:{time:{value:0},tint:{value:new THREE.Color(WEATHER.sun.sea)}},
      vertexShader:`varying vec3 vWorld; uniform float time; void main(){vec3 p=position; p.z+=sin(p.x*.35+time*.65)*.055+sin(p.y*.6+time*.8)*.035; vec4 world=modelMatrix*vec4(p,1.);vWorld=world.xyz;gl_Position=projectionMatrix*viewMatrix*world;}`,
      fragmentShader:`varying vec3 vWorld;uniform float time;uniform vec3 tint;void main(){float waves=sin(vWorld.x*.9+vWorld.z*.4+time*.7)*sin(vWorld.z*1.4-time*.6);float glitter=pow(max(0.,waves),36.);float bands=sin(vWorld.x*.23+vWorld.z*.47+time*.25)*.005;float depth=smoothstep(12.,34.,length(vWorld.xz));vec3 col=tint*(1.-depth*.22)+bands+glitter*vec3(.022,.018,.012);gl_FragColor=vec4(col,1.);}`,
    });
    this.sea=mesh(new THREE.PlaneGeometry(350,350,90,90),this.waterMaterial,this.scene,[0,-1.58,0]);
    this.sea.rotation.x=-Math.PI/2;
    this.sea.castShadow=false;
    this.foam=[];
    for(let layer=0;layer<3;layer++) {
      const points=[];
      for(let index=0;index<=128;index++) {
        const angle=index/128*Math.PI*2;
        const wobble=1+0.035*Math.sin(angle*5)+0.027*Math.cos(angle*7);
        points.push(new THREE.Vector3(Math.cos(angle)*(15+layer*0.35)*wobble,-1.43,Math.sin(angle)*(10.9+layer*0.35)*wobble));
      }
      const foam=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0xaecbc9,transparent:true,opacity:0.14}));
      this.scene.add(foam);
      this.foam.push(foam);
    }
  }

  makeRain() {
    const positions=new Float32Array(1000*6);
    this.rainSeeds=[];
    for(let index=0;index<1000;index++) this.rainSeeds.push({x:(Math.random()-.5)*65,y:Math.random()*30,z:(Math.random()-.5)*55});
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
    this.rain=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0xc7e4f0,transparent:true,opacity:0.4,depthWrite:false}));
    this.rain.frustumCulled=false;
    this.scene.add(this.rain);
  }

  setWeather(mode) { if(WEATHER[mode]) this.weather=mode; }

  resize() {
    const {clientWidth:width,clientHeight:height}=this.container;
    this.camera.aspect=width/height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width,height);
    this.composer?.setSize(width,height);
    this.gradePass?.uniforms.resolution.value.set(width,height);
  }

  overview(animate=true) {
    this.sceneryFocus=null;
    const narrow=this.container.clientWidth < 700;
    const position=new THREE.Vector3(narrow?44:21,narrow?66:33,narrow?51:25);
    const target=new THREE.Vector3(0,0,0);
    if(animate) this.cameraMove={position,target};
    else { this.camera.position.copy(position);this.controls.target.copy(target);this.controls.update(); }
  }

  inspect(slot) {
    this.sceneryFocus=null;
    const [x,z]=SLOTS[slot];
    this.cameraMove={position:new THREE.Vector3(x+4.8,4.3,z+6.5),target:new THREE.Vector3(x,0.8,z)};
  }

  inspectScenery() {
    const rockView=this.sceneryIndex===1;
    this.sceneryIndex=rockView?0:1;
    const target=rockView?new THREE.Vector3(10.6,.65,6.5):new THREE.Vector3(11,1.65,5);
    this.sceneryFocus=target;
    this.cameraMove={position:target.clone().add(new THREE.Vector3(4.3,2.1,4.6)),target};
    this.focusLight.position.copy(target).add(new THREE.Vector3(1,2.4,2.5));
    return rockView?'岩石近景 · 裂纹、苔藓与雨后的湿润质感':'枝叶近景 · 拖动环绕，双指或滚轮继续靠近';
  }

  select(slot,range=0) {
    const position=slot === null ? null : SLOTS[slot];
    this.focusSlot=position?slot:null;
    this.selection.visible=!!position;
    this.range.visible=!!position && range>0;
    if(position) {
      this.sceneryFocus=null;
      this.selection.position.set(position[0],0.19,position[1]);
      this.range.position.set(position[0],0.16,position[1]);
      this.range.scale.setScalar(range);
      this.focusLight.position.set(position[0]+1.4,2.8,position[1]+1.8);
    }
  }

  pick(clientX,clientY,extra=[]) {
    const rect=this.renderer.domElement.getBoundingClientRect();
    this.pointer.set((clientX-rect.left)/rect.width*2-1,-(clientY-rect.top)/rect.height*2+1);
    this.raycaster.setFromCamera(this.pointer,this.camera);
    const hits=this.raycaster.intersectObjects([...this.slotMeshes,...extra],true);
    for(const hit of hits) {
      let object=hit.object;
      while(object) { if(object.userData.slot!==undefined) return object.userData.slot;object=object.parent; }
    }
    return null;
  }

  update(delta) {
    this.clock+=delta;
    const settings=WEATHER[this.weather];
    const mix=1-Math.exp(-delta*1.7);
    this.scene.background.lerp(new THREE.Color(settings.sky),mix);
    this.scene.fog.color.copy(this.scene.background);
    this.scene.fog.density=THREE.MathUtils.lerp(this.scene.fog.density,this.weather==='storm'?0.016:this.weather==='rain'?0.009:0.0062,mix);
    this.sun.intensity=THREE.MathUtils.lerp(this.sun.intensity,settings.sun,mix);
    this.ambient.intensity=THREE.MathUtils.lerp(this.ambient.intensity,settings.ambient,mix);
    this.scene.environmentIntensity=THREE.MathUtils.lerp(this.scene.environmentIntensity,this.weather==='sun'?0.8:0.58,mix);
    this.waterMaterial.uniforms.tint.value.lerp(new THREE.Color(settings.sea),mix);
    this.waterMaterial.uniforms.time.value=this.clock*settings.wind;
    this.rain.visible=settings.rain>0;
    if(this.rain.visible) {
      const buffer=this.rain.geometry.attributes.position;
      for(let index=0;index<settings.rain;index++) {
        const seed=this.rainSeeds[index];
        seed.y-=delta*19;
        seed.x-=delta*settings.wind*4;
        if(seed.y < -2) {seed.y=28;seed.x=(Math.random()-.5)*65;}
        buffer.setXYZ(index*2,seed.x,seed.y,seed.z);
        buffer.setXYZ(index*2+1,seed.x+settings.wind*0.12,seed.y+0.75,seed.z);
      }
      buffer.needsUpdate=true;
      this.rain.geometry.setDrawRange(0,settings.rain*2);
    }
    this.wetness=THREE.MathUtils.lerp(this.wetness,this.weather==='sun'?0:1,mix*.4);
    updateNature(this.clock,settings.wind,this.wetness);
    for(const cloud of this.clouds) {cloud.position.x+=delta*0.16*settings.wind;if(cloud.position.x>52)cloud.position.x=-52;}
    for(const [index,foam] of this.foam.entries()) {foam.material.opacity=(0.14+Math.sin(this.clock*1.2-index)*0.09);foam.scale.setScalar(1+Math.sin(this.clock*.6-index)*.012);}
    for(const fire of this.fires) {
      const flicker=0.88+Math.sin(this.clock*11+fire.phase)*0.08+Math.sin(this.clock*23+fire.phase*1.7)*0.045;
      fire.model.userData.outer.scale.set(0.9+Math.sin(this.clock*7+fire.phase)*0.08,flicker,0.9+Math.cos(this.clock*9+fire.phase)*0.06);
      fire.model.userData.inner.scale.set(1,0.9+Math.sin(this.clock*15+fire.phase)*0.12,1);
      fire.model.userData.outer.material.opacity=0.48+Math.sin(this.clock*13+fire.phase)*0.12;
    }
    for(const fire of this.fireLights) fire.light.intensity=fire.base*(0.9+Math.sin(this.clock*9+fire.phase)*0.06+Math.sin(this.clock*21+fire.phase*1.3)*0.035);
    if(this.beamPivot) this.beamPivot.rotation.y=this.clock*0.105;
    if(this.fireflies) {
      const positions=this.fireflies.geometry.attributes.position;
      this.fireflySeeds.forEach((seed,index)=>{
        positions.setXYZ(index,seed.x+Math.sin(this.clock*seed.speed+seed.phase)*0.7,seed.y+Math.sin(this.clock*1.1+seed.phase)*0.32,seed.z+Math.cos(this.clock*seed.speed*.8+seed.phase)*0.7);
      });
      positions.needsUpdate=true;
      this.fireflies.material.opacity=0.58+Math.sin(this.clock*2.2)*0.16;
    }
    this.nextLightning-=delta;
    if(this.weather==='storm' && this.nextLightning<=0) {this.lightning=0.3;this.nextLightning=6+Math.random()*9;this.onThunder?.();}
    this.lightning=Math.max(0,this.lightning-delta);
    this.flash.intensity=this.lightning>0 ? (Math.sin(this.lightning*90)>0?8:1) : 0;
    if(this.gradePass) this.gradePass.uniforms.time.value=this.clock;
    const focusDistance=this.camera.position.distanceTo(this.controls.target);
    const focusTarget=focusDistance<13?(this.sceneryFocus?10:this.focusSlot!==null && this.focusSlot!==undefined?16:0):0;
    this.focusLight.intensity=THREE.MathUtils.lerp(this.focusLight.intensity,focusTarget,1-Math.exp(-delta*5));
    if(this.cameraMove) {
      this.camera.position.lerp(this.cameraMove.position,1-Math.exp(-delta*4));
      this.controls.target.lerp(this.cameraMove.target,1-Math.exp(-delta*4));
      if(this.camera.position.distanceTo(this.cameraMove.position)<0.03) this.cameraMove=null;
    }
    this.controls.update();
    if(this.composer) this.composer.render();
    else this.renderer.render(this.scene,this.camera);
  }
}
