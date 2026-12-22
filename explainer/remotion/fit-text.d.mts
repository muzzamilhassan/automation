export function fitSentence(text: string, o: { base: number; limit: number; floor?: number }): { text: string; size: number };
export function fitLabel(text: string, limit: number, base: number): number;
export declare const LABEL_LIMITS: Readonly<Record<"step" | "sub" | "node" | "kid" | "row" | "label" | "item" | "layer" | "edge" | "phrase", number>>;
