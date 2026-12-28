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

// The text properties the walker reads from the paint carrying most of a pair's visible text (parity/lib/collect.mjs::collectPair).
const TEXT_PROPS = [ 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'color', 'text-shadow', 'text-wrap' ];

// The widths at which group `g`, a text row, was read from a draft text carrier that is not the part's own: the pair's draft element
// is an outer one (a field wrapper holding a legend and the pills), whose first text is the legend's, while the live path is the
// inner part (a pill's label), and the origin map names a draft element for the part holding that path (the pill). The walker
// records the carrier and every stamped element above it up to the pair's own (`textKeys`); the carrier is the part's when the
// element the origin map names for the part is among them. A part with no named element, a root path, a pseudo layer, a
// non-text property and a snapshot with no keys are not this rule's. keys: lib/solve-loop-body.mjs::draftKeysByRef.
export function outerTextWidths( report, g, keys ) {
	if ( '' === ( g.path ?? '' ) || ! TEXT_PROPS.includes( g.prop ) || g.pseudo ) {
		return [];
	}
	const slots = keys?.[ g.ref ] ?? {};
	const home = Object.keys( slots ).filter( ( s ) => '' !== s && ( g.path === s || g.path.startsWith( `${ s } > ` ) ) ).sort( ( a, b ) => b.length - a.length )[ 0 ];
	const expected = home ? slots[ home ] : null;
	if ( ! expected ) {
		return [];
	}
	const widths = new Set();
	for ( const run of report.runs || [] ) {
		const d = run.pairs?.[ g.pair ]?.draft;
		if ( ( g.walkerStates && ! g.walkerStates.includes( run.state ) ) || ! d || d.missing || ! d.textKeys?.length || d.textKeys.includes( expected ) ) {
			continue;
		}
		widths.add( run.width );
	}
	return [ ...widths ].sort( ( a, b ) => a - b );
}

const wordsOf = ( text ) => new Set( String( text ?? '' ).toLowerCase().match( /[\p{L}\p{N}]+/gu ) ?? [] );
const lettered = ( words ) => [ ...words ].some( ( w ) => /\p{L}/u.test( w ) );

// The widths at which group `g`, a text row, compares two different texts: each side's carrier is chosen on its own (the draft's
// first text can be a stand-in the live part does not print, the live part's a badge the draft draws elsewhere), so the two looks
// belong to two different things. Different = under half of the shorter side's words are on the other. A side with no lettered
// word (a price, a count, no text) and a snapshot with no carrier words are not judged.
export function otherWordWidths( report, g ) {
	if ( ! TEXT_PROPS.includes( g.prop ) || g.pseudo ) {
		return [];
	}
	const widths = new Set();
	for ( const run of report.runs || [] ) {
		if ( g.walkerStates && ! g.walkerStates.includes( run.state ) ) {
			continue;
		}
		const draft = wordsOf( run.pairs?.[ g.pair ]?.draft?.carrierText );
		const live = wordsOf( run.pairs?.[ g.pair ]?.live?.carrierText );
		if ( lettered( draft ) && lettered( live ) && [ ...draft ].filter( ( w ) => live.has( w ) ).length * 2 < Math.min( draft.size, live.size ) ) {
			widths.add( run.width );
		}
	}
	return [ ...widths ].sort( ( a, b ) => a - b );
}
