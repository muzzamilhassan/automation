// Written scenes for finished script 4, "Ten Years in Stocks, and Less Money Than Before" (lib/compass-long-bank.mjs).
// CD3 to CD6, docs/superpowers/specs/2026-12-29-compass-drawings-template.md. Sentences are counted from 1 in their part.
const RETURNS = 'S&P 500 with dividends, Berkshire Hathaway letter for 2024';

export default {
  intro: [
    { s: [1, 1], kind: 'picture', items: [{ draw: 'man', label: "you", on: "You" }, { draw: 'mill', label: "500 big companies", on: "500" }] },
    { s: [2, 3], kind: 'path', shape: 'crash', marks: [{ text: "never panic", on: "never", at: 0.1 }, { text: "never sell", on: "never sell", at: 0.36, tone: 'gold' }, { text: "10 long years", on: "10", at: 0.62 }, { text: "less money", on: "less", at: 1, tone: 'red' }] },
    { s: [4, 5], kind: 'years', from: 2000, to: 2009, on: "4:", big: "10 years", bigOn: "patient" },
    { s: [6, 7], kind: 'talk', people: [{ hair: 'dark', mood: -0.8 }, { hair: 'fair', woman: true, mood: 0.8 }], on: "6:", say: [{ who: 0, text: "The same 10 years", on: "same 10" }, { who: 1, text: "The same companies too", on: "500" }, { who: 1, text: "And I came out ahead", on: "somebody else" }] },
    { s: [8, 9], kind: 'words', a: "Not smarter, and no secret", on: "not smarter", b: "So what did she do?", onB: "What did", tone: 'gold' },
  ],
  ch1: [
    { s: [1, 2], kind: 'path', shape: 'climb', marks: [{ text: "the party", on: "start", at: 0.08 }, { text: "1995", on: "1995", at: 0.3 }, { text: "1999", on: "1999", at: 1 }, { text: "five great years", on: "five", at: 0.75, tone: 'gold' }] },
    { s: [3, 4], kind: 'bars', label: "What one year brought", on: "worst", rows: [{ text: "The worst year", value: "21%", n: 21, on: "21%" }, { text: "The best year", value: "over 37%", n: 37, on: "37%", hl: true }], note: RETURNS },
    { s: [5, 5], kind: 'big', start: "$100", startOn: "$100", value: "$351", on: "$351", label: "at the start", endLabel: "five years later, with dividends", tone: 'gold' },
    { s: [6, 6], kind: 'picture', items: [{ draw: 'coins', label: "small payments", on: "Dividends" }, { draw: 'mill', label: "from companies", on: "companies" }, { draw: 'man', label: "to their owners", on: "owners" }] },
    { s: [7, 9], kind: 'talk', people: [{ hair: 'dark', woman: true, mood: 0.2 }, { hair: 'brown', mood: 1 }, { hair: 'grey', woman: true, mood: 0.1 }], on: "7:", say: [{ who: 1, text: "Let me explain stocks", on: "explaining" }, { who: 1, text: "Right for five years!", on: "been right" }, { who: 0, text: "Should I believe that?", on: "believe" }] },
    { s: [10, 11], kind: 'picture', items: [{ draw: 'man', label: "what we just saw", on: "learn" }, { draw: 'calendar', label: "five sunny days", on: "five" }, { draw: 'umbrella', label: "left at home", on: "umbrella" }] },
  ],
  ch2: [
    { s: [1, 2], kind: 'big', value: "$100", on: "put", label: "that night", endLabel: "and then it rains", tone: 'gold' },
    { s: [3, 7], kind: 'falls', label: "Three years, three falls", rows: [
      { label: "2000", hi: { n: 100, text: "$100", on: "2000" }, lo: { n: 91, text: "$91", on: "$91" }, pct: { text: "9%", on: "9%" } },
      { label: "2001", hi: { n: 91, text: "$91", on: "2001" }, lo: { n: 80, text: "$80", on: "$80" }, pct: { text: "12%", on: "12%" } },
      { label: "2002", hi: { n: 80, text: "$80", on: "2002" }, lo: { n: 62, text: "$62", on: "$62" }, pct: { text: "22%", on: "22%" } }], note: RETURNS },
    { s: [8, 9], kind: 'bars', rows: [{ text: "First", value: "9%", n: 9, on: "Look" }, { text: "Then", value: "12%", n: 12, on: "Each" }, { text: "And then", value: "22%", n: 22, on: "last", hl: true }] },
    { s: [10, 11], kind: 'talk', people: [{ hair: 'grey', mood: 0.5 }, { hair: 'dark', woman: true, mood: -0.7 }], on: "10:", say: [{ who: 0, text: "The worst is over", on: "worst" }, { who: 0, text: "Now the worst is over", on: "say it" }, { who: 1, text: "This is so hard", on: "so hard" }] },
    { s: [12, 12], kind: 'path', shape: 'crash', marks: [{ text: "loud", on: "loud", at: 0.58, tone: 'red' }, { text: "then it stops", on: "stops", at: 0.86 }] },
    { s: [13, 13], kind: 'paper', look: 'letter', title: "Your stocks", on: "This", rows: [{ text: "2000", value: "$91", on: "three" }, { text: "2001", value: "$80", on: "opening" }, { text: "2002", value: "$62", on: "closing" }] },
  ],
  ch3: [
    { s: [1, 2], kind: 'years', from: 2003, to: 2007, on: "got", big: "5 good years", bigOn: "five" },
    { s: [3, 4], kind: 'bars', label: "Eight years of waiting", on: "eight", rows: [{ text: "The bottom", value: "$62", n: 62, on: "$62" }, { text: "The end of 2007", value: "$114", n: 114, on: "$114", hl: true }, { text: "Won in eight years", value: "$14", n: 14, on: "$14" }] },
    { s: [5, 6], kind: 'fall', hi: { n: 114, text: "$114", on: "2008" }, lo: { n: 72, text: "$72", on: "$72" }, pct: { text: "37%", on: "37%" }, label: "One year: 2008", note: RETURNS },
    { s: [7, 7], kind: 'many', count: 5, on: "one", all: { text: "almost gone", on: "almost" } },
    { s: [8, 9], kind: 'path', shape: 'climb', marks: [{ text: "$72", on: "2009", at: 0.05 }, { text: "more than 26% up", on: "26%", at: 0.6 }, { text: "back to $91", on: "$91", at: 1, tone: 'gold' }], note: RETURNS },
    { s: [10, 11], kind: 'paper', look: 'letter', title: "Your prize for 10 years", on: "prize", rows: [{ text: "You did what you were told", on: "doing" }, { text: "You gave", value: "$100", on: "$100" }, { text: "You got", value: "$91", on: "$91" }] },
  ],
  ch4: [
    { s: [1, 1], kind: 'picture', items: [{ draw: 'man', label: "you waited", on: "little" }, { draw: 'house', label: "the shops did not", on: "shops" }] },
    { s: [2, 3], kind: 'bars', label: "The official count", on: "official", rows: [{ text: "The end of 1999", value: "$100", n: 100, on: "$100" }, { text: "The end of 2009", value: "$128", n: 128, on: "$128", hl: true }], note: "US consumer prices, December 1999 to December 2009, St. Louis Fed" },
    { s: [4, 5], kind: 'big', start: "$91", startOn: "$91", value: "$71", on: "$71", label: "what you have", endLabel: "what it could really buy", tone: 'red' },
    { s: [6, 7], kind: 'picture', items: [{ draw: 'house', label: "the same shop", on: "Picture" }, { draw: 'coins', label: "1999: a full cart", on: "1999" }] },
    { s: [8, 8], kind: 'fall', hi: { n: 100, text: "$100", on: "years" }, lo: { n: 71, text: "$71", on: "quarter" }, label: "What fits in the same cart" },
    { s: [9, 10], kind: 'paper', look: 'newspaper', title: "No news about prices", on: "newspaper", rows: [{ text: "They went up quietly", on: "quietly" }, { text: "One loaf at a time", on: "one loaf" }] },
  ],
  ch5: [
    { s: [1, 2], kind: 'talk', people: [{ hair: 'dark', woman: true, mood: 0.6 }, { hair: 'red', woman: true, mood: 0.6 }], on: "1:", say: [{ who: 0, text: "I am Anna", on: "sisters" }, { who: 1, text: "I am Bella, and we are made up", on: "made" }, { who: 0, text: "But our numbers are real", on: "numbers" }] },
    { s: [3, 4], kind: 'years', from: 2000, to: 2009, on: "Anna", big: "$1,000", bigOn: "$1,000" },
    { s: [5, 5], kind: 'fall', hi: { n: 1000, text: "$1,000", on: "10" }, lo: { n: 909, text: "$909", on: "$909" }, label: "Anna, after 10 years" },
    { s: [6, 7], kind: 'bars', label: "Bella pays in every year", on: "Bella", rows: [{ text: "Anna, on one day", value: "$1,000", n: 1000, on: "$1,000" }, { text: "Bella, every year", value: "$100", n: 100, on: "puts in", hl: true }] },
    { s: [8, 9], kind: 'big', start: "$1,000", startOn: "10", value: "$1,053", on: "$1,053", label: "paid in, ten times $100", endLabel: "what Bella has", tone: 'gold', note: "Our sum from the yearly returns, before costs and taxes" },
    { s: [10, 11], kind: 'path', shape: 'three-dips', marks: [{ text: "Bella keeps buying", on: "Bella", at: 0.1 }, { text: "2003", on: "2003", at: 0.414 }, { text: "2009", on: "2009", at: 0.66 }, { text: "$100 buys more", on: "bought more", at: 0.88, tone: 'gold' }] },
    { s: [12, 12], kind: 'words', a: "A small win: only $53", on: "small", b: "And rising prices ate it too", onB: "rising", tone: 'red' },
    { s: [13, 13], kind: 'path', shape: 'climb', marks: [{ text: "only up", on: "stocks", at: 0.3 }, { text: "Anna wins easily", on: "Anna", at: 1, tone: 'gold' }] },
    { s: [14, 15], kind: 'talk', people: [{ hair: 'dark', woman: true, mood: -0.2 }, { hair: 'red', woman: true, mood: 0.7 }], on: "Bella", say: [{ who: 1, text: "I am no genius", on: "genius" }, { who: 1, text: "Just not all on one day", on: "not hang" }] },
  ],
  ch6: [
    { s: [1, 1], kind: 'words', a: "One more person", on: "one more", b: "Do not forget her", onB: "not forget", tone: 'gold' },
    { s: [2, 4], kind: 'bars', label: "Their mother, from 2000", on: "mother", rows: [{ text: "In stocks", value: "$100", n: 100, on: "$100" }, { text: "Out, every year", value: "$5", n: 5, on: "takes", hl: true }] },
    { s: [5, 6], kind: 'paper', look: 'letter', title: "Their mother, 10 years later", on: "10", rows: [{ text: "Taken out to live", value: "$50", on: "$50" }, { text: "Left in stocks", value: "$38", on: "$38" }], note: "Our sum from the yearly returns, before costs and taxes" },
    { s: [7, 8], kind: 'path', shape: 'slow-back', marks: [{ text: "Anna waits", on: "wait", at: 0.32 }, { text: "better days", on: "better", at: 0.6 }, { text: "2012", on: "2012", at: 0.8 }, { text: "$124", on: "$124", at: 1, tone: 'gold' }], note: RETURNS },
    { s: [9, 10], kind: 'picture', items: [{ draw: 'rain', label: "the worst years", on: "mother" }, { draw: 'coins', label: "sold to pay for food", on: "pay" }, { draw: 'road', label: "not there later", on: "not there" }] },
    { s: [11, 13], kind: 'talk', people: [{ hair: 'dark', woman: true, mood: 0.5 }, { hair: 'red', woman: true, mood: 0.8 }, { hair: 'grey', woman: true, mood: -0.7 }], on: "same", say: [{ who: 0, text: "I could wait", on: "three" }, { who: 1, text: "I kept buying", on: "difference" }, { who: 2, text: "I needed the money", on: "needed" }] },
    { s: [14, 15], kind: 'picture', items: [{ draw: 'road', label: "nobody knows", on: "Nobody" }, { draw: 'calendar', label: "the next 10 years", on: "next 10" }, { draw: 'man', label: "ask first", on: "reason" }] },
  ],
  outro: [
    { s: [1, 1], kind: 'fall', hi: { n: 100, text: "$100", on: "can" }, lo: { n: 91, text: "$91", on: "less" }, label: "10 patient years" },
    { s: [2, 2], kind: 'picture', items: [{ draw: 'calendar', label: "a bad day to start", on: "start" }, { draw: 'clock', label: "it can run out", on: "clock" }, { draw: 'coins', label: "too late", on: "good ones" }] },
    { s: [3, 4], kind: 'words', a: "Do stocks go up?", on: "only", b: "How long can you wait?", onB: "how long", tone: 'gold' },
    { s: [5, 5], kind: 'paper', look: 'letter', title: "Only for learning", on: "tell", rows: [{ text: "Not financial advice", on: "not financial" }] },
    { s: [6, 7], kind: 'talk', people: [{ hair: 'brown', mood: 0.2 }, { hair: 'grey', woman: true, mood: 0.6 }], on: "6:", say: [{ who: 0, text: "When will I need it?", on: "When" }, { who: 0, text: "Next year?", on: "next year" }, { who: 1, text: "Or in 20 years?", on: "20" }] },
  ],
};
