// quests.js — Story, side quests, dialogues and Sorting for the Hogwarts open-world game.
// All dialogue is original writing in the spirit of the characters (no verbatim book quotes).
// Place ids: courtyard | greatHall | library | classroom | hogsmeade | forest | lake |
//            quidditch | dormitory | corridor | dungeon | greenhouse
// Quest types: talk | goto | collect | cast | duel | fly | brew | quidditch | stealth | examine

// Helper: dlg('hagrid', 'Line one.', 'player', 'Line two.') -> [{speaker, text}, ...]
function dlg(...pairs) {
  const out = [];
  for (let i = 0; i + 1 < pairs.length; i += 2) out.push({ speaker: pairs[i], text: pairs[i + 1] });
  return out;
}

// ---------------------------------------------------------------------------
// YEAR 1 — main story chain (19 quests, in order)
// ---------------------------------------------------------------------------
export const STORY_QUESTS = [
  {
    id: 'y1-letter', title: 'The Letter and the Alley', year: 1,
    objective: 'Meet Hagrid and buy your school supplies',
    description: 'A letter arrived by owl, sealed with wax and impossible news: you have a place at Hogwarts. Hagrid is taking you shopping for everything a first-year needs — robes, books, a cauldron, and a wand that chooses you back.',
    giver: 'hagrid', place: 'courtyard', type: 'collect', target: 'school-supplies', count: 5,
    reward: { galleons: 10, housePoints: 0, spell: 'lumos', item: 'wand' },
    dialogue: dlg(
      'hagrid', 'There yeh are. Letter in yer hand, eyes like saucers. It\'s real, all of it.',
      'player', 'Magic is real? And I\'m... one of you?',
      'hagrid', 'Yeh are, an\' a fine one yeh\'ll be. Now — Diagon Alley. Stay close, mind the owls.',
      'player', 'What do I need first?',
      'hagrid', 'Robes, books, cauldron, quills... an\' a wand. Ollivander\'ll sort yeh. The wand chooses the wizard, remember.',
      'hagrid', 'An\' take this. Lumos. Point an\' say it when the dark gets ideas.',
    ),
    cutscene: dlg(
      'hagrid', 'Welcome... to the world yeh were born for.',
      'player', 'It\'s bigger on the inside. Everything is.',
    ),
  },
  {
    id: 'y1-platform', title: 'The Train North', year: 1,
    objective: 'Find the platform and board the Hogwarts Express',
    description: 'King\'s Cross is packed with Muggles who must not see you vanish through a brick barrier. Find the right wall, run at it without flinching, and claim a compartment before the whistle blows.',
    giver: 'ron', place: 'corridor', type: 'goto', target: 'hogwarts-express', count: 1,
    reward: { galleons: 5, housePoints: 0, item: 'chocolate-frog' },
    dialogue: dlg(
      'ron', 'First year? Yeah, me too. The barrier\'s just there — best do it at a bit of a run.',
      'player', 'Straight at the wall? That\'s the plan?',
      'ron', 'Trust me. My brothers do it every year. Well — Fred and George mostly do it showing off.',
      'player', 'If I bounce off, I\'m blaming you.',
      'ron', 'Fair. Come on, the trolley witch does the best pumpkin pasties. I\'ll save you a seat.',
    ),
  },
  {
    id: 'y1-sorting', title: 'The Sorting', year: 1,
    objective: 'Be Sorted into your Hogwarts house',
    description: 'Four long tables, a thousand floating candles, and one very old hat that can see inside your head. Professor McGonagall is calling names. Yours is coming.',
    giver: 'mcgonagall', place: 'greatHall', type: 'talk', target: 'sorting-hat', count: 1,
    reward: { galleons: 0, housePoints: 10, item: 'house-scarf' },
    dialogue: dlg(
      'mcgonagall', 'When I call your name, you will come forward, sit on the stool, and place the hat upon your head.',
      'player', 'What if it can\'t decide?',
      'mcgonagall', 'Then it will take its time. The hat has never yet been wrong, however long it deliberates.',
      'hermione', 'I\'ve read all about the houses. I do hope it\'s Gryffindor. Or Ravenclaw. Either would be fine, really.',
      'ron', 'My whole family\'s Gryffindor. Imagine if I got Slytherin. Mum\'d never recover.',
      'mcgonagall', 'Quiet now. The ceremony is about to begin.',
    ),
    cutscene: dlg(
      'dumbledore', 'Welcome to Hogwarts. May your year be full of learning — and only a reasonable amount of trouble.',
    ),
  },
  {
    id: 'y1-charms', title: 'Wingardium Leviosa', year: 1,
    objective: 'Make your feather float in Charms class',
    description: 'Professor Flitwick stands on a pile of books so the class can see him. Swish and flick, mind the pronunciation, and try not to set anything on fire. Again.',
    giver: 'flitwick', place: 'classroom', type: 'cast', target: 'feather', count: 3,
    reward: { galleons: 5, housePoints: 10, spell: 'wingardiumLeviosa' },
    dialogue: dlg(
      'flitwick', 'Now, don\'t forget the wrist movement. Swish and flick, everyone. Swish and flick!',
      'player', 'Wingardium Leviosa!',
      'hermione', 'It\'s Levi-O-sa, not Levio-SA. Honestly, the stress matters.',
      'ron', 'You do it then, if you\'re so clever.',
      'hermione', 'Wingardium Leviosa. See? Up it goes.',
      'flitwick', 'Splendid! Ten points. The rest of you — feathers up, chins up, try again!',
    ),
  },
  {
    id: 'y1-potions', title: 'Bottled Fame', year: 1,
    objective: 'Brew a Cure for Boils without melting your cauldron',
    description: 'The dungeon classroom is cold, the jars on the shelves are unsettling, and Professor Snape has already decided he dislikes you. Follow the recipe exactly. Exactly.',
    giver: 'snape', place: 'dungeon', type: 'brew', target: 'cure-for-boils', count: 1,
    reward: { galleons: 5, housePoints: 5, item: 'cure-for-boils' },
    dialogue: dlg(
      'snape', 'There will be no foolish wand-waving in this class. I can teach you to bottle fame and brew glory — if you are not the usual dunderheads.',
      'player', 'Where do I start, Professor?',
      'snape', 'With the instructions. On the board. A novel concept for some.',
      'hermione', 'Crushed snake fangs first, then the horned slugs. And take it off the fire before the porcupine quills.',
      'snape', '...Acceptable. Do not let it go to your head.',
    ),
  },
  {
    id: 'y1-transfiguration', title: 'Matches into Needles', year: 1,
    objective: 'Transfigure a match into a needle',
    description: 'Professor McGonagall turned her desk into a pig and back before you had even sat down. Transfiguration is some of the most complex magic you will learn — and she does not tolerate messing about.',
    giver: 'mcgonagall', place: 'classroom', type: 'cast', target: 'match', count: 3,
    reward: { galleons: 5, housePoints: 10, spell: 'transfigure' },
    dialogue: dlg(
      'mcgonagall', 'Transfiguration is exacting work. Anyone who fools around in my class will leave and not come back. Is that clear?',
      'player', 'Clear, Professor.',
      'mcgonagall', 'Good. Visualise the needle. Silver, sharp, complete. Then cast.',
      'ron', 'Mine went pointy. Sort of. It\'s a match with ambitions.',
      'mcgonagall', 'Progress, Mr Weasley. Yours, however — a proper needle. Well done.',
    ),
  },
  {
    id: 'y1-dada', title: 'Defence Against the Dark Arts', year: 1,
    objective: 'Learn the Knockback Jinx in Professor Quirrell\'s class',
    description: 'The classroom smells of garlic, which Professor Quirrell insists wards off vampires. Behind the stammer, though, the defensive spells are real — and one day you may need them.',
    giver: 'quirrell', place: 'classroom', type: 'cast', target: 'training-dummy', count: 3,
    reward: { galleons: 5, housePoints: 5, spell: 'flipendo' },
    dialogue: dlg(
      'quirrell', 'T-today we p-practise the Knockback Jinx. F-flipendo. A s-simple spell, but effective.',
      'player', 'Like this, Professor? Flipendo!',
      'quirrell', 'Y-yes! Very good. A-again, please. The d-dummy can take it.',
      'draco', 'Careful. Wouldn\'t want to knock yourself over, would we?',
      'quirrell', 'Th-that will do, Mr Malfoy. Class dismissed. D-do read chapter four.',
    ),
  },
  {
    id: 'y1-flying', title: 'Up!', year: 1,
    objective: 'Complete your first flying lesson',
    description: 'Madam Hooch has yellow, hawk-like eyes and no patience for showing off. Hold your hand over the broom, say "Up!" like you mean it, and whatever you do — do not fall off.',
    giver: 'hooch', place: 'quidditch', type: 'fly', target: 'training-rings', count: 5,
    reward: { galleons: 10, housePoints: 10, item: 'school-broom' },
    dialogue: dlg(
      'hooch', 'Well, what are you all waiting for? Stand by your broom, hold out your hand, and say "Up!"',
      'player', 'Up!',
      'hooch', 'Good grip. Now mount, kick off gently, hover, and come back down. Gently.',
      'neville', 'Mine keeps rolling away. I think it can smell fear.',
      'draco', 'Some of us have been flying for years. This is hardly a lesson.',
      'hooch', 'Then you can demonstrate a controlled landing, Mr Malfoy. Everyone else — through the rings!',
    ),
  },
  {
    id: 'y1-troll', title: 'Troll in the Dungeon', year: 1,
    objective: 'Rescue Hermione from the mountain troll',
    description: 'A troll is loose in the castle and Hermione, who stormed off after Charms, does not know. Twelve feet of grey muscle, a club the size of a tree — and it has found her first.',
    giver: 'hermione', place: 'corridor', type: 'duel', target: 'mountain-troll', count: 1,
    reward: { galleons: 15, housePoints: 20, spell: 'stupefy' },
    dialogue: dlg(
      'hermione', 'Oh no. Oh no no no. That is a troll. That is a very large troll.',
      'player', 'Hermione, behind me! Ron — distract it!',
      'ron', 'Oi! Pea-brain! Over here!',
      'hermione', 'The club — levitate the club! Swish and flick!',
      'ron', 'Wingardium Leviosa!',
      'player', 'It worked. It actually worked.',
      'hermione', 'Thank you. Both of you. I... I\'m sorry about earlier.',
    ),
    cutscene: dlg(
      'mcgonagall', 'What on earth were you thinking? You could have been killed.',
      'hermione', 'It was my fault, Professor. I went looking for it. They came to save me.',
      'mcgonagall', '...Then I award points for sheer dumb luck. And courage. Mostly luck.',
    ),
  },
  {
    id: 'y1-quidditch', title: 'The First Match', year: 1,
    objective: 'Play your first Quidditch match and catch the Snitch',
    description: 'The whole school is in the stands, the Slytherins are playing dirty, and your broom has started bucking like it wants you dead. Somebody is jinxing it. Catch the Snitch anyway.',
    giver: 'harry', place: 'quidditch', type: 'quidditch', target: 'golden-snitch', count: 1,
    reward: { galleons: 25, housePoints: 30, item: 'golden-snitch' },
    dialogue: dlg(
      'harry', 'First match nerves? Mine too. Just watch for Bludgers and don\'t swallow the Snitch.',
      'player', 'That\'s oddly specific advice.',
      'ron', 'Your broom\'s bucking! Someone\'s jinxing it — look, Snape\'s muttering!',
      'hermione', 'I\'ll handle it. Keep flying!',
      'player', 'I can see it — gold, by the goalposts. Going for it!',
    ),
  },
  {
    id: 'y1-norbert', title: 'Norbert the Dragon', year: 1,
    objective: 'Help Hagrid with his illegal dragon',
    description: 'Hagrid won a dragon egg off a stranger in a pub and has been hatching it in his fireplace. Norbert is adorable, illegal, and growing fast. He needs a new home — quietly.',
    giver: 'hagrid', place: 'courtyard', type: 'examine', target: 'norbert', count: 1,
    reward: { galleons: 10, housePoints: 0, item: 'dragon-scale' },
    dialogue: dlg(
      'hagrid', 'Shh! Keep yer voice down. He\'s only just hatched. Isn\'t he beautiful?',
      'player', 'Hagrid, that\'s a Norwegian Ridgeback. In a wooden hut.',
      'hagrid', 'He knows his mummy, look. Norbert! Norbert, where\'s Mummy?',
      'ron', 'He bit me. Twice. Charlie works with dragons in Romania — he could take him.',
      'hagrid', 'Romania... Aye. Reckon it\'s for the best. But we\'ll need ter move him at night, up the tower.',
      'player', 'Midnight, then. And Hagrid — no more pub eggs.',
    ),
  },
  {
    id: 'y1-forest', title: 'Detention in the Forest', year: 1,
    objective: 'Search the Forbidden Forest with Hagrid and Fang',
    description: 'Detention means following Hagrid into the Forbidden Forest at night, tracking something that has been killing unicorns. Stay on the path. If you find trouble, send up sparks.',
    giver: 'hagrid', place: 'forest', type: 'stealth', target: 'unicorn-trail', count: 3,
    reward: { galleons: 10, housePoints: 0, spell: 'periculum' },
    dialogue: dlg(
      'hagrid', 'Right. Something\'s been hurtin\' the unicorns. We follow the trail, we find what\'s doin\' it.',
      'draco', 'We can\'t go in there at night. There are — things. Werewolves, probably.',
      'hagrid', 'Yeh\'ll be with Fang an\' me. Scared, Malfoy?',
      'player', 'The trail splits here. Silver blood on the leaves.',
      'hagrid', 'Stay close now. An\' whatever yeh see... don\'t run off alone.',
    ),
    cutscene: dlg(
      'player', 'That hooded figure — it was drinking the unicorn\'s blood.',
      'hagrid', 'Aye. An\' there\'s only one thing that\'d do that ter stay alive. Yeh did well gettin\' out.',
    ),
  },
  {
    id: 'y1-fluffy', title: 'Music for Fluffy', year: 1,
    objective: 'Get past Fluffy, the three-headed dog',
    description: 'The Philosopher\'s Stone is hidden below the third-floor trapdoor, and someone is going after it tonight. First obstacle: Fluffy. Hagrid let slip that music sends him straight to sleep.',
    giver: 'harry', place: 'corridor', type: 'cast', target: 'fluffy', count: 1,
    reward: { galleons: 10, housePoints: 10, item: 'wooden-flute' },
    dialogue: dlg(
      'harry', 'Snape — or whoever it is — is going for the Stone tonight. We have to get there first.',
      'hermione', 'The trapdoor is guarded by Fluffy. Three heads, all teeth.',
      'ron', 'Hagrid said music puts him to sleep. Play the flute, keep playing, and don\'t stop.',
      'player', 'And if he wakes up?',
      'ron', 'Then we run very fast and I scream very loudly. Deal?',
    ),
  },
  {
    id: 'y1-devils-snare', title: 'Devil\'s Snare', year: 1,
    objective: 'Escape the Devil\'s Snare',
    description: 'The drop through the trapdoor ends in a soft, writhing bed of vines that tightens the more you struggle. Hermione remembers Herbology. Fire — but there is no wood down here.',
    giver: 'hermione', place: 'dungeon', type: 'cast', target: 'devils-snare', count: 3,
    reward: { galleons: 10, housePoints: 10, spell: 'incendio' },
    dialogue: dlg(
      'hermione', 'Stop moving! This is Devil\'s Snare — it strangles you faster if you fight it.',
      'ron', 'Oh, I\'m so glad we know what it\'s called, that\'s a great help!',
      'hermione', 'It likes the dark and the damp. We need fire!',
      'player', 'There\'s no wood down here, Hermione!',
      'hermione', '...Are you a witch or not? Incendio! Bluebell flames — cast it!',
    ),
  },
  {
    id: 'y1-keys', title: 'The Flying Keys', year: 1,
    objective: 'Catch the right key from the swarm',
    description: 'A chamber full of jewel-bright winged keys, one locked door, and a couple of old broomsticks. The right key is big, silver, and already has a bent wing from being caught before.',
    giver: 'harry', place: 'dungeon', type: 'fly', target: 'winged-key', count: 1,
    reward: { galleons: 15, housePoints: 10, item: 'silver-key' },
    dialogue: dlg(
      'harry', 'They\'re not birds. They\'re keys. Hundreds of them.',
      'ron', 'And that door\'s locked. Of course it is. Nothing down here is ever simple.',
      'hermione', 'Alohomora didn\'t work. We need the actual key — big, silver, old-fashioned.',
      'player', 'There — that one\'s wing is bent. Someone\'s caught it before. Grab a broom!',
      'harry', 'On three we dive. One... two...',
    ),
  },
  {
    id: 'y1-chess', title: 'Wizard Chess', year: 1,
    objective: 'Win across the giant chessboard',
    description: 'The next chamber is a chessboard the size of a hall, and the pieces are taller than you are. Ron is the best player here — but winning means some pieces have to be sacrificed.',
    giver: 'ron', place: 'dungeon', type: 'examine', target: 'chessboard', count: 4,
    reward: { galleons: 15, housePoints: 15, item: 'chess-knight' },
    dialogue: dlg(
      'ron', 'It\'s a chess game. We have to play our way across. I\'ll be a knight.',
      'hermione', 'Ron, these pieces smash each other. Look at the rubble.',
      'ron', 'I know. That\'s why I\'m directing. Player — you take that square. Hermione, castle.',
      'player', 'What happens to the pieces that get taken?',
      'ron', 'Don\'t think about it. Just play. Knight to H3!',
    ),
    cutscene: dlg(
      'ron', 'I\'ve got to be taken. It\'s the only move. You checkmate the king, then go on without me.',
      'player', 'Ron — no!',
      'ron', 'It\'s chess. You\'ve got to make sacrifices. Do it!',
    ),
  },
  {
    id: 'y1-potions-riddle', title: 'The Potions Riddle', year: 1,
    objective: 'Solve Snape\'s potions riddle',
    description: 'Seven bottles, a wall of purple fire behind you and black fire ahead. Only one bottle gets you forward, one gets you back, and the rest are nettle wine or poison. Logic, not magic, wins here.',
    giver: 'hermione', place: 'dungeon', type: 'examine', target: 'potion-bottles', count: 7,
    reward: { galleons: 15, housePoints: 15, item: 'forward-potion' },
    dialogue: dlg(
      'hermione', 'Brilliant. This isn\'t magic, it\'s logic. A puzzle. Most great wizards haven\'t got an ounce of it.',
      'player', 'Seven bottles. Three poison, two wine, one forward, one back.',
      'hermione', 'Read the riddle again. Carefully. Every line is a clue.',
      'player', 'The smallest bottle. That\'s the one that goes forward. There\'s only enough for one.',
      'hermione', 'Then I go back for Ron and send an owl to Dumbledore. You go on. Be careful.',
    ),
  },
  {
    id: 'y1-mirror', title: 'The Mirror of Erised', year: 1,
    objective: 'Face Quirrell before the Mirror',
    description: 'It was never Snape. Professor Quirrell stands before the Mirror of Erised, and something far worse is speaking from beneath his turban. The Stone is in your pocket. Keep it there.',
    giver: 'dumbledore', place: 'dungeon', type: 'duel', target: 'quirrell', count: 1,
    reward: { galleons: 50, housePoints: 50, spell: 'expelliarmus', item: 'philosophers-stone' },
    dialogue: dlg(
      'quirrell', 'You. I wondered whether I\'d be meeting you here. No more stammering, you see. It was... useful.',
      'player', 'It was you. The troll, the broom — all of it was you.',
      'quirrell', 'Snape made such a convenient suspect. Now — the Mirror. I see the Stone, but how do I get it?',
      'player', 'You don\'t. Not while I\'m standing here.',
      'quirrell', 'Then we shall see what my master makes of you. Come here, child.',
    ),
    cutscene: dlg(
      'dumbledore', 'You did very well, down there. The Stone will be destroyed. Nicolas and Perenelle have enough Elixir to set their affairs in order.',
      'player', 'But then they\'ll die.',
      'dumbledore', 'To the well-organised mind, death is but the next great adventure. Rest now. You have earned it.',
    ),
  },
  {
    id: 'y1-house-cup', title: 'The House Cup', year: 1,
    objective: 'Attend the end-of-year feast',
    description: 'The Great Hall is decked in the winning house colours — for now. Dumbledore has some last-minute points to award, and the whole school is holding its breath.',
    giver: 'dumbledore', place: 'greatHall', type: 'talk', target: 'dumbledore', count: 1,
    reward: { galleons: 30, housePoints: 50, item: 'house-cup-trophy' },
    dialogue: dlg(
      'dumbledore', 'Another year gone. And now, the House Cup needs awarding.',
      'ron', 'Slytherin\'s won it seven years running. The hall\'s already green.',
      'dumbledore', 'However — recent events must be taken into account. Points for courage, for cool logic, and for the best-played game of chess this school has seen in many years.',
      'hermione', 'He\'s adding them up. We\'re... we might actually—',
      'dumbledore', 'And finally: it takes a great deal of bravery to stand up to your enemies, but a great deal more to stand up to your friends.',
      'player', 'Neville. He means Neville. We\'ve won!',
    ),
    cutscene: dlg(
      'dumbledore', 'Which means we need a little change of decoration.',
      'hagrid', 'Yeh did it. Knew yeh would. See yeh next year, eh?',
    ),
  },
];

// ---------------------------------------------------------------------------
// YEARS 2–7 — outline chain (3 quests per year, 18 total)
// ---------------------------------------------------------------------------
export const YEARS_2_7 = [
  // Year 2 — Chamber of Secrets
  {
    id: 'y2-dobby', title: 'A Warning in the Bedroom', year: 2,
    objective: 'Hear out the house-elf Dobby',
    description: 'A house-elf has appeared in your bedroom to warn you not to return to Hogwarts. Terrible things are planned, he says — then he drops a pudding on the guests.',
    giver: 'dobby', place: 'dormitory', type: 'talk', target: 'dobby', count: 1,
    reward: { galleons: 5, housePoints: 0, item: 'sock' },
    dialogue: dlg(
      'dobby', 'Harry Potter must not go back to Hogwarts! There is a plot, a terrible plot!',
      'player', 'Who\'s plotting? Tell me who!',
      'dobby', 'Dobby cannot say. Dobby must punish himself for coming at all!',
      'player', 'Stop hitting yourself with the lamp!',
    ),
  },
  {
    id: 'y2-duelling', title: 'The Duelling Club', year: 2,
    objective: 'Duel Draco and learn Expelliarmus',
    description: 'Lockhart and Snape are running a duelling club. Draco has volunteered you as his opponent, and a snake is about to make everything much worse.',
    giver: 'snape', place: 'greatHall', type: 'duel', target: 'draco', count: 1,
    reward: { galleons: 10, housePoints: 10, spell: 'expelliarmus' },
    dialogue: dlg(
      'snape', 'Expelliarmus. The Disarming Charm. Even Professor Lockhart should manage it.',
      'draco', 'Scared, Potter?',
      'player', 'You wish.',
      'snape', 'Wands at the ready. Three... two... one...',
    ),
  },
  {
    id: 'y2-chamber', title: 'The Chamber of Secrets', year: 2,
    objective: 'Face the basilisk in the Chamber',
    description: 'Ginny has been taken into the Chamber itself. Down the pipe, past the shed skin, a sixty-foot serpent waits — and its gaze kills. Fawkes is coming. So is the sword.',
    giver: 'ginny', place: 'dungeon', type: 'duel', target: 'basilisk', count: 1,
    reward: { galleons: 40, housePoints: 50, item: 'sword-of-gryffindor' },
    dialogue: dlg(
      'player', 'Ginny! Wake up, please wake up.',
      'ron', 'The diary — it\'s been writing back to her all year.',
      'hermione', 'A basilisk. That\'s why people were Petrified through reflections. Don\'t look it in the eye!',
      'player', 'Fawkes! The hat — there\'s something in the hat!',
    ),
  },
  // Year 3 — Prisoner of Azkaban
  {
    id: 'y3-dementor', title: 'Cold on the Train', year: 3,
    objective: 'Survive the dementor on the Hogwarts Express',
    description: 'The train stops in the middle of nowhere. The windows frost over, the lamps die, and something tall and hooded glides into your compartment, breathing in every happy thought you own.',
    giver: 'lupin', place: 'corridor', type: 'cast', target: 'dementor', count: 1,
    reward: { galleons: 10, housePoints: 10, item: 'chocolate' },
    dialogue: dlg(
      'ron', 'Why has the train stopped? We can\'t be there yet.',
      'hermione', 'It\'s gone cold. Look at the windows — ice.',
      'lupin', 'Quiet. None of you move. That is a dementor, searching the train for Sirius Black.',
      'player', 'I can hear screaming. Someone screaming...',
      'lupin', 'Eat this. Chocolate. It helps, trust me.',
    ),
  },
  {
    id: 'y3-patronus', title: 'Expecto Patronum', year: 3,
    objective: 'Learn the Patronus Charm with Professor Lupin',
    description: 'The Patronus is advanced magic, well beyond OWL level, but Lupin agrees to teach you. Choose a powerful happy memory, hold it with everything you have, and cast.',
    giver: 'lupin', place: 'classroom', type: 'cast', target: 'boggart-dementor', count: 3,
    reward: { galleons: 15, housePoints: 20, spell: 'expectoPatronum' },
    dialogue: dlg(
      'lupin', 'The Patronus is a guardian, made of your happiest memory. The stronger the memory, the stronger the shield.',
      'player', 'Expecto Patronum!',
      'lupin', 'Silver vapour. A start. Again — and this time, really feel it.',
      'player', 'Expecto... Patronum!',
      'lupin', 'Excellent. That would drive back a real dementor. I am very impressed.',
    ),
  },
  {
    id: 'y3-shack', title: 'The Shrieking Shack', year: 3,
    objective: 'Confront Sirius Black and learn the truth',
    description: 'A huge black dog has dragged Ron beneath the Whomping Willow. In the Shrieking Shack, twelve years of lies come apart: the traitor was never Sirius. He was Scabbers.',
    giver: 'sirius', place: 'hogsmeade', type: 'talk', target: 'sirius', count: 1,
    reward: { galleons: 20, housePoints: 20, item: 'marauders-map' },
    dialogue: dlg(
      'sirius', 'I never betrayed them. I would have died before I betrayed James and Lily.',
      'ron', 'Scabbers? What\'s Scabbers got to do with anything?',
      'lupin', 'Everything, Ron. Peter Pettigrew has been hiding as your rat for twelve years.',
      'player', 'You\'re my godfather. I could... live with you?',
      'sirius', 'Once my name is cleared. If you wanted. No pressure, of course.',
    ),
  },
  // Year 4 — Goblet of Fire
  {
    id: 'y4-goblet', title: 'The Goblet of Fire', year: 4,
    objective: 'Survive the selection of champions',
    description: 'The Triwizard Tournament has come to Hogwarts, with Beauxbatons and Durmstrang in residence. The Goblet chooses three champions. Then it spits out a fourth name: yours.',
    giver: 'dumbledore', place: 'greatHall', type: 'examine', target: 'goblet-of-fire', count: 1,
    reward: { galleons: 10, housePoints: 0, item: 'tournament-robes' },
    dialogue: dlg(
      'dumbledore', 'The Goblet of Fire. Those who wish to enter must write their name and drop it in before Thursday night.',
      'fred', 'Age line. Ha! An Aging Potion will fool that easily.',
      'george', 'We\'ll split the thousand Galleons. Mostly.',
      'dumbledore', 'And the fourth champion... is Harry Potter.',
      'ron', 'You put your name in. You didn\'t even tell me.',
    ),
  },
  {
    id: 'y4-dragon', title: 'The First Task', year: 4,
    objective: 'Steal the golden egg from the Hungarian Horntail',
    description: 'Dragons. The first task is dragons, and you have drawn the worst of the lot. Moody suggests playing to your strengths: you are a great flier. Summon your broom.',
    giver: 'moody', place: 'quidditch', type: 'fly', target: 'golden-egg', count: 1,
    reward: { galleons: 30, housePoints: 30, spell: 'accio', item: 'golden-egg' },
    dialogue: dlg(
      'moody', 'Play to your strengths, Potter. What are you best at?',
      'player', 'Flying. But I\'m not allowed a broom, only a wand.',
      'moody', 'Then get your broom with your wand. Accio. Simple.',
      'hermione', 'Accio Firebolt! Practise until you can do it in your sleep.',
      'player', 'It\'s coming. It\'s actually coming. Right — egg, here I come.',
    ),
  },
  {
    id: 'y4-graveyard', title: 'Flesh, Blood and Bone', year: 4,
    objective: 'Escape the graveyard and bring Cedric home',
    description: 'The Triwizard Cup was a Portkey. In a dark graveyard, Wormtail performs a ritual twelve years in the making, and Lord Voldemort rises again. Grab the Cup. Take Cedric\'s body. Run.',
    giver: 'cedric', place: 'forest', type: 'duel', target: 'voldemort', count: 1,
    reward: { galleons: 0, housePoints: 50, item: 'triwizard-cup' },
    dialogue: dlg(
      'cedric', 'Together? On three. One... two... three!',
      'player', 'Cedric, get back to the Cup! It\'s a trap!',
      'voldemort', 'Harry Potter. The boy who lived. Come to die.',
      'player', 'Expelliarmus!',
      'dumbledore', 'He is back. Whatever the Ministry says, you must believe me: Voldemort has returned.',
    ),
  },
  // Year 5 — Order of the Phoenix
  {
    id: 'y5-umbridge', title: 'I Must Not Tell Lies', year: 5,
    objective: 'Endure detention with Professor Umbridge',
    description: 'The Ministry has installed Dolores Umbridge at Hogwarts, and she does not believe Voldemort is back. Her detentions involve a special quill that writes in something other than ink.',
    giver: 'umbridge', place: 'classroom', type: 'stealth', target: 'blood-quill', count: 3,
    reward: { galleons: 0, housePoints: 0, item: 'murtlap-essence' },
    dialogue: dlg(
      'umbridge', 'You will write: I must not tell lies. As many times as it takes for the message to sink in.',
      'player', 'There\'s no ink.',
      'umbridge', 'Oh, you won\'t need ink. Hem, hem.',
      'hermione', 'That\'s barbaric. She\'s torturing you. We have to tell someone.',
      'player', 'No. I won\'t give her the satisfaction.',
    ),
  },
  {
    id: 'y5-da', title: 'Dumbledore\'s Army', year: 5,
    objective: 'Teach defensive magic in the Room of Requirement',
    description: 'Umbridge refuses to teach practical defence, so the students will teach themselves. The Room of Requirement provides cushions, books, and secrecy. Twenty-eight names on the list.',
    giver: 'hermione', place: 'corridor', type: 'cast', target: 'training-dummies', count: 5,
    reward: { galleons: 15, housePoints: 20, spell: 'stupefy', item: 'da-coin' },
    dialogue: dlg(
      'hermione', 'We need a proper teacher. Someone who has actually faced the Dark Arts. You.',
      'neville', 'I\'ve never been much good at spells. But I want to learn. I really do.',
      'luna', 'The Room is quite wonderful, isn\'t it? It knows what we need.',
      'player', 'Expelliarmus first. It saved my life last year. Pair up, everyone.',
    ),
  },
  {
    id: 'y5-ministry', title: 'The Department of Mysteries', year: 5,
    objective: 'Rescue Sirius and protect the prophecy',
    description: 'A vision shows Sirius tortured in the Department of Mysteries. It is a trap, of course — Death Eaters, a glass sphere with your name on it, and a veil that whispers.',
    giver: 'sirius', place: 'dungeon', type: 'duel', target: 'death-eaters', count: 5,
    reward: { galleons: 20, housePoints: 30, item: 'prophecy-orb' },
    dialogue: dlg(
      'luna', 'Row ninety-seven. That\'s where your vision showed him.',
      'player', 'He\'s not here. It was a trick to get me to the prophecy.',
      'draco', 'Hand it over, Potter, and no one needs to get hurt.',
      'sirius', 'Get away from my godson.',
      'dumbledore', 'It was foolish to come here tonight, Tom. The Aurors are on their way.',
    ),
  },
  // Year 6 — Half-Blood Prince
  {
    id: 'y6-slughorn', title: 'The Slug Club', year: 6,
    objective: 'Win Felix Felicis in Slughorn\'s Potions class',
    description: 'Professor Slughorn collects talented students like trophies. Brew the best Draught of Living Death — the Half-Blood Prince\'s annotated textbook may help — and win a bottle of liquid luck.',
    giver: 'slughorn', place: 'dungeon', type: 'brew', target: 'draught-of-living-death', count: 1,
    reward: { galleons: 20, housePoints: 20, item: 'felix-felicis' },
    dialogue: dlg(
      'slughorn', 'The student who brews the best potion wins this: Felix Felicis. Liquid luck.',
      'hermione', 'The book says cut the bean. It\'s too slippery to cut!',
      'player', 'The Prince says crush it with the flat of the knife. It works!',
      'slughorn', 'Merlin\'s beard, it\'s perfect. One drop would kill us all. The Felix is yours.',
    ),
  },
  {
    id: 'y6-memory', title: 'The Memory', year: 6,
    objective: 'Get Slughorn\'s true memory of Tom Riddle',
    description: 'Dumbledore needs the memory Slughorn is too ashamed to give: what he told young Tom Riddle about Horcruxes. A little liquid luck and a dead spider might loosen his tongue.',
    giver: 'dumbledore', place: 'greenhouse', type: 'talk', target: 'slughorn', count: 1,
    reward: { galleons: 15, housePoints: 20, item: 'slughorn-memory' },
    dialogue: dlg(
      'dumbledore', 'Without that memory, we are blind. You are the one person who can get it, Harry.',
      'slughorn', 'I know why you\'re here. I cannot give you what you want. I am not proud of it.',
      'player', 'Be brave, Professor. Be brave like my mother. Otherwise you disgrace her.',
      'slughorn', '...Very well. Take it. And God forgive me.',
    ),
  },
  {
    id: 'y6-tower', title: 'The Astronomy Tower', year: 6,
    objective: 'Witness the fall of Dumbledore',
    description: 'The cave, the locket, the poisoned water — and then the Dark Mark over the castle. Frozen beneath the Invisibility Cloak, you watch Snape raise his wand on the tower.',
    giver: 'dumbledore', place: 'corridor', type: 'examine', target: 'astronomy-tower', count: 1,
    reward: { galleons: 0, housePoints: 0, item: 'fake-locket' },
    dialogue: dlg(
      'dumbledore', 'Severus... please.',
      'snape', 'Avada Kedavra.',
      'player', 'No! He trusted you! Dumbledore trusted you!',
      'snape', 'You dare use my own spells against me, Potter? Yes. I am the Half-Blood Prince.',
      'hermione', 'We\'re not coming back next year, are we? We\'re going with you. Wherever you go.',
    ),
  },
  // Year 7 — Deathly Hallows
  {
    id: 'y7-hunt', title: 'The Horcrux Hunt', year: 7,
    objective: 'Find and destroy the remaining Horcruxes',
    description: 'No Hogwarts this year. A tent, a locket that whispers poison, and a list of soul fragments to hunt down: the cup, the diadem, the snake. Ron, Hermione, and you against the dark.',
    giver: 'hermione', place: 'forest', type: 'collect', target: 'horcruxes', count: 3,
    reward: { galleons: 30, housePoints: 30, item: 'sword-of-gryffindor' },
    dialogue: dlg(
      'hermione', 'We take turns wearing the locket. No one wears it for long. It... affects you.',
      'ron', 'It affects me most, doesn\'t it? It knows exactly what to say.',
      'player', 'The sword can destroy them. We just have to find it first.',
      'luna', 'You\'re not alone, you know. Even when it feels that way. We\'re all still fighting.',
    ),
  },
  {
    id: 'y7-gringotts', title: 'The Dragon of Gringotts', year: 7,
    objective: 'Break into Bellatrix\'s vault and escape',
    description: 'Hufflepuff\'s cup sits in the most secure vault in Gringotts, guarded by a half-blind dragon. Polyjuice, an Imperius Curse, and a very improvised escape plan.',
    giver: 'griphook', place: 'dungeon', type: 'stealth', target: 'hufflepuff-cup', count: 1,
    reward: { galleons: 100, housePoints: 30, item: 'hufflepuff-cup' },
    dialogue: dlg(
      'griphook', 'The sword for my help. That is the deal, Potter. Goblins keep their bargains.',
      'hermione', 'I look like her. I sound like her. This is horrible.',
      'ron', 'The dragon\'s awake. The dragon is definitely awake!',
      'player', 'Relashio! Everyone on its back — we\'re flying out!',
    ),
  },
  {
    id: 'y7-battle', title: 'The Battle of Hogwarts', year: 7,
    objective: 'Defend Hogwarts and face Voldemort for the last time',
    description: 'The castle is a fortress, the statues march to war, and the last Horcrux is closer than anyone knew. It ends where it began: at Hogwarts, at dawn, with one spell each.',
    giver: 'mcgonagall', place: 'courtyard', type: 'duel', target: 'voldemort', count: 1,
    reward: { galleons: 200, housePoints: 100, spell: 'expectoPatronum', item: 'elder-wand' },
    dialogue: dlg(
      'mcgonagall', 'Piertotum Locomotor! Hogwarts is threatened. Man the boundaries, protect us, do your duty to our school!',
      'neville', 'I\'ll join you when hell freezes over. Dumbledore\'s Army!',
      'player', 'The wand was never yours, Tom. It answers to Draco. And I disarmed Draco.',
      'voldemort', 'Avada Kedavra!',
      'player', 'Expelliarmus!',
    ),
    cutscene: dlg(
      'dumbledore', 'Of course it is happening inside your head, Harry. But why on earth should that mean it is not real?',
      'player', 'It\'s over. It\'s really over. Let\'s go home.',
    ),
  },
];

// ---------------------------------------------------------------------------
// SIDE QUESTS (18)
// ---------------------------------------------------------------------------
export const SIDE_QUESTS = [
  {
    id: 'side-toad', title: 'Trevor Has Escaped Again', year: 1,
    objective: 'Find Neville\'s toad, Trevor',
    description: 'Trevor the toad has made another bid for freedom. Neville is beside himself. Check the courtyard puddles, the greenhouse, anywhere damp and toad-shaped.',
    giver: 'neville', place: 'courtyard', type: 'collect', target: 'trevor', count: 1,
    reward: { galleons: 5, housePoints: 5, item: 'chocolate-frog' },
    dialogue: dlg(
      'neville', 'I\'ve lost Trevor again. Gran will kill me. He was here a minute ago!',
      'player', 'Where does he usually hide?',
      'neville', 'Somewhere wet. Last time he was in a suit of armour\'s helmet. Full of rainwater.',
      'hermione', 'We\'ll help you look, Neville. Start by the fountain.',
    ),
  },
  {
    id: 'side-frog-cards', title: 'The Card Collection', year: 1,
    objective: 'Collect 5 Chocolate Frog cards for Ron',
    description: 'Ron is missing Agrippa and Ptolemy and has strong opinions about it. Chocolate Frogs are sold around the castle — catch the frogs, keep the cards.',
    giver: 'ron', place: 'greatHall', type: 'collect', target: 'chocolate-frog-card', count: 5,
    reward: { galleons: 10, housePoints: 0, item: 'agrippa-card' },
    dialogue: dlg(
      'ron', 'I\'ve got about five hundred cards, but I haven\'t got Agrippa or Ptolemy.',
      'player', 'Five hundred? That\'s dedication.',
      'ron', 'It\'s a collection, not an obsession. Whatever Hermione says.',
      'hermione', 'It is absolutely an obsession.',
    ),
  },
  {
    id: 'side-prank', title: 'A Small Prank', year: 1,
    objective: 'Plant a Dungbomb outside Filch\'s office',
    description: 'Fred and George need a volunteer with clean hands and a fast pair of legs. The Dungbomb goes by Filch\'s door; you go the other way. Quickly.',
    giver: 'fred', place: 'corridor', type: 'stealth', target: 'dungbomb-spot', count: 1,
    reward: { galleons: 8, housePoints: 0, item: 'dungbomb' },
    dialogue: dlg(
      'fred', 'We need someone Filch doesn\'t suspect yet. That\'s you. Congratulations.',
      'george', 'One Dungbomb, outside his office, fuse lit, then run like the wind.',
      'player', 'And if he catches me?',
      'fred', 'Then you\'re a hero. A hero in detention, but a hero.',
    ),
  },
  {
    id: 'side-luna-creatures', title: 'Creatures of the Forest Edge', year: 2,
    objective: 'Spot 3 magical creatures with Luna',
    description: 'Luna insists the forest edge is full of creatures nobody else notices. Thestrals, Nargles, maybe a Crumple-Horned Snorkack. Bring an open mind.',
    giver: 'luna', place: 'forest', type: 'examine', target: 'magical-creatures', count: 3,
    reward: { galleons: 8, housePoints: 10, item: 'spectrespecs' },
    dialogue: dlg(
      'luna', 'People hide my things, you know. I think they think it\'s funny. But they always turn up in the end.',
      'player', 'What are we looking for out here?',
      'luna', 'Whatever is looking for us. That\'s usually how it works.',
      'luna', 'There. Did you see? No? Well. They\'re shy.',
    ),
  },
  {
    id: 'side-restricted', title: 'The Restricted Section', year: 1,
    objective: 'Sneak a book from the Restricted Section',
    description: 'Hermione needs a book on Nicolas Flamel that lives behind a rope in the Restricted Section. Madam Pince has eyes like a vulture. The Invisibility Cloak would help.',
    giver: 'hermione', place: 'library', type: 'stealth', target: 'restricted-book', count: 1,
    reward: { galleons: 5, housePoints: 10, item: 'invisibility-cloak' },
    dialogue: dlg(
      'hermione', 'The book we need is in the Restricted Section. We\'d need a teacher\'s note, which we obviously cannot get.',
      'player', 'So we steal it. At night. From under Madam Pince\'s nose.',
      'hermione', 'Borrow it. Without permission. There\'s a difference.',
      'ron', 'There really isn\'t, Hermione.',
    ),
  },
  {
    id: 'side-hogsmeade', title: 'Hogsmeade Shopping', year: 3,
    objective: 'Buy supplies in Hogsmeade village',
    description: 'Honeydukes for sweets, Zonko\'s for jokes, the Three Broomsticks for butterbeer. Ron has a list. It is mostly sweets.',
    giver: 'ron', place: 'hogsmeade', type: 'collect', target: 'hogsmeade-supplies', count: 4,
    reward: { galleons: 12, housePoints: 0, item: 'butterbeer' },
    dialogue: dlg(
      'ron', 'Honeydukes first. Then Zonko\'s. Then butterbeer. It\'s a system.',
      'player', 'Your list is just sweets written four times.',
      'ron', 'It\'s called priorities.',
      'hermione', 'We also need parchment. Actual school supplies, Ronald.',
    ),
  },
  {
    id: 'side-ingredients', title: 'Ingredients for Snape', year: 1,
    objective: 'Gather potion ingredients from the greenhouse',
    description: 'Professor Snape requires fresh ingredients and has chosen you, possibly as punishment. Mandrakes scream, Venomous Tentacula bites. Wear the earmuffs.',
    giver: 'snape', place: 'greenhouse', type: 'collect', target: 'potion-ingredients', count: 6,
    reward: { galleons: 8, housePoints: 10, item: 'bezoar' },
    dialogue: dlg(
      'snape', 'You will collect the following ingredients. Precisely. If you return with the wrong leaves, you will collect them again.',
      'player', 'Yes, Professor.',
      'sprout', 'Earmuffs on for the Mandrakes, dear. Their cry is fatal to anyone who hears it.',
      'neville', 'I fainted last time. Professor Sprout says I\'m getting better at it.',
    ),
  },
  {
    id: 'side-ghost', title: 'Nearly Headless Help', year: 1,
    objective: 'Help Nearly Headless Nick prepare his Deathday Party',
    description: 'Sir Nicholas is celebrating five hundred years of being dead and wants the party to be perfect: rotten food, a ghost orchestra, and a place of honour for you.',
    giver: 'nearlyHeadlessNick', place: 'dungeon', type: 'goto', target: 'deathday-party', count: 3,
    reward: { galleons: 5, housePoints: 5, item: 'ghost-candle' },
    dialogue: dlg(
      'nearlyHeadlessNick', 'My five hundredth Deathday. Half a millennium! You will come, won\'t you?',
      'player', 'Wouldn\'t miss it, Nick. What do ghosts eat at these things?',
      'nearlyHeadlessNick', 'Nothing, but the smell of rotten food is almost like tasting. Almost.',
      'ron', 'Why would anyone celebrate the day they died?',
      'nearlyHeadlessNick', 'Because, young Weasley, the alternative is not celebrating at all.',
    ),
  },
  {
    id: 'side-dobby-socks', title: 'Socks for Dobby', year: 2,
    objective: 'Find mismatched socks for Dobby',
    description: 'Dobby adores socks — the more mismatched, the better. Collect the strangest pairs you can find around the dormitory and make a free elf very happy.',
    giver: 'dobby', place: 'dormitory', type: 'collect', target: 'mismatched-socks', count: 4,
    reward: { galleons: 6, housePoints: 5, item: 'woolly-hat' },
    dialogue: dlg(
      'dobby', 'Dobby loves socks! Dobby has seven now, but they is all the same, which is a tragedy.',
      'player', 'You want them mismatched?',
      'dobby', 'The more different, the better! One with spots, one with stripes — perfection!',
      'hermione', 'I knitted hats for the house-elves too. They keep... not taking them.',
    ),
  },
  {
    id: 'side-owl-post', title: 'Owl Post Mix-Up', year: 1,
    objective: 'Deliver 3 misdirected letters',
    description: 'The morning owls have delivered half the post to the wrong tables. Return the letters to their owners before breakfast ends.',
    giver: 'mcgonagall', place: 'greatHall', type: 'goto', target: 'letter-owners', count: 3,
    reward: { galleons: 6, housePoints: 10, item: 'owl-treat' },
    dialogue: dlg(
      'mcgonagall', 'The owls appear to have had a disagreement with the seating plan. Kindly return these letters.',
      'player', 'This one\'s for Neville. It\'s a Remembrall receipt.',
      'mcgonagall', 'And this is Mr Malfoy\'s. Sweets from home, no doubt. Off you go.',
      'player', 'On it, Professor. Before the toast goes cold.',
    ),
  },
  {
    id: 'side-herbology', title: 'Mandrake Repotting', year: 2,
    objective: 'Repot 4 Mandrakes in the greenhouse',
    description: 'The Mandrakes are outgrowing their pots and getting moody. Earmuffs on, grip firm, and whatever you do, do not listen to them cry.',
    giver: 'sprout', place: 'greenhouse', type: 'collect', target: 'mandrakes', count: 4,
    reward: { galleons: 8, housePoints: 10, item: 'dragon-hide-gloves' },
    dialogue: dlg(
      'sprout', 'Earmuffs on, everyone! Our Mandrakes are still babies, so their cry will only knock you out for a few hours.',
      'neville', 'Only a few hours. That\'s reassuring.',
      'sprout', 'Grip firmly and pull. They don\'t like coming out, but they\'ll thank us later.',
      'player', 'This one just bit my glove.',
    ),
  },
  {
    id: 'side-broom-rings', title: 'Ring Practice', year: 1,
    objective: 'Fly through 8 training rings',
    description: 'Madam Hooch has set a ring course over the pitch. Beat the course cleanly and she might stop calling you a natural disaster on a broom.',
    giver: 'hooch', place: 'quidditch', type: 'fly', target: 'training-rings', count: 8,
    reward: { galleons: 12, housePoints: 10, item: 'broom-polish' },
    dialogue: dlg(
      'hooch', 'Eight rings, one clean run. No showing off, no loop-the-loops.',
      'player', 'What if a loop-the-loop is the fastest way through?',
      'hooch', 'Then I will personally write to your house head. Fly.',
      'player', 'Eight rings, no loops. Got it.',
    ),
  },
  {
    id: 'side-squid', title: 'The Giant Squid', year: 1,
    objective: 'Examine the giant squid at the lake',
    description: 'On warm days the giant squid basks in the shallows and lets students tickle its tentacles. It is, by all accounts, extremely friendly.',
    giver: 'hagrid', place: 'lake', type: 'examine', target: 'giant-squid', count: 1,
    reward: { galleons: 6, housePoints: 5, item: 'squid-ink' },
    dialogue: dlg(
      'hagrid', 'There he is. Big softie, the squid. Lets the kids tickle his tentacles on sunny days.',
      'player', 'He\'s enormous. And he\'s waving.',
      'hagrid', 'Aye, he likes company. Mind yeh don\'t fall in — the merpeople get curious.',
      'player', 'Noted. Tentacle tickling from dry land only.',
    ),
  },
  {
    id: 'side-portrait', title: 'The Fat Lady\'s Password', year: 1,
    objective: 'Learn the new common-room password',
    description: 'The Fat Lady has changed the password again and Neville is locked out in the corridor. Find the new one — and write it down somewhere safe this time.',
    giver: 'neville', place: 'corridor', type: 'examine', target: 'fat-lady-portrait', count: 1,
    reward: { galleons: 5, housePoints: 5, item: 'password-note' },
    dialogue: dlg(
      'neville', 'She changed it again. I\'ve been out here for an hour. I can never remember them.',
      'player', 'What was the old one?',
      'neville', 'Pig snout. Or was that the one before? See, this is the problem.',
      'hermione', 'It\'s "Caput Draconis" this week. And Neville — do not write it on a list and lose it.',
    ),
  },
  {
    id: 'side-study', title: 'Library Study Session', year: 1,
    objective: 'Read 4 books in the library',
    description: 'Hermione has scheduled a study session and attendance is not optional. Four books, no talking, and Madam Pince watching like a hawk.',
    giver: 'hermione', place: 'library', type: 'examine', target: 'library-books', count: 4,
    reward: { galleons: 5, housePoints: 15, spell: 'alohomora' },
    dialogue: dlg(
      'hermione', 'Exams are in ten weeks. Ten. We should have started revising ages ago.',
      'ron', 'Ten weeks is ages. That\'s practically next year.',
      'hermione', 'It is not. Sit down. Chapter one: the twelve uses of dragon\'s blood.',
      'player', 'Found something useful though — Alohomora, the unlocking charm.',
    ),
  },
  {
    id: 'side-filch', title: 'Filch\'s Confiscated Drawer', year: 1,
    objective: 'Sneak past Filch and Mrs Norris',
    description: 'Filch keeps a drawer of confiscated treasures in his office, and the twins swear there is a map in there worth stealing. Mrs Norris patrols the corridor. Move quietly.',
    giver: 'george', place: 'dungeon', type: 'stealth', target: 'confiscated-drawer', count: 1,
    reward: { galleons: 10, housePoints: 0, item: 'marauders-map' },
    dialogue: dlg(
      'george', 'Filch\'s office, bottom drawer. Everything he\'s ever confiscated.',
      'fred', 'We found a map in there in our first year. Best thing that ever happened to us.',
      'player', 'And Mrs Norris?',
      'george', 'Mrs Norris is the real security system. Avoid the cat, avoid the man.',
    ),
  },
  {
    id: 'side-ginny-practice', title: 'Chaser Practice', year: 4,
    objective: 'Practise Quidditch throws with Ginny',
    description: 'Ginny has been sneaking broom practice since she was six and it shows. She needs a partner for Chaser drills before team tryouts.',
    giver: 'ginny', place: 'quidditch', type: 'quidditch', target: 'quaffle-hoops', count: 5,
    reward: { galleons: 10, housePoints: 10, item: 'quaffle' },
    dialogue: dlg(
      'ginny', 'My brothers never let me play with them, so I used to steal their brooms when they weren\'t looking.',
      'player', 'That explains a lot about your flying.',
      'ginny', 'Throw it harder. The Keeper in a real match won\'t be gentle.',
      'ron', 'She\'s better than all of us and she knows it. Terrifying.',
    ),
  },
  {
    id: 'side-draco-duel', title: 'Midnight Duel', year: 1,
    objective: 'Meet Draco for a midnight duel in the trophy room',
    description: 'Draco has challenged you to a wizard\'s duel at midnight — which smells exactly like a trap for Filch. Go anyway. Honour, and all that.',
    giver: 'draco', place: 'corridor', type: 'duel', target: 'draco', count: 1,
    reward: { galleons: 10, housePoints: 5, spell: 'flipendo' },
    dialogue: dlg(
      'draco', 'Midnight, trophy room. Wands only, no contact. Unless you\'re scared, of course.',
      'ron', 'I\'m his second. Who\'s yours?',
      'draco', 'Crabbe. Obviously.',
      'hermione', 'This is a terrible idea. You\'ll lose house points. Or get expelled. Or both.',
    ),
  },
];

export const ALL_QUESTS = [...STORY_QUESTS, ...YEARS_2_7, ...SIDE_QUESTS];
const QUEST_BY_ID = new Map(ALL_QUESTS.map((q) => [q.id, q]));
export const STORY_CHAIN = [...STORY_QUESTS, ...YEARS_2_7];

// ---------------------------------------------------------------------------
// DIALOGUES — free-roam conversation per character
// ---------------------------------------------------------------------------
export const DIALOGUES = {
  harry: {
    greeting: [
      'Oh — hi. Sorry, I was miles away. Thinking about Quidditch, probably.',
      'Hey. Watch out for Peeves near the stairs, he\'s in a mood today.',
      'Hi. If you see Hedwig, tell her I\'ve got bacon. She knows what she did.',
    ],
    topics: [
      { label: 'How is Quidditch going?', lines: dlg('harry', 'Wood has us practising in all weather. Rain, hail, possibly locusts next.', 'player', 'Worth it though?', 'harry', 'When the Snitch is right there and the whole school is screaming? Yeah. Worth it.'), effect: { relationship: 1 } },
      { label: 'Do you miss the Muggle world?', lines: dlg('harry', 'Not even a little. Hogwarts is home. The other place is just where I have to wait out the summer.', 'player', 'That bad?', 'harry', 'Let\'s just say my aunt and uncle would love it if I turned into a pumpkin. Permanently.') },
      { label: 'Any advice for a first-year?', lines: dlg('harry', 'The staircases move, the portraits gossip, and never trust a diary that writes back.', 'player', 'That last one sounds personal.', 'harry', 'Very. Also — the library\'s Restricted Section is restricted for a reason.') },
    ],
  },
  ron: {
    greeting: [
      'All right? I\'m starving. Is it lunch yet? It should be lunch.',
      'Hey. If Hermione asks, I\'ve finished the essay. I haven\'t, but say it anyway.',
      'Oh good, a friendly face. Malfoy\'s been unbearable all morning.',
    ],
    topics: [
      { label: 'Fancy a game of chess?', lines: dlg('ron', 'Always. Fair warning though — my pieces trust me and yours will mutiny.', 'player', 'That sounds like an excuse ready-made.', 'ron', 'It\'s experience. Knight to E4. Your move, and good luck.'), effect: { relationship: 1 } },
      { label: 'What is it like having five brothers?', lines: dlg('ron', 'Loud. Everything I own was theirs first. Even Scabbers was Percy\'s.', 'player', 'Must be nice though, never being alone.', 'ron', 'Yeah. It is, actually. Don\'t tell them I said that.') },
      { label: 'Spiders. Discuss.', lines: dlg('ron', 'No. Absolutely not. We do not discuss spiders.', 'player', 'Fred turned your teddy into one, right?', 'ron', 'I was three! And I still check my shoes. Every morning.') },
    ],
  },
  hermione: {
    greeting: [
      'Oh, hello. I was just revising. You should be revising too, you know.',
      'Hi! Have you read the new chapter yet? It\'s fascinating.',
      'Hello. Mind the stack of books, I\'m cross-referencing three subjects at once.',
    ],
    topics: [
      { label: 'Can you help me study?', lines: dlg('hermione', 'Of course. But I won\'t do the work for you — that\'s not learning, that\'s copying.', 'player', 'Deal. Where do we start?', 'hermione', 'Charms theory. And bring your own quill this time.'), effect: { relationship: 1, housePoints: 5 } },
      { label: 'What are you reading?', lines: dlg('hermione', 'Hogwarts: A History. Again. People really should read it — the ceiling in the Great Hall is bewitched, you know.', 'player', 'You\'ve mentioned that. Several times.', 'hermione', 'Because nobody ever reads it!') },
      { label: 'House-elf rights?', lines: dlg('hermione', 'It\'s slave labour, plain and simple. They deserve wages, holidays, and a say in their own lives.', 'player', 'The elves seem happy though.', 'hermione', 'They\'ve been brainwashed for centuries. That doesn\'t make it right.') },
    ],
  },
  draco: {
    greeting: [
      'Oh. It\'s you. Try not to touch anything.',
      'Well, well. Lost, are we? The dungeons are that way. You\'d fit right in.',
      'What do you want? Make it quick, I have important people to ignore.',
    ],
    topics: [
      { label: 'Nice broom, Draco.', lines: dlg('draco', 'Nimbus Two Thousand and One. Father bought the whole team one. Jealous?', 'player', 'A little. It is a very good broom.', 'draco', 'At least you have taste. Shame about everything else.'), effect: { relationship: 1 } },
      { label: 'Why do you hate Gryffindor so much?', lines: dlg('draco', 'Hate is a strong word. I simply find them loud, self-righteous, and far too pleased with themselves.', 'player', 'Pot, meet kettle.', 'draco', 'I have no idea what that means, and I don\'t care to learn.') },
      { label: 'Your father will hear about this?', lines: dlg('draco', 'Mock all you like. My father has influence in places you can\'t imagine.', 'player', 'Must be exhausting, being that important.', 'draco', 'You have no idea.') },
    ],
  },
  luna: {
    greeting: [
      'Hello. You have a Wrackspurt in your ear, did you know? They make your brain go fuzzy.',
      'Oh, hi. I was just watching the clouds. That one looks like a Crumple-Horned Snorkack.',
      'Hello. Your aura is a very nice colour today.',
    ],
    topics: [
      { label: 'What are Nargles?', lines: dlg('luna', 'They live in mistletoe and steal your things. That\'s why I wear this necklace — butterbeer corks keep them away.', 'player', 'Does it work?', 'luna', 'I haven\'t lost anything to Nargles all week. So yes, probably.'), effect: { relationship: 1 } },
      { label: 'Do you like Hogwarts?', lines: dlg('luna', 'Oh yes. People hide my shoes sometimes, but they always come back. And the ceiling in the Great Hall is lovely.', 'player', 'That doesn\'t bother you?', 'luna', 'Things we lose have a way of coming back to us in the end. If not always in the way we expect.') },
      { label: 'Tell me about the Quibbler.', lines: dlg('luna', 'Daddy edits it. We print the stories the Prophet is too afraid to touch. Like the Rotfang Conspiracy.', 'player', 'The what conspiracy?', 'luna', 'Exactly. That\'s what they want you to think.') },
    ],
  },
  neville: {
    greeting: [
      'Oh! Hi. Sorry, I thought you were Snape. He\'s everywhere.',
      'Hello. Have you seen Trevor? No? He\'ll turn up. He always does. Eventually.',
      'Hi. I remembered the password today. First try. Gran would be proud.',
    ],
    topics: [
      { label: 'You are great at Herbology.', lines: dlg('neville', 'Really? Professor Sprout says I have a gift. Plants don\'t shout at me, unlike... other teachers.', 'player', 'You should be proud of it.', 'neville', 'I am, a bit. It\'s nice being good at something.'), effect: { relationship: 2 } },
      { label: 'How do you deal with Snape?', lines: dlg('neville', 'Badly. He\'s my boggart, did you know? My worst fear is a teacher. That\'s a bit sad, isn\'t it?', 'player', 'He scares everyone, Neville.', 'neville', 'Professor Lupin put him in Gran\'s clothes. That helped. A lot.') },
      { label: 'Tell me about your gran.', lines: dlg('neville', 'She\'s formidable. Sends me a Remembrall every term. I lose those too.', 'player', 'She believes in you though.', 'neville', 'She does. In her way. Usually by telling me to be more like my dad.') },
    ],
  },
  hagrid: {
    greeting: [
      'All righ\'? Come ter see me? Kettle\'s on, rock cakes are fresh. Ish.',
      'Hello there! Mind Fang, he\'s a coward but he drools somethin\' fierce.',
      'Ah, good ter see yeh. Been meanin\' ter show yeh the pumpkins. Growin\' lovely.',
    ],
    topics: [
      { label: 'Any new creatures?', lines: dlg('hagrid', 'Got some Blast-Ended Skrewts comin\' along. Fascinatin\' little things. Well, not so little now.', 'player', 'Do they explode?', 'hagrid', 'Only when they\'re happy. Or angry. Or awake, really.'), effect: { relationship: 1 } },
      { label: 'Tell me about the forest.', lines: dlg('hagrid', 'Centaurs, unicorns, Aragog an\' his family... it\'s their home as much as ours.', 'player', 'Aragog is the giant spider, right?', 'hagrid', 'Acromantula. An\' he\'s a good friend, whatever Ron says.') },
      { label: 'Rock cake?', lines: dlg('hagrid', 'Help yerself! Made \'em this mornin\'.', 'player', 'It\'s... very solid, Hagrid.', 'hagrid', 'Aye, they keep well. Dunk it in yer tea, that softens \'em right up.') },
    ],
  },
  snape: {
    greeting: [
      'What is it? I am extremely busy.',
      'If this is about your last essay, the mark stands.',
      'You have thirty seconds. Use them wisely.',
    ],
    topics: [
      { label: 'Potions advice, Professor?', lines: dlg('snape', 'Read the instructions. Then read them again. Then, and only then, touch an ingredient.', 'player', 'That is... actually helpful.', 'snape', 'Do not sound so surprised. Five points for listening, for once.'), effect: { housePoints: 5 } },
      { label: 'Why do you dislike Gryffindor?', lines: dlg('snape', 'I dislike arrogance, rule-breaking, and celebrity. Gryffindor merely supplies all three in abundance.', 'player', 'That seems unfair.', 'snape', 'Life is unfair. Detention is not. Careful.') },
      { label: 'What is in the jars?', lines: dlg('snape', 'Ingredients. Preserved specimens. Things that would give you nightmares, which is precisely why they are behind glass.', 'player', 'Is that a—', 'snape', 'Yes. Do not touch it.') },
    ],
  },
  dumbledore: {
    greeting: [
      'Ah, good day. I was just admiring the view. The lake is particularly fine this morning.',
      'Hello. Lemon drop? I find they improve most conversations.',
      'Good afternoon. Do sit down. The chairs here are remarkably comfortable for stone.',
    ],
    topics: [
      { label: 'Any wise words, Professor?', lines: dlg('dumbledore', 'Happiness can be found even in the darkest of times, if one only remembers to turn on the light.', 'player', 'That is beautiful.', 'dumbledore', 'I have my moments. Usually before breakfast.'), effect: { relationship: 1 } },
      { label: 'What does the Mirror show you?', lines: dlg('dumbledore', 'I? I see myself holding a pair of thick, woollen socks.', 'player', 'Really? Socks?', 'dumbledore', 'One can never have enough socks. Another Christmas has come and gone and I didn\'t get a single pair.') },
      { label: 'Are we safe at Hogwarts?', lines: dlg('dumbledore', 'Hogwarts is as safe as I can make it, which is saying a great deal. But safety, like happiness, is partly a matter of choices.', 'player', 'Choices?', 'dumbledore', 'It is our choices that show what we truly are, far more than our abilities.') },
    ],
  },
  mcgonagall: {
    greeting: [
      'Good day. I trust you are keeping out of trouble. Mostly.',
      'Yes? If this is about the homework, the deadline stands.',
      'Ah. I was just about to send for you. No — that was a joke. Mostly.',
    ],
    topics: [
      { label: 'Transfiguration tips?', lines: dlg('mcgonagall', 'Precision. Visualise the result completely before you cast, and never wave your wand hopefully.', 'player', 'Hopefully is my whole technique.', 'mcgonagall', 'Then we have work to do. Practice, and you will improve.'), effect: { housePoints: 5 } },
      { label: 'Do you enjoy being a cat?', lines: dlg('mcgonagall', 'Being an Animagus has its advantages. Cats, you will find, are excellent listeners and poor gossips.', 'player', 'Have you spied on us?', 'mcgonagall', 'I have no idea what you mean. And your essay is due Friday.') },
      { label: 'Quidditch this year?', lines: dlg('mcgonagall', 'I have not seen the Cup in my office for seven years. I should very much like to see it there again.', 'player', 'No pressure then.', 'mcgonagall', 'A reasonable amount of pressure builds character.') },
    ],
  },
  fred: {
    greeting: [
      'Ah, our favourite test subject. I mean, friend.',
      'Hello! Fancy a Canary Cream? No side effects. Probably.',
      'Well, well. George, look who it is. The respectable one.',
    ],
    topics: [
      { label: 'What are you inventing?', lines: dlg('fred', 'Skiving Snackboxes. Nosebleed Nougat, Fainting Fancies — everything a student needs to escape a boring lesson.', 'player', 'Does it work?', 'fred', 'George fainted for six hours yesterday. Mum was thrilled. We\'re refining the dosage.'), effect: { relationship: 1 } },
      { label: 'How do you tell you two apart?', lines: dlg('fred', 'I\'m the handsome one. George is the other handsome one.', 'player', 'That helps enormously.', 'fred', 'Honestly, even Mum gets it wrong. We encourage it.') },
      { label: 'Any prank advice?', lines: dlg('fred', 'Timing is everything. And never prank McGonagall. We learned that the hard way.', 'player', 'What happened?', 'fred', 'We don\'t talk about the teapot incident.') },
    ],
  },
  george: {
    greeting: [
      'Hello! You look like someone who needs a joke product in their life.',
      'Ah, perfect timing. Hold this. Don\'t shake it.',
      'Well hello. Fred\'s around here somewhere. Or I\'m Fred. One of us is.',
    ],
    topics: [
      { label: 'The joke shop dream?', lines: dlg('george', 'Weasleys\' Wizard Wheezes. One day, Diagon Alley, biggest shop on the street.', 'player', 'You\'ll need funding.', 'george', 'We\'re working on it. Betting, mostly. Don\'t tell Mum.'), effect: { relationship: 1 } },
      { label: 'Best prank ever?', lines: dlg('george', 'The swamp in the corridor was a masterpiece. Portable, self-sustaining, deeply inconvenient.', 'player', 'Filch must have loved that.', 'george', 'He keeps a little of it in a jar. As evidence. Or a souvenir.') },
      { label: 'Ear jokes?', lines: dlg('george', 'I\'m holey. Holey, Fred, geddit?', 'player', 'That is terrible.', 'george', 'It\'s a classic. You\'ll laugh eventually. Everyone does.') },
    ],
  },
  ginny: {
    greeting: [
      'Hi! Sorry, I was practising hexes. The Bat-Bogey is coming along nicely.',
      'Hello. If you see Ron, tell him I\'m not scared of his Keeper face.',
      'Hey. Fancy a fly later? The pitch should be free.',
    ],
    topics: [
      { label: 'The diary year must have been awful.', lines: dlg('ginny', 'It was. But I learned something: never trust anything that can think for itself if you can\'t see where it keeps its brain.', 'player', 'That is good advice generally.', 'ginny', 'Dad says it all the time. He\'s right about that one.') },
      { label: 'Quidditch ambitions?', lines: dlg('ginny', 'Professional Chaser. Holyhead Harpies, ideally. I\'ve been stealing my brothers\' brooms since I was six.', 'player', 'You will make it. You are brilliant.', 'ginny', 'Thanks. Don\'t tell Ron, he gets competitive.'), effect: { relationship: 1 } },
      { label: 'Six brothers. How?', lines: dlg('ginny', 'You learn to be quick, loud, and very good at hexes. Also Mum taught me everything she knows.', 'player', 'Formidable combination.', 'ginny', 'The twins are still scared of her. Rightly.') },
    ],
  },
  dobby: {
    greeting: [
      'Harry Potter\'s friend! Dobby is honoured! Dobby is wearing two different socks today!',
      'Hello! Dobby is a free elf, and Dobby is very happy to see you!',
      'Good day! Dobby has been practising his knitting. Would you like a hat?',
    ],
    topics: [
      { label: 'How is freedom, Dobby?', lines: dlg('dobby', 'Dobby loves freedom! Dobby gets wages now, and days off, and Dobby can wear whatever socks he likes!', 'player', 'You earned it.', 'dobby', 'Harry Potter freed Dobby. Dobby will never forget. Never!'), effect: { relationship: 2 } },
      { label: 'Do you like working at Hogwarts?', lines: dlg('dobby', 'Professor Dumbledore is a great man. He offered Dobby ten Galleons a week and weekends off. Dobby beat him down to one Galleon and one day off a month.', 'player', 'You negotiated down?', 'dobby', 'Dobby likes work, sir. But Dobby likes being free more.') },
      { label: 'Any warnings today?', lines: dlg('dobby', 'Dobby hears things in the kitchens. The other elves talk. Dobby will always warn Harry Potter and his friends.', 'player', 'Thank you, Dobby.', 'dobby', 'It is Dobby\'s honour. And Dobby means that.') },
    ],
  },
  nearlyHeadlessNick: {
    greeting: [
      'Good day! Sir Nicholas de Mimsy-Porpington, at your service.',
      'Ah, hello. Mind the draught — oh, that\'s me. Apologies.',
      'Greetings! Five hundred years dead and still the best-dressed ghost in the castle.',
    ],
    topics: [
      { label: 'Nearly headless?', lines: dlg('nearlyHeadlessNick', 'Forty-five times the axe fell, and still a half-inch of skin and sinew holds. Most unsatisfactory.', 'player', 'That is grim, Nick.', 'nearlyHeadlessNick', 'It is why the Headless Hunt will not have me. Politics, my friend. Ghost politics.') },
      { label: 'What is being a ghost like?', lines: dlg('nearlyHeadlessNick', 'Cold, mostly. And one does miss food. But the company is good and the castle is home.', 'player', 'Do you regret it?', 'nearlyHeadlessNick', 'I was afraid of death, so I chose to remain. Wizards can leave an imprint of themselves. I... took the coward\'s path, perhaps.') },
      { label: 'Deathday Party plans?', lines: dlg('nearlyHeadlessNick', 'Rotten fish, a ghost orchestra, and my speech. Five hundred years deserves a speech.', 'player', 'I will be there.', 'nearlyHeadlessNick', 'Splendid! I shall save you a seat near the mouldy cake.') },
    ],
  },
};

// ---------------------------------------------------------------------------
// SORTING QUESTIONS (6) — house: gryffindor | slytherin | ravenclaw | hufflepuff
// ---------------------------------------------------------------------------
export const SORTING_QUESTIONS = [
  {
    question: 'You find a locked door with something wonderful behind it. What do you do?',
    answers: [
      { text: 'Charge in. Adventure waits for no one.', house: 'gryffindor' },
      { text: 'Pick the lock quietly. No need for an audience.', house: 'slytherin' },
      { text: 'Research the lock first. Knowledge is the real key.', house: 'ravenclaw' },
      { text: 'Knock politely and ask. It might belong to someone.', house: 'hufflepuff' },
    ],
  },
  {
    question: 'Which quality do you value most in a friend?',
    answers: [
      { text: 'Courage — someone who stands beside you in a fight.', house: 'gryffindor' },
      { text: 'Ambition — someone going places.', house: 'slytherin' },
      { text: 'Wit — someone who makes you think.', house: 'ravenclaw' },
      { text: 'Loyalty — someone who never lets you down.', house: 'hufflepuff' },
    ],
  },
  {
    question: 'A troll is blocking the corridor. Your move?',
    answers: [
      { text: 'Wand out. I\'ll handle it.', house: 'gryffindor' },
      { text: 'Slip past while it\'s distracted. Brains over brawn.', house: 'slytherin' },
      { text: 'Recall everything I know about trolls, then act.', house: 'ravenclaw' },
      { text: 'Make sure everyone else is safe first.', house: 'hufflepuff' },
    ],
  },
  {
    question: 'Which subject excites you most?',
    answers: [
      { text: 'Defence Against the Dark Arts.', house: 'gryffindor' },
      { text: 'Potions. Power in a bottle.', house: 'slytherin' },
      { text: 'Charms. Endless possibilities.', house: 'ravenclaw' },
      { text: 'Herbology. Growing things is magic too.', house: 'hufflepuff' },
    ],
  },
  {
    question: 'How do you want to be remembered?',
    answers: [
      { text: 'As someone brave who did the right thing.', house: 'gryffindor' },
      { text: 'As someone great. The best of my age.', house: 'slytherin' },
      { text: 'As someone wise who understood the world.', house: 'ravenclaw' },
      { text: 'As someone kind who helped everyone they could.', house: 'hufflepuff' },
    ],
  },
  {
    question: 'The Sorting Hat is torn between two houses for you. What do you whisper?',
    answers: [
      { text: 'Put me where the brave hearts are.', house: 'gryffindor' },
      { text: 'Put me where I will achieve greatness.', house: 'slytherin' },
      { text: 'Put me where minds are sharpest.', house: 'ravenclaw' },
      { text: 'Put me where people look after each other.', house: 'hufflepuff' },
    ],
  },
];

// Score a set of answers (array of house ids) -> winning house id.
export function sortHouse(answers = []) {
  const score = { gryffindor: 0, slytherin: 0, ravenclaw: 0, hufflepuff: 0 };
  for (const a of answers) if (a in score) score[a]++;
  return Object.keys(score).sort((x, y) => score[y] - score[x])[0];
}

// ---------------------------------------------------------------------------
// QuestManager
// ---------------------------------------------------------------------------
export class QuestManager {
  /**
   * @param {(type:string, payload:object)=>void} [onEvent]
   *   Events: 'questStarted' {quest}, 'objective' {quest, progress, count},
   *           'questCompleted' {quest, reward}, 'storyComplete' {}
   */
  constructor(onEvent) {
    this.onEvent = typeof onEvent === 'function' ? onEvent : () => {};
    this.state = { activeId: null, completed: new Set(), progress: 0 };
  }

  _emit(type, payload) {
    try { this.onEvent(type, payload); } catch (e) { /* listener errors must not break quests */ }
  }

  /** Begin (or resume) the main story chain at the first uncompleted quest. */
  startStory() {
    const next = STORY_CHAIN.find((q) => !this.state.completed.has(q.id));
    if (!next) { this.state.activeId = null; this.state.progress = 0; this._emit('storyComplete', {}); return null; }
    return this.startQuest(next.id);
  }

  /** Start any quest (story or side) by id. Returns the quest or null. */
  startQuest(id) {
    const quest = QUEST_BY_ID.get(id);
    if (!quest || this.state.completed.has(id)) return null;
    this.state.activeId = id;
    this.state.progress = 0;
    this._emit('questStarted', { quest });
    return quest;
  }

  /** The currently active quest object, or null. */
  current() {
    return this.state.activeId ? (QUEST_BY_ID.get(this.state.activeId) || null) : null;
  }

  isCompleted(id) { return this.state.completed.has(id); }

  /** Side quests not yet completed (optionally only those up to a school year). */
  availableSideQuests(year = Infinity) {
    return SIDE_QUESTS.filter((q) => q.year <= year && !this.state.completed.has(q.id) && q.id !== this.state.activeId);
  }

  /**
   * Add n to the active quest's objective progress.
   * Completes the quest automatically when progress reaches its count.
   * Returns {progress, count, completed} or null if no quest is active.
   */
  advanceObjective(n = 1) {
    const quest = this.current();
    if (!quest) return null;
    this.state.progress = Math.min((quest.count || 1), this.state.progress + n);
    this._emit('objective', { quest, progress: this.state.progress, count: quest.count || 1 });
    if (this.state.progress >= (quest.count || 1)) {
      this.completeCurrent();
      return { progress: quest.count || 1, count: quest.count || 1, completed: true };
    }
    return { progress: this.state.progress, count: quest.count || 1, completed: false };
  }

  /**
   * Complete the active quest, emit its reward, and (for story quests)
   * automatically start the next quest in the chain. Returns the completed
   * quest, or null if none was active.
   */
  completeCurrent() {
    const quest = this.current();
    if (!quest) return null;
    const wasStory = STORY_CHAIN.some((q) => q.id === quest.id);
    this.state.completed.add(quest.id);
    this.state.activeId = null;
    this.state.progress = 0;
    this._emit('questCompleted', { quest, reward: quest.reward });
    if (wasStory) this.startStory();
    return quest;
  }

  serialize() {
    return {
      activeId: this.state.activeId,
      completed: [...this.state.completed],
      progress: this.state.progress,
    };
  }

  restore(data) {
    if (!data || typeof data !== 'object') return this;
    this.state.completed = new Set(Array.isArray(data.completed) ? data.completed.filter((id) => QUEST_BY_ID.has(id)) : []);
    this.state.activeId = (data.activeId && QUEST_BY_ID.has(data.activeId) && !this.state.completed.has(data.activeId))
      ? data.activeId : null;
    const quest = this.current();
    this.state.progress = quest
      ? Math.max(0, Math.min(quest.count || 1, Number(data.progress) || 0))
      : 0;
    return this;
  }
}
