const canvas = $('canvas')
const pool = canvas.getContext('2d',{alpha:false})
let g = pool
const swimmerLayer = document.createElement('canvas')
const body = swimmerLayer.getContext('2d')
// La dimensione interna resta invariata durante la vasca. La pagina adatta
// il canvas alla finestra senza riallocare i due livelli a metà bracciata.
function setupCanvas() {
  const scale = .75
  canvas.width = Math.round(1280*scale)
  canvas.height = Math.round(720*scale)
  swimmerLayer.width = Math.ceil(710*scale)
  swimmerLayer.height = Math.ceil(490*scale)
  body.scale(scale,scale)
  body.lineCap = 'round'
  g.scale(scale,scale)
  g.lineCap = 'round'
}
setupCanvas()
const art = {}
const {sin,cos,PI} = Math
const clamp = x => Math.max(0,Math.min(1,x))

function line(x,y,u,v,width,color) {
  g.strokeStyle = color
  g.lineWidth = width
  g.beginPath()
  g.moveTo(x,y)
  g.lineTo(u,v)
  g.stroke()
}

function mix(a,b,t) {
  return a+(b-a)*t
}

// Il costume segue la rotazione lungo l'asse spalle-bacino.
// Proiettiamo la superficie curva in fasce, lasciando la cintura in posizione.
function torso(free,roll,twist,hip,rise,angle) {
  g.save()
  g.translate(-7,rise)
  g.rotate(angle)
  g.beginPath()
  g.moveTo(6,-25)
  g.bezierCurveTo(-48,-24,-48,32,3,33)
  g.quadraticCurveTo(84,40+6*roll,170,39+7*roll)
  g.lineTo(178,-39-7*roll)
  g.quadraticCurveTo(54,-37-4*roll,6,-25)
  g.closePath()
  g.clip()
  const rotation = .72*Math.tanh(1.6*((free-.5)*1.47+(.62+.31*free)*roll+.17*twist))
  const depth = 1.13+.045*twist+.07*roll-.15*free*roll*roll
  for (let i=0;i<20;i++) {
    const y = i/10-1
    const next = y+.1
    const source = y+rotation*(1-y*y)*.68
    const end = next+rotation*(1-next*next)*.68
    g.drawImage(art.nuoto,195,195+195*source,1270,195*(end-source)+1,
      -51+hip*42*y*depth*.15*(1-free),42*y*depth,223,4.2*depth+.65)
  }
  g.restore()
  // Inversa della proiezione per l'anello metallico al centro della fascia.
  const k = .68*rotation
  const localY = -84*depth*k/(1+Math.sqrt(1+4*k*k))
  const localX = (515-195)*223/1270-51+hip*localY*.15*(1-free)
  return {
    beltX:-7+localX*cos(angle)-localY*sin(angle),
    beltY:rise+localX*sin(angle)+localY*cos(angle)
  }
}

// Un giro intero per braccio, dal fianco alla presa e di nuovo al fianco.
// Angoli assoluti di omero e avambraccio, scorcio dei due segmenti.
// I valori oltre 360° evitano inversioni fra due pose adiacenti.
const crawlStroke = [
  [180,180,1,1],[204,165,1,.97],[226,147,1,.90],[239,135,1,.85],
  [249,117,1,.70],[282,41,1,.72],[316,14,1,.90],[343,6,1,.98],
  [360,3,1,1],[365,10,1,.99],[379,29,.97,.94],[406,61,.89,.86],
  [444,98,.85,.82],[480,127,.88,.88],[508,151,.95,.94],[526,169,1,.99]
]
const backStroke = [
  [180,180,1,1],[199,206,1,1],[220,230,1,1],[242,254,1,1],
  [264,277,1,1],[287,301,1,1],[311,324,1,1],[336,343,1,1],
  [360,360,1,1],[390,371,.99,.98],[429,384,.93,.95],[465,396,.89,.93],
  [499,418,.90,.92],[522,452,.93,.93],[529,492,.96,.96],[533,522,1,.99]
]
// Due tabelle periodiche in radianti. Nessuna costruzione di pose a ogni frame.
function bakeStroke(keys) {
  const values = new Float32Array(4*512)
  for(let f=0;f<512;f++){
    const i=f>>5, t=(f%32)/32
    for(let axis=0;axis<4;axis++){
      const at = j=>keys[(j+16)%16][axis]+(axis<2 && (keys===backStroke || axis===0) ? 360*Math.floor(j/16) : 0)
      const a=at(i-1), b=at(i), c=at(i+1), d=at(i+2)
      const value=b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
      values[4*f+axis]=axis<2 ? value*PI/180 : value
    }
  }
  return values
}
const backPath=bakeStroke(backStroke), crawlPath=bakeStroke(crawlStroke)
function sample(path,f,axis) {
  const i=Math.floor(f), next=i+1
  let end=path[(next%512)*4+axis]
  if(next===512 && (axis===0 || (axis===1 && path===backPath))) end+=2*PI
  return mix(path[i*4+axis],end,f-i)
}
// Campiona la sola curva del tessuto. Spalla, gomito e polso rimangono continui.
function prepareSleeves(){
  art.elbows=document.createElement('canvas')
  art.elbows.width=17*60
  art.elbows.height=16*60
  g=art.elbows.getContext('2d')
  for(let i=0;i<=256;i++){
    g.setTransform(.75,0,0,.75,(i%17)*60+30,Math.floor(i/17)*60+30)
    sleeve((i-128)*PI/128,23)
  }
  g=pool
}
function sleeve(bend,radius) {
  const bx=cos(bend), by=sin(bend)
  const count=8+Math.ceil(5*Math.abs(bend))
  for(let i=0;i<=count;i++){
    const t=i/count, k=1-t
    g.save()
    g.translate(-23*k*k+radius*t*t*bx,radius*t*t*by)
    g.rotate(Math.atan2(radius*t*by,23*k+radius*t*bx))
    g.drawImage(art.nuoto,620+170*t,403,46,244,-3.6,-26,7.2,52)
    g.restore()
  }
}
function drawArm(u,free,sx,sy) {
  const f=u*256
  const upper=mix(sample(backPath,f,0),sample(crawlPath,f,0),free)
  const ba=sample(backPath,f,1), ca=sample(crawlPath,f,1)
  const bl=sample(backPath,f,3), cl=sample(crawlPath,f,3)
  const dx=mix(cos(ba)*bl,cos(ca)*cl,free)
  const dy=mix(sin(ba)*bl,sin(ca)*cl,free)
  const length=100*mix(sample(backPath,f,2),sample(crawlPath,f,2),free)
  const ex=sx+length*cos(upper), ey=sy+length*sin(upper)
  const fore=Math.atan2(dy,dx)
  const span=Math.max(9,136*Math.hypot(dx,dy))
  const bend=Math.atan2(sin(fore-upper),cos(fore-upper))
  g.save()
  g.translate(sx,sy)
  g.rotate(upper)
  g.drawImage(art.nuoto,45,403,662,244,-16,-26,length-1,52)
  g.restore()
  g.save()
  g.translate(ex,ey)
  // La manica segue la tangente di una curva quadratica fra i due segmenti.
  // Il bordo esterno percorre più strada quando il gomito si chiude.
  g.rotate(upper)
  const radius=Math.min(23,span*.38)
  if(radius===23){
    const tile=Math.round((bend+PI)*128/PI)
    g.drawImage(art.elbows,(tile%17)*60,Math.floor(tile/17)*60,60,60,-40,-40,80,80)
  }else{
    sleeve(bend,radius)
  }
  g.rotate(bend)
  // Il polso resta morbido mentre il gomito alto scavalca la spalla.
  const drop=free*clamp(1-Math.abs(u-.61)/.29)
  const hand=Math.min(span*.45,48)
  const start=Math.min(radius-2,span-hand-4)
  g.drawImage(art.nuoto,800,403,400,244,start,-26,span-hand-start+2,52)
  g.translate(span-hand,0)
  g.rotate(drop*.59)
  g.drawImage(art.nuoto,1128,403,518,244,-12,-26,hand+12,52)
  g.restore()
  return {x:ex+(span-hand)*cos(fore)+hand*cos(fore+drop*.59),y:ey+(span-hand)*sin(fore)+hand*sin(fore+drop*.59)}
}

// Riutilizza i punti di contatto degli spruzzi evitando matrici DOM per ogni piede.
const feetContacts=[{x:0,y:0,beat:0},{x:0,y:0,beat:0}]
function swimmer(r,x,y) {
  const turn = clamp(r.turn/turnDuration)
  const progress = turn*turn*(3-2*turn)
  const free = r.free ? 1-progress : progress
  const phase = r.cycle
  const speed = r.kickPower
  const twist = sin(PI*turn)**2
  // Quando il braccio vicino recupera, la sua spalla sale e il bacino segue in ritardo.
  const roll = sin(PI*phase)
  const hip = sin(PI*phase-.54)
  const rise = 7+2*free+2*hip
  const angle = -.079-.015*free-(.047+.03*free)*roll*roll+.046*free*roll-.018*twist
  const shoulder = 115+5*cos(PI*phase)-4*free
  const height = rise+shoulder*sin(angle)
  const breath = (.5+.5*cos(PI*(phase-1.43)))**1.25
  const neckAngle = -.39+free*(.39-.40*breath)
  // La cuffia è già inclinata nella posa originale. Fissa l'occipite
  // all'estremità del collo e ruota il viso attorno a questo punto.
  const headX = 121+55*cos(neckAngle)
  const headY = height+55*sin(neckAngle)
  const headPitch = .26*(neckAngle+.39)+.025*roll
  let recovering = null
  function arm(side) {
    const u=(phase+side)%2
    const sx=shoulder+(side?1:-1)*5*cos(PI*phase)
    const sy=height+(side?1:-1)*(3+(12+6*free)*roll)
    const depth = u>1 ? 1-(.24+.22*free)*sin(PI*u)**2 : 1
    g.save()
    g.translate(sx,sy)
    g.scale(1,depth)
    g.translate(-sx,-sy)
    const tip=drawArm(u,free,sx,sy)
    g.restore()
    if(u<1) recovering=tip
  }
  g.save()
  const kicks = feetContacts
  for (let side=-1;side<=1;side+=2) {
    const beat = r.kick+(side===1 ? PI : 0)
    const rotation = -.129+side*.027*speed+.081*sin(beat)*speed
    const knee = .02+speed*(.18*sin(beat-1.4)-.025)
    g.save()
    const legX=4+side*3*hip, legY=rise+3-side*(2+3*hip)
    g.translate(legX,legY)
    g.rotate(PI+rotation)
    g.scale(1.14,1.14)
    // La flessione si distribuisce lungo il ginocchio senza tagliare la tibia.
    let px = -17, py = 0
    for (let i=0;i<45;) {
      const count = i===0 ? 13 : i===28 ? 6 : i<42 ? 3 : 1
      const f = clamp((px-91)/48)
      const angle = knee*f*f*(3-2*f)+clamp((px-193)/29)*(.19*sin(beat-2.42)*speed+.16)
      g.save()
      g.translate(px,py)
      g.rotate(angle)
      const thickness = (1-.015*clamp(i/8))*(1+.19*clamp((i-36)/6))
      g.drawImage(art.nuoto,285+i*30.4,664,30.4*count+6,265,-.5,-25*thickness,6*count+1.4,50*thickness)
      g.restore()
      if (i===44) {
        g.save()
        g.translate(px,py)
        g.rotate(angle)
        g.globalCompositeOperation = 'source-atop'
        for (let j=0;j<4;j++) {
          const y = -10.6+2.65*j
          g.beginPath()
          g.moveTo(8-j,y)
          g.quadraticCurveTo(2-j,y+.2,-8-j,y-1.1)
          g.strokeStyle = '#5b301f'
          g.lineWidth = 1.42
          g.stroke()
          line(2-j,y-.8,4-j,y-1.1,.86,'#ffdeae')
        }
        g.restore()
      }
      px += 6*count*cos(angle)
      py += 6*count*sin(angle)
      i += count
    }
    const foot=kicks[side===1?1:0]
    const c=1.14*cos(rotation), d=1.14*sin(rotation)
    foot.x=x+legX-px*c+py*d
    foot.y=y+legY-px*d-py*c
    foot.beat=beat
    g.restore()
  }
  g.restore()
  arm(0)
  // Raccordo continuo dalla clavicola alla mandibola. Le estremità rimangono
  // coperte dal colletto e dal viso anche nel punto di rollio massimo.
  g.save()
  g.translate(121,height)
  g.rotate(neckAngle)
  g.fillStyle = neckShade
  g.beginPath()
  g.moveTo(-14,-29)
  g.bezierCurveTo(22,-29,26,-15,63,-22)
  g.lineTo(66,22)
  g.bezierCurveTo(32,13,17,28,-14,27)
  g.fill()
  g.restore()
  const belt = torso(free,roll,twist,hip,rise,angle)
  // Solo il recupero sul lato della camera passa davanti alla cuffia.
  const nearPhase=(phase+1)%2
  const front=free>.5 && nearPhase>.08 && nearPhase<1.37
  if(!front) arm(1)
  g.restore()
  g.save()
  g.translate(320,312)
  // Il viso completa la rotazione dopo le spalle.
  const headTurn = Math.max(0,free-.09*twist)
  const pose = mix(1,5.55-1.33*breath,headTurn)
  g.save()
  g.translate(headX,headY)
  g.rotate(headPitch)
  g.translate(16,-12-6*free)
  g.scale(.96,.96)
  // 61 pose registrate su occhialini, bocca e cuffia, dieci passaggi per intervallo.
  const frame = (pose-1)*10
  const index = Math.round(frame)
  g.drawImage(art.rotazione,(index%8)*288,Math.floor(index/8)*288,288,288,-96,-96,192,192)
  g.restore()
  if(front) arm(1)
  return {recovering,kicks,...belt}
}

const neckShade=body.createLinearGradient(0,-27,0,26)
neckShade.addColorStop(0,'#ffb17a')
neckShade.addColorStop(.48,'#d57f53')
neckShade.addColorStop(1,'#773c30')
const underwater=body.createLinearGradient(0,305,0,444)
underwater.addColorStop(0,'rgba(49,196,215,0)')
underwater.addColorStop(.19,'rgba(40,168,190,.17)')
underwater.addColorStop(1,'rgba(23,135,166,.49)')
const cat = {}
function rigCat() {
  // Maschere nella risoluzione originale, calcolate una volta al caricamento.
  const outlines = {
    tail:'M0 0H245V146L168 194L112 241H0Z',
    head:'M280 0H640V274L461 283L384 247L310 226L285 194L309 171Z',
    paw:'M301 284Q347 251 398 303L408 316L477 336L452 375L369 366L303 334Z'
  }
  for (const name of ['base',...Object.keys(outlines)]) {
    const layer = document.createElement('canvas')
    layer.width = 640
    layer.height = 460
    const ctx = layer.getContext('2d')
    ctx.drawImage(art.nina,0,0)
    ctx.globalCompositeOperation = name==='base' ? 'destination-out' : 'destination-in'
    if (name==='base') {
      for (const path of Object.values(outlines)) ctx.fill(new Path2D(path))
    } else ctx.fill(new Path2D(outlines[name]))
    // Conserva solo il rettangolo che contiene la parte mobile.
    const box={tail:[0,0,246,242],head:[279,0,361,285],paw:[299,249,180,128]}[name]
    if(!box){cat[name]=layer;continue}
    const [x,y,w,h]=box
    const part=document.createElement('canvas')
    part.width=w
    part.height=h
    part.getContext('2d').drawImage(layer,-x,-y)
    cat[name]={part,x,y}
  }
  // Tutte le zone di raccordo sotto le parti mobili restano solidali alla tavoletta.
  cat.fixed=document.createElement('canvas')
  cat.fixed.width=640
  cat.fixed.height=460
  g=cat.fixed.getContext('2d')
  g.lineCap='round'
  line(153,219,196,204,59,'#38241e')
  g.save()
  g.beginPath()
  g.ellipse(174,209,36,26,-.38,0,2*PI)
  g.clip()
  g.drawImage(art.nina,135,182,76,58,132,174,79,65)
  g.restore()
  line(357,231,419,247,75,'#241716')
  g.save()
  g.beginPath()
  g.ellipse(338,196,37,22,.15,0,2*PI)
  g.clip()
  g.drawImage(art.nina,186,198,75,60,293,168,87,56)
  g.restore()
  line(337,302,386,326,60,'#2d1f1b')
  line(355,345,439,352,34,'#b53422')
  g.drawImage(cat.base,0,0)
  line(334,348,445,357,22,'#bb4027')
  line(329,303,397,333,49,'#291c19')
  g.save()
  g.beginPath()
  g.moveTo(251,170)
  g.quadraticCurveTo(354,182,345,247)
  g.lineTo(272,302)
  g.closePath()
  g.clip()
  g.drawImage(art.nina,0,0)
  g.restore()
  cat.fur=document.createElement('canvas')
  cat.fur.width=72
  cat.fur.height=68
  g=cat.fur.getContext('2d')
  g.lineCap='round'
  g.translate(-300,-200)
  for (let i=0;i<17;i++) {
    g.beginPath()
    g.moveTo(348+i*.9,218+i*2.21)
    g.quadraticCurveTo(322,224+i*2.1,310+6*cos(5*i),213+2.5*i)
    g.lineWidth = .9+.89*(1+sin(i*4))
    g.strokeStyle = ['#4c261c','#ffbe65','#351d14','#854427','#ec9a52'][i%5]
    g.stroke()
  }
  g=pool
}

function kitten(r,nose,deck) {
  const t = r.time
  const pull = r.pull
  const cheer = sin(PI*r.boost/.65)
  function pivot(name,x,y,angle,dx,dy) {
    g.save()
    g.translate(x+dx,y+dy)
    g.rotate(angle)
    const patch=cat[name]
    g.drawImage(patch.part,patch.x-x,patch.y-y)
    g.restore()
  }
  g.save()
  g.translate(nose,deck)
  g.rotate(.052*sin(t*4-.7)-.053*pull)
  g.scale(.51,.51)
  g.translate(-599,-375)
  g.save()
  g.beginPath()
  g.ellipse(315,201,45,33,.23,0,PI*2)
  g.clip()
  g.drawImage(art.nina,263,178,98,68,268,168,100,72)
  g.restore()
  pivot('tail',159,201,-.12-1.14*pull+.42*sin(4*t-.6),16,12)
  g.drawImage(cat.fixed,0,0)
  pivot('paw',326,307,-.081*pull+.036*sin(t*4)-.21*cheer,5*pull,1-7*cheer)
  g.drawImage(cat.fur,300,200)
  pivot('head',322,212,.117*pull+.104*sin(t*3)-.12*sin(PI*r.turn/turnDuration),
    2*pull,9*pull+4*sin(t*4-.9)-12*cheer)
  g.restore()
}

// Prepara i frammenti di scia una sola volta, con margini trasparenti.
const ripples = []
// Campiona solo i riflessi bianchi delle onde, scartando acqua e personaggi.
function prepareWake() {
  const ref = art.spuma
  for (const [x,y,w,h] of [[8,121,164,101],[173,101,197,72],[328,51,161,75],[483,30,193,90],[54,158,198,85],[245,145,187,86],[404,124,201,81],[538,106,210,82]]) {
    const tile = document.createElement('canvas')
    tile.width = 224
    tile.height = 112
    const brush = tile.getContext('2d')
    brush.filter = 'url(#spuma)'
    brush.drawImage(ref,(406+x*624/763)*ref.width/1560,(.21+(283+y*266/325)*.626/550)*ref.height,
      w*624/763*ref.width/1560,h*266/325*.626*ref.height/550,0,0,224,112)
    brush.filter = 'none'
    brush.globalCompositeOperation = 'destination-in'
    brush.setTransform(112,0,0,56,112,56)
    const fade = brush.createRadialGradient(0,0,.52,0,0,1)
    fade.addColorStop(0,'white')
    fade.addColorStop(1,'transparent')
    brush.fillStyle = fade
    brush.fillRect(-1,-1,2,2)
    ripples.push(tile)
  }
  delete art.spuma
  art.waterFade = document.createElement('canvas')
  art.waterFade.width = art.riflessi.width
  art.waterFade.height = art.riflessi.height
  const water = art.waterFade.getContext('2d')
  water.drawImage(art.riflessi,0,0)
  water.globalCompositeOperation = 'destination-in'
  const fadeWater = water.createLinearGradient(0,.92*art.waterFade.height,0,art.waterFade.height)
  fadeWater.addColorStop(0,'white')
  fadeWater.addColorStop(1,'transparent')
  water.fillStyle = fadeWater
  water.fillRect(0,0,art.waterFade.width,art.waterFade.height)
  art.lane = document.createElement('canvas')
  art.lane.width = art.piscina.width
  art.lane.height = art.piscina.height
  const lane = art.lane.getContext('2d')
  lane.drawImage(art.piscina,0,0)
  lane.globalCompositeOperation = 'destination-in'
  const blend = lane.createLinearGradient(0,670*art.lane.height/822,0,685*art.lane.height/822)
  blend.addColorStop(0,'transparent')
  blend.addColorStop(1,'white')
  lane.fillStyle = blend
  lane.fillRect(0,0,art.lane.width,art.lane.height)
  const strip = document.createElement('canvas')
  strip.width = 836
  strip.height = 198
  const soft = strip.getContext('2d')
  soft.filter = 'contrast(116%)'
  soft.drawImage(art.schiuma,0,0)
  soft.globalCompositeOperation = 'destination-in'
  soft.filter = 'none'
  soft.setTransform(418,0,0,99,418,99)
  const edge = soft.createRadialGradient(0,0,.57,0,0,.99)
  edge.addColorStop(0,'white')
  edge.addColorStop(1,'transparent')
  soft.fillStyle = edge
  soft.fillRect(-1,-1,2,2)
  art.softFoam = strip
}

// Fasi di gocce in volo precalcolate. Movimento e ampiezza dipendono
// dall'istante del contatto, dalla velocità e dalla posizione dell'arto.
const drops = document.createElement('canvas')
function prepareDrops() {
  drops.width = 8*176
  drops.height = 6*156
  const ctx = drops.getContext('2d')
  for(let f=0;f<48;f++){
    ctx.fillStyle='rgba(242,255,255,.82)'
    ctx.beginPath()
    for(let i=0;i<36;i++){
      const a=(f/48+i*.618)%1
      const x=(f%8)*176+133-a*(39+90*cos(i*4))
      const y=Math.floor(f/8)*156+138-4*a*(1-a)*(10+108*cos(i*17)**4)+10*sin(i)
      const radius=.4+1.6*cos(i*31)**4
      ctx.moveTo(x+radius,y)
      ctx.ellipse(x,y,radius,radius*1.52,PI*a,0,2*PI)
    }
    ctx.fill()
  }
}
function spray(x,y,power,t,spread=1) {
  if(power<.04)return
  const f=Math.floor(t*108)%48
  const height=Math.min(1.3,power)*.63
  const alpha=g.globalAlpha
  g.globalAlpha=alpha*clamp(power*1.4)
  g.drawImage(drops,(f%8)*176,Math.floor(f/8)*156,176,156,x-133*spread,y-138*height,176*spread,156*height)
  g.globalAlpha=alpha
}

// Il fondale e la luce sulla superficie scorrono a velocità diverse.
// Preparali alla risoluzione di disegno, una sola volta prima della partenza.
function preparePool() {
  art.back = document.createElement('canvas')
  art.back.width=1095
  art.back.height=540
  g=art.back.getContext('2d',{alpha:false})
  g.scale(.75,.75)
  g.drawImage(art.piscina,0,-76,1460,822)
  g.lineCap='round'
  line(171,170,171,228,7,'#653827')
  line(169,168,169,228,2,'#d29656')
  g.lineCap = 'butt'
  for (let j=0;j<8;j++) {
    for(const [w,c] of [[15,'#703b2a'],[13,j%2?'#ff6436':'#fff1c8'],[8,j%2?'#ef4a25':'#fffcf1']]) {
      g.beginPath()
      g.arc(171,191,21,j*PI/4,(j+1)*PI/4+.01)
      g.strokeStyle = c
      g.lineWidth = w
      g.stroke()
    }
  }
  g.beginPath()
  g.arc(170,190,24,3.2,5.9)
  g.strokeStyle = '#fff9cb'
  g.lineWidth = 2
  g.stroke()
  for (const pos of [1251,1371]) {
    line(pos,228,pos+6,203,19,'#9b8f89')
    line(pos-3,228,pos+3,203,13,'#fff6df')
    line(pos-16,228,pos+16,228,5,'#c7c8bb')
    line(pos-27,207,pos+30,196,10,'#e0e9ef')
    line(pos-27,203,pos+30,192,6,'#236c9c')
    line(pos-27,200,pos+30,189,2,'#77cbe3')
  }

  art.water=document.createElement('canvas')
  art.water.width=1200
  art.water.height=222
  g=art.water.getContext('2d')
  g.save()
  g.scale(.75,.75)
  g.translate(0,-317)
  g.globalAlpha=.71
  g.drawImage(art.waterFade,0,317,1600,295)
  g.globalAlpha=1
  const shade = g.createLinearGradient(-0,340,1550-0,590)
  for (const [pos,color] of [[0,'#02415c80'],[.18,'#ffb53d29'],[.29,'#04375493'],[.52,'#062f4944'],[.68,'#ffeaa329'],[.75,'#01355677'],[.9,'#ffae3829'],[1,'#013d5a77']]) shade.addColorStop(pos,color)
  g.fillStyle = shade
  g.fillRect(0,317,1600,277)
  g.save()
  for (let i=0;i<18;i++) {
    g.globalAlpha = (17-i)/18
    g.fillRect(0,594+i,1600,1)
  }
  g.restore()
  g.restore()
  g=pool
}
const lanes=[[288,41,95],[594,84,260]]
function prepareLanes() {
  for(const lane of lanes) {
    const [top,height]=lane
    const strip=document.createElement('canvas')
    strip.width=2190
    strip.height=Math.round(height*.75)
    const ctx=strip.getContext('2d')
    const source=top===594?art.lane:art.piscina
    for(let i=0;i<2;i++){
      ctx.drawImage(source,0,(top+76)*art.piscina.height/822,art.piscina.width,height*art.piscina.height/822,0,0,1095,strip.height)
      ctx.setTransform(-1,0,0,1,2190,0)
    }
    lane[3]=strip
  }
  art.shadow=document.createElement('canvas')
  art.shadow.width=art.shadow.height=208
  const ctx=art.shadow.getContext('2d')
  const shade=ctx.createRadialGradient(104,104,6,104,104,104)
  shade.addColorStop(0,"rgba(0,51,68,.46)")
  shade.addColorStop(1,"rgba(0,65,90,0)")
  ctx.fillStyle=shade
  ctx.fillRect(0,0,208,208)
}
const dotted=[1.2,5], solid=[]
let effectStride=1
function scene() {
  function foam(left,base,width,height,opacity) {
    g.globalAlpha = clamp(opacity)
    g.drawImage(art.softFoam,left,base-height*.72,width,height)
  }
  const r = race
  const t = r.time
  const x = 837+9*r.glide*(1-clamp(r.x-24))
  const y = 451+4*sin(3*t)
  const gap = r.x-r.board
  const tension = clamp((gap-1.56)/.21)
  const nose = x-gap*254
  const deck = 456+9*sin(4*t)+4*tension
  const scroll = 180*r.x/25
  g.drawImage(art.back,-Math.round(scroll*.75)/.75,0,1460,720)
  // I galleggianti scorrono a velocità diverse per effetto della prospettiva.
  g.save()
  g.resetTransform()
  for (const [top,,speed,strip] of lanes) {
    const offset=Math.round(r.x*speed*.75)%strip.width
    const y=Math.round(top*.75)
    g.drawImage(strip,-offset,y)
    if(offset+canvas.width>strip.width) g.drawImage(strip,strip.width-offset,y)
  }
  g.drawImage(art.water,Math.round((-15-r.x*11+9*sin(t*1.25))*.75),238)
  g.drawImage(art.shadow,Math.round((x-228)*.75)-104,288)
  g.restore()
  g = body
  g.clearRect(0,0,710,490)
  g.save()
  g.translate(320,312)
  const wake = clamp(r.glide*1.5)*(.4+.6*r.kickPower)
  g = pool
  g.save()
  foam(x-444+15*sin(t*8),466,222,102+36*sin(r.kick),wake*.42)
  if(effectStride===1) foam(x-344,482,228,38+14*cos(r.kick),wake*.39)
  foam(x-377,484,226,83+27*cos(r.kick*2),wake*.88)
  foam(x-72,481,226,52+8*sin(t*9),wake*.79)
  if(effectStride===1) foam(x-117,465,302,61+15*sin(PI*r.cycle),wake*.24)
  if(effectStride===1) foam(x-437+5*sin(t*4),486,206,34+9*sin(r.kick),wake*.7)
  if(effectStride===1) foam(x-348,498,175,26+7*cos(r.kick),wake*.55)
  g.restore()
  g = body
  const {recovering,kicks,beltX,beltY} = swimmer(r,x,y)
  g.restore()
  // Un unico passaggio tinge gli arti immersi e ne attenua il contrasto.
  g.save()
  g.globalCompositeOperation = 'source-atop'
  g.fillStyle = underwater
  g.fillRect(0,305,710,185)
  g.restore()
  g = pool

  g.drawImage(swimmerLayer,x-320,y-312,710,490)
  kitten(r,nose,deck)
  const crawl = r.free?1-r.turn/turnDuration:r.turn/turnDuration
  const slack = (1-tension)*(1-clamp(r.glide*2))*35+1+(1-crawl)*(37+5*sin(5*t))+crawl*(49+10*r.pull+5*sin(6*t))
  // Il filo tocca la superficie al centro. La sua ombra si avvicina al punto di contatto.
  const ringX = x+beltX
  const ringY = y+beltY
  function cord(offset,width,color) {
    g.beginPath()
    g.moveTo(nose,deck+offset)
    g.bezierCurveTo(nose+106,deck-slack+offset*2,x-153,mix(deck,ringY,.76)+slack*1.35+offset*.4,ringX,ringY+offset)
    g.lineWidth = width
    g.strokeStyle = color
    g.stroke()
  }
  cord(7,10,'rgba(0,38,61,.14)')
  cord(1,7,'#774515')
  cord(0,5,'#ffb800')
  cord(-1.5,2,'#fff78a')
  g.setLineDash(dotted)
  cord(0,3,'#f8ce46')
  g.setLineDash(solid)
  line(ringX-6,ringY-2,ringX-4,ringY+3,4,"#ffe586")

  {
    // Conserva l'arco e i punti di contatto, riutilizzando i riflessi già isolati.
    g.save()
    if (recovering && recovering.y < -18) {
      const h=-recovering.y
      for(let j=0;j<20;j+=effectStride){
        const a=(j/20+t*1.35)%1
        g.save()
        g.translate(x+recovering.x-254*a,y-h+(h+5)*a*a+9*sin(j*91+5*t))
        g.rotate(-Math.atan2(2*h*a,254))
        g.globalAlpha=wake*clamp((h-18)/42)*sin(PI*a)*.95
        g.drawImage(ripples[j%8],-36,-15,72,30+17*cos(j*71))
        g.restore()
      }
    }
    for (const foot of kicks) {
      g.globalAlpha=wake*.87
      for (let j=0;j<7;j+=effectStride){
        const a=(j/7+t*1.57)%1
        g.drawImage(ripples[j],foot.x+78-207*a,foot.y-32-26*sin(PI*a)*cos(j*77),118,48+26*cos(j*25))
      }
      spray(foot.x,foot.y,wake,t+foot.beat*.01)
    }
    g.globalAlpha=crawl*wake*.85
    for (let j=0;j<4;j++) g.drawImage(ripples[j],x+78+39*j,459+4*cos(11*t+j*9),103,30)
    g.restore()
    foam(nose-260,477,298,48,r.drift*.84)
    foam(x-326,488,196,57,wake*.62)
    foam(x+146,471,177,23,wake*.52)
    g.globalAlpha=1
  }
  spray(nose-248,483,r.drift*.95,t,1.35)
  spray(nose-18,485,r.drift*.36,t)
  spray(x-315,462,wake*(1.14+.45*sin(r.kick)),t,1.18)
  spray(x-196,476,wake*.36,t,1.8)
  for (const foot of kicks) {
    spray(foot.x-16,foot.y+4,wake*crawl*1.6,t+.1*sin(foot.beat),1.45)
    spray(foot.x+23,461+.80*(foot.y-451),wake*(.86+.44*cos(foot.beat-.45)),t+.12*cos(foot.beat),.75)
  }
  spray(x-95,483,wake*.12,t+.1,1.95)

  spray(x+177,495,wake*crawl*.09,t,.69)
  spray(x+191,490,wake*crawl*.08,t+.23,.62)
  spray(x+78,476,wake*(.28+.17*sin(r.cycle*PI)),t,1.3-.63*crawl)
  const stroke = r.cycle%1
  spray(x+245,465,sin(PI*r.turn/turnDuration)*1.8,t,1.35)
  spray(x-52,461,wake*clamp(1.7-stroke*3+clamp((stroke-.8)*5)*2.3),t,1.2)
  const entry = clamp(1-Math.min(stroke,1-stroke)*4)
  spray(x+306,458,wake*entry,t)

  const wall = x+341+(25-r.x)*233
  if (wall<1280) {
    g.fillStyle = '#0b5669'
    g.fillRect(wall,350,160,262)
    for (let i=0;i<6;i++) {
      g.fillStyle = i%2?'#fff5d8':'#ff7352'
      g.fillRect(wall,350+i*42,13,42)
    }
    g.fillStyle = 'white'
    g.font = 'bold 26px Segoe UI'
    g.fillText('25 m',wall+30,467)
  }
}

let slowFrames=0
let previous = 0
let accumulator = 0
function frame(now) {
  if (race.state==='paused') {
    previous=now
    hud()
    requestAnimationFrame(frame)
    return
  }
  // Se il browser perde più fotogrammi, riduci solo la scia secondaria
  // fino alla prossima partenza, senza ridimensionare i livelli in gara.
  if(race.state==='running'){
    slowFrames=Math.max(0,slowFrames+(now-previous>22?5:-1))
    if(slowFrames>=9) effectStride=3
  }else{
    slowFrames=0
    effectStride=1
  }
  accumulator += Math.min(.1,(now-(previous||now))/1000)
  previous = now
  while (accumulator >= 1/120) {
    step(1/120)
    accumulator -= 1/120
  }
  scene()
  hud()
  requestAnimationFrame(frame)
}
g.lineCap = 'round'
Promise.all(['piscina','riflessi','rotazione','nina','nuoto','schiuma','spuma'].map(name=>{
  art[name] = new Image()
  art[name].src = name==='spuma'?'docs/stile-libero.png':'assets/'+name+'.webp'
  return art[name].decode()
})).then(()=>{
  // Rinforza i mezzi toni delle gambe prima dell'immersione.
  const suit = document.createElement('canvas')
  suit.width = art.nuoto.width
  suit.height = art.nuoto.height
  const paint = suit.getContext('2d')
  paint.drawImage(art.nuoto,0,0)
  paint.filter = 'contrast(97%) saturate(85%) brightness(115%)'
  paint.drawImage(art.nuoto,0,664,suit.width,265,0,664,suit.width,265)
  paint.filter = 'none'
  paint.globalCompositeOperation = 'source-atop'
  const contour = paint.createLinearGradient(0,664,0,929)
  contour.addColorStop(0,'rgba(30,57,65,.52)')
  contour.addColorStop(.25,'rgba(76,36,26,.76)')
  contour.addColorStop(.39,'rgba(68,38,28,.32)')
  contour.addColorStop(.51,'rgba(135,53,28,0)')
  contour.addColorStop(.62,'rgba(255,215,154,.4)')
  contour.addColorStop(.79,'rgba(96,44,37,.48)')
  contour.addColorStop(1,'rgba(34,54,61,.19)')
  paint.fillStyle = contour
  paint.fillRect(0,664,suit.width,265)
  const muscle = paint.createRadialGradient(1035,817,10,1035,817,201)
  muscle.addColorStop(0,'rgba(253,197,143,.31)')
  muscle.addColorStop(1,'rgba(233,163,120,0)')
  paint.fillStyle = muscle
  paint.fillRect(800,664,465,265)
  const feet = paint.createLinearGradient(1290,0,1640,0)
  feet.addColorStop(0,'rgba(91,46,16,0)')
  feet.addColorStop(1,'rgba(135,56,31,.18)')
  paint.fillStyle = feet
  paint.fillRect(1290,664,370,265)
  const handRim = paint.createLinearGradient(0,412,0,642)
  handRim.addColorStop(0,'rgba(141,62,47,.44)')
  handRim.addColorStop(.24,'rgba(182,73,55,.43)')
  handRim.addColorStop(.42,'rgba(166,71,55,0)')
  handRim.addColorStop(.61,'rgba(166,71,55,0)')
  handRim.addColorStop(.77,'rgba(181,74,57,.48)')
  handRim.addColorStop(1,'rgba(141,62,47,.44)')
  paint.fillStyle = handRim
  paint.fillRect(1230,403,430,244)
  const detailed = document.createElement('canvas')
  detailed.width = suit.width
  detailed.height = suit.height
  const costume = detailed.getContext('2d')
  costume.filter = 'url(#dettaglio)'
  costume.drawImage(suit,0,0)
  costume.filter = 'none'
  // La manica sfuma nel costume, senza la cucitura luminosa attorno al perno.
  costume.globalCompositeOperation = 'destination-out'
  const seam = costume.createLinearGradient(46,0,234,0)
  seam.addColorStop(0,'black')
  seam.addColorStop(.27,'rgba(0,0,0,.84)')
  seam.addColorStop(1,'transparent')
  costume.fillStyle = seam
  costume.fillRect(40,403,200,244)
  art.nuoto = detailed
  // Accentua una sola volta i dettagli delle pose prima del ridimensionamento.
  const poses = document.createElement('canvas')
  poses.width = art.rotazione.width
  poses.height = art.rotazione.height
  const portrait = poses.getContext('2d')
  portrait.filter = 'url(#dettaglio) contrast(104%) brightness(109%) saturate(95%) blur(.79px)'
  portrait.drawImage(art.rotazione,0,0)
  // Rinforzo leggero sui bordi senza amplificare la grana della pelle.
  portrait.filter = 'url(#dettaglio)'
  portrait.globalCompositeOperation = 'source-atop'
  portrait.globalAlpha = .02
  portrait.drawImage(poses,0,0)
  art.rotazione = poses
  const fur = document.createElement('canvas')
  fur.width = art.nina.width
  fur.height = art.nina.height
  const furContext = fur.getContext('2d')
  furContext.filter = 'url(#dettaglio) contrast(108%)'
  furContext.drawImage(art.nina,0,0)
  art.nina = fur
  prepareSleeves()
  prepareDrops()
  prepareWake()
  preparePool()
  prepareLanes()
  rigCat()
  requestAnimationFrame(frame)
}).catch(()=>{
  $('#message').textContent = 'Immagini mancanti. Riapri il gioco con la cartella assets.'
})
