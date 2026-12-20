import * as T from "three";
import { point, blockShape } from "./bowlGeometry";
import { bloomTexture, ribbon, suites, screen, twilight } from "./venueMaterials";
import { type Block, type Bowl } from "./venue";

function polar(angle:number, level:number, height:number) {
  const [x,z]=point(angle,level);
  return new T.Vector3(x-350,height,z-245);
}

// Batched steelwork keeps the number of draw calls independent of the truss count.
export function addArchitecture(scene:T.Scene, layout:Bowl, blocks:Block[]) {
  const concert=layout==="concert";
  const sky = new T.Mesh(new T.SphereGeometry(1430,64,32), new T.MeshBasicMaterial({
    map:twilight(concert),side:T.BackSide,depthWrite:false,fog:false,
  }));
  sky.scale.x=-1;
  scene.add(sky);
  const steel:T.Matrix4[]=[];
  const colors:T.Color[]=[];
  function beam(a:T.Vector3,b:T.Vector3,width:number,color:string) {
    const delta=b.clone().sub(a);
    const length=delta.length();
    const rotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
    steel.push(new T.Matrix4().compose(a.clone().lerp(b,.5),rotation,new T.Vector3(width,length,width)));
    colors.push(new T.Color(color));
  }
  const glow=bloomTexture();
  function flare(position:T.Vector3,size:number,tint:string) {
    const light=new T.Sprite(new T.SpriteMaterial({map:glow,color:tint,transparent:true,
      blending:T.AdditiveBlending,depthWrite:false}));
    light.position.copy(position);
    light.scale.setScalar(size);
    scene.add(light);
  }

  // Curved facade strips follow the same angular ranges as the seat blocks.
  function band(inner:number, bottom:number, outer:number, top:number, material:T.Material, repeats=1) {
    const vertices:number[]=[], uv:number[]=[], indices:number[]=[];
    for (const block of blocks.filter(b=>b.block<b.plan.perTier)) {
      const {a,b}=blockShape(layout,block);
      for(let i=0;i<=24;i++){
        const angle=a-.65+(b-a+1.3)*i/24;
        const index=vertices.length/3;
        vertices.push(...polar(angle,inner,bottom).toArray(), ...polar(angle,outer,top).toArray());
        uv.push(i/24*repeats,0,i/24*repeats,1);
        if(i) indices.push(index-2,index,index-1,index-1,index,index+1);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    material.side=T.DoubleSide;
    scene.add(new T.Mesh(geo,material));
  }
  const fascia=new T.MeshStandardMaterial({color:"#172337",roughness:.68});
  const trim=new T.MeshStandardMaterial({color:"#a4afbf",metalness:.26});
  const boards=new T.MeshBasicMaterial({map:ribbon(concert)});
  const windows=new T.MeshBasicMaterial({map:suites(concert)});
  band(.015,0,.015,7,fascia);
  band(.01,1,.01,6,boards);
  band(1,0,1,46,fascia);
  band(.995,39,.995,45,boards);
  band(1,46,1.06,46,trim);
  band(2,0,2,98,fascia);
  band(1.992,77,1.992,96,windows);
  band(1.98,96,1.98,99,trim);
  band(2,99,2.18,106,fascia);
  band(2.18,0,2.18,106,fascia);
  band(2.185,81,2.185,98,windows);
  band(2.185,65,2.185,73,boards);
  band(1.84,112,2.27,106,trim);
  band(1.965,70,1.965,72,trim);
  band(2.19,2,2.19,12,trim);
  band(2.19,47,2.19,52,trim);
  band(2.19,29,2.19,45,windows);
  band(1.84,109,1.84,112,fascia);
  const pale="#a5b6cd", dark="#283a56";
  for (const block of blocks) {
    const {a,b,tier}=blockShape(layout,block);
    // Four service steps per terrace between the paired handrails.
    const rowWidth = block.plan.width;
    const rows = Math.ceil(block.seats.length / rowWidth);
    const rise = rows ? 28.16/rows : 0;
    const steps = Math.ceil(rise/2.25);
    if (rows && rows<30) for(let i=0;i<rows*steps;i++) {
      const f=(i+.5)/(rows*steps);
      const height=6.92+tier*40+Math.floor(i/steps)*rise+((i%steps)+1)*rise/steps;
      const level=tier+.06+.88*f;
      const t=a-.65;
      const run=2.3+28/(rows*steps);
      for(const offset of [-.22,.22]) {
        const top=polar(t+offset,level,height);
        beam(top.clone().add(new T.Vector3(0,-13,0)),top,run,"#8991a2");
      }
      beam(polar(t-.62,level,height+.12),polar(t+.62,level,height+.12),.32,"#ffcb61");
    }
    for (const edge of [a,b]) {
      // Stair rails sit outside the last chair in each row.
      beam(polar(edge,tier+.06,12+tier*40),polar(edge,tier+.94,40+tier*40),.62,pale);
      for(let k=0;k<=4;k++){
        const h=12+tier*40+7*k;
        beam(polar(edge,tier+.06+k*.22,h-7),polar(edge,tier+.06+k*.22,h),.5,pale);
      }
    }
    if(tier===0) continue;
    for(let j=0;j<4;j++){
      const t=a-.65+(b-a+1.3)*j/4;
      beam(polar(t,2.215,0),polar(t,2.215,106),2.3,dark);
      beam(polar(t,2.21,80),polar(t,1.86,112),1.3,pale);
      beam(polar(t,1.84,113),polar(t,2.28,107),1.4,dark);
      beam(polar(t,2.13,108),polar(t,2.13,122),1.1,pale);
      beam(polar(t,2.13,122),polar(t,1.84,112),.72,pale);
    }
    for(let j=0;j<8;j++){
      const t=a+(b-a)*(j+.5)/8;
      beam(polar(t-.65,1.843,108),polar(t+.65,1.843,108),1.5,"#faffff");
    }
    flare(polar((a+b)/2,1.82,108),42,concert?"#a389ff":"#cdeaff");
  }

  if(concert) {
    const barrier="#70809c";
    for(const [z,w] of [[-102,86],[-19,149]]){
      for(let h=1;h<=6;h+=2) beam(new T.Vector3(-w,h,z),new T.Vector3(w,h,z),.45,barrier);
      for(let x=-w;x<=w;x+=5) beam(new T.Vector3(x,0,z),new T.Vector3(x,5.5,z),.42,barrier);
    }
    for (const side of [-1,1]){
      beam(new T.Vector3(88*side,5,-101),new T.Vector3(155*side,5,-24),.62,barrier);
      for(let i=0;i<17;i++){
        const p=new T.Vector3((88+i*4)*side,0,-101+i*4.6);
        beam(p,p.clone().setY(5),.45,barrier);
      }
    }
    const led=new T.MeshBasicMaterial({map:screen()});
    for(const x of [-83,0,83]){
      const panel=new T.Mesh(new T.PlaneGeometry(x?35:122,67),led);
      panel.position.set(x,50,-185);
      panel.rotation.y=-Math.sign(x)*.19;
      scene.add(panel);
    }
    const truss="#8190a6";
    for(const z of [-173,-128]){
      for(const y of [90,98]) beam(new T.Vector3(-108,y,z),new T.Vector3(108,y,z),1.6,truss);
      for(let i=0;i<24;i++){
        beam(new T.Vector3(-108+i*9,90+(i%2)*8,z),new T.Vector3(-99+i*9,98-(i%2)*8,z),.85,truss);
      }
    }
    for(let i=-5;i<=5;i++){
      const origin=new T.Vector3(i*18,86,-121);
      const color=i%2?"#f45bce":"#42dbff";
      const target=new T.Vector3(-i*24,3,35-Math.abs(i)*11);
      const dir=origin.clone().sub(target);
      const cone=new T.Mesh(new T.ConeGeometry(13,dir.length(),20,1,true),new T.MeshBasicMaterial({
        color,opacity:.085,blending:T.AdditiveBlending,transparent:true,depthWrite:false
      }));
      cone.position.copy(origin).lerp(target,.5);
      cone.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());
      scene.add(cone);
      flare(origin,30,color);
      flare(target,43,color);
    }
    for(const side of [-1,1]){
      const spill=new T.PointLight(side===1?0xf048d0:0x27bcff,55000,310);
      spill.position.set(side*90,55,-65);
      scene.add(spill);
    }
  } else {
    // High mast light banks at the four corners of the ground.
    for(const angle of [47,133,227,313]){
      const foot=polar(angle,2.25,0);
      const head=polar(angle,2.25,158);
      const right=new T.Vector3(-head.z,0,head.x).normalize();
      const inward=new T.Vector3(-head.x,0,-head.z).normalize();
      for(const s of [-1,1]){
        beam(foot.clone().addScaledVector(right,s*7),head.clone().addScaledVector(right,s*2),2.2,pale);
        for(let j=0;j<7;j++){
          const p=foot.clone().lerp(head,j/7).addScaledVector(right,s*(7-j*.7));
          beam(p,foot.clone().lerp(head,(j+1)/7).addScaledVector(right,-s*(6.3-j*.7)),.72,pale);
        }
      }
      for(let r=0;r<3;r++){
        const p=head.clone();p.y+=r*5;
        beam(p.clone().addScaledVector(right,-23),p.clone().addScaledVector(right,23),5,dark);
        for(let j=-4;j<=4;j++){
          const bulb=p.clone().addScaledVector(right,j*5).addScaledVector(inward,3.5);
          beam(bulb.clone().addScaledVector(right,-1.4),bulb.clone().addScaledVector(right,1.4),3,"#ffffff");
        }
      }
      flare(head.clone().addScaledVector(inward,7).add(new T.Vector3(0,5,0)),100,"#dfefff");
    }
  }
  const structure=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.62}),steel.length);
  steel.forEach((m,i)=>{structure.setMatrixAt(i,m);structure.setColorAt(i,colors[i]);});
  scene.add(structure);
}
