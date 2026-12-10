// Candidate ledger rows for a register item (tools/register-candidates.mjs): the rows whose draft and clone values are the values the
// item's own measurement names. A script suggests; whoever builds the register map judges (the map is a reviewed file).
// An item is { draft, clone, widths?, text? }: the measured draft and clone text of the recheck, its widths, and any other words
// that name the surface or the property. Pure functions.
import { entriesOf } from './ledger-compare.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

const NUM = /-?\d+(?:\.\d+)?/g;
export const numbersIn = ( text ) => ( String( text ?? '' ).match( NUM ) ?? [] ).map( Number );
const squash = ( s ) => String( s ?? '' ).toLowerCase().replace( /\s+/g, '' );

// The words in an item's text that point at a ledger property.
export const PROPERTY_WORDS = {
	'font-size': /\b\d+(?:\.\d+)?px\b|size/i,
	'font-weight': /weight|bold|\b[1-9]00\b/i,
	'font-family': /playfair|outfit|mono|serif|font|family/i,
	'letter-spacing': /track|spaced|letter/i,
	'text-transform': /upper|caps|sentence|case/i,
	color: /colou?r|rgb|invisible/i,
	'background-color': /background|fill|rgb|pale|dark|white|black/i,
	'row-gap': /gap|apart|between|rows/i,
	'column-gap': /gap|apart|between|columns/i,
	gap: /gap|apart|between/i,
	w: /wide|width|\d+ ?x ?\d+/i,
	h: /tall|high|height|\d+ ?x ?\d+/i,
	x: /\bx\s?\d+|left|right|wide|inset/i,
	y: /\by\s?\d+|above|below|under|apart|gap/i,
	element: /missing|no |none|not shown|renders nothing|absent/i,
	text: /says|words|text|label|shown|reads/i,
};

const SURFACE_WORDS = ( surface ) => surface.replace( /^(?:template-|mega-menu-|flow-|form-submit-|drawer-)/, ( m ) => m ).split( /[-_]/ ).filter( ( w ) => w.length > 3 );

// Scores one ledger entry (lib/ledger-compare.mjs::entriesOf) against one item; higher is a closer match.
export function scoreEntry( e, item ) {
	const dText = String( item.draft ?? '' );
	const cText = String( item.clone ?? '' );
	const all = `${ dText } ${ cText } ${ item.text ?? '' }`;
	let score = 0;
	const dn = numbersIn( e.draft )[ 0 ];
	const ln = numbersIn( e.live )[ 0 ];
	const isNum = ( v ) => /^\s*-?\d+(?:\.\d+)?(?:px)?\s*$/.test( String( v ?? '' ) );
	const near = ( n, nums ) => nums.some( ( x ) => Math.abs( x - n ) <= PX_TOL );
	const sideScore = ( v, n, text ) => {
		if ( isNum( v ) ) {
			return near( n, numbersIn( text ) ) ? 2 : 0;
		}
		const s = squash( v );
		return s.length >= 3 && squash( text ).includes( s ) ? 2 : 0;
	};
	score += sideScore( e.draft, dn, dText ) + sideScore( e.live, ln, cText );
	if ( PROPERTY_WORDS[ e.property ]?.test( all ) ) {
		score += 1;
	}
	if ( item.widths?.length && item.widths.includes( e.width ) ) {
		score += 1;
	}
	if ( SURFACE_WORDS( e.surface ).some( ( w ) => all.toLowerCase().includes( w ) ) ) {
		score += 1;
	}
	return score;
}

// The best `top` entries of every surface's ledger for an item: [ { entry, score } ], widths of one row merged.
export function candidatesFor( ledgers, item, { top = 6, min = 3 } = {} ) {
	const scored = [];
	for ( const [ surface, ledger ] of Object.entries( ledgers ) ) {
		for ( const e of entriesOf( surface, ledger, { includeEqual: false } ).values() ) {
			const score = scoreEntry( e, item );
			if ( score >= min ) {
				scored.push( { entry: e, score } );
			}
		}
	}
	scored.sort( ( a, b ) => b.score - a.score );
	// One candidate per row (surface, draftKey, part, property, state, pseudo), its widths listed.
	const seen = new Map();
	for ( const s of scored ) {
		const k = `${ s.entry.surface }|${ s.entry.draftKey ?? s.entry.ref }|${ s.entry.part }|${ s.entry.property }|${ s.entry.state }|${ s.entry.pseudo }`;
		if ( seen.has( k ) ) {
			seen.get( k ).widths.push( s.entry.width );
		} else {
			seen.set( k, { ...s, widths: [ s.entry.width ] } );
		}
	}
	return [ ...seen.values() ].slice( 0, top );
}
