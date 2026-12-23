// The words a shop draft shows when its product list comes up empty, and placing them on the built shop template (Spec 48
// FR-48-92): a brand page with no product says so, with a way back to the shop.
//   - the draft's empty state is the `sc-if` bound to a value that is `! <list>.length`, `<list>` being the product list
//     the template loops over and the code filters by the record's brand; its words are the texts inside it (the first a
//     title, the next the sentence, its button or link the action's words);
//   - its look is the part the draft states inline: the box's padding, and the title's and the sentence's size, weight,
//     colour (the box's where they state none) and margins (the button keeps the site's own button look);
//   - placed: a `woocommerce/product-collection-no-results` block in each product collection of the template that has none,
//     holding those words centred and a button to the shop. A draft with no empty state gets the theme's own sentence.
import { catalogueSources } from './catalogue-source.mjs';
import { isFn, resolveName, subtree } from './intake-ast.mjs';
import { parseTemplate } from './shop-parts-read.mjs';
import { valuesOf } from './shop-parts-logic.mjs';

const HOLE = /^\s*\{\{\s*([\w$]+)\s*\}\}\s*$/;
export const PLAIN_EMPTY = { title: null, text: 'No products match your filters. Try adjusting or clearing them.', action: 'Back to the shop' };
const ENTITIES = { '&amp;': '&', '&#39;': "'", '&apos;': "'", '&quot;': '"', '&rsquo;': '’', '&nbsp;': ' ' };
const words = ( s ) => String( s ).replace( /&[#a-z0-9]+;/gi, ( e ) => ENTITIES[ e.toLowerCase() ] ?? e ).replace( /\s+/g, ' ' ).trim();

const elements = ( node ) => ( node.children || [] ).filter( ( c ) => c.tag ).flatMap( ( c ) => [ c, ...elements( c ) ] );

// Whether the list a name holds is filtered by each record's brand.
function brandFiltered( idx, at ) {
	const init = resolveName( idx, at )?.init;
	return Boolean( init ) && subtree( idx, init ).some( ( n ) => 'CallExpression' === n.type && 'filter' === n.callee.property?.name && isFn( n.arguments[ 0 ] )
		&& subtree( idx, n.arguments[ 0 ].body ).some( ( m ) => 'MemberExpression' === m.type && 'brand' === m.property?.name ) );
}

// The texts an element holds directly, in the template's order: [ { tag, text } ].
const textsIn = ( node ) => elements( node ).flatMap( ( e ) => {
	const own = ( e.children || [] ).every( ( c ) => ! c.tag ) ? words( ( e.children || [] ).map( ( c ) => c.text ).join( ' ' ) ) : '';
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

// The settings one element's inline look gives its block; `inherited`: the box's colour.
function lookOf( element, inherited ) {
	const s = declared( element );
	const size = /^([\d.]+)px$/.exec( s[ 'font-size' ] || '' )?.[ 1 ];
	const colour = s.color || inherited;
	const margin = sides( s, 'margin' );
	return { ...( size ? { fontSize: { desktop: Number( size ) } } : {} ), ...( s[ 'font-weight' ] ? { fontWeight: s[ 'font-weight' ] } : {} ), ...( colour ? { textColour: colour } : {} ), ...( margin ? { margin: { desktop: margin } } : {} ) };
}

// { title, text, action, look: { box, title, text } } of a handoff folder's empty shop, or null.
export function emptyStateOf( { folder } ) {
	for ( const src of catalogueSources( folder ).sources.filter( ( s ) => 'logic' === s.kind ) ) {
		const all = elements( parseTemplate( src.text ) );
		const looped = new Set( all.filter( ( e ) => 'sc-for' === e.tag ).map( ( e ) => HOLE.exec( e.attrs.list || '' )?.[ 1 ] ).filter( Boolean ) );
		for ( const sc of all.filter( ( e ) => 'sc-if' === e.tag ) ) {
			const name = HOLE.exec( sc.attrs.value || '' )?.[ 1 ];
			const empty = name && valuesOf( src.idx, name ).some( ( v ) => {
				const list = 'UnaryExpression' === v.type && '!' === v.operator && 'length' === v.argument.property?.name ? v.argument.object : null;
				return 'Identifier' === list?.type && looped.has( list.name ) && brandFiltered( src.idx, list );
			} );
			if ( ! empty ) {
				continue;
			}
			const texts = textsIn( sc );
			const action = texts.find( ( t ) => [ 'button', 'a' ].includes( t.tag ) );
			const rest = texts.filter( ( t ) => t !== action );
			if ( rest.length ) {
				const title = rest.length > 1 ? rest[ 0 ] : null;
				const text = rest[ title ? 1 : 0 ];
				const box = declared( elements( sc )[ 0 ] );
				const padding = sides( box, 'padding' );
				return { title: title?.text || null, text: text.text, action: action?.text || PLAIN_EMPTY.action,
					look: { box: padding ? { padding: { desktop: padding } } : {}, title: title ? lookOf( title.element, box.color ) : {}, text: lookOf( text.element, box.color ) } };
			}
		}
	}
	return null;
}

const NO_RESULTS = 'woocommerce/product-collection-no-results';
const centre = { desktop: 'center' };

// Places the empty state in each product collection of `tree` that has none. `words`: emptyStateOf's answer (null: the
// theme's own sentence); `address`: the shop's. Mutates `tree`. Returns how many collections took it.
export function placeShopEmpty( tree, state, address ) {
	const { title, text, action, look = {} } = state || PLAIN_EMPTY;
	let placed = 0;
	const walk = ( nodes ) => nodes.forEach( ( n ) => {
		if ( 'woocommerce/product-collection' !== n.name ) {
			walk( n.innerBlocks || [] );
			return;
		}
		if ( ( n.innerBlocks || [] ).some( ( c ) => NO_RESULTS === c.name ) ) {
			return;
		}
		const inner = [
			...( title ? [ { name: 'sgs/heading', attributes: { content: title, level: 'h2', textAlign: centre, ...look.title } } ] : [] ),
			{ name: 'sgs/text', attributes: { text, textAlign: centre, ...look.text } },
			{ name: 'sgs/button', attributes: { label: action, url: address } },
		];
		n.innerBlocks = [ ...( n.innerBlocks || [] ), { name: NO_RESULTS, attributes: {}, innerBlocks: [ { name: 'sgs/container', attributes: { tagName: 'div', layout: 'flex', flexDirection: 'column', alignItems: centre, ...look.box }, innerBlocks: inner } ] } ];
		placed++;
	} );
	walk( tree );
	return placed;
}
