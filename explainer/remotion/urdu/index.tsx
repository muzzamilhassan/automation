// The Urdu psychology template: the wide video, the Short and the thumbnail (docs/superpowers/specs/2026-12-29-urdu-psychology-template.md).
import React from 'react';
import {registerRoot, Composition, Still} from 'remotion';
import {Demo, Thumb} from './Video';
import {Tall} from './tall';
import {ep} from './props';
const frames = Math.max(1, ep.frames || 1);
registerRoot(() => (<>
  <Composition id="UrduWide" component={Demo} width={1920} height={1080} fps={30} durationInFrames={frames} />
  <Composition id="UrduTall" component={Tall} width={1080} height={1920} fps={30} durationInFrames={frames} />
  <Still id="UrduThumb" component={Thumb} width={1920} height={1080} />
</>));
