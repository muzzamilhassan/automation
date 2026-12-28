// The true stories the quiet documentary is told through (QD7): one real person or event per video, with a page that holds
// the facts, and the money idea the story shows. Walked in order, two a week. Every fact is still fetched and checked when
// the script is written (lib/fact-pack.mjs, lib/claim-check.mjs): nothing in this list is ever read out.
export const QUIET_SUBJECTS = Object.freeze([
  ['Ronald Read', 'Ronald Read (philanthropist)', 'why the people with the most money are often the ones nobody notices'],
  ['Mark Twain', 'Mark Twain', 'how a clever man lost everything on one idea, and what paying back every debt gave him'],
  ['Sylvia Bloom', 'Sylvia Bloom', 'what small, steady saving does when nobody is watching'],
  ['Ulysses S. Grant', 'Ulysses S. Grant', 'trusting the wrong person with your money, and starting again with nothing'],
  ['Hetty Green', 'Hetty Green', 'what patience and cash in hand do when everybody else is afraid'],
  ['Walter Scott', 'Walter Scott', 'owing far more than you can pay, and refusing to walk away'],
  ['Oseola McCarty', 'Oseola McCarty', 'how a small wage can still become a large gift'],
  ['Huntington Hartford', 'Huntington Hartford', 'how a great fortune disappears, one good-looking idea at a time'],
  ['P. T. Barnum', 'P. T. Barnum', 'signing for somebody else, and the long way back from bankruptcy'],
  ['Chuck Feeney', 'Chuck Feeney', 'having more than enough and choosing to live with less'],
  ['Robert Morris', 'Robert Morris (financier)', 'how borrowing against tomorrow can take even the richest man down'],
  ['Grace Groner', 'Grace Groner', 'one small purchase, never sold, over a lifetime'],
  ['Barbara Hutton', 'Barbara Hutton', 'why being given money is not the same as knowing how to keep it'],
  ['John D. Rockefeller', 'John D. Rockefeller', 'the habit of writing down every cent, long before there were many'],
  ['Ingvar Kamprad', 'Ingvar Kamprad', 'why somebody who could buy anything did not'],
  ['Daniel Defoe', 'Daniel Defoe', 'living with creditors at the door, and working your way out'],
  ['Henry J. Heinz', 'Henry J. Heinz', 'going bankrupt, then paying people back when no law made him'],
  ['Madam C. J. Walker', 'Madam C. J. Walker', 'building something of your own from a very small wage'],
  ['James Cash Penney', 'James Cash Penney', 'losing a fortune late in life and beginning again'],
  ['Harry S. Truman', 'Harry S. Truman', 'the failed shop, the debts, and the years spent paying them'],
  ['Anne Scheiber', 'Anne Scheiber', 'the cost and the reward of never selling'],
  ['Amadeo Giannini', 'Amadeo Giannini', 'who gets trusted with a loan, and why that matters'],
  ['Sam Walton', 'Sam Walton', 'why a very rich man kept the old truck'],
  ['Milton S. Hershey', 'Milton S. Hershey', 'failing several times before anything works'],
]);
/** Monday's and Friday's videos take neighbours in the list; a run earlier in the same half-week keeps the same story. */
export function quietSubject(day, told = []) {
  const list = QUIET_SUBJECTS.filter((s) => !told.includes(s[0]));
  const d = Math.floor(day) + 3; // 1 January 1970 was a Thursday: weeks start on Monday
  const [who, page, idea] = list[(Math.floor(d / 7) * 2 + (d % 7 >= 3 ? 1 : 0) + (told.length ? 0 : 3)) % list.length];
  return { who, page, idea };
}
export const quietTheme = (s) => `The true story of "${s.who}", told to show one thing about money: ${s.idea}`;
/** The person's own page is always read first; the writer's own searches follow. */
export const quietPack = (s, build) => (o) => build({ ...o, person: s.page, mentions: s.who, queries: [s.page, ...(o.queries || [])] });
