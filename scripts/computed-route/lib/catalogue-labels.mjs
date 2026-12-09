// The name a choice shows shoppers (Spec 48 FR-48-92), read from what the draft shows for it, never made up from its state
// key while the draft names it:
//   - the code's own label for the choice (lib/catalogue-facets.mjs::groupLabel, asked of the one draft whose basket line reads
//     the choice: an element of an array literal naming the state key with a `label`, `title`, `name` or `heading`);
//   - else the heading the same draft's template shows for the loop drawing the choice's options (loopHeading), less the step
//     number a choice flow's question loses too (data/skeleton-decisions.json rules.choiceFlow.stepNumber: "3 · Flavours").
// A choice named neither way keeps the name its key gives, and the reader says so in a note.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { decodeEntities } from './intake-ast.mjs';
import { groupLabel } from './catalogue-facets.mjs';
import { parseTemplate } from './shop-parts-read.mjs';

const CONTROLS = new Set( [ 'button', 'a', 'select', 'option', 'textarea' ] );
const MAX_LENGTH = 40;
const STEP_NUMBER = new RegExp( JSON.parse( fs.readFileSync( fileURLToPath( new URL( '../data/skeleton-decisions.json', import.meta.url ) ), 'utf8' ) ).rules.choiceFlow.stepNumber.patterns[ 0 ] );

const below = ( n ) => ( n.children || [] ).flatMap( ( c ) => [ c, ...below( c ) ] );
const isLoop = ( n ) => 'sc-for' === n.tag;

// A source's template tree, parsed once, or null for a script with no template.
const TREES = new WeakMap();
export function templateOf( src ) {
	if ( ! src?.text || ! src.draft?.cut ) {
		return null;
	}
	TREES.has( src ) || TREES.set( src, parseTemplate( src.text ) );
	return TREES.get( src );
}

// The loops of a source's template that draw the list kept under `binding` (`<sc-for list="{{ flavs }}">`).
export const loopsOf = ( src, binding ) => ( binding && templateOf( src ) ? below( templateOf( src ) ) : [] ).filter( ( n ) => isLoop( n ) && String( n.attrs.list ?? '' ).replace( /^\{\{\s*|\s*\}\}$/g, '' ) === binding );

// Where the loop drawing `binding` stands in its source's template, counted in document order from the top (the order the shopper
// meets the pickers in): { file, at }, or null when no loop draws it.
export function loopPlace( src, binding ) {
	const loop = loopsOf( src, binding )[ 0 ];
	return loop ? { file: src.file, at: below( templateOf( src ) ).indexOf( loop ) } : null;
}

// The choices in the order the draft's page shows their pickers: a stable sort by `place` when every choice has one and all stand in
// one file (places of two files cannot be compared), else the order given.
export function inPickerOrder( choices ) {
	const places = choices.map( ( c ) => c.place );
	if ( places.length < 2 || ! places.every( Boolean ) || new Set( places.map( ( p ) => p.file ) ).size > 1 ) {
		return choices;
	}
	return choices.map( ( c, i ) => [ c, i ] ).sort( ( a, b ) => a[ 0 ].place.at - b[ 0 ].place.at || a[ 1 ] - b[ 1 ] ).map( ( [ c ] ) => c );
}

// The first plain text (no binding) of a node outside its controls, or ''.
function firstText( n ) {
	if ( ! n.tag ) {
		const w = decodeEntities( n.text ).replace( /\s+/g, ' ' ).trim();
		return /\p{L}/u.test( w ) && ! w.includes( '{{' ) ? w : '';
	}
	return CONTROLS.has( n.tag ) ? '' : n.children.map( firstText ).find( Boolean ) || '';
}

// The heading above the loop drawing `binding`: going up from the loop, the first plain text of the nearest earlier sibling
// holding one, while the element left holds no other loop (words above two pickers name neither) and no earlier sibling holds
// one (another picker's). Null when none, or when it is longer than a name.
export function loopHeading( src, binding ) {
	for ( let at = loopsOf( src, binding )[ 0 ]; at?.parent; at = at.parent ) {
		if ( ! isLoop( at ) && 1 < below( at ).filter( isLoop ).length ) {
			return null;
		}
		for ( const sib of at.parent.children.slice( 0, at.parent.children.indexOf( at ) ).reverse() ) {
			if ( isLoop( sib ) || below( sib ).some( isLoop ) ) {
				return null;
			}
			const text = firstText( sib );
			if ( text ) {
				const name = text.replace( STEP_NUMBER, '' );
				return name && name.length <= MAX_LENGTH ? name.charAt( 0 ).toUpperCase() + name.slice( 1 ) : null;
			}
		}
	}
	return null;
}

// The name the draft gives a choice read in `src`, its options kept under `binding`, or null.
export const choiceLabel = ( src, { key, binding } ) => groupLabel( { sources: [ src ] }, key ) || loopHeading( src, binding );
