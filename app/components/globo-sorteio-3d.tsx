'use client';

import {useEffect,useRef} from 'react';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import styles from './globo-sorteio-3d.module.css';

const TOTAL_PEDRAS=75;
const CENTRO=new THREE.Vector3(0,.42,0);
const RAIO_GLOBO=1.46;
const RAIO_INTERNO=1.25;
const RAIO_BOLA=.155;
const DISPLAY_LOCAL=new THREE.Vector3(1.58,-1.34,1.52);
const EIXO_Y=new THREE.Vector3(0,1,0);

type EstadoBola='globo'|'saindo'|'exibida'|'fora';

type Bola={
  numero:number;
  malha:THREE.Mesh<THREE.SphereGeometry,THREE.MeshStandardMaterial>;
  velocidade:THREE.Vector3;
  fase:number;
  estado:EstadoBola;
  saida?:{curva:THREE.CatmullRomCurve3;t:number;duracao:number};
};

type Api={
  atualizar:(pedras:number[])=>void;
  destruir:()=>void;
};

type Props={
  pedras:number[];
  onFalha?:()=>void;
};

function texturaMarfim(anisotropia:number){
  const canvas=document.createElement('canvas');
  canvas.width=128;
  canvas.height=128;
  const ctx=canvas.getContext('2d');
  if(ctx){
    const fundo=ctx.createRadialGradient(43,36,4,64,64,82);
    fundo.addColorStop(0,'#fffdf1');
    fundo.addColorStop(.58,'#f3ecd6');
    fundo.addColorStop(1,'#d7c9a4');
    ctx.fillStyle=fundo;
    ctx.fillRect(0,0,128,128);
    ctx.globalAlpha=.075;
    for(let i=0;i<100;i++){
      ctx.fillStyle=i%2?'#8f846b':'#ffffff';
      const x=(i*47)%128;
      const y=(i*83)%128;
      ctx.fillRect(x,y,1.4,1.4);
    }
  }
  const textura=new THREE.CanvasTexture(canvas);
  textura.colorSpace=THREE.SRGBColorSpace;
  textura.anisotropy=anisotropia;
  return textura;
}

function texturaReflexo(){
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=64;
  const ctx=canvas.getContext('2d');
  if(ctx){
    const brilho=ctx.createRadialGradient(128,32,0,128,32,124);
    brilho.addColorStop(0,'#ffffffdd');
    brilho.addColorStop(.18,'#ffffff99');
    brilho.addColorStop(.52,'#ffffff2e');
    brilho.addColorStop(1,'#ffffff00');
    ctx.fillStyle=brilho;
    ctx.fillRect(0,0,256,64);
  }
  const textura=new THREE.CanvasTexture(canvas);
  textura.colorSpace=THREE.SRGBColorSpace;
  return textura;
}

function texturaNumero(numero:number,anisotropia:number){
  const canvas=document.createElement('canvas');
  canvas.width=128;
  canvas.height=128;
  const ctx=canvas.getContext('2d');
  if(ctx){
    ctx.clearRect(0,0,128,128);
    ctx.beginPath();
    ctx.arc(64,64,61,0,Math.PI*2);
    ctx.fillStyle='#fcf7e8';
    ctx.fill();
    ctx.lineWidth=3;
    ctx.strokeStyle='#1b2119';
    ctx.stroke();
    const sombra=ctx.createRadialGradient(50,44,8,64,64,58);
    sombra.addColorStop(0,'#ffffff00');
    sombra.addColorStop(1,'#8e805e26');
    ctx.fillStyle=sombra;
    ctx.beginPath();
    ctx.arc(64,64,59,0,Math.PI*2);
    ctx.fill();
    ctx.fillStyle='#11160f';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.font=`900 ${numero<10?64:56}px Arial, Helvetica, sans-serif`;
    ctx.fillText(String(numero),64,67);
  }
  const textura=new THREE.CanvasTexture(canvas);
  textura.colorSpace=THREE.SRGBColorSpace;
  textura.anisotropy=anisotropia;
  return textura;
}

function criarCena(host:HTMLDivElement,pedrasIniciais:number[],onFalha?:()=>void):Api|null{
  let renderer:THREE.WebGLRenderer;
  try {
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
    if(!renderer.getContext()) throw new Error('WebGL indisponível');
  } catch {
    onFalha?.();
    return null;
  }

  const reduzirMovimento=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const largura=Math.max(1,host.clientWidth);
  const altura=Math.max(1,host.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  renderer.setSize(largura,altura,false);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.95;
  renderer.setClearColor(0x000000,0);
  renderer.domElement.className=styles.canvas;
  renderer.domElement.setAttribute('aria-hidden','true');
  host.appendChild(renderer.domElement);

  const cena=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(32,largura/altura,.1,50);
  camera.position.set(0,.58,7.3);
  camera.lookAt(0,.4,0);

  const pmrem=new THREE.PMREMGenerator(renderer);
  const ambiente=new RoomEnvironment();
  const envMap=pmrem.fromScene(ambiente,.04).texture;
  cena.environment=envMap;

  const materiaisMetal=new THREE.MeshStandardMaterial({
    color:0xbfc7cc,metalness:1,roughness:.2,envMapIntensity:1.25,
  });
  const materialOuro=new THREE.MeshStandardMaterial({
    color:0xb38f4f,metalness:1,roughness:.27,envMapIntensity:1.2,
  });
  const materialEscuro=new THREE.MeshStandardMaterial({
    color:0x16261d,metalness:.72,roughness:.36,envMapIntensity:.95,
  });
  const materialAcrilico=new THREE.MeshPhysicalMaterial({
    color:0xffffff,metalness:0,roughness:.055,transmission:.93,thickness:.3,ior:1.49,
    clearcoat:1,clearcoatRoughness:.05,envMapIntensity:1.6,transparent:true,opacity:1,
    attenuationColor:0xa8ffd0,attenuationDistance:1.9,side:THREE.FrontSide,depthWrite:false,
  });
  const materialTinta=new THREE.MeshPhysicalMaterial({
    color:0x8affc4,metalness:0,roughness:.08,transparent:true,opacity:.035,
    side:THREE.BackSide,depthWrite:false,
  });
  const materialBorda=new THREE.ShaderMaterial({
    uniforms:{uColor:{value:new THREE.Color(0xc9ffe4)},uIntensidade:{value:.2}},
    vertexShader:`varying vec3 vNormal; varying vec3 vVista;
      void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);vNormal=normalize(normalMatrix*normal);
      vVista=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform vec3 uColor;uniform float uIntensidade;varying vec3 vNormal;varying vec3 vVista;
      void main(){float f=pow(1.0-abs(dot(normalize(vNormal),normalize(vVista))),3.0);
      gl_FragColor=vec4(uColor,f*uIntensidade);}`,
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.FrontSide,
  });

  const grupoGlobo=new THREE.Group();
  grupoGlobo.position.copy(CENTRO);
  cena.add(grupoGlobo);

  const acrilico=new THREE.Mesh(new THREE.SphereGeometry(RAIO_GLOBO,64,48),materialAcrilico);
  acrilico.renderOrder=8;
  grupoGlobo.add(acrilico);
  const tinta=new THREE.Mesh(new THREE.SphereGeometry(RAIO_GLOBO-.012,48,32),materialTinta);
  tinta.renderOrder=7;
  grupoGlobo.add(tinta);
  const borda=new THREE.Mesh(new THREE.SphereGeometry(RAIO_GLOBO*.998,64,48),materialBorda);
  borda.renderOrder=9;
  grupoGlobo.add(borda);

  const adicionarAro=(raio:number,tubo:number,posicao:THREE.Vector3,rotacao:THREE.Euler,material=materiaisMetal)=>{
    const aro=new THREE.Mesh(new THREE.TorusGeometry(raio,tubo,10,128),material);
    aro.position.copy(posicao);
    aro.rotation.copy(rotacao);
    grupoGlobo.add(aro);
    return aro;
  };

  // Estrutura externa: meridianos e latitudes.
  for(let i=0;i<6;i++){
    const aro=adicionarAro(1.5,i===0?.024:.014,new THREE.Vector3(),new THREE.Euler(0,i*Math.PI/6,0));
    if(i===0) aro.material=materiaisMetal;
  }
  for(const altura of [-.82,0,.82]){
    const raio=Math.sqrt(1.5*1.5-altura*altura);
    adicionarAro(raio,.015,new THREE.Vector3(0,altura,0),new THREE.Euler(Math.PI/2,0,0));
  }
  const tampaSuperior=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,.09,24),materialOuro);
  tampaSuperior.position.set(0,1.49,0);
  grupoGlobo.add(tampaSuperior);
  const tampaInferior=tampaSuperior.clone();
  tampaInferior.position.y=-1.49;
  grupoGlobo.add(tampaInferior);

  // Eixo e pás internas.
  const eixo=new THREE.Mesh(new THREE.CylinderGeometry(.032,.032,2.72,12),materialEscuro);
  eixo.position.y=0;
  grupoGlobo.add(eixo);
  const pas=new THREE.Group();
  grupoGlobo.add(pas);
  for(const altura of [-.55,-.08,.39]){
    for(let i=0;i<3;i++){
      const angulo=i*Math.PI*2/3;
      const pa=new THREE.Mesh(new THREE.BoxGeometry(.055,.5,.24),materialEscuro);
      pa.position.set(Math.cos(angulo)*.43,altura,Math.sin(angulo)*.43);
      pa.rotation.y=-angulo+Math.PI/2;
      pa.rotation.z=.12;
      pas.add(pa);
    }
  }

  // Base, suportes e rampa de saída.
  const base=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.34,.17,64),materialEscuro);
  base.position.y=-1.33;
  cena.add(base);
  const aroBase=new THREE.Mesh(new THREE.TorusGeometry(1.21,.024,8,64),materialOuro);
  aroBase.rotation.x=Math.PI/2;
  aroBase.position.y=-1.235;
  cena.add(aroBase);
  const apoioBase=new THREE.Mesh(new THREE.CylinderGeometry(.5,.62,.09,48),materialEscuro);
  apoioBase.position.y=-1.44;
  cena.add(apoioBase);

  for(const lado of [-1,1]){
    const curva=new THREE.CatmullRomCurve3([
      new THREE.Vector3(lado*1.17,-1.27,.03),
      new THREE.Vector3(lado*1.62,-.76,.12),
      new THREE.Vector3(lado*1.64,.04,.08),
      new THREE.Vector3(lado*1.53,.42,0),
    ],false,'centripetal',.5);
    const braco=new THREE.Mesh(new THREE.TubeGeometry(curva,32,.052,8,false),materiaisMetal);
    cena.add(braco);
    const junta=new THREE.Mesh(new THREE.SphereGeometry(.075,18,12),materialOuro);
    junta.position.copy(curva.getPoint(1));
    cena.add(junta);
  }

  const curvaRampa=new THREE.CatmullRomCurve3([
    new THREE.Vector3(.48,-1.1,.38),
    new THREE.Vector3(.8,-1.15,.66),
    new THREE.Vector3(1.16,-1.17,.96),
    new THREE.Vector3(1.45,-1.14,1.26),
    new THREE.Vector3(1.58,-1.11,1.52),
  ],false,'centripetal',.5);
  const geometriaSegmento=new THREE.BoxGeometry(.28,.035,.18);
  const segmentos=34;
  for(let i=0;i<segmentos;i++){
    const t=(i+.5)/segmentos;
    const ponto=curvaRampa.getPoint(t);
    const tangente=curvaRampa.getTangent(t).normalize();
    const segmento=new THREE.Mesh(geometriaSegmento,materiaisMetal);
    segmento.position.copy(ponto);
    segmento.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),tangente);
    cena.add(segmento);
  }
  for(const deslocamento of [-.145,.145]){
    const pontos=curvaRampa.getPoints(40).map(p=>p.clone().add(new THREE.Vector3(deslocamento,0,0)));
    const trilho=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pontos,false,'centripetal',.5),40,.016,8,false),materialOuro);
    cena.add(trilho);
  }
  const bocal=new THREE.Mesh(new THREE.TorusGeometry(.17,.028,10,32),materiaisMetal);
  bocal.position.copy(curvaRampa.getPoint(0));
  bocal.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),curvaRampa.getTangent(0).normalize());
  cena.add(bocal);

  const prato=new THREE.Mesh(new THREE.CylinderGeometry(.23,.23,.055,32),materiaisMetal);
  prato.position.set(1.58,-1.12,1.52);
  cena.add(prato);
  const aroPrato=new THREE.Mesh(new THREE.TorusGeometry(.215,.018,8,32),materialOuro);
  aroPrato.position.set(1.58,-1.09,1.52);
  aroPrato.rotation.x=Math.PI/2;
  cena.add(aroPrato);
  const hastePrato=new THREE.Mesh(new THREE.CylinderGeometry(.045,.055,.28,16),materialEscuro);
  hastePrato.position.set(1.58,-1.225,1.52);
  cena.add(hastePrato);
  const curvaSuporte=new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.02,-1.31,.86),
    new THREE.Vector3(1.3,-1.24,1.2),
    new THREE.Vector3(1.55,-1.16,1.46),
  ],false,'centripetal',.5);
  const suporte=new THREE.Mesh(new THREE.TubeGeometry(curvaSuporte,24,.04,8,false),materialEscuro);
  cena.add(suporte);

  // Bolinhas numeradas.
  const grupoBolas=new THREE.Group();
  grupoGlobo.add(grupoBolas);
  const geometriaBola=new THREE.SphereGeometry(RAIO_BOLA,24,18);
  const geometriaRotulo=new THREE.CircleGeometry(RAIO_BOLA*.57,24);
  const anisotropia=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const materialBola=new THREE.MeshPhysicalMaterial({
    map:texturaMarfim(anisotropia),color:0xfff9e7,roughness:.36,metalness:0,
    clearcoat:.38,clearcoatRoughness:.25,envMapIntensity:.8,
  });
  const bolas:Bola[]=[];
  for(let numero=1;numero<=TOTAL_PEDRAS;numero++){
    const malha=new THREE.Mesh(geometriaBola,materialBola);
    const rotulo=new THREE.Mesh(geometriaRotulo,new THREE.MeshStandardMaterial({
      map:texturaNumero(numero,anisotropia),transparent:true,alphaTest:.04,
      roughness:.42,metalness:0,side:THREE.DoubleSide,polygonOffset:true,
      polygonOffsetFactor:-2,polygonOffsetUnits:-2,
    }));
    rotulo.position.x=RAIO_BOLA*.995;
    rotulo.rotation.y=Math.PI/2;
    malha.add(rotulo);
    const raio=RAIO_INTERNO*Math.cbrt(Math.random());
    const angulo=Math.random()*Math.PI*2;
    const phi=Math.acos(2*Math.random()-1);
    malha.position.set(
      raio*Math.sin(phi)*Math.cos(angulo),
      raio*Math.cos(phi),
      raio*Math.sin(phi)*Math.sin(angulo),
    );
    malha.rotation.set(Math.random()*Math.PI*2,Math.random()*Math.PI*2,Math.random()*Math.PI*2);
    grupoBolas.add(malha);
    bolas.push({
      numero,malha,
      velocidade:new THREE.Vector3((Math.random()-.5)*.8,(Math.random()-.5)*.8,(Math.random()-.5)*.8),
      fase:Math.random()*Math.PI*2,
      estado:'globo',
    });
  }

  // Luzes de estúdio.
  cena.add(new THREE.HemisphereLight(0xeafff2,0x06130d,.62));
  const luzPrincipal=new THREE.DirectionalLight(0xfff2d8,2.05);
  luzPrincipal.position.set(4,5.5,4.5);
  cena.add(luzPrincipal);
  const luzPreenchimento=new THREE.DirectionalLight(0x8fffd0,.85);
  luzPreenchimento.position.set(-4.5,1.8,2.5);
  cena.add(luzPreenchimento);
  const luzRecorte=new THREE.PointLight(0x59ffb5,20,8,2);
  luzRecorte.position.set(-2.6,2.1,-2.2);
  cena.add(luzRecorte);
  const luzQuente=new THREE.PointLight(0xffbd68,12,7,2);
  luzQuente.position.set(3,-1.25,2.2);
  cena.add(luzQuente);
  const luzPedra=new THREE.PointLight(0xffe5a3,5,3.5,2);
  luzPedra.position.set(1.58,-.6,2.1);
  cena.add(luzPedra);

  const reflexo=new THREE.Sprite(new THREE.SpriteMaterial({
    map:texturaReflexo(),color:0xffffff,transparent:true,opacity:.3,
    blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false,
  }));
  reflexo.position.set(-.5,1.15,1.1);
  reflexo.scale.set(1.35,.24,1);
  reflexo.renderOrder=20;
  cena.add(reflexo);
  const reflexo2=new THREE.Sprite(new THREE.SpriteMaterial({
    map:reflexo.material.map,color:0xd8fff0,transparent:true,opacity:.18,
    blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false,
  }));
  reflexo2.position.set(.7,.78,1.2);
  reflexo2.scale.set(.55,.11,1);
  reflexo2.renderOrder=20;
  cena.add(reflexo2);

  let exibida:Bola|null=null;
  let animando:Bola|null=null;
  let anteriores:number[]=[];
  const vistas=new Set<number>();

  const esconder=(bola:Bola)=>{
    bola.estado='fora';
    bola.malha.visible=false;
    bola.saida=undefined;
  };

  const colocarNoDisplay=(bola:Bola)=>{
    bola.estado='exibida';
    bola.malha.visible=true;
    bola.malha.position.copy(DISPLAY_LOCAL);
    const posicaoMundo=DISPLAY_LOCAL.clone().add(CENTRO);
    const direcao=camera.position.clone().sub(posicaoMundo).normalize();
    const cima=new THREE.Vector3(0,1,0).projectOnPlane(direcao).normalize();
    const lado=new THREE.Vector3().crossVectors(direcao,cima).normalize();
    bola.malha.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(direcao,cima,lado));
    bola.malha.scale.setScalar(1);
    exibida=bola;
  };

  const ejetar=(bola:Bola)=>{
    if(animando&&animando!==bola) esconder(animando);
    if(exibida) esconder(exibida);
    exibida=null;
    const inicio=bola.malha.position.clone();
    const curva=new THREE.CatmullRomCurve3([
      inicio,
      new THREE.Vector3(.15,-1.04,.18),
      new THREE.Vector3(.52,-1.34,.45),
      new THREE.Vector3(.92,-1.4,.78),
      new THREE.Vector3(1.3,-1.39,1.08),
      new THREE.Vector3(1.52,-1.36,1.36),
      DISPLAY_LOCAL.clone(),
    ],false,'centripetal',.5);
    bola.estado='saindo';
    bola.malha.visible=true;
    bola.saida={curva,t:0,duracao:reduzirMovimento?0:1.35};
    animando=bola;
    if(reduzirMovimento) colocarNoDisplay(bola);
  };

  const resetar=()=>{
    for(const bola of bolas){
      bola.estado='globo';
      bola.malha.visible=true;
      bola.malha.scale.setScalar(1);
      bola.saida=undefined;
      bola.velocidade.set((Math.random()-.5)*.8,(Math.random()-.5)*.8,(Math.random()-.5)*.8);
      const raio=RAIO_INTERNO*.82*Math.cbrt(Math.random());
      const angulo=Math.random()*Math.PI*2;
      const phi=Math.acos(2*Math.random()-1);
      bola.malha.position.set(
        raio*Math.sin(phi)*Math.cos(angulo),
        raio*Math.cos(phi),
        raio*Math.sin(phi)*Math.sin(angulo),
      );
    }
    vistas.clear();
    anteriores=[];
    exibida=null;
    animando=null;
  };

  const aplicar=(pedras:number[],inicial:boolean)=>{
    const continuou=pedras.length>=anteriores.length&&anteriores.every((n,i)=>pedras[i]===n);
    if(!continuou) resetar();
    anteriores=[...pedras];
    const novas=pedras.filter(n=>!vistas.has(n));
    for(const numero of pedras) vistas.add(numero);
    for(const numero of novas){
      const bola=bolas[numero-1];
      if(!bola) continue;
      if(numero===pedras.at(-1)&&!inicial&&!reduzirMovimento) ejetar(bola);
      else {
        if(animando) esconder(animando);
        if(exibida&&exibida!==bola) esconder(exibida);
        animando=null;
        colocarNoDisplay(bola);
      }
    }
    if(!pedras.length) resetar();
  };

  const simular=(dt:number,tempo:number)=>{
    for(const bola of bolas){
      if(bola.estado!=='globo') continue;
      const posicao=bola.malha.position;
      const velocidade=bola.velocidade;
      const redemoinho=new THREE.Vector3(-posicao.z,0,posicao.x).multiplyScalar(.48);
      velocidade.addScaledVector(redemoinho,dt);
      const sopro=1.55+.48*Math.sin(tempo*2.2+bola.fase)+Math.max(0,-posicao.y)*.72;
      velocidade.y+=(sopro-1.45)*dt;
      velocidade.x+=(Math.random()-.5)*.8*dt;
      velocidade.y+=(Math.random()-.5)*.55*dt;
      velocidade.z+=(Math.random()-.5)*.8*dt;
      velocidade.multiplyScalar(1-.2*dt);
      posicao.addScaledVector(velocidade,dt);
      const distancia=posicao.length();
      if(distancia>RAIO_INTERNO){
        const normal=posicao.clone().normalize();
        posicao.copy(normal).multiplyScalar(RAIO_INTERNO);
        const normalVelocidade=velocidade.dot(normal);
        if(normalVelocidade>0) velocidade.addScaledVector(normal,-1.4*normalVelocidade);
        velocidade.multiplyScalar(.93);
      }
      const velocidadeEscalar=velocidade.length();
      if(velocidadeEscalar>.01){
        const eixo=new THREE.Vector3().crossVectors(EIXO_Y,velocidade);
        if(eixo.lengthSq()>.0001){
          eixo.normalize();
          bola.malha.rotateOnWorldAxis(eixo,velocidadeEscalar*dt*2.8);
        }
      }
    }
    for(let i=0;i<bolas.length;i++){
      const a=bolas[i];
      if(a.estado!=='globo') continue;
      for(let j=i+1;j<bolas.length;j++){
        const b=bolas[j];
        if(b.estado!=='globo') continue;
        const delta=new THREE.Vector3().subVectors(b.malha.position,a.malha.position);
        const distancia=delta.length();
        const minimo=RAIO_BOLA*2;
        if(distancia<=0||distancia>=minimo) continue;
        const normal=delta.multiplyScalar(1/distancia);
        const sobreposicao=(minimo-distancia)*.5;
        a.malha.position.addScaledVector(normal,-sobreposicao);
        b.malha.position.addScaledVector(normal,sobreposicao);
        const relativa=new THREE.Vector3().subVectors(b.velocidade,a.velocidade);
        const aproximacao=relativa.dot(normal);
        if(aproximacao<0){
          const impulso=-(1.32)*aproximacao*.5;
          a.velocidade.addScaledVector(normal,-impulso);
          b.velocidade.addScaledVector(normal,impulso);
        }
      }
    }
  };

  const animarSaidas=(dt:number)=>{
    for(const bola of bolas){
      if(bola.estado!=='saindo'||!bola.saida) continue;
      const saida=bola.saida;
      saida.t=Math.min(1,saida.t+dt/Math.max(.01,saida.duracao));
      const t=saida.t<.5?2*saida.t*saida.t:1-Math.pow(-2*saida.t+2,2)/2;
      bola.malha.position.copy(saida.curva.getPoint(t));
      bola.malha.rotation.y+=dt*4.5;
      bola.malha.rotation.x+=dt*2.2;
      if(saida.t>=1){
        bola.saida=undefined;
        colocarNoDisplay(bola);
        animando=null;
      }
    }
  };

  let quadro=0;
  let visivel=true;
  const relogio=new THREE.Timer();
  relogio.connect(document);
  const observador=new IntersectionObserver(entradas=>{
    visivel=entradas[0]?.isIntersecting??true;
  },{threshold:.05});
  observador.observe(host);
  const aoPerderContexto=(evento:Event)=>{
    evento.preventDefault();
  };
  renderer.domElement.addEventListener('webglcontextlost',aoPerderContexto);

  const animar=()=>{
    quadro=requestAnimationFrame(animar);
    if(!visivel||document.hidden) return;
    relogio.update();
    const dt=Math.min(relogio.getDelta(),.034);
    const tempo=relogio.getElapsed();
    if(!reduzirMovimento) simular(dt,tempo);
    animarSaidas(dt);
    if(!reduzirMovimento) pas.rotation.y+=dt*.5;
    renderer.render(cena,camera);
  };
  animar();

  const ajustarCamera=()=>{
    const w=Math.max(1,host.clientWidth);
    const h=Math.max(1,host.clientHeight);
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.position.z=w<560?8.6:w/h<1.08?8.1:7.3;
    camera.lookAt(0,.4,0);
    camera.updateProjectionMatrix();
  };
  const redimensionar=new ResizeObserver(ajustarCamera);
  redimensionar.observe(host);
  ajustarCamera();

  aplicar(pedrasIniciais,true);

  const destruir=()=>{
    cancelAnimationFrame(quadro);
    relogio.disconnect();
    observador.disconnect();
    redimensionar.disconnect();
    renderer.domElement.removeEventListener('webglcontextlost',aoPerderContexto);
    const geometrias=new Set<THREE.BufferGeometry>();
    const materiais=new Set<THREE.Material>();
    const texturas=new Set<THREE.Texture>();
    for(const objeto of [cena,ambiente]){
      objeto.traverse(item=>{
        const malha=item as THREE.Mesh;
        if(malha.geometry) geometrias.add(malha.geometry);
        const material=malha.material;
        if(Array.isArray(material)) material.forEach(m=>materiais.add(m));
        else if(material) materiais.add(material);
      });
    }
    for(const material of materiais){
      for(const valor of Object.values(material)){
        if(valor instanceof THREE.Texture) texturas.add(valor);
      }
      material.dispose();
    }
    for(const geometria of geometrias) geometria.dispose();
    for(const textura of texturas) textura.dispose();
    envMap.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };

  return {atualizar:(pedras)=>aplicar(pedras,false),destruir};
}

export default function GloboSorteio3D({pedras,onFalha}:Props){
  const hostRef=useRef<HTMLDivElement>(null);
  const apiRef=useRef<Api|null>(null);
  const pedrasRef=useRef(pedras);
  const falhaRef=useRef(onFalha);

  useEffect(()=>{
    falhaRef.current=onFalha;
  },[onFalha]);

  useEffect(()=>{
    const host=hostRef.current;
    if(!host) return;
    let cancelado=false;
    const iniciar=()=>{
      if(cancelado) return;
      const api=criarCena(host,pedrasRef.current,()=>falhaRef.current?.());
      if(!api){falhaRef.current?.();return;}
      apiRef.current=api;
    };
    iniciar();
    return ()=>{
      cancelado=true;
      apiRef.current?.destruir();
      apiRef.current=null;
    };
  },[]);

  useEffect(()=>{
    pedrasRef.current=pedras;
    apiRef.current?.atualizar(pedras);
  },[pedras]);

  return <div ref={hostRef} className={styles.palco3d}/>;
}
