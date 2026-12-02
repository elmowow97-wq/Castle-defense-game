/* 城堡守衛戰第一版。即時遊戲在瀏覽器執行；部署後可把存檔同步至 Apps Script。 */
const SCRIPT_URL = ''; // 部署 Apps Script 網頁應用程式後，將網址貼在這裡。
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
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
const playerIdleSprite = new Image();
playerIdleSprite.src = 'assets/player-idle.png';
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
const castleSprite=new Image();
castleSprite.src='assets/castle-fortress.png';
const DRAGON_FRAME_COUNT=9;
const dragonFlightFrames=Array.from({length:DRAGON_FRAME_COUNT},(_,i)=>{
  const image=new Image();image.src=`assets/dragon-boss/idle-${i}.png`;return image;
});
const dragonAttackFrames=Array.from({length:DRAGON_FRAME_COUNT},(_,i)=>{
  const image=new Image();image.src=`assets/dragon-boss/flight-${i}.png`;return image;
});
const dragonIdleFrames=dragonFlightFrames;
const goldCoinFrames=['south','south-east','east','north-east','north','north-west','west','south-west'].map(direction=>{
  const image=new Image();image.src=`assets/gold-coin/${direction}.png`;return image;
});
const EXPLOSION_FRAME_COUNT=8;
const explosionFrames=Array.from({length:EXPLOSION_FRAME_COUNT},(_,i)=>{
  const image=new Image();image.src=`assets/explosion/boom-${i}.png`;return image;
});
const bindTrapSprite=new Image();
bindTrapSprite.src='assets/defenses/bind-trap.png';
const TURRET_SPRITE_SIZE=128,TURRET_DRAW_SIZE=72,TURRET_ATTACK_DURATION=.24;
const turretAttackSheet=new Image();
turretAttackSheet.src='assets/turret-demo/turret-attack-sheet.png';
const wallTileSprite=new Image();
wallTileSprite.src='assets/defenses/wall-tile-exx.png';
const TILE = 40, COLS = 54, ROWS = 34;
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
  castleHp:100, playerHp:100, player:{x:castleSpawn.x,y:castleSpawn.y,speed:190}, facing:'down', moving:false, walkTime:0, walkFrame:0, weapon:'axe',
  buildings:[], enemies:[], arrows:[], coins:[], explosions:[], selectedBuild:null,buildRotation:0,
  towerKits:{wall:0,turret:0,bind:0,magic:0,spike:0},
  spawnClock:0, nightSpawned:0, nightQuota:6, nightDuration:32, nightReward:10, attackClock:0, ended:false, bossSpawned:false, lastTime:0,
  keys:new Set(), mouse:{x:720,y:460}, camera:{x:0,y:0,zoom:1}, saveId:'solo-save-explore'
};
const shop={gx:Math.floor(center.x/TILE)+1,gy:Math.floor(center.y/TILE)+1,x:(Math.floor(center.x/TILE)+1)*TILE+TILE/2,y:(Math.floor(center.y/TILE)+1)*TILE+TILE/2};
const $=id=>document.getElementById(id);
function say(message){$('message').textContent=message;}
function setHealth(id,value,max){$(id).style.width=`${Math.max(0,value/max*100)}%`;}
function updateHud(){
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
  drawCastle();
  drawShop();
  for(const b of state.buildings)drawBuilding(b);
  for(const coin of state.coins)drawGoldCoin(coin);
  for(const a of state.arrows){ctx.strokeStyle='#ead9a1';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(a.x-a.vx*.04,a.y-a.vy*.04);ctx.stroke();}
  for(const e of state.enemies)drawEnemy(e);
  drawPlayer();
  if(state.phase==='night'){
    ctx.fillStyle='#0d172340';ctx.fillRect(0,0,WORLD_WIDTH,WORLD_HEIGHT);
    for(const e of state.enemies)drawEnemy(e);
    drawPlayer();
  }
  for(const explosion of state.explosions)drawExplosion(explosion);
  if(state.selectedBuild){const placement=getPlacement(state.selectedBuild,Math.floor(state.mouse.x/TILE),Math.floor(state.mouse.y/TILE));if(state.selectedBuild==='wall')drawWallTile(placement.gx,placement.gy,state.buildRotation,.65);if(state.selectedBuild==='turret')drawTurret({gx:placement.gx,gy:placement.gy,rotation:state.buildRotation,attackAnimation:0,hp:100,maxHp:100},.55);ctx.strokeStyle='#e1eda5';ctx.lineWidth=2;for(const cell of placement.cells)ctx.strokeRect(cell.gx*TILE+3,cell.gy*TILE+3,TILE-6,TILE-6);}
  ctx.restore();
}
function drawCastle(){
  // Snap the 3x3 castle artwork to whole tile edges; keep the gameplay target center unchanged.
  const castleDrawX=Math.floor(center.x/TILE)*TILE-TILE+TILE*1.5;
  const castleDrawY=Math.floor(center.y/TILE)*TILE-TILE+TILE*1.5;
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
function drawWallTile(gx,gy,rotation=0,alpha=1){
  if(!wallTileSprite.complete||!wallTileSprite.naturalWidth)return;
  const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;
  ctx.save();ctx.globalAlpha=alpha;ctx.translate((gx+.5)*TILE,(gy+.5)*TILE);ctx.rotate((rotation%4)*Math.PI/2);
  ctx.drawImage(wallTileSprite,-TILE/2,-TILE/2,TILE,TILE);ctx.restore();ctx.imageSmoothingEnabled=smoothing;
}
function drawTurret(b,alpha=1){
  const cx=(b.gx+.5)*TILE,cy=(b.gy+.5)*TILE;
  const facing=b.facing||['north','east','south','west'][((b.rotation||0)%4+4)%4];
  const angles={north:0,east:Math.PI/2,south:Math.PI,west:-Math.PI/2};
  if(turretAttackSheet.complete&&turretAttackSheet.naturalWidth){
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
    drawWallTile(b.gx,b.gy,b.rotation||0);
    if(b.hp<b.maxHp)drawHpBar(b.gx*TILE+TILE/2,b.gy*TILE+2,30,b.hp,b.maxHp);
    return;
  }
  if(b.type==='turret'){drawTurret(b);return;}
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
function drawPlayer(){
  const sprite=state.moving?playerWalkFrames[state.walkFrame]:playerIdleSprite;
  if(sprite.complete&&sprite.naturalWidth){
    const frameWidth=sprite.naturalWidth/4;
    const directionIndex={down:0,left:1,right:2,up:3}[state.facing];
    ctx.drawImage(sprite,directionIndex*frameWidth,0,frameWidth,sprite.naturalHeight,state.player.x-24,state.player.y-49,48,50);
    return;
  }
  ctx.fillStyle='#324a85';ctx.beginPath();ctx.arc(state.player.x,state.player.y,12,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#f2d2ad';ctx.beginPath();ctx.arc(state.player.x,state.player.y-3,6,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#fff';ctx.font='14px sans-serif';ctx.textAlign='center';ctx.fillText(state.weapon==='axe'?'🪓':state.weapon==='bow'?'🏹':'🔨',state.player.x+12,state.player.y+16);
}
function movePlayer(dt){
  let dx=0,dy=0;if(state.keys.has('w'))dy--;if(state.keys.has('s'))dy++;if(state.keys.has('a'))dx--;if(state.keys.has('d'))dx++;
  state.moving=dx!==0||dy!==0;
  if(state.moving){state.facing=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down');state.walkTime+=dt;state.walkFrame=Math.floor(state.walkTime/.11)%playerWalkFrames.length;}
  else{state.walkTime=0;state.walkFrame=0;}
  if(dx&&dy){dx*=Math.SQRT1_2;dy*=Math.SQRT1_2;}
  let nx=Math.max(12,Math.min(WORLD_WIDTH-12,state.player.x+dx*state.player.speed*dt));
  let ny=Math.max(12,Math.min(WORLD_HEIGHT-12,state.player.y+dy*state.player.speed*dt));
  const wall=state.buildings.find(b=>b.type==='wall'&&Math.floor(nx/TILE)===b.gx&&Math.floor(ny/TILE)===b.gy);
  if(!wall&&!isSolidMapTile(Math.floor(nx/TILE),Math.floor(ny/TILE))){state.player.x=nx;state.player.y=ny;}
}
function interactShop(){
  if(Math.hypot(state.player.x-shop.x,state.player.y-shop.y)<58){$('shopDialog').showModal();return;}
  say('靠近商店後按 E 購買防禦設施。');
}
function dropGold(enemy,amount){
  const angle=Math.random()*Math.PI*2,spread=8+Math.random()*8;
  state.coins.push({x:enemy.x+Math.cos(angle)*spread,y:enemy.y+Math.sin(angle)*spread,amount});
}
function collectNearbyGold(){
  for(const coin of [...state.coins])if(Math.hypot(coin.x-state.player.x,coin.y-state.player.y)<28){
    state.coins=state.coins.filter(item=>item!==coin);state.gold+=coin.amount;
    say(`撿到 ${coin.amount} 金幣！`);updateHud();
  }
}
function buildAt(x,y){
  const type=state.selectedBuild;if(!type)return;
  const placement=getPlacement(type,Math.floor(x/TILE),Math.floor(y/TILE));
  const cells=placement.cells;
  const invalid=cells.some(cell=>{
    const cx=(cell.gx+.5)*TILE,cy=(cell.gy+.5)*TILE;
    return isSolidMapTile(cell.gx,cell.gy)||(cell.gx===shop.gx&&cell.gy===shop.gy)||
      state.buildings.some(building=>getBuildingCells(building).some(used=>used.gx===cell.gx&&used.gy===cell.gy))||
      Math.hypot(cx-center.x,cy-center.y)<62||Math.hypot(cx-center.x,cy-center.y)>165;
  });
  if(invalid){say('這個位置不能建造，請確認兩格都有空間。');return;}
  if(cells.some(cell=>Math.floor(state.player.x/TILE)===cell.gx&&Math.floor(state.player.y/TILE)===cell.gy||Math.hypot((cell.gx+.5)*TILE-state.player.x,(cell.gy+.5)*TILE-state.player.y)<23)){
    say('不能把設施蓋在玩家所在的位置。');return;
  }
  const def=BUILDINGS[type];
  if(state.towerKits[type]<=0){say(`請先到商店購買${def.name}。`);return;}
  state.towerKits[type]--;
  state.buildings.push({type,gx:placement.gx,gy:placement.gy,orientation:placement.orientation,rotation:placement.rotation,facing:['north','east','south','west'][placement.rotation%4],attackAnimation:0,hp:def.hp,maxHp:def.hp,cooldown:0});
  say(`已放置${def.name}。`);updateHud();
}
function beginNight(){
  if(state.ended||state.phase!=='day')return;
  state.phase='night';state.nightDuration=state.day===10?55:32;state.seconds=state.nightDuration;state.spawnClock=0;state.nightSpawned=0;state.nightQuota=5+state.day;state.nightReward=10+(state.day-1)*5;state.bossSpawned=false;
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
  const hp=boss?500:elite?Math.round(baseHp*1.7):baseHp;
  const damage=boss?13:elite?Math.round(baseDamage*1.5):baseDamage;
  state.enemies.push({x,y,hp,maxHp:hp,boss,bomber,elite,speed:boss?70:bomber?42:30+state.day*2,damage,cooldown:0,slow:0,facing:'south',moving:false,walkTime:0,animFrame:0,attacking:false,attackTimer:0,attackFrame:0});
}
function inBlastTile(x1,y1,x2,y2){return Math.abs(Math.floor(x1/TILE)-Math.floor(x2/TILE))<=1&&Math.abs(Math.floor(y1/TILE)-Math.floor(y2/TILE))<=1;}
function explodeEnemy(enemy){
  const ex=enemy.x,ey=enemy.y;
  state.enemies=state.enemies.filter(e=>e!==enemy);
  state.explosions.push({x:ex,y:ey-18,elapsed:0,duration:.72});
  dropGold(enemy,5);say('炸彈敵人爆炸，掉落 5 金幣！周圍一格受到傷害。');
  if(inBlastTile(ex,ey,state.player.x,state.player.y)){
    state.playerHp-=25;
    if(state.playerHp<=0){state.playerHp=100;state.gold=Math.max(0,state.gold-10);state.player.x=castleSpawn.x;state.player.y=castleSpawn.y;say('爆炸擊倒了你！已在基地復活，扣除 10 金幣。');}
  }
  if(inBlastTile(ex,ey,center.x,center.y))damageCastle(15);
  for(const b of [...state.buildings])if(getBuildingCells(b).some(cell=>inBlastTile(ex,ey,(cell.gx+.5)*TILE,(cell.gy+.5)*TILE))){
    b.hp-=25;if(b.hp<=0)state.buildings=state.buildings.filter(item=>item!==b);
  }
}
function finishNight(){
  if(state.ended)return;
  state.phase='day';state.arrows=[];
  if(state.day===10){endGame(false,'Boss 已被擊敗，你成功守住城堡！');return;}
  const reward=state.nightReward;state.gold+=reward;
  state.day++;state.seconds=60;state.nightSpawned=0;state.nightQuota=5+state.day;state.playerHp=100;
  $('advanceButton').disabled=false;$('advanceButton').textContent='開始夜晚';say(`撐過一晚，獲得 ${reward} 金幣！第 ${state.day} 天開始。`);updateHud();
}
function endGame(lost,text){state.ended=true;$('endTitle').textContent=lost?'城堡失守':'守城成功';$('endText').textContent=text;$('endDialog').showModal();}
function damageCastle(amount){state.castleHp-=amount;if(state.castleHp<=0){state.castleHp=0;updateHud();endGame(true,'城堡生命值歸零，守城失敗。');}}
function faceEnemyToward(enemy,dx,dy){enemy.facing=Math.abs(dx)>Math.abs(dy)?(dx<0?'west':'east'):(dy<0?'north':'south');}
function attack(){
  if(state.ended)return;
  if(state.weapon==='hammer'){say('槌子用來拆除設施，走近後點擊要拆除的設施。');return;}
  const range=state.weapon==='axe'?54:290,damage=state.weapon==='axe'?25:19;
  if(state.weapon==='bow'){
    const dx=state.mouse.x-state.player.x,dy=state.mouse.y-state.player.y,d=Math.hypot(dx,dy)||1;
    state.arrows.push({x:state.player.x,y:state.player.y,vx:dx/d*430,vy:dy/d*430,damage,life:.7});return;
  }
  const target=state.enemies.filter(e=>Math.hypot(e.x-state.player.x,e.y-state.player.y)<range).sort((a,b)=>Math.hypot(a.x-state.player.x,a.y-state.player.y)-Math.hypot(b.x-state.player.x,b.y-state.player.y))[0];
  if(target){target.hp-=damage;if(target.hp<=0)killEnemy(target);}else say('斧頭距離不夠，靠近敵人再攻擊。');
}
function killEnemy(enemy){
  if(enemy.bomber){explodeEnemy(enemy);return;}
  state.enemies=state.enemies.filter(e=>e!==enemy);
  if(enemy.boss){state.gold+=50+state.nightReward;state.bossSpawned=true;say(`Boss 被擊敗，獲得 50 金幣與夜晚獎勵 ${state.nightReward} 金幣。`);updateHud();endGame(false,'Boss 已被擊敗，你成功守住城堡！');return;}
  const reward=enemy.elite?10:3;dropGold(enemy,reward);say(`${enemy.elite?'菁英哥布林':'怪物'}被擊敗，掉落 ${reward} 金幣。`);updateHud();
}
function updateNight(dt,dayMode=false){
  if(!dayMode){
    state.spawnClock+=dt;
    const spawnInterval=state.nightDuration/(state.nightQuota+1);
    if(state.nightSpawned<state.nightQuota&&state.spawnClock>=spawnInterval){state.spawnClock-=spawnInterval;state.nightSpawned++;spawnEnemy();}
  }
  for(const b of state.buildings){
    if(b.type!=='turret'&&b.type!=='magic')continue;b.cooldown-=dt;
    b.attackAnimation=Math.max(0,(b.attackAnimation||0)-dt);
    const range=b.type==='magic'?185:145;
    const tx=(b.gx+.5)*TILE,ty=(b.gy+.5)*TILE;
    const target=state.enemies.find(e=>Math.hypot(e.x-tx,e.y-ty)<range);
    if(target){faceEnemyToward(b,target.x-tx,target.y-ty);if(b.cooldown<=0){target.hp-=b.type==='magic'?16:11;b.cooldown=b.type==='magic'?.8:1.1;if(b.type==='turret')b.attackAnimation=TURRET_ATTACK_DURATION;if(target.hp<=0)killEnemy(target);}}
  }
  if(state.ended)return;
  for(const e of [...state.enemies]){
    e.cooldown-=dt;if(e.slow>0)e.slow-=dt;e.moving=false;
    if(e.attackTimer>0){e.attackTimer=Math.max(0,e.attackTimer-dt);e.attacking=e.attackTimer>0;e.attackFrame=Math.min(GOBLIN_ATTACK_FRAME_COUNT-1,Math.floor((.9-e.attackTimer)/.1));}
    else{e.attacking=false;e.attackFrame=0;}
    if(e.bomber&&(
      inBlastTile(e.x,e.y,state.player.x,state.player.y)||inBlastTile(e.x,e.y,center.x,center.y)||
      state.buildings.some(b=>getBuildingCells(b).some(cell=>inBlastTile(e.x,e.y,(cell.gx+.5)*TILE,(cell.gy+.5)*TILE)))
    )){explodeEnemy(e);continue;}
    let targetB=e.boss?null:state.buildings.find(b=>b.type==='wall'&&Math.hypot(e.x-(b.gx+.5)*TILE,e.y-(b.gy+.5)*TILE)<21);
    if(dayMode){
      const targets=state.buildings.filter(b=>b.type==='wall'||b.type==='turret'||b.type==='magic');
      targets.sort((a,b)=>Math.hypot(e.x-(a.gx+.5)*TILE,e.y-(a.gy+.5)*TILE)-Math.hypot(e.x-(b.gx+.5)*TILE,e.y-(b.gy+.5)*TILE));
      if(targets.length)targetB=targets[0];
    }
    const targetX=targetB?(targetB.gx+.5)*TILE:center.x,targetY=targetB?(targetB.gy+.5)*TILE:center.y;
    const dx=targetX-e.x,dy=targetY-e.y,d=Math.hypot(dx,dy)||1;
    const nearBuilding=state.buildings.find(b=>Math.hypot(e.x-(b.gx+.5)*TILE,e.y-(b.gy+.5)*TILE)<20);
    const nearCastle=!targetB&&Math.hypot(e.x-center.x,e.y-center.y)<54;
    if(nearBuilding||nearCastle){
      const attackX=nearBuilding?(nearBuilding.gx+.5)*TILE:center.x,attackY=nearBuilding?(nearBuilding.gy+.5)*TILE:center.y;
      faceEnemyToward(e,attackX-e.x,attackY-e.y);
      if(e.cooldown<=0){if(nearBuilding){nearBuilding.hp-=e.damage;if(nearBuilding.hp<=0)state.buildings=state.buildings.filter(b=>b!==nearBuilding);}else damageCastle(e.damage);e.cooldown=1;e.attackTimer=.9;e.attackFrame=0;e.attacking=true;}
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
      inBlastTile(e.x,e.y,state.player.x,state.player.y)||inBlastTile(e.x,e.y,center.x,center.y)||
      state.buildings.some(b=>getBuildingCells(b).some(cell=>inBlastTile(e.x,e.y,(cell.gx+.5)*TILE,(cell.gy+.5)*TILE)))
    )){explodeEnemy(e);continue;}
    for(const b of state.buildings){if((b.type==='spike'||b.type==='bind')&&getBuildingCells(b).some(cell=>Math.floor(e.x/TILE)===cell.gx&&Math.floor(e.y/TILE)===cell.gy)){if(e.cooldown<=0){if(b.type==='spike')e.hp-=18;else e.slow=1.7;e.cooldown=1.1;if(e.hp<=0)killEnemy(e);}}}
    if(!state.enemies.includes(e))continue;
    if(Math.hypot(e.x-state.player.x,e.y-state.player.y)<22&&e.cooldown<=0){faceEnemyToward(e,state.player.x-e.x,state.player.y-e.y);state.playerHp-=e.damage;e.cooldown=1;e.attackTimer=.9;e.attackFrame=0;e.attacking=true;if(state.playerHp<=0){state.playerHp=0;state.gold=Math.max(0,state.gold-10);state.playerHp=100;state.player.x=castleSpawn.x;state.player.y=castleSpawn.y;say('你倒下了！已在基地復活，扣除 10 金幣。');}}
  }
  if(state.ended)return;
  if(dayMode)return;
  if(state.day===10&&state.bossSpawned&&state.enemies.length===0){finishNight();return;}
  state.seconds-=dt;
  if(state.seconds<=0){if(state.day===10&&state.enemies.some(e=>e.boss)){say('Boss 還沒被擊敗，繼續戰鬥！');state.seconds=30;}else finishNight();}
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
  if(!state.ended){
    movePlayer(dt);
    collectNearbyGold();
    if(state.phase==='day'){
      for(const e of [...state.enemies]){e.hp-=2*dt;if(e.hp<=0)killEnemy(e);if(state.ended)break;}
      if(!state.ended)updateNight(dt,true);
      state.seconds-=dt;if(state.seconds<=0)beginNight();
    }else updateNight(dt);
    if(!state.ended)updateArrows(dt);
  }
  updateExplosions(dt);
  updateHud();draw();requestAnimationFrame(frame);
}
function pointerPosition(ev){const r=canvas.getBoundingClientRect(),zoom=state.camera.zoom||1;return{x:(ev.clientX-r.left)*VIEW_WIDTH/r.width/zoom+state.camera.x,y:(ev.clientY-r.top)*VIEW_HEIGHT/r.height/zoom+state.camera.y};}
canvas.addEventListener('mousemove',e=>state.mouse=pointerPosition(e));
function dismantleAt(x,y){
  const gx=Math.floor(x/TILE),gy=Math.floor(y/TILE),index=state.buildings.findIndex(b=>getBuildingCells(b).some(cell=>cell.gx===gx&&cell.gy===gy));
  if(index<0){say('請點擊要拆除的防禦設施。');return;}
  const building=state.buildings[index],distance=Math.hypot((gx+.5)*TILE-state.player.x,(gy+.5)*TILE-state.player.y);
  if(distance>70){say('靠近防禦設施後才能用槌子拆除。');return;}
  state.buildings.splice(index,1);
  state.towerKits[building.type]++;
  say(`已拆除${BUILDINGS[building.type].name}，設施已退回庫存。`);updateHud();
}
canvas.addEventListener('click',e=>{const p=pointerPosition(e);state.mouse=p;if(state.selectedBuild){buildAt(p.x,p.y);return;}if(state.weapon==='hammer'){dismantleAt(p.x,p.y);return;}if(state.enemies.length)attack();});
const BUILD_HOTKEYS={1:'wall',2:'turret',3:'bind',4:'magic',5:'spike'};
function selectBuild(type){
  state.selectedBuild=type;
  state.buildRotation=({up:0,right:1,down:2,left:3})[state.facing]||0;
  document.querySelectorAll('.build-option').forEach(el=>el.classList.toggle('selected',el.dataset.build===type));
  const name=BUILDINGS[type].name;
  say(state.towerKits[type]>0?`已選擇${name}，點擊城堡附近的空格放置。`:`已選擇${name}，請先到商店購買。`);
}
window.addEventListener('keydown',e=>{
  const key=e.key.toLowerCase();
  if(['w','a','s','d',' '].includes(key))e.preventDefault();
  state.keys.add(key);
  if(key==='e')interactShop();
  if(key==='q'){state.selectedBuild=null;document.querySelectorAll('.build-option').forEach(el=>el.classList.remove('selected'));say('已取消建造。');}
  if(key==='r'&&state.selectedBuild&&!e.repeat){e.preventDefault();state.buildRotation=(state.buildRotation+1)%4;say(state.selectedBuild==='bind'?`綑綁陷阱方向：${state.buildRotation%2?'橫向':'直向'}。`: '已旋轉設施預覽 90 度。');}
  if(BUILD_HOTKEYS[key])selectBuild(BUILD_HOTKEYS[key]);
  if(key==='z')setWeapon('axe');
  if(key==='x')setWeapon('bow');
  if(key==='c')setWeapon('hammer');
  if(key===' '&&state.enemies.length)attack();
});
window.addEventListener('keyup',e=>state.keys.delete(e.key.toLowerCase()));
function setWeapon(name){state.weapon=name;document.querySelectorAll('.weapon').forEach(b=>b.classList.toggle('active',b.dataset.weapon===name));say(name==='axe'?'已裝備斧頭。':name==='bow'?'已裝備弓箭，點擊敵人方向射擊。':'已裝備槌子，靠近設施後點擊即可拆除並退回庫存。');}
document.querySelectorAll('.weapon').forEach(b=>b.addEventListener('click',()=>setWeapon(b.dataset.weapon)));
document.querySelectorAll('.build-option').forEach(b=>b.addEventListener('click',()=>selectBuild(b.dataset.build)));
document.getElementById('cancelBuild').addEventListener('click',()=>{state.selectedBuild=null;document.querySelectorAll('.build-option').forEach(el=>el.classList.remove('selected'));say('已取消建造。');});
document.getElementById('advanceButton').addEventListener('click',beginNight);
document.getElementById('repairButton').addEventListener('click',()=>{if(state.castleHp>=100){say('城堡目前不需要修復。');return;}if(state.gold<15){say('修復需要 15 金幣。');return;}state.gold-=15;state.castleHp=Math.min(100,state.castleHp+35);say('花費 15 金幣，城堡修復了 35 點生命值。');updateHud();});
document.getElementById('shopButton').addEventListener('click',()=>{if(Math.hypot(state.player.x-shop.x,state.player.y-shop.y)<58)$('shopDialog').showModal();});
function purchaseBuilding(type){
  const def=BUILDINGS[type];
  if(state.gold<def.goldPrice){say(`金幣不足；購買${def.name}需要 ${def.goldPrice} 金幣。`);return;}
  state.gold-=def.goldPrice;state.towerKits[type]++;say(`已購買${def.name}，可繼續購買或關閉商店後放置。`);updateHud();
}
document.querySelectorAll('#shopDialog [data-buy]').forEach(button=>button.addEventListener('click',()=>purchaseBuilding(button.dataset.buy)));
const fullscreenButton=document.getElementById('fullscreenButton');
function syncFullscreenButton(){const active=Boolean(document.fullscreenElement);fullscreenButton.textContent=active?'退出全螢幕':'全螢幕';fullscreenButton.setAttribute('aria-pressed',String(active));}
fullscreenButton.addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.body.requestFullscreen();}catch{say('瀏覽器目前無法切換全螢幕，請使用 F11。');}});
document.addEventListener('fullscreenchange',syncFullscreenButton);
document.addEventListener('fullscreenchange',resizeCanvas);
function snapshot(){return{day:state.day,phase:state.phase,seconds:state.seconds,gold:state.gold,castleHp:state.castleHp,playerHp:state.playerHp,buildings:state.buildings,towerKits:state.towerKits,coins:state.coins};}
function restore(data){if(!data)return;for(const k of ['day','gold','castleHp','playerHp'])if(Number.isFinite(data[k]))state[k]=data[k];state.towerKits={...state.towerKits,...(data.towerKits||{})};state.phase='day';state.seconds=60;state.buildings=Array.isArray(data.buildings)?data.buildings.map(b=>({...b,maxHp:b.maxHp||BUILDINGS[b.type]?.hp||100})):[];state.coins=Array.isArray(data.coins)?data.coins.filter(c=>Number.isFinite(c.x)&&Number.isFinite(c.y)&&Number.isFinite(c.amount)):[];state.enemies=[];state.player={x:castleSpawn.x,y:castleSpawn.y,speed:190};state.ended=false;updateHud();say('已載入存檔。');}
async function saveGame(){const data=snapshot();localStorage.setItem('castle-guard-save-explore',JSON.stringify(data));if(SCRIPT_URL){try{await fetch(SCRIPT_URL,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain'},body:JSON.stringify({action:'save',id:state.saveId,data})});say('已儲存到本機並送出雲端存檔。');}catch{say('已儲存到本機；雲端存檔連線失敗。');}}else say('已儲存到這台電腦。設定 Apps Script 網址後可同步 Google Sheet。');}
document.getElementById('saveButton').addEventListener('click',saveGame);
document.getElementById('deleteSaveButton').addEventListener('click',async()=>{localStorage.removeItem('castle-guard-save-explore');if(SCRIPT_URL){try{await fetch(SCRIPT_URL,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain'},body:JSON.stringify({action:'delete',id:state.saveId})});say('已送出刪除存檔要求。');}catch{say('本機存檔已刪除，雲端刪除連線失敗。');}}else say('本機存檔已刪除。');});
const saved=localStorage.getItem('castle-guard-save-explore');if(saved){try{restore(JSON.parse(saved));}catch{localStorage.removeItem('castle-guard-save-explore');}}
if(SCRIPT_URL&&!saved){fetch(`${SCRIPT_URL}?action=read&id=${encodeURIComponent(state.saveId)}`).then(r=>r.json()).then(result=>{if(result.ok&&result.data)restore(result.data);}).catch(()=>say('雲端存檔讀取失敗；可繼續新遊戲。'));}
updateHud();requestAnimationFrame(frame);
