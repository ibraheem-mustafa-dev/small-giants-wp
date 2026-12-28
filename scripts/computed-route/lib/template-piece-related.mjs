// Related products on the product template (F-54): a draft section listing other products ("You might also like", "More from
// Ray-Ban", "Similar shapes") becomes WooCommerce's Product Collection of `sgs/product-card`s fed by the catalogue, so its
// cards show each product's own photo, price and working Add to Basket for whichever product the page shows.
//
// Found from the draft's logic, never from the section's words. A loop of the surface's own markup (`sc-for`) is a related list
// when its list's value is the draft's product records filtered to leave the shown product out (`p.<id> !== cur.<id>`, the
// catalogue's id key) and cut to a count (`.slice( 0, N )`, or a choice of counts, the largest taken):
//   - a filter that also keeps records sharing one field with the shown product (`p.brand === cur.brand`) lists the products
//     sharing that term: `sgsSameTermAs` is the field's taxonomy (the catalogue's brand is `product_brand`, a facet field is its
//     attribute `pa_<slug>`, a category field `product_cat`; includes/product-collection-same-term.php); a field the catalogue
//     does not make a taxonomy is refused;
//   - a filter that keeps every other product is WooCommerce's own Related Products collection (it leaves the shown product out).
// The loop's holder (the element holding its copies) is replaced by the collection, `perPage` the count and `columns` the copies
// the draft draws side by side at 1440; the card is `sgs/product-card` in `wc-product` mode read at the loop's first copy. A loop
// whose holder holds anything else, whose nodes do not sit in one list, or whose list reads anything else stays as drawn, with
// the reason.
import { countBlocks } from './template-pieces.mjs';
import { declsOf, draftLogic, holesOf, inventoryIndex, mountedRoot, nodesWithin, refKey, treeNodes, wordsSetting } from './template-piece-draft.mjs';
import { recordRoots } from './template-piece-product-field.mjs';
import { blockSchema } from './resolve.mjs';
import { valuesOf } from './shop-parts-logic.mjs';
import { resolveName } from './intake-ast.mjs';
import { GAP_MAX, GRID_TIERS, gridOf, minInterval, minWidthAt, roundest } from './grid-track.mjs';

const RELATED_COLLECTION = 'woocommerce/product-collection/related';
const bare = ( v ) => String( v ?? '' ).replace( /^\{\{\s*|\s*\}\}$/g, '' ).trim();
const loopOf = ( e ) => ( e?.membership || [] ).filter( ( m ) => 'sc-for' === m.kind ).at( -1 ) || null;
const shown = ( e ) => Object.values( e?.visible || {} ).some( Boolean );

// The value a name stands for: a variable's initial value, followed through plain renames.
function settle( L, node, depth = 0 ) {
	if ( 'Identifier' === node?.type && depth < 4 ) {
		const r = resolveName( L, node );
		return r?.init ? settle( L, r.init, depth + 1 ) : node;
	}
	return node;
}

// The largest whole number a count expression gives (`3`, `m ? 2 : 3`), or null.
function countOf( node ) {
	if ( 'NumericLiteral' === node?.type && Number.isInteger( node.value ) && node.value > 0 ) {
		return node.value;
	}
	if ( 'ConditionalExpression' === node?.type ) {
		const both = [ countOf( node.consequent ), countOf( node.alternate ) ];
		return both.every( Boolean ) ? Math.max( ...both ) : null;
	}
	return null;
}

// Whether a condition holds at a viewport width, read from the draft's own code: a comparison of `window.innerWidth` (or
// `outerWidth`) with a number (`window.innerWidth < 768`, kept in a variable or written inline), joined by `!`, `&&` and `||`.
// true, false, or null where the condition reads anything else (the width basis is not the window's).
function holdsAt( L, node, width, depth = 0 ) {
	const n = settle( L, node );
	if ( depth > 6 || ! n ) {
		return null;
	}
	if ( 'UnaryExpression' === n.type && '!' === n.operator ) {
		const v = holdsAt( L, n.argument, width, depth + 1 );
		return null === v ? null : ! v;
	}
	if ( 'LogicalExpression' === n.type && [ '&&', '||' ].includes( n.operator ) ) {
		const [ a, b ] = [ holdsAt( L, n.left, width, depth + 1 ), holdsAt( L, n.right, width, depth + 1 ) ];
		return null === a || null === b ? null : ( '&&' === n.operator ? a && b : a || b );
	}
	if ( 'BinaryExpression' === n.type && [ '<', '<=', '>', '>=' ].includes( n.operator ) ) {
		const isWidth = ( x ) => 'MemberExpression' === x?.type && ! x.computed && [ 'innerWidth', 'outerWidth' ].includes( x.property?.name ) && 'window' === x.object?.name;
		const num = ( x ) => ( 'NumericLiteral' === settle( L, x )?.type ? settle( L, x ).value : null );
		const flip = { '<': '>', '<=': '>=', '>': '<', '>=': '<=' };
		const [ op, bound ] = isWidth( settle( L, n.left ) ) ? [ n.operator, num( n.right ) ] : isWidth( settle( L, n.right ) ) ? [ flip[ n.operator ], num( n.left ) ] : [ null, null ];
		if ( null === op || null === bound ) {
			return null;
		}
		return { '<': width < bound, '<=': width <= bound, '>': width > bound, '>=': width >= bound }[ op ];
	}
	return null;
}

// The count a count expression gives at each of the three widths (`m ? 2 : 3` with `m = window.innerWidth < 768`: 2 at 375, 3 at
// 768 and 1440), or null where the expression holds a condition the draft's window width does not decide.
function countsAt( L, node ) {
	const widths = GRID_TIERS.map( ( [ , width ] ) => width );
	const at = ( x, width ) => {
		const n = settle( L, x );
		if ( 'NumericLiteral' === n?.type && Number.isInteger( n.value ) && n.value > 0 ) {
			return n.value;
		}
		if ( 'ConditionalExpression' === n?.type ) {
			const held = holdsAt( L, n.test, width );
			return null === held ? null : at( held ? n.consequent : n.alternate, width );
		}
		return null;
	};
	const counts = Object.fromEntries( widths.map( ( width ) => [ width, at( node, width ) ] ) );
	return Object.values( counts ).every( Boolean ) ? counts : null;
}

// The number of a loop's copies the draft draws at each of the three widths, or null where the rendered page draws fewer than
// the list is cut to at every width (the shown product has too few others to tell a width's cut from a short list). This holds
// however the draft decides the count: a width function, a state value set from one, or CSS hiding a copy.
function drawnCounts( index, copies, count ) {
	const counts = Object.fromEntries( GRID_TIERS.map( ( [ , width ] ) => [ width, copies.filter( ( k ) => index.byKey.get( k )?.visible?.[ width ] ).length ] ) );
	const values = Object.values( counts );
	return Math.max( ...values ) === count && values.every( Boolean ) ? counts : null;
}

// What a loop's list is, when it is the other products: { field: null | '<field>', count, counts } or { why }. `count` is the
// largest the list draws (the collection's page size); `counts` the number it draws at each width, or null where the draft's code
// does not say.
export function relatedList( L, list, idKey ) {
	const values = valuesOf( L, bare( list ) ).map( ( v ) => settle( L, v ) );
	if ( 1 !== values.length ) {
		return { why: `the list ${ bare( list ) } has ${ values.length } values in the draft's logic` };
	}
	let node = values[ 0 ];
	let count = null;
	let counts = null;
	let filter = null;
	while ( 'CallExpression' === node?.type && 'MemberExpression' === node.callee?.type && ! node.callee.computed ) {
		const name = node.callee.property?.name;
		if ( 'slice' === name && null === count ) {
			const end = node.arguments[ 1 ] ?? null;
			count = 0 === node.arguments[ 0 ]?.value && end ? countOf( end ) : null;
			counts = count ? countsAt( L, end ) : null;
		} else if ( 'filter' === name && ! filter ) {
			filter = node.arguments[ 0 ];
		} else {
			break;
		}
		node = node.callee.object;
	}
	if ( ! filter || ! /Function/.test( filter.type || '' ) || 1 > ( filter.params || [] ).length || 'Identifier' !== filter.params[ 0 ].type ) {
		return { why: `the list ${ bare( list ) } is not the draft's records filtered by a function` };
	}
	if ( ! count ) {
		return { why: `the list ${ bare( list ) } is not cut to a count (.slice( 0, N ))` };
	}
	const item = filter.params[ 0 ].name;
	const inside = L.all.filter( ( n ) => n.start >= filter.body.start && n.end <= filter.body.end && 'BinaryExpression' === n.type );
	// `<item>.<f> <op> <other>.<f>`: the field compared, the operator, and whether the item is on one side.
	const compares = inside.map( ( n ) => {
		const side = ( x ) => ( 'MemberExpression' === x?.type && ! x.computed && 'Identifier' === x.object?.type ? { obj: x.object.name, field: x.property?.name } : null );
		const [ a, b ] = [ side( n.left ), side( n.right ) ];
		if ( ! a || ! b || a.field !== b.field || ( a.obj === item ) === ( b.obj === item ) ) {
			return null;
		}
		return { op: n.operator, field: a.field };
	} ).filter( Boolean );
	const leaves = compares.filter( ( c ) => [ '!==', '!=' ].includes( c.op ) && c.field === idKey );
	if ( ! leaves.length ) {
		return { why: `the list ${ bare( list ) } does not leave the shown product out (no ${ item }.${ idKey } !== …)` };
	}
	const same = compares.filter( ( c ) => [ '===', '==' ].includes( c.op ) && c.field !== idKey );
	if ( same.length > 1 ) {
		return { why: `the list ${ bare( list ) } keeps products sharing ${ same.length } fields (${ same.map( ( c ) => c.field ).join( ', ' ) }), and a collection shares one` };
	}
	const others = inside.length - leaves.length - same.length;
	if ( others > 0 ) {
		return { why: `the list ${ bare( list ) } filters on ${ others } other comparison(s) a collection cannot hold` };
	}
	return { field: same[ 0 ]?.field ?? null, count, counts };
}

// The taxonomy a record field becomes in the catalogue: the brand, a facet's attribute, the category, or null.
export function taxonomyOf( catalogue, field ) {
	if ( 'brand' === field && ( catalogue?.products || [] ).some( ( p ) => p.brand ) ) {
		return 'product_brand';
	}
	const facet = ( catalogue?.facets || [] ).find( ( f ) => f.field === field );
	if ( facet?.slug ) {
		return `pa_${ facet.slug }`;
	}
	return [ 'category', 'categories', 'cat' ].includes( field ) ? 'product_cat' : null;
}

// The words a section draws around the shared term ("More from Ray-Ban" from `'More from ' + cur.brand`, "See all {{ cur.brand }}"):
// { before, after } when the element's whole words are one value made of the shown record's `field` with fixed words around it, or null.
export function termWords( L, e, roots, field ) {
	const holes = holesOf( e?.srcOwnText );
	if ( 1 !== holes.length ) {
		return null;
	}
	const own = String( e.srcOwnText );
	const [ pre, post ] = own.split( /\{\{[^}]*\}\}/ );
	const onRecord = ( obj ) => 'Identifier' === obj?.type && [ ...declsOf( L, obj.name ) ].some( ( d ) => roots.has( d ) );
	const parts = holes[ 0 ].split( '.' );
	if ( 2 === parts.length && parts[ 1 ] === field && [ ...declsOf( L, parts[ 0 ] ) ].some( ( d ) => roots.has( d ) ) ) {
		return { before: pre, after: post };
	}
	if ( pre.trim() || post.trim() ) {
		return null;
	}
	// A value of fixed words joined to the field: `'More from ' + cur.brand` (string literals and one member of the shown record).
	const values = valuesOf( L, holes[ 0 ] ).map( ( v ) => settle( L, v ) );
	if ( 1 !== values.length ) {
		return null;
	}
	const flat = [];
	const walk = ( n ) => ( 'BinaryExpression' === n?.type && '+' === n.operator ? ( walk( n.left ), walk( n.right ) ) : flat.push( n ) );
	walk( values[ 0 ] );
	const at = flat.findIndex( ( n ) => 'MemberExpression' === n?.type && ! n.computed && n.property?.name === field && onRecord( n.object ) );
	if ( at < 0 || flat.some( ( n, i ) => i !== at && 'StringLiteral' !== n?.type ) ) {
		return null;
	}
	const text = ( list ) => list.map( ( n ) => n.value ).join( '' );
	return { before: text( flat.slice( 0, at ) ), after: text( flat.slice( at + 1 ) ) };
}

// The section around a related list that shares a term: its words naming the term are bound to the shown product's term (the brand
// binding with the draft's words around it, a link's address to the brand's page), and the section is hidden when the collection
// finds no products (sgsConditionCollectionQueryId, includes/conditional-visibility.php: the section renders after its collection, so
// the result is known), as the draft draws it only when the term has other products. The section is the lowest element holding the
// list and such words and no other loop. Returns { bound, section, notes }.
export function sectionWords( { L, index, roots, tree, holder, field, tax, queryId } ) {
	const key = 'brand' === field && 'product_brand' === tax ? 'brand' : ( /^pa_/.test( tax || '' ) ? `attribute.${ tax }` : null );
	if ( ! key ) {
		return { bound: [], section: null, notes: [] };
	}
	const words = index.elements.filter( ( e ) => 'Root' === e.template && Object.values( e.visible || {} ).some( Boolean ) && ! index.within( e.key, holder ) ).map( ( e ) => ( { e, w: termWords( L, e, roots, field ) } ) ).filter( ( x ) => x.w );
	const section = index.chain( holder ).slice( 1 ).find( ( k ) => words.some( ( x ) => index.within( x.e.key, k ) ) );
	const mine = section ? words.filter( ( x ) => index.within( x.e.key, section ) ) : [];
	const notes = [];
	const bound = [];
	for ( const { e, w } of mine ) {
		const at = treeNodes( tree ).find( ( r ) => refKey( r.node ) === e.key );
		const attr = at ? wordsSetting( at.node, e ) : null;
		if ( ! attr ) {
			notes.push( `${ e.key } shows the shared ${ field } among the section's words, and ${ at ? `${ at.node.name } holds no single setting with them` : 'no node of its own' }` );
			continue;
		}
		const meta = at.node.attributes.metadata || {};
		const bindings = { ...( meta.bindings || {} ), [ attr ]: { source: 'sgs-product/field', args: { key, ...( w.before ? { before: w.before } : {} ), ...( w.after ? { after: w.after } : {} ) } } };
		'brand' === key && 'a' === e.tag && Object.hasOwn( blockSchema( at.node.name ) || {}, 'url' ) && ( bindings.url = { source: 'sgs-product/field', args: { key: 'brand_url' } } );
		at.node.attributes.metadata = { ...meta, bindings };
		bound.push( `${ e.key } ${ attr } <- ${ key }${ w.before ? ` after "${ w.before }"` : '' }${ w.after ? ` before "${ w.after }"` : '' }${ bindings.url ? ' (url <- brand_url)' : '' }` );
	}
	const sectionNode = section ? treeNodes( tree ).find( ( r ) => refKey( r.node ) === section ) : null;
	if ( sectionNode && bound.length ) {
		sectionNode.node.attributes.sgsConditionCollectionQueryId = queryId;
	} else if ( bound.length ) {
		notes.push( `the section around ${ holder } has no node of its own, so it is not hidden when the collection finds nothing` );
	}
	return { bound, section: sectionNode && bound.length ? section : null, notes };
}

// The minimum card width per device, as { tier: 'NNNpx' } with a blank tier left out where it equals the one above, from each tier's
// read ({ value } or { why }); a tier with no read takes the one above.
function cardMinWidthOf( reads, gridNotes ) {
	const cardMinWidth = {};
	let above = null;
	for ( const [ name, tier ] of [ [ 'Desktop', 'desktop' ], [ 'Tablet', 'tablet' ], [ 'Mobile', 'mobile' ] ] ) {
		const read = reads[ name ];
		read.why && gridNotes.push( `no minimum card width at ${ tier }: ${ read.why }` );
		const value = read.why ? above : `${ read.value }px`;
		value !== above && ( cardMinWidth[ tier ] = value );
		above = value;
	}
	return cardMinWidth;
}

// The space between the related cards per device, as { tier: 'NNpx' } with a blank tier left out where it equals the one above: the
// first two cards of the first row at each width, as lib/grid-track.mjs::gridAt reads them (the same read the shop's gap setting
// takes). A tier whose gap is not read (fewer than two cards, or beyond the theme's range) takes the one above.
export function cardGapOf( index, loop ) {
	const g = gridOf( { index, listing: index.byKey.get( loop.holder ) } );
	const gap = {};
	let above = null;
	for ( const [ name, tier ] of [ [ 'Desktop', 'desktop' ], [ 'Tablet', 'tablet' ], [ 'Mobile', 'mobile' ] ] ) {
		const r = g.tiers[ name ];
		const value = ! r.why && null !== r.colGap && r.colGap >= 0 && r.colGap <= GAP_MAX ? `${ r.colGap }px` : above;
		value !== above && ( gap[ tier ] = value );
		above = value;
	}
	return gap;
}

// How many cards show per device, as { tier: n } (0 shows every card, so a tier that goes back to the page size reads 0), with a
// tier left out where it equals the one above. `counts`: the number the draft draws at each width, `perPage` the page size, which is
// the largest of them. {} where the draft draws the same number at every width.
export function visibleCardsOf( counts, perPage ) {
	const out = {};
	let above = perPage;
	for ( const [ tier, width ] of [ [ 'desktop', GRID_TIERS[ 0 ][ 1 ] ], [ 'tablet', GRID_TIERS[ 1 ][ 1 ] ], [ 'mobile', GRID_TIERS[ 2 ][ 1 ] ] ] ) {
		const n = counts?.[ width ];
		if ( n && n !== above ) {
			out[ tier ] = n < perPage ? n : 0;
			above = n;
		}
	}
	return out;
}

// The far end of each device from the width it is read at.
const DEVICE_END = { Desktop: 1024, Tablet: 1023, Mobile: 767 };

// The holder's width in a `viewport` the draft was not read at, worked out from the read at `width`: the viewport less the side padding
// of every box round it, and no wider than a box the draft caps and centres. null where a box shares its row, as no width follows then.
export function holderWidthAt( index, holder, width, viewport ) {
	const chain = [];
	for ( let e = holder; e; e = index.byKey.get( e.parentKey ) ) {
		chain.unshift( e );
	}
	let room = viewport;
	let inside = null;
	for ( const e of chain ) {
		const box = e.box?.[ width ];
		if ( ! box ) {
			return null;
		}
		if ( inside ) {
			const short = inside.w - box.w;
			if ( short > 8 && Math.abs( box.x - inside.x - short / 2 ) > 4 ) {
				return null;
			}
			room = short > 8 ? Math.min( room, box.w ) : room - short;
		}
		if ( e !== holder ) {
			const side = ( p ) => parseFloat( e.resolved?.[ width ]?.[ p ] ) || 0;
			room -= side( 'padding-left' ) + side( 'padding-right' );
			inside = { x: box.x + side( 'padding-left' ), w: box.w - side( 'padding-left' ) - side( 'padding-right' ) };
		}
	}
	return Math.round( room );
}

// A fixed grid's minimum for one device, held to every width of it: `read` (lib/grid-track.mjs::minWidthAt at the width read) where it
// also gives the count at `end`, the roundest minimum that does both where it does not, and `read` with a note where none does.
function acrossDevice( read, tier, end, name, gridNotes ) {
	if ( read.why ) {
		return read;
	}
	const device = name.toLowerCase();
	if ( null === end ) {
		gridNotes.push( `the minimum card width at ${ device } is the read width's: the grid shares its row, so its width elsewhere on that device is not known` );
		return read;
	}
	const lo = minInterval( Math.max( tier.W, end ), read.columns, tier.colGap )[ 0 ];
	const hi = minInterval( Math.min( tier.W, end ), read.columns, tier.colGap )[ 1 ];
	if ( lo > hi ) {
		gridNotes.push( `no single minimum card width gives ${ read.columns } columns across every ${ device } width (the grid is ${ Math.min( tier.W, end ) }px to ${ Math.max( tier.W, end ) }px wide): the read width's is kept` );
		return read;
	}
	return read.value >= lo && read.value <= hi ? read : { ...read, value: roundest( lo, hi ) };
}

// The columns the draft's grid gives the related list, read from the holder's own grid (lib/grid-track.mjs):
//   - an auto-fill grid (repeat(auto-fill, minmax(<minimum>, 1fr))) is the collection's minimum card width per device
//     (`sgsCardMinWidth`, a tier equal to the one above left blank so it inherits) and its desktop track count, however few cards the
//     list draws: the tracks are counted from the card's own width, never from the cards in the row;
//   - a fixed grid (repeat(n, ...)) is its n columns, unless the row holds a different number of cards at another width (a grid the
//     draft re-declares per device, which the one static style cannot show): then the minimum card width that gives each width's
//     count is written the same way, so the row keeps each device's count from that device's narrowest width to its widest;
//   - a holder with no grid template of its own is the cards the first row draws at 1440, as the list shows no more.
// Returns { columns, cardMinWidth, gridNotes }.
function columnsOf( index, loop ) {
	const listing = index.byKey.get( loop.holder );
	const g = gridOf( { index, listing } );
	const sized = ( name ) => ( 'auto' === g.kind ? minWidthAt( g, name, { sparse: true } ) : { why: 'the draft\'s grid declares no minimum card width' } );
	const reads = Object.fromEntries( GRID_TIERS.map( ( [ name ] ) => [ name, sized( name ) ] ) );
	const gridNotes = [];
	if ( 'fixed' === g.kind ) {
		// The same read as an auto-fill grid's, with no declared minimum: the columns each width draws.
		const own = Object.fromEntries( GRID_TIERS.map( ( [ name ] ) => [ name, minWidthAt( { ...g, kind: 'auto', declaredMin: null }, name, { sparse: true } ) ] ) );
		const counts = Object.values( own ).map( ( r ) => r.columns );
		if ( ! Object.values( own ).some( ( r ) => r.why ) && new Set( counts ).size > 1 ) {
			const held = Object.fromEntries( GRID_TIERS.map( ( [ name, width ] ) => [ name, acrossDevice( own[ name ], g.tiers[ name ], holderWidthAt( index, listing, width, DEVICE_END[ name ] ), name, gridNotes ) ] ) );
			const cardMinWidth = cardMinWidthOf( held, gridNotes );
			gridNotes.push( `the draft's fixed grid holds ${ counts.join( ', ' ) } columns at 1440, 768 and 375: writes the minimum card width per device that gives each (${ JSON.stringify( cardMinWidth ) })` );
			return { columns: own.Desktop.columns, cardMinWidth, gridNotes };
		}
		return { columns: g.fixedCount, cardMinWidth: null, gridNotes };
	}
	if ( 'auto' === g.kind && ! reads.Desktop.why ) {
		const cardMinWidth = cardMinWidthOf( reads, gridNotes );
		gridNotes.push( `writes the draft grid's minimum card width per device (${ JSON.stringify( cardMinWidth ) }): ${ reads.Desktop.evidence }` );
		return { columns: reads.Desktop.columns, cardMinWidth, gridNotes };
	}
	'auto' === g.kind && gridNotes.push( `no minimum card width: ${ reads.Desktop.why }` );
	const first = index.byKey.get( loop.copies[ 0 ] );
	const top = first?.box?.[ 1440 ]?.y;
	return { columns: Math.max( 1, loop.copies.filter( ( k ) => undefined !== top && Math.abs( ( index.byKey.get( k )?.box?.[ 1440 ]?.y ?? NaN ) - top ) <= 1 ).length ), cardMinWidth: null, gridNotes };
}

export function place( ctx, piece ) {
	const { key, tree } = ctx;
	const note = ( why ) => ( { notes: [ `${ key }: piece "${ piece.id }": ${ why }` ] } );
	const index = inventoryIndex( ctx.inventory );
	const L = draftLogic( ctx.draftSource );
	if ( ! index.elements.length || ! L ) {
		return note( `no related list is read: the surface has ${ index.elements.length ? 'no draft logic' : 'no inventory' }` );
	}
	const idKey = ctx.catalogue?.source?.idKey || 'id';
	// Each loop of the surface's own markup: its list, its copies (the outermost element of each copy) and the holder of those.
	const loops = new Map();
	for ( const e of index.elements.filter( ( x ) => 'Root' === x.template && shown( x ) ) ) {
		const loop = loopOf( e );
		const up = index.byKey.get( e.parentKey );
		if ( loop && loopOf( up )?.tpl !== loop.tpl ) {
			const at = loops.get( loop.tpl ) || { list: loop.list, copies: [], holder: e.parentKey };
			at.copies.push( e.key );
			loops.set( loop.tpl, at );
		}
	}
	const placed = [];
	const notes = [];
	for ( const loop of loops.values() ) {
		const rel = relatedList( L, loop.list, idKey );
		if ( rel.why ) {
			continue;
		}
		const where = `the related list ${ bare( loop.list ) } (${ loop.holder })`;
		const tax = rel.field ? taxonomyOf( ctx.catalogue, rel.field ) : null;
		if ( rel.field && ! tax ) {
			notes.push( `${ key }: piece "${ piece.id }": ${ where } keeps products sharing their ${ rel.field }, which the catalogue makes no taxonomy, so it stays as drawn` );
			continue;
		}
		if ( index.children( loop.holder ).some( ( k ) => ! loop.copies.includes( k ) ) ) {
			notes.push( `${ key }: piece "${ piece.id }": ${ where } holds more than its cards, so it stays as drawn` );
			continue;
		}
		const nodes = nodesWithin( tree, index, [ loop.holder ] );
		if ( ! nodes.length || nodes.some( ( r ) => r.list !== nodes[ 0 ].list ) || nodes.some( ( r ) => countBlocks( [ r.node ], piece.block ) ) ) {
			notes.push( `${ key }: piece "${ piece.id }": ${ where } has ${ nodes.length ? 'nodes in more than one place' : 'no node' }, so it stays as drawn` );
			continue;
		}
		const { columns, cardMinWidth, gridNotes } = columnsOf( index, loop );
		// The space between the cards and the number the draft draws at each width (a list cut to `m ? 2 : 3` draws two at 375).
		const cardGap = cardGapOf( index, loop );
		const counts = drawnCounts( index, loop.copies, rel.count ) ?? rel.counts;
		const visibleCards = visibleCardsOf( counts, rel.count );
		Object.keys( cardGap ).length && gridNotes.push( `writes the space between the cards per device (${ JSON.stringify( cardGap ) }), as the draft's first row measures at each width` );
		Object.keys( visibleCards ).length && gridNotes.push( `writes the number of cards shown per device (${ JSON.stringify( visibleCards ) }), the count the draft draws at each width` );
		! counts && gridNotes.push( 'the count is not decided at each width (the draft draws fewer cards than its list is cut to, and its code\'s condition is not a comparison of the window\'s width), so every width shows the page size' );
		// The card is read at the root of the card the first copy mounts (lib/template-piece-draft.mjs::mountedRoot), and stands for
		// every product the collection lists (`itemTemplate`), each drawn with its one set of settings (`eachRecord`), so Fill never
		// takes one product's variant for it.
		// The minimum card width and the space between the cards paint (R-47-10), so they travel as `decided`, which Fill writes as it stands.
		const decided = {
			...( cardMinWidth ? { sgsCardMinWidth: cardMinWidth } : {} ),
			...( Object.keys( cardGap ).length ? { sgsCardGap: cardGap } : {} ),
		};
		const node = {
			name: piece.block,
			attributes: {
				queryId: 0,
				query: { inherit: false, perPage: rel.count, pages: 1, offset: 0, postType: 'product', isProductCollectionBlock: true },
				tagName: 'div',
				displayLayout: { type: 'flex', columns: Math.min( columns, rel.count ), shrinkColumns: true },
				...( Object.keys( visibleCards ).length ? { sgsVisibleCards: visibleCards } : {} ),
				...( tax ? { sgsSameTermAs: tax } : { collection: RELATED_COLLECTION } ),
			},
			...( Object.keys( decided ).length ? { decided } : {} ),
			innerBlocks: [ { name: 'woocommerce/product-template', attributes: {}, innerBlocks: [ { name: 'sgs/product-card', attributes: { sourceMode: 'wc-product' }, innerBlocks: [], draftRef: { tpl: mountedRoot( index, loop.copies[ 0 ] ) }, itemTemplate: true, eachRecord: true } ] } ],
		};
		const list = nodes[ 0 ].list;
		const at = Math.min( ...nodes.map( ( r ) => list.indexOf( r.node ) ) );
		nodes.forEach( ( r ) => list.splice( list.indexOf( r.node ), 1 ) );
		list.splice( at, 0, node );
		// The section's words naming the shared term follow the shown product, and the section hides with an empty collection.
		const roots = tax && ctx.productFields ? recordRoots( L, index, ctx.productFields ) : null;
		const queryId = Number( /\/(\d+)#/.exec( loop.holder )?.[ 1 ] ) || 0;
		const words = roots ? sectionWords( { L, index, roots, tree, holder: loop.holder, field: rel.field, tax, queryId } ) : { bound: [], section: null, notes: [] };
		words.section && ( node.attributes.queryId = queryId );
		notes.push( ...words.notes.map( ( x ) => `${ key }: piece "${ piece.id }": ${ x }` ) );
		placed.push( { id: piece.id, block: piece.block, at: `${ loop.holder }, in place of ${ nodes.map( ( r ) => refKey( r.node ) ).join( ', ' ) }`, run: [ loop.holder ], list: bare( loop.list ), ...( tax ? { sameTermAs: tax } : { collection: RELATED_COLLECTION } ), perPage: rel.count, columns: node.attributes.displayLayout.columns, ...( cardMinWidth ? { cardMinWidth } : {} ), ...( Object.keys( cardGap ).length ? { cardGap } : {} ), ...( Object.keys( visibleCards ).length ? { visibleCards } : {} ), ...( words.bound.length ? { words: words.bound, hidesWith: words.section } : {} ) } );
		notes.push( ...gridNotes.map( ( x ) => `${ key }: piece "${ piece.id }": ${ where }: ${ x }` ) );
		notes.push( `${ key }: piece "${ piece.id }": ${ where } lists ${ tax ? `the products sharing the shown product's ${ rel.field } (sgsSameTermAs ${ tax })` : 'the other products (WooCommerce\'s Related Products collection)' }, ${ rel.count } at most, as product cards` );
	}
	if ( ! placed.length && ! notes.length ) {
		return note( 'the draft draws no list of the other products' );
	}
	return placed.length ? { tree, placed, notes } : { notes };
}
