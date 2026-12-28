// Where each shop option lands (Spec 48 FR-48-61, shop plan Task 4): on the attribute of the block in the shop template that draws
// it, not in a theme mod. The one table that says which block and attribute a Customizer id became is the plugin's
// includes/woocommerce/shop-settings/settings.json (`settings` rows: `attr`, `blocks`, `ids`, `match`, `invert`); this module reads it
// (FP-1, never a copy of it) and writes the inverse of includes/woocommerce/shop-settings/read.php: the same shapes the front end
// reads back (a tier object of numbers or lengths, a gap as "row column", the sort menu as rows of value and label, a boolean
// with `invert` turned round, a select by its option values).
//   - placeShopSettings( tree, set ) puts the decided options on every block of the owner type in a template tree (a class
//     token of `match` when the row names one), as the shop settings copy (migrate.php) writes them; each prints its own look. The tree is the template the site build builds with
//     scripts/wp-build-page.js --template (lib/site-build-plan.mjs applies this to the archive-product tree before it hashes it).
//   - A value the block already holds is never overwritten: a blank one is set, a matching one kept, a differing one noted. A value
//     that is the block's default (a select's blank option, an `invert` boolean turned on) writes nothing.
//   - The filter column's width, the gap beside it and the sticky gap have no row in settings.json's `settings`: Task 2 gave them to
//     `sgs/container`'s own attributes, read by the container bridge (includes/woocommerce/shop-settings/css.php::sgs_shop_set_container_css),
//     and the table's `copy.container` says where each goes. CONTAINER_BRIDGE is read from it and is that bridge's inverse: on the container carrying `sgs-shop-layout`, `gap` is the gap and the first track of `gridTemplateColumns` the
//     column's width; on the one carrying `sgs-shop-filters`, `pinGap` is the sticky gap.
//   - An option with no owner row at all is not placed here: `slotOf` says null.
//   - placeFilterSwitch and placeFilterToggle add the two blocks the theme used to draw itself (the one-switch filter, the Filter button).
//   - placeShopHeading puts the draft's heading-follows-the-filters rule (lib/draft-shop-heading.mjs) on the shop heading block, and
//     placeShopLine the words of a line beside it on that line's sgs/label.
// Pure: no file is written and the input tree is not changed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { walk } from './tree.mjs';
import { SHOP_GROUP_TAXONOMIES, termSlug } from './draft-shop-query.mjs';
import { listWordsOf } from './draft-shop-heading.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const TABLE = JSON.parse( fs.readFileSync( path.join( HERE, '..', '..', '..', 'plugins', 'sgs-blocks', 'includes', 'woocommerce', 'shop-settings', 'settings.json' ), 'utf8' ) );
export const SHOP_SETTINGS = TABLE.settings;
// The table's `copy` section: the shop templates, the layout, filter column and Filter button classes the shop settings copy finds blocks by.
export const SHOP_COPY = TABLE.copy;
// The container bridge (css.php::sgs_shop_set_container_css) as rows of the same shape as settings.json's: read from the table's
// `copy.container` section (each Customizer id: the class of the sgs/container that carries it, its attribute and the value's shape), which
// the shop settings copy reads too. `shape` 'first-track' writes "<length> 1fr", 'length' a length. `heldPart`: which part of a held value
// is compared ('first': the first track of a template, 'column': the column side of a "row column" gap), a fact of the container attribute.
const CONTROL_OF_SHAPE = { 'first-track': 'first-track', length: 'length-tier' };
const HELD_PART = { gridTemplateColumns: 'first', gap: 'column' };
export const CONTAINER_BRIDGE = Object.entries( TABLE.copy?.container || {} ).map( ( [ id, c ] ) => {
	if ( ! CONTROL_OF_SHAPE[ c.shape ] ) {
		throw new Error( `settings.json copy.container.${ id }: unknown shape "${ c.shape }"` );
	}
	return { attr: c.attr, blocks: [ 'sgs/container' ], match: c.class, type: 'object', control: CONTROL_OF_SHAPE[ c.shape ],
		...( HELD_PART[ c.attr ] ? { heldPart: HELD_PART[ c.attr ] } : {} ), ids: { [ id ]: 'desktop' } };
} );
export const SHOP_ROWS = [ ...SHOP_SETTINGS, ...CONTAINER_BRIDGE ];
const TIERS = [ 'desktop', 'tablet', 'mobile' ];
const blank = ( v ) => null == v || '' === v;
const isObj = ( v ) => v && 'object' === typeof v && ! Array.isArray( v );

// The row and the part of it a Customizer id became: { row, part } (part 'desktop', 'tablet', 'mobile', 'desktop:column' or 'value'), or null.
export function slotOf( option, table = SHOP_ROWS ) {
	const row = table.find( ( r ) => Object.hasOwn( r.ids || {}, option ) );
	return row ? { row, part: row.ids[ option ] } : null;
}

// The attribute's value for a Customizer value, the inverse of read.php: { value }, { unset: true } (the block's default, nothing to
// write) or { why }. `snapped` carries the words when the value moved to the nearest choice.
function convert( row, part, value ) {
	if ( 'boolean' === row.type ) {
		const on = ! [ false, 0, '0', 'false', '' ].includes( value );
		return row.invert ? ( on ? { unset: true } : { value: true } ) : { value: on };
	}
	if ( 'array' === row.type ) {
		const rows = String( value ).split( '\n' ).map( ( line ) => {
			const at = line.indexOf( '|' );
			return at > 0 ? { value: line.slice( 0, at ).trim(), label: line.slice( at + 1 ).trim() } : null;
		} );
		return rows.length && rows.every( Boolean ) && rows.every( ( r ) => r.value && r.label ) ? { value: rows } : { why: `the sort menu "${ value }" is not lines of an order and its words` };
	}
	if ( 'number' === row.type ) {
		return Number.isFinite( Number( value ) ) ? { value: Number( value ) } : { why: `"${ value }" is not a number` };
	}
	if ( 'object' === row.type ) {
		const n = Number( value );
		if ( 'count-tier' === row.control ) {
			const count = Math.round( n );
			return count >= row.min && count <= row.max ? { value: count } : { why: `${ value } columns are outside the block's ${ row.min } to ${ row.max }` };
		}
		// A bare number is pixels; a written length keeps its own unit.
		const written = /^(\d+(?:\.\d+)?|\.\d+)(px|rem|em)?$/.exec( String( value ).trim() );
		if ( ! written ) {
			return { why: `"${ value }" is not a length in pixels, rem or em` };
		}
		const length = `${ Math.round( Number( written[ 1 ] ) * 100 ) / 100 }${ written[ 2 ] || 'px' }`;
		return { value: 'first-track' === row.control ? `${ length } 1fr` : length };
	}
	if ( 'select-width' === row.control ) {
		// A tier is the select's own value (the blank default is its `defaultWidth`); any other width is the custom width, exactly as the draft states it
		// (FR-48-50 step 1), inside the control's range.
		const px = Number( value );
		if ( ! Number.isFinite( px ) || px <= 0 || ! Number.isInteger( px ) ) {
			return { why: `"${ value }" is not a whole width in px` };
		}
		const tier = row.options.find( ( o ) => o.value && Number( o.value ) === px );
		if ( tier ) {
			return { value: tier.value };
		}
		if ( row.defaultWidth === px ) {
			return { unset: true };
		}
		return px >= row.min && px <= row.max ? { value: String( px ) } : { why: `${ px }px is outside the block's custom width range, ${ row.min } to ${ row.max }px` };
	}
	if ( row.options ) {
		const allowed = row.options.map( ( o ) => o.value );
		if ( allowed.includes( String( value ) ) ) {
			return '' === String( value ) ? { unset: true } : { value: String( value ) };
		}
		// A value no option carries (the theme mod's own word for the default, as 'row' or 'panel') is the blank option.
		return allowed.includes( '' ) ? { unset: true } : { why: `"${ value }" is none of the choices (${ allowed.join( ', ' ) })` };
	}
	return { value: String( value ) };
}

const tokens = ( node ) => String( node.attributes?.className || '' ).split( /\s+/ ).filter( Boolean );

// Every block of a type in a template tree, in document order (carrying the class token `match` when one is named).
export function findBlocks( tree, name, match = '' ) {
	const hits = [];
	walk( tree, ( n ) => {
		if ( name === n.name && ( ! match || tokens( n ).includes( match ) ) ) {
			hits.push( n );
		}
	} );
	return hits;
}

// The first block of a type in a template tree (carrying the class token `match` when one is named), as read.php finds it.
export function findBlock( tree, name, match = '' ) {
	return findBlocks( tree, name, match )[ 0 ] || null;
}

const lengthOf = ( v ) => ( /^\d+(?:\.\d+)?$/.test( String( v ).trim() ) ? `${ String( v ).trim() }px` : String( v ).trim() );
const sameValue = ( a, b ) => ( isObj( a ) || Array.isArray( a ) || isObj( b ) || Array.isArray( b ) ? JSON.stringify( a ) === JSON.stringify( b ) : String( a ) === String( b ) );

// The decided options placed on a copy of the tree: { tree, written, exists, left, unplaced }.
//   written: [ { option, block, attr, part, value, snapped? } ]  exists: [ option ]  left: [ say ]  unplaced: [ { option, why } ]
// `set`: { option: { value, evidence } } (decideShopOptions' `set`); only options a settings.json row owns are placed, the rest are returned in `other`.
export function placeShopSettings( tree, set, table = SHOP_ROWS ) {
	const out = { tree: structuredClone( tree || [] ), written: [], exists: [], left: [], unplaced: [], other: [] };
	const groups = new Map();
	for ( const [ option, d ] of Object.entries( set ) ) {
		const slot = slotOf( option, table );
		if ( ! slot ) {
			out.other.push( option );
			continue;
		}
		const key = `${ slot.row.attr }|${ slot.row.match || '' }`;
		groups.set( key, groups.get( key ) || { row: slot.row, entries: [] } );
		groups.get( key ).entries.push( { option, part: slot.part, d } );
	}
	for ( const { row, entries } of groups.values() ) {
		const block = row.blocks[ 0 ];
		const nodes = findBlocks( out.tree, block, row.match );
		const where = `${ block }${ row.match ? ` carrying the class ${ row.match }` : '' }`;
		if ( ! nodes.length ) {
			entries.forEach( ( e ) => out.unplaced.push( { option: e.option, why: `the shop template tree has no ${ where }, so ${ row.attr } has nowhere to land` } ) );
			continue;
		}
		// Every block of the owner type takes the value (each filter group's list prints its look from its own attributes, and the
		// copy in migrate.php writes them all); only the first is reported.
		nodes.forEach( ( node, i ) => {
			const into = i ? { written: [], exists: [], left: [], unplaced: [] } : out;
			'object' === row.type ? placeObject( into, node, row, entries, block ) : placeScalar( into, node, row, entries[ 0 ], block );
		} );
	}
	return out;
}

function record( out, row, block, e, part, value, snapped ) {
	out.written.push( { option: e.option, block, attr: row.attr, part, value, ...( snapped ? { snapped } : {} ) } );
}

function placeScalar( out, node, row, e, block ) {
	const c = convert( row, e.part, e.d.value );
	if ( c.why ) {
		out.unplaced.push( { option: e.option, why: c.why } );
		return;
	}
	const held = node.attributes?.[ row.attr ];
	const incoming = c.unset ? undefined : c.value;
	if ( Array.isArray( held ) ? ! held.length : blank( held ) ) {
		if ( c.unset ) {
			out.exists.push( e.option );
			return;
		}
		node.attributes = { ...( node.attributes || {} ), [ row.attr ]: incoming };
		record( out, row, block, e, 'value', incoming, c.snapped );
	} else if ( ! c.unset && sameValue( held, incoming ) ) {
		out.exists.push( e.option );
	} else {
		out.left.push( `${ e.option }: ${ block } holds ${ row.attr } ${ JSON.stringify( held ) } in the template, the draft's ${ c.unset ? 'default' : JSON.stringify( incoming ) } (${ e.d.evidence }); it is left` );
	}
}

// A tier object (columns, minimum card width, sort size) or a gap object (a "row column" string per tier, both sides needed).
function placeObject( out, node, row, entries, block ) {
	const incoming = {};
	const by = Object.fromEntries( entries.map( ( e ) => [ e.part, e ] ) );
	const cause = {};
	if ( 'gap-tier' === row.control ) {
		for ( const tier of TIERS ) {
			const col = by[ `${ tier }:column` ];
			const rw = by[ `${ tier }:row` ];
			if ( ! col || ! rw ) {
				[ col, rw ].filter( Boolean ).forEach( ( e ) => out.unplaced.push( { option: e.option, why: `the ${ tier } gap needs both its column and row gap, and the draft decided only one (${ col ? 'the row gap' : 'the column gap' } is not read), so no gap is written for ${ tier }` } ) );
				continue;
			}
			const c = convert( { ...row, control: 'length-tier' }, tier, col.d.value );
			const r = convert( { ...row, control: 'length-tier' }, tier, rw.d.value );
			if ( c.why || r.why ) {
				[ [ col, c ], [ rw, r ] ].forEach( ( [ e, x ] ) => out.unplaced.push( { option: e.option, why: x.why || `the ${ tier } gap needs both its column and row gap, and the other one could not be written` } ) );
				continue;
			}
			incoming[ tier ] = c.value === r.value ? c.value : `${ r.value } ${ c.value }`;
			cause[ tier ] = [ col, rw ];
		}
	} else {
		for ( const e of entries ) {
			const c = convert( row, e.part, e.d.value );
			if ( c.why ) {
				out.unplaced.push( { option: e.option, why: c.why } );
			} else if ( c.unset ) {
				out.exists.push( e.option );
			} else {
				incoming[ e.part ] = c.value;
				cause[ e.part ] = [ e ];
			}
		}
	}
	const held = node.attributes?.[ row.attr ];
	const own = isObj( held ) ? held : ( blank( held ) ? {} : { desktop: held } );
	const next = { ...own };
	for ( const [ tier, value ] of Object.entries( incoming ) ) {
		const had = own[ tier ];
		const norm = ( v ) => {
			if ( 'count-tier' === row.control ) {
				return String( v );
			}
			const t = String( v ).trim().split( /\s+(?![^(]*\))/ );
			return ( 'first' === row.heldPart ? [ t[ 0 ] ] : 'column' === row.heldPart ? [ t.at( -1 ) ] : t ).map( lengthOf ).join( ' ' );
		};
		if ( blank( had ) ) {
			next[ tier ] = value;
			cause[ tier ].forEach( ( e ) => record( out, row, block, e, tier, value ) );
		} else if ( norm( had ) === norm( value ) ) {
			cause[ tier ].forEach( ( e ) => out.exists.push( e.option ) );
		} else {
			cause[ tier ].forEach( ( e ) => out.left.push( `${ e.option }: ${ block } holds ${ row.attr }.${ tier } ${ JSON.stringify( had ) } in the template, the draft's ${ JSON.stringify( value ) } (${ e.d.evidence }); it is left` ) );
		}
	}
	if ( Object.keys( next ).length !== Object.keys( own ).length || Object.keys( next ).some( ( k ) => next[ k ] !== own[ k ] ) ) {
		node.attributes = { ...( node.attributes || {} ), [ row.attr ]: next };
	}
}

// ── The two blocks the theme drew itself ──

// Where a block sits: { list, index, parent } (the array holding it, its index, and the block holding that array), or null.
function locate( list, target, parent = null ) {
	for ( let i = 0; i < list.length; i++ ) {
		if ( list[ i ] === target ) {
			return { list, index: i, parent };
		}
		const hit = locate( list[ i ].innerBlocks || [], target, list[ i ] );
		if ( hit ) {
			return hit;
		}
	}
	return null;
}

// Sets each wanted attribute a block leaves blank, keeps a matching one, notes a differing one (never overwritten): { written, left }.
function fillAttrs( node, wanted, who ) {
	const out = { written: [], left: [] };
	node.attributes = node.attributes || {};
	for ( const [ attr, value ] of Object.entries( wanted ) ) {
		const held = node.attributes[ attr ];
		if ( blank( held ) ) {
			node.attributes[ attr ] = value;
			out.written.push( attr );
		} else if ( ! sameValue( held, value ) ) {
			out.left.push( `${ who } holds ${ attr } ${ JSON.stringify( held ) } in the template, the draft's ${ JSON.stringify( value ) }; it is left` );
		}
	}
	return out;
}

// The one-switch filter (Polarised only): an `sgs/filter-switch` block in the filter tree (the `woocommerce/product-filters` block), the first
// child for 'top' and the last for 'bottom' (the place the theme's switch setting named). `config`: { attribute, term, label, trackWidth } (`trackWidth`: the switch's drawn width, blank keeps the block's; the attribute
// slug without pa_, the slug of the term that means on, the words or blank; `source` is left to the block's default, 'attribute', as the
// shop settings copy writes it); `position`: 'top' | 'bottom'. Mutates `tree` (a copy the caller owns).
// A tree already holding the block keeps its place and attributes (a differing one is noted). Returns { placed, notes }.
export function placeFilterSwitch( tree, { attribute, term, label = '', trackWidth = '' }, position = 'top' ) {
	const attrs = { enabled: true, attribute, term, ...( label ? { label } : {} ), ...( trackWidth ? { trackWidth } : {} ) };
	const held = findBlock( tree, 'sgs/filter-switch' );
	if ( held ) {
		const f = fillAttrs( held, attrs, 'sgs/filter-switch' );
		return { placed: false, notes: f.left };
	}
	const panel = findBlock( tree, 'woocommerce/product-filters' );
	if ( ! panel ) {
		return { placed: false, notes: [ 'the shop template tree has no woocommerce/product-filters, so the on-off filter has no filter panel to sit in' ] };
	}
	const block = { name: 'sgs/filter-switch', attributes: attrs, innerBlocks: [] };
	panel.innerBlocks = 'bottom' === position ? [ ...( panel.innerBlocks || [] ), block ] : [ block, ...( panel.innerBlocks || [] ) ];
	return { placed: true, notes: [] };
}

// The Filter button: an `sgs/button` carrying the toggle class (`copy.button`), on its own row just ahead of the `sgs/container` carrying the
// layout class (the wrapper of the filter column and the product list, lib/site-build-shop-layout.mjs), as the shop settings copy places it
// (includes/woocommerce/shop-settings/migrate.php::sgs_shop_migrate_place_button). `place` 'toolbar': just ahead of the sort menu, with the
// class the theme's script gives a button it moves there. The theme prints a button of its own ahead of a sort menu it renders before any
// Filter button, so a toolbar button placed lower down the page would be the second one. A tree with the filter column but no layout
// wrapper gets no button block and a note: the theme then draws its own Filter button, as on a copied site. Its kit attributes are placed
// afterwards by placeShopSettings (the table's `match`). A tree already holding such a button keeps it. Mutates `tree`. Returns { placed, notes }.
export function placeFilterToggle( tree, label = 'Filter', place = 'row' ) {
	const { block, class: toggle } = SHOP_COPY.button;
	if ( findBlock( tree, block, toggle ) ) {
		return { placed: false, notes: [] };
	}
	if ( ! findBlock( tree, 'sgs/container', SHOP_COPY.panel_marker ) ) {
		return { placed: false, notes: [ `the shop template tree has no sgs/container carrying the class ${ SHOP_COPY.panel_marker }, so the Filter button has no filter column to sit ahead of` ] };
	}
	const layout = findBlock( tree, 'sgs/container', SHOP_COPY.layout_class );
	if ( ! layout ) {
		return { placed: false, notes: [ `the shop template tree has no sgs/container carrying the class ${ SHOP_COPY.layout_class }, so no Filter button block is placed and the theme draws its own` ] };
	}
	const sort = 'toolbar' === place ? findBlock( tree, 'woocommerce/catalog-sorting' ) : null;
	const at = locate( tree, sort || layout );
	at.list.splice( at.index, 0, { name: block, attributes: { label, className: sort ? `${ toggle } ${ toggle }--toolbar` : toggle }, innerBlocks: [] } );
	return { placed: true, notes: [] };
}

const plainWords = ( v ) => String( v ?? '' ).replace( /<[^>]*>/g, ' ' ).replace( /\s+/g, ' ' ).trim().toLowerCase();

// The draft's filter key as the taxonomy the built shop filters by, or null with a note: a filter group's own taxonomy, else
// the catalogue attribute of that key.
function filterTaxonomy( key, facets, notes, what ) {
	const facet = facets.find( ( f ) => f.key === key );
	const taxonomy = SHOP_GROUP_TAXONOMIES[ key ] || ( facet ? `pa_${ facet.slug }` : null );
	taxonomy || notes.push( `the draft's ${ what } follows its "${ key }" filter, which is no taxonomy or catalogue attribute, so it is left out` );
	return taxonomy;
}

// Writes settings on the one block of a type whose words are `words`; with none or several, nothing is written and it is named.
function placeByWords( tree, block, textAttr, words, settings, what, notes ) {
	const held = findBlocks( tree, block ).filter( ( n ) => plainWords( n.attributes?.[ textAttr ] ) === plainWords( words ) );
	if ( 1 !== held.length || ! Object.keys( settings ).length ) {
		notes.push( `the shop template tree has ${ held.length } ${ block } reading "${ words }", so ${ what } that follows the filters is not placed` );
		return { placed: false, notes };
	}
	const f = fillAttrs( held[ 0 ], settings, block );
	return { placed: f.written.length > 0, notes: [ ...notes, ...f.left ] };
}

// The shop heading's settings (includes/woocommerce/shop-settings/heading.php) on the one sgs/heading of the tree holding
// the draft heading's words: `sgsShopHeadingFilters` (each filter key as its taxonomy: a brand, category or tag, else the
// catalogue facet's attribute) and `sgsShopHeadingNames`. `heading`: lib/draft-shop-heading.mjs::headingOf's answer; `words`:
// the heading's words as the draft shows them; `facets`: the catalogue's. A held differing value is never overwritten.
// Mutates `tree`. Returns { placed, notes }.
export function placeShopHeading( tree, heading, words, facets = [] ) {
	const notes = [];
	const filters = heading.filters.map( ( key ) => filterTaxonomy( key, facets, notes, 'heading' ) ).filter( Boolean );
	const names = heading.names.map( ( label ) => ( { value: termSlug( label ), label } ) );
	return placeByWords( tree, 'sgs/heading', 'content', words, { ...( filters.length ? { sgsShopHeadingFilters: filters } : {} ), ...( names.length ? { sgsShopHeadingNames: names } : {} ) }, 'the heading', notes );
}

// A line beside the heading (one of lib/draft-shop-heading.mjs's `lines`): `sgsShopLineFilters` on the one sgs/label of the
// tree holding `words`, the line's words as the draft shows them: each of the heading's `filters` with the line's words for
// it. A held differing value is never overwritten. Mutates `tree`. Returns { placed, notes }.
export function placeShopLine( tree, line, filters, words, facets = [] ) {
	const notes = [];
	const rows = filters.flatMap( ( key, i ) => {
		const taxonomy = filterTaxonomy( key, facets, notes, 'line' );
		return taxonomy ? [ { taxonomy, words: line.words[ i ] } ] : [];
	} );
	return placeByWords( tree, 'sgs/label', 'text', words, rows.length ? { sgsShopLineFilters: rows } : {}, 'the line', notes );
}

// Whether a template is one of the shop's (`copy.templates`, '*' ends a prefix) and its tree holds the filter column: the templates the shop
// settings copy gives the Filter button and the on-off filter (migrate.php::sgs_shop_migrate_run_templates).
export function holdsShopPanel( slug, tree ) {
	const shop = SHOP_COPY.templates.some( ( t ) => ( t.endsWith( '*' ) ? slug.startsWith( t.slice( 0, -1 ) ) : slug === t ) );
	return shop && Boolean( findBlock( tree, 'sgs/container', SHOP_COPY.panel_marker ) );
}

const filterableLists = ( tree ) => findBlocks( tree, 'woocommerce/product-collection' ).filter( ( n ) => true === n.attributes?.query?.filterable );
const literal = ( text ) => text.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );

// A content page's filterable product list: its heading follows the chosen term and its count words count the list
// (includes/woocommerce/shop-settings/heading.php). The tree holds the draft's words as first shown, so each is found by
// those. `words`: lib/draft-shop-heading.mjs::listWordsOf; `facets`: the catalogue's. Mutates `tree`. Returns { notes }.
export function placeListWords( tree, words, facets = [] ) {
	const notes = [];
	if ( ! filterableLists( tree ).length ) {
		return { notes };
	}
	for ( const h of words.headings ) {
		const facet = facets.find( ( f ) => f.key === h.key );
		const shown = ( facet?.terms || [] ).map( ( t ) => plainWords( `${ h.before }${ t.name }${ h.after }` ) );
		const held = findBlocks( tree, 'sgs/heading' ).filter( ( n ) => shown.includes( plainWords( n.attributes?.content ) ) );
		if ( 1 !== held.length || undefined !== held[ 0 ].attributes.sgsShopHeadingFilters ) {
			notes.push( `${ held.length } sgs/heading show the list's chosen ${ h.key } term, so the heading that follows it is not placed` );
			continue;
		}
		held[ 0 ].attributes.content = h.own;
		held[ 0 ].attributes.sgsShopHeadingFilters = [ { taxonomy: `pa_${ facet.slug }`, words: `${ h.before }${ h.lower ? '{term_lower}' : '{term}' }${ h.after }` } ];
	}
	for ( const c of words.counts ) {
		const match = new RegExp( `^${ c.words.split( /(\{count\}|\{s\})/ ).map( ( p ) => ( { '{count}': '\\d+', '{s}': 's?' }[ p ] ?? literal( p ) ) ).join( '' ) }$` );
		for ( const [ block, attr ] of [ [ 'sgs/button', 'label' ], [ 'sgs/heading', 'content' ] ] ) {
			findBlocks( tree, block ).filter( ( n ) => match.test( String( n.attributes?.[ attr ] ?? '' ) ) ).forEach( ( n ) => {
				n.attributes[ attr ] = c.words;
			} );
		}
	}
	return { notes };
}

// A page row's tree with its draft's list words placed (placeListWords). A tree with no filterable list, or a row that
// names no draft file, is returned as it is.
export function withListWords( tree, row, { repo, client } ) {
	const site = path.join( repo, 'sites', client );
	const folder = path.join( site, 'handoff' );
	const file = String( row.route || '' );
	if ( ! filterableLists( tree ).length || ! file.endsWith( '.dc.html' ) || ! fs.existsSync( path.join( folder, file ) ) ) {
		return { tree, notes: [] };
	}
	const catalogue = path.join( site, 'build', 'catalogue.json' );
	const facets = fs.existsSync( catalogue ) ? JSON.parse( fs.readFileSync( catalogue, 'utf8' ) ).facets || [] : [];
	const out = structuredClone( tree );
	const { notes } = placeListWords( out, listWordsOf( { folder, file, keys: facets.map( ( f ) => f.key ) } ), facets );
	return { tree: out, notes };
}
