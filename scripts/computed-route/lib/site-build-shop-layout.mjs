// The shop layout container of a cloned shop template (Spec 48 FR-48-61): the `sgs/container` carrying the plugin's layout class
// (includes/woocommerce/shop-settings/settings.json `copy.layout_class`) around the placed filter column and the product list, the
// shape the theme's archive-product.html composes. The class turns on the theme's shop layout (assets/css/woocommerce.css), the
// container bridge (css.php::sgs_shop_set_container_css: the column's width and the gap) and the Filter button's place
// (lib/site-build-shop-blocks.mjs::placeFilterToggle).
//
// Found by structure: the lowest block holding both the filter column and the product list, and its two children (the branches)
// that hold them. The class never goes on that block itself: the draft's wrapper holds its own padding or the default content width,
// so the container prints a content band, and the theme's two columns on its root would put that band, rail and list together, in
// the first column. So a container of its own goes inside it, holding the two branches, with no band (content width full), as the
// theme's template has it, and the draft's wrapper keeps its padding, width and look:
//   - the wrapper's settings that lay children out (those the framework DB paints at the container's `inner` element, and `layout`)
//     move to the new container; a wrapper holding anything else beside the two (a heading, a toolbar) stacks it around the layout,
//     with its own gap;
//   - a column width the bridge cannot carry (a fraction, a minmax()) is not moved: the layout keeps the theme's own width and the note says so (no
//     measured width is invented: the tracks and the gap on the container are the wrapper's own settings, which Fill wrote, R251).
// No layout is placed, with a note, where the theme's two columns would not draw the draft: something between the two branches, the
// list ahead of the column, or a lowest block that is no sgs/container. The caller says whether the draft draws the column to the
// left of the list. It runs on the Filled tree, since Fill reads the draft's wrapper as one element.
//
// The theme gives a card in the shop layout a ground and corners of its own where the card's settings say nothing. Fill leaves both
// settings blank on a card whose draft matches the block's default, so each card in a placed layout takes that default as its own
// Background and Corner settings, which the theme's look gives way to.
// Files read: the framework DB (read-only) and the product card's stylesheet. The caller owns `tree`, which is changed in place.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attrsFor, openDb } from './db.mjs';
import { findBlock, findBlocks, SHOP_COPY } from './site-build-shop-blocks.mjs';

const CONTAINER = 'sgs/container';
const CARD = 'sgs/product-card';
const CORNERS = [ 'topLeft', 'topRight', 'bottomRight', 'bottomLeft' ];
const CARD_CSS = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..', 'plugins', 'sgs-blocks', 'src', 'blocks', 'product-card', 'style.css' );

// The blocks from the top of a tree down to `target`, itself included, or null.
function pathTo( list, target ) {
	for ( const n of list || [] ) {
		const below = n === target ? [] : pathTo( n.innerBlocks, target );
		if ( below ) {
			return [ n, ...below ];
		}
	}
	return null;
}

// The container's settings that lay its children out, from the framework DB.
const childLayoutAttrs = () => [ 'layout', ...attrsFor( openDb(), CONTAINER ).filter( ( r ) => 'inner' === r.css_element ).map( ( r ) => r.attr_name ) ];

// Whether the bridge (css.php) carries a template's first column: one length or percentage.
const carried = ( template ) => /^\d+(?:\.\d+)?(?:px|r?em|%)(?:\s|$)/.test( String( template?.desktop ?? template ?? '' ).trim() );

// The space above a wrapper's two branches becomes the layout's own margin, so a row put ahead of the layout (the theme's
// chosen-filter chips) sits above that space. The wrapper keeps a zero there: with no vertical padding of its own it would take the
// site's section padding (layout-tokens.css, `sgs-container--section-pad`). Changes both settings objects: the wrapper's and the
// layout's.
function moveTopSpace( own, layout ) {
	const padding = structuredClone( own.padding || {} );
	for ( const [ tier, box ] of Object.entries( padding ) ) {
		if ( undefined === box?.top || '' === box.top ) {
			continue;
		}
		layout.margin = { ...layout.margin, [ tier ]: { top: box.top } };
		box.top = '0px';
	}
	if ( layout.margin ) {
		own.padding = padding;
	}
}

// The layout container around the filter column and the product list: { placed, notes }. A tree with no filter column, or one that
// holds the layout already, is left as it is.
export function placeShopLayout( tree ) {
	const no = ( why ) => ( { placed: false, notes: why ? [ `no shop layout container is placed: ${ why }` ] : [] } );
	const rail = findBlock( tree, CONTAINER, SHOP_COPY.panel_marker );
	if ( ! rail || findBlock( tree, CONTAINER, SHOP_COPY.layout_class ) ) {
		return no();
	}
	const listing = findBlock( tree, 'woocommerce/product-collection' );
	if ( ! listing ) {
		return no( 'the shop template tree has no woocommerce/product-collection beside the filter column' );
	}
	const a = pathTo( tree, rail );
	const b = pathTo( tree, listing );
	const depth = a.findIndex( ( n, i ) => n !== b[ i ] );
	if ( depth < 0 || ! b[ depth ] ) {
		return no( 'the filter column and the product list sit one inside the other' );
	}
	const holder = a[ depth - 1 ] || null;
	if ( holder && CONTAINER !== holder.name ) {
		return no( `the lowest block holding the filter column and the product list is ${ holder.name }, not ${ CONTAINER }` );
	}
	const list = holder ? holder.innerBlocks : tree;
	const at = list.indexOf( a[ depth ] );
	if ( list[ at + 1 ] !== b[ depth ] ) {
		return no( 'the product list does not come straight after the filter column' );
	}
	const notes = [];
	const attributes = { tagName: 'div', className: SHOP_COPY.layout_class, contentWidth: { desktop: 'full' } };
	if ( holder ) {
		const own = { ...( holder.attributes || {} ) };
		const alone = 2 === list.length;
		for ( const name of childLayoutAttrs().filter( ( k ) => undefined !== own[ k ] ) ) {
			if ( 'gridTemplateColumns' !== name || carried( own[ name ] ) ) {
				attributes[ name ] = own[ name ];
			} else {
				notes.push( `the filter column's width ${ JSON.stringify( own[ name ] ) } is no single length the layout container can carry, so the shop layout keeps the theme's own column width (a gap row: no setting holds it)` );
			}
			if ( alone || 'gap' !== name ) {
				delete own[ name ];
			}
		}
		// A painted or bordered wrapper keeps its padding: the margin would fold through it and move its paint down.
		if ( alone && ! Object.keys( own ).some( ( k ) => /^(?:background|border|gradient|shadow|boxShadow)/i.test( k ) ) ) {
			moveTopSpace( own, attributes );
		}
		holder.attributes = alone ? own : { ...own, layout: 'stack' };
	}
	const layout = { name: CONTAINER, attributes, innerBlocks: [ a[ depth ], b[ depth ] ] };
	list.splice( at, 2, layout );
	holdCardLook( layout );
	return { placed: true, notes };
}

// The product card's default ground and corners, as its stylesheet's `.product-card` rule states them (a var()'s fallback).
export function cardDefaults( css = fs.readFileSync( CARD_CSS, 'utf8' ) ) {
	const body = /(?:^|\n)\.product-card \{([^}]*)\}/.exec( css.replace( /\/\*[\s\S]*?\*\//g, '' ) )?.[ 1 ] ?? '';
	const value = ( prop ) => {
		const v = new RegExp( `(?:^|[;\\s])${ prop }:\\s*([^;]+);` ).exec( body )?.[ 1 ].trim();
		if ( ! v ) {
			throw new Error( `the product card's stylesheet states no ${ prop } in its .product-card rule` );
		}
		return /^var\(\s*--[\w-]+\s*,\s*(.+)\)$/.exec( v )?.[ 1 ].trim() ?? v;
	};
	return { ground: value( 'background-color' ), corners: value( 'border-radius' ) };
}

// Each card of the layout holds its ground and its four desktop corners as settings: a value it has stays, a blank one is the default.
function holdCardLook( layout ) {
	const own = cardDefaults();
	for ( const card of findBlocks( [ layout ], CARD ) ) {
		const a = card.attributes || {};
		const held = Object.fromEntries( Object.entries( a.borderRadius?.desktop || {} ).filter( ( [ , v ] ) => v ) );
		const desktop = { ...Object.fromEntries( CORNERS.map( ( c ) => [ c, own.corners ] ) ), ...held };
		const ground = a.backgroundColour || a.backgroundColourGradient ? {} : { backgroundColour: own.ground };
		card.attributes = { ...a, ...ground, borderRadius: { ...( a.borderRadius || {} ), desktop } };
	}
}
