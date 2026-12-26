// Original lines, spaced out by game events. Names are substituted at runtime.
const lines={
 Dealer:{
 welcome:['Welcome to the Newport Grand. The pleasure is mine.','Good evening, gentlemen. Your private table awaits.','Welcome back. The mansion is yours for the evening.'],
 bet:['Gentlemen, place your bets.','A new hand, gentlemen.','Chips on the felt when you are ready.','The table is open.','Another hand awaits.','Take your time. We are in Newport, after all.','Let us see what the cards have in store.','The next hand is yours to play.'],
 deal:['And away we go.','The cards are out.','The table is set.','Good luck, gentlemen.','Here we are.','A fresh opportunity for everyone.'],
 blackjack:['Blackjack for {name}! Beautifully done.','A natural twenty-one for {name}. Splendid.','Congratulations, {name}. Two cards, no fuss.','{name}, that is a magnificent blackjack.','A little elegance from {name}: blackjack.','The house applauds your blackjack, {name}.','A perfect opening for {name}.','Blackjack. Very well played, {name}.'],
 twentyone:['Twenty-one for {name}. Nicely settled.','{name} has reached twenty-one.','Just right, {name}. Twenty-one.','Twenty-one. No more cards needed.'],
 bust:['{name} has gone over. An unfortunate turn.','A bust for {name}. The cards can be unkind.','{name}, the next hand awaits.','Alas, {name}, one card too many.','Twenty-one was the destination, {name}.','A setback for {name}. Onward.'],
 dealerBust:['Well. The house has overindulged.','The dealer busts. I shall keep my dignity.','An expensive little adventure for the house.','Congratulations, gentlemen. The house went over.','That was not my finest moment.','I appear to have donated to the table.'],
 dealerBJ:['The house has blackjack. My apologies.','A natural for the dealer.','Twenty-one in two for the house.','The dealer has a natural blackjack.'],
 reveal:['Now for the moment of truth.','Let us see what the house has.','The dealer reveals.','And now, my hand.','Time to turn over the card.'],
 settle:['That concludes the hand.','The chips have been settled.','Nicely played, gentlemen.','A moment to admire the results.','The table is settled.','Payments are complete.'],
 last:['Gentlemen, this is the final hand.','One last hand at the Newport Grand.','Our final hand. Thank you for joining me this evening.'],
 winner:['Congratulations, {name}, champion of the Newport Grand!','A round of applause for {name}!','Our congratulations to {name}, King of the Casino.','The evening belongs to {name}. Well played.'],
 tie:['We have joint champions. How very diplomatic.','A tie at the top. Congratulations, gentlemen.'],
 reminder:['{name}, whenever you are ready. We have the mansion to ourselves.','Your decision, {name}. No rush.','{name}, the table awaits your pleasure.'],
 split:['Two hands for {name}.','We shall divide the hand for {name}.','A split for {name}.'],
 double:['{name} doubles the wager.','One more card for {name}.','{name} elects to double.'],
 shuffle:['A fresh shoe, gentlemen.','New decks are shuffled and ready.','The cards have been refreshed.']
 },
 Nerd:{
 welcome:['I have brought my calculator. Purely for decorative purposes.','A splendid evening for applied probability.','I predict an interesting distribution of outcomes.'],
 blackjack:['Precisely the outcome I modeled.','Finally, mathematics cooperates.','An elegant result.','A very satisfactory pair of cards.','My model did not object to that.','The numbers have smiled upon me.'],
 bust:['I object to that particular random variable.','An unfortunate excursion beyond twenty-one.','My model requires further investigation.','A rare but irritating outcome.','I shall blame the sample size.','Statistically possible. Emotionally objectionable.'],
 win:['An entirely satisfactory result.','The data speak for themselves.','The experiment is going rather well.','A most pleasing result.','I shall record this in my notebook.'],
 lose:['The variance is becoming personal.','I demand a larger sample.','A most inconvenient result.','This was not in my confidence interval.','There is no need to discuss this further.'],
 hit:['The mathematics supports this.','One additional observation, please.','Another data point is required.','A calculated decision.'],
 stand:['I am content with this sample.','No further observations.','The analysis is complete.','I shall refrain from further experimentation.'],
 split:['Two parallel experiments. Excellent.','We can test both hypotheses.','A most interesting pair.'],
 double:['A calculated commitment.','I have considered the alternatives.','The mathematics is intriguing.'],
 tease:['Cowboy, your relationship with mathematics concerns me.','A fascinating disregard for probability.','I see your calculator is still missing.','Cowboy, do you have a methodology?','The numbers are not a personal attack, Cowboy.','I am reluctant to peer review that decision.'],
 rival:['{name}, a very impressive result.','{name}, I shall have to revise my model.','An impressive performance from {name}.','{name} has introduced a new variable.']
 },
 Cowboy:{
 welcome:['Howdy, gentlemen. Fancy place you have here.','Well, would you look at that chandelier!','I reckon this is the nicest card room east of Texas.'],
 blackjack:['Well, slap a saddle on that twenty-one!','Now that is a fine pair of cards!','Yeehaw! Would you look at that?','That dog will hunt!','A mighty fine hand, if I say so myself.','Well, butter my biscuit.'],
 bust:['That horse ran straight off the cliff.','Reckon I missed the trail.','Well, that was a short rodeo.','My hat is still in one piece.','That card had a mind of its own.','Could have used a little more luck.'],
 win:['Well, how about that!','I reckon I can live with that.','Howdy, chips. Welcome home.','A mighty good day on the ranch.','Well played, if I do say so myself.'],
 lose:['The trail gets dusty sometimes.','Well, that is how the cookie crumbles.','I reckon the cards have other plans.','Still got my boots.','I will tip my hat to the winner.'],
 hit:['Let us ride.','One more, Vincent.','Deal me another, partner.','I reckon I will see another.'],
 stand:['I will tie up the horse right here.','That is enough for me, partner.','I am staying put.','I think I will sit on this one.'],
 split:['Two horses in the race!','Let us divide up the herd.','Well, two hands it is.'],
 double:['I reckon that is the plan.','One card, partner.','Make it a double.'],
 tease:['Guess your calculator needs a new battery.','Numbers did not save you, Professor.','Professor, I thought you had this all worked out.','How about you put that notebook down?','You cannot calculate the cards into submission.','Professor, you sure use a lot of words.'],
 rival:['{name}, save a little luck for the rest of us!','Well played, {name}. I tip my hat.','{name} is putting on a show tonight.','Looks like {name} owns the ranch now.']
 }
};
const last={};function line(who,kind,name=''){const pool=lines[who]?.[kind]||[];if(!pool.length)return '';const key=who+kind;let i=Math.floor(Math.random()*pool.length);if(pool.length>1&&last[key]===i)i=(i+1)%pool.length;last[key]=i;return pool[i].replaceAll('{name}',name)}
module.exports={line,lines};
