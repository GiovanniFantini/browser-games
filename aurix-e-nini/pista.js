"use strict";

const courseLength = 1260;
const halfWidth = 3.45;
const crewHeight = 3.1;
const collisionHalfWidth = 1.188; // Includes clearance around the runners even at maximum lean.
const railLimit = halfWidth - collisionHalfWidth;
const center = s => 21 * Math.sin(s / 62) + 10 * Math.sin(s / 38 + 1);
const tangent = s => 21 / 62 * Math.cos(s / 62) + 10 / 38 * Math.cos(s / 38 + 1);
const curvature = s => -21 / 62 ** 2 * Math.sin(s / 62) - 10 / 38 ** 2 * Math.sin(s / 38 + 1);
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

function loadArt(name) {
  const img = new Image();
  img.src = 'assets/' + name + '.webp';
  return img.decode().then(() => img);
}

class TrackView {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d',{alpha:false});
    this.crewLayer=document.createElement('canvas');
    this.crewLayer.className='crew-layer';
    this.crewLayer.setAttribute('aria-hidden','true');
    canvas.after(this.crewLayer);
    this.crewContext=this.crewLayer.getContext('2d');
    this.composed=document.createElement('canvas');
    this.composed.width=art.equipaggio.width;this.composed.height=art.equipaggio.height;
    this.art=art;
    this.scenery=makeScenery();
    this.lastPose=-1;
    this.shadow=document.createElement('canvas');
    this.shadow.width=this.shadow.height=64;
    const shade=this.shadow.getContext('2d');
    const falloff=shade.createRadialGradient(32,32,1,32,32,32);
    falloff.addColorStop(0,'rgba(73,83,120,.40)');falloff.addColorStop(1,'rgba(73,83,120,0)');
    shade.fillStyle=falloff;shade.fillRect(0,0,64,64);
    this.sprites=prepareSceneryArt(art,this.shadow);
  }
  resize() {
    const ratio = Math.min(window.devicePixelRatio || 1,1.5);
    this.pixelRatio=ratio;
    const w=this.width=Math.round(innerWidth*ratio),h=this.height=Math.round(innerHeight*ratio),horizon=h*.38;
    this.resetWorldQuality();
    const bobHeight=Math.min(h*.46,Math.min(h*1.03,w*.94)*crewHeight/6.9);
    this.crewLayer.width=Math.ceil(1.3*bobHeight);
    this.crewLayer.height=Math.ceil(1.18*bobHeight);
    this.crewLayer.style.width=this.crewLayer.width/ratio+'px';
    this.crewLayer.style.height=this.crewLayer.height/ratio+'px';
    this.crewLayer.style.transformOrigin='50% 91%';
    this.lastPose=-1;
    this.repaintCrew=true;
    this.poses=[];
    this.sky=document.createElement('canvas');
    this.sky.width=Math.ceil(Math.max(w*1.26,h*1.25));
    this.sky.height=Math.ceil(horizon+h*.045);
    this.sky.getContext('2d').drawImage(this.art.alpi,0,0,this.sky.width,this.sky.height);
    this.snow=this.ctx.createLinearGradient(0,horizon+h*.013,0,horizon+h*.11);
    this.snow.addColorStop(0,'rgba(217,227,233,0)');this.snow.addColorStop(.28,'#e1e8ed');this.snow.addColorStop(1,'#e7edf0');
    this.ice=this.ctx.createLinearGradient(0,horizon,0,h);
    this.ice.addColorStop(0,'#e1f4f4');this.ice.addColorStop(.4,'#b4d7e8');this.ice.addColorStop(1,'#d7eaf0');
    this.walls=['#a6cee0','#819fbf'].map((middle,i)=>{
      const gradient=this.ctx.createLinearGradient(0,horizon*.9,0,h);
      gradient.addColorStop(0,'#dae9ef');gradient.addColorStop(.38,middle);
      gradient.addColorStop(1,i?'#7197ae':'#c6e0e8');
      return gradient;
    });
  }
  setWorldScale(scale) {
    this.worldScale=scale;
    this.canvas.width=Math.round(this.width*scale);
    this.canvas.height=Math.round(this.height*scale);
    this.ctx.setTransform(this.canvas.width/this.width,0,0,this.canvas.height/this.height,0,0);
  }
  resetWorldQuality() {
    if(this.worldScale!==1 || this.canvas.width!==this.width || this.canvas.height!==this.height)this.setWorldScale(1);
    this.sampleSeconds=0;this.sampleFrames=0;
    this.qualityTrial=null;this.slowThreshold=.023;
  }
  observeFrame(seconds) {
    if(seconds<=0)return;
    this.sampleSeconds+=Math.min(seconds,.10);this.sampleFrames++;
    if(this.sampleSeconds<1.6)return;
    const mean=this.sampleSeconds/this.sampleFrames;
    this.sampleSeconds=0;this.sampleFrames=0;
    if(this.qualityTrial) {
      const previous=this.qualityTrial;
      this.qualityTrial=null;
      if(mean>=previous.mean*.95) {
        this.setWorldScale(previous.scale);
        this.slowThreshold=previous.mean*1.25;
        return;
      }
    }
    if(mean>this.slowThreshold) {
      const floor=Math.min(1,Math.max(800/this.width,450/this.height));
      const scale=Math.max(floor,this.worldScale>.80?.80:.68);
      if(scale<this.worldScale) {
        this.qualityTrial={scale:this.worldScale,mean};
        this.setWorldScale(scale);
      }
    }
  }
  furPose(race) {
    const time=race.time+race.brakeTime;
    const breeze=(Math.sin(time*7.4)+.48*Math.sin(time*11.2))*.095*race.velocity/maxSpeed;
    return Math.round((clamp(race.furWind+breeze,-1,1)+1)*16);
  }
  drawCrew(g,pose,w,h) {
    const crew=this.art.equipaggio;
    if(!this.poses[pose]) {
      const composed=this.composed,top=194,rows=234;
      const layer=composed.getContext('2d');
      layer.clearRect(0,0,composed.width,composed.height);
      layer.drawImage(crew,0,0);
      layer.clearRect(0,top,crew.width,rows);
      layer.drawImage(this.art['nini-vento'],(pose%6)*crew.width,Math.floor(pose/6)*rows,crew.width,rows,0,top,crew.width,rows);
      layer.globalCompositeOperation='destination-out';
      layer.drawImage(this.art['aurix-vento'],0,396,226,132,142,132,226,132);
      layer.globalCompositeOperation='source-over';
      layer.drawImage(this.art['aurix-vento'],226,396,226,132,142,132,226,132);
      const sprite=document.createElement('canvas');
      sprite.width=Math.min(crew.width,Math.ceil(w));sprite.height=Math.min(crew.height,Math.ceil(h));
      sprite.getContext('2d').drawImage(composed,0,0,sprite.width,sprite.height);
      this.poses[pose]=sprite;
    }
    this.lastPose=pose;
    g.drawImage(this.poses[pose],-w/2,-h,w,h);
  }
  draw(race) {
    const g=this.ctx, w=this.width, h=this.height;
    const pos=race.distance+race.runout,time=race.time+race.brakeTime;
    const rush=clamp((race.velocity-6)/(maxSpeed-6),0,1);
    const horizon=h*(.38-(trackGrade(pos)-.235)*.10);
    const focal=Math.min(h*1.03,w*.94)*(1-.24*rush);
    const left=center(pos), slope=tangent(pos), cameraX=race.cameraX;
    const cameraBack=6.9-1.42*rush, cameraHeight=3.55-.28*rush;
    function slice(s) {
      const z=s-pos+cameraBack;
      const scale=focal/Math.max(.4,z);
      return {x:w*.5+(center(s)-left-slope*(s-pos)-cameraX)*scale,
              y:horizon+cameraHeight*scale,scale,s};
    }
    function strip(a,b,offsetA,heightA,offsetB,heightB,color,farA=heightA,farB=heightB) {
      g.fillStyle=color;
      g.beginPath();
      g.moveTo(a.x+offsetA*a.scale,a.y-heightA*a.scale);
      g.lineTo(b.x+offsetA*b.scale,b.y-farA*b.scale);
      g.lineTo(b.x+offsetB*b.scale,b.y-farB*b.scale);
      g.lineTo(a.x+offsetB*a.scale,a.y-heightB*a.scale);
      g.closePath();g.fill();
    }
    g.drawImage(this.sky,Math.round((w-this.sky.width)/2-slope*w*.12),0);
    g.fillStyle=this.snow;g.fillRect(0,horizon,w,h-horizon);
    const end=Math.floor((pos+176)/4)*4;
    // Sample the snow in world space before drawing any upright scenery.
    const powder=this.art.neve;
    for(let s=end-4;s>pos-cameraBack-4;s-=4) {
      const a=slice(s),b=slice(s+4);
      if(b.y>=h)break;
      const span=Math.max(w*1.25,28*(a.scale+b.scale));
      const shift=clamp((a.x+b.x-w)/2,-(span-w)/2,(span-w)/2);
      const v=((-(s+4)%32+32)%32)*powder.height/32;
      g.globalAlpha=.38*clamp((155-(s-pos))/90,0,1);
      const top=Math.round(b.y),height=Math.round(a.y)-top;
      if(height<=0 || g.globalAlpha===0)continue;
      const origin=(w-span)/2+shift;
      // The opaque track covers the intersection of its two projected cross-sections.
      const leftEdge=clamp(Math.ceil(Math.max(a.x-halfWidth*a.scale,b.x-halfWidth*b.scale))+1,0,w);
      const rightEdge=clamp(Math.floor(Math.min(a.x+halfWidth*a.scale,b.x+halfWidth*b.scale))-1,leftEdge,w);
      const texelsPerPixel=powder.width/span;
      if(leftEdge>0)g.drawImage(powder,-origin*texelsPerPixel,v,leftEdge*texelsPerPixel,powder.height/8,0,top,leftEdge,height);
      if(rightEdge<w)g.drawImage(powder,(rightEdge-origin)*texelsPerPixel,v,(w-rightEdge)*texelsPerPixel,powder.height/8,rightEdge,top,w-rightEdge,height);
    }
    g.globalAlpha=1;
    let far=slice(end);
    for(let s=end-4;s>pos-cameraBack-4;s-=4) {
      const near=slice(s);
      // The bend raises the outside lip of the ice channel.
      const bend=clamp(curvature(s)*48,-.55,.55);
      const nextBend=clamp(curvature(s+4)*48,-.55,.55);
      strip(near,far,-halfWidth,0,halfWidth,0,this.ice);
      if (s-pos<78 && far.y<h && near.y>horizon) {
        const tile=this.art.ghiaccio;
        const bands=s-pos<14 ? 8 : 2;
        // The current path is the ice trapezoid drawn immediately above.
        g.save();g.clip();
        g.globalAlpha=.32*clamp((78-(s-pos))/24,0,1);
        for(let band=0;band<bands;band++) {
          const from=s+4*band/bands, to=s+4*(band+1)/bands;
          const bottom=slice(from), top=slice(to);
          if(top.y>=h)continue;
          const sourceY=(((-to)%16+16)%16)*tile.height/16;
          const x0=Math.min(bottom.x-halfWidth*bottom.scale,top.x-halfWidth*top.scale);
          const x1=Math.max(bottom.x+halfWidth*bottom.scale,top.x+halfWidth*top.scale);
          g.drawImage(tile,0,sourceY,tile.width,(to-from)*tile.height/16,
            x0,top.y,x1-x0,bottom.y-top.y+.5);
        }
        g.restore();
      }
      if(s>=520 && s<528)strip(near,far,-halfWidth,0,halfWidth,0,'rgba(49,77,107,.24)');
      for(const side of [-1,1]) {
        const wall=1.05-side*bend;
        const nextWall=1.05-side*nextBend;
        strip(near,far,side*halfWidth,0,side*(halfWidth+.72),wall,this.walls[side<0?0:1],0,nextWall);
        if(near.scale*.04>=.5)strip(near,far,side*(halfWidth+.31),wall*.45,side*(halfWidth+.35),wall*.51,'#c5e1ef',nextWall*.45,nextWall*.51);
        strip(near,far,side*(halfWidth+.72),wall,side*(halfWidth+.94),wall+.02,'#fbf8e9',nextWall,nextWall+.02);
        strip(near,far,side*(halfWidth+.94),wall+.02,side*(halfWidth+1.12),wall-.18,'#b5cedb',nextWall+.02,nextWall-.18);
        // Long, intermittent skate scratches and peach reflections.
        for(let i=0;i<3;i++) {
          const scratchWidth=i===2?.041:.013;
          if(near.scale*scratchWidth<.5)continue;
          const line=side*(.56+i*.94+.12*Math.sin(s*.024+i));
          strip(near,far,line,0,line+scratchWidth,0,i===2?'#f8e4d7':'#9ebed2');
        }
        const index=Math.abs(Math.floor(s/4));
        // Short paint marks and ice cuts are fixed in the world and sweep past the runners.
        if(s-pos<70 && s>=0 && s<courseLength){
          const tip=slice(s+1.15);
          const edge=side*(halfWidth+.38);
          strip(near,tip,edge,wall*.58,edge+side*.12,wall*.74,
            index%4===0?'#d77659':'#668fa1',nextWall*.58,nextWall*.74);
          const groove=side*(1.15+(index*7+(side+1)*3)%13*.14);
          strip(near,tip,groove,0,groove+.025,0,'#83adc1');
        }
        const fenced=(s<120 || (s>=464 && s<572) || s>1056);
        if(fenced && s>pos-cameraBack+1) {
          const offset=side*5;
          const x=near.x+offset*near.scale,xf=far.x+offset*far.scale;
          g.strokeStyle='#89664d';g.lineWidth=Math.max(1,.12*far.scale);
          g.beginPath();g.moveTo(x,near.y-1.6*near.scale);g.lineTo(xf,far.y-1.6*far.scale);
          g.moveTo(x,near.y-1.23*near.scale);g.lineTo(xf,far.y-1.23*far.scale);g.stroke();
          g.fillStyle='#775642';g.fillRect(x,near.y-1.72*near.scale,.12*near.scale,1.72*near.scale);
        }
        if((fenced || Math.abs(bend)>.3) && index%5===0 && side===(index%2?-1:1))drawRaceFlag(g,near,side,time,index);
        if(index%4===0) {
          const x=near.x+side*(halfWidth+1)*near.scale;
          g.fillStyle=index%8===0?'#ef8268':'#25596b';
          g.fillRect(x,near.y-(wall+.65)*near.scale,Math.max(1,.12*near.scale),.65*near.scale);
        }
      }
      if(s>pos-cameraBack+1) {
        g.globalAlpha=clamp((176-(s-pos))/34,0,1);
        drawScenery(g,this.sprites,this.scenery.get(s),near,w);
        g.globalAlpha=1;
      }
      if((s===524 || s===courseLength) && s>=pos) {
        const finish=s===courseLength;
        const width=(finish?15:19)*near.scale,height=(finish?9.5:11.5)*near.scale;
        g.globalAlpha=clamp((176-(s-pos))/34,0,1);
        g.drawImage(finish?this.art.arco:this.art.ponte,near.x-width/2,near.y-height,width,height);
        g.globalAlpha=1;
      }
      if(s===courseLength && s>pos-cameraBack+1) {
          for(let j=0;j<12;j++)strip(near,slice(s+.5),-halfWidth+j*halfWidth/6,0,-halfWidth+(j+1)*halfWidth/6,0,j%2?'#314855':'#fff');
      }
      far=near;
      if(s-pos+cameraBack<1)break;
    }
    // Both grooves are laid down in track coordinates, so a correction leaves a curved wake.
    for(const side of [-1,1]) {
      g.beginPath();
      for(const mark of race.tracks) {
        if(mark.s<pos-2.8)continue;
        const point=slice(mark.s);
        g.lineTo(point.x+(mark.x+side*.78)*point.scale,point.y);
      }
      g.strokeStyle='rgba(72,119,150,'+(.34+.30*race.slip)+')';
      g.lineWidth=Math.max(1,h*.0025);g.stroke();
    }
    const here=slice(pos), bobH=Math.min(h*.46,here.scale*crewHeight),bobW=bobH*this.art.equipaggio.width/this.art.equipaggio.height;
    const layer=this.crewLayer,draw=this.crewContext;
    const overhead=[524,courseLength].find(s=>s<pos && pos<s+cameraBack-1);
    const underBridge=overhead!==undefined;
    const anchorX=layer.width/2,anchorY=layer.height*.91;
    const leftPx=here.x+race.x*here.scale-anchorX,topPx=here.y-anchorY;
    const availableLean=Math.max(0,((halfWidth-Math.abs(race.x))*here.scale-bobW/2)/bobH);
    const angle=clamp(race.roll,-availableLean,availableLean);
    const rotation=underBridge?0:angle;
    layer.style.transform='translate3d('+(leftPx/this.pixelRatio)+'px,'+(topPx/this.pixelRatio)+'px,0) rotate('+rotation+'rad)';
    const pose=this.furPose(race);
    const pace=race.velocity/maxSpeed;
    const frame=value=>Math.round((clamp(value,-1,1)+1)*8);
    const leftHair=frame(race.hair+.13*pace*Math.sin(time*8));
    const rightHair=frame(race.hair+.16*pace*Math.sin(time*7.1+.8));
    const cloth=frame(race.cloth);
    const detailKey=(leftHair*17+rightHair)*17+cloth;
    const braking=race.brakeTime>0;
    const spray=clamp(race.slip*.82+race.impact+(race.contact?.55:0)+(braking?.62:0),0,1)*pace;
    const spraying=spray>.11;
    if(!this.repaintCrew && !spraying && !underBridge && pose===this.lastPose && detailKey===this.lastDetail)return;
    this.repaintCrew=spraying || underBridge;
    this.lastDetail=detailKey;
    draw.clearRect(0,0,layer.width,layer.height);
    draw.save();
    draw.translate(anchorX,anchorY);
    if(underBridge)draw.rotate(angle);
    draw.fillStyle='rgba(28,66,93,.25)';draw.beginPath();draw.ellipse(0,-bobH*.08,bobW*.46,bobH*.10,0,0,Math.PI*2);draw.fill();
    this.drawCrew(draw,pose,bobW,bobH);
    const unit=bobH/this.art.equipaggio.height;
    for(const [part,cell] of [leftHair,rightHair,cloth].entries()) {
      draw.drawImage(this.art['aurix-vento'],cell*226,part*132,226,132,
        -bobW/2+142*unit,-bobH+132*unit,226*unit,132*unit);
    }
    if(spraying) {
      const side=race.contact?Math.sign(race.x):Math.sign(race.sideSpeed)||1;
      for(let i=0;i<Math.ceil(24*spray);i++) {
        const phase=(time*(1.8+pace)+i*.618)%1;
        const runner=i%(braking?2:4)===0?-side:side;
        const x=runner*bobW*(.39+phase*(.16+.30*spray));
        const y=bobH*(-.06-.18*spray*Math.sin(Math.PI*phase)+.12*phase);
        draw.fillStyle='rgba(246,253,255,'+(.85*(1-phase))+')';
        draw.fillRect(x,y,unit*(2+3*spray),unit*(2+phase*3));
      }
    }
    draw.restore();
    if(underBridge) {
      const bridge=slice(overhead),k=bridge.scale,finish=overhead===courseLength;
      const art=finish?this.art.arco:this.art.ponte;
      const span=(finish?15:19)*k,rise=(finish?9.5:11.5)*k;
      const x=bridge.x-span/2,y=bridge.y-rise;
      g.drawImage(art,x,y,span,rise);
      // Only the bridge pixels between the camera and the sled obscure the crew.
      draw.save();
      draw.globalCompositeOperation='destination-out';
      draw.drawImage(art,x-leftPx,y-topPx,span,rise);
      draw.restore();
    }
  }
}
