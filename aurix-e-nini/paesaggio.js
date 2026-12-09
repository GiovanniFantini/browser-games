"use strict";

// Each group is attached to one four-metre track section, in drawing order.
function makeScenery() {
  const sections=new Map();
  let seed=84613;
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  function place(s,art,offset,height,width,mirror=false) {
    const key=Math.round(s/4)*4;
    if(!sections.has(key))sections.set(key,[]);
    sections.get(key).push({art,offset,height,width,mirror});
  }
  for(const side of [-1,1]) {
    for(let s=-8;s<courseLength+160;s+=12+Math.floor(random()*20)) {
      const height=7+random()*5;
      place(s,'abeti',side*(16+random()*13),height,height*1.12,random()>.5);
    }
    for(let s=4;s<courseLength+120;s+=10+Math.floor(random()*16)) {
      const height=4+random()*4;
      place(s,'larice',side*(8+random()*7),height,height*.62,random()>.5);
    }
    for(let s=16;s<courseLength;s+=23+Math.floor(random()*28)) {
      const height=1.2+random()*1.7;
      place(s,'rocce',side*(5.35+height*.8+random()*4),height,height*1.6,random()>.5);
    }
  }
  for(const [s,x,h] of [[48,-12,6],[148,15,7],[364,-17,6],[468,12,6],[574,-14,7],
    [882,16,6],[1096,-15,6],[1200,12,7],[1292,-15,7]])place(s,'rifugio',x,h,h*1.35,x>0);
  for(const [s,x] of [[72,7.8],[504,-8],[548,8.5],[1128,-8],[1180,8],
    [1220,-8],[1240,8],[1276,-8]])place(s,'tribuna',x,3.2,4.7,x<0);
  for(const group of sections.values())group.sort((a,b)=>Math.abs(b.offset)-Math.abs(a.offset));
  return sections;
}

// Each sprite includes its ground shadow. Keep both orientations because the
// illumination stays on the same side when an object is mirrored.
function prepareSceneryArt(art,shadow) {
  const sprites={};
  for(const name of ['abeti','larice','rocce','rifugio','tribuna']) {
    sprites[name]=[false,true].map(mirror=>{
      const source=art[name],tile=document.createElement('canvas');
      const w=source.width,h=source.height;
      tile.width=Math.ceil(w*1.17);tile.height=Math.ceil(h*1.05);
      const g=tile.getContext('2d');
      g.drawImage(shadow,w*.04,h*.91,w*1.13,h*.14);
      if(mirror){g.translate(w,0);g.scale(-1,1);}
      g.drawImage(source,0,0);
      const levels=[tile];
      while(levels.at(-1).height>48) {
        const previous=levels.at(-1),small=document.createElement('canvas');
        small.width=Math.ceil(previous.width/2);small.height=Math.ceil(previous.height/2);
        small.getContext('2d').drawImage(previous,0,0,small.width,small.height);
        levels.push(small);
      }
      return levels;
    });
  }
  return sprites;
}

function drawScenery(g,sprites,section,near,width) {
  if(!section)return;
  for(const prop of section) {
    const w=prop.width*near.scale, h=prop.height*near.scale;
    const x=near.x+prop.offset*near.scale, y=near.y;
    if(x+w*.67<0 || x-w/2>width)continue;
    const levels=sprites[prop.art][Number(prop.mirror)];
    const level=Math.floor(Math.log2(levels[0].height/Math.max(1,h*1.05)));
    const img=levels[clamp(level,0,levels.length-1)];
    g.drawImage(img,x-w/2,y-h,w*1.17,h*1.05);
  }
}

function drawRaceFlag(g,p,side,time,index) {
  const k=p.scale, x=p.x+side*5.25*k,y=p.y,top=y-3.1*k;
  g.fillStyle='#775f51';g.fillRect(x,top,.075*k,3.1*k);
  const ripple=Math.sin(time*3+index)*.13;
  g.fillStyle=index%3?'#d86f55':'#267079';
  g.beginPath();g.moveTo(x,top);g.quadraticCurveTo(x+.53*k,top+.16*k,x+1.05*k,top+ripple*k);
  g.lineTo(x+.82*k,top+(.48+ripple)*k);g.lineTo(x,top+.66*k);g.closePath();g.fill();
}
