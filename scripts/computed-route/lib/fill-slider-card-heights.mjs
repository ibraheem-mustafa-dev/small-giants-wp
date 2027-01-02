// A draft slider that shows one card at a time lets each card fit its own words, while the slider block stretches every card
// to the tallest. The draft is pressed through every card at each width range of its own, and where its cards differ in height
// the slider takes a Custom CSS rule that lets each card keep its own height there. The slides still stretch, so the slider
// keeps the tallest card's room and the page does not move when the card changes.
import { settleAnimations } from '../../parity/lib/devtools.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { pageInputs } from './fill-read-cache.mjs';
import { atPart, declaredArrowRow } from './fill-slider-arrow-row.mjs';
import { mediaRule } from './fill-width-gate.mjs';
import { scopedCssPuts } from './scoped-css-puts.mjs';
import { setAttr } from './tree.mjs';

// The device widths every draft is read at; each of the draft's own thresholds adds the widths on both sides of it.
const DEVICES = [ 375, 768, 1440 ];
const MOST_CARDS = 30;
// Layout heights are whole pixels, so two cards one pixel apart are the same height.
const SAME = 1;

// In the draft page: presses each arrow until the card shows words already seen, and returns every card's layout height
// (offsetHeight, which a tilted or moving card does not change).
export async function pressCards( { arrows, card, resolveSrc, most } ) {
	const resolve = new Function( `return (${ resolveSrc })` )();
	const seen = new Map();
	const note = () => {
		const el = resolve( card );
		const words = el?.textContent.trim();
		if ( ! el?.offsetHeight || seen.has( words ) ) {
			return false;
		}
		seen.set( words, el.offsetHeight );
		return true;
	};
	note();
	for ( const finder of arrows ) {
		for ( let i = 0; i < most; i++ ) {
			resolve( finder )?.click();
			await new Promise( ( done ) => setTimeout( done, 450 ) );
			if ( ! note() ) {
				break;
			}
		}
	}
	return [ ...seen.values() ];
}

async function pressAtWidths( read, { arrows, card, widths } ) {
	const { withDraftPage } = await import( './fill-read.mjs' );
	return withDraftPage( read, async ( page ) => {
		const seen = {};
		const height = page.viewportSize()?.height || 900;
		for ( const width of widths ) {
			await page.setViewportSize( { width, height } );
			await settleAnimations( page, { floor: 300, cap: 3000 } );
			seen[ width ] = await page.evaluate( pressCards, { arrows, card, resolveSrc: resolveFinder.toString(), most: MOST_CARDS } );
		}
		return seen;
	} );
}

// The draft's width ranges between its own thresholds, [ lo, hi ) in whole pixels.
export function ownRanges( thresholds ) {
	const at = [ ...new Set( thresholds.filter( ( t ) => t > 0 ) ) ].sort( ( a, b ) => a - b );
	return [ 0, ...at ].map( ( lo, i ) => [ lo, at[ i ] ?? Infinity ] );
}

// The widths read: the device widths and the two ends of every range.
export const readWidthsFor = ( ranges ) => [ ...new Set( [ ...DEVICES, ...ranges.flatMap( ( [ lo, hi ] ) => [ lo, hi - 1 ] ) ] ) ]
	.filter( ( w ) => w >= DEVICES[ 0 ] && w <= DEVICES.at( -1 ) )
	.sort( ( a, b ) => a - b );

// The ranges (neighbours joined) in which some width read showed cards of different heights.
export function unequalRanges( seen, ranges ) {
	const differs = ( heights ) => heights.length > 1 && Math.max( ...heights ) - Math.min( ...heights ) > SAME;
	const out = [];
	for ( const [ lo, hi ] of ranges ) {
		if ( ! Object.entries( seen ).some( ( [ w, heights ] ) => Number( w ) >= lo && Number( w ) < hi && differs( heights ) ) ) {
			continue;
		}
		if ( out.at( -1 )?.[ 1 ] === lo ) {
			out.at( -1 )[ 1 ] = hi;
		} else {
			out.push( [ lo, hi ] );
		}
	}
	return out;
}

// Writes the rule on every slider whose slide block stands for all its items (lib/skeleton-current-slide.mjs: one card at a
// time) and whose draft cards differ in height somewhere. `press( read, { arrows, card, widths } )` is the draft read,
// replaceable in a test.
export async function sliderCardHeightWrites( { nodes, flat, refOf, declares, read, thresholds = [], cache = null, press = pressAtWidths, arrowRowOf = declaredArrowRow, log = () => {} } ) {
	const out = { writes: [], notes: [] };
	for ( const rec of nodes ) {
		const slide = 1 === rec.children?.length ? nodes[ rec.children[ 0 ] ] : null;
		const kit = slide?.node.itemTemplate && declares( rec.name, 'sgsCustomCss' ) ? arrowRowOf( rec.name ) : null;
		const card = kit && slide.targets.find( ( t ) => ! t.slot )?.finder;
		if ( ! card ) {
			continue;
		}
		const node = flat[ rec.index ];
		const ref = refOf( node );
		const arrows = rec.targets.filter( ( t ) => t.finder && kit.parts.some( ( part ) => atPart( t.slot, rec.name, part ) ) ).map( ( t ) => t.finder );
		if ( ! arrows.length ) {
			out.notes.push( `${ ref } ${ rec.name }: the draft shows one card at a time with no arrow read, so the cards' heights are not compared` );
			continue;
		}
		const ranges = ownRanges( thresholds );
		const widths = readWidthsFor( ranges );
		const readIt = () => press( read, { arrows, card, widths } );
		const seen = cache ? await cache.run( 'slider card heights', { inputs: { ...pageInputs( read ), arrows, card, widths, read: 1 }, read: readIt } ) : await readIt();
		const unequal = unequalRanges( seen ?? {}, ranges );
		if ( ! unequal.length ) {
			continue;
		}
		const slot = `.${ rec.name.replace( 'sgs/', 'sgs-' ) }__slide > .${ slide.name.replace( 'sgs/', 'sgs-' ) }`;
		const rule = `& ${ slot } { flex-grow: 0; }`;
		const css = unequal.map( ( range ) => ( 0 === range[ 0 ] && Infinity === range[ 1 ] ? rule : mediaRule( range, rule ) ) ).join( ' ' );
		for ( const { attr, value, prop } of scopedCssPuts( node, { css, index: rec.index, why: 'slider card heights', label: 'Each card keeps its own height, as the draft shows them one at a time' } ) ) {
			const set = setAttr( node, { attr, value, merge: 'replace' } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot, prop, attr, before: set.before, after: set.after, widths: widths.filter( ( w ) => unequal.some( ( [ lo, hi ] ) => w >= lo && w < hi ) ), how: 'slider card heights' } );
		}
		log( `slider card heights: ${ ref } ${ rec.name }'s draft cards differ at ${ JSON.stringify( unequal.map( ( [ lo, hi ] ) => [ lo, Infinity === hi ? 'up' : hi - 1 ] ) ) }` );
	}
	return out;
}
