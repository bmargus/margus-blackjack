const express=require('express'),http=require('http'),{Server}=require('socket.io'),path=require('path'),fs=require('fs'),crypto=require('crypto');
const E=require('./engine'),{line}=require('./dialogue');
const NAMES=['Brad','Jarrett','Quinn'],BOTS=['Nerd','Cowboy'],MODES=[10,20,40,0],SPEEDS={relaxed:1.4,normal:1,fast:.45};
const app=express(),server=http.createServer(app),io=new Server(server);app.use(express.static(path.join(__dirname,'public')));
const file=process.env.BLACKJACK_STATE_FILE||path.join(__dirname,'data','table.json');
const initial=()=>({version:2,id:crypto.randomUUID(),phase:'LOBBY',host:null,players:[],dealer:[],round:0,limit:20,speed:'normal',shoe:[],turn:0,events:[],eventId:0,history:[],dealQueue:[],reveal:false,reminder:false,busy:false});
let g=initial(),timer=null,reminderTimer=null;
try{const x=JSON.parse(fs.readFileSync(file));if(x.version===2&&x.id&&Array.isArray(x.players))g=x}catch(e){if(e.code!=='ENOENT')console.error('State restore:',e.message)}
const sockets=new Map();
function write(){try{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(g),{mode:0o600});fs.renameSync(file+'.tmp',file)}catch(e){console.error('State save:',e.message)}}
function player(name,bot){return {name,bot,bank:1000,bet:0,ready:false,hands:[],handIndex:0,token:null,stats:{hands:0,won:0,lost:0,push:0,blackjacks:0,busts:0,biggest:0,largestBet:0,net:0,correct:0,decisions:0,low:1000,comeback:0}}}
const token=()=>crypto.randomBytes(24).toString('hex');
const validToken=x=>typeof x==='string'&&/^[a-f0-9]{48}$/.test(x);
const online=p=>p.bot||!!sockets.get(p.name);
const active=()=>g.players[g.turn];
function state(){return {id:g.id,phase:g.phase,round:g.round,limit:g.limit,speed:g.speed,players:g.players.map(p=>({name:p.name,bot:p.bot,bank:p.bank,bet:p.bet,ready:p.ready,hands:p.hands,handIndex:p.handIndex,connected:online(p),stats:p.stats,claimed:!!p.token})),dealer:g.dealer.map((c,i)=>i===1&&!g.reveal?{r:'?',s:'?',id:'hole'}:c),current:g.phase==='PLAYING'?active()?.name:null,events:g.events,history:g.history,final:g.phase==='GAME_OVER'||(g.phase==='ROUND_OVER'&&isFinal()),hostName:g.players.find(p=>p.token&&p.token===g.host)?.name||null,allowed:g.phase==='PLAYING'&&!g.busy&&active()?E.allowed(active(),active().hands[active().handIndex]):[]}}
function send(){write();io.emit('state',state())}
function ev(kind,who='Dealer',name='',text=''){g.events.push({id:++g.eventId,kind,who,name,text:text||line(who,kind,name)});g.events=g.events.slice(-80)}
function cue(kind,name='',who='Dealer'){ev(kind,who,name)}
function clear(){clearTimeout(timer);clearTimeout(reminderTimer);timer=reminderTimer=null}
function later(fn,ms){clearTimeout(timer);const id=g.id;timer=setTimeout(()=>{timer=null;if(g.id===id)fn()},Math.max(40,ms*SPEEDS[g.speed]))}
function draw(){if(!g.shoe.length)throw Error('Shoe exhausted');return g.shoe.pop()}
function isFinal(){return !!(g.limit&&g.round>=g.limit)||g.players.filter(p=>!p.bot).every(p=>p.bank<10)}
function owner(socket){return g.players.find(p=>sockets.get(p.name)===socket.id)}
function host(socket){return !!g.host&&socket.data.host===g.host}
function reject(socket,message){socket.emit('notice',message)}
function startBetting(){clear();g.phase='BETTING';g.dealer=[];g.reveal=false;g.turn=0;g.dealQueue=[];for(const p of g.players){p.hands=[];p.handIndex=0;p.bet=0;p.ready=p.bank<10;if(p.bot&&!p.ready){const opts=(p.name==='Nerd'?[10,20,25,30,40]:[25,50,75,100]).filter(n=>n<=p.bank);p.bet=opts.length?opts[crypto.randomInt(opts.length)]:Math.floor(p.bank);p.bank-=p.bet;p.ready=true}}
if(g.limit&&g.round+1===g.limit)cue('last');else cue('bet');send()}
function maybeDeal(){if(g.phase!=='BETTING'||!g.players.every(p=>p.ready&&(p.bot||p.bank<10||p.bet===0||online(p))))return;if(!g.players.some(p=>!p.bot&&p.bet>0)){finishGame();return}clear();if(g.shoe.length<100){g.shoe=E.shoe();cue('shuffle')}
g.round++;g.phase='DEALING';g.dealer=[];g.reveal=false;g.turn=0;const seated=g.players.filter(p=>p.bet>0);
for(const p of seated){p.hands=[E.hand(p.bet)];p.stats.largestBet=Math.max(p.stats.largestBet,p.bet)}
g.dealQueue=[...seated.map(p=>p.name),'Dealer',...seated.map(p=>p.name),'Dealer'];cue('deal');send();later(dealStep,250)}
function dealStep(){if(g.phase!=='DEALING')return;const name=g.dealQueue.shift();if(name){if(name==='Dealer')g.dealer.push(draw());else g.players.find(p=>p.name===name).hands[0].cards.push(draw());ev('card','Dealer',name,'');send();later(dealStep,280);return}
for(const p of g.players)if(p.hands[0]&&E.natural(p.hands[0])){p.hands[0].done=true;cue('blackjack',p.name,p.bot?p.name:'Dealer')}
if(E.blackjack(g.dealer)){startDealer();return}g.phase='PLAYING';g.turn=0;advance()}
function advance(){clear();if(g.phase!=='PLAYING')return;while(g.turn<g.players.length){const p=active();while(p.handIndex<p.hands.length&&p.hands[p.handIndex].done)p.handIndex++;if(p.handIndex>=p.hands.length){g.turn++;continue}g.reminder=false;g.busy=false;send();if(p.bot){later(()=>{const h=p.hands[p.handIndex];let a=E.strategy(p,h,g.dealer[0]);if(p.name==='Cowboy'&&a==='stand'&&E.total(h.cards).total===12&&Math.random()<.18)a='hit';act(p,a)},900)}else if(online(p)){reminderTimer=setTimeout(()=>{if(g.phase==='PLAYING'&&active()===p&&!g.reminder){g.reminder=true;cue('reminder',p.name);send()}},30000)}return}startDealer()}
function act(p,a){if(g.phase!=='PLAYING'||g.busy||p!==active())return false;const h=p.hands[p.handIndex];if(!E.allowed(p,h).includes(a))return false;clear();g.busy=true;p.stats.decisions++;if(a===E.strategy(p,h,g.dealer[0]))p.stats.correct++;
if(a==='split'){p.bank-=h.bet;const other=h.cards.pop();h.split=true;const nh=E.hand(h.bet,[other,draw()],true);h.cards.push(draw());p.hands.splice(p.handIndex+1,0,nh);for(const x of [h,nh])if(x.cards[0].r==='A'||E.total(x.cards).total===21)x.done=true;cue('split',p.name,p.bot?p.name:'Dealer')}
else if(a==='stand'){h.done=true;if(p.bot&&Math.random()<.22)cue('stand',p.name,p.name)}
else{if(a==='double'){p.bank-=h.bet;h.bet*=2;p.stats.largestBet=Math.max(p.stats.largestBet,h.bet);cue('double',p.name,p.bot?p.name:'Dealer')}h.cards.push(draw());ev('card','Dealer',p.name,'');const n=E.total(h.cards).total;h.done=a==='double'||n>=21;if(n>21){cue('bust',p.name,p.bot?p.name:'Dealer');if(p.bot&&g.players.some(x=>x.name===(p.name==='Nerd'?'Cowboy':'Nerd'))&&Math.random()<.32)cue('tease',p.name,p.name==='Nerd'?'Cowboy':'Nerd')}else if(n===21)cue('twentyone',p.name);else if(p.bot&&a==='hit'&&Math.random()<.16)cue('hit',p.name,p.name)}
send();later(advance,a==='split'?550:300);return true}
function startDealer(){clear();g.phase='DEALER';g.busy=false;g.reveal=true;cue('reveal');send();later(dealerStep,850)}
function dealerStep(){if(g.phase!=='DEALER')return;const live=g.players.some(p=>p.hands.some(h=>E.total(h.cards).total<=21&&!E.natural(h)));
if(!E.blackjack(g.dealer)&&live&&E.total(g.dealer).total<17){g.dealer.push(draw());ev('card','Dealer','Dealer','');send();later(dealerStep,720);return}
if(E.blackjack(g.dealer))cue('dealerBJ');else if(E.total(g.dealer).total>21)cue('dealerBust');settleRound()}
function settleRound(){for(const p of g.players){for(const h of p.hands){Object.assign(h,E.settle(h,g.dealer));h.done=true;p.bank+=h.paid;const s=p.stats;s.hands++;s.net+=h.net;if(h.result==='PUSH')s.push++;else if(['LOSE','BUST'].includes(h.result)){s.lost++;if(h.result==='BUST')s.busts++}else{s.won++;if(h.result==='BLACKJACK')s.blackjacks++;s.biggest=Math.max(s.biggest,h.net)}
}p.stats.low=Math.min(p.stats.low,p.bank);p.stats.comeback=Math.max(p.stats.comeback,p.bank-p.stats.low)}
g.history.push({round:g.round,balances:Object.fromEntries(g.players.map(p=>[p.name,p.bank]))});g.phase='ROUND_OVER';cue('settle');guestRoundComment();send()}
function guestRoundComment(){
 const total=p=>p.hands.reduce((sum,h)=>sum+(h.net||0),0), guests=g.players.filter(p=>p.bot&&p.hands.length);
 if(!guests.length||Math.random()>=.45)return;
 const guest=guests[crypto.randomInt(guests.length)],winningHumans=g.players.filter(p=>!p.bot&&total(p)>0);
 if(winningHumans.length&&Math.random()<.3){const winner=winningHumans[crypto.randomInt(winningHumans.length)];cue('rival',winner.name,guest.name)}
 else{const net=total(guest);if(net)cue(net>0?'win':'lose',guest.name,guest.name)}
}
function finishGame(){clear();g.phase='GAME_OVER';const high=Math.max(...g.players.map(p=>p.bank)),winners=g.players.filter(p=>p.bank===high);if(winners.length===1)cue('winner',winners[0].name);else cue('tie');send()}
io.on('connection',socket=>{
 socket.emit('state',state());
 socket.on('setup',(d={})=>{if(g.phase!=='LOBBY')return reject(socket,'The table is already open.');const {names,bots,limit,speed,hostToken}=d;if(!Array.isArray(names)||names.length<2||names.length>3||new Set(names).size!==names.length||names.some(n=>!NAMES.includes(n))||!Array.isArray(bots)||new Set(bots).size!==bots.length||bots.some(n=>!BOTS.includes(n))||!MODES.includes(limit)||!SPEEDS[speed]||!validToken(hostToken))return reject(socket,'Please check your table settings.');
 clear();g=initial();sockets.clear();g.host=hostToken;socket.data.host=hostToken;g.limit=limit;g.speed=speed;g.players=[...names.map(n=>player(n,false)),...bots.map(n=>player(n,true))];g.history=[{round:0,balances:Object.fromEntries(g.players.map(p=>[p.name,p.bank]))}];cue('welcome');startBetting();socket.emit('host',true)});
 socket.on('restore',(d={})=>{if(validToken(d.hostToken)&&d.hostToken===g.host){socket.data.host=g.host;socket.emit('host',true)}
 const p=g.players.find(x=>!x.bot&&x.name===d.name&&x.token===d.token&&validToken(d.token));if(p)join(socket,p);else if(d.name)socket.emit('seatLost')});
 socket.on('join',(d={})=>{const p=g.players.find(x=>!x.bot&&x.name===d.name);if(!p||g.phase==='LOBBY')return reject(socket,'That seat is not available.');if(p.token&&p.token!==d.token)return reject(socket,'This seat is reserved. Ask the host to release it if needed.');if(!p.token)p.token=token();join(socket,p)});
 socket.on('release',name=>{if(!host(socket))return reject(socket,'Only the host can release a seat.');const p=g.players.find(x=>!x.bot&&x.name===name);if(!p||online(p))return reject(socket,'Only offline seats can be released.');p.token=null;send()});
 socket.on('bet',amount=>{const p=owner(socket);if(!p||p.ready||g.phase!=='BETTING'||!Number.isInteger(amount)||amount<10||amount>500||amount>p.bank)return; p.bet=amount;p.bank-=amount;p.ready=true;ev('chips','Dealer',p.name,'');send();maybeDeal()});
 socket.on('sitout',()=>{const p=owner(socket);if(p&&!p.ready&&g.phase==='BETTING'){p.ready=true;send();maybeDeal()}});
 socket.on('act',a=>{const p=owner(socket);if(p)act(p,a)});
 socket.on('next',()=>{if(!owner(socket)||g.phase!=='ROUND_OVER')return;if(isFinal())finishGame();else startBetting()});
 socket.on('end',()=>{if(!host(socket))return reject(socket,'Only the host can end the session.');if(g.phase==='ROUND_OVER')finishGame();else if(g.phase==='BETTING'&&g.round>0){for(const p of g.players){p.bank+=p.bet;p.bet=0}finishGame()}else reject(socket,'Finish the current hand first.')});
 socket.on('reset',()=>{if(!host(socket)||g.phase!=='GAME_OVER')return reject(socket,'Only the host can start a new session after the results.');clear();sockets.clear();g=initial();send()});
 socket.on('disconnect',()=>{const p=owner(socket);if(p){sockets.delete(p.name);if(p===active()&&g.phase==='PLAYING')clearTimeout(reminderTimer);send()}});
});
function join(socket,p){const old=sockets.get(p.name);if(old&&old!==socket.id)io.to(old).emit('seatLost');sockets.set(p.name,socket.id);socket.emit('joined',{name:p.name,token:p.token});send();if(g.phase==='BETTING')maybeDeal();else if(g.phase==='PLAYING'&&active()===p&&!p.hands[p.handIndex]?.done)advance()}
server.listen(process.env.PORT||3000,()=>{console.log('Newport Grand Blackjack Club listening',server.address().port);if(g.phase==='DEALING')later(dealStep,300);else if(g.phase==='DEALER')later(dealerStep,500);else if(g.phase==='PLAYING')advance()});
