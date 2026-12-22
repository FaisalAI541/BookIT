import * as T from "three";

// Repeatable surface variation keeps the venue stable between availability updates.
function randomSource() {
  let seed = 413;
  return () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}

function surface(w: number, h: number, paint: (ctx: CanvasRenderingContext2D, rand: () => number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext("2d")!, randomSource());
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function concrete() {
  const map = surface(256,256,(c,rand)=>{
    c.fillStyle = "#aab0bc";
    c.fillRect(0,0,256,256);
    for(let i=0;i<32000;i++){
      c.fillStyle=rand()>.45 ? "#20263625" : "#ffffff21";
      c.fillRect(rand()*256,rand()*256,1,1);
    }
    c.fillStyle="#11162430";
    c.fillRect(0,0,256,1);
    c.fillRect(0,0,1,256);
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(1/18,1/18);
  return map;
}

export function pitchMap() {
  // One surface for grass, wicket and creases avoids depth fighting at long range.
  return surface(1536,1024,(c,rand)=>{
    for(let i=0;i<24;i++){
      c.fillStyle=i%2 ? "#488039" : "#578d43";
      c.fillRect(i*64,0,64,1024);
    }
    c.fillStyle="#709546";
    c.fillRect(665,354,206,316);
    for(let i=0;i<3;i++){
      c.fillStyle=["#96a552","#c2aa72","#9ca455"][i];
      c.fillRect(674+64*i,365,60,294);
    }
    for(let i=0;i<220000;i++){
      c.fillStyle=rand()>.5 ? "#f1eeba21" : "#0e30192e";
      c.fillRect(rand()*1536,rand()*1024,rand()*3,rand()*4);
    }
    const shadow=c.createRadialGradient(768,512,190,768,512,840);
    shadow.addColorStop(0,"#101b1200");
    shadow.addColorStop(1,"#04241265");
    c.fillStyle=shadow;
    c.fillRect(0,0,1536,1024);
    c.lineWidth=3;
    c.strokeStyle="#fffce1";
    for (const y of [381,643]){
      c.beginPath();
      c.moveTo(743,y);c.lineTo(793,y);
      c.stroke();
      const line=y<512?y+15:y-15;
      c.fillStyle="#fffce1";
      c.fillRect(735,line,66,3);
      c.fillRect(744,line-16,2,32);c.fillRect(790,line-16,2,32);
    }
    c.beginPath();
    c.ellipse(768,512,722,475,0,0,Math.PI*2);
    c.stroke();
    c.setLineDash([6,10]);
    c.strokeStyle="#ffffffad";
    c.beginPath();
    c.roundRect(466,102,604,820,302);
    c.stroke();
  });
}

export function ribbon(concert: boolean) {
  return surface(1024,64,(c)=>{
    const gradient=c.createLinearGradient(0,0,1024,0);
    gradient.addColorStop(0,concert?"#ea248c":"#064bb8");
    gradient.addColorStop(.5,concert?"#46158e":"#092555");
    gradient.addColorStop(1,concert?"#512ec2":"#0879a5");
    c.fillStyle=gradient;
    c.fillRect(0,0,1024,64);
    c.fillStyle="white";
    c.textAlign="center";
    c.font="900 38px system-ui";
    c.fillText("BookIt",512,46);
    for (const x of [90, 810]) for(let i=0;i<5;i++){
      c.fillStyle="rgba(255,255,255,"+(.95-.14*i)+")";
      c.beginPath();c.moveTo(x+i*25,54);c.lineTo(x+i*25+28,10);
      c.lineTo(x+i*25+42,10);c.lineTo(x+i*25+14,54);c.fill();
    }
    c.fillStyle="#00000044";
    for(let y=0;y<64;y+=3)c.fillRect(0,y,1024,1);
  });
}

export function suites(concert:boolean) {
  return surface(1024,128,(c,rand)=>{
    c.fillStyle="#182236"; c.fillRect(0,0,1024,128);
    for(let i=0;i<24;i++){
      const x=i*43;
      const g=c.createLinearGradient(x,0,x,128);
      g.addColorStop(0,"#071021");
      g.addColorStop(.32,concert?"#574591":rand()>.4?"#e2b881":"#6f91bc");
      g.addColorStop(1,"#142543");
      c.fillStyle=g;c.fillRect(x,8,39,112);
      c.fillStyle="#fff2da";c.fillRect(x+4,26,31,3);
      for(let j=0;j<4;j++){
        const a=x+rand()*38,b=68+rand()*28;
        c.fillStyle=rand()>.5?"#0d1726":"#303147";
        c.beginPath();c.arc(a,b,4,0,Math.PI*2);c.fill();
        c.fillRect(a-6,b+5,12,26);
      }
    }
    c.fillStyle="#142039";c.fillRect(0,108,1024,20);
    c.fillStyle="#b4bfd4";c.fillRect(0,98,1024,3);
  });
}

export function screen() {
  return surface(1024,512,(c,rand)=>{
    c.fillStyle="#100925"; c.fillRect(0,0,1024,512);
    c.globalCompositeOperation="lighter";
    for(let i=0;i<145;i++){
      c.strokeStyle=i%3===0?"#3cecff61":"#fc239e60";
      c.lineWidth=1.4;
      c.beginPath();
      for(let x=0;x<=1024;x+=4) {
        const y=250+Math.sin(x*.007+i*.021)*115+Math.cos(x*.011-i*.016)*68+(i-73)*1.32;
        c.lineTo(x,y);
      }
      c.stroke();
    }
    for(let i=0;i<1700;i++){
      c.fillStyle="#dff5ff92";c.fillRect(rand()*1024,rand()*512,2,2);
    }
    c.globalCompositeOperation="source-over";
    c.fillStyle="#0e092b70";
    for(let y=0;y<512;y+=4)c.fillRect(0,y,1024,1);
  });
}

export function bloomTexture() {
  return surface(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,"#ffffff");g.addColorStop(.11,"#ffffff99");
    g.addColorStop(.43,"#ffffff29");g.addColorStop(1,"#ffffff00");
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
}

export function twilight(concert:boolean) {
  return surface(1024,512,(c,rand)=>{
    const g=c.createLinearGradient(0,0,0,512);
    g.addColorStop(0,"#060b19");
    g.addColorStop(.32,concert?"#160e33":"#1c416e");
    g.addColorStop(.45,concert?"#533467":"#ab8099");
    g.addColorStop(.5,concert?"#b54889":"#ffc786");
    g.addColorStop(.53,"#26374a");g.addColorStop(1,"#060c16");
    c.fillStyle=g;c.fillRect(0,0,1024,512);
    for(let i=0;i<750;i++){
      c.fillStyle="#ffffff19";c.fillRect(rand()*1024,rand()*200,1,1);
    }
    for(let i=0;i<5;i++){
      for(let x=0;x<1024;x+=5){
        const height=rand()*30+8;
        c.fillStyle=i===0?"#344159":"#1a263c";
        c.fillRect(x,261+i*7-height,6,height+24);
        for(let j=0;j<4;j++){
          c.fillStyle="#ffdeaa9c";c.fillRect(x+rand()*5,261+i*7-height*rand(),1,1);
        }
      }
    }
  });
}

// Stylized approach roads and concourses provide scale around the model.
export function precinct() {
  return surface(2048,2048,(c,rand)=>{
    c.fillStyle="#8399a2";
    c.fillRect(0,0,2048,2048);
    c.translate(1024,1024);
    c.scale(2048/3300,2048/3300);
    for(let x=-1500;x<1500;x+=290) for(let z=-1500;z<1500;z+=240) {
      c.fillStyle=rand()>.45?"#93aaa6":"#9bb0bb";
      c.fillRect(x,z,275,222);
      for(let i=0;i<4;i++){
        c.fillStyle="#adbfca";
        c.fillRect(x+12+i*66,z+15,55,130+rand()*50);
      }
    }
    c.fillStyle="#bdcbd2";
    c.beginPath();c.roundRect(-590,-438,1180,876,180);c.fill();
    for(const [width,color] of [[42,"#d4dee5"],[33,"#8298a8"],[3,"#b9cbd5"]] as const){
      c.strokeStyle=color;c.lineWidth=width;
      c.beginPath();c.roundRect(-568,-410,1136,820,164);c.stroke();
    }
    for(let i=0;i<16;i++){
      c.save();c.rotate(i*Math.PI/8);
      c.fillStyle="#e0e7eb";c.fillRect(-11,212,22,183);c.restore();
    }
    for(let i=0;i<4;i++) {
      c.strokeStyle=i===0?"#d5e2e6":"#a6b9c3";
      c.lineWidth=i===0?65:2;
      c.beginPath();c.ellipse(0,0,384+i*15,277+i*15,0,0,Math.PI*2);c.stroke();
    }
    const shade=c.createRadialGradient(0,0,340,0,0,890);
    shade.addColorStop(0,"#28416600");shade.addColorStop(1,"#284166aa");
    c.fillStyle=shade;c.fillRect(-1650,-1650,3300,3300);
  });
}
