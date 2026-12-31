// The draft's empty shop (Spec 48 FR-48-92): what a product list shows when it comes up empty (a brand's page with no
// product, a filter or a search that matches nothing), written into the `woocommerce/product-collection-no-results` block the
// shop templates hold, with a button to the shop.
//   - the draft's empty state is the first `sc-if` of the shop's draft whose value tests the listing's own list, or a list it
//     is made from, for emptiness (`! <list>.length` or `<list>.length === 0`, alone or inside a condition);
//   - its words are the texts inside it (the first a title when there are two or more, the next the sentence, its button or
//     link the action's words);
//   - its look is what the draft states inline. The box's padding, border and corners, and the title's and the sentence's
//     size, weight, colour (the box's where they state none) and margins are settings; every other declaration, the
//     button's too, goes to the block's setting where one holds it and to its Custom CSS otherwise (lib/written-look.mjs), and what neither takes is named in the notes. A
//     button written inside the sentence is a link in it, with the weight and underline the draft states;
//   - `clears`: the state keys its button sets back, which name the filters it clears;
//   - a draft with no empty state gets the theme's own sentence.
import { madeFrom } from './draft-list.mjs';
import { resolveName, subtree } from './intake-ast.mjs';
import { parseTemplate } from './shop-parts-read.mjs';
import { composedValues } from './composed-read.mjs';
import { fallbackNote, putLook, writtenLook } from './written-look.mjs';
import { logicOf, valuesOf } from './shop-parts-logic.mjs';

const HOLE = /^\s*\{\{\s*([\w$]+)\s*\}\}\s*$/;
export const PLAIN_EMPTY = { title: null, text: 'No products match your filters. Try adjusting or clearing them.', action: 'Back to the shop' };
const ENTITIES = { '&amp;': '&', '&#39;': "'", '&apos;': "'", '&quot;': '"', '&rsquo;': '’', '&nbsp;': ' ' };
const words = ( s ) => String( s ).replace( /&[#a-z0-9]+;/gi, ( e ) => ENTITIES[ e.toLowerCase() ] ?? e ).replace( /\s+/g, ' ' ).trim();

const elements = ( node ) => ( node.children || [] ).filter( ( c ) => c.tag ).flatMap( ( c ) => [ c, ...elements( c ) ] );

const lengthOf = ( n ) => ( 'MemberExpression' === n?.type && ! n.computed && 'length' === n.property.name && 'Identifier' === n.object.type ? n.object : null );
const zero = ( n ) => 'NumericLiteral' === n?.type && 0 === n.value;
// The list an expression tests for emptiness, or null.
const testedEmpty = ( n ) => ( ( 'UnaryExpression' === n.type && '!' === n.operator ) ? lengthOf( n.argument )
	: 'BinaryExpression' === n.type && /^===?$/.test( n.operator ) && zero( n.right ) ? lengthOf( n.left ) : null );

// The texts an element holds directly, in the template's order: [ { tag, text } ]. `mixed`: also the words an element writes
// beside its own child elements (a sentence followed by a button in the same box).
const textsIn = ( node, mixed = false ) => elements( node ).flatMap( ( e ) => {
	const own = mixed || ( e.children || [] ).every( ( c ) => ! c.tag ) ? words( ( e.children || [] ).filter( ( c ) => ! c.tag ).map( ( c ) => c.text ).join( ' ' ) ) : '';
	return own && ! own.includes( '{{' ) ? [ { tag: e.tag, text: own, element: e } ] : [];
} );

// The inline declarations of an element.
const declared = ( e ) => Object.fromEntries( String( e?.attrs?.style || '' ).split( ';' ).map( ( d ) => d.split( /:(.*)/s ).slice( 0, 2 ).map( ( s ) => s.trim() ) ).filter( ( [ k, v ] ) => k && v && ! v.includes( '{{' ) ) );

// A box shorthand or longhand set as { top, right, bottom, left }, or null when the element states neither.
function sides( style, name ) {
	const [ a, b = a, c = a, d = b ] = String( style[ name ] || '' ).split( /\s+/ ).filter( Boolean );
	const out = {};
	[ [ 'top', a ], [ 'right', b ], [ 'bottom', c ], [ 'left', d ] ].forEach( ( [ side, short ] ) => {
		const v = style[ `${ name }-${ side }` ] ?? short;
		undefined !== v && ( out[ side ] = '0' === v ? '0px' : v );
	} );
	return Object.keys( out ).length ? out : null;
}

// The border and corners a box states inline, as a container's settings: one width, style and colour for every side.
function frameOf( s ) {
	const [ , width, style, colour ] = /^([\d.]+px)\s+([a-z]+)\s+(\S.*)$/.exec( s.border || '' ) || [];
	const radius = /^[\d.]+(px|%)$/.exec( s[ 'border-radius' ] || '' )?.[ 0 ];
	return {
		...( width ? { borderWidth: { top: width, right: width, bottom: width, left: width }, borderStyle: style, borderColour: colour } : {} ),
		...( radius ? { borderRadius: { desktop: { topLeft: radius, topRight: radius, bottomRight: radius, bottomLeft: radius } } } : {} ),
	};
}

// The look a link inside the sentence takes from the draft's button: its weight and underline, and the sentence's colour
// where it states none.
function linkLookOf( element ) {
	const s = declared( element );
	const underlined = /underline/.test( s[ 'text-decoration' ] || s[ 'text-decoration-line' ] || '' );
	return { linkColour: s.color || 'currentcolor', linkUnderline: underlined ? 'always' : 'none', ...( s[ 'font-weight' ] ? { linkFontWeight: s[ 'font-weight' ] } : {} ) };
}

// The state keys the action's press sets: the keys of the object its handler gives `setState`.
function clearsOf( L, element ) {
	const press = element && Object.entries( element.attrs || {} ).find( ( [ k ] ) => 'onclick' === k.toLowerCase() )?.[ 1 ];
	const name = HOLE.exec( press || '' )?.[ 1 ];
	return [ ...new Set( ( name ? valuesOf( L, name ) : [] ).flatMap( ( v ) => subtree( L, v ) )
		.filter( ( n ) => 'CallExpression' === n.type && 'setState' === n.callee?.property?.name && 'ObjectExpression' === n.arguments[ 0 ]?.type )
		.flatMap( ( n ) => n.arguments[ 0 ].properties.map( ( x ) => x.key?.name ?? x.key?.value ) ).filter( Boolean ) ) ];
}

// The settings one element's inline look gives its block; `inherited`: the box's colour.
function lookOf( element, inherited ) {
	const s = declared( element );
	const size = /^([\d.]+)px$/.exec( s[ 'font-size' ] || '' )?.[ 1 ];
	const colour = s.color || inherited;
	const margin = sides( s, 'margin' );
	return { ...( size ? { fontSize: { desktop: Number( size ) } } : {} ), ...( s[ 'font-weight' ] ? { fontWeight: s[ 'font-weight' ] } : {} ), ...( colour ? { textColour: colour } : {} ), ...( margin ? { margin: { desktop: margin } } : {} ) };
}

// The settings an element's inline declarations became, as the test of a property a setting already holds.
const heldBy = ( look ) => ( name ) => Boolean( ( look.padding && /^padding(-|$)/.test( name ) ) || ( look.margin && /^margin(-|$)/.test( name ) )
	|| ( look.borderWidth && 'border' === name ) || ( look.borderRadius && 'border-radius' === name )
	|| ( look.fontSize && 'font-size' === name ) || ( look.fontWeight && 'font-weight' === name ) || ( look.textColour && 'color' === name ) );
// What a link inside a sentence takes from the draft's button.
const linkHolds = ( name ) => 'color' === name || 'font-weight' === name || name.startsWith( 'text-decoration' );

// What the settings do not hold of each part's look: { box, title, text, button, link } of { css, left }, or null where that is nothing.
function writtenOf( parts ) {
	const out = Object.entries( parts ).filter( ( [ , [ element ] ] ) => element ).map( ( [ part, [ element, taken ] ] ) => [ part, writtenLook( element, taken ) ] )
		.filter( ( [ , w ] ) => w.css || w.left.length );
	return out.length ? Object.fromEntries( out ) : null;
}

// { title, text, action, inline, clears, look: { box, title, text, link, written } } of the empty state the shop's draft (`source`) shows for its listing's
// list (`list`, the listing loop's `{{ name }}`), or null.
export function emptyStateOf( { source, list } ) {
	const L = source && list ? logicOf( source ) : null;
	if ( ! L ) {
		return null;
	}
	const { made } = madeFrom( L, list );
	for ( const sc of elements( parseTemplate( source ) ).filter( ( e ) => 'sc-if' === e.tag ) ) {
		const name = HOLE.exec( sc.attrs.value || '' )?.[ 1 ];
		const empty = name && valuesOf( L, name ).some( ( v ) => subtree( L, v ).some( ( n ) => {
			const tested = testedEmpty( n );
			return Boolean( tested ) && made.has( resolveName( L, tested )?.decl );
		} ) );
		if ( ! empty ) {
			continue;
		}
		let texts = textsIn( sc );
		if ( texts.every( ( t ) => [ 'button', 'a' ].includes( t.tag ) ) ) {
			texts = textsIn( sc, true );
		}
		const action = texts.find( ( t ) => [ 'button', 'a' ].includes( t.tag ) );
		const rest = texts.filter( ( t ) => t !== action );
		if ( rest.length ) {
			const title = rest.length > 1 ? rest[ 0 ] : null;
			const text = rest[ title ? 1 : 0 ];
			const boxElement = elements( sc )[ 0 ];
			const box = declared( boxElement );
			const padding = sides( box, 'padding' );
			const inline = Boolean( action && elements( text.element ).includes( action.element ) );
			const look = { box: { ...( padding ? { padding: { desktop: padding } } : {} ), ...frameOf( box ) }, ...( inline ? { link: linkLookOf( action.element ) } : {} ), title: title ? lookOf( title.element, box.color ) : {}, text: lookOf( text.element, box.color ) };
			const written = writtenOf( {
				box: [ boxElement, heldBy( look.box ) ],
				// A sentence written straight into the box is the box's own element: its look is written once, on the box.
				title: [ title?.element === boxElement ? null : title?.element, heldBy( look.title ) ],
				text: [ text.element === boxElement ? null : text.element, heldBy( look.text ) ],
				[ inline ? 'link' : 'button' ]: [ action?.element, inline ? linkHolds : undefined ],
			} );
			const state = { title: title?.text || null, text: text.text, action: action?.text || PLAIN_EMPTY.action, inline, clears: clearsOf( L, action?.element ),
				look: { ...look, ...( written ? { written } : {} ) } };
			// The draft elements each composed block stands for, and the text element its block is, for what is read off the opened view.
			return Object.defineProperty( state, 'drawn', { value: {
				box: { element: boxElement, taken: heldBy( look.box ) },
				title: { element: title?.element === boxElement ? null : title?.element, taken: heldBy( look.title ), kind: 'h2' },
				text: { element: text.element === boxElement ? null : text.element, taken: heldBy( look.text ), kind: 'p' },
				[ inline ? 'link' : 'button' ]: { element: action?.element, taken: inline ? linkHolds : undefined },
			} } );
		}
	}
	return null;
}

const readOnce = new WeakMap();
// Each part's look with what the opened view showed for it (lib/composed-read.mjs), read once for a state: { written, notes }.
function writtenRead( state, ctx ) {
	const drawn = ctx && state?.drawn;
	if ( ! drawn ) {
		return { written: state?.look?.written, notes: [] };
	}
	if ( ! readOnce.has( state ) ) {
		const { values, hovers, notes } = composedValues( ctx, Object.values( drawn ) );
		const written = { ...state.look.written };
		for ( const [ part, { element, taken } ] of Object.entries( drawn ) ) {
			( values.has( element ) || hovers.has( element ) ) && ( written[ part ] = writtenLook( element, taken, values.get( element ), hovers.get( element ) ) );
		}
		readOnce.set( state, { written, notes } );
	}
	return readOnce.get( state );
}

const NO_RESULTS = 'woocommerce/product-collection-no-results';
const centre = { desktop: 'center' };

// Gives the empty state's `part` block the draft's look that its builder has not already set as a setting (with `ctx`,
// written-look.mjs::lookContext, each declaration as a setting where the block has one), and returns the block.
export function writeEmptyLook( node, state, part, ctx = null ) {
	return putLook( node, writtenRead( state, ctx ).written?.[ part ], { ctx, label: 'Empty list message', why: 'empty list' } );
}

// What the empty state's look states and the blocks are not given, one line per part. A link in a sentence is not given any
// of its button's declarations beyond its colour, weight and underline.
export function emptyLookLeft( state, ctx = null ) {
	const read = writtenRead( state, ctx );
	const written = Object.entries( read.written || {} );
	const fallback = written.some( ( [ , w ] ) => w.css ) && fallbackNote( ctx );
	return [ ...( fallback ? [ `the empty list's look: ${ fallback }` ] : [] ), ...read.notes, ...written.flatMap( ( [ part, w ] ) => {
		const left = [ ...w.left, ...( 'link' === part && w.css ? [ `${ w.css } (a link in a sentence takes its colour, weight and underline)` ] : [] ) ];
		return left.length ? [ `the empty list's ${ part } is not given ${ left.join( ', ' ) }` ] : [];
	} ) ];
}

// Writes the empty state into the `woocommerce/product-collection-no-results` block of each product collection of `tree` that
// lists the page's own query. `state`: emptyStateOf's answer (null: the theme's own sentence); `address`: the shop's. Mutates
// `tree`. `ctx`: written-look.mjs::lookContext. Returns how many blocks changed.
export function fillShopEmpty( tree, state, address, ctx = null ) {
	const { title, text, action, look = {} } = state || PLAIN_EMPTY;
	const inner = [
		...( title ? [ writeEmptyLook( { name: 'sgs/heading', attributes: { content: title, level: 'h2', textAlign: centre, ...look.title } }, state, 'title', ctx ) ] : [] ),
		writeEmptyLook( { name: 'sgs/text', attributes: { text, textAlign: centre, ...look.text } }, state, 'text', ctx ),
		writeEmptyLook( { name: 'sgs/button', attributes: { label: action, url: address } }, state, 'button', ctx ),
	];
	const box = writeEmptyLook( { name: 'sgs/container', attributes: { tagName: 'div', layout: 'flex', flexDirection: 'column', alignItems: centre, ...look.box }, innerBlocks: inner }, state, 'box', ctx );
	let changed = 0;
	const walk = ( nodes ) => nodes.forEach( ( n ) => {
		if ( 'woocommerce/product-collection' !== n.name || ! n.attributes?.query?.inherit ) {
			walk( n.innerBlocks || [] );
			return;
		}
		for ( const none of ( n.innerBlocks || [] ).filter( ( c ) => NO_RESULTS === c.name ) ) {
			const next = [ structuredClone( box ) ];
			if ( JSON.stringify( none.innerBlocks ) !== JSON.stringify( next ) ) {
				none.innerBlocks = next;
				changed++;
			}
		}
	} );
	walk( tree );
	return changed;
}
