import {getInputProps} from 'remotion';
// The whole episode (theme, scenes, word times) comes in as the input props; the approved kit read it from a file.
export const ep = getInputProps() as any;
