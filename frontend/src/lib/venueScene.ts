import * as T from "three";
import { addArchitecture } from "./venueArchitecture";
import { concrete, pitchMap, precinct } from "./venueMaterials";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { blockShape, point, seatPositions, zoneColor, type Position } from "./bowlGeometry";
import { type Block, type Bowl } from "./venue";

export function createScene(canvas: HTMLCanvasElement, labels: HTMLDivElement, layout: Bowl, title: string, blocks: Block[],
  pick: (seat: Position) => void, open: (code: number) => void, hint: (label: string) => void) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new T.Scene();
  scene.background = new T.Color("#101b30");
  const concert = layout === "concert";
  scene.fog = new T.FogExp2(concert ? "#281942" : "#425877",.00037);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  addArchitecture(scene, layout, blocks);
  const camera = new T.PerspectiveCamera(44, 1, 5, 2600);
  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = 26;
  controls.maxDistance = 1700;
  controls.maxPolarAngle = Math.PI * .49;
  const light = new T.DirectionalLight(concert ? 0xa8b3ff : 0xffedda, concert ? 1.5 : 2.45);
  light.position.set(-165,550,245);
  light.castShadow=true;
  Object.assign(light.shadow.camera, {left:-380,right:380,top:380,bottom:-380,near:20,far:1100});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.mapSize.setScalar(2048);
  light.shadow.bias=-.00015;
  light.shadow.normalBias=.1;
  const ambient=new T.HemisphereLight(0xe6f2ff,0xb2bbcc,2);
  scene.add(ambient, light);
  const cube = new T.BoxGeometry();
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color:string) {
    const m = new T.Mesh(cube, new T.MeshStandardMaterial({color}));
    m.scale.set(w,h,d);
    m.position.set(x,y,z);
    m.castShadow=m.receiveShadow=true;
    scene.add(m);
    return m;
  }
  const base = new T.Mesh(new T.CylinderGeometry(1,1,6,128), new T.MeshStandardMaterial({color:"#37475d"}));
  base.scale.set(345,1,239);
  base.position.y = -3;
  base.receiveShadow=true;
  scene.add(base);
  const plaza=new T.Mesh(new T.PlaneGeometry(3300,3300),new T.MeshStandardMaterial({map:precinct()}));
  plaza.rotation.x=-Math.PI/2;
  plaza.position.y=-6.1;
  plaza.receiveShadow=true;
  scene.add(plaza);
  if (layout === "concert") {
    box(0,7,-155,222,14,86,"#131927");
    box(0,47,-190,212,72,6,"#242242");
    for(let step=0;step<6;step++) {
      box(0,13-step*1.85,-110+step*1.3,48,2,1.4,"#252038");
      box(0,14.06-step*1.85,-109.5+step*1.3,48,.15,.25,"#faa5ed");
    }
    for(const x of [-105,105]) box(x,50,-128,8,84,8,"#111827");
    box(0,91,-128,218,6,6,"#818cf8");
    // Use the same boundaries as the two standing areas on the plan.
    const pit = new T.Shape();
    pit.moveTo(-87,101).lineTo(87,101).lineTo(154,24).lineTo(-154,24);
    const floor = new T.Shape();
    floor.moveTo(-156,15).lineTo(156,15).quadraticCurveTo(156,-91,0,-98).quadraticCurveTo(-156,-91,-156,15);
    for (const [id, shape] of [[0,pit],[2,floor]] as const) {
      const zone = new T.Mesh(new T.ExtrudeGeometry(shape,{depth:2,bevelEnabled:false}).rotateX(-Math.PI/2),
        new T.MeshStandardMaterial({color:id===0?"#713f62":"#334272", roughness:.53}));
      zone.userData.zone = id;
      scene.add(zone);
    }
    for (const side of [-1,1]) {
      for (let i=0;i<5;i++) box(side*95,75-i*9,-124,13,8,9,"#0f172a");
      box(side*74,15,-118,38,2,4,"#b4eeff");
    }
    for(let i=-6;i<=6;i++) box(i*14,87,-124,6,3,4,i%2 ? "#f1caff" : "#a5ffff");
  } else {
    const cricket = /cricket|t20|ipl|odi|kkr|sunrisers/i.test(title);
    const indoor = /kabaddi|basketball|badminton/i.test(title);
    if (cricket) {
      const turf = new T.Mesh(new T.CircleGeometry(1,128),
        new T.MeshStandardMaterial({map:pitchMap(),roughness:1}));
      turf.rotation.x = -Math.PI/2;
      turf.position.y=1;
      turf.scale.set(163,102,1);
      turf.receiveShadow=true;
      scene.add(turf);
      for(const side of [-1,1]) {
        for(const x of [-.92,0,.92]) box(x,2.35,side*26,.25,2.7,.25,"#fce7b0");
        box(0,3.74,side*26,2.2,.18,.22,"#fff7eb");
      }
    } else {
      box(0,1,0,294,2,154,indoor ? "#7446a3" : "#148255");
      for(const x of [-146,0,146]) box(x,2,0,1.6,1,154,"#ffffff");
      for(const z of [-76,76]) box(0,2,z,294,1,1.6,"#ffffff");
      for(const side of [-1,1]) {
        box(side*106,2,0,1.6,1,indoor ? 154 : 84,"#ffffff");
        if (!indoor) for(const z of [-42,42]) box(side*126,2,z,40,1,1.6,"#ffffff");
      }
    }
  }

  // Build each terrace along the same elliptical edges as the SVG.
  const terraces: T.BufferGeometry[] = [];
  const seats = blocks.flatMap(block => {
    const {a,b,tier} = blockShape(layout,block);
    const rowWidth = block.plan.width;
    const rows = Math.ceil(block.seats.length/rowWidth);
    const positions = seatPositions(layout,block);
    for(let r=0;r<rows;r++) {
      const shape = new T.Shape();
      for(const edge of [0,1]) for(let j=0;j<=12;j++) {
        const [x,y] = point(a+(b-a)*(edge ? 12-j : j)/12,tier+.06+.88*(r+edge)/rows);
        if(!edge && !j) shape.moveTo(x-350,245-y);
        else shape.lineTo(x-350,245-y);
      }
      const geo = new T.ExtrudeGeometry(shape,{depth:positions[r*rowWidth].elevation,bevelEnabled:false});
      terraces.push(geo.rotateX(-Math.PI/2));
    }
    return positions.map(p=>({...p, size:Math.min(1.86,7.2/rows,(b-a)*Math.PI/180/(6*rowWidth) *
      Math.hypot((181+76*p.level)*Math.cos(p.angle*Math.PI/180),(113+58*p.level)*Math.sin(p.angle*Math.PI/180))), free:block.free.has(p.id), color:zoneColor(layout,block.section)}));
  });
  if (terraces.length) {
    const stands=new T.Mesh(mergeGeometries(terraces),new T.MeshStandardMaterial({
      color:concert?"#586078":"#9dabc0",map:concrete(),roughness:.96}));
    stands.castShadow=stands.receiveShadow=true;
    stands.userData.occluder=true;
    scene.add(stands);
    terraces.forEach(g=>g.dispose());
  }
  // Assemble a folding stadium chair once and instance it per ticket.
  const detailed=seats.length < 4500;
  function chairSet(count: number, close: boolean) {
    function part(w:number,h:number,d:number,x:number,y:number,z:number,tilt=0) {
      const g=close ? new RoundedBoxGeometry(w,h,d,1,.22) : new T.BoxGeometry(w,h,d).toNonIndexed();
      return g.rotateX(tilt).translate(x,y,z);
    }
    const shell=[part(4.85,.68,4.15,0,2.52,-.16,-.04),part(4.72,3.88,.61,0,4.36,1.86,.15)];
    const frame=[part(.74,2.45,.85,0,1.22,.5),part(3.6,.28,1.72,0,.16,.5)];
    if(close) for(const side of [-1,1]){
      shell.push(part(.58,3.42,.92,side*2.11,4.26,1.53,.15));
      frame.push(part(.32,1.9,.38,side*2.43,3.08,.6),part(.4,.37,3.25,side*2.43,4.1,.15));
    }
    const chairs = new T.InstancedMesh(mergeGeometries(shell),
      new T.MeshStandardMaterial({roughness:.38}),count);
    const mounts = new T.InstancedMesh(mergeGeometries(frame),
      new T.MeshStandardMaterial({roughness:.63,color:"#202636"}),count);
    for (const g of [...shell,...frame]) g.dispose();
    chairs.receiveShadow=mounts.receiveShadow=true;
    chairs.castShadow=mounts.castShadow=close;
    mounts.visible=close;
    if(count) chairs.setColorAt(0, new T.Color("white"));
    scene.add(chairs,mounts);
    return {chairs,mounts};
  }
  const {chairs,mounts}=chairSet(seats.length,detailed);
  const transform = new T.Object3D();
  function matrix(p:typeof seats[number]) {
    transform.position.set(p.x-350,p.elevation,p.y-245);
    transform.rotation.set(0,Math.atan2(p.x-350,p.y-245),0);
    transform.scale.setScalar(p.size);
    transform.updateMatrix();
    return transform.matrix;
  }
  const byBlock = new Map<number, typeof seats>();
  const edges = blocks.map(block=>({code:block.code,...blockShape(layout,block)}));
  for (const seat of seats) {
    if (!byBlock.has(seat.code)) byBlock.set(seat.code, []);
    byBlock.get(seat.code)!.push(seat);
  }
  const offsets = new Map<number,number>();
  seats.forEach((p,i)=>{
    if (!offsets.has(p.code)) offsets.set(p.code,i);
    chairs.setMatrixAt(i,matrix(p));
    if(detailed) mounts.setMatrixAt(i,transform.matrix);
  });
  // Only the focused block needs molded chairs, armrests and exact mesh picking.
  const close = detailed ? null : chairSet(Math.max(...blocks.map(b=>b.seats.length)),true);
  let closeStart = -1;
  if (close) close.chairs.count=close.mounts.count=0;
  function focusChairs(code:number|null) {
    if(!close) return;
    const start = code===null ? -1 : offsets.get(code) ?? -1;
    if(start===closeStart) return;
    for(let i=0;i<close.chairs.count;i++) chairs.setMatrixAt(closeStart+i,matrix(seats[closeStart+i]));
    closeStart=start;
    const count = start<0 ? 0 : byBlock.get(code!)!.length;
    close.chairs.count=close.mounts.count=count;
    const hidden=new T.Matrix4().makeScale(0,0,0);
    const color=new T.Color();
    for(let i=0;i<count;i++) {
      chairs.setMatrixAt(start+i,hidden);
      close.chairs.setMatrixAt(i,matrix(seats[start+i]));
      close.mounts.setMatrixAt(i,transform.matrix);
      chairs.getColorAt(start+i,color);
      close.chairs.setColorAt(i,color);
    }
    chairs.instanceMatrix.needsUpdate=true;
    close.chairs.instanceColor!.needsUpdate=true;
    for(const mesh of [close.chairs,close.mounts]) {
      mesh.instanceMatrix.needsUpdate=true;
      mesh.computeBoundingSphere();
    }
    renderer.shadowMap.needsUpdate=true;
  }
  // Project the accessible HTML labels through the same camera as the meshes.
  // This also gives mobile users larger targets than a chair's visible surface.
  const anchors = new Map<number,T.Vector3>();
  for(const block of blocks) {
    const {center,tier}=blockShape(layout,block);
    const [x,y]=point(center,tier+.5);
    anchors.set(block.code,new T.Vector3(x-350,30+tier*40,y-245));
  }
  anchors.set(0,new T.Vector3(0,4,-60));
  anchors.set(2,new T.Vector3(0,4,44));
  const locations = new Map(seats.map(p=>[p.id, new T.Vector3(p.x-350,p.elevation+5*p.size,p.y-245)]));
  const projected = new T.Vector3();
  function draw() {
    renderer.render(scene,camera);
    const occupied: [number,number][] = [];
    for (const label of labels.querySelectorAll<HTMLElement>("[data-anchor]")) {
      const source = label.dataset.kind==="seat" ? locations : anchors;
      const anchor = source.get(Number(label.dataset.anchor));
      if (!anchor) { label.hidden=true; continue; }
      projected.copy(anchor).project(camera);
      const x=(projected.x+1)*canvas.clientWidth/2;
      const y=(1-projected.y)*canvas.clientHeight/2;
      const gap = label.dataset.kind==="seat" ? Math.min(28,canvas.clientWidth/13) : 35;
      label.hidden = projected.z>1 || projected.z< -1 || x<10 || x>canvas.clientWidth-10 || y<10 || y>canvas.clientHeight-10 ||
        occupied.some(([a,b])=>Math.abs(x-a)<gap && Math.abs(y-b)<21);
      if (!label.hidden) {
        label.style.left=x+"px";
        label.style.top=y+"px";
        occupied.push([x,y]);
      }
    }
  }
  controls.addEventListener("change",draw);
  let focused: number | null = null;
  let rowStart = 0;
  function view(id: number | null, blockCode: number | null, start = 0) {
    rowStart = start;
    focused = blockCode;
    focusChairs(blockCode);
    const p = seats.find(s=>s.id===id);
    const block = blocks.find(b=>b.code===blockCode);
    const dense = block && block.plan.width > 10;
    controls.minDistance = dense ? 7 : 26;
    controls.enabled = !p;
    camera.near = p ? .2 : dense ? .8 : 5;
    controls.enablePan = false;
    if (p) {
      camera.fov = 68;
      camera.position.set(p.x-350,p.elevation+8*p.size,p.y-245);
      camera.lookAt(0,layout==="concert"?35:0,layout==="concert"?-145:0);
    } else if (block) {
      const {center,tier}=blockShape(layout,block);
      const [x,y]=point(center,tier+.5);
      const angle=center*Math.PI/180;
      // Aim the camera perpendicular to the block tangent so the seat row
      // runs horizontally even along the curved ends of the arena.
      const normal = new T.Vector3(-Math.sin(angle)/(181+76*(tier+.5)),0,
        Math.cos(angle)/(113+58*(tier+.5))).normalize();
      const facing = normal.clone().multiplyScalar(.72).setY(.7).normalize();
      const right = new T.Vector3(-normal.z,0,normal.x);
      const up = new T.Vector3().crossVectors(facing,right);
      const middle = new T.Vector3(x-350,23+tier*40,y-245);
      const slope = Math.tan(Math.PI/8);
      const group = byBlock.get(block.code) ?? [];
      const width = block.plan.width;
      const from = canvas.clientWidth < 650 ? start : start - start % width;
      const visible = dense ? group.slice(from, from + (canvas.clientWidth < 650 ? 10 : width)) : group;
      if (dense && visible.length) {
        middle.set(0,0,0);
        visible.forEach(seat=>middle.add(locations.get(seat.id)!));
        middle.divideScalar(visible.length);
      }
      let distance=dense ? 10 : 80;
      for (const seat of visible) {
        const relative=locations.get(seat.id)!.clone().sub(middle);
        distance = Math.max(distance, relative.dot(facing)+
          Math.max(Math.abs(relative.dot(right))/Math.min(dense ? 2 : 1.48,camera.aspect),Math.abs(relative.dot(up)))/(.88*slope));
      }
      camera.fov=45;
      controls.target.copy(middle);
      camera.position.copy(middle).addScaledVector(facing,distance);
      controls.update();
    } else {
      camera.fov = 44;
      const distance=Math.max(1,1.18/camera.aspect);
      camera.position.set(concert ? 0 : 245,concert ? 615 : 602,concert ? 563 : 501).multiplyScalar(distance);
      controls.target.set(0,20,0);
      controls.update();
    }
    camera.updateProjectionMatrix();
    draw();
  }
  function zoom(factor:number) {
    if(!controls.enabled) return;
    camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);
    controls.update();
  }
  const observer = new ResizeObserver(()=>{
    const {clientWidth:w,clientHeight:h}=canvas;
    if(!w || !h) return;
    renderer.setSize(w,h,false);
    const previousAspect=camera.aspect;
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    if(previousAspect!==camera.aspect && controls.enabled) view(null,focused,rowStart);
    else draw();
  });
  observer.observe(canvas);
  function lighting(day:boolean) {
    ambient.intensity=day ? 2.3 : concert ? 1.15 : 1.62;
    ambient.color.set(day ? 0xf4faff : concert ? 0xc7baff : 0xddeaff);
    ambient.groundColor.set(day ? 0xcad2e0 : 0x756f89);
    light.color.set(day ? 0xfff9ea : concert ? 0xa8b3ff : 0xffedda);
    light.intensity=day ? 2.7 : concert ? 1.5 : 2.45;
    plaza.material.color.set(day ? "#ffffff" : "#364360");
    scene.fog = new T.FogExp2(day ? "#b6cde6" : concert ? "#281942" : "#425877",day ? .00046 : .00037);
    scene.children.forEach(m=>{
      if(m instanceof T.Sprite) m.visible=!day;
      if(m instanceof T.Mesh && m.geometry.type==="SphereGeometry") m.visible=!day;
    });
    scene.background = new T.Color(day ? "#aacff4" : "#101b30");
    draw();
  }
  const interactive=scene.children.filter(m=>(detailed && m===chairs) || m===close?.chairs || m.userData.occluder || m.userData.zone!==undefined);
  const ray = new T.Raycaster();
  let chosen = new Set<number>();
  let busy = new Set<number>();
  let startX=0, startY=0, dragged=false;
  function hit(e:PointerEvent) {
    if (!controls.enabled) return;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera);
    const first=ray.intersectObjects(interactive,false)[0];
    if(close && first?.object===close.chairs && first.instanceId!==undefined) return seats[closeStart+first.instanceId];
    if(first?.object.userData.zone!==undefined) return first.object.userData.zone as number;
    // Intersect the terrace, then test only its block instead of raycasting
    // through tens of thousands of individual chair instances on pointer move.
    if(!detailed && first?.object.userData.occluder) {
      const {x,y,z}=first.point;
      const tier=y>=45 ? 1 : 0;
      const level=tier+(y-5-tier*40)/32;
      const angle=Math.atan2(x/(181+76*level),-z/(113+58*level))*180/Math.PI;
      const edge=edges.find(b=>b.tier===tier && Math.abs((angle-b.center+540)%360-180)<=(b.b-b.a)/2);
      if(!edge || edge.code===focused) return;
      const group=byBlock.get(edge.code);
      if(!group) return;
      let nearest;
      let min=Infinity;
      for(const p of group) {
        const d=(p.x-350-x)**2+(p.y-245-z)**2+(p.elevation-y)**2;
        if(d<min){min=d;nearest=p;}
      }
      return nearest;
    }
    if(first?.object===chairs && first.instanceId!==undefined) return seats[first.instanceId];
  }
  canvas.onpointerdown=e=>{ startX=e.clientX; startY=e.clientY; dragged=!e.isPrimary; };
  canvas.onpointermove=e=>{
    if(e.buttons) {
      if(Math.hypot(e.clientX-startX,e.clientY-startY)>4) dragged=true;
      return;
    }
    const p=hit(e);
    if(typeof p==="number") {
      canvas.style.cursor="pointer";
      hint(p===0 ? "Fan Pit · Standing" : "Floor · Standing");
      return;
    }
    canvas.style.cursor=p?"pointer":"grab";
    hint(p ? `Block ${p.code} · ${p.label} · ${chosen.has(p.id) ? "Selected" : busy.has(p.id) ? "Held" : p.free ? "Available" : "Unavailable"}` : "");
  };
  canvas.onpointerup=e=>{
    if(dragged || !e.isPrimary || e.button!==0) return;
    const p=hit(e);
    if(typeof p==="number") open(p);
    else if(p) {
      if (focused===p.code) pick(p);
      else open(p.code);
    }
  };
  canvas.onpointerleave=()=>hint("");
  return {
    view, zoom, draw, lighting,
    highlight(ids:number[], held:number[]) {
      chosen = new Set(ids);
      busy = new Set(held);
      seats.forEach((p,i)=>{
        const color=new T.Color(ids.includes(p.id)?"#ffcf25":busy.has(p.id)?"#fb923c":p.free?p.color:concert?"#504c7d":"#758ba9");
        chairs.setColorAt(i,color);
        if(close && p.code===focused) close.chairs.setColorAt(i-closeStart,color);
      });
      if(close?.chairs.instanceColor) close.chairs.instanceColor.needsUpdate=true;
      if(chairs.instanceColor) chairs.instanceColor.needsUpdate=true;
      draw();
    },
    dispose() {
      observer.disconnect();
      controls.dispose();
      canvas.onpointerdown=canvas.onpointerup=canvas.onpointermove=canvas.onpointerleave=null;
      scene.traverse(obj=>{
        if(obj instanceof T.Mesh || obj instanceof T.Sprite) {
          if(obj instanceof T.Mesh) obj.geometry.dispose();
          if(obj instanceof T.InstancedMesh) obj.dispose();
          obj.material.map?.dispose();
          obj.material.dispose();
        }
      });
      light.shadow.dispose();
      renderer.dispose();
    }
  };
}
