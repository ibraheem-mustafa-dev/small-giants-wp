// The draft side of a block in Apply's last pass (apply-space.mjs): the element it is paired with and every other draft element Fill
// read a part of it from (the part-look report's `located`, the origin file's `slots`), and in a form's errors view the error line
// the draft draws after the field. A part two blocks could claim stays with the nearer pair.
import fs from 'node:fs';
import path from 'node:path';

// [ { block, sel, tpl } ] one surface's part readings at one width: the clone selector of a part of a block and the draft element it
// was read from.
export function partReadings( { build, surface, width } ) {
	const dir = build ? path.join( build, 'qa', 'fill', surface.name ) : '';
	const report = dir && fs.existsSync( dir ) ? fs.readdirSync( dir ).sort().reverse().map( ( run ) => path.join( dir, run, 'part-look', 'report.json' ) ).find( ( f ) => fs.existsSync( f ) ) : undefined;
	const surfaces = report ? Object.values( JSON.parse( fs.readFileSync( report, 'utf8' ) ).surfaces ?? {} ) : [];
	return surfaces.filter( ( s ) => String( s.postId ) === String( surface.postId ) ).flatMap( ( s ) => Object.entries( s.located ?? {} ).flatMap( ( [ part, at ] ) => {
		const sel = s.liveSelectors?.[ part ];
		return sel ? ( at[ width ] ?? [] ).filter( ( x ) => x.at ).map( ( x ) => ( { block: s.block, sel, tpl: x.at } ) ) : [];
	} ) );
}

// Each root with the parts it may draw: the page's part readings of its own block, and the slots the origin file holds for it.
export const withParts = ( roots, { surface, readings = [] } ) => roots.map( ( r ) => ( { ...r, parts: [ ...readings.filter( ( x ) => x.block === r.block ), ...Object.entries( surface.origin?.[ r.key ]?.slots ?? {} ).map( ( [ sel, tpl ] ) => ( { sel, tpl } ) ) ] } ) );

// Whether the element at template path `tpl` (`Root>Card@3#0/1#0`) is a part of some other card, row or slide than the block at `own`:
// the two paths part at repeats of one template element, or `tpl` goes on into a component (`@`) that does not hold `own`. In the page.
export const otherCopy = ( own, tpl ) => {
	const [ a, b ] = [ own, tpl ].map( ( t ) => String( t ?? '' ).split( /[>/]/ ) );
	const i = a.findIndex( ( step, n ) => step !== b[ n ] );
	return i >= 0 && undefined !== b[ i ] && ( a[ i ].split( '#' )[ 0 ] === b[ i ].split( '#' )[ 0 ] || b.slice( i ).some( ( step ) => step.includes( '@' ) ) );
};

// In the page. `drawn`: on the clone, the draft elements of the parts this block draws itself, never a block inside it. `beside`: on
// the draft, which of them stand outside the block's own element and are neither another copy's (Fill reads a block once per copy, and
// every block of one type shares those readings) nor another block's, and the error line after it. `own`: the template path of the block's own element.
export const sideKit = ( copied ) => {
	const after = ( a, b ) => !! ( a.compareDocumentPosition( b ) & Node.DOCUMENT_POSITION_FOLLOWING );
	const apart = ( a, b ) => {
		const [ p, q ] = [ a, b ].map( ( e ) => e.getBoundingClientRect() );
		return Math.hypot( p.x + p.width / 2 - q.x - q.width / 2, p.y + p.height / 2 - q.y - q.height / 2 );
	};
	return {
		drawn: ( root, parts, theirs ) => [ ...new Set( parts.filter( ( { sel } ) => {
			let found = [];
			try {
				found = [ ...root.querySelectorAll( sel ) ];
			} catch {}
			return found.some( ( e ) => {
				for ( let x = e; x && x !== root; x = x.parentElement ) {
					if ( theirs.has( x ) ) {
						return false;
					}
				}
				return true;
			} );
		} ).map( ( p ) => p.tpl ) ) ],
		beside: ( { root, own, also, theirs, rivals } ) => {
			// An element holding another measured block is that block's frame, not a part. One standing inside another block's draft element is
			// still this block's part: Fill read it as this block's (the draft puts a search box in the banner the clone's list draws it under).
			const others = ( e ) => [ ...theirs ].some( ( o ) => e.contains( o ) );
			const free = ( e ) => e && ! root.contains( e ) && ! e.contains( root ) && ! others( e );
			const parts = also.map( ( { tpl, e } ) => ( free( e ) && ! copied( own, tpl ) && ! rivals( tpl ).some( ( o ) => o !== root && apart( o, e ) < apart( root, e ) ) ? e : null ) ).filter( Boolean );
			// Only a block that asks for something owns an error line.
			const asks = root.matches( 'input,select,textarea' ) || !! root.querySelector( 'input,select,textarea,button' );
			const line = asks && [ ...document.querySelectorAll( '[data-sgs-error-line]' ) ].find( ( l ) => free( l ) && after( root, l ) && ! [ ...theirs ].some( ( o ) => ! root.contains( o ) && ! o.contains( l ) && after( root, o ) && after( o, l ) ) );
			const all = [ ...new Set( line ? [ ...parts, line ] : parts ) ];
			return all.filter( ( e ) => ! all.some( ( o ) => o !== e && o.contains( e ) ) );
		},
	};
};
