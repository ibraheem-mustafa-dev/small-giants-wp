// The draft's arrow buttons decide how many cards one press moves a slider on. Each arrow is pressed in the draft at each device
// width, and the distance its handler asks the track to scroll, over one card and its gap, is that device's `arrowStep`. A
// slider the draft pages another way (nothing is asked to scroll) is left alone.
import { settleAnimations } from '../../parity/lib/devtools.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { pageInputs } from './fill-read-cache.mjs';
import { atPart, declaredArrowRow } from './fill-slider-arrow-row.mjs';
import { setAttr } from './tree.mjs';

const ARROW_STEP = 'arrowStep';
const WIDTHS = { desktop: 1440, tablet: 768, mobile: 375 };
const MOST = 6;

// In the draft page: presses each arrow and returns [ { distance, pitch } ] for every scroll a press asked for, where pitch is
// one card and its gap in the element asked to scroll. A request is taken, not the movement, which the end of a track cuts short.
export async function pressArrows( { finders, resolveSrc } ) {
	const resolve = new Function( `return (${ resolveSrc })` )();
	const asked = [];
	const proto = Element.prototype;
	const kept = { scrollBy: proto.scrollBy, scrollTo: proto.scrollTo, scrollLeft: Object.getOwnPropertyDescriptor( proto, 'scrollLeft' ) };
	const left = ( a ) => ( a && 'object' === typeof a ? a.left : a );
	proto.scrollBy = function ( ...args ) {
		asked.push( { el: this, distance: left( args[ 0 ] ) } );
		return kept.scrollBy.apply( this, args );
	};
	proto.scrollTo = function ( ...args ) {
		asked.push( { el: this, distance: left( args[ 0 ] ) - this.scrollLeft } );
		return kept.scrollTo.apply( this, args );
	};
	Object.defineProperty( proto, 'scrollLeft', { ...kept.scrollLeft, set( to ) {
		asked.push( { el: this, distance: to - this.scrollLeft } );
		kept.scrollLeft.set.call( this, to );
	} } );
	try {
		for ( const finder of finders ) {
			resolve( finder )?.click();
			await new Promise( ( done ) => setTimeout( done, 400 ) );
		}
	} finally {
		proto.scrollBy = kept.scrollBy;
		proto.scrollTo = kept.scrollTo;
		Object.defineProperty( proto, 'scrollLeft', kept.scrollLeft );
	}
	return asked.map( ( { el, distance } ) => {
		let track = el;
		while ( 1 === track.children.length ) {
			track = track.children[ 0 ];
		}
		const cards = [ ...track.children ].filter( ( c ) => c.getClientRects().length && 'absolute' !== getComputedStyle( c ).position );
		const second = cards.find( ( c ) => c.offsetLeft > cards[ 0 ].offsetLeft + 1 );
		return { distance, pitch: second ? second.offsetLeft - cards[ 0 ].offsetLeft : 0 };
	} );
}

// The cards one press moves on, from what a width's presses asked: the shortest request that is a move (a button at the start of
// a track may ask for none, or for the whole way round). Null when no press asked to scroll a row of cards.
export function stepOf( presses ) {
	const moves = ( presses || [] ).filter( ( p ) => p.pitch > 0 && Math.abs( p.distance ) > 1 ).map( ( p ) => Math.abs( p.distance ) / p.pitch );
	return moves.length ? Math.min( MOST, Math.max( 1, Math.round( Math.min( ...moves ) ) ) ) : null;
}

async function pressAtWidths( read, finders ) {
	const { withDraftPage } = await import( './fill-read.mjs' );
	return withDraftPage( read, async ( page ) => {
		const seen = {};
		const height = page.viewportSize()?.height || 900;
		for ( const [ tier, width ] of Object.entries( WIDTHS ) ) {
			await page.setViewportSize( { width, height } );
			await settleAnimations( page, { floor: 300, cap: 3000 } );
			seen[ tier ] = await page.evaluate( pressArrows, { finders, resolveSrc: resolveFinder.toString() } );
			await settleAnimations( page, { floor: 200, cap: 3000 } );
		}
		return seen;
	} );
}

// Writes `arrowStep` on every slider that declares it, has none saved and whose draft arrows move more than one card at some
// width. `press( read, finders )` is the draft read, replaceable in a test.
export async function sliderStepWrites( { nodes, flat, refOf, declares, read, cache = null, press = pressAtWidths, arrowRowOf = declaredArrowRow, log = () => {} } ) {
	const out = { writes: [], notes: [] };
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		const kit = declares( rec.name, ARROW_STEP ) ? arrowRowOf( rec.name ) : null;
		if ( ! kit || undefined !== node.attributes?.[ ARROW_STEP ] ) {
			continue;
		}
		const finders = rec.targets.filter( ( t ) => t.finder && kit.parts.some( ( part ) => atPart( t.slot, rec.name, part ) ) ).map( ( t ) => t.finder );
		if ( ! finders.length ) {
			continue;
		}
		const readIt = () => press( read, finders );
		const seen = cache ? await cache.run( 'slider step', { inputs: { ...pageInputs( read ), finders, read: 1 }, read: readIt } ) : await readIt();
		const steps = Object.fromEntries( Object.keys( WIDTHS ).map( ( tier ) => [ tier, stepOf( seen?.[ tier ] ) ] ).filter( ( [ , step ] ) => null !== step ) );
		if ( ! Object.values( steps ).some( ( step ) => step > 1 ) ) {
			continue;
		}
		const ref = refOf( node );
		const set = setAttr( node, { attr: ARROW_STEP, value: steps, merge: 'replace' } );
		out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'scroll-distance', attr: ARROW_STEP, before: set.before, after: set.after, widths: Object.keys( steps ).map( ( tier ) => WIDTHS[ tier ] ), how: 'slider step' } );
		log( `slider step: ${ ref } ${ rec.name } moves ${ JSON.stringify( steps ) } cards a press in the draft` );
	}
	return out;
}
