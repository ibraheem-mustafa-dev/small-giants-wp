// An inline pick builder on a page that is not a WooCommerce page (data/skeleton-decisions.json `rules.pickBuilder`): a part of
// the page whose loops of choices show every choice of one product of the draft catalogue that has a pick group (a choice the
// shopper picks several of to fill a pack: sites/<client>/build/catalogue.json `picks`, Spec 48 FR-48-92), together with the
// control that adds to the basket, is that product's buy box in Pick a set mode (Spec 27 FR-27-PS1), bound to the product the
// site build made for it (a carried id: lib/skeleton-carried.mjs::carriedIds `product`). The buy box draws the groups, the
// pack tiles, the running summary and the add button from the product's own attributes and flags, which the catalogue step
// writes (lib/site-build-catalogue-php.mjs), so the draft's pieces are absorbed into it.
//
// Found by structure and by the catalogue, never by a draft's words:
//   - a loop shows one group of the product when each of its items shows exactly one of the group's terms (the item's or one
//     of its elements' own words are the term) and every term is shown once;
//   - every group of the product (its attributes and its pick groups) is shown by exactly one loop, or the product is not
//     built here (a note names the groups no loop shows);
//   - the add control is the element outside the loops whose own click handler or literal words add to the basket
//     (rules.choiceFlow.addToBag), the one nearest the loops;
//   - the region is the smallest element holding the loops and the add control. Each loop and the add control own a piece:
//     the largest element holding them below the region that holds no other piece. An element outside every piece that holds
//     no piece itself keeps its own blocks (the builder's heading and lead). With none, the region is the buy box; else the
//     first piece is, and the other pieces are absorbed into it.
// A group whose every option shows an amount beneath its own name takes the picker's tile look (rules.pickBuilder.styles). A group
// drawn as words only draws no colour dot (rules.pickBuilder.noSwatch).
// A piece's literal words (outside its loop) are its group's heading and hint (rules.pickBuilder.headings); the add control's
// literal words are the button's label; a builder that shows no picture hides the buy box's gallery. The groups' draft order
// is the buy box's group order (rules.pickBuilder.order) where it differs from the box's own (the product's attributes, then
// its pick groups). A builder draws a price row when an element of the region whose words are an amount alone lies outside
// every loop and every control (a pack tile's price and the add button's total are inside controls), and a price ladder when
// such an amount repeats in a loop that shows no group; without one the box hides its own (rules.pickBuilder.noPriceRow,
// noLadder), the same test part-look's `loose-price` applies to a product page. Pure: the inventory model and the catalogue
// in, the verdicts out.
import { specHit } from './skeleton-facts.mjs';
import { SHOP_TEMPLATES, loopOf } from './skeleton-product-tile.mjs';
import { MEDIA_SELF_TAGS } from './skeleton-part-slots.mjs';
import { handlerNamed } from './skeleton-picture-tiles.mjs';
import { SERVED_ROOT } from './key-space.mjs';
import { templateByTpl } from './template-piece-draft.mjs';

const norm = ( s ) => String( s ?? '' ).normalize( 'NFKC' ).replace( /\s+/g, ' ' ).trim().toLowerCase();
const shown = ( e ) => Object.values( e.visible || {} ).some( Boolean );
// An amount of money in words (`£19.35`, `19.35 €`).
const AMOUNT = /[£$€]\s?\d|\d\s?[£$€]/;
// Words that are an amount alone (lib/fill-part-look-page.mjs's `currency` text).
const MONEY = /^[-−+]?\s?(?:[£$€]\s?\d[\d.,]*|\d[\d.,]*\s?[£$€])$/;
// The tags a shopper acts on: an element inside one is part of a control.
const CONTROL_TAGS = new Set( [ 'button', 'a', 'label', 'select', 'summary', 'input' ] );
// An element's own words as the draft writes them, not a value the logic prints.
const literal = ( e ) => ( norm( e.words ) && ! /\{\{/.test( e.srcOwnText ?? '' ) ? String( e.words ).replace( /\s+/g, ' ' ).trim() : '' );
// The click handler on the element's own tag, never one of its children's (a snippet cut short inside the tag is all tag).
const ownHandler = ( e ) => handlerNamed( { snippet: /^<[^>]*>?/.exec( e.snippet || '' )?.[ 0 ] || '' } );

// The catalogue products a surface's pick builder may be: the kept products with a pick group, each with its groups' terms
// (its attributes, then its pick groups), or null on a surface where no builder is a buy box (a WooCommerce surface, or no
// catalogue).
export function builderProducts( { catalogue, template = null, commerce = null } ) {
	if ( ! catalogue?.products?.length || commerce?.role || SHOP_TEMPLATES.includes( template ) ) {
		return null;
	}
	const dropped = new Set( catalogue.dropped || [] );
	return catalogue.products.filter( ( p ) => ! dropped.has( p.draftId ) && p.picks?.length ).map( ( p ) => ( {
		draftId: p.draftId,
		name: p.name,
		groups: [ ...( p.attributes || [] ), ...p.picks ].map( ( g ) => ( { slug: g.slug, label: g.label, terms: ( g.options || [] ).map( ( o ) => String( o.term ?? o.value ) ) } ) ),
	} ) );
}

// The words the draft's template writes in and on an element of the inventory, whatever state shows them (its text and its
// attributes; a comment and a script are neither); null where the template holds no such element. `byTpl`: templateByTpl's map.
function templateWords( byTpl, e ) {
	const node = SERVED_ROOT === e.template ? byTpl.get( Number( e.tpl ) ) : null;
	const walk = ( n ) => ( n.tag ? [ ...Object.values( n.attrs ), ...n.children.flatMap( walk ) ] : [ n.text ] );
	return node && [ e.tag, e.srcTag ].includes( node.tag ) ? walk( node ).join( ' ' ) : null;
}

// { anchors: Map( key -> { draftId, name, attributes, reason } ), absorbed: Map( key -> anchor key ), notes: [ text ] } for one
// surface. `products` is builderProducts's list (null: none), `rule` rules.pickBuilder, `add` rules.choiceFlow.addToBag, `source`
// the text of the surface's draft file (null: not read).
export function pickBuilders( { m, products, rule, add, source = null } ) {
	const anchors = new Map();
	const absorbed = new Map();
	const notes = [];
	if ( ! products?.length || ! rule ) {
		return { anchors, absorbed, notes };
	}
	const order = new Map( m.els.map( ( e, i ) => [ e.key, i ] ) );
	const kidsOf = new Map();
	m.els.forEach( ( e ) => ( kidsOf.get( e.parentKey ) || kidsOf.set( e.parentKey, [] ).get( e.parentKey ) ).push( e ) );
	const kids = ( e ) => kidsOf.get( e.key ) || [];
	const below = ( e ) => kids( e ).flatMap( ( k ) => [ k, ...below( k ) ] );
	const chain = ( e ) => {
		const out = [];
		for ( let p = e; p; p = m.byKey[ p.parentKey ] ) {
			out.push( p );
		}
		return out;
	};
	const within = ( e, a ) => chain( e ).includes( a );
	const common = ( list ) => list.map( chain ).reduce( ( acc, c ) => acc.filter( ( x ) => c.includes( x ) ) )[ 0 ] ?? null;
	// The picker offers Undo once a new pick replaces an older one, so the page at rest never shows it: the draft's template,
	// which holds every state's words, is asked for the builder's own element (rule.undo). One that says it nowhere inside draws no
	// way to undo a pick, and the block's Custom CSS hides the row; with no template element to read, the block keeps its default.
	const byTpl = rule.undo ? templateByTpl( source ) : new Map();
	const noUndo = ( region ) => {
		const words = templateWords( byTpl, region );
		return null !== words && ! new RegExp( rule.undo.words, 'i' ).test( words );
	};

	// The loops: each loop's items, the elements of the loop whose parent is not of it.
	const loops = new Map();
	m.els.filter( ( e ) => shown( e ) && loopOf( e ) && loopOf( m.byKey[ e.parentKey ] || {} ) !== loopOf( e ) ).forEach( ( e ) => ( loops.get( loopOf( e ) ) || loops.set( loopOf( e ), [] ).get( loopOf( e ) ) ).push( e ) );
	const wordsOf = ( item ) => new Set( [ item, ...below( item ) ].map( ( x ) => norm( x.words ) ).filter( Boolean ) );
	// The loop showing a group: each item one of its terms, each term once.
	const showing = ( g ) => [ ...loops ].filter( ( [ , items ] ) => {
		if ( items.length !== g.terms.length ) {
			return false;
		}
		const hits = items.map( ( it ) => g.terms.filter( ( t ) => wordsOf( it ).has( norm( t ) ) ) );
		return hits.every( ( h ) => 1 === h.length ) && new Set( hits.map( ( h ) => norm( h[ 0 ] ) ) ).size === g.terms.length;
	} ).map( ( [ k, items ] ) => ( { loop: k, items } ) );

	const inLoop = new Set( [ ...loops.values() ].flat().flatMap( ( it ) => [ it, ...below( it ) ] ).map( ( x ) => x.key ) );
	const adders = m.els.filter( ( e ) => shown( e ) && ! inLoop.has( e.key ) && ( specHit( add?.handlers, ownHandler( e ) ) || specHit( add?.words, literal( e ) ) ) );
	const taken = new Set();
	for ( const p of products ) {
		const found = p.groups.map( ( g ) => ( { g, hits: showing( g ) } ) );
		const shownGroups = found.filter( ( f ) => 1 === f.hits.length );
		if ( ! shownGroups.length ) {
			continue;
		}
		if ( shownGroups.length < found.length ) {
			notes.push( `the loops show part of "${ p.name }" (${ p.draftId }), but no single loop shows its ${ found.filter( ( f ) => 1 !== f.hits.length ).map( ( f ) => f.g.label || f.g.slug ).join( ', ' ) }: the builder stays the draft's own blocks` );
			continue;
		}
		const items = shownGroups.flatMap( ( f ) => f.hits[ 0 ].items );
		const around = common( items );
		const adder = adders.map( ( a ) => ( { a, at: common( [ around, a ] ) } ) ).sort( ( x, y ) => chain( y.at ).length - chain( x.at ).length )[ 0 ]?.a;
		if ( ! adder ) {
			notes.push( `the loops show every choice of "${ p.name }" (${ p.draftId }), but no control beside them adds to the basket: the builder stays the draft's own blocks` );
			continue;
		}
		const region = common( [ around, adder ] );
		if ( taken.has( region.key ) ) {
			continue;
		}
		taken.add( region.key );
		// Each piece's start: a loop's first item, and the add control. Its box: the largest element below the region holding it
		// and no other piece.
		const starts = [ ...shownGroups.map( ( f ) => ( { group: f.g, at: f.hits[ 0 ].items[ 0 ], items: f.hits[ 0 ].items } ) ), { group: null, at: adder, items: [ adder ] } ];
		const boxOf = ( s ) => {
			let box = s.items.length > 1 ? common( s.items ) : s.at;
			const others = starts.filter( ( o ) => o !== s ).flatMap( ( o ) => o.items );
			while ( box.parentKey && m.byKey[ box.parentKey ] !== region && box !== region && ! others.some( ( x ) => within( x, m.byKey[ box.parentKey ] ) ) ) {
				box = m.byKey[ box.parentKey ];
			}
			return box;
		};
		const pieces = starts.map( ( s ) => ( { ...s, box: boxOf( s ) } ) );
		const boxes = new Set( pieces.map( ( x ) => x.box ) );
		const frames = new Set( [ ...boxes ].flatMap( ( b ) => chain( b ).slice( 1, chain( b ).indexOf( region ) + 1 ) ) );
		// A frame below the region holding only pieces is one piece (a side column holding the pack tiles and the add control).
		for ( let merged = true; merged; ) {
			const whole = [ ...frames ].find( ( f ) => f !== region && kids( f ).every( ( k ) => boxes.has( k ) ) );
			merged = !! whole && ( kids( whole ).forEach( ( k ) => boxes.delete( k ) ), boxes.add( whole ), frames.delete( whole ) );
		}
		const still = [ ...frames ].flatMap( kids ).filter( ( k ) => ! boxes.has( k ) && ! frames.has( k ) );
		const ordered = [ ...boxes ].sort( ( x, y ) => order.get( x.key ) - order.get( y.key ) );
		const anchor = still.length ? ordered[ 0 ] : region;
		const inside = [ ...boxes ].flatMap( ( b ) => [ b, ...below( b ) ] );
		const attributes = { ...( rule.attributes || {} ) };
		noUndo( region ) && Object.assign( attributes, { sgsCustomCss: rule.undo.css, sgsCustomCssNote: rule.undo.note } );
		inside.some( ( x ) => MEDIA_SELF_TAGS.has( x.tag ) ) || Object.assign( attributes, rule.noPicture || {} );
		const label = literal( adder ) || below( adder ).map( literal ).filter( Boolean ).join( ' ' );
		label && rule.label && ( attributes[ rule.label ] = label );
		// A button whose shown words carry an amount (the logic prints the total into it) shows the price on the buy box's button.
		rule.showPrice && AMOUNT.test( [ adder, ...below( adder ) ].map( ( x ) => x.words ?? '' ).join( ' ' ) ) && ( attributes[ rule.showPrice ] = true );
		// Each group's heading and hint: the literal words of its piece outside its loop, in the draft's order.
		const headings = Object.fromEntries( pieces.filter( ( x ) => x.group ).flatMap( ( x ) => {
			const loopEls = new Set( x.items.flatMap( ( it ) => [ it, ...below( it ) ] ) );
			const words = [ x.box, ...below( x.box ) ].filter( ( d ) => ! loopEls.has( d ) ).map( literal ).filter( Boolean );
			return words.length ? [ [ `${ rule.taxonomyPrefix }${ x.group.slug }`, { text: words[ 0 ], hint: words[ 1 ] ?? '' } ] ] : [];
		} ) );
		rule.headings && Object.keys( headings ).length && ( attributes[ rule.headings ] = headings );
		// A group whose every option shows an amount beneath its own name is drawn as tiles; a group not listed keeps the box's picker style.
		const under = ( a, b ) => Object.keys( a.box || {} ).some( ( w ) => a.box[ w ]?.h > 0 && b.box?.[ w ]?.h > 0 && b.box[ w ].y >= a.box[ w ].y + a.box[ w ].h - 1 );
		const tiled = ( x ) => x.items.length > 0 && x.items.every( ( it ) => {
			const els = [ it, ...below( it ) ];
			const name = els.find( ( d ) => x.group.terms.some( ( t ) => norm( t ) === norm( d.words ) ) );
			return name && els.some( ( d ) => AMOUNT.test( d.words ?? '' ) && under( name, d ) );
		} );
		const styles = Object.fromEntries( pieces.filter( ( x ) => x.group && tiled( x ) ).map( ( x ) => [ `${ rule.taxonomyPrefix }${ x.group.slug }`, 'tile' ] ) );
		rule.styles && Object.keys( styles ).length && ( attributes[ rule.styles ] = styles );
		// A group drawn as words only (no option holds an element without letters or digits: a dot, a tick, a picture, an icon) draws no colour dot.
		const marked = ( x ) => x.items.some( ( it ) => below( it ).some( ( d ) => ! /[\p{L}\p{N}]/u.test( d.words ?? '' ) && ! kids( d ).length ) );
		const plain = pieces.filter( ( x ) => x.group && ! tiled( x ) && ! marked( x ) ).map( ( x ) => `${ rule.taxonomyPrefix }${ x.group.slug }` );
		rule.noSwatch && plain.length && ( attributes[ rule.noSwatch ] = plain );
		// Where one group's options draw a tick, a group of dots holding none (no tick glyph, no drawing) draws no tick.
		const holds = ( x, test ) => x.items.some( ( it ) => [ it, ...below( it ) ].some( test ) );
		const glyph = ( d ) => /[\u2713\u2714\u2705]/u.test( d.words ?? '' );
		const dotted = pieces.filter( ( x ) => x.group && ! tiled( x ) && marked( x ) );
		const unticked = dotted.filter( ( x ) => ! holds( x, ( d ) => glyph( d ) || 'svg' === d.tag ) ).map( ( x ) => `${ rule.taxonomyPrefix }${ x.group.slug }` );
		rule.noTick && unticked.length && dotted.some( ( x ) => holds( x, glyph ) ) && ( attributes[ rule.noTick ] = unticked );
		// The groups in the draft's order, written only where the box's own order (the product's attributes, then its pick
		// groups) differs.
		const key = ( g ) => `${ rule.taxonomyPrefix }${ g.slug }`;
		const drawn = pieces.filter( ( x ) => x.group ).sort( ( a, b ) => order.get( a.at.key ) - order.get( b.at.key ) ).map( ( x ) => key( x.group ) );
		rule.order && drawn.join( '|' ) !== p.groups.map( key ).filter( ( k ) => drawn.includes( k ) ).join( '|' ) && ( attributes[ rule.order ] = drawn );
		// Headings that carry a running number in the drawn order are the box's own numbering: the switch prints it and the
		// words are saved without it, so a product with fewer groups still counts from 1. Any other numbering stays typed.
		const bare = drawn.map( ( k, i ) => headings[ k ]?.text.match( new RegExp( `^${ i + 1 }\\s*·\\s*(.+)$` ) )?.[ 1 ] );
		if ( rule.numbers && drawn.length && bare.every( Boolean ) ) {
			attributes[ rule.numbers ] = true;
			drawn.forEach( ( k, i ) => ( headings[ k ].text = bare[ i ] ) );
		}
		// The amounts the builder shows outside every control: a lone one is a price row, one repeated in a loop that shows no
		// group a price ladder.
		const upTo = ( e ) => chain( e ).slice( 0, chain( e ).indexOf( region ) + 1 );
		const inControl = ( e ) => upTo( e ).some( ( x ) => CONTROL_TAGS.has( x.tag ) || ownHandler( x ) );
		const prices = [ region, ...below( region ) ].filter( ( x ) => shown( x ) && MONEY.test( String( x.words ?? '' ).replace( /\s+/g, ' ' ).trim() ) && ! inControl( x ) );
		const groupLoops = new Set( shownGroups.map( ( f ) => f.hits[ 0 ].loop ) );
		rule.noPriceRow && ! prices.some( ( x ) => ! loopOf( x ) ) && Object.assign( attributes, rule.noPriceRow );
		rule.noLadder && ! prices.some( ( x ) => loopOf( x ) && ! groupLoops.has( loopOf( x ) ) ) && Object.assign( attributes, rule.noLadder );
		anchors.set( anchor.key, { draftId: p.draftId, name: p.name, attributes, reason: `its loops show every choice of the catalogue product ${ p.draftId } "${ p.name }" (${ p.groups.map( ( g ) => g.label || g.slug ).join( ', ' ) }) and ${ adder.key } adds it to the basket` } );
		anchor !== region && ordered.filter( ( b ) => b !== anchor ).forEach( ( b ) => absorbed.set( b.key, anchor.key ) );
	}
	return { anchors, absorbed, notes };
}
