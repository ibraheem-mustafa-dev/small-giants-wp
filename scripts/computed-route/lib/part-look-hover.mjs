// The hovered look of located draft parts (the part-look reader's hover read, Spec 48 FR-48-81 and FR-48-87). A located element is a
// target of the main state reader (lib/fill-state-read.mjs::readStates) as every other block's element is: the reader reads the
// `:hover` rules the draft's code declares for it (the draft runtime builds them from each element's `style-hover`), on the element
// itself or on an ancestor that holds the pointer, and the render confirms them. Each instance gains `hover` (the HOVER_PROPS values
// the part shows hovered: the rendered value of what a hover rule changes, the resting value of the rest) and its resting
// `styles.transform` (a preset's hover lift is compared with it). An element the page does not hold keeps no `hover`, which the
// preset matcher treats as unread. No pointer is put anywhere.
// Every located instance also gains `hovered`, { changed, styles, transition }: the HOVER_LOOKS its own hover changes, its styles with those values
// over them and its resting transition, so a hover look no setting holds is written too (lib/part-look-hover-css.mjs). An instance whose look
// changes only through an element round it gains none: that hover is not the part's own. One whose draft states a pressed look (`:active`) also
// gains `pressed`, in the same form: what the press changes from rest, and what it puts back that the hover had changed.
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { declaredValues, openDevtools } from '../../parity/lib/devtools.mjs';
import { HOVER_PROPS } from './fill-builtin-button.mjs';
import { hoverRowsOf, liftRowsOf } from './fill-part-look.mjs';
import { readStates } from './fill-state-read.mjs';
import { LIST_PROPS } from './fill-timing.mjs';
import { instancePaint } from './fill-motion-painters.mjs';

// The CSS selector of an instance's key (lib/fill-part-look-page.mjs::findPartsInPage's pathOf: `tag:childIndex` from the body down).
export function selectorOfKey( key ) {
	const steps = String( key ).split( '>' ).map( ( s ) => /^([a-z][a-z0-9-]*):(\d+)$/.exec( s ) );
	return steps.length && steps.every( Boolean ) ? `body > ${ steps.map( ( [ , tag, i ] ) => `${ tag }:nth-child(${ Number( i ) + 1 })` ).join( ' > ' ) }` : null;
}

// The computed properties a hover changes, by the look each belongs to.
const CHANGES = { 'background-color': 'background-color', color: 'color', 'border-top-color': 'border-color', 'box-shadow': 'box-shadow', 'text-decoration-line': 'text-decoration', opacity: 'opacity', transform: 'transform' };
export const HOVER_LOOKS = Object.values( CHANGES );

// In page: how each element can be hovered. 'own': a hover rule of the page names it as the element under the pointer; 'round': a hover rule
// paints it through an element round it; 'control': no rule, but a control, which the draft's script may paint; 'none': nothing hovers it.
export const hoverReach = ( selectors ) => {
	const rules = [];
	const split = ( text ) => {
		const out = [ '' ];
		let depth = 0;
		for ( const c of text ) {
			depth += '(['.includes( c ) ? 1 : ')]'.includes( c ) ? -1 : 0;
			',' === c && 0 === depth ? out.push( '' ) : ( out[ out.length - 1 ] += c );
		}
		return out.map( ( s ) => s.trim() );
	};
	const walk = ( list ) => [ ...list ].forEach( ( r ) => {
		r.selectorText?.includes( ':hover' ) && rules.push( ...split( r.selectorText ).filter( ( s ) => s.includes( ':hover' ) ) );
		r.cssRules && walk( r.cssRules );
	} );
	[ ...document.styleSheets ].forEach( ( sheet ) => {
		try {
			walk( sheet.cssRules );
		} catch {
			// a stylesheet of another site shows no rules
		}
	} );
	const matches = ( el, sel ) => {
		try {
			return el.matches( sel.replace( /:hover/g, ':is(*)' ) );
		} catch {
			return false;
		}
	};
	const last = ( sel ) => sel.replace( /\([^()]*\)/g, ( m ) => m.replace( /[\s>+~]/g, '_' ) ).split( /[\s>+~]+/ ).pop();
	return selectors.map( ( selector ) => {
		const el = document.querySelector( selector );
		const hits = el ? rules.filter( ( r ) => matches( el, r ) ) : [];
		return hits.some( ( r ) => last( r ).includes( ':hover' ) ) ? 'own' : hits.length ? 'round' : el?.matches( 'a, button, input, select, textarea, summary, label, [role="button"], [tabindex]' ) ? 'control' : 'none';
	} );
};

const restOf = ( [ selector, props ] ) => {
	const el = document.querySelector( selector );
	if ( ! el ) {
		return null;
	}
	const style = getComputedStyle( el );
	return Object.fromEntries( props.map( ( p ) => [ p, style.getPropertyValue( p ) ] ) );
};

// A look the state reader read under the hover state alone, on the element itself (a pseudo-element's or a combined state's is not an instance's hover).
const isState = ( state ) => ( look ) => ! look.pseudo && 1 === look.states.length && state === look.states[ 0 ];
const isHover = isState( 'hover' );
const isPress = isState( 'active' );

// Gives every located instance in `found` ({ part: [ instance ] }, changed in place) its own hover (`hovered`), and those of `parts` the whole
// hovered look (`hover`), read by the main state reader on `page` against `rows` (the state vocabulary: lib/db.mjs::statesVocabulary(db).rows).
export async function readHover( { page, found, parts = [], rows, log = () => {} } ) {
	const all = [];
	for ( const [ part, list ] of Object.entries( found ) ) {
		list.forEach( ( instance, i ) => {
			const selector = selectorOfKey( instance.key );
			selector && all.push( { id: `${ part }#${ i }`, finder: selector, instance, whole: parts.includes( part ) } );
		} );
	}
	if ( ! all.length || ! rows?.length ) {
		return;
	}
	const reach = await page.evaluate( hoverReach, all.map( ( j ) => j.finder ) );
	all.forEach( ( job, i ) => {
		job.reach = reach[ i ];
		'none' === job.reach && ( job.instance.hovered = { changed: [], styles: job.instance.styles, transition: null } );
	} );
	const jobs = all.filter( ( j ) => j.whole || [ 'own', 'control' ].includes( j.reach ) );
	if ( ! jobs.length ) {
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
			const resting = await page.evaluate( restOf, [ job.finder, [ ...new Set( [ ...HOVER_PROPS, ...Object.keys( CHANGES ), 'transition', 'transition-property', ...LIST_PROPS ] ) ] ] );
			if ( ! resting ) {
				continue;
			}
			const rendered = Object.assign( {}, ...( read.looks[ job.id ] || [] ).filter( isHover ).map( ( l ) => l.rendered || {} ) );
			if ( 'round' !== job.reach ) {
				const moved = Object.keys( CHANGES ).filter( ( p ) => undefined !== rendered[ p ] && rendered[ p ] !== resting[ p ] );
				const pointed = { ...resting, ...rendered };
				const presses = ( read.looks[ job.id ] || [] ).filter( isPress );
				const down = Object.assign( {}, ...presses.map( ( l ) => l.rendered || {} ) );
				const stated = new Set( presses.flatMap( ( l ) => Object.keys( l.declared || {} ) ) );
				const pushed = Object.keys( CHANGES ).filter( ( p ) => undefined !== down[ p ] && ( down[ p ] !== resting[ p ] || ( stated.has( p ) && down[ p ] !== pointed[ p ] ) ) );
				pushed.length && ( job.instance.pressed = { changed: pushed.map( ( p ) => CHANGES[ p ] ), styles: { ...job.instance.styles, ...Object.fromEntries( pushed.map( ( p ) => [ p, down[ p ] ] ) ) } } );
				job.instance.hovered = { changed: moved.map( ( p ) => CHANGES[ p ] ), styles: { ...job.instance.styles, ...Object.fromEntries( moved.map( ( p ) => [ p, rendered[ p ] ] ) ) }, transition: /[1-9]/.test( String( resting.transition ).replace( /cubic-bezier\([^)]*\)/g, '' ) ) ? resting.transition : null };
			}
			job.instance.paint = instancePaint( { declared: rest[ job.id ], rendered: resting, looks: read.looks[ job.id ] } );
			if ( job.whole ) {
				job.instance.styles = { ...job.instance.styles, transform: resting.transform };
				job.instance.hover = Object.fromEntries( HOVER_PROPS.map( ( p ) => [ p, rendered[ p ] ?? resting[ p ] ] ) );
			}
		}
		read.unreached.length && log( `hover of ${ [ ...new Set( read.unreached.map( ( u ) => u.id ) ) ].length } located elements has rules the page cannot enter: ${ read.unreached.slice( 0, 3 ).map( ( u ) => u.why ).join( '; ' ) }` );
	} catch ( e ) {
		log( `hover of ${ [ ...new Set( jobs.map( ( j ) => j.id.split( '#' )[ 0 ] ) ) ].join( ', ' ) } not read: ${ e.message.split( '\n' )[ 0 ] }` );
	} finally {
		await cdp.detach().catch( () => {} );
	}
}

// The hovered parts with the chosen look of each (a locator's `checkedFrom`), so a chosen control the draft holds still under the
// pointer is read so (lib/part-look-hover-css.mjs states that stillness where the wider rule would move it).
export const withChosen = ( parts, locators = {} ) => [ ...new Set( [ ...parts, ...parts.map( ( p ) => locators[ p ]?.checkedFrom ).filter( Boolean ) ] ) ];

// The parts the page read gives a whole hovered look: each declared built-in button's, and every other part a hover-state setting of the block
// paints (hoverRowsOf), whose hovered values buildLook writes.
export const hoverPartsOf = ( rows, builtin = [] ) => [ ...new Set( [ ...builtin.map( ( b ) => b.part ), ...[ ...hoverRowsOf( rows ), ...liftRowsOf( rows, builtin ) ].map( ( r ) => r.css_element ) ] ) ];
