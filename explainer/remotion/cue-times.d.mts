export type Word = { w: string; t0: number; t1?: number };
export type Cueable = string | { text?: string; title?: string; label?: string; cue?: string } | undefined;
export declare const STOP: Set<string>;
export declare function norm(w: string): string;
export declare function keysOf(text: string): string[];
export declare function same(k: string, q: string): boolean;
export declare function spokenPieces(words: Word[] | undefined): { k: string; t: number }[];
export declare function withSpread(words: Word[] | undefined, untilSec: number | undefined): Word[];
export declare function cueTimes(words: Word[] | undefined, items: Cueable[], start?: number, step?: number): number[];
