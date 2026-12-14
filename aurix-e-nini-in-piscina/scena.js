const canvas = $('canvas')
const pool = canvas.getContext('2d',{alpha:false})
let compact = false
let slowFrames = 0
let g = pool
const swimmerLayer = document.createElement('canvas')
const body = swimmerLayer.getContext('2d')
const nearArm = document.createElement('canvas').getContext('2d')
const portraitLayer = document.createElement('canvas').getContext('2d')
portraitLayer.canvas.width = portraitLayer.canvas.height = 288
portraitLayer.setTransform(1.5,0,0,1.5,144,144)
portraitLayer.lineCap = 'round'
let lastPortrait = -1
let lastGloss = -1
const light = document.createElement('canvas')
const golden = document.createElement('canvas')
function resize() {
  const scale = compact ? .75 : Math.min(1.5,Math.max(1,canvas.clientWidth*devicePixelRatio/1280))
  canvas.width = Math.round(1280*scale)
  canvas.height = Math.round(720*scale)
  swimmerLayer.width = Math.ceil(710*scale)
  swimmerLayer.height = Math.ceil(490*scale)
  nearArm.canvas.width = swimmerLayer.width
  nearArm.canvas.height = swimmerLayer.height
  nearArm.scale(scale,scale)
  body.scale(scale,scale)
  body.lineCap = 'round'
  g.scale(scale,scale)
  g.lineCap = 'round'
}
resize()
window.addEventListener('resize',resize)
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

// I due pezzi si sovrappongono sul perno del gomito o del ginocchio.
function jointed(upper,lower,x,y,angle,bend,length,depth=1,foreshorten=1) {
  g.save()
  g.translate(x,y)
  g.scale(1,depth)
  g.rotate(angle)
  function segment(part,from,to) {
    g.save()
    g.beginPath()
    g.roundRect(from,-part[7]/2,to-from,part[7],part[7]*.45)
    g.clip()
    g.drawImage(art.nuoto,...part)
    g.restore()
  }
  segment(upper,upper[4],length===92 ? length-4 : length+10)
  g.translate(length,0)
  // Distribuisce la curvatura della manica sull'intero gomito.
  if (length===92) {
    for (let i=0;i<=8;i++) {
      const u = i/8
      g.save()
      g.translate(-13*(1-u)**2+13*u*u*cos(bend),13*u*u*sin(bend))
      g.rotate(Math.atan2(u*sin(bend),1-u+u*cos(bend)))
      g.drawImage(art.nuoto,585+u*150,443,55,155,-6,-14,12,28)
      g.restore()
    }
  }
  g.rotate(bend)
  g.scale(foreshorten,1)
  segment(lower,length===92 ? 4 : -9,lower[4]+lower[6])
  g.restore()
}

// Il costume segue la rotazione lungo l'asse spalle-bacino.
// Proiettiamo la superficie curva in fasce, lasciando la cintura in posizione.
function torso(free,roll,twist,hip) {
  g.save()
  const rise = 5+3*free-3*roll+3*hip*(1-free)
  g.translate(-7,rise)
  const angle = -.041+.001*free+.023*roll-.012*hip*(1-free)-.045*twist
  g.rotate(angle)
  g.beginPath()
  g.moveTo(6,-25)
  g.bezierCurveTo(-48,-24,-48,32,3,33)
  g.quadraticCurveTo(84,50,170,41)
  g.lineTo(178,-38)
  g.quadraticCurveTo(54,-34,6,-25)
  g.closePath()
  g.clip()
  const rotation = .73*Math.tanh(1.7*((free-.5)*1.45+.43*roll+.31*twist))
  const depth = 1.02+.19*twist+.095*roll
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

// Angoli in radianti e scorcio del braccio sul piano della corsia.
// I due estremi coincidono con l'uscita e l'ingresso della mano in acqua.
const recoveryKeys = [
  [Math.PI, Math.PI, 1],
  [3.58, 3.03, .93],
  [4.13, 2.74, .88],
  [4.25, 2.94, .82],
  [5.25, -.18, .99],
  [5.38, -.23, 1],
  [5.53, -.27, 1],
  [5.93, -.08, 1],
  [2*Math.PI, 0, 1]
]
function recoveryAt(a) {
  const pos = a*(recoveryKeys.length-1)
  const i = Math.min(Math.floor(pos),recoveryKeys.length-2)
  const u = pos-i
  return recoveryKeys[i].map((start,j)=>{
    const end = recoveryKeys[i+1][j]
    const before = recoveryKeys[Math.max(0,i-1)][j]
    const after = recoveryKeys[Math.min(i+2,recoveryKeys.length-1)][j]
    return mix(start,end,u*u*(3-2*u))+.5*u*(1-u)*((1-u)*(end-before)-u*(after-start))
  })
}

// Il recupero segue una curva continua dalla spalla fino alle dita.
// Il controllo passa per il gomito e la manica mantiene lo spessore lungo l'arco.
function recoveryArm(angle,bend,projection,free,lift) {
  const elbowX = 96*cos(angle)
  const elbowY = 96*sin(angle)
  const trailing = clamp((4.8-angle)*2)
  const tipX = elbowX+139*projection*cos(angle+bend)-free*lift*11*trailing
  const tipY = elbowY+139*projection*sin(angle+bend)-free*lift*(1-clamp((4.8-angle)*2))*39+free*22*clamp((angle-5.86)/.42)
  const bow = lift*(1-free)*28
  const controlX = 2*elbowX-.5*tipX-bow-free*lift*73*trailing
  const controlY = 2*elbowY-.5*tipY-free*lift*(22+55*(1-trailing))
  if (free*lift>.05) {
    g.save()
    g.globalAlpha = clamp(free*lift*3)
    g.translate(.5*controlX+.25*tipX,.5*controlY+.25*tipY)
    g.rotate(angle)
    g.beginPath()
    g.arc(0,0,13,0,2*PI)
    g.clip()
    g.drawImage(art.nuoto,599,454,142,141,-15,-15,30,30)
    g.restore()
  }
  const tip = g.getTransform().transformPoint({x:tipX,y:tipY+free*lift*trailing*11})
  const count = compact ? 25 : 36
  for (let i=0;i<count;i++) {
    const k = (i+.5)/count
    const t = k+.38*k*(1-k)
    const u = 1-t
    // Nel libero il cambio di direzione è concentrato al gomito.
    const delta = t-.5
    const radius = Math.sqrt(delta*delta+.0144)
    const span = Math.sqrt(.2644)-.12
    const profile = mix(4*u*t,(Math.sqrt(.2644)-radius)/span,free)
    const slope = mix(4*(1-2*t),-delta/(radius*span),free)
    const offsetX = (2*controlX-tipX)*.25
    const offsetY = (2*controlY-tipY)*.25
    const x = t*tipX+profile*offsetX
    const wrist = clamp((t-.7)/.3)
    const drop = free*lift*trailing*11
    const y = t*tipY+profile*offsetY+drop*wrist*wrist
    const dx = tipX+slope*offsetX
    const dy = tipY+slope*offsetY+2*drop*wrist/.3
    const width = Math.hypot(dx,dy)*(1+.38*(1-2*k))/count+1.6+free*lift*6*Math.exp(-((k-.44)**2)/.022)
    g.save()
    g.translate(x,y)
    g.rotate(Math.atan2(dy,dx))
    g.drawImage(art.nuoto,65+i*1566/count,403,1566/count+4.5,244,-width/2,-25,width,50)
    g.restore()
  }
  return {x:tip.x*710/g.canvas.width-320,y:tip.y*490/g.canvas.height-312}
}

function swimmer(r,x,y) {
  const turn = clamp(r.turn/turnDuration)
  const progress = turn*.73+.27*turn*turn*(3-2*turn)
  const free = r.free ? 1-progress : progress
  const phase = r.cycle + .012*sin(2*PI*r.cycle) + (r.arm ? 0 : .012*sin(r.time*2))
  const reach = clamp((r.x-24.62)/.38)
  const speed = clamp(r.v*1.6)
  const roll = sin(PI*phase+.33+.74*sin(2*PI*turn))
  const shoulder = 115+7*cos(PI*phase)-free*6
  const twist = sin(PI*turn)
  const height = 1+8*roll-6*free
  let recovering = false
  function arm(side) {
    // Recupero dalla coscia verso la testa, poi presa e trazione in acqua.
    const u = (phase+side)%2
    const above = u<1
    const a = above ? u : 1-mix(u-1+.15*sin(PI*(u-1)),clamp((u-1.405)/.595),free)
    const lift = sin(PI*a)
    const [elbow,hand,projection] = recoveryAt(a)
    // Accelerazione dopo l'uscita e rallentamento prima dell'ingresso.
    const sweep = a-.019*sin(2*PI*a)
    const back = PI*(1+sweep)-.035*lift+.02*sin(2*PI*a)
    const flex = .64*lift
    const angle = above ? mix(back,elbow,free) : PI*(1-a)+.42*lift
    const forearmX = mix(cos(back+flex),projection*cos(hand),free)
    const forearmY = mix(sin(back+flex),projection*sin(hand),free)
    const bend = (above ? Math.atan2(forearmY,forearmX)-angle : -(.67+.55*free)*lift)-twist*.42
    const target = side ? 2*PI : PI
    const finalAngle = above ? angle : angle+2*PI
    const direction = finalAngle+twist*(side?.32:-.16)+reach*Math.atan2(sin(target-finalAngle),cos(target-finalAngle))
    g.save()
    g.translate(shoulder,height+(side?6:-5))
    g.beginPath()
    g.arc(0,0,14,0,PI*2)
    g.clip()
    g.drawImage(art.nuoto,170,445,144,157,-15,-15,30,30)
    g.restore()
    g.save()
    g.translate(shoulder,height)
    g.scale(1.09,1.09+.08*lift*(1-free))
    g.translate(-shoulder,-height)
    if (!above && (lift>.001 || free>.01) && reach===0) {
      // La mano passa sotto la linea del fianco prima di tornare in superficie.
      g.translate(shoulder,height+(side?6:-5))
      const pull = PI*(1-a)
      const dx = (226+11*free)*cos(pull)
      const dy = (125-19*free)*sin(pull)**.72+22*free*clamp(1-pull*1.6)
      const length = Math.hypot(dx,dy)
      const elbow = Math.atan2(dy,dx)
      g.rotate(elbow)
      g.scale(length/235,1)
      recoveryArm(-(.13+.29*free)*lift,(.22+.48*free)*lift,1,0,lift)
      g.restore()
      return
    }
    if (above && (lift>.001 || free>.01) && reach===0) {
      g.translate(shoulder,height+(side?6:-5)+(side?3:-4)*twist)
      const projectionLength = Math.hypot(forearmX,forearmY)
      recovering = recoveryArm(angle,bend,projectionLength,free,lift)
      g.restore()
      return
    }
    jointed([45,402,710,245,-18,-25,122,50],
      [605,402,1040,245,-12,-23,155,46],
      mix(shoulder,110,reach),height+(side?6:-5)+(side?8:-10)*twist,direction,Math.atan2(sin(bend),cos(bend))*(1-reach),92,
      above ? 1 : 1-.34*lift,above ? Math.max(.32,Math.hypot(forearmX,forearmY)) : 1)
    g.restore()
  }
  g.save()
  const kicks = []
  for (const side of [-1,1]) {
    const beat = r.kick+(side===1 ? PI : 0)
    const rotation = -.142+.022*free+side*(.04+.015*free)+sin(beat+.17*sin(beat*2))*(.095+.025*free)*speed
    const knee = .06+speed*((.19+.01*free)*sin(beat-.85)-.05)
    g.save()
    g.translate(-2,13-side*2+5*sin(PI*phase-.69)*(1-free))
    g.rotate(PI+rotation)
    g.scale(1.115,1.28)
    // La flessione si distribuisce lungo il ginocchio senza tagliare la tibia.
    let px = -10, py = 0
    for (let i=0;i<45;i++) {
      const f = clamp((px-91)/48)
      const angle = knee*f*f*(3-2*f)+clamp((px-193)/29)*(.27*sin(beat-1.6)*speed+.31)
      g.save()
      g.translate(px,py)
      g.rotate(angle)
      const thickness = (.26+.74*clamp(i/10))*(1+.19*clamp((i-36)/6))
      g.drawImage(art.nuoto,285+i*30.4,664,36,265,-.45,-25*thickness,7,50*thickness)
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
      px += 6*cos(angle)
      py += 6*sin(angle)
    }
    const foot = g.getTransform().transformPoint({x:px,y:py})
    kicks.push({tilt:rotation+knee,x:x-320+foot.x*710/swimmerLayer.width,y:y-312+foot.y*490/swimmerLayer.height,beat})
    g.restore()
  }
  g.restore()
  g.save()
  g.globalCompositeOperation = 'source-atop'
  // Rinforza i profili anche quando le caviglie si sovrappongono.
  g.globalAlpha = .14*(1-free)
  g.fillStyle = '#9b411e'
  g.fillRect(-320,-87,318,260)
  g.globalAlpha = 1
  const footDepth = g.createLinearGradient(-235,0,-86,0)
  footDepth.addColorStop(0,'rgba(125,63,38,'+(.09+.02*free)+')')
  footDepth.addColorStop(1,'rgba(0,81,103,0)')
  g.fillStyle = footDepth
  for (let j=-35;j<45;j+=4) {
    g.globalAlpha = (j+35)/80
    g.fillRect(-320,j,234,4)
  }
  g.globalAlpha = 1
  g.fillRect(-320,45,234,133)
  g.globalAlpha = .06
  g.drawImage(light,-(r.x*53)%410-326,-5,900,165)
  g.restore()
  // Rifrazione sulle sole gambe, crescente con la profondità.
  g.save()
  g.globalCompositeOperation = 'source-atop'
  const water = g.createLinearGradient(0,-6,0,102)
  water.addColorStop(0,'rgba(61,188,198,0)')
  water.addColorStop(.42,'rgba(91,199,208,.10)')
  water.addColorStop(1,'rgba(72,183,199,.14)')
  g.fillStyle = water
  g.fillRect(-320,-8,348,186)
  g.globalCompositeOperation = 'destination-in'
  const immersion = g.createLinearGradient(0,-12,0,85)
  immersion.addColorStop(0,'white')
  immersion.addColorStop(.4,'rgba(255,255,255,.98)')
  immersion.addColorStop(1,'rgba(255,255,255,.94)')
  g.fillStyle = immersion
  g.fillRect(-320,-312,710,490)

  g.restore()
  if (!compact) {
    pool.save()
    pool.shadowColor = "rgba(0,39,62,.47)"
    pool.shadowBlur = 14
    pool.shadowOffsetY = 10
    pool.globalAlpha = .35
    pool.drawImage(swimmerLayer,x-320,y-312,710,490)
    pool.restore()
  }
  arm(0)
  line(118,-9,170,-19+free*13+twist*12,33,'#e49868')
  if (twist>0 || free<1) {
    g.save()
    g.globalAlpha = clamp(twist+.9*(1-free))
    g.translate(79,6-4*twist)
    g.rotate(-.27)
    g.beginPath()
    g.ellipse(0,0,70,25,0,0,2*PI)
    g.clip()
    g.drawImage(art.nuoto,799,12,312,258,-76,-34,155,70)
    g.restore()
  }
  const belt = torso(free,roll,twist,sin(PI*phase-.69))
  g.save()
  g.globalCompositeOperation = 'source-atop'
  const sun = g.createLinearGradient(60,-55+10*roll,75,38+10*roll)
  sun.addColorStop(0,'rgba(255,201,101,0)')
  sun.addColorStop(.21,'rgba(255,201,101,.32)')
  sun.addColorStop(.46,'rgba(254,195,120,0)')
  sun.addColorStop(.79,'rgba(1,41,68,.32)')
  sun.addColorStop(1,'rgba(1,41,68,0)')
  g.fillStyle = sun
  g.fillRect(-25,-312,735,490)
  g.restore()
  const overlap = .5+.5*cos(PI*clamp(Math.abs(phase%2-1)*2.65))

  g.restore()
  if (!compact) g = nearArm
  if (!compact) g.clearRect(0,0,710,490)
  g.save()
  g.translate(320,312)
  g.translate(shoulder,height)
  g.rotate(.203*overlap)
  g.translate(-shoulder,-height)
  arm(1)
  g.globalCompositeOperation = 'source-atop'
  const volume = g.createRadialGradient(shoulder-7,height-4,2,shoulder,height,29)
  volume.addColorStop(0,'rgba(255,215,154,.30)')
  volume.addColorStop(.58,'rgba(81,117,166,.12)')
  volume.addColorStop(.8,'rgba(20,6,40,.35)')
  volume.addColorStop(1,'rgba(30,8,47,0)')
  g.fillStyle = volume
  g.fillRect(shoulder-30,height-30,60,60)
  g.restore()
  if (!compact) {
    g = body
    g.save()
    g.globalCompositeOperation = 'source-atop'
    g.shadowColor = 'rgba(24,18,38,'+(.87-.57*overlap)+')'
    g.shadowBlur = 5
    g.shadowOffsetY = (9+30*overlap)*nearArm.canvas.width/710
    g.shadowOffsetX = -4
    g.drawImage(nearArm.canvas,0,0,710,490)
    g.restore()
    g.drawImage(nearArm.canvas,0,0,710,490)
  }
  g.save()
  g.translate(320,312)
  const breath = clamp(.87+.61*cos(PI*(phase-1.48)))
  // Il viso completa la rotazione dopo le spalle.
  const headTurn = free-.14*twist
  const pose = mix(1,5.55-1.33*breath,headTurn)
  const dip = sin(PI*turn)*.45
  g.save()
  g.imageSmoothingQuality = 'medium'
  g.translate(194-3*free,-42+free*(18-13*breath)-dip*23+3.4*roll)
  g.rotate((.03+.06*free)*sin(PI*phase-.28)+.008*(1-free)-.033*free+.123*free*breath)
  g.scale(.986+.028*free,1+.027*free)
  // 61 pose registrate su occhialini, bocca e cuffia, dieci passaggi per intervallo.
  const frame = (pose-1)*10
  const index = Math.round(frame)
  // Luce e gocce restano identiche finché non cambiano posa e rotazione.
  if (index !== lastPortrait || free !== lastGloss) {
    lastPortrait = index
    lastGloss = free
    g = portraitLayer
    g.clearRect(-96,-96,192,192)
    g.drawImage(art.rotazione,(index%8)*288,Math.floor(index/8)*288,288,288,-96,-96,192,192)
    g.globalCompositeOperation = 'source-atop'
    const sunlight = g.createLinearGradient(-24,-62,21,63)
    sunlight.addColorStop(0,'rgba(255,206,125,.53)')
    sunlight.addColorStop(.38,'rgba(255,158,70,0)')
    sunlight.addColorStop(1,'rgba(80,21,28,.14)')
    g.fillStyle = sunlight
    g.beginPath()
    g.ellipse(6,0,73,66,.24,0,2*PI)
    g.fill()
    const shadeFace = g.createLinearGradient(-51,0,65,0)
    shadeFace.addColorStop(0,'rgba(255,215,146,.09)')
    shadeFace.addColorStop(.4,'rgba(170,64,39,0)')
    shadeFace.addColorStop(1,'rgba(64,15,32,.27)')
    g.fillStyle = shadeFace
    g.fill()
    const bounce = g.createRadialGradient(-32,31,2,-32,31,37)
    bounce.addColorStop(0,'rgba(255,218,162,.26)')
    bounce.addColorStop(1,'rgba(240,121,83,0)')
    g.fillStyle = bounce
    g.fill()
    const cheek = g.createRadialGradient(-32,-42,27,-15,-19,94)
    cheek.addColorStop(0,'rgba(255,195,100,0)')
    cheek.addColorStop(.8,'rgba(98,35,23,.09)')
    cheek.addColorStop(1,'rgba(74,21,32,.21)')
    g.globalCompositeOperation = 'source-atop'
    g.fillStyle = cheek
    g.beginPath()
    g.ellipse(6,0,73,66,.24,0,2*PI)
    g.fill()
    const gloss = g.createRadialGradient(-30,20,1,-29,19,23)
    gloss.addColorStop(0,'rgba(255,235,185,'+.62*free+')')
    gloss.addColorStop(1,'rgba(252,127,82,0)')
    g.fillStyle = gloss
    g.fillRect(-53,-6,48,50)
    const blush = g.createRadialGradient(-18,24,1,-18,24,26)
    blush.addColorStop(0,'rgba(240,78,34,.21)')
    blush.addColorStop(1,'rgba(236,57,20,0)')
    g.fillStyle = blush
    g.fillRect(-47,-3,58,56)

    // Gocce ancorate a cuffia e guance, con un riflesso sul lato illuminato.
    for (let i=1;i<=86;i+=8) {
      const radius = Math.sqrt(i/86)*65
      const px = 10+radius*cos(i*2.4)
      const py = radius*sin(i*2.4)
      if (py>-18) continue
      const size = .32+(i%6)*.18
      line(px,py,px+.2,py+.5,size*1.65,'rgba(87,41,20,.36)')
      line(px-.4,py-.4,px,py-.5,size,'rgba(255,244,208,.88)')
    }

    g.globalCompositeOperation = 'source-over'
    g = body
  }
  g.drawImage(portraitLayer.canvas,-96,-96,192,192)
  g.restore()
  return {recovering,kicks,...belt}
}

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
    cat[name] = layer
  }
}

function kitten(r,nose,deck) {
  const t = r.time
  const pull = r.pull
  const cheer = sin(PI*r.boost/.65)
  function pivot(name,x,y,angle,dx,dy) {
    g.save()
    g.translate(x+dx,y+dy)
    g.rotate(angle)
    g.drawImage(cat[name],-x,-y)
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
  pivot('paw',326,307,-.081*pull+.036*sin(t*4)-.21*cheer,5*pull,1-7*cheer)
  for (let i=0;i<17;i++) {
    g.beginPath()
    g.moveTo(348+i*.9,218+i*2.21)
    g.quadraticCurveTo(322,224+i*2.1,310+6*cos(5*i),213+2.5*i)
    g.lineWidth = .9+.89*(1+sin(i*4))
    g.strokeStyle = ['#4c261c','#ffbe65','#351d14','#854427','#ec9a52'][i%5]
    g.stroke()
  }
  pivot('head',322,212,.117*pull+.104*sin(t*3)-.12*sin(PI*r.turn/turnDuration),
    2*pull,9*pull+4*sin(t*4-.9)-12*cheer)
  g.restore()
}

// Prepara i frammenti di scia una sola volta, con margini trasparenti.
const wakePuffs = []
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
  for (let j=0;j<9;j++) {
    for (const rect of [[33+57*j,12,271,173],[210+32*j,213,330,183]]) {
      const tile = document.createElement('canvas')
      tile.width = 224
      tile.height = 144
      const brush = tile.getContext('2d')
      brush.filter = 'url(#creste)'
      brush.drawImage(art.schiuma,...rect,0,0,224,144)
      brush.filter = 'none'
      brush.globalCompositeOperation = 'destination-in'
      brush.setTransform(112,0,0,72,112,72)
      const fade = brush.createRadialGradient(0,0,.36,0,0,.99)
      fade.addColorStop(0,'white')
      fade.addColorStop(.52,'rgba(255,255,255,.77)')
      fade.addColorStop(1,'transparent')
      brush.fillStyle = fade
      brush.fillRect(-1,-1,2,2)
      wakePuffs.push(tile)
    }
  }
}

const mist = document.createElement('canvas')
mist.width = mist.height = 24
const mistBrush = mist.getContext('2d')
const bead = mistBrush.createRadialGradient(10,9,0,12,12,12)
bead.addColorStop(0,'#ffffff')
bead.addColorStop(.42,'rgba(226,251,255,.77)')
bead.addColorStop(1,'rgba(163,224,233,0)')
mistBrush.fillStyle = bead
mistBrush.fillRect(0,0,24,24)

function spray(x,y,power,t,spread=1) {
  if (power < .01) return
  g.beginPath()
  g.fillStyle = 'rgba(242,255,255,'+.77*clamp(power)+')'
  for (let i=0;i<88;i+=compact?3:1) {
    const age = (t*(2.45+.4*cos(i*83))+i*i*.618)%1
    const h = (5+64*(1+sin(i*86))**2/4)*power
    const px = x-age*(42+93*cos(i*4))*spread
    const py = y-4*age*(1-age)*h+12*sin(i)
    const radius = (.25+1.55*sin(i*8.15)**4)*(1-age*.8)
    g.moveTo(px+radius*cos(age*PI+.7),py+radius*sin(age*PI+.7))
    g.ellipse(px,py,radius,radius*(1.15+.62*cos(i*4)),age*PI+.7,0,2*PI)
  }
  g.fill()
}

function scene() {
  const r = race
  const t = r.time
  const x = 837+12*r.v*(1-clamp(r.x-24))
  const y = 451+4*sin(3*t)
  const gap = r.x-r.board
  const tension = clamp((gap-1.56)/.21)
  const nose = x-gap*254
  const deck = 456+9*sin(4*t)+4*tension
  const scroll = 180*r.x/25
  g.drawImage(art.piscina,-Math.round(scroll),-76,1460,822)
  g.save()
  g.translate(0-Math.round(scroll),0)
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
  g.restore()
  // I galleggianti scorrono a velocità diverse per effetto della prospettiva.
  for (const [top,height,speed] of [[288,41,95],[594,84,260]]) {
    const offset = r.x*speed%2920
    g.drawImage(top===594?art.lane:art.piscina,0,(top+76)*art.piscina.height/822,art.piscina.width,height*art.piscina.height/822,-offset,top,1460,height)
    g.save()
    g.translate(1460-offset,top)
    g.scale(-1,1)
    g.drawImage(top===594?art.lane:art.piscina,0,(top+76)*art.piscina.height/822,art.piscina.width,height*art.piscina.height/822,-1460,0,1460,height)
    g.restore()
    if (offset>1640) g.drawImage(top===594?art.lane:art.piscina,0,(top+76)*art.piscina.height/822,art.piscina.width,height*art.piscina.height/822,2920-offset,top,1460,height)
  }
  g.save()
  g.globalAlpha = .71
  g.drawImage(art.waterFade,-15-r.x*11+9*sin(t*1.25),317,1600,295)
  g.restore()
  if (!compact) {
    g.save()
    g.globalCompositeOperation = 'screen'
    g.globalAlpha = .32
    g.drawImage(light,-10-r.x*7+6*sin(2*t),322,1490,162)
    g.globalAlpha = .22
    g.drawImage(light,-30-r.x*5+12*cos(1.7*t),423,1530,180)
    g.restore()
  }
  const shade = g.createLinearGradient(-r.x*12,340,1550-r.x*12,590)
  for (const [pos,color] of [[0,'#02415c80'],[.18,'#ffb53d29'],[.29,'#04375493'],[.52,'#062f4944'],[.68,'#ffeaa329'],[.75,'#01355677'],[.9,'#ffae3829'],[1,'#013d5a77']]) shade.addColorStop(pos,color)
  g.fillStyle = shade
  g.fillRect(0,317,1280,277)
  g.save()
  for (let i=0;i<18;i++) {
    g.globalAlpha = (17-i)/18
    g.fillRect(0,594+i,1280,1)
  }
  g.restore()
  // Riflessi spezzati delle luci e dei larici sull'acqua.
  g.save()
  g.globalCompositeOperation = 'screen'
  for (const center of [nose-8,x+263]) {
    const left = center
    const gold = g.createRadialGradient(left,445,0,left,445,150)
    gold.addColorStop(0,'rgba(255,134,38,.23)')
    gold.addColorStop(1,'rgba(246,131,28,0)')
    g.fillStyle = gold
    g.fillRect(left-155,320,310,280)
    g.drawImage(golden,left-162+8*sin(t*2+center),315,319,285)
    g.drawImage(golden,left-133+9*cos(t+center),408,275,138)
    for (let j=0;j<11;j++) {
      const px = left+37*sin(j*167+center*.01)*cos(j*54)
      const py = 432+43*sin(j*j*46+center*.01)**2+6*cos(t*2+j*85)
      const r = (9+8*sin(t*3+j*83))*(1.52)
      const glint = g.createRadialGradient(px,py,0,px,py,r)
      glint.addColorStop(0,'#ffe9b2')
      glint.addColorStop(.21,'#ffb643c9')
      glint.addColorStop(1,'#ff8b0000')
      g.save()
      g.translate(px,py)
      g.scale(1.65,.19)
      g.translate(-px,-py)
      g.fillStyle = glint
      g.fillRect(px-r,py-r,2*r,2*r)
      g.restore()
    }
  }
  g.restore()
  const shadow = g.createRadialGradient(x-228,523,8,x-228,523,138)
  shadow.addColorStop(0,"rgba(0,51,68,.46)")
  shadow.addColorStop(1,"rgba(0,65,90,0)")
  g.fillStyle = shadow
  g.fillRect(x-370,380,284,284)

  g = body
  g.clearRect(0,0,710,490)
  g.save()
  g.translate(320,312)
  const wake = clamp(r.v*1.5)
  g = pool
  g.save()
  foam(x-444+15*sin(t*8),466,222,102+36*sin(r.kick),wake*.42)
  foam(x-344,482,228,38+14*cos(r.kick),wake*.39)
  foam(x-377,484,226,83+27*cos(r.kick*2),wake*.88)
  foam(x-72,481,226,52+8*sin(t*9),wake*.79)
  foam(x-117,465,302,61+15*sin(PI*r.cycle),wake*.24)
  foam(x-437+5*sin(t*4),486,206,34+9*sin(r.kick),wake*.7)
  foam(x-348,498,175,26+7*cos(r.kick),wake*.55)
  g.restore()
  g = body
  const {recovering,kicks,beltX,beltY} = swimmer(r,x,y)
  g.restore()
  // La luce modifica soltanto i pixel già occupati dalla nuotatrice.
  g.save()
  g.globalCompositeOperation = 'source-atop'
  const reflected = g.createLinearGradient(0,309,0,450)
  reflected.addColorStop(0,'rgba(129,213,226,.04)')
  reflected.addColorStop(.15,'rgba(73,144,168,.08)')
  reflected.addColorStop(1,'rgba(23,78,101,.14)')
  g.fillStyle = reflected
  g.fillRect(315,309,395,181)

  g.restore()
  g = pool

  g.drawImage(swimmerLayer,x-320,y-312,710,490)
  kitten(r,nose,deck)
  const crawl = r.free?1-r.turn/turnDuration:r.turn/turnDuration
  const slack = (1-tension)*(1-clamp(r.v*2))*35+1+(1-crawl)*(37+5*sin(5*t))+crawl*(49+10*r.pull+5*sin(6*t))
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
  for (let width=21;width>=5;width-=2) {
    cord(7,width,'rgba(0,38,61,.067)')
  }
  cord(1,7,'#774515')
  cord(0,5,'#ffb800')
  cord(-1.5,2,'#fff78a')
  g.setLineDash([1.2,5])
  cord(0,3,'#f8ce46')
  g.setLineDash([])
  line(ringX-6,ringY-2,ringX-4,ringY+3,4,"#ffe586")

  if (recovering && recovering.y < -18 && wake) {
    // Le gocce lasciano le dita e ricadono nella scia della bracciata.
    const h = -recovering.y
    const base = x+recovering.x
    g.save()
    g.globalAlpha = clamp((h-17)/34)*wake
    // Il velo d'acqua si spezza vicino alla mano prima di cadere in gocce.
    const drops = clamp((h-17)/34)*wake
    g.save()
    g.translate(base-59,y-h+5)
    g.rotate(Math.atan2(-.45*h,220))
    g.globalAlpha = drops*.36
    g.drawImage(art.schiuma,-86,-16,144,31+5*sin(9*t))
    g.restore()
    // Filetti divergenti: l'acqua si stacca dalle dita e ricade a velocità diverse.
    if (crawl<1) {
      for (let jet=0;jet<5;jet++) {
        const reach = 219+jet*35+18*cos(9*t+jet)
        const lift = (jet-2)*18+13*sin(11*t+jet*7)
        for (let j=0;j<11;j++) {
          const a = (j/11+t*(1.9+.21*jet)+.37*jet)%1
          const px = base-reach*a+16*sin(22*a+jet*6+3*t)+6*cos(j*57)
          const py = y-h+(h+9)*a*a-lift*sin(PI*a)+13*cos(28*a+jet*2+5*t)+6*sin(j*91)
          if (px>x+122 && px<x+245 && py>y-94) continue
          g.save()
          g.translate(px,py)
          g.rotate(-Math.atan2(2*a*h-lift*PI*cos(PI*a),reach))
          g.globalAlpha = drops*(1-crawl)*(.53+.28*cos(j*32+t*10))*sin(PI*a)
          g.drawImage(ripples[(jet+j)%8],-34,-13,68,28+9*sin(j*27))
          g.restore()
        }
      }
    }
    for (let j=0;j<40;j++) {
      const a = (j/40+t*(.81+.13*sin(j*27)))%1
      const ax = base-a*282
      const ay = y-h+a*a*(h+9)+a*11*sin(a*37+t*9)+(16+24*(1-crawl))*sin(j*91)
      if (ax>x+122 && ax<x+245 && ay>y-94) continue
      g.save()
      g.globalAlpha = drops*(.47+.21*crawl+.27*sin(j*91))
      g.translate(ax,ay)
      g.rotate(-Math.atan2(2*a*h,225)+.32*sin(j*43))
      g.drawImage(art.schiuma,240+(j*83)%355,27,224,153,-18,-11,32+19*sin(j*4),18+11*sin(j*17))
      g.restore()
    }
    // Il bordo del getto rimane unito mentre le gocce esterne si staccano.
    if (crawl<1) {
      g.save()
      g.globalAlpha = drops*(1-crawl)
      for (let jet=0;jet<3;jet++) {
        g.beginPath()
        for (let k=0;k<=92;k++) {
          const u = k/92
          const ripple = 2*sin(31*u-9*t+jet)+sin(125*u-8*t)+1.4*cos(k*7.9+jet+6*t)
          const px = base-(281+jet*13)*u
          const py = y-h+(h+8)*u*u-(16+jet*3)*sin(PI*u)+ripple
          if (u>.72 || (u>.55 && sin(k*31+t*8+jet)>.1) || (px>x+122 && px<x+245 && py>y-94)) g.moveTo(px,py)
          else g.lineTo(px,py)
        }
        g.strokeStyle = jet ? 'rgba(217,250,255,.41)' : 'rgba(250,255,255,.86)'
        g.lineWidth = jet ? 2 : 1.45
        g.stroke()
      }
      g.restore()
    }
    // La pellicola che esce con la mano si frammenta lungo la parabola.
    for (let j=0;j<23;j++) {
      const u = (j/23+1.12*t)%1
      const ax = base-281*u
      const ay = y-h+(h+8)*u*u-16*sin(PI*u)+3*sin(37*u+t*9)
      if (ax>x+122 && ax<x+245 && ay>y-94) continue
      g.save()
      g.translate(ax,ay)
      g.rotate(-Math.atan2(2*(h+8)*u-50*cos(PI*u),281))
      g.globalAlpha = drops*(.68+.21*cos(j*32+4*t))*sin(PI*u)**.45
      g.drawImage(ripples[j%8],-28,-8,56,19+7*sin(j*6+t*7))
      g.restore()
    }
    for (let i=0;i<397;i+=compact?4:1) {
      const age = (i*.618+t*1.9)%1
      const lateral = age*(326+54*sin(i*i*17))+16*cos(i*83)
      const dx = base-lateral
      const dy = y-h+age*age*(h+9)+sin(i*4)*age*51+23*cos(i*17.73)-Math.max(0,104-h)*.75*sin(PI*age)
      if (dx>x+122 && dx<x+245 && dy>y-94) continue
      const radius = .31+(i%7===0?10.3+2.1*crawl:i%4===0?7.4:2.6)*(.62+.38*sin(i*2.6+age*7))
      if (radius>2.7) {
        g.beginPath()
        const tilt = sin(i*8)*.72+.28-age
        g.ellipse(dx,dy,radius*.37,radius*(.54+.32*sin(i*8)),tilt,0,PI*2)
        g.fillStyle = 'rgba(230,250,255,.66)'
        g.fill()
        line(dx-.7,dy-.8,dx+.4,dy-1.6,.9+radius*.12,'white')
      } else line(dx,dy,dx-.68,dy+age,radius,'rgba(250,255,255,.77)')
    }
    g.restore()
  }
  g.save()

  function foam(left,base,width,height,opacity) {
    g.globalAlpha = clamp(opacity)
    g.drawImage(art.softFoam,left,base-height*.72,width,height)
  }
  foam(nose-410,485,230,106+12*sin(t*11),r.drift)
  foam(nose-270,493,310,38+9*sin(t*9),.77*r.drift)
  foam(x-281,473,212,32+7*sin(r.kick),wake*.23)
  foam(x-171,472,279,42+6*sin(8*t),wake*.63)
  // Limita la somma delle due scie quando i piedi si incrociano.
  const footGap = Math.abs(kicks[0].y-kicks[1].y)
  if (crawl>0) {
    const spread = clamp((footGap-25)/68)
    g.save()
    g.globalAlpha = crawl*wake*spread*.39
    const px = (kicks[0].x+kicks[1].x)*.5
    g.drawImage(ripples[0],px-72,426+8*sin(r.kick),168,87)
    g.drawImage(ripples[4],px-105+16*sin(t*9),453,198,66)
    g.globalAlpha = crawl*wake*clamp((footGap-91)/34)*.63
    g.drawImage(ripples[3],px-91+12*sin(t*8),452,188,95)
    g.drawImage(ripples[1],px-71,434+12*sin(t*9),168,79)
    g.globalAlpha = crawl*wake*clamp((footGap-115)/33)*.90
    g.drawImage(ripples[2],px+11,469+13*sin(r.kick),149,73)
    g.restore()
  }
  if (crawl>0) {
    // Scintille che si staccano dalle creste sulla superficie fra i due piedi.
    g.save()
    g.globalAlpha = crawl*wake
    const center = (kicks[0].x+kicks[1].x)*.5
    for (let j=0;j<85;j++) {
      const age = (t*(.94+.3*cos(j*61))+.618*j)%1
      const x0 = center+135-218*age+16*cos(j*27)
      const y0 = 483+35*sin(j*91)+12*cos(j*31+r.kick)-15*sin(PI*age)
      const size = .64+.71*sin(j*91+t*2)**2
      const slope = 1.91*sin(31*j+t*5)
      const phase = j*71+4*t
      g.globalAlpha = crawl*wake*clamp(12*Math.min(age,1-age))
      g.beginPath()
      for (let k=-4;k<=4;k++) {
        const yy = y0+slope*k*.25+1.14*sin(.75*k+phase)+.68*sin(k*2.35+j*9+t*6)
        const xx = x0+k*size
        if (j%3===0) g.lineTo(xx,yy)
        else {
          const radius = (.61+.61*cos(j*87+k*76+t*3)**2)*size
          g.moveTo(xx+radius,yy)
          g.arc(xx,yy,radius,0,PI*2)
        }
      }
      g.strokeStyle = "#f4ffff"
      g.lineWidth = 1.25+.41*cos(phase)**2
      if (j%3===0) g.stroke()
      else {
        g.fillStyle = '#faffff'
        g.fill()
      }
      if (j%6===0) {
        g.beginPath()
        g.ellipse(x0,y0,1.3+size,.8+size,phase,0,PI*2)
        g.fillStyle = '#e6fbff'
        g.fill()
      }
    }
    g.restore()
  }
  const kickWake = wake*(1-.05*crawl)*(1-crawl*(.515*Math.exp(-((footGap/64)**2))+.119*Math.exp(-(((footGap-83)/23)**2))))
  for (const foot of kicks) {
    const foamPower = kickWake*(.078-.001*crawl)
    const force = .5+.5*cos(foot.beat-.45)
    const waterline = 461+.80*(foot.y-451)
    g.save()
    g.translate(foot.x,foot.y)
    g.rotate(.49*foot.tilt)
    if (crawl<1) {
      g.globalAlpha = kickWake*(1-crawl)
      for (let j=0;j<6;j++) {
        const age = (t*1.17+j*.618)%1
        g.globalAlpha = kickWake*(1-crawl)*sin(PI*age)*.76
        g.drawImage(ripples[j],16-156*age,-29+14*sin(foot.beat+9*j),119,52+27*cos(7*j))
      }
      g.globalAlpha = kickWake*(1-crawl)
      // Riflessi lungo la cresta spezzata che si allontana dal tallone.
      for (let j=0;j<7;j++) {
        const age = (1.13*t+j*.618)%1
        g.globalAlpha = kickWake*(1-crawl)*sin(PI*age)
        const left = 96-193*age
        const base = 13*sin(foot.beat+9*j)-14
        g.beginPath()
        for (let k=0;k<23;k++) {
          const u = k/22
          const px = left+u*52
          const py = base-9*sin(PI*u)+3*sin(13*u+7*t+j)+1.55*sin(k*7.9+3*t)
          const size = .47+1.24*cos(k*8.6+j*2.7+t*4)**4
          const yy = py+2*sin(9*k+j*3+7*t)
          g.moveTo(px+size,yy)
          g.arc(px,yy,size,0,2*PI)
        }
        g.fillStyle = '#faffff'
        g.fill()
      }
      g.globalAlpha = kickWake*(1-crawl)
      for (let i=0;i<93;i++) {
        const age = (i*.618+t*1.7)%1
        const dx = 77-244*age+23*sin(i*7.7)
        const dy = 5+24*cos(57*i)-41*sin(PI*age)*sin(11*i+t*3)**2+15*sin(19*age+foot.beat)
        if (i%3) g.drawImage(mist,dx,dy,3.8+3*sin(i)**2,4.7)
        else line(dx,dy,dx+1.7,dy-.8,.6+1.5*sin(i*31)**4,'#fff')
      }
      foam(-148,24,234,88+force*41,foamPower*(1-crawl)*.68)
      for (let j=0;j<9;j++) {
        const beat = foot.beat+j*2.39
        const rise = .5+.5*cos(beat)
        const life = (t*(.86+.25*sin(37*j))+.618*j)%1
        const pos = 9-213*life+19*sin(beat)
        const size = 43+39*rise
        g.globalAlpha = foamPower*(1-crawl)*sin(PI*life)
        const sy = 18+27*sin(beat*2+3*j)
        g.drawImage(wakePuffs[2*j],pos-10,sy-61*rise,size+16,29+81*rise)
        g.drawImage(wakePuffs[2*j],pos-42,sy-74*rise-18,size*.94,29+72*rise)
        g.drawImage(wakePuffs[2*j+1],pos-45,sy-39,size*1.82,47+21*rise)
        g.save()
        g.translate(pos,sy-7)
        g.rotate(-.53+.47*sin(beat))
        g.drawImage(wakePuffs[2*j+1],-44,-67*rise,87,96*rise+17)
        g.restore()
        foam(pos,14+9*sin(beat),56+29*rise,29+53*rise*rise,foamPower*(1-crawl)*.31*sin(PI*life))
        g.globalAlpha = foamPower*(1-crawl)*(.05+.13*rise)*sin(PI*life)
        g.drawImage(mist,pos-47,-54-31*rise,136,90)
        if (rise>.45) {
          g.globalAlpha = (rise-.45)*1.8*foamPower*(1-crawl)*sin(PI*life)
          for(let k=0;k<6;k++) {
            const age = (t*2.7+k*.381+j*.74)%1
            const px = pos+20+12*cos(k*8+j)-23*age
            const py = -17-rise*(32+16*sin(12*k+j))*4*age*(1-age)
            g.drawImage(mist,px,py,2.1+1.9*cos(j+k)**2,3.8)
            if (k%2===0) line(px,py,px+.6,py+1.2,1.3,'#ffffff')
          }
        }
      }
      foam(-41,11,135,44+24*sin(foot.beat),foamPower*(1-crawl)*.32)
    }
    if (crawl) {
      for (let j=0;j<6;j++) {
        const age = (1.45*t+j*.618)%1
        g.globalAlpha = crawl*foamPower*sin(PI*age)
        g.drawImage(wakePuffs[2*j+1],67-age*196,-44+19*sin(foot.beat+9*j),91,55+27*cos(7*j))
      }
      foam(-89,8,232,44+17*force,foamPower*crawl*.41)
      g.globalAlpha = crawl*kickWake*(.71+.28*force)
      g.drawImage(ripples[0],-71,-56+13*sin(foot.beat),115,89)
      g.drawImage(ripples[1],-17,-14+15*sin(foot.beat),191,70)
      g.drawImage(ripples[4],-92,-28+8*cos(foot.beat),139,60)
      g.globalAlpha = crawl*kickWake*(.48+.38*force)
      g.drawImage(ripples[5],-77+15*cos(foot.beat),-38+21*sin(foot.beat),172,76)
      g.globalAlpha = crawl*wake*(.51+.16*force)
      g.drawImage(ripples[7],14,-37+9*sin(foot.beat),144,66)
      foam(-78,9,247,68+force*24,foamPower*crawl*.38)
      foam(10,4,183,42+18*sin(foot.beat),foamPower*crawl*.71)
    }
    foam(-194,10,202,87+force*61,foamPower*.61)
    foam(48,12,154,31+force*24,foamPower*.48)
    foam(-133,8,175,63+force*42,foamPower*.85)
    if (crawl>0) {
      // La scia più vicina alla caviglia resta raccolta quando i piedi si incrociano.
      g.globalAlpha = crawl*wake*(.435+.04*Math.exp(-((footGap/79)**2)))
      g.drawImage(ripples[0],-52+8*cos(foot.beat),-26+7*sin(foot.beat),136,92)
      g.drawImage(ripples[6],13+8*sin(foot.beat),-16,151,64)
    }
    // Le increspature si staccano dal polpaccio e si rompono in gocce.
    for(let j=0;j<7;j++) {
      const life = (t*(1.12+j*.077)+.618*j)%1
      const start = 164-274*life+21*cos(j*61)
      const lift = sin(PI*life)
      const height = 11+23*cos(j*3.1+foot.beat)*lift
      g.globalAlpha = kickWake*lift*(.74+.17*crawl)
      g.fillStyle = '#f2ffff'
      g.beginPath()
      for(let k=0;k<37;k+=compact?3:1) {
        const f = k/36
        const rise = sin(PI*f)*(height+6*sin(8*f+3*t)+3.6*sin(k*31+j*6+t*13))
        const px = start+f*(67+29*sin(j*5))
        const py = 7+13*cos(foot.beat+j*2)-rise
        const radius = (.48+1.23*sin(j*77+k*31+t*3)**4)*(compact?1.32:1)
        const dx = px+3*cos(k*93+j)
        const dy = py+sin(j*3+k*61+t*7)*(3+7*cos(k*41))
        g.moveTo(dx+radius,dy)
        g.arc(dx,dy,radius,0,2*PI)
      }
      g.fill()
    }
    // Riflessi sottili sulla superficie, separati dal fondo della scia.
    g.globalAlpha = kickWake*(.639-.019*crawl)
    for (let j=0;j<8;j++) {
      const px = -93+j*34+13*sin(foot.beat+3*j)
      const crestAge = (t*(.86+.25*sin(37*j))+.618*j)%1
      const lift = sin(PI*crestAge)
      g.save()
      g.translate(px+36-60*crestAge,-10+15*sin(j+foot.beat)-lift*(7+8*crawl)*(.46+.65*cos(3*j)))
      g.rotate((.145+.11*(1-crawl))*sin(j*91+foot.beat)*lift)
      g.globalAlpha = Math.min(kickWake,g.globalAlpha*lift*(1.26+.2*cos(j*59)))
      g.drawImage(ripples[j],-5,-35,148+16*cos(j*67),66+19*sin(47*j))
      g.restore()
    }
    g.restore()
    foam(foot.x-160,waterline+10,141,55+force*15,foamPower*.67)
  }
  g.save()
  g.translate(0,4*crawl)
  foam(x+238,469,135,45+10*sin(t*8),wake*.73)
  foam(x+98,479,244,42+6*sin(8*t),wake*(.32-.09*crawl))
  foam(x+92,473,143,37+8*sin(t*9),wake*.31*crawl)
  foam(x+134,479,133,34+7*cos(t*11),wake*.26*crawl)
  foam(x+93,478,133,36+7*cos(t*13),wake*.23*crawl)
  if (crawl>0 && wake) {
    // La cresta in primo piano passa sul mento con il respiro laterale.
    g.save()
    g.translate(x+193,476+3*sin(PI*r.cycle))
    g.rotate(-.065+.043*sin(7*t))
    g.globalAlpha = crawl*wake*.24
    g.drawImage(art.schiuma,0,0,836,198,-111,-24,208,42)
    g.drawImage(art.schiuma,0,0,836,198,-57,-20+3*sin(7*t),86,26)
    for (let i=0;i<8;i++) {
      const px = -92+24*i+6*sin(6*t+i)
      const py = -10+5*sin(9*t+2.6*i)
      g.globalAlpha = crawl*wake*(.35+.21*cos(i*27+t*6))
      g.drawImage(art.schiuma,107+75*i,74,89,82,px,py,42,19+7*cos(i*7.9+3*t))
    }
    // La parte sottile della scia si increspa sul bordo dell'acqua.
    const jaw = g.createRadialGradient(-12,-9,3,-12,-9,51)
    jaw.addColorStop(0,'rgba(52,45,46,.36)')
    jaw.addColorStop(1,'rgba(32,43,53,0)')
    g.save()
    g.globalAlpha = crawl*wake
    g.translate(0,-11)
    g.scale(1,.26)
    g.fillStyle = jaw
    g.fillRect(-65,-64,108,112)
    g.restore()
    const crest = g.createLinearGradient(0,-12,0,9)
    crest.addColorStop(0,'rgba(4,41,74,.98)')
    crest.addColorStop(.52,'rgba(5,43,76,.97)')
    crest.addColorStop(.78,'rgba(5,56,89,.85)')
    crest.addColorStop(1,'rgba(182,226,223,0)')
    g.beginPath()
    for (let i=0;i<=84;i++) {
      const px = i*1.7-90
      const ripple = 2.4*sin(i*.36+t*7)+1.8*cos(i*1.3-t*10)+1.4*sin(i*2.7+t*11)+1.35*sin(17*i*i+t*9)
      g.lineTo(px,3+Math.sin(PI*i/84)*(-9+ripple*1.35))
    }
    g.globalAlpha = crawl*wake*.35
    g.strokeStyle = '#e5ffff'
    g.lineWidth = .85
    g.stroke()
    g.lineTo(53,12)
    g.lineTo(-90,12)
    g.fillStyle = crest
    g.fill()
    g.globalAlpha = crawl*wake*.46
    g.drawImage(ripples[6],-76,-18+2*sin(9*t),127,26)
    g.drawImage(ripples[2],-65+8*cos(7*t),-19,98,24)
    g.drawImage(ripples[4],-77+5*sin(6*t),-18,112,20)

    g.globalAlpha = crawl*wake*.54
    for(let i=0;i<9;i++) g.drawImage(art.schiuma,142+40*i,57,132,100,-77+14*i,-16+4*cos(i*7+6*t),21+12*sin(i*9),14+6*cos(i*21+3*t))
    g.globalAlpha = crawl*wake*.19
    g.drawImage(art.schiuma,235+45*sin(5*t),205,530,194,-93,-19+2*sin(8*t),153,26)
    g.globalAlpha = crawl*wake*.21
    g.drawImage(art.schiuma,305,196,440,191,-75,-17+2*cos(6*t),119,32)
    for (let i=0;i<132;i++) {
      const age = (i*.618+t*(1.15+.28*sin(7*i)))%1
      const bx = 48-141*age+16*cos(17*i)
      const by = -4+7*sin(37*i)-sin(PI*age)*(8+8*cos(9*i))
      const size = .65+2.31*cos(47*i)**4+.46*sin(i*19)**2
      g.globalAlpha = crawl*wake*sin(PI*age)*(.66+.26*cos(17*i))
      g.drawImage(mist,bx-size,by-size,size*2,size*1.78)
    }
    g.restore()
  }
  g.restore()
  // La schiuma si forma all'uscita e alla presa, sul pelo dell'acqua.
  if (recovering) {
    const exit = clamp(1-r.cycle%1*2)
    foam(x-198,465,143,38+58*exit,wake*exit*.47)
    foam(x+245,469,142,47,wake*(1-exit)*.47)
  }
  g.restore()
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

let previous = 0
let accumulator = 0
function frame(now) {
  // Una sequenza prolungata di fotogrammi lenti attiva la modalità leggera.
  if (!compact && previous && !document.hidden) {
    slowFrames = now-previous>35 ? slowFrames+1 : Math.max(0,slowFrames-2)
    if (slowFrames>=18) {
      compact = true
      resize()
    }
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
  // Estrae i riflessi più luminosi dalla stessa acqua del fondale.
  light.width = 1200
  light.height = 176
  const glints = light.getContext('2d')
  glints.filter = 'grayscale(1) contrast(320%) brightness(1.1)'
  glints.drawImage(art.piscina,0,554,1672,192,0,0,1200,176)
  glints.filter = 'none'
  glints.globalCompositeOperation = 'destination-in'
  const fade = glints.createLinearGradient(0,0,0,176)
  fade.addColorStop(0,'transparent')
  fade.addColorStop(.35,'white')
  fade.addColorStop(1,'transparent')
  glints.fillStyle = fade
  glints.fillRect(0,0,1200,176)
  golden.width = 384
  golden.height = 384
  const reflections = golden.getContext('2d')
  reflections.filter = 'grayscale(1) brightness(81%) contrast(570%)'
  reflections.drawImage(art.riflessi,0,0,art.riflessi.width*.68,art.riflessi.height*.9,0,0,384,384)
  reflections.filter = 'none'
  reflections.globalCompositeOperation = 'multiply'
  reflections.fillStyle = '#ffce67'
  reflections.fillRect(0,0,384,384)
  reflections.globalCompositeOperation = 'destination-in'
  const vignette = reflections.createRadialGradient(192,192,6,192,192,192)
  vignette.addColorStop(0,'rgba(255,255,255,.92)')
  vignette.addColorStop(1,'transparent')
  reflections.fillStyle = vignette
  reflections.fillRect(0,0,384,384)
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
  prepareWake()
  rigCat()
  requestAnimationFrame(frame)
}).catch(()=>{
  $('#message').textContent = 'Immagini mancanti. Riapri il gioco con la cartella assets.'
})
