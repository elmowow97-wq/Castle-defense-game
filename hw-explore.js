/* 城堡守衛戰第一版。即時遊戲在瀏覽器執行；部署後可把存檔同步至 Apps Script。 */
const gameCloud=window.CastleCloud;
const slotDialog=window.CastleSlots;
const signedInPlayer=gameCloud.signedInAccount();
const requestedSlot=Number(new URLSearchParams(location.search).get('slot'));
let activeSaveSlot=[1,2,3].includes(requestedSlot)?requestedSlot:1;
let runId=gameCloud.randomHex(16);
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const DIFFICULTY_STORAGE_KEY='castle-guard-difficulty';
const difficultyOverride=new URLSearchParams(location.search).get('difficulty');
let selectedDifficulty=difficultyOverride||'easy';
if(!difficultyOverride){
  try{selectedDifficulty=localStorage.getItem(DIFFICULTY_STORAGE_KEY)||'easy';}catch{}
}
const difficultyMultipliers={easy:1,medium:2,hard:4};
if(!Object.hasOwn(difficultyMultipliers,selectedDifficulty))selectedDifficulty='easy';
const getNightQuota=day=>(5+day)*difficultyMultipliers[selectedDifficulty];
const VIEW_WIDTH=960,VIEW_HEIGHT=600;
function resizeCanvas(){
  const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;
  const pixelRatio=Math.max(1,window.devicePixelRatio||1);
  const width=Math.round(rect.width*pixelRatio),height=Math.round(rect.height*pixelRatio);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
}
resizeCanvas();
window.addEventListener('resize',resizeCanvas);
const playerWalkFrames = Array.from({length:6},(_,i)=>{
  const image=new Image();image.src=`assets/player-walk-${i}.png`;return image;
});
const playerSouthWalkFrames=Array.from({length:6},(_,i)=>{
  const image=new Image();image.src=`assets/player-south/south-clean-${i}.png`;return image;
});
const PLAYER_IDLE_FRAME_DURATIONS=[230,190,200,320,200,190];
const PLAYER_IDLE_CYCLE_DURATION=PLAYER_IDLE_FRAME_DURATIONS.reduce((sum,duration)=>sum+duration,0);
const playerIdleFrames=Array.from({length:PLAYER_IDLE_FRAME_DURATIONS.length},(_,i)=>{
  const image=new Image();image.src=`assets/player-idle-sheet/idle-${i}.png`;return image;
});
const playerIdleSprite = new Image();
playerIdleSprite.src = 'assets/player-idle.png';
const PLAYER_WEAPON_FRAME_COUNT=6,PLAYER_MELEE_ATTACK_DURATION=.48;
const meleeAttackSheets={
  west:{image:new Image(),frameWidth:272,frameHeight:384,width:62,height:87,top:80},
  east:{image:new Image(),frameWidth:272,frameHeight:384,width:62,height:87,top:80},
  north:{image:new Image(),frameWidth:362,frameHeight:724,width:60,height:120,top:90},
  south:{image:new Image(),frameWidth:362,frameHeight:724,width:60,height:120,top:90}
};
meleeAttackSheets.west.image.src='assets/player-weapons/dagger-left.png';
meleeAttackSheets.east.image.src='assets/player-weapons/dagger-right.png';
meleeAttackSheets.north.image.src='assets/player-weapons/dagger-attack.png';
meleeAttackSheets.south.image.src='assets/player-weapons/dagger-attack.png';
const BOW_ATTACK_FRAME_COUNT=5,BOW_ATTACK_DURATION=.5;
const bowAttackSheets={
  west:{image:new Image(),frameWidth:315,frameHeight:240,width:54,height:50,top:48},
  east:{image:new Image(),frameWidth:315,frameHeight:240,width:54,height:50,top:48}
};
bowAttackSheets.west.image.src='assets/player-weapons/bow-left.png?v=transparent-2';
bowAttackSheets.east.image.src='assets/player-weapons/bow-right.png?v=transparent-2';
const arrowProjectileSprite=new Image();
arrowProjectileSprite.src='assets/player-weapons/arrow-projectile.png';
const GOBLIN_FRAME_COUNT=8;
const goblinFrames=Object.fromEntries(['west','east','north','south'].map(direction=>[
  direction,Array.from({length:GOBLIN_FRAME_COUNT},(_,i)=>{
    const image=new Image();image.src=`assets/goblin/${direction}-${i}.png`;return image;
  })
]));
const BOMBER_FRAME_COUNTS={west:8,east:8,north:6,south:8};
const bomberFrames=Object.fromEntries(Object.entries(BOMBER_FRAME_COUNTS).map(([direction,count])=>[
  direction,Array.from({length:count},(_,i)=>{
    const image=new Image();image.src=`assets/bomber/${direction}-${i}.png`;return image;
  })
]));
const GOBLIN_ATTACK_FRAME_COUNT=9;
const goblinAttackFrames=Object.fromEntries(['west','east','north','south'].map(direction=>[
  direction,Array.from({length:GOBLIN_ATTACK_FRAME_COUNT},(_,i)=>{
    const image=new Image();image.src=`assets/goblin/dagger-${direction}-${i}.png`;return image;
  })
]));
const ELITE_FRAME_COUNT=8;
const eliteGoblinFrames=Object.fromEntries(['west','east','north','south'].map(direction=>[
  direction,Array.from({length:ELITE_FRAME_COUNT},(_,i)=>{
    const image=new Image();image.src=`assets/elite-goblin/${direction}-${i}.png`;return image;
  })
]));
const eliteAttackFrames=Object.fromEntries(['west','east','north','south'].map(direction=>[
  direction,Array.from({length:GOBLIN_ATTACK_FRAME_COUNT},(_,i)=>{
    const image=new Image();image.src=`assets/elite-goblin/mace-${direction}-${i}.png`;return image;
  })
]));
const merchantFrames=Array.from({length:4},(_,i)=>{
  const image=new Image();image.src=`assets/merchant/idle-${i}.png`;return image;
});
const castleDaySprite=new Image();
castleDaySprite.src='assets/castle-day.png';
const castleNightSprite=new Image();
castleNightSprite.src='assets/castle-night.png';
const DRAGON_FRAME_COUNT=9;
const dragonFlightFrames=Array.from({length:DRAGON_FRAME_COUNT},(_,i)=>{
  const image=new Image();image.src=`assets/dragon-boss/idle-${i}.png`;return image;
});
const dragonAttackFrames=Array.from({length:DRAGON_FRAME_COUNT},(_,i)=>{
  const image=new Image();image.src=`assets/dragon-boss/flight-${i}.png`;return image;
});
const dragonIdleFrames=dragonFlightFrames;
const BOSS_FIRE_FRAME_COUNT=4,BOSS_FIRE_FRAME_WIDTH=96,BOSS_FIRE_DURATION=.8;
const bossFireSheet=new Image();
bossFireSheet.src='assets/dragon-boss/ground-fire-sheet.png';
const goldCoinFrames=['south','south-east','east','north-east','north','north-west','west','south-west'].map(direction=>{
  const image=new Image();image.src=`assets/gold-coin/${direction}.png`;return image;
});
const EXPLOSION_FRAME_COUNT=8;
const explosionFrames=Array.from({length:EXPLOSION_FRAME_COUNT},(_,i)=>{
  const image=new Image();image.src=`assets/explosion/boom-${i}.png`;return image;
});
const bindTrapSprite=new Image();
bindTrapSprite.src='assets/defenses/bind-trap.png';
const SPIKE_FRAME_COUNT=8,SPIKE_FRAME_SIZE=128;
const spikeTrapSheet=new Image();
spikeTrapSheet.src='assets/defenses/spike-trap-sheet.png';
const TURRET_SPRITE_SIZE=128,TURRET_DRAW_SIZE=72,TURRET_ATTACK_DURATION=.24;
const turretAttackSheet=new Image();
turretAttackSheet.src='assets/turret-demo/turret-attack-sheet.png';
const TURRET_DIAGONAL_FRAME_COUNT=11,TURRET_DIAGONAL_ATTACK_DURATION=.44;
const turretDiagonalFrames=Array.from({length:TURRET_DIAGONAL_FRAME_COUNT},(_,i)=>{
  const image=new Image();image.src=`assets/turret-demo/diagonal/frame-${i}.png`;return image;
});
const wallTileSprite=new Image();
wallTileSprite.src='assets/defenses/wall-tile-transparent.png?v=full-length-2';
const wallCornerSprite=new Image();
wallCornerSprite.src='assets/defenses/wall-corner.png?v=corner-ex-3';
const magicTowerSprite=new Image();
magicTowerSprite.src='assets/defenses/magic-tower.png';
const MAGIC_LIGHTNING_FRAME_COUNT=8;
const magicLightningSprite=new Image();
magicLightningSprite.src='assets/defenses/magic-lightning.png';
const TILE = 40, COLS = 54, ROWS = 34;
const BUILD_RADIUS_MAX=210;
const WORLD_WIDTH = COLS * TILE, WORLD_HEIGHT = ROWS * TILE;
const MAP_PIXELS_PER_TILE=5;
const mapHash=(x,y,i)=>{let n=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(i,1274126177);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967295;};
const mapTiles=Array.from({length:ROWS},(_,y)=>Array.from({length:COLS},(_,x)=>{const r=mapHash(x,y,1);return r<.16?1:r<.2?2:0;}));
for(let x=0;x<COLS;x++){const y=Math.round(15+3*Math.sin(x/5));mapTiles[y][x]=3;mapTiles[y+1][x]=3;}
for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
  const edge=x===0||y===0||x===COLS-1||y===ROWS-1;
  const near=x===1||y===1||x===COLS-2||y===ROWS-2;
  const r=mapHash(x,y,7);
  if(edge)mapTiles[y][x]=5;else if(near&&r<.5)mapTiles[y][x]=5;
}
const solidMapTiles=new Set([4,5,6,7]);
function isSolidMapTile(x,y){return y<0||x<0||y>=ROWS||x>=COLS||solidMapTiles.has(mapTiles[y][x]);}
const mapLayer=document.createElement('canvas');mapLayer.width=WORLD_WIDTH;mapLayer.height=WORLD_HEIGHT;
const mapCtx=mapLayer.getContext('2d');
let mapOriginX=0,mapOriginY=0;
function mapRect(x,y,w,h,color){mapCtx.fillStyle=color;mapCtx.fillRect(mapOriginX+x*MAP_PIXELS_PER_TILE,mapOriginY+y*MAP_PIXELS_PER_TILE,w*MAP_PIXELS_PER_TILE,h*MAP_PIXELS_PER_TILE);}
function mapGrass(x,y){
  mapRect(0,0,8,8,'#3b5128');
  for(let i=0;i<6;i++)mapRect(Math.floor(mapHash(x,y,10+i)*8),Math.floor(mapHash(x,y,20+i)*8),1,1,i%2?'#2f4320':'#4c6a35');
}
function drawMapTile(x,y){
  mapOriginX=x*TILE;mapOriginY=y*TILE;const t=mapTiles[y][x];
  if(t===0||t===1||t===2||t>=5)mapGrass(x,y);
  if(t===1)for(let i=0;i<3;i++){const a=1+Math.floor(mapHash(x,y,30+i)*5),b=2+Math.floor(mapHash(x,y,40+i)*4);mapRect(a,b,1,2,'#22351a');mapRect(a+1,b-1,1,1,'#22351a');}
  if(t===2){const a=1+Math.floor(mapHash(x,y,50)*5),b=1+Math.floor(mapHash(x,y,51)*5),color=['#8a3f55','#a8a060','#9a9aa8','#6f4a8a'][Math.floor(mapHash(x,y,52)*4)];mapRect(a+1,b,1,1,color);mapRect(a,b+1,1,1,color);mapRect(a+2,b+1,1,1,color);mapRect(a+1,b+2,1,1,color);mapRect(a+1,b+1,1,1,'#b8962a');mapRect(a+1,b+3,1,1,'#22351a');}
  if(t===3){
    mapRect(0,0,8,8,'#4f3d2b');
    for(let i=0;i<7;i++)mapRect(Math.floor(mapHash(x,y,60+i)*8),Math.floor(mapHash(x,y,70+i)*8),1,1,i%2?'#3f3020':'#6b543b');
    const neighbor=(dx,dy)=>mapTiles[y+dy]?.[x+dx]??mapTiles[y][x];
    const fringe=(dx,dy,draw)=>{if(neighbor(dx,dy)!==3)for(let i=0;i<8;i++)if(mapHash(x,y,80+i+dx*3+dy*5)<.5)draw(i);};
    fringe(0,-1,i=>mapRect(i,0,1,1,'#3b5128'));fringe(0,1,i=>mapRect(i,7,1,1,'#3b5128'));fringe(-1,0,i=>mapRect(0,i,1,1,'#3b5128'));fringe(1,0,i=>mapRect(7,i,1,1,'#3b5128'));
  }
  if(t===4){
    mapRect(0,0,8,8,'#3a8fd6');
    for(let i=0;i<3;i++){const a=Math.floor(mapHash(x,y,90+i)*5),b=1+Math.floor(mapHash(x,y,95+i)*6);mapRect(a,b,2,1,'#6db4ee');}
    mapRect(Math.floor(mapHash(x,y,99)*7),Math.floor(mapHash(x,y,98)*7),1,1,'#bfe3ff');
    const neighbor=(dx,dy)=>mapTiles[y+dy]?.[x+dx]??mapTiles[y][x];
    if(neighbor(0,-1)!==4)mapRect(0,0,8,1,'#e8d79a');if(neighbor(0,1)!==4)mapRect(0,7,8,1,'#e8d79a');if(neighbor(-1,0)!==4)mapRect(0,0,1,8,'#e8d79a');if(neighbor(1,0)!==4)mapRect(7,0,1,8,'#e8d79a');
  }
  if(t===5){mapRect(1,7,6,1,'#1f2e16');mapRect(3,5,2,3,'#3a2a1c');mapRect(2,5,1,1,'#0c140a');mapRect(5,5,1,1,'#0c140a');mapRect(0,1,8,4,'#0c140a');mapRect(1,0,6,1,'#0c140a');mapRect(1,1,6,3,'#1d3a22');mapRect(2,0,4,1,'#1d3a22');mapRect(2,1,2,1,'#2f5a33');mapRect(2,2,1,1,'#2f5a33');mapRect(1,3,6,1,'#122514');}
  if(t===6){mapRect(0,2,8,5,'#0c0e12');mapRect(1,1,6,1,'#0c0e12');mapRect(1,3,6,4,'#4a4d55');mapRect(2,2,4,1,'#4a4d55');mapRect(2,3,2,1,'#6a6e78');mapRect(1,6,6,1,'#32343a');mapRect(5,4,1,2,'#3b3e45');}
  if(t===7){mapRect(0,2,8,5,'#0c140a');mapRect(1,1,6,1,'#0c140a');mapRect(1,3,6,3,'#2a4a24');mapRect(2,2,4,1,'#2a4a24');mapRect(2,3,2,1,'#3f6a35');mapRect(1,5,6,1,'#1a3016');mapRect(4,4,1,1,'#7a2f55');mapRect(2,5,1,1,'#7a2f55');}
}
for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++)drawMapTile(x,y);
const mapShade=mapCtx.createRadialGradient(WORLD_WIDTH/2,WORLD_HEIGHT/2,WORLD_HEIGHT*.25,WORLD_WIDTH/2,WORLD_HEIGHT/2,WORLD_HEIGHT*.6);
mapShade.addColorStop(0,'rgba(10,10,30,.12)');mapShade.addColorStop(1,'rgba(5,5,15,.6)');mapCtx.fillStyle=mapShade;mapCtx.fillRect(0,0,WORLD_WIDTH,WORLD_HEIGHT);
const mapSpawn={x:3*TILE+TILE/2,y:Math.max(0,mapTiles.findIndex(row=>row[3]===3))*TILE+TILE/2};
const center={x:WORLD_WIDTH/2,y:WORLD_HEIGHT/2};
const castleTile={x:Math.floor(center.x/TILE),y:Math.floor(center.y/TILE)};
function isCastleTile(gx,gy){return Math.abs(gx-castleTile.x)<=1&&Math.abs(gy-castleTile.y)<=1;}
const castleSpawn={x:center.x-70,y:center.y+20};
const BUILDINGS = {
  wall:   {name:'城牆', goldPrice:10, color:'#9a8061', hp:160},
  turret: {name:'砲塔', goldPrice:30, color:'#778d69', hp:100},
  bind:   {name:'綑綁陷阱', goldPrice:12, color:'#b28f5c', hp:50},
  magic:  {name:'魔法防禦塔', goldPrice:45, color:'#8974bd', hp:100},
  spike:  {name:'尖刺陷阱', goldPrice:18, color:'#ac695d', hp:50}
};
const state = {
  day:1, phase:'day', seconds:60, gold:60,
  castleHp:100, playerHp:100, player:{x:castleSpawn.x,y:castleSpawn.y,speed:190}, facing:'down', moving:false, walkTime:0, walkFrame:0, idleTime:0, weapon:'axe', playerAttack:null,playerAttackCooldown:0,
  buildings:[], enemies:[], arrows:[], coins:[], explosions:[], lightningEffects:[], fireEffects:[], selectedBuild:null,buildRotation:0,wallShape:'straight',
  towerKits:{wall:0,turret:0,bind:0,magic:0,spike:0},
  towerPurchaseCounts:{wall:0,turret:0,bind:0,magic:0,spike:0},towerReturnCounts:{wall:0,turret:0,bind:0,magic:0,spike:0},
  spawnClock:0, nightSpawned:0, nightQuota:getNightQuota(1), nightDuration:32, nightReward:10, ended:false, lastTime:0,enemiesDefeated:0,elapsedSeconds:0,
  keys:new Set(), mouse:{x:720,y:460}, camera:{x:0,y:0,zoom:1}
};
const shop={gx:Math.floor(center.x/TILE)+1,gy:Math.floor(center.y/TILE)+1,x:(Math.floor(center.x/TILE)+1)*TILE+TILE/2,y:(Math.floor(center.y/TILE)+1)*TILE+TILE/2};
const $=id=>document.getElementById(id);
const buildCountLabels=document.querySelectorAll('[data-build-counts]');
const shopDialog=$('shopDialog'), resultDialog=$('resultDialog');
function say(message){$('message').textContent=message;}
function setHealth(id,value,max){$(id).style.width=`${Math.max(0,value/max*100)}%`;}
function updateHud(){
  for(const label of buildCountLabels){
    const type=label.dataset.buildCounts;
    const text=`庫存 ${state.towerKits[type]}｜已購買 ${state.towerPurchaseCounts[type]}｜拆除退回 ${state.towerReturnCounts[type]}`;
    if(label.textContent!==text)label.textContent=text;
  }
  $('dayLabel').textContent=state.day; $('phaseLabel').textContent=state.phase==='day'?'白天準備':'夜晚防守';
  $('nightCountLabel').textContent=`本夜怪物 ${state.nightSpawned} / ${state.nightQuota}${state.day===10?' + Boss':''}`;
  $('goldLabel').textContent=`金幣 ${state.gold}`;
  $('towerInventory').textContent=`城牆 ${state.towerKits.wall}・砲塔 ${state.towerKits.turret}・綑綁 ${state.towerKits.bind}・魔法塔 ${state.towerKits.magic}・尖刺 ${state.towerKits.spike}`;
  $('castleHealthLabel').textContent=`${Math.ceil(state.castleHp)} / 100`; $('playerHealthLabel').textContent=`${Math.ceil(state.playerHp)} / 100`;
  setHealth('castleHealthBar',state.castleHp,100); setHealth('playerHealthBar',state.playerHp,100);
  $('castleHealthWrap').hidden=state.castleHp>=100;
  $('timerLabel').textContent=state.phase==='day'?'白天剩餘':'夜晚剩餘'; $('timerValue').textContent=Math.max(0,Math.ceil(state.seconds));
  const atShop=Math.hypot(state.player.x-shop.x,state.player.y-shop.y)<58;
  $('shopButton').disabled=!atShop;$('shopButton').textContent=atShop?'商店（按 E 或點此）':'商店（靠近後按 E）';
}
function draw(){
  resizeCanvas();
  ctx.setTransform(canvas.width/VIEW_WIDTH,0,0,canvas.height/VIEW_HEIGHT,0,0);
  ctx.clearRect(0,0,VIEW_WIDTH,VIEW_HEIGHT);
  state.camera.zoom=document.fullscreenElement?.contains(document.body)?0.75:1;
  const viewWidth=VIEW_WIDTH/state.camera.zoom,viewHeight=VIEW_HEIGHT/state.camera.zoom;
  state.camera.x=Math.max(0,Math.min(WORLD_WIDTH-viewWidth,state.player.x-viewWidth/2));
  state.camera.y=Math.max(0,Math.min(WORLD_HEIGHT-viewHeight,state.player.y-viewHeight/2));
  ctx.save();ctx.scale(state.camera.zoom,state.camera.zoom);ctx.translate(-state.camera.x,-state.camera.y);
  ctx.drawImage(mapLayer,0,0);
  for(const effect of state.fireEffects)drawBossFire(effect);
  drawCastle();
  drawShop();
  for(const b of state.buildings)drawBuilding(b);
  for(const coin of state.coins)drawGoldCoin(coin);
  for(const a of state.arrows){
    if(arrowProjectileSprite.complete&&arrowProjectileSprite.naturalWidth){const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;ctx.save();ctx.translate(a.x,a.y);ctx.rotate(Math.atan2(a.vy,a.vx));ctx.drawImage(arrowProjectileSprite,-22,-7,44,14);ctx.restore();ctx.imageSmoothingEnabled=smoothing;}
    else{ctx.strokeStyle='#ead9a1';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(a.x-a.vx*.04,a.y-a.vy*.04);ctx.stroke();}
  }
  for(const effect of state.lightningEffects)drawMagicLightning(effect);
  if(state.phase==='night'){
    ctx.fillStyle='#0d172340';ctx.fillRect(0,0,WORLD_WIDTH,WORLD_HEIGHT);
  }
  for(const e of state.enemies)drawEnemy(e);
  drawPlayer();
  for(const explosion of state.explosions)drawExplosion(explosion);
  if(state.selectedBuild){const placement=getPlacement(state.selectedBuild,Math.floor(state.mouse.x/TILE),Math.floor(state.mouse.y/TILE));if(state.selectedBuild==='wall')drawWallTile(placement.gx,placement.gy,state.buildRotation,.65,state.wallShape);if(state.selectedBuild==='turret')drawTurret({gx:placement.gx,gy:placement.gy,rotation:state.buildRotation,attackAnimation:0,hp:100,maxHp:100},.55);if(state.selectedBuild==='spike')drawSpikeTrap({gx:placement.gx,gy:placement.gy,animTime:0},.55);ctx.strokeStyle='#e1eda5';ctx.lineWidth=2;for(const cell of placement.cells)ctx.strokeRect(cell.gx*TILE+3,cell.gy*TILE+3,TILE-6,TILE-6);}
  ctx.restore();
}
function drawCastle(){
  // Snap the 3x3 castle artwork to whole tile edges; keep the gameplay target center unchanged.
  const castleDrawX=Math.floor(center.x/TILE)*TILE-TILE+TILE*1.5;
  const castleDrawY=Math.floor(center.y/TILE)*TILE-TILE+TILE*1.5;
  const castleSprite=state.phase==='night'?castleNightSprite:castleDaySprite;
  if(castleSprite.complete&&castleSprite.naturalWidth){
    const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
    ctx.drawImage(castleSprite,castleDrawX-60,castleDrawY-60,120,120);
    ctx.imageSmoothingEnabled=smoothing;
  }else{
    ctx.fillStyle='#33442e';ctx.beginPath();ctx.arc(castleDrawX,castleDrawY,55,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#b9a47b';ctx.fillRect(castleDrawX-42,castleDrawY-38,84,76);
    ctx.fillStyle='#e3d1a5';ctx.fillRect(castleDrawX-50,castleDrawY-48,100,16);
    ctx.fillStyle='#786449';ctx.fillRect(castleDrawX-10,castleDrawY+8,20,30);
  }
  ctx.fillStyle='#fff';ctx.font='12px sans-serif';ctx.textAlign='center';ctx.fillText('城堡',castleDrawX,castleDrawY+78);
  if(state.castleHp<100)drawHpBar(castleDrawX,castleDrawY-68,96,state.castleHp,100);
}
function drawShop(){
  const merchant=merchantFrames[Math.floor(performance.now()/250)%merchantFrames.length];
  if(merchant.complete&&merchant.naturalWidth)ctx.drawImage(merchant,shop.x-24,shop.y-29,48,48);
  else{ctx.fillStyle='#8f7446';ctx.beginPath();ctx.arc(shop.x,shop.y-6,15,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle='#fff';ctx.font='10px sans-serif';ctx.textAlign='center';ctx.fillText('商店',shop.x,shop.y+27);
}
function drawGoldCoin(coin){
  const image=goldCoinFrames[Math.floor(performance.now()/110)%goldCoinFrames.length];
  if(image.complete&&image.naturalWidth){
    const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
    ctx.drawImage(image,coin.x-16,coin.y-16,32,32);ctx.imageSmoothingEnabled=smoothing;
  }else{ctx.fillStyle='#ffd65a';ctx.beginPath();ctx.arc(coin.x,coin.y,10,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle='#1b2116';ctx.beginPath();ctx.arc(coin.x+12,coin.y-12,8,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#fff2ad';ctx.font='bold 9px sans-serif';ctx.textAlign='center';ctx.fillText(String(coin.amount),coin.x+12,coin.y-9);
}
function drawExplosion(explosion){
  const frame=Math.min(EXPLOSION_FRAME_COUNT-1,Math.floor(explosion.elapsed/explosion.duration*EXPLOSION_FRAME_COUNT));
  const sprite=explosionFrames[frame],size=128;
  if(sprite.complete&&sprite.naturalWidth){const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;ctx.drawImage(sprite,explosion.x-size/2,explosion.y-size/2,size,size);ctx.imageSmoothingEnabled=smoothing;}
}
function updateExplosions(dt){for(const explosion of state.explosions)explosion.elapsed+=dt;state.explosions=state.explosions.filter(explosion=>explosion.elapsed<explosion.duration);}
function drawBossFire(effect){
  if(!bossFireSheet.complete||!bossFireSheet.naturalWidth)return;
  const frame=Math.min(BOSS_FIRE_FRAME_COUNT-1,Math.floor(effect.elapsed/BOSS_FIRE_DURATION*BOSS_FIRE_FRAME_COUNT));
  const width=46,height=64*width/BOSS_FIRE_FRAME_WIDTH,smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
  ctx.drawImage(bossFireSheet,frame*BOSS_FIRE_FRAME_WIDTH,0,BOSS_FIRE_FRAME_WIDTH,64,effect.x-width/2,effect.y+TILE/2-height,width,height);
  ctx.imageSmoothingEnabled=smoothing;
}
function updateBossFire(dt){for(const effect of state.fireEffects)effect.elapsed+=dt;state.fireEffects=state.fireEffects.filter(effect=>effect.elapsed<BOSS_FIRE_DURATION);}
function damageBossBreath(targetX,targetY,damage){
  window.GameAudio?.playEffect('fire');
  const targetGx=Math.floor(targetX/TILE),targetGy=Math.floor(targetY/TILE);
  for(let dx=-1;dx<=1;dx++){
    const gx=targetGx+dx;
    state.fireEffects.push({x:(gx+.5)*TILE,y:(targetGy+.5)*TILE,elapsed:0});
  }
  for(const building of state.buildings){
    if(building.type!=='spike'&&getBuildingCells(building).some(cell=>cell.gy===targetGy&&Math.abs(cell.gx-targetGx)<=1))building.hp-=damage;
  }
  state.buildings=state.buildings.filter(building=>building.hp>0);
  if([targetGx-1,targetGx,targetGx+1].some(gx=>isCastleTile(gx,targetGy)))damageCastle(damage);
}
function drawMagicLightning(effect){
  if(!magicLightningSprite.complete||!magicLightningSprite.naturalWidth)return;
  const frameWidth=magicLightningSprite.naturalWidth/MAGIC_LIGHTNING_FRAME_COUNT;
  const frame=Math.min(MAGIC_LIGHTNING_FRAME_COUNT-1,Math.floor(effect.elapsed/effect.duration*MAGIC_LIGHTNING_FRAME_COUNT));
  const width=120,height=320,groundOffset=220;
  const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
  ctx.drawImage(magicLightningSprite,frame*frameWidth,0,frameWidth,magicLightningSprite.naturalHeight,effect.x-width/2,effect.y-groundOffset,width,height);
  ctx.imageSmoothingEnabled=smoothing;
}
function updateMagicLightning(dt){for(const effect of state.lightningEffects)effect.elapsed+=dt;state.lightningEffects=state.lightningEffects.filter(effect=>effect.elapsed<effect.duration);}
function drawHpBar(x,y,width,hp,maxHp){ctx.fillStyle='#111';ctx.fillRect(x-width/2-1,y-1,width+2,7);ctx.fillStyle='#db766d';ctx.fillRect(x-width/2,y,width*Math.max(0,hp/maxHp),5);}
function getBuildingCells(building){
  if(building.type!=='bind')return[{gx:building.gx,gy:building.gy}];
  return building.orientation==='vertical'?[{gx:building.gx,gy:building.gy},{gx:building.gx,gy:building.gy+1}]:[{gx:building.gx,gy:building.gy},{gx:building.gx+1,gy:building.gy}];
}
function getPlacement(type,gx,gy,facing=state.facing,rotation=state.buildRotation){
  const orientation=type==='bind'?(rotation%2?'horizontal':'vertical'):null;
  if(type==='bind'&&orientation==='horizontal'&&facing==='left')gx--;
  if(type==='bind'&&orientation==='vertical'&&facing==='up')gy--;
  const building={type,gx,gy,orientation,rotation};
  return{...building,cells:getBuildingCells(building)};
}
function drawWallTile(gx,gy,rotation=0,alpha=1,shape='straight'){
  const sprite=shape==='corner'?wallCornerSprite:wallTileSprite;
  if(!sprite.complete||!sprite.naturalWidth)return;
  const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
  ctx.save();ctx.globalAlpha=alpha;ctx.translate((gx+.5)*TILE,(gy+.5)*TILE);ctx.rotate((rotation%4)*Math.PI/2);
  ctx.drawImage(sprite,-TILE/2,-TILE/2,TILE,TILE);ctx.restore();ctx.imageSmoothingEnabled=smoothing;
}
function drawTurret(b,alpha=1){
  const cx=(b.gx+.5)*TILE,cy=(b.gy+.5)*TILE;
  const facing=b.facing||['north','east','south','west'][((b.rotation||0)%4+4)%4];
  const angles={north:0,east:Math.PI/2,south:Math.PI,west:-Math.PI/2};
  if(facing.includes('-')){
    const elapsed=TURRET_DIAGONAL_ATTACK_DURATION-(b.attackAnimation||0);
    const frame=(b.attackAnimation||0)>0?Math.min(TURRET_DIAGONAL_FRAME_COUNT-1,Math.floor(elapsed/TURRET_DIAGONAL_ATTACK_DURATION*TURRET_DIAGONAL_FRAME_COUNT)):TURRET_DIAGONAL_FRAME_COUNT-1;
    const sprite=turretDiagonalFrames[frame];
    if(sprite.complete&&sprite.naturalWidth){
      const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
      ctx.save();ctx.globalAlpha=alpha;ctx.translate(cx,cy);
      if(facing==='south-east')ctx.scale(-1,1);
      else if(facing==='north-east')ctx.rotate(Math.PI);
      else if(facing==='north-west')ctx.scale(1,-1);
      ctx.drawImage(sprite,-TURRET_DRAW_SIZE/2,-TURRET_DRAW_SIZE/2,TURRET_DRAW_SIZE,TURRET_DRAW_SIZE);
      ctx.restore();ctx.imageSmoothingEnabled=smoothing;
    }
  }else if(turretAttackSheet.complete&&turretAttackSheet.naturalWidth){
    const frame=(b.attackAnimation||0)>0?(b.attackAnimation>TURRET_ATTACK_DURATION/2?0:1):2;
    const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
    ctx.save();ctx.globalAlpha=alpha;ctx.translate(cx,cy);ctx.rotate(angles[facing]||0);
    ctx.drawImage(turretAttackSheet,frame*TURRET_SPRITE_SIZE,0,TURRET_SPRITE_SIZE,TURRET_SPRITE_SIZE,-TURRET_DRAW_SIZE/2,-TURRET_DRAW_SIZE/2,TURRET_DRAW_SIZE,TURRET_DRAW_SIZE);
    ctx.restore();ctx.imageSmoothingEnabled=smoothing;
  }else{
    ctx.fillStyle='#48515f';ctx.fillRect(cx-15,cy-15,30,30);
  }
  if(alpha===1&&b.hp<b.maxHp)drawHpBar(cx,cy-TILE/2,30,b.hp,b.maxHp);
}
function drawBuilding(b){
  if(b.type==='wall'&&wallTileSprite.complete&&wallTileSprite.naturalWidth){
    drawWallTile(b.gx,b.gy,b.rotation||0,1,b.wallShape||'straight');
    if(b.hp<b.maxHp)drawHpBar(b.gx*TILE+TILE/2,b.gy*TILE+2,30,b.hp,b.maxHp);
    return;
  }
  if(b.type==='turret'){drawTurret(b);return;}
  if(b.type==='spike'){drawSpikeTrap(b);return;}
  if(b.type==='magic'&&magicTowerSprite.complete&&magicTowerSprite.naturalWidth){
    const x=b.gx*TILE,y=b.gy*TILE;
    const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
    ctx.drawImage(magicTowerSprite,x,y,TILE,TILE);
    ctx.imageSmoothingEnabled=smoothing;
    if(b.hp<b.maxHp)drawHpBar(x+TILE/2,y+2,30,b.hp,b.maxHp);
    return;
  }
  if(b.type==='bind'){
    if(bindTrapSprite.complete&&bindTrapSprite.naturalWidth){
      const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
      const trapWidth=TILE*2,trapHeight=trapWidth*32/119;
      if(b.orientation==='vertical'){
        ctx.save();ctx.translate((b.gx+.5)*TILE,(b.gy+1)*TILE);ctx.rotate(Math.PI/2);
        ctx.drawImage(bindTrapSprite,-trapWidth/2,-trapHeight/2,trapWidth,trapHeight);ctx.restore();
      }else ctx.drawImage(bindTrapSprite,b.gx*TILE,b.gy*TILE+(TILE-trapHeight)/2,trapWidth,trapHeight);
      ctx.imageSmoothingEnabled=smoothing;
    }else{ctx.fillStyle=BUILDINGS.bind.color;for(const cell of getBuildingCells(b))ctx.fillRect(cell.gx*TILE+3,cell.gy*TILE+3,TILE-6,TILE-6);}
    return;
  }
  const x=b.gx*TILE,y=b.gy*TILE;ctx.fillStyle=BUILDINGS[b.type].color;ctx.fillRect(x+5,y+5,30,30);
  ctx.strokeStyle='#f0e5c1';ctx.lineWidth=2;ctx.strokeRect(x+5,y+5,30,30);
  ctx.fillStyle='#fff';ctx.font='16px sans-serif';ctx.textAlign='center';
  ctx.fillText(({wall:'▦',turret:'⌂',bind:'⌁',magic:'✦',spike:'▲'})[b.type],x+20,y+26);
  if((b.type==='wall'||b.type==='turret'||b.type==='magic')&&b.hp<b.maxHp)drawHpBar(x+20,y,30,b.hp,b.maxHp);
}
function drawSpikeTrap(b,alpha=1){
  const x=b.gx*TILE,y=b.gy*TILE;
  if(spikeTrapSheet.complete&&spikeTrapSheet.naturalWidth){
    const frame=Math.floor((b.animTime||0)/.12)%SPIKE_FRAME_COUNT;
    const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
    ctx.save();ctx.globalAlpha=alpha;
    ctx.drawImage(spikeTrapSheet,frame*SPIKE_FRAME_SIZE,0,SPIKE_FRAME_SIZE,SPIKE_FRAME_SIZE,x,y,TILE,TILE);
    ctx.restore();ctx.imageSmoothingEnabled=smoothing;
  }else{ctx.fillStyle=BUILDINGS.spike.color;ctx.fillRect(x+5,y+5,TILE-10,TILE-10);}
}
function drawEnemy(e){
  if(e.boss){drawDragonBoss(e);return;}
  const frames=e.bomber?(bomberFrames[e.facing]||bomberFrames.south):e.elite?(eliteGoblinFrames[e.facing]||eliteGoblinFrames.south):(goblinFrames[e.facing]||goblinFrames.south);
  const attackSet=e.elite?eliteAttackFrames:goblinAttackFrames;
  const attacks=attackSet[e.facing]||attackSet.south;
  const sprite=e.attacking&&!e.bomber?attacks[e.attackFrame]:frames[e.moving?e.animFrame:0];
  const size=e.elite?64:e.bomber?54:48,top=e.y-size+10;
  if(sprite.complete&&sprite.naturalWidth)ctx.drawImage(sprite,e.x-size/2,top,size,size);
  else{ctx.fillStyle=e.boss?'#9d4d63':e.elite?'#7564b5':'#693e45';ctx.beginPath();ctx.arc(e.x,e.y-8,e.boss?19:11,0,Math.PI*2);ctx.fill();}
  const barY=top-7,barWidth=e.elite?50:e.bomber?42:34;
  ctx.fillStyle='#211919';ctx.fillRect(e.x-barWidth/2,barY,barWidth,4);
  ctx.fillStyle=e.elite?'#ffd35e':'#ec8072';ctx.fillRect(e.x-barWidth/2,barY,barWidth*Math.max(0,e.hp/e.maxHp),4);
  if(e.elite){ctx.fillStyle='#ffe18b';ctx.font='bold 11px sans-serif';ctx.textAlign='center';ctx.fillText('菁英',e.x,barY-4);}
  if(e.bomber){ctx.fillStyle='#ffcc65';ctx.beginPath();ctx.arc(e.x+size*.3,top+size*.25,7,0,Math.PI*2);ctx.fill();ctx.fillStyle='#35241b';ctx.font='10px sans-serif';ctx.textAlign='center';ctx.fillText('!',e.x+size*.3,top+size*.25+4);}
}
function drawDragonBoss(e){
  const frames=e.attacking?dragonAttackFrames:e.moving?dragonFlightFrames:dragonIdleFrames;
  const frame=e.attacking?e.attackFrame:e.moving?e.animFrame%DRAGON_FRAME_COUNT:Math.floor(performance.now()/200)%DRAGON_FRAME_COUNT;
  const sprite=frames[frame],size=128,hover=e.moving?Math.sin(performance.now()/100)*3:0;
  const top=e.y-size/2+hover;
  if(sprite.complete&&sprite.naturalWidth){const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;ctx.drawImage(sprite,e.x-size/2,top,size,size);ctx.imageSmoothingEnabled=smoothing;}
  const barY=top-12,barWidth=92;
  ctx.fillStyle='#211919';ctx.fillRect(e.x-barWidth/2,barY,barWidth,6);
  ctx.fillStyle='#ec5c67';ctx.fillRect(e.x-barWidth/2,barY,barWidth*Math.max(0,e.hp/e.maxHp),6);
  ctx.fillStyle='#fff';ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.fillText('噴火龍 BOSS',e.x,barY-5);
}
function drawPlayerWeaponFrame(sheet,frame){
  if(!sheet?.image?.complete||!sheet.image.naturalWidth)return false;
  const {image,frameWidth,frameHeight,width,height,top}=sheet,smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
  ctx.drawImage(image,frame*frameWidth,0,frameWidth,frameHeight,state.player.x-width/2,state.player.y-top,width,height);
  ctx.imageSmoothingEnabled=smoothing;
  return true;
}
function drawPlayer(){
  if(state.weapon==='bow'&&state.playerAttack){
    const sheet=bowAttackSheets[state.playerAttack.direction]||bowAttackSheets.east;
    const frame=Math.min(BOW_ATTACK_FRAME_COUNT-1,Math.floor(state.playerAttack.elapsed/state.playerAttack.duration*BOW_ATTACK_FRAME_COUNT));
    if(drawPlayerWeaponFrame(sheet,frame))return;
  }
  if(state.weapon==='axe'&&state.playerAttack){
    const sheet=meleeAttackSheets[state.playerAttack.direction]||meleeAttackSheets.south;
    const frame=Math.min(PLAYER_WEAPON_FRAME_COUNT-1,Math.floor(state.playerAttack.elapsed/PLAYER_MELEE_ATTACK_DURATION*PLAYER_WEAPON_FRAME_COUNT));
    if(drawPlayerWeaponFrame(sheet,frame))return;
  }
  if(!state.moving){
    let time=(state.idleTime*1000)%PLAYER_IDLE_CYCLE_DURATION,idleFrame=0;
    for(;idleFrame<PLAYER_IDLE_FRAME_DURATIONS.length-1&&time>=PLAYER_IDLE_FRAME_DURATIONS[idleFrame];idleFrame++)time-=PLAYER_IDLE_FRAME_DURATIONS[idleFrame];
    const sprite=playerIdleFrames[idleFrame];
    if(sprite.complete&&sprite.naturalWidth){
      const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
      ctx.drawImage(sprite,state.player.x-24,state.player.y-49,48,50);
      ctx.imageSmoothingEnabled=smoothing;
      return;
    }
  }
  if(state.moving&&state.facing==='down'){
    const sprite=playerSouthWalkFrames[state.walkFrame];
    if(sprite.complete&&sprite.naturalWidth){
      const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
      ctx.drawImage(sprite,state.player.x-24,state.player.y-49,48,50);
      ctx.imageSmoothingEnabled=smoothing;
      return;
    }
  }
  const sprite=state.moving?playerWalkFrames[state.walkFrame]:playerIdleSprite;
  if(sprite.complete&&sprite.naturalWidth){
    const frameWidth=sprite.naturalWidth/4;
    const directionIndex={down:0,left:1,right:2,up:3}[state.facing];
    ctx.drawImage(sprite,directionIndex*frameWidth,0,frameWidth,sprite.naturalHeight,state.player.x-24,state.player.y-49,48,50);
    return;
  }
  ctx.fillStyle='#324a85';ctx.beginPath();ctx.arc(state.player.x,state.player.y,12,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#f2d2ad';ctx.beginPath();ctx.arc(state.player.x,state.player.y-3,6,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#fff';ctx.font='14px sans-serif';ctx.textAlign='center';ctx.fillText(state.weapon==='axe'?'🗡️':state.weapon==='bow'?'🏹':state.weapon==='hammer'?'🔨':'',state.player.x+12,state.player.y+16);
}
function movePlayer(dt){
  let dx=0,dy=0;if(state.keys.has('w'))dy--;if(state.keys.has('s'))dy++;if(state.keys.has('a'))dx--;if(state.keys.has('d'))dx++;
  state.moving=dx!==0||dy!==0;
  if(state.moving){state.idleTime=0;state.facing=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down');state.walkTime+=dt;state.walkFrame=Math.floor(state.walkTime/.11)%playerWalkFrames.length;}
  else{state.idleTime+=dt;state.walkTime=0;state.walkFrame=0;}
  if(dx&&dy){dx*=Math.SQRT1_2;dy*=Math.SQRT1_2;}
  let nx=Math.max(12,Math.min(WORLD_WIDTH-12,state.player.x+dx*state.player.speed*dt));
  let ny=Math.max(12,Math.min(WORLD_HEIGHT-12,state.player.y+dy*state.player.speed*dt));
  const wall=state.buildings.find(b=>b.type==='wall'&&Math.floor(nx/TILE)===b.gx&&Math.floor(ny/TILE)===b.gy);
  if(!wall&&!isSolidMapTile(Math.floor(nx/TILE),Math.floor(ny/TILE))){state.player.x=nx;state.player.y=ny;}
}
function interactShop(){
  if(state.ended||shopDialog.open)return;
  if(Math.hypot(state.player.x-shop.x,state.player.y-shop.y)<58){state.keys.clear();shopDialog.showModal();return;}
  say('靠近商店後按 E 購買防禦設施。');
}
function dropGold(enemy,amount){
  const angle=Math.random()*Math.PI*2,spread=8+Math.random()*8;
  state.coins.push({x:enemy.x+Math.cos(angle)*spread,y:enemy.y+Math.sin(angle)*spread,amount});
}
function collectNearbyGold(){
  let collected=false;
  for(const coin of [...state.coins])if(Math.hypot(coin.x-state.player.x,coin.y-state.player.y)<28){
    state.coins=state.coins.filter(item=>item!==coin);state.gold+=coin.amount;
    collected=true;
    say(`撿到 ${coin.amount} 金幣！`);updateHud();
  }
  if(collected)window.GameAudio?.playEffect('pickup');
}
function buildAt(x,y){
  const type=state.selectedBuild;if(!type)return;
  const placement=getPlacement(type,Math.floor(x/TILE),Math.floor(y/TILE));
  const cells=placement.cells;
  const outOfRange=cells.some(cell=>{
    const cx=(cell.gx+.5)*TILE,cy=(cell.gy+.5)*TILE;
    const distance=Math.hypot(cx-center.x,cy-center.y);
    return isCastleTile(cell.gx,cell.gy)||distance>BUILD_RADIUS_MAX;
  });
  if(outOfRange){say('這個位置超出城堡附近的建造範圍。');return;}
  const occupied=cells.some(cell=>isSolidMapTile(cell.gx,cell.gy)||(cell.gx===shop.gx&&cell.gy===shop.gy)||
    state.buildings.some(building=>getBuildingCells(building).some(used=>used.gx===cell.gx&&used.gy===cell.gy)));
  if(occupied){say(type==='bind'?'綑綁陷阱需要兩個連續空格。':'這個位置已有障礙物或建築。');return;}
  if(cells.some(cell=>Math.floor(state.player.x/TILE)===cell.gx&&Math.floor(state.player.y/TILE)===cell.gy||Math.hypot((cell.gx+.5)*TILE-state.player.x,(cell.gy+.5)*TILE-state.player.y)<23)){
    say('不能把設施蓋在玩家所在的位置。');return;
  }
  const def=BUILDINGS[type];
  if(state.towerKits[type]<=0){say(`請先到商店購買${def.name}。`);return;}
  state.towerKits[type]--;
  state.buildings.push({type,gx:placement.gx,gy:placement.gy,orientation:placement.orientation,rotation:placement.rotation,wallShape:type==='wall'?state.wallShape:'straight',facing:['north','east','south','west'][placement.rotation%4],attackAnimation:0,hp:def.hp,maxHp:def.hp,cooldown:0,trampleCount:0});
  say(`已放置${def.name}。`);updateHud();
}
function beginNight(){
  if(state.ended||state.phase!=='day')return;
  state.phase='night';state.nightDuration=state.day===10?55:32;state.seconds=state.nightDuration;state.spawnClock=0;state.nightSpawned=0;state.nightQuota=getNightQuota(state.day);state.nightReward=10+(state.day-1)*5;
  window.GameAudio?.setScene(state.day===10?'boss':'night');
  $('advanceButton').disabled=true;$('advanceButton').textContent=state.day===10?'Boss 來襲！':'夜晚進行中';
  say(state.day===10?'噴火龍從上方飛來！':'敵人來襲，守住城堡！');updateHud();
  if(state.day===10)spawnEnemy(true);
}
function findEnemySpawn(edge){
  for(let i=0;i<100;i++){
    let gx,gy;
    if(edge===0){gx=1;gy=2+Math.floor(Math.random()*(ROWS-4));}
    else if(edge===1){gx=COLS-2;gy=2+Math.floor(Math.random()*(ROWS-4));}
    else if(edge===2){gx=2+Math.floor(Math.random()*(COLS-4));gy=1;}
    else{gx=2+Math.floor(Math.random()*(COLS-4));gy=ROWS-2;}
    if(!isSolidMapTile(gx,gy))return{x:gx*TILE+TILE/2,y:gy*TILE+TILE/2};
  }
  return{x:mapSpawn.x,y:mapSpawn.y};
}
function spawnEnemy(boss=false){
  let x,y;
  if(boss){x=state.player.x;y=Math.max(-80,state.camera.y-72);}
  else{const spawn=findEnemySpawn(Math.floor(Math.random()*4));x=spawn.x;y=spawn.y;}
  const bomber=!boss&&state.day>=3&&Math.random()<.24;
  const elite=!boss&&!bomber&&state.day>=5&&Math.random()<.18;
  const baseHp=24+state.day*4,baseDamage=5+Math.floor(state.day/3);
  const hp=boss?1000:elite?Math.round(baseHp*1.7):baseHp;
  const damage=boss?13:elite?Math.round(baseDamage*1.5):baseDamage;
  state.enemies.push({x,y,hp,maxHp:hp,boss,bomber,elite,speed:boss?70:bomber?42:30+state.day*2,damage,cooldown:0,slow:0,steppedSpikes:[],facing:'south',moving:false,walkTime:0,animFrame:0,attacking:false,attackTimer:0,attackFrame:0});
}
function inBlastTile(x1,y1,x2,y2){return Math.abs(Math.floor(x1/TILE)-Math.floor(x2/TILE))<=1&&Math.abs(Math.floor(y1/TILE)-Math.floor(y2/TILE))<=1;}
function explodeEnemy(enemy){
  if(!state.enemies.includes(enemy))return;
  window.GameAudio?.playEffect('explosion');
  state.enemiesDefeated++;
  const ex=enemy.x,ey=enemy.y;
  state.enemies=state.enemies.filter(e=>e!==enemy);
  state.explosions.push({x:ex,y:ey-18,elapsed:0,duration:.72});
  dropGold(enemy,5);say('炸彈敵人爆炸，掉落 5 金幣！周圍一格受到傷害。');
  if(inBlastTile(ex,ey,state.player.x,state.player.y)){
    state.playerHp-=25;
    if(state.playerHp<=0){state.playerHp=100;state.gold=Math.max(0,state.gold-10);state.player.x=castleSpawn.x;state.player.y=castleSpawn.y;say('爆炸擊倒了你！已在基地復活，扣除 10 金幣。');}
  }
  const gx=Math.floor(ex/TILE),gy=Math.floor(ey/TILE);
  if(Math.abs(gx-castleTile.x)<=2&&Math.abs(gy-castleTile.y)<=2)damageCastle(15);
  for(const b of [...state.buildings])if(b.type!=='spike'&&getBuildingCells(b).some(cell=>inBlastTile(ex,ey,(cell.gx+.5)*TILE,(cell.gy+.5)*TILE))){
    b.hp-=25;if(b.hp<=0)state.buildings=state.buildings.filter(item=>item!==b);
  }
}
function finishNight(){
  if(state.ended)return;
  state.phase='day';state.arrows=[];
  window.GameAudio?.setScene('day');
  const reward=state.nightReward;state.gold+=reward;
  state.day++;state.seconds=60;state.nightSpawned=0;state.nightQuota=getNightQuota(state.day);state.playerHp=100;
  $('advanceButton').disabled=false;$('advanceButton').textContent='開始夜晚';say(`撐過一晚，獲得 ${reward} 金幣！第 ${state.day} 天開始。`);updateHud();
}
function damageCastle(amount){if(state.ended)return;state.castleHp-=amount;if(state.castleHp<=0){state.castleHp=0;updateHud();endGame(true);}}
function faceEnemyToward(enemy,dx,dy){enemy.facing=Math.abs(dx)>Math.abs(dy)?(dx<0?'west':'east'):(dy<0?'north':'south');}
function faceTurretToward(turret,dx,dy){const sectors=['east','south-east','south','south-west','west','north-west','north','north-east'];const index=(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8;turret.facing=sectors[index];}
function formatElapsedTime(totalSeconds){const seconds=Math.floor(totalSeconds),minutes=Math.floor(seconds/60),hours=Math.floor(minutes/60);return hours?`${String(hours).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`:`${String(minutes).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;}
function endGame(lost){
  if(state.ended)return;
  state.ended=true;
  state.keys.clear();
  if(shopDialog.open)shopDialog.close();
  window.GameAudio?.setMoving(false);
  window.GameAudio?.setScene(null);
  window.GameAudio?.playEffect(lost?'defeat':'victory');
  $('resultBoard').className=`result-board ${lost?'result-defeat':'result-victory'}`;
  $('endEnemies').textContent=String(state.enemiesDefeated);
  $('endTime').textContent=formatElapsedTime(state.elapsedSeconds);
  resultDialog.showModal();
  if(!lost&&signedInPlayer){
    const status=$('victorySyncStatus');
    status.textContent='正在登錄通關紀錄…';
    gameCloud.saveVictory(signedInPlayer,{
      runId,difficulty:selectedDifficulty,seconds:Math.floor(state.elapsedSeconds),enemies:state.enemiesDefeated
    }).then(()=>{
      status.textContent='通關紀錄已登錄到 Google Sheet。';
    }).catch(()=>{
      status.textContent='通關紀錄尚未同步，回首頁後會再嘗試。';
    });
  }
}
function attack(){
  if(state.ended)return;
  if(!state.weapon){say('尚未裝備武器。');return;}
  if(state.weapon==='hammer'){say('槌子用來拆除設施，走近後點擊要拆除的設施。');return;}
  if(state.playerAttackCooldown>0)return;
  state.playerAttackCooldown=1;
  const range=state.weapon==='axe'?54:290,damage=state.weapon==='axe'?25:19;
  if(state.weapon==='bow'){
    window.GameAudio?.playEffect('bow');
    const dx=state.mouse.x-state.player.x,dy=state.mouse.y-state.player.y,d=Math.hypot(dx,dy)||1;
    state.arrows.push({x:state.player.x,y:state.player.y,vx:dx/d*430,vy:dy/d*430,damage,life:.7});
    state.playerAttack={direction:dx<0?'west':'east',elapsed:0,duration:BOW_ATTACK_DURATION};return;
  }
  const target=state.enemies.filter(e=>Math.hypot(e.x-state.player.x,e.y-state.player.y)<range).sort((a,b)=>Math.hypot(a.x-state.player.x,a.y-state.player.y)-Math.hypot(b.x-state.player.x,b.y-state.player.y))[0];
  if(state.weapon==='axe'){
    window.GameAudio?.playEffect('sword');
    const dx=target?target.x-state.player.x:0,dy=target?target.y-state.player.y:0;
    const direction=target?(Math.abs(dx)>Math.abs(dy)?(dx<0?'west':'east'):(dy<0?'north':'south')):({left:'west',right:'east',up:'north',down:'south'}[state.facing]||'south');
    state.playerAttack={direction,elapsed:0,duration:PLAYER_MELEE_ATTACK_DURATION};
  }
  if(target){target.hp-=damage;if(target.hp<=0)killEnemy(target);}else say(state.weapon==='axe'?'近戰武器距離不夠，靠近敵人再攻擊。':'附近沒有敵人可以攻擊。');
}
function killEnemy(enemy){
  if(!state.enemies.includes(enemy))return;
  if(enemy.bomber){explodeEnemy(enemy);return;}
  state.enemiesDefeated++;
  state.enemies=state.enemies.filter(e=>e!==enemy);
  if(enemy.boss){state.gold+=50+state.nightReward;say(`Boss 被擊敗，獲得 50 金幣與夜晚獎勵 ${state.nightReward} 金幣。`);updateHud();endGame(false);return;}
  const reward=enemy.elite?10:3;dropGold(enemy,reward);say(`${enemy.elite?'菁英哥布林':'怪物'}被擊敗，掉落 ${reward} 金幣。`);updateHud();
}
function damageMagicSplash(target){
  window.GameAudio?.playEffect('lightning');
  state.lightningEffects.push({x:target.x,y:target.y,elapsed:0,duration:.64});
  const targetCellX=Math.floor(target.x/TILE),targetCellY=Math.floor(target.y/TILE);
  const splash=state.enemies.filter(enemy=>{
    if(enemy===target)return false;
    const dx=Math.abs(Math.floor(enemy.x/TILE)-targetCellX),dy=Math.abs(Math.floor(enemy.y/TILE)-targetCellY);
    return dx<=1&&dy<=1&&(dx!==0||dy!==0);
  });
  target.hp-=16;
  for(const enemy of splash)enemy.hp-=8;
  for(const enemy of [target,...splash]){
    if(enemy.hp<=0)killEnemy(enemy);
    if(state.ended)break;
  }
}
function updateNight(dt,dayMode=false){
  if(!dayMode){
    state.spawnClock+=dt;
    const spawnInterval=state.nightDuration/(state.nightQuota+1);
    if(state.nightSpawned<state.nightQuota&&state.spawnClock>=spawnInterval){state.spawnClock-=spawnInterval;state.nightSpawned++;spawnEnemy();}
  }
  for(const b of state.buildings){
    if(state.ended)break;
    if(b.hp<=0)continue;
    if(b.type!=='turret'&&b.type!=='magic')continue;b.cooldown=Math.max(0,b.cooldown-dt);
    b.attackAnimation=Math.max(0,(b.attackAnimation||0)-dt);
    const range=b.type==='magic'?185:145;
    const tx=(b.gx+.5)*TILE,ty=(b.gy+.5)*TILE;
    const target=state.enemies.find(e=>Math.hypot(e.x-tx,e.y-ty)<range);
    if(target){if(b.type==='turret')faceTurretToward(b,target.x-tx,target.y-ty);else faceEnemyToward(b,target.x-tx,target.y-ty);if(b.cooldown<=0){if(b.type==='magic')damageMagicSplash(target);else{window.GameAudio?.playEffect('turret');target.hp-=11;if(target.hp<=0)killEnemy(target);}b.cooldown=b.type==='magic'?2:1;if(b.type==='turret')b.attackAnimation=b.facing.includes('-')?TURRET_DIAGONAL_ATTACK_DURATION:TURRET_ATTACK_DURATION;}}
  }
  if(state.ended)return;
  for(const e of [...state.enemies]){
    if(state.ended)break;
    e.cooldown-=dt;if(e.slow>0)e.slow-=dt;e.moving=false;
    if(e.attackTimer>0){e.attackTimer=Math.max(0,e.attackTimer-dt);e.attacking=e.attackTimer>0;e.attackFrame=Math.min(GOBLIN_ATTACK_FRAME_COUNT-1,Math.floor((.9-e.attackTimer)/.1));}
    else{e.attacking=false;e.attackFrame=0;}
    if(e.bomber&&(
      inBlastTile(e.x,e.y,state.player.x,state.player.y)||isCastleTile(Math.floor(e.x/TILE),Math.floor(e.y/TILE))||
      state.buildings.some(b=>b.type!=='spike'&&getBuildingCells(b).some(cell=>inBlastTile(e.x,e.y,(cell.gx+.5)*TILE,(cell.gy+.5)*TILE)))
    )){explodeEnemy(e);continue;}
    let targetB=e.boss?null:state.buildings.find(b=>b.type==='wall'&&Math.hypot(e.x-(b.gx+.5)*TILE,e.y-(b.gy+.5)*TILE)<21);
    if(dayMode){
      const targets=state.buildings.filter(b=>b.type==='wall'||b.type==='turret'||b.type==='magic');
      targets.sort((a,b)=>Math.hypot(e.x-(a.gx+.5)*TILE,e.y-(a.gy+.5)*TILE)-Math.hypot(e.x-(b.gx+.5)*TILE,e.y-(b.gy+.5)*TILE));
      if(targets.length)targetB=targets[0];
    }
    const targetX=targetB?(targetB.gx+.5)*TILE:center.x,targetY=targetB?(targetB.gy+.5)*TILE:center.y;
    const dx=targetX-e.x,dy=targetY-e.y,d=Math.hypot(dx,dy)||1;
    const nearBuilding=state.buildings.find(b=>b.type!=='spike'&&Math.hypot(e.x-(b.gx+.5)*TILE,e.y-(b.gy+.5)*TILE)<20);
    const nearCastle=!targetB&&Math.hypot(e.x-center.x,e.y-center.y)<54;
    if(nearBuilding||nearCastle){
      const attackX=nearBuilding?(nearBuilding.gx+.5)*TILE:center.x,attackY=nearBuilding?(nearBuilding.gy+.5)*TILE:center.y;
      faceEnemyToward(e,attackX-e.x,attackY-e.y);
      if(e.cooldown<=0){if(e.boss)damageBossBreath(attackX,attackY,e.damage);else if(nearBuilding){nearBuilding.hp-=e.damage;if(nearBuilding.hp<=0)state.buildings=state.buildings.filter(b=>b!==nearBuilding);}else damageCastle(e.damage);e.cooldown=1;e.attackTimer=.9;e.attackFrame=0;e.attacking=true;}
      continue;
    }
    const speed=e.speed*(e.slow>0?.45:1),stepX=dx/d*speed*dt,stepY=dy/d*speed*dt;
    let nextX=e.x+stepX,nextY=e.y+stepY;
    if(!e.boss&&isSolidMapTile(Math.floor(nextX/TILE),Math.floor(nextY/TILE))){
      const options=[{x:e.x+stepX,y:e.y},{x:e.x,y:e.y+stepY}].filter(p=>!isSolidMapTile(Math.floor(p.x/TILE),Math.floor(p.y/TILE)));
      options.sort((a,b)=>Math.hypot(targetX-a.x,targetY-a.y)-Math.hypot(targetX-b.x,targetY-b.y));
      if(options.length){nextX=options[0].x;nextY=options[0].y;}else{e.moving=false;continue;}
    }
    faceEnemyToward(e,nextX-e.x,nextY-e.y);e.moving=true;e.walkTime+=dt;const frameCount=e.boss?DRAGON_FRAME_COUNT:e.bomber?BOMBER_FRAME_COUNTS[e.facing]:GOBLIN_FRAME_COUNT;e.animFrame=Math.floor(e.walkTime/.1)%frameCount;e.x=nextX;e.y=nextY;
    if(e.bomber&&(
      inBlastTile(e.x,e.y,state.player.x,state.player.y)||isCastleTile(Math.floor(e.x/TILE),Math.floor(e.y/TILE))||
      state.buildings.some(b=>b.type!=='spike'&&getBuildingCells(b).some(cell=>inBlastTile(e.x,e.y,(cell.gx+.5)*TILE,(cell.gy+.5)*TILE)))
    )){explodeEnemy(e);continue;}
    for(const b of [...state.buildings])if(getBuildingCells(b).some(cell=>Math.floor(e.x/TILE)===cell.gx&&Math.floor(e.y/TILE)===cell.gy)){
      if(b.type==='spike'){
        e.slow=Math.max(e.slow,1.7);
        if(!e.steppedSpikes.includes(b)){
          e.steppedSpikes.push(b);b.trampleCount=(b.trampleCount||0)+1;
          if(b.trampleCount>=10)state.buildings=state.buildings.filter(item=>item!==b);
        }
      }else if(b.type==='bind'&&e.cooldown<=0){e.slow=1.7;e.cooldown=1.1;}
    }
    if(!state.enemies.includes(e))continue;
    if(Math.hypot(e.x-state.player.x,e.y-state.player.y)<22&&e.cooldown<=0){faceEnemyToward(e,state.player.x-e.x,state.player.y-e.y);state.playerHp-=e.damage;e.cooldown=1;e.attackTimer=.9;e.attackFrame=0;e.attacking=true;if(state.playerHp<=0){state.playerHp=0;state.gold=Math.max(0,state.gold-10);state.playerHp=100;state.player.x=castleSpawn.x;state.player.y=castleSpawn.y;say('你倒下了！已在基地復活，扣除 10 金幣。');}}
  }
  if(state.ended)return;
  if(dayMode)return;
  state.seconds-=dt;
  if(state.seconds<=0){
    if(state.day===10){say('Boss 還沒被擊敗，繼續戰鬥！');state.seconds=30;}
    else finishNight();
  }
}
function updateArrows(dt){
  for(const a of [...state.arrows]){
    a.x+=a.vx*dt;a.y+=a.vy*dt;a.life-=dt;
    const hit=state.enemies.find(e=>Math.hypot(a.x-e.x,a.y-e.y)<(e.boss?21:e.bomber?16:15));
    if(hit){hit.hp-=a.damage;state.arrows=state.arrows.filter(v=>v!==a);if(hit.hp<=0)killEnemy(hit);}
    else if(a.life<=0||a.x<0||a.x>WORLD_WIDTH||a.y<0||a.y>WORLD_HEIGHT)state.arrows=state.arrows.filter(v=>v!==a);
    if(state.ended)return;
  }
}
function frame(time){
  const dt=Math.min(.04,(time-(state.lastTime||time))/1000);state.lastTime=time;
  if(slotDialog.isOpen()){requestAnimationFrame(frame);return;}
  if(!state.ended)state.elapsedSeconds+=dt;
  state.playerAttackCooldown=Math.max(0,state.playerAttackCooldown-dt);
  if(state.playerAttack){state.playerAttack.elapsed+=dt;if(state.playerAttack.elapsed>=state.playerAttack.duration)state.playerAttack=null;}
  for(const b of state.buildings)if(b.type==='spike')b.animTime=(b.animTime||0)+dt;
  if(!state.ended){
    movePlayer(dt);
    window.GameAudio?.setMoving(state.moving);
    collectNearbyGold();
    if(state.phase==='day'){
      for(const e of [...state.enemies]){e.hp-=2*dt;if(e.hp<=0)killEnemy(e);if(state.ended)break;}
      if(!state.ended)updateNight(dt,true);
      state.seconds-=dt;if(state.seconds<=0)beginNight();
    }else updateNight(dt);
    if(!state.ended)updateArrows(dt);
  }
  updateExplosions(dt);
  updateMagicLightning(dt);
  updateBossFire(dt);
  updateHud();draw();requestAnimationFrame(frame);
}
function pointerPosition(ev){const r=canvas.getBoundingClientRect(),zoom=state.camera.zoom||1;return{x:(ev.clientX-r.left)*VIEW_WIDTH/r.width/zoom+state.camera.x,y:(ev.clientY-r.top)*VIEW_HEIGHT/r.height/zoom+state.camera.y};}
canvas.addEventListener('mousemove',e=>state.mouse=pointerPosition(e));
function dismantleAt(x,y){
  const gx=Math.floor(x/TILE),gy=Math.floor(y/TILE),index=state.buildings.findIndex(b=>getBuildingCells(b).some(cell=>cell.gx===gx&&cell.gy===gy));
  if(index<0){say('請點擊要拆除的防禦設施。');return;}
  const building=state.buildings[index],distance=Math.hypot((gx+.5)*TILE-state.player.x,(gy+.5)*TILE-state.player.y);
  if(distance>70){say('靠近防禦設施後才能用槌子拆除。');return;}
  window.GameAudio?.playEffect('hammer');
  state.buildings.splice(index,1);
  state.towerKits[building.type]++;
  state.towerReturnCounts[building.type]++;
  say(`已拆除${BUILDINGS[building.type].name}，設施已退回庫存。`);updateHud();
}
canvas.addEventListener('click',e=>{if(state.ended||shopDialog.open)return;const p=pointerPosition(e);state.mouse=p;if(state.selectedBuild){buildAt(p.x,p.y);return;}if(state.weapon==='hammer'){dismantleAt(p.x,p.y);return;}if(state.enemies.length)attack();});
const BUILD_HOTKEYS={1:'wall',2:'turret',3:'bind',4:'magic',5:'spike'};
function selectBuild(type){
  state.selectedBuild=type;
  state.buildRotation=({up:0,right:1,down:2,left:3})[state.facing]||0;
  document.querySelectorAll('.build-option').forEach(el=>el.classList.toggle('selected',el.dataset.build===type));
  const name=BUILDINGS[type].name;
  say(state.towerKits[type]>0?`已選擇${name}，點擊城堡附近的空格放置。`:`已選擇${name}，請先到商店購買。`);
}
function cancelBuild(){
  state.selectedBuild=null;
  document.querySelectorAll('.build-option.selected').forEach(el=>el.classList.remove('selected'));
}
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&resultDialog.open){
    e.preventDefault();
    return;
  }
  if(state.ended||shopDialog.open||slotDialog.isOpen()||e.ctrlKey||e.altKey||e.metaKey)return;
  const key=e.key.toLowerCase();
  if((key===' '||key==='enter')&&e.target instanceof HTMLElement&&e.target.closest('button, a[href]'))return;
  if(['w','a','s','d',' '].includes(key))e.preventDefault();
  state.keys.add(key);
  if(key==='e'&&!e.repeat){window.GameAudio?.playEffect('button');interactShop();}
  if(key==='q'){cancelBuild();say('已取消建造。');}
  if(key==='r'&&state.selectedBuild&&!e.repeat){e.preventDefault();state.buildRotation=(state.buildRotation+1)%4;say(state.selectedBuild==='bind'?`綑綁陷阱方向：${state.buildRotation%2?'橫向':'直向'}。`: '已旋轉設施預覽 90 度。');}
  if(key==='t'&&state.selectedBuild==='wall'&&!e.repeat){e.preventDefault();state.wallShape=state.wallShape==='corner'?'straight':'corner';say(state.wallShape==='corner'?'已切換為彎牆；按 R 可旋轉方向。':'已切換為直牆。');}
  if(BUILD_HOTKEYS[key])selectBuild(BUILD_HOTKEYS[key]);
  if(key==='z'&&!e.repeat)toggleWeapon('axe');
  if(key==='x'&&!e.repeat)toggleWeapon('bow');
  if(key==='c'&&!e.repeat)toggleWeapon('hammer');
  if(key===' '&&state.enemies.length)attack();
});
window.addEventListener('keyup',e=>state.keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>{
  state.keys.clear();
  window.GameAudio?.setMoving(false);
});
resultDialog.addEventListener('cancel',event=>event.preventDefault());
function toggleWeapon(name){
  state.weapon=state.weapon===name?null:name;
  state.playerAttack=null;
  if(state.weapon)cancelBuild();
  document.querySelectorAll('.weapon').forEach(b=>b.classList.toggle('active',b.dataset.weapon===state.weapon));
  say(!state.weapon?'已卸下武器。':name==='axe'?'已裝備近戰武器。':name==='bow'?'已裝備弓箭，點擊敵人方向射擊。':'已裝備槌子，靠近設施後點擊即可拆除並退回庫存。');
}
document.querySelectorAll('.weapon').forEach(b=>b.addEventListener('click',()=>toggleWeapon(b.dataset.weapon)));
document.querySelectorAll('.build-option').forEach(b=>b.addEventListener('click',()=>selectBuild(b.dataset.build)));
document.getElementById('cancelBuild').addEventListener('click',()=>{cancelBuild();say('已取消建造。');});
document.getElementById('advanceButton').addEventListener('click',beginNight);
document.getElementById('repairButton').addEventListener('click',()=>{if(state.castleHp>=100){say('城堡目前不需要修復。');return;}if(state.gold<15){say('修復需要 15 金幣。');return;}state.gold-=15;state.castleHp=Math.min(100,state.castleHp+35);say('花費 15 金幣，城堡修復了 35 點生命值。');updateHud();});
document.getElementById('shopButton').addEventListener('click',interactShop);
function purchaseBuilding(type){
  const def=BUILDINGS[type];
  if(state.gold<def.goldPrice){say(`金幣不足；購買${def.name}需要 ${def.goldPrice} 金幣。`);return;}
  state.gold-=def.goldPrice;state.towerKits[type]++;state.towerPurchaseCounts[type]++;say(`已購買${def.name}，可繼續購買或關閉商店後放置。`);updateHud();
}
document.querySelectorAll('#shopDialog [data-buy]').forEach(button=>button.addEventListener('click',()=>purchaseBuilding(button.dataset.buy)));
const fullscreenButton=document.getElementById('fullscreenButton');
function syncFullscreenButton(){const active=Boolean(document.fullscreenElement);fullscreenButton.textContent=active?'退出全螢幕':'全螢幕';fullscreenButton.setAttribute('aria-pressed',String(active));}
fullscreenButton.addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.body.requestFullscreen();}catch{say('瀏覽器目前無法切換全螢幕，請使用 F11。');}});
document.addEventListener('fullscreenchange',syncFullscreenButton);
document.addEventListener('fullscreenchange',resizeCanvas);
const LOCAL_SAVE_KEY='castle-guard-save-explore';
const CLOUD_ID_KEY='castle-guard-cloud-id';
function snapshot(){
  const {day,phase,seconds,gold,castleHp,playerHp,buildings,towerKits,towerPurchaseCounts,towerReturnCounts,
    coins,player,enemies,arrows,nightSpawned,nightQuota,spawnClock,elapsedSeconds,enemiesDefeated,playerAttackCooldown}=state;
  return {
    version:2,runId,difficulty:selectedDifficulty,day,phase,seconds,gold,castleHp,playerHp,buildings,towerKits,towerPurchaseCounts,towerReturnCounts,
    coins,player,arrows,nightSpawned,nightQuota,spawnClock,elapsedSeconds,enemiesDefeated,playerAttackCooldown,
    enemies:enemies.map(({steppedSpikes,...enemy})=>({
      ...enemy,spikeIndices:steppedSpikes.map(spike=>buildings.indexOf(spike)).filter(index=>index>=0)
    }))
  };
}
function restore(data){
  if(!data||!Number.isInteger(data.day)||data.day<1||data.day>10)return false;
  state.day=data.day;
  if(typeof data.runId==='string'&&/^[0-9a-f]{32}$/.test(data.runId))runId=data.runId;
  if(Object.hasOwn(difficultyMultipliers,data.difficulty))selectedDifficulty=data.difficulty;
  for(const key of ['gold','castleHp','playerHp','elapsedSeconds','enemiesDefeated','playerAttackCooldown']){
    if(Number.isFinite(data[key])&&data[key]>=0)state[key]=data[key];
  }
  state.castleHp=Math.max(1,Math.min(100,state.castleHp));
  state.playerHp=Math.max(1,Math.min(100,state.playerHp));
  for(const counter of ['towerKits','towerPurchaseCounts','towerReturnCounts']){
    for(const type of Object.keys(BUILDINGS)){
      const count=data[counter]?.[type];
      if(Number.isSafeInteger(count)&&count>=0)state[counter][type]=count;
    }
  }
  const buildings=(Array.isArray(data.buildings)?data.buildings:[]).map(b=>{
    if(!b||!Object.hasOwn(BUILDINGS,b.type)||!Number.isInteger(b.gx)||!Number.isInteger(b.gy)||
      getBuildingCells(b).some(cell=>isSolidMapTile(cell.gx,cell.gy))||!Number.isFinite(b.hp)||b.hp<=0)return null;
    return {...b,maxHp:BUILDINGS[b.type].hp,cooldown:Number.isFinite(b.cooldown)?b.cooldown:0};
  });
  state.buildings=buildings.filter(Boolean);
  state.coins=(Array.isArray(data.coins)?data.coins:[]).filter(c=>
    c&&Number.isFinite(c.x)&&Number.isFinite(c.y)&&Number.isSafeInteger(c.amount)&&c.amount>0);
  state.phase='day';
  state.seconds=60;
  state.nightQuota=getNightQuota(state.day);
  if(data.version===2){
    if(Number.isFinite(data.seconds)&&data.seconds>=0)state.seconds=data.seconds;
    if(Number.isFinite(data.player?.x)&&Number.isFinite(data.player?.y)&&
      !isSolidMapTile(Math.floor(data.player.x/TILE),Math.floor(data.player.y/TILE))){
      state.player.x=data.player.x;
      state.player.y=data.player.y;
    }
    state.enemies=(Array.isArray(data.enemies)?data.enemies:[]).filter(e=>
      e&&['x','y','hp','maxHp','speed','damage','cooldown','slow','walkTime','animFrame','attackTimer','attackFrame']
        .every(key=>Number.isFinite(e[key]))&&e.hp>0&&e.maxHp>0&&Object.hasOwn(BOMBER_FRAME_COUNTS,e.facing)
    ).map(({spikeIndices,...enemy})=>({
      ...enemy,steppedSpikes:(Array.isArray(spikeIndices)?spikeIndices:[])
        .map(index=>buildings[index]).filter(building=>building?.type==='spike')
    }));
    state.arrows=(Array.isArray(data.arrows)?data.arrows:[]).filter(a=>
      a&&['x','y','vx','vy','damage','life'].every(key=>Number.isFinite(a[key])));
    if(data.phase==='night'&&(state.day<10||state.enemies.some(enemy=>enemy.boss))){
      state.phase='night';
      state.nightDuration=state.day===10?55:32;
      state.nightReward=10+(state.day-1)*5;
      if(Number.isInteger(data.nightQuota)&&data.nightQuota>=5+state.day&&data.nightQuota<=(5+state.day)*4)state.nightQuota=data.nightQuota;
      if(Number.isInteger(data.nightSpawned)&&data.nightSpawned>=0)state.nightSpawned=Math.min(state.nightQuota,data.nightSpawned);
      if(Number.isFinite(data.spawnClock)&&data.spawnClock>=0)state.spawnClock=data.spawnClock;
      $('advanceButton').disabled=true;
      $('advanceButton').textContent=state.day===10?'Boss 來襲！':'夜晚進行中';
      window.GameAudio?.setScene(state.day===10?'boss':'night');
    }
  }
  updateHud();
  say('已載入存檔。');
  return true;
}
function cloudSaveId(){
  let id=localStorage.getItem(CLOUD_ID_KEY);
  if(!id){
    id=gameCloud.randomHex(16);
    localStorage.setItem(CLOUD_ID_KEY,id);
  }
  return id;
}
let cloudQueue=Promise.resolve();
let accountLoadFailed=false;
function queueCloudRequest(action,data){
  const identity=signedInPlayer?{account:signedInPlayer,slot:activeSaveSlot}:null;
  const request=cloudQueue.then(()=>{
    return gameCloud.request(action,identity||{id:cloudSaveId()},data);
  });
  cloudQueue=request.catch(()=>{});
  return request;
}
async function saveGame(){
  if(state.ended)return;
  if(signedInPlayer){
    if(accountLoadFailed){say('請重新進入遊戲，確認帳號存檔載入成功後再儲存。');return;}
    openGameSlots('save');
    return;
  }
  const data=JSON.stringify(snapshot());
  try{localStorage.setItem(LOCAL_SAVE_KEY,data);}
  catch{say('無法儲存：瀏覽器的本機儲存空間不可用。');return;}
  if(!gameCloud.configured){say('已儲存到這台電腦。');return;}
  try{await queueCloudRequest('save',JSON.parse(data));say('已儲存到本機和 Google Sheet。');}
  catch{say('已儲存到本機；Google Sheet 同步未獲確認。');}
}
function openGameSlots(mode){
  state.keys.clear();
  window.GameAudio?.setMoving(false);
  slotDialog.open({
    mode,account:signedInPlayer,gameUrl:location.href,activeSlot:activeSaveSlot,
    async save(slot){
      const action=slot.occupied?'update':'create';
      await gameCloud.requestSlot(action,signedInPlayer,slot.slot,snapshot(),slot.savedAt);
      activeSaveSlot=slot.slot;
      const url=new URL(location.href);
      url.searchParams.set('slot',activeSaveSlot);
      url.searchParams.delete('retry');
      history.replaceState(null,'',url.href);
      say(`已將本局進度儲存到存檔 ${activeSaveSlot}。`);
    }
  });
}
$('saveButton').addEventListener('click',saveGame);
$('deleteSaveButton').addEventListener('click',async()=>{
  if(signedInPlayer){
    openGameSlots('manage');
    return;
  }
  try{localStorage.removeItem(LOCAL_SAVE_KEY);}
  catch{say('無法刪除本機存檔。');return;}
  if(!gameCloud.configured){say('本機存檔已刪除。');return;}
  try{await queueCloudRequest('delete');say('本機和 Google Sheet 的存檔已刪除。');}
  catch{say('已刪除本機存檔；Google Sheet 的刪除未獲確認。');}
});
async function loadGame(){
  if(new URLSearchParams(location.search).has('retry'))return;
  if(!signedInPlayer){
    let saved,cloudId;
    try{saved=localStorage.getItem(LOCAL_SAVE_KEY);cloudId=localStorage.getItem(CLOUD_ID_KEY);}
    catch{say('瀏覽器的本機儲存空間不可用。');return;}
    if(saved){
      try{if(restore(JSON.parse(saved)))return;}catch{}
      say('本機存檔格式無法讀取。');
    }
    if(!gameCloud.configured||!cloudId)return;
  }
  document.body.inert=true;
  say('正在讀取 Google Sheet 存檔…');
  try{
    const data=await queueCloudRequest('read');
    if(data&&!restore(data))throw new Error('Invalid save data');
    if(signedInPlayer)say(data?`已讀取存檔 ${activeSaveSlot}。`:`存檔 ${activeSaveSlot} 是空的，本局從第 1 天開始。`);
    else if(!data)say('Google Sheet 沒有可用的存檔。');
  }
  catch{
    accountLoadFailed=Boolean(signedInPlayer);
    say(accountLoadFailed?'帳號存檔讀取失敗。請重新進入遊戲後再試。':'Google Sheet 存檔讀取失敗；可繼續新遊戲。');
  }
  finally{document.body.inert=false;}
}
$('retryButton').addEventListener('click',()=>{
  const params=new URLSearchParams({retry:'1',difficulty:selectedDifficulty});
  if(signedInPlayer)params.set('slot',activeSaveSlot);
  window.location.href=`${location.pathname}?${params}`;
});
const playerAccountLabel=$('playerAccountLabel');
playerAccountLabel.textContent=signedInPlayer?signedInPlayer.name:'訪客';
playerAccountLabel.title=playerAccountLabel.textContent;
if(signedInPlayer)$('deleteSaveButton').textContent='讀取／刪除存檔';
void gameCloud.retryVictories(signedInPlayer);
updateHud();
loadGame().finally(()=>requestAnimationFrame(frame));
