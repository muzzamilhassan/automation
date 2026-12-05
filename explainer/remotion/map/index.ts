// Separate entry point for the Living Map look (issue #128) — same pattern as
// remotion/diagram/index.ts: the production root stays untouched.
// Two videos share the map (map-core.tsx): MixedDoc (the map between pictures,
// drawings, paper notes, charts and clips) and LivingMap (the map alone).
import React from "react";
import { Composition, registerRoot } from "remotion";
import { LivingMap } from "./LivingMap";
import { MixedDoc } from "./MixedDoc";
import type { MapDoc } from "./map-core";

const empty: MapDoc = {
  title: "", fps: 30, width: 1920, height: 1080, totalMs: 1000,
  theme: { bg: "#000000", accent: "#ffffff", label: "" }, scenes: [], cues: [], geo: [], lines: [],
};

const Root: React.FC = () => React.createElement(React.Fragment, null, ["MixedDoc", "LivingMap"].map((id) =>
  React.createElement(Composition, {
    key: id,
    id,
    component: (id === "MixedDoc" ? MixedDoc : LivingMap) as unknown as React.FC<Record<string, unknown>>,
    durationInFrames: 30,
    fps: 30,
    width: 1920,
    height: 1080,
    defaultProps: { doc: empty },
    calculateMetadata: ({ props }: { props: Record<string, unknown> }) => {
      const doc = props.doc as MapDoc;
      return {
        durationInFrames: Math.max(30, Math.ceil((doc.totalMs / 1000) * (doc.fps || 30))),
        fps: doc.fps || 30, width: doc.width || 1920, height: doc.height || 1080,
      };
    },
  }),
));

registerRoot(Root);
