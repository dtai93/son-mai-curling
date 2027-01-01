/** FIX6 PART4: live AI next-shot intent. Real chooseAiShot on a
 * read-only snapshot (seeded,cached per board); exact plan rolled
 * through stepWorld for the win swing. Exact match: match-loop takes
 * cachedAiIntentPlan(state) before chooseAiShot; pendingPlan previews
 * as-is; human-aim reads are provisional,board key invalidates. */
import { SHEET,otherTeam } from './config.js';
import { skipById } from './data-skips.js';
import { measureHouseStones } from './house-cam-measures-cm-distances.js';
import { chooseAiShot } from './khoi-ai-reads-your-habits.js';
import { computeWinBlankSteal } from './landing-forecast-monte-carlo.js';
import { applyMomentumToAiPlan } from './momentum-crowd-roar.js';
import { releaseVelocity,stepWorld } from './physics-sim.js';
import { mulberry32,seedFrom } from './random.js';
import { scoreEnd,snapshotStones } from './rules.js';
export const AI_INTENT_PILL_RECT=Object.freeze({x:880,y:754,w:240,h:38});const cache=new WeakMap();
const TARGETS='takeout double peel hack freeze tick raise';

function boardKey(s,rival){const stones=(s.stones||[]).filter(t=>t&&t.alive)
   .map(t=>`${t.id}:${t.team}:${t.x.toFixed(3)},${t.y.toFixed(3)}`).join('|');
 return [s.seed,s.end,s.stonesThrown,s.thrower,rival,s.personality,s.hammer,
   s.difficulty,(s.habits||{}).total||0,s.iceWear?s.iceWear.version:-1,
   s.pendingPlan?`p:${s.pendingPlan.kind}`:'',stones].join('#');}
/* Clone minus rng: live state never touched. */
function snapshot(s,rival){const {rng,...rest}=s;const snap=JSON.parse(JSON.stringify(rest));
 snap.thrower=rival; snap.pendingPlan=null; snap.delivery=null;if(s.thrower!==rival)
   snap.stonesThrown=Math.min(SHEET.rocksPerEnd-1,(s.stonesThrown||0)+1);
 snap.stones=(snap.stones||[]).map(t=>({...t,vx:0,vy:0,moving:false}));return snap;}
function simulatePlan(s,rival,plan){const snap=snapshot(s,rival);const resting=snap.stones.filter(t=>t.alive);
 const v=releaseVelocity(SHEET.hackX,0,plan.aimY,plan.weight,plan.spin);
 const d={id:'intent',team:rival,x:SHEET.hackX,y:0,vx:v.vx,vy:v.vy,spin:plan.spin,
   handle:plan.spin>0?-0.5:0.5,r:SHEET.stoneR,alive:true,moving:true,crossedHog:false,out:null};
 const sim={...snap,stones:resting.concat(d),delivery:d,phase:'slide',sweeping:false,
   sweepHeat:0,sweepPower:plan.sweepPower||1,trails:[],particles:[],impacts:[],
   fastSim:true,forecastOnly:true,fgzSnapshot:snapshotStones(resting),rng:mulberry32(4242)};for(let t=0;t<22;t+=1/30){
   if(!sim.stones.some(u=>u.alive&&u.moving))break;
   sim.sweeping=plan.sweepFrom!=null&&d.alive&&d.moving&&d.x>=plan.sweepFrom;stepWorld(sim,1/30);}
 return scoreEnd(sim.stones);}
const diff=(sc,team)=>!sc.team?0:sc.team===team?sc.points:-sc.points;

/** {skipName,callLabel,targetStoneRank,winSwingPct,habitRead,...} */
export function computeAiIntentPreview(s){if(!s)return null;
 const rival=otherTeam(s.human||'hong'),key=boardKey(s,rival);const hit=cache.get(s);
 if(hit&&hit.key===key)return hit.intent;const snap=snapshot(s,rival);
 const plan=s.pendingPlan&&s.thrower===rival?s.pendingPlan
   :applyMomentumToAiPlan(snap,chooseAiShot(snap,mulberry32(seedFrom(key))));const skip=skipById(s.personality);
 const skipName=((skip&&skip.name)||(plan.personality&&plan.personality.name)||'Rival').toUpperCase();
 const target=TARGETS.includes(plan.kind)
   ?measureHouseStones(s.stones).find(e=>e.inHouse&&e.team!==rival):null;
 const callLabel=(plan.signature&&plan.signature.name?plan.signature.name.toUpperCase()
   :(plan.kind==='hack'?'TAKEOUT':String(plan.kind||'draw').toUpperCase()))
   +(target?` #${target.rank}`:'');const after=simulatePlan(s,rival,plan);const quality=Math.max(-1,Math.min(1,
   (diff(after,rival)-diff(scoreEnd(s.stones||[]),rival))/2));const pct=w=>w.hammer===rival?w.winPct:w.stealPct;
 const winSwingPct=pct(computeWinBlankSteal(snap,quality))-pct(computeWinBlankSteal(snap,0));
 const read=plan.read||{};const habitRead=!read.total?'no habit read yet'
   :read.confidence>=0.6?`counters your ${read.pct}% ${read.dominantTurn}`
   :`reads ${read.pct}% ${read.dominantTurn}`;const intent={skipName,skipId:s.personality||null,
   badgeColour:(skip&&skip.jacket)||'#37474F',team:rival,kind:plan.kind,callLabel,
   targetStoneRank:target?target.rank:null,winSwingPct,habitRead,
   projected:{team:after.team,points:after.points},
   provisional:s.thrower!==rival,plan};cache.set(s,{key,intent});return intent;}
/* Plan for match-loop to execute verbatim; null if board moved. */
export function cachedAiIntentPlan(s){if(!s||s.thrower!==otherTeam(s.human||'hong'))return null;
 const hit=cache.get(s);return hit&&hit.key===boardKey(s,s.thrower)?hit.intent.plan:null;}
/** Pill <=240x38: badge,"KHÓI NEXT: TAKEOUT #1",swing,habit read. */
export function drawAiIntentPill(g,intent,rect=AI_INTENT_PILL_RECT){
 if(!g||!intent||!rect)return{drawn:false,label:''};
 const{x,y,w,h}=rect,label=`${intent.skipName} NEXT: ${intent.callLabel}`;
 const swing=`${intent.winSwingPct>0?'+':''}${intent.winSwingPct}%`;g.save();g.beginPath();g.moveTo(x+10,y);
 g.arcTo(x+w,y,x+w,y+h,10);g.arcTo(x+w,y+h,x,y+h,10);g.arcTo(x,y+h,x,y,10);g.arcTo(x,y,x+w,y,10);g.closePath();
 g.fillStyle='rgba(22,16,14,0.88)';g.fill();g.strokeStyle=intent.badgeColour;g.lineWidth=1.6;g.stroke();
 g.beginPath();g.arc(x+17,y+h/2,11,0,Math.PI*2);g.fillStyle=intent.badgeColour;g.fill();
 g.textBaseline='middle';g.textAlign='left';let size=13;g.font=`bold ${size}px system-ui,sans-serif`;
 while(size>9&&g.measureText(label).width>w-82){size-=0.5;g.font=`bold ${size}px system-ui,sans-serif`;}
 g.fillStyle='#F4E9D8';g.fillText(label,x+34,y+12);
 g.font='10.5px system-ui,sans-serif';g.fillStyle='rgba(244,233,216,0.78)';g.fillText(intent.habitRead,x+34,y+h-10);
 g.textAlign='right';g.font='bold 13px system-ui,sans-serif';g.fillStyle=intent.winSwingPct>=0?'#F2D16B':'#9FB4C7';
 g.fillText(swing,x+w-9,y+h/2);g.restore();return{drawn:true,label:`${label} · ${swing}`};}
