// Finished long videos for the simple explainer (SE7c, docs/superpowers/specs/2026-12-29-simple-explainer-template.md), written for this
// project. Used first, in order, each once; then the AI writes. Every fact is on a page in `sources`, opened on 29 Dec 2026; a count that
// is not on a page is worked out in the text itself. Same shape as lib/quiet-bank.mjs, so finishedScript and finishedPackaging take it.
// `scenes`: the pictures, written by hand (SE4b), by part; `s` points at its sentences (from 1). The tests hold that every sentence has
// one, and that every word and number in it is spoken there.
import { diagramSkeleton } from './diagram-plan.mjs';
import { writtenScenes } from './simple-plan.mjs';

const I = (on, label, icon, x = {}) => ({ on, label, icon, ...x });
const S = (a, b, kind, head, items, x = {}) => ({ s: [a, b], kind, head, items, ...x });
const say = (a, b, icon, head = '') => ({ s: [a, b], kind: 'say', head, icon, items: [] });
export const SIMPLE_LONG_BANK = Object.freeze([
  {
    who: 'one small question',
    sources: ['https://help.openai.com/en/articles/4936856-what-are-tokens-and-how-to-count-them', 'https://developers.openai.com/api/docs/pricing', 'https://cloud.google.com/blog/products/infrastructure/measuring-the-environmental-impact-of-ai-inference', 'https://platform.openai.com/docs/guides/conversation-state', 'https://blogs.nvidia.com/blog/whats-the-difference-between-a-cpu-and-a-gpu/', 'https://openai.com/index/why-language-models-hallucinate/'],
    thumb: 'You Press Send',
    topics: ['how your words are cut into pieces', 'why writing costs more than reading', 'why a long chat gets heavy', 'how much power one question needs'],
    title: 'What Happens When You Press Send',
    intro: 'You type a question. You press send. A few seconds later, you have an answer. It feels like magic, and it feels free. But something happened in between. Some big computers did some work. And somebody paid for that work. So let us follow one small question. We go all the way there, and all the way back. At the end, you will know what you are really paying for.',
    chapters: [
      { title: 'Your words get cut', text: 'What does the AI see when you write to it? Let us take an easy question. How do I boil an egg? You see a sentence. The AI does not. First, your sentence is cut into small pieces. Imagine a baker with a loaf of bread. He takes a knife, and he cuts it into slices. Your text is the bread. The slices are called tokens. A token is just a small piece of text. A short word is often one token. A long word can be cut into two or three. So how many slices are in your text? Here is an easy rule for English. One hundred tokens are about seventy-five words. Our egg question is very short, so it is only a few slices. Why should you care? Because the baker does not count loaves. He counts slices. AI companies do the same. They do not count your questions. They count your tokens. From now on, everything in this story is counted in slices.' },
      { title: 'A kitchen with many cooks', text: 'Where do the slices go now? They do not stay in your phone. Your phone is only the waiter. It takes your order, and it runs to the kitchen. The kitchen is a very big building, full of computers. It is called a data center. And the computers in it are special. Think of the chip in your laptop as one great cook. She can make any dish. But she makes one thing after the other. The chips for AI are different. Each one is like a kitchen with thousands of helpers. Every helper can only do one small thing. But they all do it at the same time. Why does AI need that? Because your question becomes a mountain of small sums. Not one hard sum. Millions of easy ones. One great cook would need a very long time. Thousands of helpers finish it fast. That is why your answer comes in seconds. And that is why AI companies need so many of these chips.' },
      { title: 'Reading is the easy part', text: 'What does the kitchen do first? It reads your order. And reading is quick. Imagine you get a letter from a friend. You open it, and the whole page is in front of you. You can look at all of it at once. The AI can do that too. All your slices are there from the start. So the many helpers can share the work. One takes this slice, one takes that slice, all at the same time. It does not matter much if your question has ten words or fifty words. The helpers are done very fast. This is why companies ask only a little money for reading. There is a price list for it. It has two lines. One line is for the slices that go in. That is your question. The other line is for the slices that come out. That is the answer. And the two prices are not the same. Can you guess which one is higher?' },
      { title: 'Writing is the slow part', text: 'Why is the answer the expensive part? Now you must write a letter back to your friend. Can you write the whole page at once? No. You write one word. Then the next word. And every new word must fit the words before it. The AI has the same problem. It writes one slice. Then it looks at everything again, and it writes the next slice. And then the next one. For every new slice, the big kitchen has to work again. A short answer is a few rounds of work. A long answer is hundreds of rounds. So the price list is different here. We looked at the prices of OpenAI, in December 2026. For three of its models, one slice out costs five times as much as one slice in. Five times! So your question is almost never the big part of the bill. The answer is. Now you know why some answers stop, and ask you: shall I go on?' },
      { title: 'The notebook that grows', text: 'What happens when you ask a second question? You write: and how long for a soft egg? You think you send only this one line. But the AI has no memory of the first question. Imagine a helper who forgets everything after each answer. So he keeps a notebook. Every question goes in, and every answer goes in. When you ask again, he must read the notebook from page one. Only then can he answer you. An AI chat works like this. With your new line, the old chat goes back to the kitchen too. Let us count it. Say every message is one page. For the first message, he reads one page. For the second, two pages. For the tenth message, ten pages. Add them all up, and he has read fifty-five pages. You sent only ten. That is why a very long chat can use up your limit so fast. You are not asking more. He is reading more.' },
      { title: 'So who pays for it?', text: 'How much does one question really need? Google has measured this for its own AI, called Gemini. They took a normal text question, right in the middle, not the biggest one and not the smallest one. It needed less power than nine seconds of TV. And it needed about five drops of water, to keep the computers cool. That is tiny. So why does everybody talk about the cost of AI? Think of a dripping tap. One drop is nothing. But now think of a million taps, dripping all day and all night. One small question is a drop. All the people in the world together are the million taps. The big kitchens have to be built, and the chips have to be bought. The lights are on all night. Somebody must pay for that. If you have a paid plan, you pay a part of it. If you use the free one, the company has to cover it. That is also why free plans have a limit.' },
      { title: 'Three things to remember', text: 'What can you take home from this? Three small things. The first one is about the answer. Writing is the expensive part. So if you need only one line, ask for one line. Say it in your question. Short answer, please. You get it faster, and it uses less of your limit. The second one is about the notebook. When you start a new topic, start a new chat. Then the helper does not have to read all the old pages about eggs, when you want to talk about shoes. The third one is about trust. The AI writes slice by slice. It looks for a next slice that fits well. But a slice that fits well is not always true. OpenAI says it too. An AI can sound very sure, and still be wrong. So when it is important, look it up in a second place. That is all. You do not need to know anything about computers. You only need to think of the baker, the kitchen and the notebook.' },
    ],
    outro: 'So remember this: you do not pay for the question, you pay for the slices, and most of all for the ones that come back. Next time we ask something that sounds strange: if the AI has read so much, why does it still make things up?',
    scenes: {
      intro: [
        S(1, 3, 'flow', 'You press *send*', [I('You', 'You', 'user'), I('send', 'AI', 'robot', { via: 'question', tone: 'blue' })], { back: { on: 'answer', label: 'answer' } }),
        S(4, 4, 'row', 'It *feels* like this', [I('magic', 'Magic', 'sparkles'), I('free', 'Free', 'gift', { tone: 'green' })]),
        say(5, 5, 'eye'),
        S(6, 7, 'flow', 'Somebody !paid! for it', [I('big computers', 'Big computers', 'server'), I('paid', 'Somebody paid', 'cash', { via: 'work', tone: 'red' })]),
        S(8, 9, 'flow', 'Let us follow *one question*', [I('one small question', 'One small question', 'question-mark'), I('way there', 'All the way there', 'server', { tone: 'blue' })], { back: { on: 'way back', label: 'way back' } }),
        say(10, 10, 'receipt-tax'),
      ],
      ch1: [
        say(1, 1, 'eye'),
        S(2, 3, 'chat', 'An *easy* question', [I('How', 'How do I boil an egg?', 'user', { who: 'you' })]),
        S(4, 5, 'versus', 'You see a *sentence*', [I('You see', 'You', 'user', { sub: 'see a sentence' }), I('AI', 'AI', 'robot', { sub: 'does not', tone: 'red' })]),
        S(6, 6, 'flow', 'First it is *cut*', [I('sentence', 'Your sentence', 'file-text'), I('small pieces', 'Small pieces', 'puzzle', { via: 'cut', tone: 'blue' })]),
        S(7, 8, 'flow', 'Imagine a *baker*', [I('baker', 'Baker', 'user'), I('bread', 'Loaf of bread', 'bread'), I('knife', 'Knife', 'tools-kitchen-2'), I('slices', 'Slices', 'stack-2')]),
        S(9, 10, 'list', 'Now with *your text*', [I('text', 'Your text', 'file-text', { sub: 'is the bread' }), I('slices', 'The slices', 'stack-2', { sub: 'are called tokens' })]),
        say(11, 11, 'puzzle'),
        S(12, 13, 'versus', 'How big is a *token*?', [I('short word', 'Short word', 'puzzle', { sub: 'one token' }), I('long word', 'Long word', 'scissors', { sub: 'cut into two or three' })]),
        say(14, 14, 'question-mark'),
        S(15, 16, 'big', 'An *easy* rule', [I('One hundred', 'tokens', 'puzzle', { value: '100' }), I('seventy-five', 'words', 'file-text', { value: '75' })]),
        S(17, 17, 'flow', 'Short question, *few* slices', [I('egg question', 'Egg question', 'question-mark'), I('few slices', 'A few slices', 'stack-2', { tone: 'blue' })]),
        say(18, 18, 'question-mark'),
        S(19, 20, 'versus', 'The baker counts *slices*', [I('loaves', 'Loaves', 'bread', { sub: 'does not count' }), I('slices', 'Slices', 'stack-2', { sub: 'he counts' })]),
        S(21, 23, 'list', 'AI companies do *the same*', [I('do not count', 'Your questions', 'x', { tone: 'red', sub: 'do not count' }), I('count your tokens', 'Your tokens', 'puzzle', { sub: 'they count' })]),
        say(24, 24, 'stack-2'),
      ],
      ch2: [
        say(1, 1, 'stack-2'),
        S(2, 4, 'flow', 'Your phone is the *waiter*', [I('your phone', 'Your phone', 'device-mobile', { sub: 'only the waiter' }), I('your order', 'Your order', 'clipboard-text'), I('kitchen', 'The kitchen', 'tools-kitchen-2')]),
        S(5, 6, 'row', 'What is the *kitchen*?', [I('building', 'Big building', 'building'), I('computers', 'Full of computers', 'device-desktop'), I('data center', 'Data center', 'server')]),
        say(7, 7, 'cpu'),
        S(8, 10, 'list', 'A laptop chip is *one great cook*', [I('chip', 'One great cook', 'tools-kitchen-2'), I('any dish', 'Any dish', 'check'), I('one thing', 'One thing after the other', 'arrow-right')]),
        S(11, 12, 'row', 'AI chips are *different*', [I('chips', 'One AI chip', 'cpu'), I('kitchen', 'Like a kitchen', 'tools-kitchen-2'), I('thousands', 'Thousands of helpers', 'users')]),
        S(13, 14, 'list', 'Everybody works *at once*', [I('helper', 'Every helper', 'user', { sub: 'one small thing' }), I('all', 'All at the same time', 'clock')]),
        S(15, 16, 'flow', 'Why does AI *need* that?', [I('question', 'Your question', 'question-mark'), I('mountain', 'Mountain of small sums', 'mountain', { via: 'becomes', tone: 'blue' })]),
        S(17, 18, 'versus', 'Many sums, but *easy* ones', [I('one hard sum', 'Not one hard sum', 'x', { tone: 'red' }), I('Millions', 'Millions of easy ones', 'abacus', { tone: 'green' })]),
        S(19, 20, 'meter', 'Who is *faster*?', [I('One great cook', 'One great cook', 'user', { sub: 'very long time', tone: 'red' }), I('Thousands', 'Thousands of helpers', 'users', { sub: 'fast', tone: 'green' })]),
        S(21, 22, 'row', 'That is *why*', [I('answer', 'Answer in seconds', 'bolt', { tone: 'green' }), I('companies', 'AI companies', 'building'), I('chips', 'Many chips', 'cpu')]),
      ],
      ch3: [
        S(1, 3, 'row', 'First it *reads*', [I('kitchen', 'The kitchen', 'tools-kitchen-2'), I('reads', 'Reads your order', 'book'), I('quick', 'Quick', 'bolt', { tone: 'green' })]),
        S(4, 6, 'flow', 'A *letter* from a friend', [I('letter', 'A letter', 'mail'), I('open', 'You open it', 'hand-finger'), I('whole page', 'The whole page', 'file-text', { sub: 'all at once' })]),
        say(7, 8, 'stack-2'),
        S(9, 10, 'row', 'Helpers *share* the work', [I('helpers', 'Many helpers', 'users'), I('this slice', 'This slice', 'bread'), I('that slice', 'That slice', 'bread'), I('same time', 'Same time', 'clock')]),
        S(11, 12, 'versus', 'Both are done *fast*', [I('ten words', 'Ten words', 'message-2', { tone: 'green' }), I('fifty words', 'Fifty words', 'file-text', { tone: 'green' })]),
        S(13, 15, 'row', 'Reading costs *little*', [I('little money', 'A little money', 'coins', { tone: 'green' }), I('price list', 'Price list', 'receipt-tax'), I('two lines', 'Two lines', 'list-check')]),
        S(16, 19, 'list', 'The *price list*', [I('go in', 'Slices that go in', 'arrow-right', { sub: 'your question' }), I('come out', 'Slices that come out', 'arrow-back-up', { sub: 'the answer' })]),
        say(20, 21, 'scale'),
      ],
      ch4: [
        say(1, 1, 'cash'),
        S(2, 2, 'flow', 'Now *you* must write', [I('you', 'You', 'pencil'), I('friend', 'Your friend', 'mood-smile', { via: 'letter', tone: 'blue' })]),
        S(3, 6, 'list', 'One word, then *the next*', [I('whole page', 'The whole page at once', 'x', { sub: 'no', tone: 'red' }), I('one word', 'One word', 'pencil'), I('next word', 'Then the next word', 'plus')]),
        say(7, 7, 'puzzle'),
        S(8, 11, 'flow', 'AI writes *one slice*, then the next', [I('AI', 'AI', 'robot'), I('one slice', 'One slice', 'bread'), I('looks', 'Looks at everything', 'eye'), I('next slice', 'Next slice', 'plus')]),
        S(12, 12, 'flow', 'New slice, *new work*', [I('new slice', 'Every new slice', 'bread'), I('kitchen', 'Big kitchen', 'tools-kitchen-2', { sub: 'work again', tone: 'blue' })]),
        S(13, 14, 'versus', 'Long answers are *more work*', [I('short answer', 'Short answer', 'message-2', { sub: 'a few rounds', tone: 'green' }), I('long answer', 'Long answer', 'messages', { sub: 'hundreds of rounds', tone: 'red' })]),
        S(15, 16, 'row', 'We *looked* at the prices', [I('price list', 'Price list', 'receipt-tax'), I('OpenAI', 'OpenAI', 'building'), I('December', 'December 2026', 'calendar')]),
        S(17, 18, 'bars', 'Out costs *five times* as much', [I('slice out', 'One slice out', 'arrow-back-up', { value: '5', tone: 'red' }), I('slice in', 'One slice in', 'arrow-right', { value: '1' })]),
        S(19, 20, 'versus', 'The big part of the !bill!', [I('question', 'Your question', 'question-mark', { sub: 'almost never' }), I('answer', 'The answer', 'message-2', { tone: 'red' })]),
        S(21, 21, 'flow', 'Why some answers *stop*', [I('answers', 'Some answers', 'message-2'), I('stop', 'Stop', 'hand-stop'), I('shall', 'Shall I go on?', 'question-mark')]),
      ],
      ch5: [
        say(1, 1, 'question-mark'),
        S(2, 2, 'chat', 'Your *second* question', [I('and', 'And how long for a soft egg?', 'user', { who: 'you' })]),
        S(3, 4, 'flow', 'The AI has !no memory!', [I('one line', 'Only this one line', 'send'), I('AI', 'AI', 'brain', { sub: 'no memory', tone: 'red' })]),
        say(5, 5, 'eraser'),
        S(6, 7, 'row', 'So he keeps a *notebook*', [I('notebook', 'Notebook', 'notebook'), I('question', 'Every question', 'question-mark'), I('answer', 'Every answer', 'message-2')]),
        S(8, 9, 'flow', 'First he must *read*', [I('ask', 'You ask again', 'user'), I('read', 'Read the notebook', 'notebook', { sub: 'from page one' }), I('answer', 'Answer', 'message-2', { tone: 'green' })]),
        S(10, 11, 'flow', 'The *old chat* goes too', [I('new line', 'Your new line', 'pencil'), I('old chat', 'The old chat', 'messages'), I('kitchen', 'The kitchen', 'tools-kitchen-2')]),
        S(12, 13, 'row', 'Let us *count* it', [I('message', 'Every message', 'message-2'), I('one page', 'One page', 'file-text')]),
        S(14, 16, 'pile', 'Pages he *reads*', [I('first', 'first message', null, { value: '1' }), I('second', 'second message', null, { value: '2' }), I('tenth', 'tenth message', null, { value: '10' })]),
        S(17, 18, 'bars', 'Now add them *all up*', [I('fifty-five', 'Pages read', 'file-text', { value: '55', tone: 'red' }), I('sent', 'You sent', 'send', { value: '10' })]),
        S(19, 19, 'meter', 'Why a long chat eats your !limit!', [I('long chat', 'Your limit', 'gauge', { sub: 'so fast', tone: 'red' })]),
        S(20, 21, 'versus', 'He is reading !more!', [I('asking', 'Asking', 'question-mark', { sub: 'not more' }), I('reading', 'Reading', 'notebook', { sub: 'more', tone: 'red' })]),
      ],
      ch6: [
        say(1, 1, 'bolt'),
        S(2, 2, 'row', 'Google has *measured* it', [I('Google', 'Google', 'building'), I('measured', 'Measured', 'gauge'), I('AI', 'Its own AI', 'robot', { sub: 'Gemini' })]),
        S(3, 3, 'row', 'A *normal* question', [I('text question', 'Normal text question', 'message-2'), I('middle', 'Right in the middle', 'focus-2'), I('biggest', 'Not the biggest', 'arrow-up'), I('smallest', 'Not the smallest', 'arrow-down')]),
        S(4, 4, 'big', 'It needed *less power* than this', [I('nine', 'seconds of TV', 'device-desktop', { value: '9' })]),
        S(5, 5, 'big', 'And about this much *water*', [I('five', 'drops of water', 'droplet', { value: '5', sub: 'to keep the computers cool' })]),
        say(6, 7, 'cash'),
        S(8, 10, 'versus', 'Think of a *dripping tap*', [I('One drop', 'One drop', 'droplet', { sub: 'is nothing' }), I('million taps', 'A million taps', 'bath', { sub: 'all day and all night', tone: 'red' })]),
        S(11, 12, 'list', 'Small alone, *big* together', [I('question', 'One small question', 'droplet', { sub: 'a drop' }), I('people', 'All the people', 'world', { sub: 'the million taps' })]),
        S(13, 15, 'row', 'Somebody must !pay!', [I('kitchens', 'Big kitchens', 'tools-kitchen-2', { sub: 'built' }), I('chips', 'Chips', 'cpu', { sub: 'bought' }), I('lights', 'Lights', 'bulb', { sub: 'on all night' }), I('Somebody', 'Somebody must pay', 'cash', { tone: 'red' })]),
        S(16, 17, 'versus', 'Who *pays* for your plan?', [I('paid plan', 'Paid plan', 'credit-card', { sub: 'you pay a part' }), I('free one', 'Free one', 'gift', { sub: 'the company has to cover it', tone: 'green' })]),
        S(18, 18, 'meter', 'Why there is a !limit!', [I('free plans', 'Free plans', 'gauge', { sub: 'have a limit', tone: 'red' })]),
      ],
      ch7: [
        say(1, 2, 'list-check'),
        S(3, 4, 'row', 'First: the *answer*', [I('answer', 'The answer', 'message-2'), I('Writing', 'Writing', 'pencil', { sub: 'the expensive part', tone: 'red' })]),
        S(5, 5, 'flow', 'Ask for *what you need*', [I('need', 'You need one line', 'minus'), I('ask', 'Ask for one line', 'send', { tone: 'blue' })]),
        S(6, 7, 'chat', 'Say it *in your question*', [I('Short', 'Short answer, please.', 'user', { who: 'you' })]),
        S(8, 8, 'row', 'What you *get*', [I('faster', 'Faster', 'bolt', { tone: 'green' }), I('less', 'Less of your limit', 'gauge', { tone: 'green' })]),
        say(9, 9, 'notebook'),
        S(10, 10, 'flow', 'New topic? *New chat*', [I('new topic', 'New topic', 'sparkles'), I('new chat', 'New chat', 'message-2', { tone: 'blue' })]),
        S(11, 11, 'list', 'A new chat has *no old pages*', [I('old pages', 'Old pages about eggs', 'x', { sub: 'does not have to read', tone: 'red' }), I('talk', 'Talk about shoes', 'message-2', { tone: 'green' })]),
        say(12, 12, 'shield-check'),
        S(13, 14, 'flow', 'How the AI *writes*', [I('AI', 'AI', 'robot'), I('slice', 'Slice by slice', 'bread'), I('next slice', 'Next slice', 'puzzle', { sub: 'fits well' })]),
        S(15, 15, 'versus', 'Fits well, but is it *true*?', [I('fits well', 'Fits well', 'puzzle', { tone: 'green' }), I('not', 'True', 'question-mark', { sub: 'not always', tone: 'red' })]),
        S(16, 17, 'row', 'Sure, and still !wrong!', [I('OpenAI', 'OpenAI says it too', 'building'), I('sound', 'Sound very sure', 'volume'), I('wrong', 'Still wrong', 'alert-triangle', { tone: 'red' })]),
        S(18, 18, 'flow', 'When it is *important*', [I('important', 'Important', 'alert-circle'), I('look', 'Look it up', 'search'), I('second place', 'Second place', 'book')]),
        say(19, 20, 'mood-smile'),
        S(21, 21, 'row', 'You only need *these*', [I('baker', 'The baker', 'user'), I('kitchen', 'The kitchen', 'tools-kitchen-2'), I('notebook', 'The notebook', 'notebook')]),
      ],
      outro: [
        S(1, 1, 'list', 'What you *pay* for', [I('question', 'The question', 'x', { sub: 'you do not pay', tone: 'red' }), I('slices', 'The slices', 'stack-2', { sub: 'you pay' }), I('most of all', 'The ones that come back', 'arrow-back-up', { sub: 'most of all' })]),
        S(2, 2, 'row', 'Next time: *why?*', [I('strange', 'Sounds strange', 'question-mark'), I('read', 'AI has read so much', 'books'), I('make', 'Make things up', 'mood-confuzed', { tone: 'red' })]),
      ],
    },
  },
]);
/** The written scenes of each part whose sentences are exactly those of a finished script; null = plan this part as usual. */
export function finishedScenes(parts, log = () => {}) {
  const same = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);
  const all = SIMPLE_LONG_BANK.filter((b) => b.scenes).flatMap((b) => diagramSkeleton(b).map((p) => ({ says: p.sentences, scenes: b.scenes[p.key] })));
  return parts.map((part) => {
    const hit = all.find((x) => x.scenes && same(x.says, part.says)); if (!hit) return null;
    const { scenes, problems } = writtenScenes(hit.scenes, part.says);
    if (problems.length) { log(`[simple] ${part.title}: the written scenes are not used (${problems.slice(0, 4).join('; ')})`); return null; }
    return scenes;
  });
}
