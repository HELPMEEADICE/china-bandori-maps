// The map can start independently of the Material component bundle.
import { pointer, select } from 'd3-selection';
import { zoom as createZoom, zoomIdentity, zoomTransform } from 'd3-zoom';

// The map animates with requestAnimationFrame. Keep even D3's default
// double-click handler on the immediate path if it is ever re-enabled.
const zoom = () => createZoom().duration(0);
window.d3 = { pointer, select, zoom, zoomIdentity, zoomTransform };
