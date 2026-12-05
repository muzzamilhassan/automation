import React from "react";
import { AbsoluteFill } from "remotion";
import { MapAudio, MapChrome, MapStage, Vignette, useFonts, useMapState, useWorldImages, type MapDoc } from "./map-core";
import { SEA } from "./world";

// LIVING MAP (issue #128) — the map alone, the first look of the new history
// channels. Everything it draws lives in map-core.tsx and is shared with the
// mixed video (MixedDoc.tsx): pictures, drawings, paper notes, charts and clips
// between map beats.
export type { MapDoc } from "./map-core";

export const LivingMap: React.FC<{ doc: MapDoc }> = ({ doc }) => {
  useFonts();
  useWorldImages();
  const st = useMapState(doc);
  if (!st.sc) return null;
  return (
    <AbsoluteFill style={{ background: SEA, overflow: "hidden" }}>
      {/* the map: a baked world picture, moved by one camera transform */}
      <MapStage st={st} mute={st.titleOn} soft={st.soft} />
      <Vignette />
      <MapChrome st={st} doc={doc} layout="full" />
      <MapAudio doc={doc} />
    </AbsoluteFill>
  );
};
