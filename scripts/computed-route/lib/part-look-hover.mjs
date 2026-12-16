// The hovered look of located draft parts (the part-look reader's hover read, Spec 48 FR-48-81 and FR-48-87). A located element is a
// target of the main state reader (lib/fill-state-read.mjs::readStates) as every other block's element is: the reader reads the
// `:hover` rules the draft's code declares for it (the draft runtime builds them from each element's `style-hover`), on the element
// itself or on an ancestor that holds the pointer, and the render confirms them. Each instance gains `hover` (the HOVER_PROPS values
// the part shows hovered: the rendered value of what a hover rule changes, the resting value of the rest) and its resting
// `styles.transform` (a preset's hover lift is compared with it). An element the page does not hold keeps no `hover`, which the
// preset matcher treats as unread. No pointer is put anywhere.
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { declaredValues, openDevtools } from '../../parity/lib/devtools.mjs';
import { HOVER_PROPS } from './fill-builtin-button.mjs';
import { hoverRowsOf } from './fill-part-look.mjs';
import { readStates } from './fill-state-read.mjs';

// The CSS selector of an instance's key (lib/fill-part-look-page.mjs::findPartsInPage's pathOf: `tag:childIndex` from the body down).
export function selectorOfKey( key ) {
	const steps = String( key ).split( '>' ).map( ( s ) => /^([a-z][a-z0-9-]*):(\d+)$/.exec( s ) );
	return steps.length && steps.every( Boolean ) ? `body > ${ steps.map( ( [ , tag, i ] ) => `${ tag }:nth-child(${ Number( i ) + 1 })` ).join( ' > ' ) }` : null;
}

const restOf = ( [ selector, props ] ) => {
	const el = document.querySelector( selector );
	if ( ! el ) {
		return null;
	}
	const style = getComputedStyle( el );
	return Object.fromEntries( props.map( ( p ) => [ p, style.getPropertyValue( p ) ] ) );
};

// A look the state reader read under the hover state alone, on the element itself (a pseudo-element's or a combined state's is not an instance's hover).
const isHover = ( look ) => ! look.pseudo && 1 === look.states.length && 'hover' === look.states[ 0 ];

// Gives every located instance of `parts` in `found` ({ part: [ instance ] }, changed in place) its hovered look, read by the main state
// reader on `page` against `rows` (the state vocabulary: lib/db.mjs::statesVocabulary(db).rows).
export async function readHover( { page, found, parts, rows, log = () => {} } ) {
	const jobs = [];
	for ( const part of parts ) {
		( found[ part ] || [] ).forEach( ( instance, i ) => {
			const selector = selectorOfKey( instance.key );
			selector && jobs.push( { id: `${ part }#${ i }`, finder: selector, instance } );
		} );
	}
	if ( ! jobs.length || ! rows?.length ) {
		return;
	}
	const resolveSrc = resolveFinder.toString();
	const cdp = await openDevtools( page );
	try {
		const rest = {};
		const present = [];
		for ( const job of jobs ) {
			rest[ job.id ] = await declaredValues( cdp, job.finder, resolveSrc, null, { tokens: true } ).catch( () => null );
			null !== rest[ job.id ] && present.push( job );
		}
		const read = await readStates( { page, cdp, jobs: present, rows, rest, resolveSrc, log, draftTokens: true } );
		for ( const job of present ) {
			const resting = await page.evaluate( restOf, [ job.finder, [ ...new Set( [ ...HOVER_PROPS, 'transform' ] ) ] ] );
			if ( ! resting ) {
				continue;
			}
			const rendered = Object.assign( {}, ...( read.looks[ job.id ] || [] ).filter( isHover ).map( ( l ) => l.rendered || {} ) );
			job.instance.styles = { ...job.instance.styles, transform: resting.transform };
			job.instance.hover = Object.fromEntries( HOVER_PROPS.map( ( p ) => [ p, rendered[ p ] ?? resting[ p ] ] ) );
		}
		read.unreached.length && log( `hover of ${ [ ...new Set( read.unreached.map( ( u ) => u.id ) ) ].length } located elements has rules the page cannot enter: ${ read.unreached.slice( 0, 3 ).map( ( u ) => u.why ).join( '; ' ) }` );
	} catch ( e ) {
		log( `hover of ${ parts.join( ', ' ) } not read: ${ e.message.split( '\n' )[ 0 ] }` );
	} finally {
		await cdp.detach().catch( () => {} );
	}
}

// The parts the page read gives a hovered look: each declared built-in button's, and every other part a hover-state setting of the block
// paints (hoverRowsOf), whose hovered values buildLook writes.
export const hoverPartsOf = ( rows, builtin = [] ) => [ ...new Set( [ ...builtin.map( ( b ) => b.part ), ...hoverRowsOf( rows ).map( ( r ) => r.css_element ) ] ) ];
