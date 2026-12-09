"use strict";

// Grade is vertical drop per horizontal metre. The bridge approach flattens out.
function trackGrade(distance) {
  return .144+.066*Math.cos(distance/76)+.032*Math.sin(distance/39);
}

function resetMotion() {
  return {steer:0,heading:0,acceleration:0,slip:0,roll:0,impact:0,
    furWind:0,hair:0,hairRate:0,cloth:0,clothRate:0,cameraX:0,
    tracks:[],nextTrack:0,runout:0,brakeTime:0};
}

function moveSled(run,command,dt) {
  const speed=run.velocity;
  const grade=trackGrade(run.distance);
  const outward=-curvature(run.distance)*speed*speed;
  run.steer+=(command-run.steer)*(1-Math.exp(-7*dt));
  run.heading+=(run.steer*.27-run.heading)*(1-Math.exp(-5*dt));
  // The runners point into the turn before the moving sled follows them.
  const slipSpeed=speed*Math.sin(run.heading)-run.sideSpeed;
  const lateral=1.65*slipSpeed+outward;
  run.sideSpeed+=lateral*dt;
  const next=run.x+run.sideSpeed*dt;
  run.x=clamp(next,-railLimit,railLimit);
  const atWall=next!==run.x;
  run.impact*=Math.exp(-8*dt);
  let impactLoss=0;
  if(atWall) {
    if(!run.contact) {
      run.impact=clamp(Math.abs(run.sideSpeed)/4,0,1);
      impactLoss=Math.abs(run.sideSpeed)*.22;
    }
    // A hard tap kicks the sled back into the channel; grazing contact slides along it.
    run.sideSpeed=Math.abs(run.sideSpeed)>1.2 ? -.14*run.sideSpeed : 0;
  }
  run.contact=atWall;
  run.slip=clamp(Math.abs(slipSpeed)/5,0,1);
  const gravity=9.81*grade/Math.hypot(1,grade);
  const drag=.10+.0038*speed*speed+.055*slipSpeed*slipSpeed+(atWall?.56:0);
  run.velocity=clamp(speed+(gravity-drag)*dt-impactLoss,5,maxSpeed);
  // Smooth the gauge so a short impact is readable in normal play.
  const instant=(run.velocity-speed)/dt;
  run.acceleration+=(instant-run.acceleration)*(1-Math.exp(-5*dt));
  run.roll+=(clamp(run.heading*.39+lateral*.009,-.15,.15)-run.roll)*(1-Math.exp(-8*dt));
  run.cameraX+=(run.x*.48-run.cameraX)*(1-Math.exp(-4*dt));

  const pace=speed/maxSpeed;
  const airflow=clamp(-run.steer*.84-run.sideSpeed*.12+outward*.10,-1,1)*(.35+.65*pace);
  run.furWind+=(airflow-run.furWind)*(1-Math.exp(-7*dt));
  // Tips of the two pigtails overshoot after a reversal; fabric responds faster.
  run.hairRate+=(42*(airflow-run.hair)-6.4*run.hairRate)*dt;
  run.hair+=run.hairRate*dt;
  const fabricLoad=airflow*.75+pace*(.20*Math.sin(run.time*13)+.10*Math.sin(run.time*19));
  run.clothRate+=(95*(fabricLoad-run.cloth)-11*run.clothRate)*dt;
  run.cloth+=run.clothRate*dt;
}

function recordRunners(run) {
  const s=run.distance+run.runout;
  if(s<run.nextTrack)return;
  run.nextTrack=s+.32;
  run.tracks.push({s,x:run.x});
  if(run.tracks.length>24)run.tracks.shift();
}

function brakeAfterLine(run,dt) {
  const previous=run.velocity;
  run.velocity=Math.max(0,previous-6*dt);
  run.runout+=(previous+run.velocity)*.5*dt;
  run.brakeTime+=dt;
  run.acceleration=run.velocity>0?-6:0;
  const decay=Math.exp(-4*dt);
  run.sideSpeed*=decay;
  run.x=clamp(run.x+run.sideSpeed*dt,-railLimit,railLimit);
  run.cameraX+=(run.x*.48-run.cameraX)*(1-decay);
  run.roll*=decay;run.furWind*=decay;run.hair*=decay;run.cloth*=decay;
  run.impact*=decay;run.slip*=decay;run.contact=false;
  recordRunners(run);
}
