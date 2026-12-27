'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {lines}=require('../dialogue');
const publicDir=path.join(__dirname,'..','public'), bankScript=fs.readFileSync(path.join(publicDir,'guest-voices.js'),'utf8');
const createBank=()=>{const context=vm.createContext({});vm.runInContext(bankScript,context);return vm.runInContext('NEWPORT_GUEST_VOICES',context)};
test('every Professor Odds and Cowboy line, including family names, has an existing audio cue',()=>{
 const bank=createBank(),names=['Brad','Jarrett','Quinn'];
 for(const who of ['Nerd','Cowboy']){
  const expected=Object.values(lines[who]).flatMap(list=>list.flatMap(text=>text.includes('{name}')?names.map(n=>text.replaceAll('{name}',n)):[text]));
  assert.equal(Object.keys(bank[who]).length,expected.length);
  for(const text of expected){
   const [asset,start,duration]=bank[who][text];
   assert.ok(asset.startsWith('/assets/voices/guest-'));
   assert.ok(Number.isFinite(start)&&start>=0&&duration>0);
   assert.ok(fs.statSync(path.join(publicDir,asset)).size>1000);
  }
 }
});
test('guest audio uses the recording, advances the queue, and cancels safely',async()=>{
 const elements=new Map(),sources=[],fallbacks=[];
 const element=id=>{if(!elements.has(id))elements.set(id,{classList:{toggle(){}},pause(){},play(){return Promise.resolve()},value:0});return elements.get(id)};
 const context=vm.createContext({
  document:{getElementById:element,body:{classList:{toggle(){}}}},sessionStorage:{getItem(){return null},setItem(){}},
  io:()=>({}),window:{speechSynthesis:{}},speechSynthesis:{cancel(){},getVoices(){return[]},speak(u){fallbacks.push(u)}},SpeechSynthesisUtterance:function(text){this.text=text},
  fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)}),setTimeout,clearTimeout,
 });
 vm.runInContext(bankScript,context);
 const app=fs.readFileSync(path.join(publicDir,'app.js'),'utf8');
 vm.runInContext(app.slice(0,app.indexOf('function announce(e)')),context);
 context.sources=sources;
 vm.runInContext(`soundOn=true;audioCtx={state:'running',destination:{},decodeAudioData:async()=>({duration:200}),createGain(){return {gain:{value:0},connect(){return this},disconnect(){}}},createBufferSource(){const s={connect(node){return node},disconnect(){},start(when,start,duration){this.clip=[start,duration];sources.push(this)},stop(){this.stopped=true}};return s}};
 speak({kind:'hit',who:'Nerd',text:'The mathematics supports this.'});
 speak({kind:'stand',who:'Cowboy',text:'I am staying put.'});`,context);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(sources.length,1);assert.equal(fallbacks.length,0);
 sources[0].onended();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(sources.length,2);
 assert.ok(sources[1].clip[1]>0);
 vm.runInContext('stopSpeech()',context);
 assert.equal(sources[1].stopped,true);
 assert.equal(vm.runInContext('talking',context),false);
 assert.equal(vm.runInContext('speechQueue.length',context),0);
});
