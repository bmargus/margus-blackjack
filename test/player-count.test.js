'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),{io}=require('socket.io-client'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');

test('all three possible family pairs and all three players can play, settle and open a different session', {timeout:60000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'newport-roster-'));
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:'0',BLACKJACK_STATE_FILE:path.join(dir,'table.json')}});
 const clients=[];
 const wait=async(s,p,ms=10000)=>{const end=Date.now()+ms;while(Date.now()<end){if(s.latest&&p(s.latest))return s.latest;await new Promise(r=>setTimeout(r,20))}throw Error('Timed out: '+JSON.stringify({phase:s.latest?.phase,current:s.latest?.current,round:s.latest?.round}))};
 try{
  const port=await new Promise((resolve,reject)=>{proc.stdout.on('data',d=>{const match=d.toString().match(/listening (\d+)/);if(match)resolve(match[1])});proc.once('exit',n=>reject(Error('server exited '+n)));setTimeout(()=>reject(Error('startup timeout')),5000).unref()});
  const connect=async()=>{const s=io('http://127.0.0.1:'+port,{forceNew:true,reconnection:false});clients.push(s);s.on('state',v=>s.latest=v);await once(s,'connect');return s};
  const allNames=['Brad','Jarrett','Quinn'],byName=Object.fromEntries(await Promise.all(allNames.map(async n=>[n,await connect()])));
  const spectator=await connect(),hostToken='ba'.repeat(24);
  for(const roster of [['Brad','Jarrett'],['Brad','Quinn'],['Jarrett','Quinn'],allNames]){
   const host=byName[roster[0]],setup={names:roster,bots:[],limit:10,speed:'fast',hostToken};
   await wait(host,s=>s.phase==='LOBBY');
   const invalid=once(host,'notice');host.emit('setup',{...setup,names:[roster[0]]});assert.match((await invalid)[0],/check your table settings/i);
   host.emit('setup',setup);
   const opened=await wait(host,s=>s.phase==='BETTING');
   assert.deepEqual(opened.players.map(p=>p.name),roster);
   assert.deepEqual(Object.keys(opened.history[0].balances),roster);
   for(const name of allNames.filter(n=>!roster.includes(n))){
    const missing=byName[name],notice=once(missing,'notice');missing.emit('join',{name});assert.match((await notice)[0],/not available/i);
   }
   for(const name of roster){const client=byName[name],joined=once(client,'joined');client.emit('join',{name});assert.equal((await joined)[0].name,name)}
   await wait(host,s=>s.players.every(p=>p.connected));
   spectator.emit('bet',500);
   // The dealer waits for exactly the selected family players, not the excluded third person.
   for(const name of roster.slice(0,-1)){
    byName[name].emit('bet',25);
    await wait(host,s=>s.players.find(p=>p.name===name).ready);
    assert.equal(host.latest.phase,'BETTING');
   }
   byName[roster.at(-1)].emit('bet',25);
   await wait(host,s=>s.phase!=='BETTING');
   const acted=new Set();
   while(host.latest.phase!=='ROUND_OVER'){
    const s=await wait(host,v=>v.phase==='ROUND_OVER'||(v.phase==='PLAYING'&&v.allowed.includes('stand')));
    if(s.phase==='ROUND_OVER')break;
    assert.ok(roster.includes(s.current));assert.ok(!acted.has(s.current));acted.add(s.current);
    byName[s.current].emit('act','stand');
    await wait(host,v=>v.phase!=='PLAYING'||v.current!==s.current||!v.allowed.length);
   }
   assert.deepEqual(host.latest.players.map(p=>p.name),roster);
   assert.deepEqual(Object.keys(host.latest.history[1].balances),roster);
   for(const p of host.latest.players){assert.equal(p.stats.hands,1);assert.equal(p.bank,1000+p.stats.net)}
   host.emit('end');await wait(host,s=>s.phase==='GAME_OVER');assert.equal(host.latest.final,true);
   host.emit('reset');await wait(host,s=>s.phase==='LOBBY');assert.equal(host.latest.players.length,0);
  }
 }finally{
  clients.forEach(s=>s.disconnect());
  if(proc.exitCode===null){const exited=once(proc,'exit');proc.kill();await exited}
  fs.rmSync(dir,{recursive:true,force:true});
 }
});
