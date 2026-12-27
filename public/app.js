'use strict';
const $=id=>document.getElementById(id),socket=io(),names=['Brad','Jarrett','Quinn'],display=n=>({Dealer:'Vincent',Nerd:'Professor Odds',Cowboy:'The Cowboy'}[n]||n),fmt=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:1}),esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const jacks={'♠':['Quinn','left'],'♥':['Jarrett','right'],'♣':['Colton','colton'],'♦':['Cade','cade']};
const safeGet=(k,f)=>{try{return JSON.parse(sessionStorage.getItem(k))??f}catch{return f}},safeSet=(k,v)=>{try{sessionStorage.setItem(k,JSON.stringify(v))}catch{}};
let seat=safeGet('newportSeat',null),hostToken=safeGet('newportHost',null),isHost=false,state=null,me='',lastId=0,priorCardIds=new Set(),oldCards=new Set(),lastGame=null,seenHole=false,betChoice=25,soundOn=false,musicVol=20,voiceVol=85,effectsVol=65,reduce=false,reminders=true,audioCtx=null,bannerTimer=null,toastTimer=null,selected=new Set(names),limit=20,settings=safeGet('newportSettings',{}),speechQueue=[],talking=false,priorPhase=null;
function saveSettings(){safeSet('newportSettings',{musicVol,voiceVol,effectsVol,reduce,reminders})}
for(const k of ['musicVol','voiceVol','effectsVol','reduce','reminders'])if(settings[k]!==undefined){if(k==='musicVol')musicVol=settings[k];if(k==='voiceVol')voiceVol=settings[k];if(k==='effectsVol')effectsVol=settings[k];if(k==='reduce')reduce=settings[k];if(k==='reminders')reminders=settings[k]}
$('musicVolume').value=musicVol;$('voiceVolume').value=voiceVol;$('effectsVolume').value=effectsVol;$('motion').checked=reduce;$('reminders').checked=reminders;document.body.classList.toggle('reduced',reduce);
function toast(message){$('notice').textContent=message;$('notice').classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').classList.add('hidden'),5500)}
function unlock(){if(!soundOn)return;try{audioCtx??=new (window.AudioContext||window.webkitAudioContext)();audioCtx.resume().then(warmGuestVoices).catch(()=>{})}catch{}if(musicVol){$('music').volume=musicVol/100;$('music').play().catch(()=>{})}}
function toggleSound(){soundOn=!soundOn;$('soundToggle').textContent='Sound: '+(soundOn?'On':'Off');$('joinSound').textContent=soundOn?'Pause music':'Play entrance music';if(soundOn)unlock();else{$('music').pause();stopSpeech()}}
function syncMusic(){const target=state&&state.round>0?"/assets/salon.mp3":"/assets/opening.mp3";if(!$("music").src.endsWith(target)){const play=soundOn&&musicVol>0;$("music").src=target;if(play)unlock()}}
function enableAudio(){if(!soundOn)toggleSound();else unlock()}
$('soundToggle').onclick=toggleSound;$('joinSound').onclick=toggleSound;
function fx(kind){if(!soundOn||!effectsVol||!audioCtx)return;const t=audioCtx.currentTime,amp=effectsVol/100*.22;const n=audioCtx.createBuffer(1,Math.floor(audioCtx.sampleRate*(kind==='winner'?1.5:.23)),audioCtx.sampleRate),a=n.getChannelData(0);
for(let i=0;i<a.length;i++){const x=i/audioCtx.sampleRate;let envelope=Math.exp(-x*(kind==='winner'?2.5:19));if(kind==='card')envelope*=Math.min(1,x*80);a[i]=(Math.random()*2-1)*envelope*(kind==='winner'?(Math.sin(x*83)**8+.13):1)}
const src=audioCtx.createBufferSource(),filter=audioCtx.createBiquadFilter(),gain=audioCtx.createGain();src.buffer=n;filter.type='bandpass';filter.frequency.value=kind==='card'?1700:kind==='winner'?1250:3600;filter.Q.value=kind==='chips'?6:1;gain.gain.value=amp;src.connect(filter).connect(gain).connect(audioCtx.destination);src.start(t)}
const recorded={Dealer:["Welcome to the Newport Grand. The pleasure is mine.","Gentlemen, place your bets.","The cards are out.","Now for the moment of truth.","The dealer busts. I shall keep my dignity.","That concludes the hand."]};
let clip=null,guestSource=null,guestGain=null,speechToken=0;
const voiceBuffers=new Map();
const guestMap=typeof NEWPORT_GUEST_VOICES==='object'?NEWPORT_GUEST_VOICES:{};
function voiceBuffer(path){
 if(!voiceBuffers.has(path)){
  const request=fetch(path).then(r=>{if(!r.ok)throw Error('Voice recording not available');return r.arrayBuffer()}).then(bytes=>audioCtx.decodeAudioData(bytes));
  voiceBuffers.set(path,request);
  request.catch(()=>{if(voiceBuffers.get(path)===request)voiceBuffers.delete(path)});
 }
 return voiceBuffers.get(path);
}
function warmGuestVoices(){
 if(!audioCtx)return;
 const paths=new Set(Object.values(guestMap).flatMap(m=>Object.values(m).map(c=>c[0])));
 for(const path of paths)voiceBuffer(path).catch(()=>{});
}
function stopSpeech(){
 speechQueue=[];speechToken++;talking=false;
 if(clip){clip.onended=clip.onerror=null;clip.pause();clip=null}
 if(guestSource){guestSource.onended=null;try{guestSource.stop()}catch{}guestSource.disconnect();guestSource=null}
 if(guestGain){guestGain.disconnect();guestGain=null}
 try{speechSynthesis.cancel()}catch{}
}
function finishSpeech(token){
 if(token!==speechToken)return;
 if(guestSource){guestSource.onended=null;guestSource.disconnect();guestSource=null}
 if(guestGain){guestGain.disconnect();guestGain=null}
 clip=null;talking=false;speakNext();
}
function speak(e){
 if(!e.text||!soundOn||!voiceVol||e.kind==='reminder'&&!reminders)return;
 if(['winner','tie','reminder','blackjack','dealerBust'].includes(e.kind))stopSpeech();
 speechQueue.push(e);if(speechQueue.length>3)speechQueue.shift();speakNext()
}
function speakNext(){
 if(talking||!speechQueue.length||!soundOn||!voiceVol)return;
 const e=speechQueue.shift(),token=++speechToken;talking=true;
 const guest=guestMap[e.who]?.[e.text];
 if(guest&&audioCtx){
  const [path,offset,duration]=guest;
  voiceBuffer(path).then(async buffer=>{
   if(token!==speechToken||!soundOn)return;
   if(audioCtx.state==='suspended')await audioCtx.resume();
   if(token!==speechToken||!soundOn)return;
   if(offset<0||duration<=0||offset+duration>buffer.duration+.05)throw Error('Voice cue outside recording');
   guestSource=audioCtx.createBufferSource();guestGain=audioCtx.createGain();
   guestSource.buffer=buffer;guestGain.gain.value=voiceVol/100;
   guestSource.connect(guestGain).connect(audioCtx.destination);
   guestSource.onended=()=>finishSpeech(token);
   guestSource.start(0,offset,Math.min(duration,buffer.duration-offset));
  }).catch(()=>{if(token===speechToken&&soundOn){if(guestSource){try{guestSource.disconnect()}catch{}guestSource=null}if(guestGain){try{guestGain.disconnect()}catch{}guestGain=null}speakBrowser(e,token)}});
  return;
 }
 const idx=recorded[e.who]?.indexOf(e.text)??-1;
 if(idx>=0){
  const current=new Audio('/assets/voices/'+e.who.toLowerCase()+'-'+idx+'.mp3');clip=current;current.volume=voiceVol/100;
  const fallback=()=>{if(token!==speechToken||clip!==current)return;current.onended=current.onerror=null;current.pause();clip=null;speakBrowser(e,token)};
  current.onended=()=>finishSpeech(token);current.onerror=fallback;current.play().catch(fallback);return;
 }
 speakBrowser(e,token)
}
function speakBrowser(e,token){
 if(token!==speechToken||!soundOn)return;
 if(!('speechSynthesis'in window)){finishSpeech(token);return}
 try{
  const u=new SpeechSynthesisUtterance(e.text),v=speechSynthesis.getVoices().filter(v=>v.lang.startsWith('en'));
  const matchPatterns=e.who==='Nerd'?[/Daniel|Arthur|Oliver|Male.*UK/i,/en-GB/]:e.who==='Cowboy'?[/Fred|Alex|Tom|Guy|Google US English/i,/en-US/]:[/Samantha|Ava|Victoria/i,/en-GB/];
  if(e.who==='Dealer'){u.voice=v.find(x=>/Daniel|Arthur|Oliver|Alex|Tom|James|Guy/i.test(x.name))||v.find(x=>x.lang==='en-GB')||v[0]||null}else u.voice=v.find(x=>matchPatterns[0].test(x.name))||v.find(x=>matchPatterns[1].test(x.lang))||v[0]||null;
  u.rate=e.who==='Nerd'?1.12:e.who==='Cowboy'?.91:.93;u.pitch=e.who==='Nerd'?1.18:e.who==='Cowboy'?.76:.88;u.volume=voiceVol/100;
  u.onend=u.onerror=()=>finishSpeech(token);speechSynthesis.speak(u)
 }catch{finishSpeech(token)}
}
function announce(e){if(!e.text)return;$('speaker').textContent=display(e.who);$('quote').textContent=e.text;speak(e)}
function showBanner(text,kind){const b=$('banner');b.textContent=text;b.className='banner '+(kind==='bust'?'bust':'');clearTimeout(bannerTimer);bannerTimer=setTimeout(()=>b.classList.add('hidden'),1800)}
function confetti(){if(reduce||matchMedia('(prefers-reduced-motion: reduce)').matches)return;for(let i=0;i<64;i++){const el=document.createElement('i');el.className='confetti';el.style.left=Math.random()*100+'%';el.style.background=['#d6ab57','#f6e3ae','#a43a4a','#71a782'][i%4];el.style.animationDelay=Math.random()*1.1+'s';el.style.setProperty('--drift',(Math.random()-.5)*240+'px');document.body.append(el);setTimeout(()=>el.remove(),4500)}}
function events(list,newGame){if(newGame){lastId=list.at(-1)?.id||0;const e=[...list].reverse().find(x=>x.text);if(e){$('speaker').textContent=display(e.who);$('quote').textContent=e.text}return}for(const e of list){if(e.id<=lastId)continue;lastId=e.id;if(e.kind==='card')fx('card');if(e.kind==='chips')fx('chips');if(e.kind==='blackjack')showBanner(display(e.name)+' · BLACKJACK!', 'win');if(e.kind==='bust')showBanner(display(e.name)+' · BUST','bust');if(e.kind==='dealerBust')showBanner('THE DEALER BUSTS','win');if(e.kind==='last')showBanner('FINAL HAND','win');if(e.kind==='winner'||e.kind==='tie'){fx('winner');confetti()}announce(e)}}
function portrait(n,add=''){return '<div class="portrait '+n.toLowerCase()+' '+add+'" aria-hidden="true"></div>'}
function lobby(){const html=names.map(n=>'<button class="lobby-player '+(selected.has(n)?'selected':'')+'" aria-pressed="'+selected.has(n)+'" data-name="'+n+'">'+portrait(n,'lobby-pic')+'<strong>'+n+'</strong><small>'+(selected.has(n)?'✓ Playing':'Not playing')+'</small></button>').join('');$('family').innerHTML=html;
 $('family').querySelectorAll('button').forEach(b=>b.onclick=()=>{const n=b.dataset.name;selected.has(n)?selected.delete(n):selected.add(n);lobby();$('family').querySelector('[data-name="'+n+'"]')?.focus()});
 $('modes').innerHTML=[[10,'Quick game'],[20,'Grand tournament'],[40,'Championship'],[0,'Casual play']].map(([n,label])=>'<button class="mode '+(limit===n?'selected':'')+'" data-limit="'+n+'" aria-pressed="'+(limit===n)+'"><strong>'+(n?n+' hands':'Unlimited')+'</strong><small>'+label+'</small></button>').join('');$('modes').querySelectorAll('button').forEach(b=>b.onclick=()=>{limit=Number(b.dataset.limit);lobby()});$('familyCount').textContent=selected.size<2?'Select at least two family players.':selected.size+' family players selected';$('familyCount').classList.toggle('needs-players',selected.size<2);$('open').textContent=selected.size<2?'Select at least two players':'Open '+selected.size+'-player table';$('open').disabled=selected.size<2||!socket.connected}
$('open').onclick=()=>{enableAudio();if(selected.size<2)return;const bytes=new Uint8Array(24);crypto.getRandomValues(bytes);hostToken=[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');safeSet('newportHost',hostToken);socket.emit('setup',{names:names.filter(n=>selected.has(n)),bots:[$('nerd').checked?'Nerd':null,$('cowboy').checked?'Cowboy':null].filter(Boolean),limit,speed:$('speed').value,hostToken})};
function joinRender(){const humans=state.players.filter(x=>!x.bot);$('joinRoster').textContent=humans.length+'-player family table: '+humans.map(p=>p.name).join(', ')+'. Select your name to join.';$('joinSeats').innerHTML=humans.map(p=>'<div><button class="lobby-player" data-join="'+p.name+'" '+(p.claimed&&seat?.name!==p.name?'disabled':'')+'>'+portrait(p.name,'lobby-pic')+'<strong>'+p.name+'</strong><small>'+(p.connected?'Seated':p.claimed?'Reserved':'Available')+'</small></button>'+(isHost&&p.claimed&&!p.connected?'<div><button class="small" data-release="'+p.name+'">Release seat</button></div>':'')+'</div>').join('');
 $('joinSeats').querySelectorAll('[data-join]').forEach(b=>b.onclick=()=>{enableAudio();socket.emit('join',{name:b.dataset.join,token:seat?.name===b.dataset.join?seat.token:null})});$('joinSeats').querySelectorAll('[data-release]').forEach(b=>b.onclick=()=>{if(confirm('Release '+b.dataset.release+'’s offline seat?'))socket.emit('release',b.dataset.release)});$('joinNote').textContent='Only the selected family players have seats in this session.'}
function handTotal(cards){let n=0,a=0;for(const c of cards){if(c.r==='?')continue;if(c.r==='A'){n+=11;a++}else n+=['K','Q','J'].includes(c.r)?10:Number(c.r)}while(n>21&&a){n-=10;a--}return n+(a>0&&n<21?' / '+(n-10):'')}
function card(c,animate=true){const back=c.r==='?',red=['♥','♦'].includes(c.s),jack=c.r==='J'?jacks[c.s]:null,flip=!back&&seenHole&&state.phase==='DEALER'&&!oldCards.has(c.id)&&state.dealer[1]?.id===c.id;const isNew=animate&&!oldCards.has(c.id);
 priorCardIds.add(c.id);const cl='card'+(back?' back':red?' red':'')+(flip?' flip':isNew?' new':'');
 if(back)return '<div class="'+cl+'" aria-label="Face-down card"><span>NG</span></div>';
 const index='<span class="idx">'+esc(c.r)+'<i>'+esc(c.s)+'</i></span><span class="idx lower">'+esc(c.r)+'<i>'+esc(c.s)+'</i></span>';
 return '<div class="'+cl+'" role="img" aria-label="'+esc(c.r+' '+c.s+(jack?' '+jack[0]:''))+'">'+index+(jack?'<span class="jack-face"><span class="jack-art '+jack[1]+'"></span><b>'+jack[0]+'</b></span>':['K','Q'].includes(c.r)?'<span class="court">'+(c.r==='K'?'♚':'♛')+'</span>':'<span class="pip">'+esc(c.s)+'</span>')+'</div>'}
function renderSeat(p,own=false){const current=state.current===p.name,offline=!p.bot&&!p.connected,out=p.bank<10&&!p.bet,winning=p.hands.some(h=>['WIN','BLACKJACK'].includes(h.result)),stateText=offline?'Disconnected':p.bank<10&&!p.bet?'Out of chips':state.phase==='BETTING'?(p.ready?(p.bet?'Bet placed':'Sitting out'):'Choosing bet'):current?'Playing now':p.hands.length?'':p.ready?'Sitting out':'Waiting';
 let text='<article class="seat '+(current?'current':'')+'" aria-label="'+esc(display(p.name))+'"><div class="seat-header">'+portrait(p.name,winning?'happy':'')+'<div><div class="seat-name">'+display(p.name)+(own?' · You':'')+'</div><span class="seat-status">'+stateText+'</span></div><div class="bank">'+fmt(p.bank)+'</div></div>';
 if(p.hands.length){text+='<div class="hands">'+p.hands.map((h,i)=>'<div class="hand '+(current&&i===p.handIndex&&!h.done?'active':'')+'"><div class="cards">'+h.cards.map(c=>card(c)).join('')+'</div><div class="hand-info">'+(p.hands.length>1?'Hand '+(i+1)+' · ':'')+'<span class="total">'+handTotal(h.cards)+'</span>'+(h.result?'<span class="status-tag '+h.result.toLowerCase()+'">'+h.result+'</span>':h.done?'<span class="status-tag">'+(Number(handTotal(h.cards))>21?'BUST':'DONE')+'</span>':'')+'</div><div class="betline '+(h.paid>0?'paid':'')+'"><span class="chips"></span>'+fmt(h.bet)+' bet'+(h.result?' · '+(h.net>0?'+':'')+fmt(h.net):'')+'</div></div>').join('')+'</div>'}else{text+='<div class="betline">'+(p.bet?'<span class="chips toss"></span>'+fmt(p.bet)+' chips':out?'No chips remaining':p.ready?'Watching this hand':'—')+'</div>'}return text+'</article>'}
function controls(p){const c=$('controls'),s=state;let html='';
 if(!socket.connected)html='<p class="control-title">Reconnecting… your seat is saved.</p>';
 else if(s.phase==='BETTING'){const waiting=s.players.filter(x=>!x.bot&&!x.ready).map(x=>x.name);if(p.ready){html='<p class="control-title">'+(p.bet?'Your bet: '+fmt(p.bet)+' chips':p.bank<10?'You are out of chips. Watch the remaining hands.':'You are sitting out.')+'</p><p class="control-note">'+(waiting.length?'Waiting for '+waiting.join(' and '):'Preparing the hand…')+'</p>'}else{
 if(betChoice>p.bank)betChoice=p.bank>=25?25:10;
 html='<p class="control-title">Choose your bet</p><div class="bet-row">'+[10,25,50,100,200,500].map(n=>'<button class="bet-btn '+(betChoice===n?'selected':'')+'" data-bet="'+n+'" '+(n>p.bank?'disabled':'')+' aria-pressed="'+(betChoice===n)+'">'+n+'</button>').join('')+'<button class="primary confirm-bet" id="placeBet" '+(betChoice>p.bank?'disabled':'')+'>Bet '+betChoice+'</button><button class="small" id="sitout">Sit out</button></div><p class="control-note">Balance: '+fmt(p.bank)+' chips</p>'}}
 else if(s.phase==='PLAYING'){const mine=s.current===me,activePlayer=s.players.find(x=>x.name===s.current);html='<p class="control-title">'+(mine?'Your turn, '+me+'!':display(s.current)+(activePlayer?.connected?' is playing…':' is disconnected. Waiting to reconnect.'))+'</p><div class="action-row">'+[['hit','Hit'],['stand','Stand'],['double','Double'],['split','Split']].map(([type,label])=>'<button class="action '+type+'" data-action="'+type+'" '+(!mine||!s.allowed.includes(type)?'disabled':'')+'>'+label.toUpperCase()+'</button>').join('')+'</div>'}
 else if(s.phase==='DEALING')html='<p class="control-title">Vincent is dealing…</p><p class="control-note">The cards will arrive one at a time.</p>';
 else if(s.phase==='DEALER')html='<p class="control-title">Vincent reveals his hand…</p>';
 else if(s.phase==='ROUND_OVER')html='<p class="control-title">'+(s.final?'Final hand complete':'Hand '+s.round+' complete')+'</p><button class="primary big" id="next">'+(s.final?'Reveal final standings':'Next hand')+'</button>';
 else if(s.phase==='GAME_OVER')html='<p class="control-title">The evening has concluded.</p><button class="primary" id="finalResults">Show final results</button>';
 if(c.innerHTML!==html)c.innerHTML=html;
 c.querySelectorAll('[data-bet]').forEach(b=>b.onclick=()=>{betChoice=Number(b.dataset.bet);controls(p);c.querySelector('[data-bet="'+betChoice+'"]')?.focus()});
 if($('placeBet'))$('placeBet').onclick=()=>{unlock();socket.emit('bet',betChoice);$('placeBet').disabled=true};if($('sitout'))$('sitout').onclick=()=>socket.emit('sitout');c.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{unlock();c.querySelectorAll('[data-action]').forEach(x=>x.disabled=true);socket.emit('act',b.dataset.action)});if($('next'))$('next').onclick=()=>{unlock();socket.emit('next')};if($('finalResults'))$('finalResults').onclick=()=>showResults();
 const summary=$('summary');if(s.phase==='ROUND_OVER'){const net=p.hands.reduce((a,h)=>a+h.net,0);summary.textContent=p.hands.length?'Your result: '+(net>0?'+':'')+fmt(net)+' chips':'You sat out this hand.';summary.classList.remove('hidden')}else summary.classList.add('hidden')}
function render(){if(!state)return;const s=state,p=s.players.find(x=>x.name===me&&!x.bot);$('lobby').classList.toggle('hidden',s.phase!=='LOBBY');$('join').classList.toggle('hidden',s.phase==='LOBBY'||!!p);$('game').classList.toggle('hidden',!p||s.phase==='LOBBY');$('end').classList.toggle('hidden',!isHost||!p||!['BETTING','ROUND_OVER'].includes(s.phase)||!s.round);
 if(s.phase==='LOBBY'){lobby();return}if(!p){joinRender();return}
 document.documentElement.style.setProperty('--speed',{relaxed:1.4,normal:1,fast:.45}[s.speed]||1);$('round').textContent=(s.round+(s.phase==='BETTING'?1:0))+(s.limit?' / '+s.limit:'');$('balance').textContent=fmt(p.bank);
 const phase={BETTING:'Place your bets',DEALING:'Dealing cards',PLAYING:s.current===me?'YOUR TURN':display(s.current)+'’s turn',DEALER:'Dealer’s hand',ROUND_OVER:s.final?'Final hand complete':'Hand complete',GAME_OVER:'Final results'};$('phase').textContent=phase[s.phase]||'';
 oldCards=priorCardIds;priorCardIds=new Set();const dealer=s.dealer.map(c=>card(c)).join('');$('dealerCards').innerHTML=dealer;$('dealerTotal').textContent=s.dealer.length?(s.dealer.some(c=>c.r==='?')?'Showing '+handTotal(s.dealer.filter(c=>c.r!=='?')):'Total '+handTotal(s.dealer)):'';
 $('opponents').innerHTML=s.players.filter(x=>x.name!==me).map(x=>renderSeat(x)).join('');$('ownSeat').innerHTML=renderSeat(p,true);seenHole=s.dealer.some(c=>c.r==='?');controls(p);
}
const colors=['#e8b95c','#72cfb0','#86a9ff','#da8bdd','#e5836d'];
function chart(){const h=state.history;if(h.length<2)return '<p class="muted">Chip history appears after the first hand.</p>';const ps=state.players,vals=h.flatMap(x=>ps.map(p=>x.balances[p.name]||0)),max=Math.max(1000,...vals),min=0,W=780,H=220,pad=34;const x=i=>pad+i*(W-2*pad)/Math.max(1,h.length-1),y=n=>H-pad-(n-min)/(max-min)*(H-2*pad);return '<div class="chart-wrap"><h3>Chip balances through the evening</h3><svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Chip balance chart">'+[0,.25,.5,.75,1].map(t=>'<line x1="'+pad+'" x2="'+(W-pad)+'" y1="'+y(max*t)+'" y2="'+y(max*t)+'" stroke="#bda76a44"/><text x="3" y="'+(y(max*t)+4)+'" fill="#d8cfac" font-size="11">'+fmt(max*t)+'</text>').join('')+ps.map((p,i)=>'<polyline fill="none" stroke="'+colors[i]+'" stroke-width="3" stroke-linejoin="round" points="'+h.map((v,j)=>x(j)+','+y(v.balances[p.name]||0)).join(' ')+'"/>').join('')+'<text x="'+pad+'" y="'+(H-7)+'" fill="#d8cfac" font-size="11">Start</text><text x="'+(W-pad)+'" y="'+(H-7)+'" text-anchor="end" fill="#d8cfac" font-size="11">Hand '+h.at(-1).round+'</text></svg><div class="legend">'+ps.map((p,i)=>'<span style="color:'+colors[i]+'">● '+display(p.name)+'</span>').join('')+'</div></div>'}
function showResults(){if(!state||!state.players.length)return;const final=state.phase==='GAME_OVER',ordered=[...state.players].sort((a,b)=>b.bank-a.bank),top=ordered.filter(p=>p.bank===ordered[0].bank),champ=top[0];
 $('resultHero').innerHTML='<div class="result-hero">'+(final?'<div class="trophy">♛</div>'+portrait(champ.name,'happy')+'<h2>'+esc(top.map(p=>display(p.name)).join(' & '))+(top.length>1?' · Joint champions!':' wins!')+'</h2><p>'+fmt(champ.bank)+' chips · '+state.round+' hands at Newport Grand</p>':'<h2>Session statistics</h2><p>'+state.round+' hands so far</p>')+'</div>';
 $('standings').innerHTML='<div class="stats-wrap"><table><thead><tr>'+['Player','Chips','Net','Wins','Losses','Pushes','Blackjacks','Busts','Best win','Strategy'].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+ordered.map((p,i)=>'<tr class="'+(p.bank===champ.bank?'first':'')+'"><td>'+display(p.name)+'</td><td>'+fmt(p.bank)+'</td><td>'+fmt(p.stats.net)+'</td><td>'+p.stats.won+'</td><td>'+p.stats.lost+'</td><td>'+p.stats.push+'</td><td>'+p.stats.blackjacks+'</td><td>'+p.stats.busts+'</td><td>'+fmt(p.stats.biggest)+'</td><td>'+(p.stats.decisions?Math.round(100*p.stats.correct/p.stats.decisions)+'%':'—')+'</td></tr>').join('')+'</tbody></table></div>';
 $('chart').innerHTML=chart();const award=(label,get,min=0,format=fmt)=>{const val=Math.max(...ordered.map(get));return '<div class="award"><strong>'+label+'</strong><span>'+(val>min?ordered.filter(p=>get(p)===val).map(p=>display(p.name)).join(' & ')+' · '+format(val):'Not awarded')+'</span></div>'};$('awards').innerHTML='<h3>Table awards</h3><div class="awards-grid">'+award('Blackjack Baron',p=>p.stats.blackjacks)+award('Comeback King',p=>p.stats.comeback)+award('Highest single bet',p=>p.stats.largestBet)+award('Professor’s Pet',p=>p.stats.decisions?Math.round(100*p.stats.correct/p.stats.decisions):0,0,n=>n+'%')+award('House’s Best Friend',p=>-p.stats.net)+award('Bust Master',p=>p.stats.busts)+'</div>';
 $('newGame').classList.toggle('hidden',!final||!isHost);$('results').classList.remove('hidden');$('closeResults').focus()}
$('viewStats').onclick=showResults;$('closeResults').onclick=$('returnTable').onclick=()=>{$('results').classList.add('hidden');$('viewStats').focus()};$('newGame').onclick=()=>{if(confirm('Open a fresh table for everyone?'))socket.emit('reset')};$('end').onclick=()=>{if(confirm('End this session and calculate standings for everyone?'))socket.emit('end')};
$('settings').onclick=()=>{const prior=$('releaseOffline');if(prior)prior.remove();if(isHost&&state){const p=state.players.filter(x=>!x.bot&&x.claimed&&!x.connected);if(p.length){const wrap=document.createElement('div');wrap.id='releaseOffline';for(const x of p){const b=document.createElement('button');b.className='small';b.textContent='Release offline '+x.name+' seat';b.onclick=()=>{if(confirm('Allow '+x.name+' to claim this seat on another device?')){socket.emit('release',x.name);b.disabled=true}};wrap.append(b)}$('settingsHint').after(wrap)}}$('settingsPanel').classList.remove('hidden');$('settings').setAttribute('aria-expanded','true');$('musicVolume').focus()};$('doneSettings').onclick=$('closeSettings').onclick=()=>{$('settingsPanel').classList.add('hidden');$('settings').setAttribute('aria-expanded','false');$('settings').focus()};
$('musicVolume').oninput=e=>{musicVol=+e.target.value;$('music').volume=musicVol/100;if(!musicVol)$('music').pause();else unlock();saveSettings()};$('voiceVolume').oninput=e=>{voiceVol=+e.target.value;if(clip)clip.volume=voiceVol/100;if(guestGain)guestGain.gain.value=voiceVol/100;if(!voiceVol)stopSpeech();saveSettings()};$('effectsVolume').oninput=e=>{effectsVol=+e.target.value;saveSettings()};$('motion').onchange=e=>{reduce=e.target.checked;document.body.classList.toggle('reduced',reduce);saveSettings()};$('reminders').onchange=e=>{reminders=e.target.checked;saveSettings()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('settingsPanel').classList.add('hidden');$('results').classList.add('hidden');$('settings').setAttribute('aria-expanded','false')}})
socket.on('connect',()=>{$('connection').textContent='● Connected';$('connection').classList.add('online');socket.emit('restore',{hostToken,name:seat?.name,token:seat?.token});render()});socket.on('disconnect',()=>{$('connection').textContent='Reconnecting…';$('connection').classList.remove('online');render()});
socket.on('host',()=>{isHost=true;render()});socket.on('notice',toast);socket.on('joined',s=>{const first=!me&&!seat;seat=s;me=s.name;safeSet('newportSeat',seat);render();if(first&&soundOn&&state?.round===0){speak({who:'Dealer',kind:'welcome',text:recorded.Dealer[0]});const guests=state.players.filter(p=>p.bot&&typeof NEWPORT_GUEST_WELCOME==='object'&&NEWPORT_GUEST_WELCOME[p.name]?.length);if(guests.length){const guest=guests[Math.floor(Math.random()*guests.length)].name,pool=NEWPORT_GUEST_WELCOME[guest];speak({who:guest,kind:'welcome',text:pool[Math.floor(Math.random()*pool.length)]})}}});socket.on('seatLost',()=>{seat=null;me='';safeSet('newportSeat',null);render();toast('Your seat is no longer assigned to this device.')});
socket.on('state',s=>{const changed=lastGame!==s.id;const old=state?.phase;state=s;syncMusic();if(changed){lastGame=s.id;priorCardIds=new Set();seenHole=false;if(old&&s.phase==='LOBBY'){me='';seat=null;isHost=false;hostToken=null;safeSet('newportSeat',null);safeSet('newportHost',null);$('results').classList.add('hidden')}}render();events(s.events,changed);if(s.phase==='GAME_OVER'&&old!=='GAME_OVER'&&me)showResults()});
lobby();
