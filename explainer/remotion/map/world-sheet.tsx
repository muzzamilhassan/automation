// The static world as ONE picture — what scripts/build-map-world.mjs bakes into
// explainer/public/map/world-*.png (issue #128). Never rendered per video frame.
// Props: scale (1 = the world 1920 px wide), stroke (line weight in world pixels —
// 1 / the zoom the picture is for, see LEVELS in world.tsx), blur (px, for the soft
// copy shown under big statements), bleed (px of the neighbouring world copies on
// every side, so a blur fades nothing at the 180° cut).
import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { W, WORLD_H, WORLD_TOP, worldSvg } from "./world";

type SheetProps = { scale: number; stroke: number; blur?: number; bleed?: number };

const Sheet: React.FC<SheetProps> = ({ scale, stroke = 1, blur = 0, bleed = 0 }) => {
  const copies = bleed > 0 ? [-W, 0, W] : [0];
  return (
    <AbsoluteFill>
      <svg
        width={(W + 2 * bleed) * scale}
        height={(WORLD_H + 2 * bleed) * scale}
        viewBox={`${-bleed} ${WORLD_TOP - bleed} ${W + 2 * bleed} ${WORLD_H + 2 * bleed}`}
        style={{ position: "absolute", inset: 0, filter: blur > 0 ? `blur(${blur}px)` : undefined }}
      >
        {worldSvg(stroke, copies)}
      </svg>
    </AbsoluteFill>
  );
};

const Root: React.FC = () =>
  React.createElement(Composition, {
    id: "WorldSheet",
    component: Sheet as unknown as React.FC<Record<string, unknown>>,
    durationInFrames: 1,
    fps: 30,
    width: 1920,
    height: 1080,
    defaultProps: { scale: 1, stroke: 1 },
    calculateMetadata: ({ props }: { props: Partial<SheetProps> }) => {
      const scale = Number(props.scale) || 1;
      const bleed = Number(props.bleed) || 0;
      return { durationInFrames: 1, width: Math.round((W + 2 * bleed) * scale), height: Math.round((WORLD_H + 2 * bleed) * scale) };
    },
  });

registerRoot(Root);
