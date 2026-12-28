// The map can start independently of the Material component bundle.
import { pointer, select } from 'd3-selection';
import { zoom, zoomIdentity, zoomTransform } from 'd3-zoom';

window.d3 = { pointer, select, zoom, zoomIdentity, zoomTransform };
