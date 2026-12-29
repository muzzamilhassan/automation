// Written scenes for finished script 5, "Why You Sell Your Winners and Keep Your Losers" (lib/compass-long-bank.mjs).
// CD3 to CD6, docs/superpowers/specs/2026-12-29-compass-drawings-template.md. Sentences are counted from 1 in their part.
const STUDY = 'Kahneman and Tversky, Prospect Theory, 1979';
const ODEAN = 'Terrance Odean, Are Investors Reluctant to Realize Their Losses?, 1998';

export default {
  intro: [
    { s: [1, 1], kind: 'picture', items: [{ draw: 'coins', label: "two games", on: "give" }, { draw: 'scale', label: "the same money", on: "same" }] },
    { s: [2, 2], kind: 'talk', people: [{ hair: 'dark', mood: 0.5 }, { hair: 'dark', woman: true, mood: -0.3 }], on: "2:", say: [{ who: 0, text: "I play it safe", on: "play" }, { who: 1, text: "Now I take the risk", on: "opposite" }] },
    { s: [3, 4], kind: 'list', rows: [{ text: "Not a trick", on: "not a" }, { text: "Nothing you missed in school", on: "school" }, { text: "How a normal head works", on: "normal", hl: true }, { text: "when it can lose something", on: "lose" }] },
    { s: [5, 6], kind: 'talk', people: [{ hair: 'brown', woman: true, mood: 0 }, { hair: 'grey', hat: true, mood: 0.7 }], on: "same", say: [{ who: 1, text: "Let us look at your stocks", on: "look" }, { who: 1, text: "Sell the good ones", on: "sell" }, { who: 1, text: "Keep the bad ones", on: "keep" }] },
    { s: [7, 8], kind: 'words', a: "Let us play", on: "7:", b: "No paper, and no math", onB: "no paper", tone: 'gold' },
  ],
  ch1: [
    { s: [1, 2], kind: 'big', value: "$1,000", on: "$1,000", label: "it is yours", tone: 'gold' },
    { s: [3, 5], kind: 'talk', people: [{ hair: 'grey', mood: 0.6 }], on: "3:", say: [{ who: 0, text: "Take $500 more, for sure", on: "$500" }, { who: 0, text: "Or I flip a coin", on: "flip" }] },
    { s: [6, 7], kind: 'bars', label: "The coin", on: "Heads", rows: [{ text: "Heads", value: "$1,000", n: 1000, on: "$1,000", hl: true }, { text: "Tails", value: "nothing", n: 0, on: "nothing" }] },
    { s: [8, 10], kind: 'paper', look: 'letter', title: "Two researchers", on: "Two", rows: [{ text: "Daniel Kahneman", on: "Daniel" }, { text: "Amos Tversky", on: "Amos" }, { text: "Prospect Theory", value: "1979", on: "famous" }, { text: "Imagined money", on: "imagined" }, { text: "A very clear answer", on: "answer" }] },
    { s: [11, 12], kind: 'share', parts: [{ text: "took the sure $500", pct: 84, on: "84%", tone: 'gold' }, { text: "coin", pct: 16, on: "sure", tone: 'dim' }], note: STUDY },
    { s: [13, 14], kind: 'words', a: "A bird in the hand", on: "bird", b: "Remember what you picked", onB: "Remember", tone: 'gold' },
  ],
  ch2: [
    { s: [1, 2], kind: 'talk', people: [{ hair: 'grey', mood: 1 }], on: "1:", say: [{ who: 0, text: "I feel better today", on: "better" }, { who: 0, text: "Here is $2,000", on: "$2,000" }, { who: 0, text: "Now choose again", on: "again" }] },
    { s: [3, 5], kind: 'bars', label: "What you give back", on: "3:", rows: [{ text: "For sure", value: "$500", n: 500, on: "$500" }, { text: "Heads", value: "$1,000", n: 1000, on: "Heads", hl: true }, { text: "Tails", value: "nothing", n: 0, on: "nothing" }] },
    { s: [6, 7], kind: 'talk', people: [{ hair: 'dark', mood: 0.3 }, { hair: 'fair', woman: true, mood: 0.3 }, { hair: 'brown', mood: 0.3 }], on: "6:", say: [{ who: 1, text: "The coin, please", on: "coin" }, { who: 0, text: "Me too: 69% of us", on: "69%" }], note: STUDY },
    { s: [8, 10], kind: 'paper', look: 'letter', title: "The end of both games", on: "look", rows: [{ text: "The sure choice", value: "$1,500", on: "9:leaves" }, { text: "The coin, one side", value: "$1,000", on: "10:$1,000" }, { text: "The coin, the other side", value: "$2,000", on: "$2,000" }] },
    { s: [11, 12], kind: 'picture', items: [{ draw: 'scale', label: "the same money", on: "same" }, { draw: 'light', label: "a new story", on: "story" }] },
    { s: [13, 13], kind: 'words', a: "Game one: we could win", on: "first", b: "Game two: we could lose", onB: "second", tone: 'red' },
  ],
  ch3: [
    { s: [1, 2], kind: 'picture', items: [{ draw: 'man', label: "a harder question", on: "men" }, { draw: 'rain', label: "lose $3,000 for sure", on: "$3,000" }] },
    { s: [3, 3], kind: 'share', parts: [{ text: "lose $4,000", pct: 80, on: "take", tone: 'red' }, { text: "lose nothing", pct: 20, on: "20%", tone: 'gold' }] },
    { s: [4, 5], kind: 'bars', label: "What it costs", on: "paper", rows: [{ text: "For sure", value: "$3,000", n: 3000, on: "worse" }, { text: "The risk, on average", value: "$3,200", n: 3200, on: "$3,200", hl: true }] },
    { s: [6, 7], kind: 'share', parts: [{ text: "took the risk", pct: 92, on: "92%", tone: 'red' }, { text: "sure loss", pct: 8, on: "sure loss", tone: 'dim' }], note: STUDY },
    { s: [8, 8], kind: 'quote', text: "losses loom larger than gains", by: "Kahneman and Tversky, Prospect Theory, 1979", on: "wrote", hot: "larger", hotOn: "larger" },
    { s: [9, 10], kind: 'talk', people: [{ hair: 'brown', woman: true, mood: 1 }], on: "9:", say: [{ who: 0, text: "Oh, $20 in my old coat!", on: "$20" }, { who: 0, text: "What a nice day", on: "smile" }] },
    { s: [11, 11], kind: 'picture', items: [{ draw: 'road', label: "$20 lost on the bus", on: "lose" }, { draw: 'clock', label: "you still talk", on: "talk" }, { draw: 'house', label: "at dinner", on: "dinner" }] },
    { s: [12, 12], kind: 'words', a: "What if the loss is not a game?", on: "what", b: "It is a stock with your name on it", onB: "stock", tone: 'red' },
  ],
  ch4: [
    { s: [1, 2], kind: 'paper', look: 'letter', title: "What Odean looked at", on: "researcher", rows: [{ text: "Real accounts", value: "10,000", on: "10,000" }, { text: "One American broker", on: "broker" }, { text: "1987 to 1993", on: "1987" }], note: ODEAN },
    { s: [3, 3], kind: 'picture', items: [{ draw: 'coins', label: "one stock is sold", on: "sold" }, { draw: 'scale', label: "the others, checked", on: "checked" }] },
    { s: [4, 5], kind: 'path', shape: 'three-dips', marks: [{ text: "up?", on: "up", at: 0.362, tone: 'gold' }, { text: "down?", on: "down", at: 0.66, tone: 'red' }, { text: "like game two", on: "second", at: 1, tone: 'gold' }] },
    { s: [6, 7], kind: 'bars', label: "Sold on those days", on: "those", rows: [{ text: "Stocks that were up", value: "14.8%", n: 14.8, on: "14.8%", hl: true }, { text: "Stocks that were down", value: "9.8%", n: 9.8, on: "9.8%" }], note: ODEAN },
    { s: [8, 8], kind: 'words', a: "The winner goes", on: "winner", b: "about one and a half times as often", onB: "one and", tone: 'gold' },
    { s: [9, 10], kind: 'path', shape: 'crash', marks: [{ text: "were they right?", on: "Maybe", at: 0.05 }, { text: "the losers", on: "losers", at: 0.58, tone: 'red' }, { text: "back soon?", on: "come", at: 0.8 }, { text: "he checked", on: "checked", at: 1, tone: 'gold' }] },
    { s: [11, 11], kind: 'list', label: "One year later", on: "next", rows: [{ text: "The winners they sold did better", on: "winners" }, { text: "than the losers they kept", on: "losers" }, { text: "By 3.4 points, on average", on: "3.4", hl: true }] },
    { s: [12, 13], kind: 'picture', items: [{ draw: 'calendar', label: "December", on: "December" }, { draw: 'rain', label: "losers are sold", on: "losers" }, { draw: 'coins', label: "a smaller tax bill", on: "tax" }] },
  ],
  ch5: [
    { s: [1, 3], kind: 'bars', label: "Your two stocks", on: "own", rows: [{ text: "What you paid", value: "$100", n: 100, on: "$100" }, { text: "One today", value: "$130", n: 130, on: "$130", hl: true }, { text: "The other today", value: "$70", n: 70, on: "$70" }] },
    { s: [4, 5], kind: 'picture', items: [{ draw: 'house', label: "a new roof", on: "need" }, { draw: 'coins', label: "you take the $130", on: "hand" }] },
    { s: [6, 7], kind: 'talk', people: [{ hair: 'brown', mood: 1 }, { hair: 'brown', mood: -0.9 }], on: "6:", say: [{ who: 0, text: "I won a prize!", on: "prize" }, { who: 1, text: "Must I sign this?", on: "signing" }, { who: 1, text: "I was wrong", on: "wrong" }] },
    { s: [8, 9], kind: 'words', a: "The stock does not know what you paid", on: "stock", b: "Your $100 is a ghost", onB: "$100", tone: 'red' },
    { s: [10, 11], kind: 'fall', hi: { n: 100, text: "$100", on: "ghost" }, lo: { n: 70, text: "$70", on: "$70" }, back: { text: "43% to get back", on: "43%" }, label: "The way back is longer" },
    { s: [12, 12], kind: 'big', start: "$70", startOn: "can", value: "$35", on: "$35", label: "it can fall by half again", endLabel: "what you have then", tone: 'red' },
    { s: [13, 14], kind: 'talk', people: [{ hair: 'brown', mood: 0 }, { hair: 'fair', woman: true, mood: 0.6 }], on: "13:", say: [{ who: 1, text: "One good question", on: "good" }, { who: 1, text: "Here is $70 in cash", on: "$70" }, { who: 1, text: "Would you buy this stock?", on: "would" }] },
    { s: [15, 16], kind: 'picture', items: [{ draw: 'man', label: "you say no", on: "answer" }, { draw: 'clock', label: "this is not waiting", on: "not" }, { draw: 'house', label: "this is hiding", on: "hiding" }] },
  ],
  ch6: [
    { s: [1, 2], kind: 'many', count: 10, on: "please", one: { text: "do not run", on: "run" }, all: { text: "a red day is not enough", on: "red" } },
    { s: [3, 3], kind: 'path', shape: 'three-dips', marks: [{ text: "Buffett's company", on: "Buffett's", at: 0.08 }, { text: "about half lost", on: "lost", at: 0.414, tone: 'red' }, { text: "more than once", on: "more", at: 0.66, tone: 'red' }, { text: "came back", on: "came", at: 1, tone: 'gold' }], note: "Berkshire Hathaway letter for 2017" },
    { s: [4, 5], kind: 'bars', label: "3.4 points in a year", on: "3.4", rows: [{ text: "Your money", value: "$1,000", n: 1000, on: "$1,000" }, { text: "The difference", value: "$34", n: 34, on: "$34", hl: true }] },
    { s: [6, 7], kind: 'words', a: "Your own stock can surprise you", on: "average", b: "The point is the reason", onB: "point", tone: 'gold' },
    { s: [8, 9], kind: 'talk', people: [{ hair: 'fair', woman: true, mood: 0.7 }, { hair: 'brown', mood: -0.4 }], on: "8:", say: [{ who: 0, text: "The business is still good", on: "business" }, { who: 1, text: "I wait until I am back at zero", on: "9:keep" }, { who: 1, text: "It is only a wish", on: "wish" }] },
    { s: [10, 11], kind: 'paper', look: 'letter', title: "Why I buy this", on: "write", rows: [{ text: "On the day I buy", on: "day" }, { text: "One line is enough", on: "One" }] },
    { s: [12, 12], kind: 'picture', items: [{ draw: 'calendar', label: "a red day", on: "red" }, { draw: 'man', label: "you check the line", on: "check" }] },
    { s: [13, 14], kind: 'talk', people: [{ hair: 'brown', mood: 0 }, { hair: 'red', woman: true, mood: 0.7 }], on: "talk", say: [{ who: 0, text: "Do you see my ghost?", on: "somebody" }, { who: 1, text: "I see no ghost", on: "cannot" }] },
  ],
  outro: [
    { s: [1, 2], kind: 'picture', items: [{ draw: 'coins', label: "the two games", on: "what" }, { draw: 'scale', label: "not what we have", on: "not look" }] },
    { s: [3, 3], kind: 'path', shape: 'crash', marks: [{ text: "what we had", on: "look", at: 0.36, tone: 'gold' }, { text: "what we lost", on: "lost", at: 0.6, tone: 'red' }, { text: "then we gamble", on: "gamble", at: 0.86 }] },
    { s: [4, 5], kind: 'words', a: "You cannot switch it off", on: "cannot", b: "But you can learn its voice", onB: "learn", tone: 'gold' },
    { s: [6, 6], kind: 'paper', look: 'letter', title: "Only for learning", on: "always", rows: [{ text: "Not financial advice", on: "not financial" }] },
    { s: [7, 7], kind: 'picture', items: [{ draw: 'bank', label: "your account", on: "look" }, { draw: 'house', label: "or your house", on: "house" }] },
    { s: [8, 8], kind: 'talk', people: [{ hair: 'brown', mood: -0.5 }], on: "Which", say: [{ who: 0, text: "Why do I still own this?", on: "own" }, { who: 0, text: "Selling it would hurt", on: "selling" }] },
  ],
};
