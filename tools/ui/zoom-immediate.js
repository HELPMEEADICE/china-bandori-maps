// Build alias for d3-transition and d3-interpolate in the map core only.
// d3-zoom interrupts transitions both on gesture start and before applying
// a transform to a selection. There are no D3 transitions to cancel here.
import { selection } from 'd3-selection';

export function interrupt() {}
selection.prototype.interrupt = function () { return this; };

// Used only by zoom.transform(transition, ...). The map passes a selection.
export const interpolateZoom = null;
