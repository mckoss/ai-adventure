import { writeFileSync } from 'node:fs';
import { greedyLayout } from '../src/map-greedy';
import { evaluateLayout, fitChannelLayout, routingAlgorithm, ROUTE_STEP } from '../src/map-routing';
import { roomIds } from '../src/cave-graph';
import { mapExits, mapRoutes } from '../src/map-exits';
const steps=Number(process.env.MAP_STEPS??300),seeds=[1977,350,2026];
const fitted=fitChannelLayout(greedyLayout()),initial=fitted.positions,baseline=fitted.evaluation;
let best={positions:structuredClone(initial),evaluation:baseline};
console.log(JSON.stringify({phase:'baseline',routes:mapRoutes.length,exits:mapExits.length,metrics:baseline.metrics,score:baseline.score}));
for(const seed of seeds){
  let randomState=seed;const random=()=>{randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;return randomState/4294967296;};
  let current=structuredClone(seed===2026?best.positions:initial);
  if(seed===350)for(const id of roomIds)if(id>8)current[id].x=Math.round(current[id].x*168/192/ROUTE_STEP)*ROUTE_STEP;
  let currentEvaluation:ReturnType<typeof evaluateLayout>;
  try { currentEvaluation=evaluateLayout(current); } catch { current=structuredClone(best.positions);currentEvaluation=best.evaluation; }
  let currentScore=currentEvaluation.score,accepted=0;
  if(currentScore<best.evaluation.score && currentEvaluation.metrics.sumSquaredLengths<best.evaluation.metrics.sumSquaredLengths)best={positions:structuredClone(current),evaluation:currentEvaluation};
  console.log(JSON.stringify({phase:'start',seed,score:currentScore,squaredLengthReduction:1-currentEvaluation.metrics.sumSquaredLengths/baseline.metrics.sumSquaredLengths}));
  const movable=roomIds.filter(id=>id>8);
  for(let i=0;i<steps;i++){
    const id=movable[Math.floor(random()*movable.length)],p=current[id],candidate=structuredClone(current);
    if(random()<.15){const other=movable[Math.floor(random()*movable.length)];candidate[id]=current[other];candidate[other]=p;}
    else {
      const stride=random()<.8?12:24;
      const x=p.x+(Math.floor(random()*3)-1)*stride,y=p.y+(Math.floor(random()*3)-1)*stride;
      if(x===p.x&&y===p.y || roomIds.some(other=>other!==id && Math.hypot(current[other].x-x,current[other].y-y)<144))continue;
      candidate[id]={x,y};
    }
    let evaluation:ReturnType<typeof evaluateLayout>;try{evaluation=evaluateLayout(candidate);}catch{continue;}
    const temperature=baseline.score*.0015*Math.pow(.003,i/steps);
    if(evaluation.score<currentScore || random()<Math.exp((currentScore-evaluation.score)/temperature)){current=candidate;currentScore=evaluation.score;accepted++;}
    if(evaluation.score<best.evaluation.score && evaluation.metrics.sumSquaredLengths<best.evaluation.metrics.sumSquaredLengths){best={positions:structuredClone(candidate),evaluation};}
    if(i%50===0)console.log(JSON.stringify({phase:'anneal',seed,iteration:i,accepted,best:best.evaluation.score,squaredLengthReduction:1-best.evaluation.metrics.sumSquaredLengths/baseline.metrics.sumSquaredLengths}));
  }
}
const report={algorithm:'simulated annealing with moves and swaps; actual routed lengths',seeds,stepsPerSeed:steps,anchoredRooms:[1,2,3,4,5,6,7,8],baseline:baseline.metrics,optimized:best.evaluation.metrics,baselineScore:baseline.score,optimizedScore:best.evaluation.score};
writeFileSync('src/map-layout.json',JSON.stringify({positions:best.positions,routes:Object.fromEntries(best.evaluation.routes.map(r=>[r.key,r])),report:{placement:report,routing:{algorithm:routingAlgorithm,spacing:ROUTE_STEP,expansion:fitted.expansion,metrics:best.evaluation.metrics}}},null,2)+'\n');
console.log(JSON.stringify(report));
