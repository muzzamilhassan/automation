export declare const PHOTO_MOVES: readonly ["in", "left", "out", "right"];
export declare function photoMove(i: number): "in" | "left" | "out" | "right";
export declare function photoTransform(move: string | undefined, p: number): { scale: number; x: number };
