import assert from 'node:assert/strict';
import { SnapshotClock } from '../client/net-smooth.ts';
const c=new SnapshotClock(), root=Date.now(), packets=[];
let arrival=0;
const delays=[75,180,90,140,220,80,100,165,95,250,88,130];
for(let i=1;i<=240;i++){arrival=Math.max(arrival+1,i*50+delays[i%delays.length]);packets.push({arrival,st:root+i*50,seq:i});}
let last=-Infinity,lastStamp=-Infinity,j=0,maxStep=0,under=0,legacyUnder=0,legacyLast=-Infinity,rewinds=0,lastTime=0;
for(let t=0;t<=12000;t+=16.667){
  while(j<packets.length&&packets[j].arrival<=t){const p=packets[j++],s=c.receive(p.arrival,p.st,p.seq);assert(s.t>lastStamp);lastStamp=s.t;lastTime=p.arrival;}
  if(!j)continue;
  const rtt=[100,180,250,120][Math.floor(t/3000)%4],r=c.renderTime(t,rtt);
  assert(r>=last);if(Number.isFinite(last))maxStep=Math.max(maxStep,r-last);last=r;
  const old=t-Math.max(85,Math.min(260,rtt*.6+70));
  if(old<legacyLast)rewinds++;legacyLast=old;
  if(r>lastStamp)under++;if(lastTime&&old>lastTime)legacyUnder++;
}
assert(maxStep<22);assert.equal(under,0);assert(legacyUnder>under);
console.log('PASS: jitter trace; monotonic render timeline; buffered underruns',under,'legacy',legacyUnder,'legacy rewinds',rewinds);
c.reset();assert.equal(c.receive(1000,undefined,undefined).t,1000);
console.log('PASS: legacy untimestamped snapshots');
