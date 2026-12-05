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
    const raw = q.toLowerCase().replace(/[’]/g, "'"), cs = concepts(q);
    /* safety first: not clumsy, not funny */
    if (/(kill myself|suicid|end my life|want to die|wanna die|hurt myself|self.?harm|do not want to live|don.?t want to live)/.test(raw)) {
      st.node = null;
      return { text: 'I am really glad you told me, {name}. You matter. I am only a small offline helper, so please reach out to someone you trust right now, or call your local emergency number or a crisis line. If you are in immediate danger, please go to the nearest hospital or ask someone nearby to stay with you.'.replace('{name}', (Buddy.ctx && Buddy.ctx().name) || 'friend'), chips: [], fact: true };
    }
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
    I.forEach(t => { const s = score(t, cs, raw); if (s > bs) { bs = s; best = t; } });
    if (best && bs >= 1.2) return say(best);
    st.node = null;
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

  const Buddy = window.Buddy = {
    ctx: null,
    reply(q) { const res = reply(q); return clumsy(res); },
    reset() { st.node = null; st.riddle = null; },
    /* exposed for tests */ _concepts: concepts,
  };
})();
