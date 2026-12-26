const {randomInt}=require('node:crypto');
const RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K'], SUITS=['♠','♥','♦','♣'];
const value=c=>c.r==='A'?11: ['J','Q','K'].includes(c.r)?10:Number(c.r);
function total(cards){let n=0,a=0;for(const c of cards){n+=value(c);if(c.r==='A')a++}while(n>21&&a){n-=10;a--}return {total:n,soft:a>0}}
const natural=h=>!h.split&&h.cards.length===2&&total(h.cards).total===21;
const blackjack=cards=>cards.length===2&&total(cards).total===21;
function shoe(){const s=[];for(let i=0;i<6;i++)for(const r of RANKS)for(const suit of SUITS)s.push({r,s:suit,id:i+'-'+r+suit});for(let i=s.length-1;i>0;i--){const j=randomInt(i+1);[s[i],s[j]]=[s[j],s[i]]}return s}
function hand(bet,cards=[],split=false){return {bet,cards,split,done:false,result:null,paid:0,net:0}}
function allowed(p,h){if(!h||h.done)return [];const a=['hit','stand'];if(h.cards.length===2&&p.bank>=h.bet){a.push('double');if(h.cards[0].r===h.cards[1].r&&p.hands.length<4)a.push('split')}return a}
function strategy(p,h,up){const a=allowed(p,h),u=value(up),v=total(h.cards),r=value(h.cards[0]);if(a.includes('split')&&(r===11||r===8||(r===9&&![7,10,11].includes(u))||(r===7&&u<=7)||(r===6&&u<=6)||(r===4&&[5,6].includes(u))||([2,3].includes(r)&&u<=7)))return 'split';if(a.includes('double')){if(!v.soft&&(v.total===11&&u!==11||v.total===10&&u<=9||v.total===9&&u>=3&&u<=6))return 'double';if(v.soft&&((v.total===18||v.total===17)&&u>=3&&u<=6||[15,16].includes(v.total)&&u>=4&&u<=6||[13,14].includes(v.total)&&u>=5&&u<=6))return 'double'}if(v.soft){if(v.total>=19)return 'stand';return v.total===18&&u<=8?'stand':'hit'}return v.total>=17||v.total>=13&&u<=6||v.total===12&&u>=4&&u<=6?'stand':'hit'}
function settle(h,dealer){const n=total(h.cards).total,d=total(dealer).total,bj=blackjack(dealer);let result='LOSE',paid=0;if(n>21)result='BUST';else if(natural(h)){result=bj?'PUSH':'BLACKJACK';paid=h.bet*(bj?1:2.5)}else if(bj)result='LOSE';else if(d>21||n>d){result='WIN';paid=h.bet*2}else if(n===d){result='PUSH';paid=h.bet}return {result,paid,net:paid-h.bet}}
module.exports={total,natural,blackjack,shoe,hand,allowed,strategy,settle};
