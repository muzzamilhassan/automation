// Separate entry point for the Image Doc look (2026-12-08) — the same pattern as
// remotion/map/index.ts: the production root stays untouched. One composition,
// ImageDoc: no map anywhere, the whole film carried by full-frame pictures and
// cream paper notes.
import React from "react";
import { Composition, registerRoot } from "remotion";
import { ImageDoc, type ImageDocDoc } from "./ImageDoc";

const empty: ImageDocDoc = {
  title: "", fps: 30, width: 1920, height: 1080, totalMs: 1000,
  theme: { bg: "#0A1622", accent: "#ffffff", label: "" }, scenes: [], lines: [],
};

const Root: React.FC = () => React.createElement(Composition, {
  id: "ImageDoc",
  component: ImageDoc as unknown as React.FC<Record<string, unknown>>,
  durationInFrames: 30,
  fps: 30,
  width: 1920,
  height: 1080,
  defaultProps: { doc: empty },
  calculateMetadata: ({ props }: { props: Record<string, unknown> }) => {
    const doc = props.doc as ImageDocDoc;
    return {
      durationInFrames: Math.max(30, Math.ceil((doc.totalMs / 1000) * (doc.fps || 30))),
      fps: doc.fps || 30, width: doc.width || 1920, height: doc.height || 1080,
    };
  },
});

registerRoot(Root);
