// Written scenes for finished script 8, "What Do You Really Own When You Buy an Index Fund?" (lib/compass-long-bank.mjs).
// CD3 to CD6, docs/superpowers/specs/2026-12-29-compass-drawings-template.md. Sentences are counted from 1 in their part.
const LIST = 'S&P 500, figures of S&P Dow Jones Indices, end of 2025';
const OUR = 'Our own sum, 7% a year is only an example';

export default {
  intro: [
    { s: [1, 1], kind: 'picture', items: [{ draw: 'man', label: "you buy one fund", on: "1:" }, { draw: 'mill', label: "500 companies", on: "500" }] },
    { s: [2, 2], kind: 'many', count: 12, on: "2:", all: { text: "500 equal eggs", on: "eggs" } },
    { s: [3, 3], kind: 'words', a: "A few of those eggs", on: "3:", b: "As big as a car?", onB: "big", tone: 'gold' },
    { s: [4, 5], kind: 'talk', people: [{ hair: 'dark', mood: -0.3 }, { hair: 'grey', mood: 0.9 }], on: "4:", say: [{ who: 0, text: "Half get less than a fifth?", on: "fifth" }, { who: 1, text: "We laughed at it!", on: "laugh" }] },
    { s: [6, 6], kind: 'words', a: "Let us open the box", on: "6:", b: "What are you really buying?", onB: "really", tone: 'gold' },
  ],
  ch1: [
    { s: [1, 1], kind: 'picture', items: [{ draw: 'calendar', label: "last day of 1975", on: "1:" }, { draw: 'man', label: "John Bogle", on: "John" }, { draw: 'coins', label: "a strange fund", on: "strange" }] },
    { s: [2, 3], kind: 'list', label: "A very strange fund", on: "2:", rows: [{ text: "No star who picks stocks", on: "star" }, { text: "Buy the whole list", on: "whole" }, { text: "And hold it", on: "hold", hl: true }] },
    { s: [4, 5], kind: 'talk', people: [{ hair: 'grey', mood: 0.1 }, { hair: 'brown', mood: 1 }, { hair: 'fair', woman: true, mood: 1 }], on: "4:", say: [{ who: 0, text: "I have $11 million", on: "$11" }, { who: 1, text: "Ha ha ha!", on: "laughed" }, { who: 2, text: "Bogle's folly!", on: "folly" }] },
    { s: [6, 6], kind: 'picture', items: [{ draw: 'man', label: "the boss of a rival", on: "6:" }, { draw: 'light', label: "he did not believe it", on: "believe" }, { draw: 'coins', label: "just average?", on: "average" }] },
    { s: [7, 8], kind: 'talk', people: [{ hair: 'dark', mood: -0.3 }], on: "7:", say: [{ who: 0, text: "It sounds so right", on: "right" }, { who: 0, text: "Who dreams of that?", on: "dreams" }] },
    { s: [9, 10], kind: 'path', shape: 'climb', marks: [{ text: "$11 million", on: "9:", at: 0.05 }, { text: "year after year", on: "year", at: 0.45 }, { text: "$100 billion", on: "$100", at: 1, tone: 'gold' }] },
    { s: [11, 11], kind: 'big', value: "9,000 times", on: "11:", label: "as much as on the first day", tone: 'gold' },
    { s: [12, 12], kind: 'words', a: "What did they not see?", on: "12:", tone: 'gold' },
  ],
  ch2: [
    { s: [1, 2], kind: 'picture', items: [{ draw: 'man', label: "one big table", on: "1:" }, { draw: 'bank', label: "they own the market", on: "together" }, { draw: 'coins', label: "they get what it gives", on: "2:gives" }] },
    { s: [3, 3], kind: 'talk', people: [{ hair: 'red', mood: 1 }, { hair: 'grey', mood: -0.8 }], on: "3:", say: [{ who: 0, text: "I did better!", on: "better" }, { who: 1, text: "And I did worse", on: "worse" }] },
    { s: [4, 6], kind: 'paper', look: 'letter', title: "The bill", on: "4:", rows: [{ text: "The market gives", value: "7%", on: "7%" }, { text: "Your expert takes", value: "1%", on: "1%" }, { text: "You keep", value: "6%", on: "6%" }] },
    { s: [7, 7], kind: 'paper', look: 'letter', title: "The boring fund", on: "7:", rows: [{ text: "It takes", value: "0.1%", on: "0.1%" }, { text: "You keep", value: "6.9%", on: "6.9%" }] },
    { s: [8, 9], kind: 'bars', label: "$10,000 after 30 years", on: "8:", rows: [{ text: "The expert's way", value: "$57,000", n: 57000, on: "$57,000" }, { text: "The boring way", value: "$74,000", n: 74000, on: "$74,000", hl: true }], note: OUR },
    { s: [10, 11], kind: 'words', a: "Nobody was stupid, nobody cheated", on: "10:", b: "The average had a smaller bill", onB: "average", tone: 'gold' },
    { s: [12, 12], kind: 'talk', people: [{ hair: 'red', woman: true, mood: 0.4 }, { hair: 'dark', mood: 0.2 }], on: "12:", say: [{ who: 0, text: "Some experts do win", on: "win" }, { who: 1, text: "Name them 30 years before!", on: "30" }] },
    { s: [13, 14], kind: 'picture', items: [{ draw: 'mill', label: "a very good box", on: "13:" }, { draw: 'light', label: "what is inside?", on: "inside" }] },
  ],
  ch3: [
    { s: [1, 2], kind: 'picture', items: [{ draw: 'coins', label: "your $100", on: "1:" }, { draw: 'mill', label: "500 companies", on: "500" }, { draw: 'man', label: "20 cents for each?", on: "20" }] },
    { s: [3, 4], kind: 'picture', items: [{ draw: 'scale', label: "it weighs them", on: "3:" }, { draw: 'bank', label: "worth more", on: "4:" }, { draw: 'coins', label: "gets more", on: "gets" }] },
    { s: [5, 6], kind: 'bars', label: "What one company is worth", on: "5:", rows: [{ text: "The biggest, in dollars", value: "4.8 trillion", n: 4.8e12, on: "$4.8", hl: true }, { text: "The smallest", value: "5.6 billion", n: 5.6e9, on: "$5.6" }], note: LIST },
    { s: [7, 7], kind: 'words', a: "A dollar for the small one", on: "7:", b: "More than $800 for the giant", onB: "giant", tone: 'gold' },
    { s: [8, 8], kind: 'words', a: "Now cut the list in half", on: "8:", tone: 'gold' },
    { s: [9, 10], kind: 'bars', label: "Where your $100 goes", on: "9:", rows: [{ text: "The 250 smaller ones", value: "$17", n: 17, on: "$17" }, { text: "The bigger half", value: "$83", n: 83, on: "$83", hl: true }], note: LIST },
    { s: [11, 12], kind: 'talk', people: [{ hair: 'brown', mood: 0.1 }, { hair: 'grey', woman: true, mood: 0.5 }], on: "11:", say: [{ who: 0, text: "500 names, not 500 equal pieces", on: "equal" }, { who: 1, text: "A mistake, or clever?", on: "mistake" }] },
  ],
  ch4: [
    { s: [1, 3], kind: 'talk', people: [{ hair: 'dark', mood: 0 }, { hair: 'fair', woman: true, mood: 0.3 }], on: "1:", say: [{ who: 0, text: "Which company will win?", on: "which" }, { who: 1, text: "The fund never answers", on: "never" }] },
    { s: [4, 4], kind: 'path', shape: 'climb', marks: [{ text: "it grows", on: "4:", at: 0.3 }, { text: "its piece too", on: "piece", at: 0.8, tone: 'gold' }] },
    { s: [5, 6], kind: 'path', shape: 'crash', marks: [{ text: "it shrinks", on: "5:", at: 0.4, tone: 'red' }, { text: "it may leave", on: "leave", at: 0.75 }, { text: "no meeting", on: "meeting", at: 1 }] },
    { s: [7, 7], kind: 'picture', items: [{ draw: 'man', label: "a professor counted", on: "7:" }, { draw: 'clock', label: "over 90 years", on: "90" }, { draw: 'coins', label: "4 in every 100", on: "4" }], note: "Hendrik Bessembinder, Arizona State University" },
    { s: [8, 9], kind: 'words', a: "It does not know which 4", on: "8:", b: "It holds the big ones, and waits", onB: "holds", tone: 'gold' },
    { s: [10, 11], kind: 'picture', items: [{ draw: 'umbrella', label: "the other side", on: "10:" }, { draw: 'bank', label: "a few giants", on: "giants" }, { draw: 'coins', label: "a lot of your money", on: "carry" }] },
    { s: [12, 13], kind: 'path', shape: 'crash', marks: [{ text: "a giant falls", on: "12:", at: 0.4, tone: 'red' }, { text: "you feel it", on: "feel", at: 0.7 }, { text: "how safe is it?", on: "safe", at: 1 }] },
  ],
  ch5: [
    { s: [1, 2], kind: 'fall', hi: { n: 10000, text: "$10,000", on: "1:" }, lo: { n: 6300, text: "$6,300", on: "$6,300" }, pct: { text: "37%", on: "37%" }, label: "One year: 2008", note: "S&P 500 with dividends, Berkshire Hathaway letter for 2017" },
    { s: [3, 3], kind: 'many', count: 12, on: "3:", all: { text: "most fell together", on: "fell" } },
    { s: [4, 4], kind: 'words', a: "Safe from one bad company", on: "4:", b: "Not from a bad year", onB: "not", tone: 'red' },
    { s: [5, 5], kind: 'words', a: "A second surprise", on: "5:", b: "For people who are extra careful", onB: "extra", tone: 'gold' },
    { s: [6, 6], kind: 'picture', items: [{ draw: 'umbrella', label: "three funds", on: "6:" }, { draw: 'house', label: "three times as safe?", on: "feel" }] },
    { s: [7, 7], kind: 'words', a: "The same American giants?", on: "7:", b: "One box with three ribbons", onB: "one box", tone: 'red' },
    { s: [8, 9], kind: 'talk', people: [{ hair: 'brown', woman: true, mood: 0.1 }], on: "8:", say: [{ who: 0, text: "I never looked inside", on: "inside" }, { who: 0, text: "Every fund has a list", on: "list" }] },
    { s: [10, 11], kind: 'list', label: "Look at the top of the list", on: "10:", rows: [{ text: "The same ten names?", on: "ten" }, { text: "Not more safety", on: "safety" }, { text: "Only more of the same", on: "only", hl: true }] },
    { s: [12, 12], kind: 'picture', items: [{ draw: 'coins', label: "what do you pay for?", on: "12:" }, { draw: 'light', label: "one more look", on: "buy" }] },
  ],
  ch6: [
    { s: [1, 3], kind: 'list', label: "What you are buying", on: "1:", rows: [{ text: "A rule, a very short one", on: "2:" }, { text: "Own the big ones", on: "own" }, { text: "By size", on: "size" }, { text: "Let the list change", on: "change", hl: true }] },
    { s: [4, 5], kind: 'picture', items: [{ draw: 'man', label: "never in love", on: "4:" }, { draw: 'road', label: "never reads the news", on: "news" }, { draw: 'clock', label: "never a bad night", on: "night" }] },
    { s: [6, 6], kind: 'words', a: "It also never says stop", on: "6:", tone: 'red' },
    { s: [7, 8], kind: 'picture', items: [{ draw: 'umbrella', label: "it will not warn you", on: "7:" }, { draw: 'rain', label: "it holds no hand", on: "bad year" }, { draw: 'man', label: "that is your job", on: "8:" }] },
    { s: [9, 9], kind: 'years', from: 1999, to: 2009, on: "1999", big: "ten years", bigOn: "over" },
    { s: [10, 10], kind: 'words', a: "You needed it in those years?", on: "10:", b: "There was no happy ending", onB: "happy", tone: 'red' },
    { s: [11, 12], kind: 'talk', people: [{ hair: 'dark', mood: -0.2 }], on: "11:", say: [{ who: 0, text: "So I am the hard part", on: "hard" }, { who: 0, text: "What would I do?", on: "would" }] },
  ],
  outro: [
    { s: [1, 2], kind: 'list', label: "What you really own", on: "1:", rows: [{ text: "A big slice of a few giants", on: "2:" }, { text: "A thin slice of the others", on: "thin" }, { text: "One calm rule", on: "calm", hl: true }] },
    { s: [3, 4], kind: 'talk', people: [{ hair: 'brown', mood: 1 }, { hair: 'grey', mood: 0.4 }], on: "3:", say: [{ who: 0, text: "It looks too simple!", on: "simple" }, { who: 1, text: "But it was never easy", on: "never" }] },
    { s: [5, 5], kind: 'words', a: "This is for learning", on: "5:", b: "It is not financial advice", onB: "not financial" },
    { s: [6, 6], kind: 'talk', people: [{ hair: 'brown', mood: 0.4 }, { hair: 'red', woman: true, mood: 0.6 }], on: "6:", say: [{ who: 0, text: "I open my fund tonight", on: "tonight" }, { who: 1, text: "Which one is the biggest?", on: "biggest" }] },
  ],
};
