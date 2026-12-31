// Written scenes for finished script 7, "Can You Really Live Off Dividends? The Honest Sum" (lib/compass-long-bank.mjs).
// CD3 to CD6, docs/superpowers/specs/2026-12-29-compass-drawings-template.md. Sentences are counted from 1 in their part.
const DAM = 'S&P 500 dividends, Aswath Damodaran, NYU Stern';
const OUR = 'Our own sum with made up numbers, before costs and taxes';

export default {
  intro: [
    { s: [1, 1], kind: 'big', value: "$300,000", on: "1:", label: "in stocks", endLabel: "in stocks, and no more work", tone: 'gold' },
    { s: [2, 2], kind: 'picture', items: [{ draw: 'mill', label: "they pay you", on: "companies" }, { draw: 'calendar', label: "every few months", on: "months" }, { draw: 'man', label: "just for owning", on: "owning" }] },
    { s: [3, 5], kind: 'talk', people: [{ hair: 'brown', mood: 0.9 }, { hair: 'dark', woman: true, mood: 0.3 }], on: "3:", say: [{ who: 0, text: "What a lovely dream!", on: "dream" }, { who: 1, text: "How much each month?", on: "much" }, { who: 0, text: "I have my guess", on: "guess" }] },
    { s: [6, 6], kind: 'words', a: "First, the sum", on: "sum", b: "Then, the trap behind a bigger number", onB: "trap", tone: 'red' },
  ],
  ch1: [
    { s: [1, 2], kind: 'picture', items: [{ draw: 'mill', label: "a company earns", on: "1:" }, { draw: 'bank', label: "it keeps some", on: "keeps" }, { draw: 'man', label: "the rest: owners", on: "owners" }] },
    { s: [3, 3], kind: 'words', a: "One share out of a million", on: "one share", b: "One slice out of a million", onB: "slice", tone: 'gold' },
    { s: [4, 6], kind: 'paper', look: 'letter', title: "Our little bakery", on: "4:", rows: [{ text: "Earned this year", value: "$10,000", on: "$10,000" }, { text: "Stays, for a new oven", value: "$6,000", on: "$6,000" }, { text: "Goes to the ten of you", value: "$4,000", on: "$4,000" }, { text: "For you", value: "$400", on: "$400" }] },
    { s: [7, 9], kind: 'talk', people: [{ hair: 'dark', mood: 0.9 }, { hair: 'grey', woman: true, mood: 0.1 }], on: "7:", say: [{ who: 0, text: "It feels like magic!", on: "magic" }, { who: 1, text: "Somebody had to earn it", on: "earn" }, { who: 1, text: "And next year? No promise", on: "promised" }] },
    { s: [10, 11], kind: 'words', a: "A salary is a contract", on: "10:", b: "A dividend is a decision", onB: "dividend", tone: 'red' },
    { s: [12, 12], kind: 'big', value: "$300,000", on: "12:", label: "how much of it comes back?", tone: 'gold' },
  ],
  ch2: [
    { s: [1, 1], kind: 'many', count: 12, on: "1:", all: { text: "all in one basket", on: "basket" } },
    { s: [2, 2], kind: 'big', value: "1.47%", on: "1.47%", start: "2023", startOn: "2:", label: "the basket", endLabel: "paid to its owners in a year", tone: 'gold', note: DAM },
    { s: [3, 5], kind: 'paper', look: 'letter', title: "Our sum", on: "3:", rows: [{ text: "Your stocks", value: "$300,000", on: "$300,000" }, { text: "In one year", value: "$4,410", on: "$4,410" }, { text: "Divide by 12", on: "divide" }, { text: "In one month", value: "$367", on: "$367" }] },
    { s: [6, 7], kind: 'picture', items: [{ draw: 'man', label: "your guess?", on: "6:" }, { draw: 'coins', label: "enough for food", on: "food" }, { draw: 'house', label: "not for the roof", on: "roof" }] },
    { s: [8, 8], kind: 'words', a: "It was not always so little", on: "8:", tone: 'gold' },
    { s: [9, 9], kind: 'bars', label: "The same basket, paid in one year", on: "9:", rows: [{ text: "2023", value: "1.47%", n: 1.47, on: "1981" }, { text: "1981", value: "over 5%", n: 5, on: "5%", hl: true }], note: DAM },
    { s: [10, 10], kind: 'words', a: "The same dream, the same money", on: "same dream", b: "Nearly four times as much back then", onB: "four", tone: 'gold' },
    { s: [11, 12], kind: 'talk', people: [{ hair: 'red', mood: 0.5 }], on: "11:", say: [{ who: 0, text: "1.47% is too small", on: "small" }, { who: 0, text: "I buy those that pay more!", on: "buy" }] },
  ],
  ch3: [
    { s: [1, 1], kind: 'path', shape: 'crash', marks: [{ text: "many people", on: "1:", at: 0.1 }, { text: "the trap", on: "trap", at: 0.8, tone: 'red' }] },
    { s: [2, 3], kind: 'picture', items: [{ draw: 'mill', label: "two companies", on: "2:" }, { draw: 'scale', label: "each costs $100", on: "$100" }, { draw: 'coins', label: "each pays $4 a year", on: "$4" }] },
    { s: [4, 4], kind: 'list', label: "What is a yield?", on: "4:", rows: [{ text: "Here it is 4%", on: "4%", hl: true }, { text: "The payment", on: "payment" }, { text: "Divided by the price", on: "divided" }] },
    { s: [5, 6], kind: 'fall', hi: { n: 100, text: "$100", on: "5:" }, lo: { n: 40, text: "$40", on: "$40" }, label: "The price of the second company" },
    { s: [7, 8], kind: 'bars', label: "The yield on your screen", on: "7:", rows: [{ text: "Before the trouble", value: "4%", n: 4, on: "screen" }, { text: "After the trouble", value: "10%", n: 10, on: "10%", hl: true }] },
    { s: [9, 10], kind: 'words', a: "Nobody raised the payment", on: "9:", b: "The price just fell", onB: "price", tone: 'red' },
    { s: [11, 12], kind: 'picture', items: [{ draw: 'coins', label: "sometimes a gift", on: "11:" }, { draw: 'light', label: "sometimes a warning", on: "warning" }, { draw: 'rain', label: "what comes after?", on: "after" }] },
  ],
  ch4: [
    { s: [1, 1], kind: 'picture', items: [{ draw: 'mill', label: "General Electric", on: "1:" }, { draw: 'bank', label: "so famous", on: "famous" }] },
    { s: [2, 4], kind: 'paper', look: 'letter', title: "For each share", on: "2:", rows: [{ text: "Every three months", value: "24 cents", on: "owners" }, { text: "In 2017", value: "12 cents", on: "cut" }, { text: "In 2018", on: "2018" }, { text: "Only one cent", on: "one cent" }] },
    { s: [5, 5], kind: 'picture', items: [{ draw: 'house', label: "at a kitchen table", on: "5:" }] },
    { s: [6, 6], kind: 'fall', hi: { n: 2400, text: "$2,400", on: "once" }, lo: { n: 100, text: "$100", on: "$100" }, label: "Every three months, from the same shares" },
    { s: [7, 7], kind: 'words', a: "Your rent did not fall with it", on: "7:", tone: 'red' },
    { s: [8, 8], kind: 'many', count: 12, on: "8:", all: { text: "the whole basket", on: "basket" } },
    { s: [9, 9], kind: 'path', shape: 'crash', marks: [{ text: "2008", on: "9:", at: 0.1 }, { text: "500 companies", on: "500", at: 0.45 }, { text: "23% less", on: "23%", at: 0.9, tone: 'red' }], note: DAM },
    { s: [10, 11], kind: 'picture', items: [{ draw: 'calendar', label: "only in 2012", on: "10:" }, { draw: 'coins', label: "above the old number", on: "above" }, { draw: 'rain', label: "when it all hurts", on: "hurts" }] },
    { s: [12, 12], kind: 'picture', items: [{ draw: 'clock', label: "one more surprise", on: "12:" }, { draw: 'umbrella', label: "on a good day", on: "good" }] },
  ],
  ch5: [
    { s: [1, 1], kind: 'picture', items: [{ draw: 'coins', label: "a share at $100", on: "1:" }, { draw: 'calendar', label: "tomorrow: $4", on: "tomorrow" }] },
    { s: [2, 3], kind: 'fall', hi: { n: 100, text: "$100", on: "2:" }, lo: { n: 96, text: "$96", on: "$96" }, label: "The evening, and the morning after" },
    { s: [4, 4], kind: 'words', a: "$4 left the company", on: "4:", b: "So it is worth $4 less", onB: "worth" },
    { s: [5, 6], kind: 'paper', look: 'letter', title: "What you have now", on: "5:", rows: [{ text: "In the share", value: "$96", on: "$96" }, { text: "In your hand", value: "$4", on: "$4" }, { text: "Together", value: "$100", on: "$100" }, { text: "Only another pocket", on: "pocket" }] },
    { s: [7, 7], kind: 'path', shape: 'three-dips', marks: [{ text: "a real day", on: "7:", at: 0.1 }, { text: "many reasons", on: "reasons", at: 0.6 }] },
    { s: [8, 11], kind: 'talk', people: [{ hair: 'fair', woman: true, mood: -0.4 }, { hair: 'grey', mood: 0.6 }], on: "8:", say: [{ who: 0, text: "So dividends are bad?", on: "bad" }, { who: 1, text: "It must be earned every year", on: "earn" }, { who: 1, text: "And it feels easier", on: "easier" }] },
    { s: [12, 13], kind: 'picture', items: [{ draw: 'coins', label: "you spend it all", on: "12:" }, { draw: 'clock', label: "something stops", on: "stops" }, { draw: 'man', label: "over a whole life?", on: "life" }] },
  ],
  ch6: [
    { s: [1, 2], kind: 'talk', people: [{ hair: 'dark', woman: true, mood: 0.5 }, { hair: 'brown', mood: 0.5 }], on: "1:", say: [{ who: 0, text: "Two friends, a small race", on: "friends" }, { who: 0, text: "I start with $10,000", on: "$10,000" }, { who: 1, text: "Me too, in the same fund", on: "fund" }] },
    { s: [3, 4], kind: 'list', label: "What the fund does in a year", on: "3:", rows: [{ text: "The price grows 5%", on: "5%" }, { text: "It pays 2% in dividends", on: "2%" }, { text: "She spends it on dinners", on: "spends", hl: true }] },
    { s: [5, 5], kind: 'big', value: "$43,000", on: "$43,000", start: "$10,000", startOn: "5:", label: "the first friend", endLabel: "after 30 years of dinners", note: OUR },
    { s: [6, 7], kind: 'bars', label: "The second friend buys more", on: "6:", rows: [{ text: "Spent every payment", value: "$43,000", n: 43000, on: "every" }, { text: "Bought more of the fund", value: "$76,000", n: 76000, on: "$76,000", hl: true }], note: OUR },
    { s: [8, 8], kind: 'picture', items: [{ draw: 'mill', label: "the same fund", on: "8:" }, { draw: 'clock', label: "the same years", on: "years" }, { draw: 'coins', label: "a gap of $33,000", on: "$33,000" }] },
    { s: [9, 9], kind: 'words', a: "Nothing wrong", on: "9:", b: "The dinners were good", onB: "dinners", tone: 'gold' },
    { s: [10, 10], kind: 'big', value: "$33,000", on: "10:", label: "from small payments", tone: 'gold' },
    { s: [11, 13], kind: 'list', label: "Two different jobs", on: "11:", rows: [{ text: "People mix them up", on: "mix" }, { text: "Building the pile", on: "building" }, { text: "Living from the pile", on: "living" }, { text: "How big must it be?", on: "big", hl: true }] },
  ],
  outro: [
    { s: [1, 2], kind: 'big', start: "$300,000", startOn: "1:", value: "$367", on: "$367", label: "in stocks", endLabel: "a month", tone: 'gold' },
    { s: [3, 4], kind: 'bars', label: "For $3,000 a month, you need", on: "3:", rows: [{ text: "At 1.47%", value: "$2.4 million", n: 2400000, on: "$2.4", hl: true }, { text: "At 4%", value: "$900,000", n: 900000, on: "$900,000" }], note: "Our own sum, before costs and taxes" },
    { s: [5, 6], kind: 'picture', items: [{ draw: 'man', label: "some people do it", on: "5:" }, { draw: 'light', label: "the dream is real", on: "dream" }, { draw: 'coins', label: "but a bigger pile", on: "pile" }] },
    { s: [7, 7], kind: 'words', a: "This is for learning", on: "7:", b: "It is not financial advice", onB: "not financial" },
    { s: [8, 8], kind: 'talk', people: [{ hair: 'brown', mood: 0.6 }], on: "8:", say: [{ who: 0, text: "What was my guess?", on: "guess" }] },
  ],
};
