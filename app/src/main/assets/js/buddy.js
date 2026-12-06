/* Bumble: a clumsy, friendly chat buddy that runs fully offline.
   Not a neural network: it understands words with a synonym lexicon, a light stemmer and typo
   tolerance, scores topics, and follows branching conversations (tap a chip or just answer).
   Facts (time, battery, weather) come from the launcher through Buddy.ctx. */
(function () {
  const pick = a => a[Math.floor(Math.random() * a.length)];

  /* ---------- word lexicon: concept -> words that mean about the same ---------- */
  const SYN = {
    greet: 'hi hello hey hola yo sup howdy hiya heya wassup greetings morning afternoon evening oya howfar wagwan',
    bye: 'bye goodbye cya later goodnight gn farewell laters ttyl',
    thanks: 'thanks thank thx ty cheers appreciate grateful',
    sorry: 'sorry apologies apologise pardon forgive',
    yes: 'yes yeah yep yup sure ok okay alright absolutely definitely please',
    no: 'no nope nah nay',
    more: 'more again another continue next further',
    why: 'why reason cause',
    happy: 'happy glad joy joyful cheerful great awesome amazing wonderful excited thrilled delighted fantastic good fine cool nice lovely proud',
    sad: 'sad unhappy down blue gloomy depressed upset crying cry miserable hurt heartbroken lonely alone low',
    angry: 'angry mad furious annoyed irritated rage frustrated fuming livid',
    tired: 'tired sleepy exhausted drained fatigued weary knackered',
    bored: 'bored boring dull idle',
    stress: 'stressed stress anxious anxiety worried worry nervous overwhelmed panic tense pressure scared afraid',
    hungry: 'hungry food eat eating snack dinner lunch breakfast meal starving cook cooking recipe',
    drink: 'thirsty drink water juice tea coffee',
    sleep: 'sleep sleeping bed nap rest insomnia dream sleepless',
    joke: 'joke jokes funny laugh humor pun humour',
    riddle: 'riddle riddles puzzle brainteaser',
    music: 'music song songs sing playlist tune beat',
    game: 'game games play playing gaming',
    study: 'study studying exam exams school homework learn learning revise revision test class lecture',
    work: 'work working job boss office deadline task tasks project',
    focus: 'focus concentrate productive productivity distracted procrastinate procrastinating',
    fitness: 'gym exercise workout run running fitness walk sport training health',
    love: 'love crush dating girlfriend boyfriend relationship partner romance',
    friend: 'friend friends buddy pal bestie',
    family: 'family mum mom dad mother father brother sister',
    money: 'money cash broke salary pay price cost budget naira dollar save savings',
    phone: 'phone launcher app apps screen home wallpaper theme settings setting',
    icon: 'icon icons glyph svg',
    keyboard: 'keyboard typing type suggestions clipboard paste',
    statusbar: 'statusbar status bar notch',
    help: 'help assist support guide advice suggest',
    weather: 'weather rain rainy sunny hot cold temperature forecast umbrella',
    time: 'time clock hour',
    date: 'date today tomorrow yesterday',
    battery: 'battery charge charging power',
    praise: 'smart clever genius best brilliant cute adorable',
    insult: 'stupid dumb idiot useless trash rubbish silly',
    clumsy: 'clumsy tripped trip fall fell oops',
    ai: 'ai robot bot computer machine chatgpt gpt claude gemini',
    offline: 'offline internet wifi network connection online',
    birthday: 'birthday bday',
    motivate: 'motivate motivation inspire inspiration quote encourage',
    life: 'life meaning purpose universe existence',
    quick: 'quick fast easy simple instant',
    healthy: 'healthy light salad fruit veg vegetables',
    sweet: 'sweet dessert sugar chocolate cake candy',
    breathe: 'breathe breathing calm relax',
    plan: 'plan planning organise organize schedule routine',
    outside: 'outside outdoors fresh',
    name: 'name called',
    who: 'who',
    can: 'can could able',
    how: 'how',
    you: 'you u ur your yourself',
    me: 'me my mine i im',
    what: 'what whats',
  };
  SYN.sad += ' bad terrible awful horrible rough';
  const C = {};
  Object.keys(SYN).forEach(c => SYN[c].split(' ').forEach(w => { if (!C[w]) C[w] = c; }));

  /* ---------- understanding: stem, canonicalise, forgive typos ---------- */
  const LEX = Object.keys(C);
  function dist(a, b) { // Damerau-Levenshtein, capped
    if (Math.abs(a.length - b.length) > 2) return 9;
    const d = [];
    for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  const COMMON = /^(should|before|little|people|around|always|though|during|really|better|another|because|something|anything|nothing|everything|between|without|change|changes|changed|changing|enough|number|others|friends|please)$/;
  function con(raw) {
    let w = String(raw).toLowerCase().replace(/[’']/g, '');
    if (!w) return '';
    if (C[w]) return C[w];
    for (const suf of ['ing', 'ed', 'es', 's', 'ly', 'er', 'est', 'y']) {
      if (w.length > suf.length + 2 && w.endsWith(suf)) {
        const b = w.slice(0, -suf.length);
        for (const cand of [b, b + 'e', b.replace(/(.)\1$/, '$1')]) if (C[cand]) return C[cand];
      }
    }
    if (w.length >= 6 && !COMMON.test(w)) {
      const lim = w.length > 7 ? 2 : 1; let best = null, bd = 9;
      for (const k of LEX) { if (k.length < 5 || k[0] !== w[0]) continue; const x = dist(w, k); if (x < bd) { bd = x; best = k; } }
      if (best && bd <= lim) return C[best];
    }
    return w;
  }
  const concepts = s => { const o = []; String(s).toLowerCase().split(/[^a-z0-9’']+/).forEach(t => { const c = con(t); if (c && o.indexOf(c) < 0) o.push(c); }); return o; };

  /* ---------- conversation topics (branches hang off `chips`) ---------- */
  const I = [];
  const add = (id, keys, replies, o) => {
    o = Object.assign({}, o);
    const t = { id, k: keys.split(' ').map(k => SYN[k] ? k : con(k)).filter(Boolean), r: replies, chips: [], used: [] };
    if (o.r instanceof RegExp) { t.rx = o.r; delete o.r; }
    I.push(Object.assign(t, o));
  };

  add('greet', 'greet', ['Hello {name}! I am Bumble. I may trip over my own words, but I am all ears.', 'Hi {name}! Careful, there is a cable right where I am standing. What are we doing today?', 'Hey {name}. Good to see you. Ask me anything, I mostly land on my feet.'],
    { chips: ['How are you?', 'I am bored', 'Tell me a joke', 'Help with my phone'] });
  add('how', '', ['I am great, apart from a small fight with a doorway. How are you, {name}?', 'Doing well! I only dropped my notes twice today. And you?'],
    { r: /\bhow (are|r) (you|u)\b|how.?s it going|how far|what.?s up/i, chips: ['Great', 'Not great', 'Tired'] });
  add('who', '', ['I am Bumble, your clumsy offline buddy living inside this launcher. No internet needed, just some luck.', 'Bumble! I run entirely on your phone, so I cannot snoop and I cannot google. I can only trip.'],
    { r: /who are you|your name|what are you|what.?s your name/i, chips: ['What can you do?', 'Are you AI?'] });
  add('ai', 'ai', ['Sort of! I am a small word-matching helper that lives on your phone. No cloud, no clever tricks, just a big pile of words and a lot of enthusiasm.', 'I am not a big AI. I am a tiny offline one with a lexicon and a limp. For deep chats you can add a real AI key in Profile.'],
    { r: /are you (an? )?(ai|robot|bot|real|human)|chatgpt|are you smart/i });
  add('can', '', ['I can chat, cheer you up, tell jokes and riddles, help you plan, explain this launcher, and tell you the time, date, battery and weather. I can also open apps if you say open and the app name.', 'Things I do well: kindness, bad jokes, riddles and phone tips. Things I do badly: carrying cups.'],
    { r: /what can you do|can you help|\bhelp me\b|what do you do/i, chips: ['Tell me a joke', 'Give me a riddle', 'Help with my phone', 'Cheer me up'] });
  add('thanks', 'thanks', ['You are welcome, {name}! Anytime.', 'Happy to help! I only broke one thing this time.', 'Aw, thanks for saying so.']);
  add('sorry', 'sorry', ['No worries at all, {name}. I apologise more than anyone, so we are even.', 'It is fine, truly. Nobody here is keeping score.']);
  add('bye', 'bye', ['See you, {name}! Mind the doorway. I will be here.', 'Bye for now! I will tidy up the mess I made.']);
  add('praise', 'praise', ['You are making me blush, and I do not even have a face.', 'Thank you! I will remember this the next time I fall over.']);
  add('insult', 'insult', ['Ouch, that is fair, I am a bit wobbly. Tell me what went wrong and I will try again.', 'Okay, I deserved that for the cup thing. What can I do better?']);
  add('clumsy', 'clumsy', ['Yes, it is my thing. I once knocked over a whole menu. It was a very small menu, but still.', 'I trip on words, cables and sometimes full stops. But I always get up. Mostly.']);
  add('offline', 'offline', ['I live fully offline on your phone, so no Wi-Fi is needed for me. For big topics, you can add an AI key in Profile.', 'No internet? No problem. I do not need it. I only need snacks, and I do not eat.']);
  add('birthday', 'birthday', ['A birthday! Happy day to whoever is celebrating. Cake is the correct response to everything.'], { chips: ['Something sweet'] });
  add('money', 'money', ['Money talk! I cannot see your accounts, and I would not want to. A simple trick: write down what comes in, what is fixed, then keep a little for you first.', 'Budgets are tricky for everyone. Try this: needs first, wants second, savings off the top before you spend.'],
    { chips: ['Make a plan', 'I am stressed'] });
  add('life', 'life', ['Big question. My best guess: do kind things, learn a little each day, and sit down when you trip.', 'I do not know the meaning of life, but I recommend good food and good people.']);
  add('family', 'family', ['Family is a whole adventure. Is something on your mind about them, or are you just saying hello to them through me?'], { chips: ['Talk about it', 'Cheer me up'] });
  add('friend', 'friend', ['Friends are the best. You can count me as a clumsy one, though a very limited one.'], { chips: ['Cheer me up', 'Tell me a joke'] });
  add('love', 'love', ['Aww. Matters of the heart are the hardest. Do you want to talk it through or get distracted?'], { chips: ['Talk about it', 'Distract me'] });
  add('time', '', ['It is {time}.', 'Right now it is {time}. Time flies, and I keep missing it.'], { r: /what time|the time|\btime is it|^(time|clock)\??$/i });
  add('date', '', ['Today is {date}.'], { r: /what.?s the date|today.?s date|what day|which day|^date\??$/i });
  add('battery', 'battery', ['{battery}'], { r: /battery|charge level/i });
  add('weather', 'weather', ['{weather}'], { r: /weather|temperature|will it rain|forecast/i });

  /* feelings */
  add('happy', 'happy', ['Yay! I will do a little happy dance and probably crash into something. What made it good?', 'That is lovely to hear, {name}. Savour it.'],
    { chips: ['Tell me a joke', 'Share good news'] });
  add('goodnews', '', ['Ooh, tell me! I will listen closely and only trip a little.'], { r: /share good news|good news/i });
  add('sad', 'sad', ['I am sorry you feel that way, {name}. I am here, no rush.', 'That sounds heavy. You do not have to fix it right now. Want to talk, or want a distraction?'],
    { r: /not (great|good|fine|ok|okay|well)|feel(ing)? (bad|terrible|awful|low|rough)|rough day|bad day/i, chips: ['Talk about it', 'Distract me', 'Just sit with me'], yes: 'talk' });
  add('talk', 'talk vent', ['Go ahead, I am listening. Say it in your own words, as messy as you like. I will not judge.', 'I am here. Start anywhere.'],
    { p: ['sad', 'stress', 'love', 'family', 'angry'], r: /talk about it|^vent$/i });
  add('sit', 'sit', ['Okay. I am sitting next to you, quietly, and only knocking over a little. Take your time.', 'Sitting with you. No questions. Breathe when you can.'],
    { p: ['sad'], r: /just sit with me|sit with me/i, chips: ['Breathe with me', 'Cheer me up'] });
  add('angry', 'angry', ['That sounds frustrating. Want to vent, or breathe first?', 'Anger is information. Let us let some steam out. What happened?'],
    { chips: ['Vent', 'Breathe with me'] });
  add('tired', 'tired', ['You sound worn out, {name}. Rest counts as progress.', 'Tired is real. Do you want sleep tips, or a quick pick-me-up?'],
    { chips: ['Sleep better', 'Quick pick-me-up'] });
  add('stress', 'stress', ['That sounds like a lot. One thing at a time. Want to breathe, make a plan, or vent?', 'Take a breath, {name}. It is okay to be overwhelmed. Let us shrink the problem.'],
    { chips: ['Breathe with me', 'Make a plan', 'Vent'] });
  add('breathe', 'breathe', ['Okay. In through the nose for 4. Hold for 4. Out slowly for 6. Do that a few times. I will count quietly and only drop the counting once.', 'Breathe with me: in for 4, hold for 4, out for 6. Again. Your shoulders can drop now.'],
    { r: /breathe with me|breathing|calm me/i, chips: ['Make a plan', 'Cheer me up'] });
  add('plan', 'plan', ['Let us shrink it. Write down the three things on your mind. Pick the smallest one. Do just five minutes of it. Then pick again.', 'Plan time: list everything, circle what is due soonest, start with the easiest to build momentum.'],
    { r: /make a plan|help me plan/i, chips: ['Focus plan', 'Take a break'] });
  add('motivate', 'motivate', ['You do not need to feel ready. Start small, and momentum will do the rest.', 'A tiny step still counts as a step. You are further along than you think, {name}.', 'Done is better than perfect. Go on, I will cheer from the floor where I fell.'],
    { r: /cheer me up|pick-?me-?up|motivate me|encourage/i, chips: ['Tell me a joke', 'Make a plan'] });
  add('bored', 'bored', ['Bored? Perfect. I have options.', 'Let us fix that. Pick one:'], { chips: ['Give me a riddle', 'Tell me a joke', 'Play a word game', 'Go outside'] });
  add('outside', 'outside', ['A short walk beats scrolling. Ten minutes, no phone, just look around and notice three things.'], { p: ['bored'], r: /go outside/i, chips: ['Make a plan'] });
  add('wordgame', 'game', ['Word game: I give a category, you name as many things as you can in one minute. Category: things in a kitchen. Go! I will try not to drop the spoon.', 'Quick one: name five words that start with the last letter of your name. I will wait, probably while tripping.'],
    { r: /word game|play a game|let.?s play/i, chips: ['Give me a riddle', 'Tell me a joke'] });
  add('sleep', 'sleep', ['For better sleep: same bedtime, dim lights an hour before, no screens in bed, and keep the room cool.', 'Try this: put the phone away 30 minutes before bed, write tomorrow tasks on paper, then breathe slowly.'],
    { r: /sleep better|can.?t sleep|sleep tips/i, chips: ['Breathe with me', 'Quick pick-me-up'] });
  add('pickup', 'tired quick', ['A quick pick-me-up: drink a glass of water, stand up, stretch your arms high, and take 10 steps. Then maybe a snack.'], { p: ['tired'], r: /quick pick-?me-?up/i });
  add('hungry', 'hungry', ['Hungry? Same, in spirit. What kind of food mood?', 'Food time! What do you fancy?'], { chips: ['Something quick', 'Something healthy', 'Something sweet'] });
  add('food_quick', 'quick hungry', ['Quick idea: toast with egg, instant noodles with veg, or a wrap with whatever you have. Done in ten minutes.'], { p: ['hungry'] });
  add('food_healthy', 'healthy hungry', ['Healthy idea: rice or yam with grilled fish and vegetables, or a big fruit bowl with some nuts.'], { p: ['hungry'] });
  add('food_sweet', 'sweet hungry', ['Sweet idea: banana with peanut butter, or a small piece of chocolate with tea. Just not the whole bar, I speak from experience.'], { p: ['hungry'] });
  add('drink', 'drink', ['Water first. Always. Then tea or coffee if you want. Hydration quietly fixes half the world.'], {});
  add('fitness', 'fitness', ['A simple routine: 10 squats, 10 push-ups (knees are fine), a 20-second plank, repeat 3 times. Move a little each day and it adds up.', 'Even a 15-minute walk helps. Start small, keep it regular.'],
    { chips: ['Make a plan'] });
  add('music', 'music', ['Music is great for focus. Try something instrumental when working, and your favourite when you want a mood boost. I would play you something, but I am offline and have no ears.'], { chips: ['Focus plan', 'Cheer me up'] });
  add('study', 'study', ['Study tip: 25 minutes focused, 5 minutes off, repeat. Teach what you learn to an imaginary friend (me, if you like).', 'For exams: past questions beat rereading. Test yourself, then fix the gaps.'],
    { chips: ['Focus plan', 'I cannot start', 'Take a break'] });
  add('work', 'work', ['Work stuff! Is it too much, or are you stuck starting?', 'Deadlines are scary, but they shrink once you begin. Want a focus plan?'], { chips: ['Focus plan', 'I cannot start', 'I am stressed'] });
  add('focus', 'focus', ['Focus plan: silence notifications, pick one task, set a 25-minute timer, work, then rest 5 minutes. Repeat 4 times, then a longer break.', 'Put the phone face down, close extra tabs, do the hardest thing first for 25 minutes.'],
    { r: /focus plan|help me focus/i, chips: ['Take a break', 'Make a plan'] });
  add('start', 'procrastinate start', ['Cannot start? Make it ridiculously small. Open the file. Write one sentence. Two minutes only. Starting is the hardest part, not the work.'], { r: /cannot start|can.?t start|do not know where to start/i, chips: ['Focus plan'] });
  add('break', 'rest break', ['Take a proper break: stand, stretch, water, and look at something far away for 20 seconds. Come back refreshed.'], { r: /take a break|need a break/i });

  /* fun */
  add('joke', 'joke', [
    'Why did the phone go to school? To improve its cell-f esteem.',
    'I told my launcher a joke about icons. It did not get the glyph of it.',
    'Why do programmers prefer dark mode? Because light attracts bugs.',
    'What did the keyboard say to the clumsy robot? Quit tripping on my keys.',
    'I would tell you a UDP joke, but you might not get it.'],
    { chips: ['Another one', 'Give me a riddle'], r: /joke|make me laugh|something funny/i });
  add('anotherjoke', 'more joke', ['…'], { p: ['joke'], r: /another one|one more joke/i });
  add('quote', 'life quote', ['Small steps every day beat giant leaps once a year.', 'You are allowed to be both a masterpiece and a work in progress.'], { r: /quote|inspir/i });

  /* launcher help: kept accurate to this app */
  add('phone', 'phone help', ['Happy to help with the launcher. What do you want to do?'], { chips: ['Change icons', 'Keyboard tips', 'Status bar'], r: /help with my phone|launcher help|how do i use/i });
  add('icons', 'icon', ['Icons: Profile › Icon studio (or long-press an app › Change icon). You can pick a built-in glyph, paste your own SVG, or let an AI draw it. Offline I can only point you there, since I cannot draw. I tried once. It looked like soup.'], { p: ['phone'], r: /change icons?/i });
  add('kb', 'keyboard', ['Keyboard: the strip above the keys suggests words as you type, tap one to finish the word. CLIP shows what you copied recently, PASTE inserts the latest. Copied items stay only in memory, never saved.'], { p: ['phone'], r: /keyboard tips/i });
  add('sbar', 'statusbar', ['Status bar: Profile › Look & feel › Status bar background cycles Auto, White and Black. Clin status bar turns Android’s own bar off and shows Clin’s instead.'], { p: ['phone'], r: /status ?bar/i });
  add('theme', 'phone theme', ['Theme: Profile › Look & feel has a night mode toggle. Paper is bright, night is dark.'], { p: ['phone'], r: /dark mode|night mode|theme/i });

  /* ---------- riddles (a tiny state machine) ---------- */
  const RID = [
    ['What has keys but cannot open locks?', 'keyboard piano', 'A keyboard (or a piano).'],
    ['What gets wetter the more it dries?', 'towel', 'A towel.'],
    ['What has a face and two hands but no arms or legs?', 'clock', 'A clock.'],
    ['I speak without a mouth and hear without ears. What am I?', 'echo', 'An echo.'],
    ['What can you catch but not throw?', 'cold', 'A cold.'],
    ['The more you take, the more you leave behind. What am I?', 'footstep steps', 'Footsteps.'],
    ['What has to be broken before you can use it?', 'egg', 'An egg.'],
    ['What goes up but never comes down?', 'age', 'Your age.'],
  ];

  /* ---------- the brain ---------- */
  const st = { node: null, riddle: null, turn: 0 };
  const df = {};
  I.forEach(t => { (t.k.concat(t.p || [])).forEach(c => { df[c] = (df[c] || 0) + 1; }); });
  const W = c => 1 + Math.log((I.length + 1) / ((df[c] || 0) + 1));
  const byId = id => I.find(t => t.id === id);

  function fill(s) {
    const x = Buddy.ctx ? Buddy.ctx() : {};
    return String(s).replace(/\{(\w+)\}/g, (_, k) => { const v = x[k]; return v == null || v === '' ? ({ name: 'friend', time: 'time-ish', date: 'today', battery: 'I cannot read the battery here.', weather: 'I cannot see the weather right now.' })[k] || '' : v; });
  }
  function say(t) {
    if (t.id === 'anotherjoke') t = byId('joke');
    const pool = t.r;
    let i = pool.map((_, j) => j).filter(j => t.used.indexOf(j) < 0); if (!i.length) { t.used = []; i = pool.map((_, j) => j); }
    const j = pick(i); t.used.push(j); st.node = t.id;
    return { text: fill(pool[j]), chips: (t.chips || []).slice(0, 4), fact: ['time', 'date', 'battery', 'weather'].indexOf(t.id) >= 0 };
  }

  function startRiddle() { const r = pick(RID); st.riddle = r; st.node = 'riddle'; return { text: r[0], chips: ['Hint', 'Give up'], fact: true }; }
  function riddleTurn(q, cs) {
    const r = st.riddle;
    if (/give up|reveal|tell me the answer|idk|i do not know|dont know/.test(q.toLowerCase().replace(/[’']/g, ''))) { st.riddle = null; return { text: 'The answer: ' + r[2] + ' Not bad for a hard one. Fancy another?', chips: ['Another riddle', 'Tell me a joke'], fact: true }; }
    if (/\bhint\b/i.test(q)) return { text: 'Hint: it starts with “' + r[1][0].toUpperCase() + '”.', chips: ['Give up'], fact: true };
    const hit = r[1].split(' ').some(a => cs.indexOf(a) >= 0 || q.toLowerCase().indexOf(a) >= 0);
    if (hit) { st.riddle = null; return { text: pick(['Yes! ' + r[2] + ' You got it. I would clap but I would hit my own nose.', 'Correct! ' + r[2] + ' Nice one, {name}.']).replace('{name}', (Buddy.ctx ? Buddy.ctx().name : '') || 'friend'), chips: ['Another riddle', 'Tell me a joke'], fact: true }; }
    return { text: pick(['Close, but not quite. Try again?', 'Hmm, not that one. Want a hint?']), chips: ['Hint', 'Give up'], fact: true };
  }

  function score(t, cs, raw) {
    let s = 0;
    t.k.forEach(c => { if (cs.indexOf(c) >= 0) s += W(c); });
    if (t.rx && t.rx.test(raw)) s += 6;
    if (t.p && t.p.indexOf(st.node) >= 0) s += 1.5;
    else if (t.p && st.node !== 'riddle') s -= 1.5;
    return s;
  }

  function reply(q) {
    q = String(q || '').trim(); st.turn++;
    const raw = q.toLowerCase().replace(/[’]/g, "'"), cs = concepts(focus(q));
    /* safety first: not clumsy, not funny */
    if (/(kill myself|suicid|end my life|want to die|wanna die|hurt myself|self.?harm|do not want to live|don.?t want to live)/.test(raw)) {
      st.node = null;
      return { text: 'I am really glad you told me, {name}. You matter. I am only a small offline helper, so please reach out to someone you trust right now, or call your local emergency number or a crisis line. If you are in immediate danger, please go to the nearest hospital or ask someone nearby to stay with you.'.replace('{name}', (Buddy.ctx && Buddy.ctx().name) || 'friend'), chips: [], fact: true };
    }
    { const gt = grammarTurn(q); if (gt) { st.node = null; return gt; } }
    if (st.riddle) return riddleTurn(q, cs);
    if (/(another|one more|give me a|tell me a|play a)\s+riddle|riddle me|^riddle/.test(raw) || (cs.indexOf('riddle') >= 0 && cs.length <= 3)) return startRiddle();
    const short = cs.length <= 3, cur = st.node && byId(st.node);
    /* chips and answers that branch from where we are */
    if (short && cur) {
      if (cs.indexOf('yes') >= 0 && cur.yes) return say(byId(cur.yes));
      if (cs.indexOf('more') >= 0 && !cs.includes('joke')) return say(cur);
      if (cs.indexOf('no') >= 0 && cur.chips.length) return { text: 'No problem. Want something else? I have a few ideas.', chips: ['Tell me a joke', 'Give me a riddle', 'Cheer me up'], fact: true };
    }
    let best = null, bs = 0;
    const sraw = /\b(not|never|cannot|no|dont|don't|wont|won't|cant|can't|hardly)\b/.test(raw) ? focus(q) : raw;
    I.forEach(t => { const s = score(t, cs, sraw); if (s > bs) { bs = s; best = t; } });
    { const a0 = analyze(q); if (best && a0.question && a0.kind && !/\b(i|me|my|we|you|your)\b/.test(normalize(q)) && ['time', 'date', 'battery', 'weather'].indexOf(best.id) < 0) best = null; }
    if (best && bs >= 1.2) return say(best);
    st.node = null;
    const an = analyze(q), nm = gname();
    const feel = /\b(i am|i feel|feeling|i was|i get|i got)\b/.test(normalize(q)) && an.words.find((w, i) => an.pos[i] === 'adjective' && !/^(very|more|other|own|same|first|last|next)$/.test(w));
    if (feel) return { text: pick(['Feeling ' + feel + ', hm? Thanks for telling me, ' + nm + '. What made you feel that way?', 'So you are ' + feel + '. I am listening, ' + nm + '. Tell me more?']), chips: ['Cheer me up', 'Tell me a joke', 'I am bored'], fact: true };
    if (an.question && an.words.length > 2) return { text: pick(['That is a ' + (an.kind || 'good') + ' question, ' + nm + ', and my offline brain is small. When you are online with an AI key set up, Clin-AI answers this properly.', 'I wish I knew that one. I am the small offline helper; Clin-AI can take it once you are online.']), chips: ['Tell me a joke', 'What is a conjunction?', 'Help with my phone'], fact: true };
    return { text: pick(["Hmm, I did not catch that, and I may have walked into the wall again. Try different words?", "I tripped over that one. Say it another way, or pick something below.", "My word-brain wobbled. Could you rephrase? Short sentences help me."]), chips: ['Tell me a joke', 'I am bored', 'Help with my phone', 'Cheer me up'], fact: true };
  }

  /* ---------- the clumsy layer ---------- */
  function clumsy(res) {
    if (!res || res.fact) return res;
    const r = Math.random(), t = res.text;
    if (r < 0.15) res.text = pick(['Oops. ', 'Whoops, nearly tripped. ', '*bumps into desk* ', 'Sorry, dropped my notes. ']) + t;
    else if (r < 0.27) res.text = t + '\n' + pick(['(I just knocked a cup over. All fine.)', '*trips on a cable, recovers elegantly* Ish.', '…did I say that out loud? Anyway!']);
    else if (r < 0.37) {
      const ws = t.split(' '), idx = ws.findIndex((w, i) => i > 1 && /^[a-z]{5,}$/.test(w));
      if (idx > 0) { const w = ws[idx]; ws[idx] = w[0] + w[2] + w[1] + w.slice(3); res.text = ws.join(' ') + ' *' + w + ', sorry!'; }
    }
    return res;
  }

  /* ---------- English grammar layer: parts of speech, negation, clauses, grammar questions ---------- */
  const L = s => s.split(/\s+/);
  const COORD = new Set(L('and but or nor yet so'));
  const SUBC = new Set(L('because although though while whereas if unless once whenever wherever whether than as when'));
  const PREP = new Set(L('in on at by with from to of for about above across after against along among around before behind below beneath beside between beyond down during except inside into like near off onto out outside over past through throughout toward towards under until up upon within without since via'));
  const DETS = new Set(L('a an the this that these those my your his its our their some any no every each either neither much many few several all both another other what which whose enough'));
  const PRON = new Set(L('i me you he him she her it we us they them myself yourself himself herself itself ourselves themselves who whom whoever mine yours hers ours theirs someone somebody something anyone anybody anything everyone everybody everything nobody nothing none'));
  const AUXS = new Set(L('am is are was were be been being have has had do does did will would shall should can could may might must'));
  const INTJ = new Set(L('oh wow hey hello hi oops ouch yay hmm ugh yes yeah nope okay ok please thanks bye hooray alas aha eh'));
  const NEGW = new Set(L('not never cannot hardly barely'));
  const INTENS = new Set(L('very really quite extremely too pretty rather fairly totally absolutely super slightly kinda sorta so truly incredibly deeply'));
  const ADV = new Set(L('now then here there today tomorrow yesterday tonight always often sometimes soon later again already still just only also even maybe perhaps quickly slowly well badly fast hard almost nearly together away back far home early late forever somewhere anywhere everywhere almost instead anyway however therefore moreover meanwhile otherwise'));
  const ADJ = new Set(L('good bad big small little large huge tiny happy sad angry mad tired hungry thirsty bored scared nervous excited funny kind nice great awesome terrible horrible awful beautiful pretty ugly smart clever stupid slow fast quick easy hard difficult simple cold hot warm cool new old young tall short long wide narrow heavy light dark bright loud quiet clean dirty rich poor free busy ready sure real true false wrong right sick well fine lonely alone proud sorry glad lucky strong weak soft sweet sour bitter fresh empty full open closed early late high low deep shallow dry wet red blue green yellow black white pink purple orange brown grey gray important different same other own special strange weird normal sleepy lazy crazy sensible cheerful anxious upset annoyed worried confused calm gentle brave careful dangerous safe famous favorite favourite best better worse worst next last first second final main whole entire public private local global digital electric human natural nervous cute lovely wonderful amazing fantastic brilliant gorgeous delicious spicy salty healthy unhealthy rude polite honest friendly selfish generous patient impatient curious serious silly mean cruel gentle noisy peaceful comfortable uncomfortable expensive cheap useful useless possible impossible ready afraid aware certain clear dead alive married single'));
  const VERBS = new Set(L('go went gone get got make made know knew think thought take took see saw come came want look use find found give gave tell told work call try ask need feel felt become leave left put mean meant keep kept let begin began seem help talk turn start show hear heard play run ran move like live believe hold bring brought happen write wrote provide sit stand lose lost pay paid meet met include continue set learn change lead understand watch follow stop create speak spoke read allow add spend grow open walk win offer remember love consider appear buy bought wait serve die send expect build stay fall cut reach kill remain eat ate sleep slept sing sang dance drink drank cook study say said do'));
  const NOUNS = L('time person year way day thing man world life hand part child eye woman place week case point government company number group problem fact apple dog cat house phone water book friend family school money music game food city country night morning battery weather message story car tree river mountain teacher doctor student window door table chair idea question answer');
  const MULTI = { that: ['determiner', 'pronoun', 'subordinating conjunction'], for: ['preposition', 'coordinating conjunction'], so: ['coordinating conjunction', 'adverb'], like: ['verb', 'preposition', 'conjunction'], well: ['adverb', 'adjective', 'noun', 'interjection'], light: ['noun', 'adjective', 'verb'], fast: ['adjective', 'adverb'], hard: ['adjective', 'adverb'], still: ['adverb', 'adjective', 'conjunction'], yet: ['adverb', 'coordinating conjunction'], while: ['subordinating conjunction', 'noun'], after: ['preposition', 'subordinating conjunction', 'adverb'], before: ['preposition', 'subordinating conjunction', 'adverb'], since: ['preposition', 'subordinating conjunction', 'adverb'], until: ['preposition', 'subordinating conjunction'], as: ['subordinating conjunction', 'preposition', 'adverb'], but: ['coordinating conjunction', 'preposition', 'adverb'], right: ['adjective', 'adverb', 'noun'], work: ['noun', 'verb'], play: ['noun', 'verb'], run: ['noun', 'verb'], love: ['noun', 'verb'], help: ['noun', 'verb'], water: ['noun', 'verb'], close: ['verb', 'adjective', 'adverb'], last: ['adjective', 'adverb', 'noun', 'verb'], fine: ['adjective', 'adverb', 'noun'], round: ['adjective', 'noun', 'verb', 'preposition'], fall: ['verb', 'noun'], watch: ['verb', 'noun'], more: ['determiner', 'adverb', 'pronoun'], what: ['pronoun', 'determiner', 'interjection'], her: ['pronoun', 'determiner'], one: ['noun', 'pronoun', 'determiner'], all: ['determiner', 'pronoun', 'adverb'], no: ['determiner', 'adverb', 'interjection'], not: ['adverb'], very: ['adverb', 'adjective'], quick: ['adjective', 'adverb'], only: ['adverb', 'adjective', 'conjunction'] };
  function posOf(w, prev) {
    w = w.toLowerCase().replace(/^'+|'+$/g, '');
    if (!w) return '';
    if (/^\d+([.,]\d+)?$/.test(w)) return 'number';
    if (NEGW.has(w)) return 'adverb (negation)';
    if (w === 'that') return /^(think|know|say|said|believe|feel|hope|sure|glad|so|thought|told|mean|see|saw)$/.test(prev || '') ? 'subordinating conjunction' : 'determiner';
    if (w === 'a' || w === 'an' || w === 'the') return 'article (determiner)';
    if (w === 'no') return 'determiner';
    if (AUXS.has(w)) return 'auxiliary verb';
    if (PRON.has(w)) return 'pronoun';
    if (COORD.has(w)) return 'coordinating conjunction';
    if (PREP.has(w)) return 'preposition';
    if (SUBC.has(w)) return 'subordinating conjunction';
    if (DETS.has(w)) return 'determiner';
    if (INTJ.has(w)) return 'interjection';
    if (INTENS.has(w)) return 'adverb';
    if (ADJ.has(w)) return 'adjective';
    if (ADV.has(w)) return 'adverb';
    if (VERBS.has(w)) return 'verb';
    if (w.length > 3 && /ly$/.test(w) && !/(family|only|reply|supply|july|apply|rally|belly|bully|jelly|ally|italy)$/.test(w)) return 'adverb';
    if (w.length > 4 && /(ing|ed)$/.test(w)) return 'verb';
    if (w.length > 4 && /(ful|less|ous|ive|able|ible|ic|ish|ant|ent|ary)$/.test(w)) return 'adjective';
    if (/^(re|un)[a-z]{4,}$/.test(w) && VERBS.has(w.slice(2))) return 'verb';
    return 'noun';
  }
  const WH = /^(what|why|how|when|where|who|whom|whose|which)$/;
  function analyze(q) {
    const words = String(q).toLowerCase().replace(/[’]/g, "'").match(/[a-z0-9']+/g) || [];
    const pos = words.map((w, i) => posOf(w, words[i - 1]));
    const first = words[0] || '';
    const question = /\?\s*$/.test(q) || WH.test(first) || (AUXS.has(first) && words.length > 2);
    const conj = words.filter((w, i) => /conjunction/.test(pos[i]));
    return { words, pos, question, kind: WH.test(first) ? first : '', conj, clauses: 1 + conj.length };
  }
  const GDEF = {
    noun: ['A noun names a person, place, thing or idea: dog, Lagos, happiness, battery.', 'noun'],
    verb: ['A verb shows an action or a state: run, think, be, feel. Every clause needs one.', 'verb'],
    adjective: ['An adjective describes a noun or pronoun and answers which one, what kind or how many: a big house, she is happy, three cats.', 'adjective'],
    adverb: ['An adverb describes a verb, an adjective or another adverb. It answers how, when, where or how much: runs quickly, very tall, almost never.', 'adverb'],
    pronoun: ['A pronoun stands in for a noun: I, you, she, they, it, who. It stops you repeating names.', 'pronoun'],
    preposition: ['A preposition links a noun to the rest of the sentence and shows place, time or direction: in the box, after lunch, with me.', 'preposition'],
    conjunction: ['A conjunction joins words, phrases or clauses.\nCoordinating (FANBOYS): for, and, nor, but, or, yet, so. Subordinating: because, although, while, if, unless, since. Correlative pairs: either…or, neither…nor, both…and.\nExample: I was tired, but I kept going.', 'conjunction'],
    determiner: ['A determiner comes before a noun and tells which one or how much: the, a, an (articles), this, my, some, every, many.', 'determiner'],
    article: ['The articles are a, an and the. A and an are indefinite (any one), the is definite (a specific one). Use an before a vowel sound.', 'determiner'],
    interjection: ['An interjection is a short burst of feeling: wow, oops, ouch, yay, hmm.', 'interjection'],
    auxiliary: ['An auxiliary (helping) verb supports the main verb to make tense, questions or negatives: am, is, have, do, will, can, must. Example: I am running.', 'auxiliary verb'],
    clause: ['A clause has a subject and a verb. An independent clause can stand alone (It rained). A dependent clause cannot (because it rained). Conjunctions join them.', ''],
    sentence: ['A sentence is a complete thought with a subject and a predicate. It can state, ask, command or exclaim.', ''],
    tense: ['Tense shows time. Past: walked. Present: walk. Future: will walk. Each also has continuous (was walking) and perfect (had walked) forms.', ''],
  };
  const GALIAS = { adj: 'adjective', adv: 'adverb', conj: 'conjunction', prep: 'preposition', pron: 'pronoun', articles: 'article', 'helping verb': 'auxiliary', 'auxiliary verb': 'auxiliary', 'modal verb': 'auxiliary', 'part of speech': null, 'parts of speech': null, 'determiners': 'determiner' };
  function gkey(x) {
    x = String(x || '').toLowerCase().trim().replace(/^(an?|the)\s+/, '');
    if (x in GALIAS) return GALIAS[x];
    if (GDEF[x]) return x;
    const s = x.replace(/e?s$/, '');
    if (GDEF[s]) return s;
    if (GDEF[x.replace(/s$/, '')]) return x.replace(/s$/, '');
    return null;
  }
  function sample(arr, n) { const a = arr.slice(), o = []; while (a.length && o.length < n) o.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]); return o; }
  function examplesFor(k) {
    const src = { noun: NOUNS, verb: [...VERBS], adjective: [...ADJ], adverb: [...ADV, ...INTENS], pronoun: [...PRON], preposition: [...PREP], conjunction: [...COORD, ...SUBC], determiner: [...DETS], article: ['a', 'an', 'the'], interjection: [...INTJ], auxiliary: [...AUXS] }[k];
    return src ? sample(src, 9).join(', ') : '';
  }
  const gname = () => (Buddy.ctx ? Buddy.ctx().name : '') || 'friend';
  function gchips(k) { const o = []; if (k && GDEF[k] && GDEF[k][1]) o.push('Examples of ' + (k === 'article' ? 'articles' : k + 's')); o.push('Parse: I am tired but happy'); o.push('What is a conjunction?'); return o.slice(0, 3); }
  function parseLine(s) {
    const a = analyze(s); if (!a.words.length) return null;
    const rows = a.words.slice(0, 16).map((w, i) => w + ' = ' + a.pos[i]);
    return { text: 'Here is how I read it:\n' + rows.join('\n') + '\n' + (a.question ? 'It is a question.' : 'It is a statement.') + (a.conj.length ? ' It has ' + (a.conj.length + 1) + ' parts joined by “' + a.conj.join('”, “') + '”.' : ''), chips: ['What is a conjunction?', 'What is an adjective?'], fact: true };
  }
  function grammarTurn(q) {
    const raw = q.trim().replace(/[’]/g, "'"), low = raw.toLowerCase().replace(/[?!.]+$/, '');
    let m;
    if ((m = low.match(/^(?:parse|tag|analy[sz]e|diagram|break down|label)\s*(?:this|the sentence|sentence|grammar of)?\s*[:\-]?\s*["“']?(.+?)["”']?$/)) && m[1].split(/\s+/).length >= 2) return parseLine(m[1]);
    if ((m = low.match(/(?:part of speech|word class|what kind of word|grammar)\s+(?:is|of|for)\s+["“']?([a-z']+)["”']?$/)) || (m = low.match(/^(?:what is|what's|whats)\s+["“']([a-z']+)["”']\s*\??$/))) {
      const w = m[1], p = posOf(w), alt = MULTI[w];
      return { text: '“' + w + '” is usually ' + (/^[aeiou]/.test(p) ? 'an ' : 'a ') + p + '.' + (alt ? ' It can also work as: ' + alt.filter(x => x !== p).join(', ') + ', depending on the sentence.' : ''), chips: ['Parse: I am tired but happy', 'What is a conjunction?'], fact: true };
    }
    if ((m = low.match(/^is\s+["“']?([a-z']+)["”']?\s+(?:an?\s+)?(noun|verb|adjective|adverb|pronoun|preposition|conjunction|determiner|article|interjection)\b/))) {
      const w = m[1], want = m[2], p = posOf(w), all = [p].concat(MULTI[w] || []);
      const yes = all.some(x => x.indexOf(want) >= 0 || (want === 'article' && /article/.test(x)));
      return { text: yes ? 'Yes, “' + w + '” can be ' + (/^[aeiou]/.test(want) ? 'an ' : 'a ') + want + '.' + (all.length > 1 ? ' It can also be: ' + [...new Set(all)].filter(x => x.indexOf(want) < 0).join(', ') + '.' : '') : 'Not usually. I read “' + w + '” as ' + (/^[aeiou]/.test(p) ? 'an ' : 'a ') + p + '.', chips: ['Examples of ' + want + 's', 'What is a conjunction?'], fact: true };
    }
    if ((m = low.match(/^(?:give me |show me |list |name |some |any )*(?:more )?(?:examples?|samples?)\s+(?:of\s+)?(.+)$/)) || (m = low.match(/^(?:list|name|give me)\s+(?:some\s+)?(.+)$/))) {
      const k = gkey(m[1]); if (k && examplesFor(k)) return { text: 'Some ' + (k === 'article' ? 'articles' : k + 's') + ': ' + examplesFor(k) + '.', chips: ['Examples of ' + (k === 'article' ? 'articles' : k + 's'), 'What is a ' + k + '?'], fact: true };
    }
    if ((m = low.match(/^(?:what is|what's|whats|what are|define|explain|meaning of|tell me about|describe|teach me)\s+(?:the\s+|an?\s+)?(.+)$/)) || (m = low.match(/^(.+?)\s+(?:meaning|definition)$/))) {
      const k = gkey(m[1]);
      if (k) { const d = GDEF[k], ex = examplesFor(k); return { text: d[0] + (ex ? '\nExamples: ' + ex + '.' : ''), chips: gchips(k), fact: true }; }
      if (/^(parts? of speech|grammar|english|word classes)$/.test(m[1])) return { text: 'English words fall into parts of speech: noun, verb, adjective, adverb, pronoun, preposition, conjunction, determiner and interjection. Ask me about any one, ask for examples, or type “Parse:” and a sentence.', chips: ['What is an adjective?', 'What is a conjunction?', 'Parse: I am tired but happy'], fact: true };
    }
    return null;
  }

  /* contractions, negation and contrast: so “I am not happy” and “tired but happy” are read correctly */
  const CONTR = [[/\bcan't\b/g, 'cannot'], [/\bwon't\b/g, 'will not'], [/\bain't\b/g, 'is not'], [/n't\b/g, ' not'], [/\bi'm\b/g, 'i am'], [/\b(it|that|there|here|he|she|what|who|where|how)'s\b/g, '$1 is'], [/'re\b/g, ' are'], [/'ve\b/g, ' have'], [/'ll\b/g, ' will'], [/'d\b/g, ' would'], [/\bwanna\b/g, 'want to'], [/\bgonna\b/g, 'going to'], [/\bim\b/g, 'i am'], [/\bdont\b/g, 'do not'], [/\bcant\b/g, 'cannot'], [/\bdidnt\b/g, 'did not'], [/\bisnt\b/g, 'is not'], [/\bwont\b/g, 'will not'], [/\bdoesnt\b/g, 'does not']];
  const POSI = L('happy glad good great fine okay ok well nice cool awesome amazing wonderful excited proud lovely fantastic'), NEGI = L('sad unhappy angry mad upset bored stressed anxious worried nervous scared lonely depressed tired sleepy bad terrible awful horrible rough');
  const ANT = {}; POSI.forEach(w => { ANT[w] = 'sad'; }); NEGI.forEach(w => { ANT[w] = 'happy'; });
  const SKIP = new Set(['very', 'really', 'that', 'too', 'so', 'at', 'all', 'feel', 'feeling', 'be', 'being', 'am', 'is', 'are', 'was', 'a', 'an', 'the', 'to', 'it', 'do', 'does', 'did', 'have', 'has', 'been', 'quite', 'going']);
  function normalize(q) {
    let s = String(q).toLowerCase().replace(/[’]/g, "'");
    CONTR.forEach(([a, b]) => { s = s.replace(a, b); });
    const t = s.split(/[^a-z0-9']+/).filter(Boolean);
    for (let i = 0; i < t.length; i++) {
      if (!NEGW.has(t[i]) && !(t[i] === 'no' && i + 1 < t.length)) continue;
      let j = i + 1, hops = 0;
      while (j < t.length && hops < 3 && SKIP.has(t[j]) ) { j++; hops++; }
      if (j >= t.length) continue;
      if (ANT[t[j]]) { t.splice(i, j - i + 1, ANT[t[j]]); }
      else if (/^(want|like|need|care|ask|give|tell|love|wish|feel)$/.test(t[j]) && t[i] !== 'no') { t.length = i; }
      else if (t[i] !== 'no') { t.splice(i, j - i + 1); i--; }
      else { t.splice(j, 1); }
    }
    return t.join(' ');
  }
  function focus(q) {
    const s = normalize(q), segs = s.split(/\b(?:but|however|nevertheless|although|though|except|whereas)\b/).map(x => x.trim()).filter(Boolean);
    if (segs.length > 1) { const last = segs[segs.length - 1]; if (concepts(last).length) return last; }
    return s;
  }

  const Buddy = window.Buddy = {
    ctx: null,
    reply(q) { const res = reply(q); return clumsy(res); },
    reset() { st.node = null; st.riddle = null; },
    /* exposed for tests */ _concepts: concepts,
  };
})();
