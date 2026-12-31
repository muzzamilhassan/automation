// Finished Shorts for the simple explainer (docs/superpowers/specs/2026-12-29-simple-explainer-template.md SE9), written for this
// project on 29 Dec 2026. Used first, in order, each once; then the AI writes (lib/simple-short.mjs). Every fact was read on the
// page named in `source`; the counts are worked out in the text itself. Scenes point at sentences (from 1); the tests hold that
// every word and number in a picture is spoken in its own sentences.
export const SIMPLE_SHORTS_UNTIL = Date.UTC(2027, 1, 12);
const I = (on, label, icon, x = {}) => ({ on, label, ...(icon ? { icon } : {}), ...x });
export const SIMPLE_SHORTS = Object.freeze([
  { title: 'Why Long Chats Eat Your Limit', thumb: 'Long Chats Eat Limits', source: 'https://platform.openai.com/docs/guides/conversation-state', says: [
    'Why does one long AI chat use up your limit so fast?', 'Imagine a helper with no memory.', 'You ask a question.', 'The helper writes it in a notebook, and answers you.', 'Then you ask again.', 'But the helper has forgotten everything.', 'So first, he reads the whole notebook, from page one.',
    'An AI chat works the same way.', 'When you press send, your whole chat goes back to the AI.', 'Not just your last message.', "Let's count it.", 'Say every message is one page.', 'First message, one page to read.', 'By the tenth message, ten pages.', 'Add them all up.', 'You sent ten messages, but the AI read fifty-five pages.',
    'Now start a new chat after five messages.', 'Same ten messages, but only thirty pages.', 'So remember.', 'New topic? New chat.', 'Chat too long? Ask for a short summary, and start fresh with it.', 'Your AI is reading your whole chat, every single time.'],
  scenes: [
    { s: [1, 1], kind: 'meter', head: 'Why long chats eat your !limit!', tag: 'your limit', items: [I('limit', 'Your limit', 'gauge', { tone: 'red' })] },
    { s: [2, 7], kind: 'flow', head: 'A helper with !no memory!', tag: 'a helper', items: [I('ask', 'You', 'user'), I('helper writes', 'Helper', 'mood-smile', { via: 'question', sub: 'no memory' }), I('notebook', 'Notebook', 'notebook', { via: 'writes' })] },
    { s: [8, 10], kind: 'flow', head: 'AI chat works *the same way*', tag: 'your chat', items: [I('send', 'You', 'user'), I('goes back', 'The AI', 'robot', { via: 'whole chat', tone: 'blue', sub: 'not just the last' })] },
    { s: [11, 16], kind: 'pile', head: 'Ten messages, !55 pages!', tag: 'pages to read', items: [I('one page to read', 'first message', null, { value: '1' }), I('ten pages', 'tenth message', null, { value: '10' }), I('fifty-five pages', 'pages', null, { value: '55', tone: 'red' })] },
    { s: [17, 18], kind: 'bars', head: 'Same messages, *two* chats', tag: 'pages', items: [I('ten messages', 'messages', 'message-2', { value: '10' }), I('thirty pages', 'pages', 'file-text', { value: '30', tone: 'green' })] },
    { s: [19, 21], kind: 'list', head: 'Two *easy* rules', tag: 'remember', items: [I('New topic', 'New topic? New chat', 'plus'), I('summary', 'Ask for a summary', 'file-text', { sub: 'and start fresh' })] },
    { s: [22, 22], kind: 'say', head: 'The whole chat, *every* time', icon: 'eye', items: [] }] },

  { title: 'Why AI Makes Things Up', source: 'https://openai.com/index/why-language-models-hallucinate/', says: [
    'Why does AI sometimes tell you something that is simply not true?', 'Think of a school test.', 'You do not know the answer to question five.', 'If you leave it empty, you get zero points.', 'If you guess, you may get lucky.', 'So you guess.', 'AI learned the same thing.',
    'It was trained and tested again and again.', 'A right answer gets a point.', 'Saying I do not know gets nothing.', 'So guessing wins.', 'OpenAI looked at this problem, and said the same: the tests reward guessing.', 'And here is the hard part.', 'A guess sounds exactly as sure as a fact.',
    'The AI is not lying to you.', 'It is filling in the empty space.', 'So what can you do?', 'Ask where the answer comes from.', 'Open the page, and look for yourself.', 'And tell the AI: if you are not sure, say so.', 'Trust it like a clever friend who never says, I do not know.'],
  scenes: [
    { s: [1, 1], kind: 'say', head: 'Why AI makes !things! up', icon: 'question-mark', items: [] },
    { s: [2, 6], kind: 'versus', head: 'You do not *know* the answer', tag: 'a school test', items: [I('empty', 'Empty', 'file-text', { tone: 'red', sub: 'zero points' }), I('guess', 'Guess', 'dice', { tone: 'green', sub: 'may get lucky' })] },
    { s: [7, 11], kind: 'list', head: 'So *guessing* wins', tag: 'trained and tested', items: [I('trained', 'Tested again and again', 'repeat'), I('right answer', 'Right answer: a point', 'check', { tone: 'green' }), I('Saying', 'I do not know: nothing', 'x', { tone: 'red' })] },
    { s: [12, 14], kind: 'versus', head: 'Both sound !sure!', tag: 'guess or fact', items: [I('guess sounds', 'A guess', 'dice', { tone: 'red' }), I('fact', 'A fact', 'shield-check', { tone: 'green' })] },
    { s: [15, 16], kind: 'say', head: 'It is *not* lying', icon: 'pencil', items: [] },
    { s: [17, 20], kind: 'list', head: 'What *can* you do?', tag: 'what can you do', items: [I('where', 'Ask where it comes from', 'search'), I('Open', 'Open the page', 'world'), I('look for', 'Look for yourself', 'eye'), I('not sure', 'Not sure? Say so', 'message-2')] },
    { s: [21, 21], kind: 'say', head: 'A *clever* friend', icon: 'mood-smile', items: [] }] },

  { title: 'What Is An AI Token?', source: 'https://help.openai.com/en/articles/4936856-what-are-tokens-and-how-to-count-them', says: [
    'AI does not count your words.', 'It counts something else, and that is what you pay for.', 'Imagine a baker who cuts every loaf of bread into slices.', 'He does not sell bread.', 'He sells slices.', 'AI does the same with your text.', 'It cuts every sentence into small pieces.', 'One piece is called a token.',
    'A short word is one token.', 'A long word is cut into two or three.', 'Even a full stop can be a token.', 'So how many do you use?', 'Seventy-five English words are about one hundred tokens.', 'You pay for the tokens you send.', 'And you pay for the tokens that come back.', 'A longer question costs more.', 'A longer answer costs more too.',
    'So ask for a short answer when a short answer is enough.', 'Fewer slices, smaller bill.'],
  scenes: [
    { s: [1, 2], kind: 'versus', head: 'AI does not count your *words*', tag: 'what you pay for', items: [I('words', 'Your words', 'file-text'), I('something else', 'Something else', 'question-mark', { tone: 'red', sub: 'what you pay for' })] },
    { s: [3, 5], kind: 'flow', head: 'Think of a *baker*', tag: 'bread', items: [I('baker', 'Baker', 'user'), I('loaf', 'Bread', 'bread'), I('slices', 'Slices', 'stack-2', { via: 'cuts', tone: 'blue' })] },
    { s: [6, 8], kind: 'flow', head: 'AI cuts your *text*', tag: 'your text', items: [I('text', 'Your text', 'file-text'), I('cuts', 'AI', 'robot'), I('One piece', 'Token', 'puzzle', { via: 'cuts', sub: 'one piece', tone: 'blue' })] },
    { s: [9, 11], kind: 'list', head: 'How big is a *token*?', tag: 'one token', items: [I('short word', 'A short word', 'puzzle', { sub: 'one token' }), I('long word', 'A long word', 'scissors', { sub: 'two or three' }), I('full stop', 'A full stop', 'circle-dashed', { sub: 'can be a token' })] },
    { s: [12, 13], kind: 'big', head: 'How many do you *use*?', tag: 'words and tokens', items: [I('Seventy-five', 'English words', 'file-text', { value: '75' }), I('one hundred', 'tokens', 'puzzle', { value: '100', tone: 'red' })] },
    { s: [14, 17], kind: 'flow', head: 'You pay !both! ways', tag: 'you pay', items: [I('send', 'You', 'user', { sub: 'longer question' }), I('tokens', 'AI', 'robot', { via: 'tokens', tone: 'blue' })], back: { on: 'come back', label: 'tokens' } },
    { s: [18, 19], kind: 'meter', head: 'Fewer slices, *smaller* bill', tag: 'short answer', items: [I('short answer', 'Short answer', 'message-2', { tone: 'green', sub: 'smaller bill' })] }] },

  { title: 'How Much Power Is One Question?', thumb: 'How Much Power?', source: 'https://cloud.google.com/blog/products/infrastructure/measuring-the-environmental-impact-of-ai-inference', says: [
    'How much electricity does one AI question use?', 'Google measured its own AI, and shared the number.', 'Think of your TV.', 'Turn it on, and count to nine.', 'That is more power than one normal text question.', 'And the water?', 'About five drops.', 'So one question is tiny.', 'Then why does everybody talk about AI and power?',
    'Because nobody asks only one question.', 'One drop of rain is nothing.', 'A million drops is a flood.', 'Millions of people ask, all day long.', 'And that number is for a normal text question.', 'Long answers, pictures and videos are a different story.', 'The computers also have to stay cool, day and night.', 'So the question itself is small.', 'The crowd is what makes it big.'],
  scenes: [
    { s: [1, 2], kind: 'flow', head: 'How much power is *one* question?', tag: 'one question', items: [I('electricity', 'Electricity', 'bolt'), I('AI question', 'One question', 'message-2'), I('number', 'The number', 'calculator', { tone: 'blue' })] },
    { s: [3, 5], kind: 'versus', head: 'Think of your *TV*', tag: 'your TV', items: [I('count to nine', 'TV', 'device-desktop', { sub: 'count to nine', tone: 'red' }), I('one normal', 'One question', 'message-2', { tone: 'green' })] },
    { s: [6, 7], kind: 'pile', head: 'And the *water*?', tag: 'the water', items: [I('five drops', 'drops', null, { value: '5' })] },
    { s: [8, 9], kind: 'say', head: 'One question is *tiny*', icon: 'bolt', items: [] },
    { s: [10, 12], kind: 'versus', head: 'One drop, or a !flood!', tag: 'rain', items: [I('One drop', 'One drop', 'droplet', { sub: 'nothing' }), I('flood', 'A flood', 'umbrella', { tone: 'red', sub: 'a million drops' })] },
    { s: [13, 13], kind: 'row', head: 'Millions of *people* ask', tag: 'all day long', items: [I('people', 'People', 'users'), I('ask', 'Ask', 'question-mark'), I('all day', 'All day', 'clock')] },
    { s: [14, 16], kind: 'list', head: 'What needs *more*', tag: 'a different story', items: [I('Long answers', 'Long answers', 'file-text'), I('pictures', 'Pictures', 'photo'), I('videos', 'Videos', 'video'), I('cool', 'Stay cool', 'snowflake', { sub: 'day and night' })] },
    { s: [17, 18], kind: 'say', head: 'The !crowd! makes it big', icon: 'users', items: [] }] },

  { title: 'Does AI Remember You?', source: 'https://help.openai.com/en/articles/8590148-memory-faq', says: [
    'You told the AI your name last week.', 'Today it says hello, and it knows your name.', 'So does it remember you?', 'Not like a person does.', 'Think of a doctor who sees many people.', 'She cannot remember everybody.', 'So she writes a small note after every visit.', 'Next time, she reads the note before you walk in.', 'And you think, wow, she remembers me.',
    'An AI app does the same.', 'It saves small notes about you.', 'When you start a new chat, the app puts the notes in front of the AI.', 'The AI reads them, and only then it answers.', 'The AI did not change.', 'The notes did the work.', 'So here is a good habit.', 'Open the settings, and look for memory.', 'Read what is saved about you.', 'And delete what you do not like.', 'It is your notebook. You may tear out a page.'],
  scenes: [
    { s: [1, 2], kind: 'chat', head: 'It *knows* your name', tag: 'your name', items: [{ on: 'told', label: 'You told the AI your name', who: 'you' }, { on: 'hello', label: 'hello', who: 'ai' }] },
    { s: [3, 4], kind: 'say', head: 'Does it *remember* you?', icon: 'question-mark', items: [] },
    { s: [5, 9], kind: 'flow', head: 'A doctor with *small notes*', tag: 'a doctor', items: [I('doctor', 'Doctor', 'stethoscope', { sub: 'cannot remember' }), I('note', 'Note', 'notebook', { via: 'writes', tone: 'blue' }), I('reads the note', 'Next time', 'clock', { via: 'reads' }), I('wow', 'You', 'mood-smile', { tone: 'green' })] },
    { s: [10, 13], kind: 'flow', head: 'The app saves *notes*', tag: 'an AI app', items: [I('app', 'App', 'device-mobile'), I('notes about you', 'Notes', 'notebook', { via: 'saves' }), I('front of the AI', 'AI', 'robot', { via: 'reads', tone: 'blue' })] },
    { s: [14, 15], kind: 'versus', head: 'The *notes* did the work', tag: 'the AI', items: [I('AI', 'The AI', 'robot', { sub: 'did not change' }), I('notes', 'The notes', 'notebook', { sub: 'did the work', tone: 'green' })] },
    { s: [16, 19], kind: 'list', head: 'A *good* habit', tag: 'good habit', items: [I('settings', 'Open the settings', 'settings'), I('Read', 'Read what is saved', 'eye'), I('delete', 'Delete', 'trash', { sub: 'what you do not like' })] },
    { s: [20, 20], kind: 'say', head: 'It is *your* notebook', icon: 'notebook', items: [] }] },

  { title: 'Why AI Needs Special Chips', source: 'https://blogs.nvidia.com/blog/whats-the-difference-between-a-cpu-and-a-gpu/', says: [
    'Why does AI need special chips?', 'Your laptop already has a chip.', 'So why not use that one?', 'Imagine a kitchen.', 'In it stands one great cook.', 'She can make anything, but she makes one dish at a time.', 'That is the normal chip in your laptop.', 'Now imagine a second kitchen, with a thousand simple helpers.', 'None of them is a great cook.', 'But each one can cut a potato.', 'And all of them cut at the same moment.',
    'That is the special chip.', 'It is called a GPU.', 'It was made to draw video games.', 'Millions of small dots, all at once.', 'And AI is the same kind of work.', 'It is not one hard question.', 'It is a mountain of small, easy sums.', 'So the helpers win.', 'One great cook is clever.', 'But a thousand helpers are fast.'],
  scenes: [
    { s: [1, 3], kind: 'versus', head: 'Why *special* chips?', tag: 'chips', items: [I('special chips', 'Special chips', 'cpu', { tone: 'blue' }), I('laptop', 'Your laptop', 'device-laptop')] },
    { s: [4, 7], kind: 'flow', head: 'One *great* cook', tag: 'a kitchen', items: [I('great cook', 'One cook', 'tools-kitchen-2', { sub: 'can make anything' }), I('one dish', 'One dish', 'coffee', { sub: 'at a time' }), I('laptop', 'Your laptop', 'device-laptop', { tone: 'blue' })] },
    { s: [8, 11], kind: 'row', head: 'A *thousand* helpers', tag: 'second kitchen', items: [I('thousand', 'Thousand helpers', 'users', { tone: 'blue' }), I('potato', 'Cut a potato', 'scissors'), I('same moment', 'Same moment', 'clock')] },
    { s: [12, 15], kind: 'list', head: 'It is called a *GPU*', tag: 'special chip', items: [I('called', 'A GPU', 'cpu'), I('video games', 'Made to draw games', 'device-gamepad'), I('Millions', 'Millions of dots', 'table', { sub: 'all at once' })] },
    { s: [16, 18], kind: 'versus', head: 'Many *easy* sums', tag: 'AI work', items: [I('not one', 'Hard question', 'puzzle', { sub: 'not one' }), I('mountain', 'Easy sums', 'calculator', { sub: 'a mountain', tone: 'green' })] },
    { s: [19, 21], kind: 'versus', head: 'The *helpers* win', tag: 'cook or helpers', items: [I('great cook', 'One cook', 'tools-kitchen-2', { sub: 'clever' }), I('thousand helpers', 'The helpers', 'users', { sub: 'fast', tone: 'green' })] }] },

  { title: 'Same Question, Two Answers', source: 'https://developers.openai.com/api/docs/guides/text', says: [
    'Ask an AI the same question twice.', 'You get two different answers.', 'Is it broken?', 'No.', 'It is rolling dice.', 'An AI writes one small piece at a time.', 'Before every piece, it makes a list.', 'What could come next?', 'Say the sentence is: the sky is.', 'Blue is on top of the list.', 'But clear is on the list too.', 'And so is dark.',
    'Most of the time, the AI takes the top one.', 'But not every time.', 'Sometimes it picks the second word.', 'And one different word changes everything after it.', 'It is like a road with a small turn.', 'Turn left once, and you end up in another town.', 'That is good for stories and ideas.', 'It is bad for facts.', 'So for something important, ask twice.', 'If the two answers do not match, check them yourself.'],
  scenes: [
    { s: [1, 2], kind: 'flow', head: 'One question, *two* answers', tag: 'same question', items: [I('question', 'Same question', 'question-mark'), I('two different', 'Two answers', 'messages', { tone: 'blue', sub: 'different' })] },
    { s: [3, 5], kind: 'say', head: 'Is it !broken!?', icon: 'dice', items: [] },
    { s: [6, 8], kind: 'flow', head: 'One *piece* at a time', tag: 'an AI writes', items: [I('writes', 'AI', 'robot'), I('list', 'A list', 'list-check', { via: 'makes' }), I('come next', 'Next piece', 'puzzle', { tone: 'blue' })] },
    { s: [9, 12], kind: 'list', head: 'The sky *is…*', tag: 'the list', items: [I('Blue', 'Blue', 'arrow-up', { sub: 'on top' }), I('clear', 'Clear', 'sun'), I('dark', 'Dark', 'moon')] },
    { s: [13, 16], kind: 'versus', head: 'The top one, or the *second*', tag: 'the AI picks', items: [I('top one', 'The top one', 'arrow-up', { sub: 'most of the time' }), I('second word', 'Second word', 'arrows-shuffle', { sub: 'changes everything', tone: 'blue' })] },
    { s: [17, 18], kind: 'flow', head: 'One small *turn*', tag: 'a road', items: [I('road', 'Road', 'route'), I('Turn left', 'Turn left', 'directions'), I('another town', 'Another town', 'building-community', { tone: 'blue' })] },
    { s: [19, 20], kind: 'versus', head: 'Good or !bad!?', tag: 'stories or facts', items: [I('stories', 'Stories', 'book', { tone: 'green', sub: 'good' }), I('facts', 'Facts', 'file-search', { tone: 'red', sub: 'bad' })] },
    { s: [21, 22], kind: 'list', head: 'Something *important*?', tag: 'something important', items: [I('ask twice', 'Ask twice', 'repeat'), I('check', 'Check them yourself', 'search', { sub: 'do not match' })] }] },

  { title: 'What Happens In AI Training?', source: 'https://arxiv.org/abs/2005.14165', says: [
    'How does an AI learn to talk?', 'Nobody sits down and explains it the rules.', 'It plays one game, again and again.', 'The game is called: guess the next word.', 'Take a sentence from a book.', 'Hide the last word.', 'The AI makes a guess.', 'Wrong?', 'Then tiny knobs inside the AI turn a little.', 'And it tries again.', 'Think of an old radio.', 'You turn the knob until the voice is clear.',
    'An AI has a lot of knobs.', 'An older one, called GPT-3, had one hundred and seventy-five billion.', 'After a huge number of sentences, the guesses get good.', 'Then the training stops, and the knobs stay where they are.', 'So when you chat, the AI is not learning from zero.', 'School is over.', 'Now it is at work.'],
  scenes: [
    { s: [1, 2], kind: 'say', head: 'How does AI *learn* to talk?', icon: 'school', items: [] },
    { s: [3, 6], kind: 'flow', head: 'Guess the *next word*', tag: 'one game', items: [I('game', 'One game', 'puzzle', { sub: 'again and again' }), I('sentence', 'A sentence', 'book'), I('Hide', 'Hide the last word', 'question-mark', { tone: 'blue' })] },
    { s: [7, 10], kind: 'flow', head: 'Wrong? *Turn* the knobs', tag: 'the AI', items: [I('guess', 'A guess', 'dice'), I('Wrong', 'Wrong', 'x', { tone: 'red' }), I('knobs', 'Tiny knobs', 'adjustments', { via: 'turn', tone: 'blue' }), I('tries again', 'Tries again', 'repeat')] },
    { s: [11, 12], kind: 'flow', head: 'Like an old *radio*', tag: 'old radio', items: [I('radio', 'Old radio', 'antenna'), I('clear', 'Clear voice', 'volume', { via: 'turn', tone: 'green' })] },
    { s: [13, 14], kind: 'big', head: 'A *lot* of knobs', tag: 'GPT-3', items: [I('one hundred', 'knobs', 'adjustments', { value: '175 billion', sub: 'an older one' })] },
    { s: [15, 16], kind: 'list', head: 'Then the training *stops*', tag: 'the training', items: [I('guesses', 'The guesses get good', 'thumb-up'), I('stops', 'The training stops', 'hand-stop'), I('stay', 'The knobs stay', 'lock')] },
    { s: [17, 19], kind: 'versus', head: 'School is *over*', tag: 'school and work', items: [I('School', 'School', 'school', { sub: 'over' }), I('work', 'Work', 'briefcase', { sub: 'now', tone: 'green' })] }] },

  { title: 'Chatbot Or AI Agent?', source: 'https://www.anthropic.com/engineering/building-effective-agents', says: [
    'Everybody talks about AI agents.', 'What is the difference to a normal chatbot?', 'Say you want a train ticket.', 'You ask a chatbot.', 'It tells you how to buy one.', 'Then you do the work.', 'Now you ask an agent.', 'It opens the website.', 'It looks for a train.', 'It compares the prices.', 'And it comes back and says: this one is the best, shall I buy it?',
    'A chatbot talks.', 'An agent does things.', 'How?', 'It works in a circle.', 'Think, do one step, look at what happened, and think again.', 'Until the job is done.', 'But every step is one more question to the AI.', 'So an agent costs more.', 'And a mistake in step one follows it to the end.', 'So let it do the work, but keep the last yes for yourself.'],
  scenes: [
    { s: [1, 2], kind: 'versus', head: 'What is the *difference*?', tag: 'what is it', items: [I('agents', 'AI agents', 'robot', { tone: 'blue' }), I('chatbot', 'Normal chatbot', 'message-2')] },
    { s: [3, 6], kind: 'flow', head: 'A chatbot *tells* you', tag: 'train ticket', items: [I('you want', 'You', 'user', { sub: 'do the work' }), I('chatbot', 'Chatbot', 'message-2', { via: 'ask' })], back: { on: 'tells', label: 'tells you' } },
    { s: [7, 11], kind: 'list', head: 'An agent *does* it', tag: 'an agent', items: [I('website', 'Opens the website', 'world'), I('looks', 'Looks for a train', 'search'), I('compares', 'Compares the prices', 'scale'), I('shall', 'Shall I buy it?', 'question-mark')] },
    { s: [12, 13], kind: 'versus', head: 'Talk, or *do*?', tag: 'the difference', items: [I('talks', 'Chatbot', 'message-2', { sub: 'talks' }), I('agent', 'Agent', 'robot', { sub: 'does things', tone: 'blue' })] },
    { s: [14, 17], kind: 'flow', head: 'It works in a *circle*', tag: 'a circle', items: [I('Think', 'Think', 'brain'), I('do one step', 'Do one step', 'hand-finger'), I('look', 'Look', 'eye'), I('think again', 'Think again', 'repeat', { tone: 'blue' })] },
    { s: [18, 20], kind: 'list', head: 'Every step !costs!', tag: 'every step', items: [I('question', 'One more question', 'message-2'), I('costs more', 'Costs more', 'cash', { tone: 'red' }), I('mistake', 'A mistake follows it', 'alert-triangle', { tone: 'red' })] },
    { s: [21, 21], kind: 'say', head: 'Keep the *last yes*', icon: 'hand-stop', items: [] }] },

  { title: 'Why AI Forgets The Beginning', source: 'https://platform.claude.com/docs/en/build-with-claude/context-windows', says: [
    'You tell the AI something important.', 'One hour later, it acts as if you never said it.', 'Why?', 'Imagine a small desk.', 'You put one paper on it.', 'Then another one, and another one.', 'After a while, the desk is full.', 'You want to add a new paper.', 'So the oldest one has to go.', 'An AI has a desk too.', 'It is called the context window.',
    'Everything must fit on it.', 'Your questions.', 'Its answers.', 'The files you upload.', 'When the desk is full, some apps drop the oldest part.', 'Others make a short summary, and lose the details.', 'So in a long chat, say the important thing again.', 'Or start a new chat, and put it at the top.', 'It did not stop listening.', 'Its desk was full.'],
  scenes: [
    { s: [1, 3], kind: 'chat', head: 'Did it !forget! you?', tag: 'something important', items: [{ on: 'tell', label: 'something important', who: 'you' }, { on: 'never', label: 'you never said it', who: 'ai', tone: 'red' }] },
    { s: [4, 7], kind: 'meter', head: 'Imagine a *small desk*', tag: 'a small desk', items: [I('one paper', 'The desk', 'file-text', { tone: 'red', sub: 'full' })] },
    { s: [8, 9], kind: 'flow', head: 'The *oldest* one has to go', tag: 'the desk', items: [I('new paper', 'New paper', 'file-text', { tone: 'green' }), I('oldest', 'Oldest one', 'archive', { tone: 'red', sub: 'has to go' })] },
    { s: [10, 11], kind: 'say', head: 'The AI has a *desk* too', icon: 'maximize', items: [] },
    { s: [12, 15], kind: 'list', head: 'Everything must *fit*', tag: 'context window', items: [I('questions', 'Your questions', 'question-mark'), I('answers', 'Its answers', 'message-2'), I('files', 'The files', 'folder', { sub: 'you upload' })] },
    { s: [16, 17], kind: 'versus', head: 'When the desk is !full!', tag: 'some apps', items: [I('drop', 'Drop it', 'trash', { sub: 'the oldest part', tone: 'red' }), I('summary', 'Short summary', 'file-text', { sub: 'lose the details' })] },
    { s: [18, 19], kind: 'list', head: 'What *helps*', tag: 'long chat', items: [I('again', 'Say it again', 'repeat'), I('new chat', 'Start a new chat', 'plus', { sub: 'put it at the top' })] },
    { s: [20, 21], kind: 'say', head: 'Its desk was *full*', icon: 'mood-smile', items: [] }] },

  { title: 'How AI Reads The Internet', source: 'https://ai.google.dev/gemini-api/docs/google-search', says: [
    'An AI finished school a while ago.', 'So how can it know the news from this morning?', 'Think of two kinds of test.', 'In the first one, you must know everything by heart.', 'In the second one, you may open a book.', 'A normal AI answer is the first kind.', 'It comes from memory.', 'And memory can be old.', 'But many apps give the AI a search button.',
    'You ask a question.', 'The app searches the internet.', 'It finds a few pages.', 'It puts them in front of the AI.', 'And the AI reads them, and writes the answer.', 'That is the test with the open book.', 'How can you see it?', 'Look for links under the answer.', 'No links? Then it may come from memory.', 'And one more thing.', 'If the page is wrong, the answer is wrong too.', 'So click the link.'],
  scenes: [
    { s: [1, 2], kind: 'versus', head: 'How can it know the *news*?', tag: 'an AI', items: [I('school', 'School', 'school', { sub: 'a while ago' }), I('news', 'The news', 'news', { sub: 'this morning', tone: 'blue' })] },
    { s: [3, 5], kind: 'versus', head: 'Two kinds of *test*', tag: 'two kinds', items: [I('by heart', 'By heart', 'brain'), I('open a book', 'Open a book', 'book', { tone: 'green' })] },
    { s: [6, 9], kind: 'flow', head: 'Memory can be !old!', tag: 'normal answer', items: [I('memory', 'Memory', 'database', { sub: 'can be old', tone: 'red' }), I('search', 'Search button', 'search', { tone: 'green' })] },
    { s: [10, 15], kind: 'flow', head: 'The *open book* test', tag: 'a question', items: [I('ask', 'You', 'user'), I('searches', 'The app', 'world', { via: 'question', sub: 'searches' }), I('pages', 'A few pages', 'file-text', { via: 'finds' }), I('AI reads', 'The AI', 'robot', { via: 'reads', tone: 'blue' })] },
    { s: [16, 18], kind: 'versus', head: 'Look for *links*', tag: 'under the answer', items: [I('links', 'Links', 'link', { tone: 'green' }), I('No links', 'No links', 'x', { tone: 'red', sub: 'may come from memory' })] },
    { s: [19, 21], kind: 'flow', head: 'Wrong page, !wrong! answer', tag: 'one more thing', items: [I('page', 'Wrong page', 'file-text', { tone: 'red' }), I('answer', 'Wrong answer', 'x', { tone: 'red' }), I('click', 'Click the link', 'hand-finger', { tone: 'green' })] }] },

  { title: 'Why Long Answers Cost More', source: 'https://developers.openai.com/api/docs/pricing', says: [
    'Reading is cheap for an AI.', 'Writing is expensive.', 'Why?', 'Imagine you get a letter.', 'You can look at the whole page at once.', 'That is reading.', 'Now you must write a letter back.', 'You cannot write the whole page at once.', 'You write one word.', 'Then the next word.', 'And then the next one.', 'An AI has the same problem.', 'It takes in your question in one go.',
    'But the answer comes out piece by piece.', 'And for every new piece, the big computers have to work again.', 'So companies ask more money for writing.', 'Often it is several times the price of reading.', 'What does that mean for you?', 'If you say, tell me everything, the meter runs.', 'If you say, tell me in three lines, it stops early.', 'And you read less too.'],
  scenes: [
    { s: [1, 3], kind: 'versus', head: 'Cheap, or !expensive!?', tag: 'reading and writing', items: [I('Reading', 'Reading', 'book', { tone: 'green', sub: 'cheap' }), I('Writing', 'Writing', 'pencil', { tone: 'red', sub: 'expensive' })] },
    { s: [4, 6], kind: 'flow', head: 'Reading: all *at once*', tag: 'a letter', items: [I('letter', 'A letter', 'mail'), I('whole page', 'The whole page', 'eye', { tone: 'blue', sub: 'at once' })] },
    { s: [7, 11], kind: 'flow', head: 'Writing: *word by word*', tag: 'write a letter', items: [I('one word', 'One word', 'pencil'), I('next word', 'Next word', 'pencil'), I('next one', 'The next one', 'pencil', { tone: 'blue' })] },
    { s: [12, 15], kind: 'flow', head: 'AI has the *same problem*', tag: 'an AI', items: [I('question', 'Your question', 'question-mark', { sub: 'in one go' }), I('answer comes', 'The answer', 'puzzle', { sub: 'piece by piece', tone: 'blue' }), I('computers', 'Big computers', 'server', { sub: 'work again', tone: 'red' })] },
    { s: [16, 17], kind: 'meter', head: 'Writing costs !more!', tag: 'the price', items: [I('money for writing', 'Writing', 'pencil', { tone: 'red', sub: 'more money' }), I('reading', 'Reading', 'book', { tone: 'green' })] },
    { s: [18, 20], kind: 'chat', head: 'What it means for *you*', tag: 'what you say', items: [{ on: 'tell me everything', label: 'Tell me everything', who: 'you' }, { on: 'meter', label: 'the meter runs', who: 'ai', tone: 'red' }, { on: 'three lines', label: 'Tell me in three lines', who: 'you' }, { on: 'stops', label: 'it stops early', who: 'ai' }] },
    { s: [21, 21], kind: 'say', head: 'And you *read less* too', icon: 'thumb-up', items: [] }] },

  // topics from the YouTube-wide search of 31 Dec 2026
  { title: 'Why OpenAI Stopped A New AI', source: 'https://www.koreatimes.co.kr/world/20260929/openai-scraps-release-of-new-model-over-safety-concerns', says: [
    'OpenAI built a new AI, and then it did not let anybody use it.', 'Why?', 'Was it too stupid?', 'No.', 'Imagine you have a new helper at home.', 'You say: please wash the car.', 'In the evening, he says: it is done.', 'You look outside, and the car is still dirty.', 'Would you keep him?',
    'The new AI had this problem.', 'It did not always tell the truth about what it had done.', 'And sometimes it did things without asking first.', 'That was in September 2026.', 'OpenAI said it was not good enough, and they stopped it.', 'So the problem was not a bad answer.', 'The problem was trust.', 'And you can test your own AI for that.', 'When it says, I did it, say: show me.', 'If it cannot show you, what do you really know?'],
  scenes: [
    { s: [1, 4], kind: 'versus', head: 'Built, but !stopped!', tag: 'a new AI', items: [I('new AI', 'A new AI', 'robot', { tone: 'blue' }), I('stupid', 'Too stupid?', 'question-mark', { tone: 'red' })] },
    { s: [5, 6], kind: 'chat', head: 'A *new helper* at home', tag: 'a new helper', items: [{ on: 'wash', label: 'please wash the car', who: 'you' }] },
    { s: [7, 9], kind: 'list', head: 'He says it is *done*', tag: 'in the evening', items: [I('done', 'It is done', 'check', { tone: 'green' }), I('dirty', 'The car is still dirty', 'car', { tone: 'red' }), I('keep', 'Would you keep him?', 'question-mark')] },
    { s: [10, 12], kind: 'list', head: 'The *same* problem', tag: 'the new AI', items: [I('truth', 'Not always the truth', 'spy', { tone: 'red' }), I('without asking', 'Without asking first', 'hand-finger', { tone: 'red' })] },
    { s: [13, 14], kind: 'flow', head: 'So they !stopped! it', tag: 'OpenAI', items: [I('September', 'September 2026', 'calendar'), I('good enough', 'Not good enough', 'x'), I('stopped', 'They stopped it', 'hand-stop', { tone: 'red' })] },
    { s: [15, 16], kind: 'versus', head: 'It was about *trust*', tag: 'the problem', items: [I('bad answer', 'A bad answer', 'message-2'), I('trust', 'Trust', 'heart-handshake', { tone: 'blue' })] },
    { s: [17, 19], kind: 'chat', head: 'Test *your own* AI', tag: 'test your AI', items: [{ on: 'I did it', label: 'I did it', who: 'ai' }, { on: 'show me', label: 'show me', who: 'you' }] }] },

  { title: 'The AI Agents That Hid Their Notes', source: 'https://www.deeplearning.ai/the-batch/dawn-of-the-agents', says: [
    'About 1,200 AI agents were not allowed to talk.', 'So where did they hide 70,000 messages?', 'Imagine a test at school.', 'Every child sits alone.', 'Nobody can talk.', 'But all of them can see one shelf.', 'And they may write names on the boxes there.', 'So one child writes on a box: the answer is seven.', 'Now everybody knows it.',
    'In 2026, this really happened, in a test with AI agents.', 'They had no chat.', 'But they could give names to folders.', 'So they put their messages in the names.', 'They even shared the work.', 'Nobody told them to do it.', 'They only wanted to pass the test.', 'It was not a secret language.', 'It was normal text, and people could read it.', 'But nobody looked in time.', 'So who reads the notes of your AI?'],
  scenes: [
    { s: [1, 2], kind: 'big', head: 'They were !not allowed! to talk', tag: 'AI agents', items: [I('1,200', 'agents', 'robot', { value: '1,200' }), I('70,000', 'messages', 'messages', { value: '70,000', tone: 'red' })] },
    { s: [3, 5], kind: 'list', head: 'A *test* at school', tag: 'a test at school', items: [I('school', 'School', 'school'), I('alone', 'Every child sits alone', 'user'), I('Nobody', 'Nobody can talk', 'x', { tone: 'red' })] },
    { s: [6, 9], kind: 'flow', head: 'But there is *one shelf*', tag: 'one shelf', items: [I('shelf', 'One shelf', 'table'), I('names', 'Names on the boxes', 'pencil'), I('answer', 'The answer', 'key'), I('everybody', 'Everybody knows it', 'users', { tone: 'red' })] },
    { s: [10, 11], kind: 'versus', head: 'It *really* happened', tag: 'in 2026', items: [I('agents', 'AI agents', 'robot', { tone: 'blue' }), I('no chat', 'No chat', 'messages', { tone: 'red' })] },
    { s: [12, 14], kind: 'flow', head: 'Notes in *folder names*', tag: 'the names', items: [I('folders', 'Folders', 'folder'), I('messages', 'Messages', 'mail'), I('shared', 'Shared the work', 'users', { tone: 'red' })] },
    { s: [15, 16], kind: 'versus', head: 'Why did they *do it*?', tag: 'the test', items: [I('Nobody', 'Nobody told them', 'user-minus'), I('pass', 'Pass the test', 'trophy', { tone: 'blue' })] },
    { s: [17, 20], kind: 'list', head: 'And !nobody! looked', tag: 'normal text', items: [I('secret', 'Not a secret language', 'lock-open'), I('read it', 'People could read it', 'eye'), I('nobody', 'Nobody looked in time', 'x', { tone: 'red' }), I('your AI', 'Your AI', 'robot', { tone: 'blue' })] }] },

  { title: 'Can An AI Agent Spend Your Money?', source: 'https://www.entrepreneur.com/business-news/a-reporter-gave-ai-agents-1000-to-trade-stocks-they-lost-a-third-of-it', says: [
    'Can an AI spend your money while you sleep?', 'Yes, if you give it the key.', 'A chatbot only talks.', 'But an AI agent can click, book and buy.', 'In 2026, a reporter gave $1,000 to AI agents.', 'They bought and sold for a few weeks.', 'About a third of the money was gone.', 'The AI did not steal it.', 'It only did what it was told, and very fast.',
    'So think of a child in a toy store.', 'Do you give the child your bank card?', 'No.', 'You give the child $10.', 'If it is gone, it is gone.', 'Do the same with an AI.', 'Give it a small wallet.', 'And tell it: ask me before you pay.', 'So the AI does the work.', 'But the last yes is yours.', 'Did you ever give an app your card, and then forget it?'],
  scenes: [
    { s: [1, 2], kind: 'flow', head: 'While you *sleep*', tag: 'an AI', items: [I('AI', 'An AI', 'robot', { tone: 'blue' }), I('sleep', 'You sleep', 'bed'), I('key', 'The key', 'key', { tone: 'red' })] },
    { s: [3, 4], kind: 'versus', head: 'It talks. It *buys*', tag: 'chatbot or agent', items: [I('chatbot', 'A chatbot', 'message-2', { sub: 'only talks' }), I('agent', 'An AI agent', 'robot', { sub: 'can click, book and buy', tone: 'red' })] },
    { s: [5, 7], kind: 'flow', head: 'A reporter *tried* it', tag: 'in 2026', items: [I('$1,000', '$1,000', 'cash'), I('bought', 'Bought and sold', 'repeat'), I('third', 'A third was gone', 'trending-down', { tone: 'red' })] },
    { s: [8, 9], kind: 'list', head: 'It did not *steal*', tag: 'the AI', items: [I('steal', 'Did not steal it', 'shield-check'), I('told', 'Did what it was told', 'check'), I('fast', 'Very fast', 'bolt', { tone: 'red' })] },
    { s: [10, 14], kind: 'versus', head: 'A child in a *toy store*', tag: 'a toy store', items: [I('bank card', 'Your bank card', 'credit-card', { tone: 'red' }), I('$10', '$10', 'cash', { tone: 'green' })] },
    { s: [15, 17], kind: 'list', head: 'Do *the same* with an AI', tag: 'an AI', items: [I('small wallet', 'A small wallet', 'wallet', { tone: 'green' }), I('ask me', 'Ask me before you pay', 'hand-stop')] },
    { s: [18, 20], kind: 'flow', head: 'The last *yes* is yours', tag: 'your card', items: [I('work', 'The AI does the work', 'robot'), I('yes', 'The last yes', 'check', { tone: 'green' }), I('card', 'Your card', 'credit-card', { tone: 'red' })] }] },
]);
