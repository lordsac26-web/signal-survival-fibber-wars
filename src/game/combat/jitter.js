import { ENEMY_COSTS } from '@/game/data/enemyCosts';
import { themeWeightMultiplier } from '@/game/data/waveThemes';
export const JITTER=Object.freeze({telegraph:1,recovery:.45,cooldown:12,initialMin:10,initialMax:15,radius:76*1.20,damage:12,activationRange:130,spawnWeight:.5});
export const createJitterState=(random=Math.random)=>({phase:'chase',remaining:0,cooldown:JITTER.initialMin+random()*(JITTER.initialMax-JITTER.initialMin),clock:0,melee:0,facing:'right'});
export function stepJitter(s,dt,{alive=true,playerAlive=true,dist=Infinity,visible=false,targetDx=0}={}){
 if(!alive){s.phase='dead';s.remaining=0;return null}
 if(s.phase==='dead')return null;
 s.clock+=dt;s.melee=Math.max(0,s.melee-dt);s.cooldown=Math.max(0,s.cooldown-dt);
 if(Math.abs(targetDx)>2)s.facing=targetDx<0?'left':'right';
 if(s.phase==='charge'){
  s.remaining=Math.max(0,s.remaining-dt);
  if(s.remaining<=1e-8){s.phase='recover';s.remaining=JITTER.recovery;s.cooldown=JITTER.cooldown;return 'fire'}
 }else if(s.phase==='recover'){
  s.remaining=Math.max(0,s.remaining-dt);if(s.remaining<=1e-8)s.phase='chase';
 }else if(s.cooldown<=1e-8&&playerAlive&&visible&&dist<=JITTER.activationRange){s.phase='charge';s.remaining=JITTER.telegraph;s.melee=0;return 'charge'}
 return null;
}
export function jitterVelocity(s,angle,speed){
 if(s.phase!=='chase')return {x:0,y:0};
 // Positive forward speed and a small lateral scuttle, never random wandering.
 const forward=speed*(.88+.12*Math.sin(s.clock*13)),side=speed*.14*Math.sin(s.clock*19);
 return {x:Math.cos(angle)*forward-Math.sin(angle)*side,y:Math.sin(angle)*forward+Math.cos(angle)*side};
}
export const jitterPulseHits=(s,dist,inv)=>s.phase==='recover'&&inv<=0&&dist<=JITTER.radius;
// Data-driven enemy picker: reads unlock waves, costs, tags, base weights, and
// per-kind caps from ENEMY_COSTS. Optional 4th argument enables budget gating,
// wave-theme tag multipliers, per-kind active caps, and elite saving.
export function pickEnemyKind(types,wave,random=Math.random,options=null){
  const budget=options?.budget??Infinity;
  const theme=options?.theme??null;
  const activeByKind=options?.activeByKind??null;
  const saveChance=options?.saveChance??0;
  const unlocked=[];
  for(let i=0;i<types.length;i++){
    const id=types[i],entry=ENEMY_COSTS[id];
    if(!entry||entry.weight<=0||wave<entry.minWave)continue;
    if(activeByKind&&(activeByKind[id]||0)>=entry.maxActive)continue;
    unlocked.push({id,entry});
  }
  if(!unlocked.length)return null;
  if(saveChance>0&&Number.isFinite(budget)){
    const unaffordableElite=unlocked.some(c=>c.entry.tags.includes('elite')&&c.entry.cost>budget);
    if(unaffordableElite&&random()<saveChance)return null;
  }
  const affordable=Number.isFinite(budget)?unlocked.filter(c=>c.entry.cost<=budget):unlocked;
  if(!affordable.length)return null;
  let total=0;
  const weights=new Array(affordable.length);
  for(let i=0;i<affordable.length;i++){
    const w=affordable[i].entry.weight*themeWeightMultiplier(affordable[i].entry,theme);
    weights[i]=w;total+=w;
  }
  if(total<=0)return affordable[0].id;
  let roll=random()*total;
  for(let i=0;i<affordable.length;i++){
    roll-=weights[i];
    if(roll<=0)return affordable[i].id;
  }
  return affordable[affordable.length-1].id;
}