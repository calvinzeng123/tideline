import * as T from "three";

export function createHarborRecords(scene,map){
  const root=new T.Group(),spawn=map.SPAWN,forward=map.spawnYaw;
  root.name="Harbor survivor board";scene.add(root);
  let site,score=-Infinity;
  for(const d of [5.8,7.4,8.6])for(const offset of [.92,-.92,1.32,-1.32,.53,-.53]){
    const x=spawn.x-Math.sin(forward+offset)*d,z=spawn.z-Math.cos(forward+offset)*d, y=map.groundHeight(x,z);
    const buildings=map.buildingAt(x,z)||map.buildingAt(x+1.8,z)||map.buildingAt(x-1.8,z);
    const obstructed=map.nearbyObstacles(x,z,3).some(o=>Math.hypot(x-o.x,z-o.z)<o.r+2.1);
    const merit=15-(buildings?90:0)-(obstructed?65:0)-(y<1?75:0)-Math.abs(y-map.groundHeight(spawn.x,spawn.z))*2-.22*d+Math.min(3,map.pathDistance(x,z));
    if(merit>score){site={x,y,z};score=merit;}
  }
  root.position.set(site.x,site.y,site.z);root.rotation.y=Math.atan2(spawn.x-site.x,spawn.z-site.z);
  const timber=new T.MeshStandardMaterial({color:0x6b5744,roughness:.93}),frame=new T.MeshStandardMaterial({color:0x394c4c,metalness:.38,roughness:.68});
  const box=new T.BoxGeometry();function block(x,y,z,w,h,d,m){const part=new T.Mesh(box,m);part.position.set(x,y,z);part.scale.set(w,h,d);part.castShadow=true;root.add(part);}
  for(const side of [-1,1])block(side*1.82,1.51,-.12,.16,3.32,.19,timber);
  block(0,2.05,0,4.10,2.41,.18,frame);block(0,3.30,.03,4.35,.14,.43,frame);
  const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=576;
  const ctx=canvas.getContext("2d"),texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshBasicMaterial({map:texture,toneMapped:false}),panel=new T.Mesh(new T.PlaneGeometry(3.99,2.27),mat);
  panel.position.set(0,2.05,.1);root.add(panel);
  let previous=null;
  return {update(players){
    const ranking=players.slice().sort((a,b)=>(b.wins||0)-(a.wins||0)||(a.slot||0)-(b.slot||0)).slice(0,6);
    const signature=JSON.stringify(ranking.map(p=>[p.name,p.wins||0]));if(signature===previous)return;
    previous=signature;
    ctx.fillStyle="#203433";ctx.fillRect(0,0,1024,576);ctx.fillStyle="#d6af6a";ctx.fillRect(32,30,9,71);
    ctx.font="bold 54px sans-serif";ctx.fillStyle="#f6efdd";ctx.textAlign="left";ctx.fillText("海岛生还榜",62,82);
    ctx.fillStyle="#bbcec2";ctx.font="22px sans-serif";ctx.textAlign="right";ctx.fillText("本房间  /  生还轮数",963,76);
    for(let i=0;i<ranking.length;i++){
      const y=151+i*67,p=ranking[i];
      ctx.fillStyle="#49615a";ctx.fillRect(44,y-33,936,1);ctx.textAlign="left";
      ctx.fillStyle=i===0?"#eee0a6":"#9bb3a3";ctx.font="bold 32px sans-serif";ctx.fillText(String(i+1).padStart(2,"0"),58,y+7);
      ctx.fillStyle="#f0efe2";ctx.font="34px sans-serif";ctx.fillText(String(p.name||"队员"),157,y+7,626);
      ctx.textAlign="right";ctx.font="bold 38px sans-serif";ctx.fillText(String(p.wins||0),952,y+7);
    }
    texture.needsUpdate=true;
  },dispose(){scene.remove(root);texture.dispose();box.dispose();panel.geometry.dispose();timber.dispose();frame.dispose();mat.dispose();}};
}
