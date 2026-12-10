// Solve's layout rows compare the live element that lays a part's children out with the draft element that does the same on the
// pair's side. Each side finds its own by the same rule (parity/lib/paint.mjs::layoutElement: the first flex or grid container
// holding two or more items, down a chain of single children), so a side that shows more items stops higher up: the draft's burger
// button shows its icon and its "Menu" label at 768, so its button lays two items out, while the clone's burger shows the icon
// alone, so its icon span lays the two bars out. The two elements are not each other's counterpart, and a gap read on one of them
// says nothing about the setting that paints the other (the button's 10px gap is the icon-to-label gap, the clone's burgerTextGap,
// never the bar gap, burgerBarGap). The origin map names the draft element of each live part (fill-skeleton.mjs::originMap, `tpl`
// and `slots`), and the draft snapshot names its layout element (parity/lib/collect.mjs::collectPair, `layoutKey`): a row is read
// only where they are the same element. A part the origin map does not name, a root path (a live block and the draft's inner
// wrapper holding the same children are the same layout by design) and a snapshot that carries no key are compared as before.
import { LAYOUT_PROPS } from '../../parity/lib/paint.mjs';

// The widths at which group `g` compares a draft layout element that is not the one the origin map names for its live part
// ([ width, ... ] of the run's widths). keys: { ref: { slot path: draft instance key } } (lib/solve-loop-body.mjs::draftKeysByRef).
export function otherCarrierWidths( report, g, keys ) {
	const expected = '' === ( g.path ?? '' ) || ! LAYOUT_PROPS.includes( g.prop ) || g.pseudo ? null : keys?.[ g.ref ]?.[ g.path ];
	if ( ! expected ) {
		return [];
	}
	const widths = new Set();
	for ( const run of report.runs || [] ) {
		const d = run.pairs?.[ g.pair ]?.draft;
		if ( ( g.walkerStates && ! g.walkerStates.includes( run.state ) ) || ! d || d.missing || ! d.layoutKey || d.layoutKey === expected ) {
			continue;
		}
		widths.add( run.width );
	}
	return [ ...widths ].sort( ( a, b ) => a - b );
}
