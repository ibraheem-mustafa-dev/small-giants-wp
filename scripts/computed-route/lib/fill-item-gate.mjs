// The items of a strip the draft draws at some widths and not at others (Spec 48 FR-48-50, FR-48-79): a header strip whose claims the
// draft's code drops or words differently by width (four claims on a wide screen, three on a laptop, two on a tablet; "Baked to
// order" on a phone and "Baked fresh when you order" above it). The strip is one block holding one item per claim and per
// wording, so an item is no node of the skeleton and the node gates of lib/fill-width-gate.mjs cannot hide it. Each item is hidden
// at the widths it is not drawn at by a scoped @media rule on its own position in the block's Additional CSS
// (`& <item part>:nth-of-type(n) { display: none; }`, written through lib/fill-width-gate.mjs::scopedCssPuts like every scoped rule).
// Where the widths come from, per item (the skeleton names each item's draft element as the slot `>item:<n>`, `draftItems`):
//   1. the draft's own condition on the element (an sc-if on a width: lib/fill-width-gate.mjs::shownAt), exact, snapped to a tier
//      within 5% like every node gate (`hiddenRanges`, with its `breakpoint-snap` ledger entry);
//   2. else the draft's live read: the 16px width sweep of whether the element is drawn at all (the draft's script decides which
//      claims fit). A change between two swept widths is taken at the first swept width the element is drawn at, or at the tier
//      lying inside that 16px step: the sweep is the evidence, so a tier outside the step is never a reason to move the edge;
//   3. an item that is one of several wordings of its label (`draftItems.shown`) is also bounded to the read widths its wording
//      is drawn at (375, 768 and 1440 are the mobile, tablet and desktop tiers).
// A strip that prints its separator glyph as a sibling after each item (a row) also hides each separator where its item or every
// later item is hidden, so the glyph sits between the claims that show and never beside a hidden one or after the last one.
// `foldItemGate` runs on the draft reads before Fill resolves anything (the item targets are no setting's, so they are taken off
// the reads, as lib/fill-space-after.mjs does); `itemGateWrites` runs beside the node gates.
import { ITEM_SLOT } from './fill-skeleton.mjs';
import { PRESENT } from './fill-read.mjs';
import { setAttr } from './tree.mjs';
import { TIERS, shownAt, hiddenRanges, tplKey, tierRanges, intersect, complement, unite, mediaRule, scopedCssPuts, snapEntry } from './fill-width-gate.mjs';

const ALWAYS = [ [ 0, Infinity ] ];
const span = ( [ lo, hi ] ) => ( Infinity === hi ? `${ lo }px and up` : `${ lo }-${ hi - 1 }px` );

// The widths a swept "is it drawn" series shows the element at: [ [ lo, hi ) ], or null when the series is empty. A change between
// two swept widths is taken at the tier inside that step, else at the first width of the new state (the evidence's own resolution).
export function presenceRanges( series, tiers = TIERS ) {
	const s = [ ...( series || [] ) ].sort( ( a, b ) => a.width - b.width );
	if ( ! s.length ) {
		return null;
	}
	const out = [];
	let lo = 'present' === s[ 0 ].value ? 0 : null;
	for ( let i = 1; i < s.length; i++ ) {
		const [ a, b ] = [ s[ i - 1 ], s[ i ] ];
		if ( a.value === b.value ) {
			continue;
		}
		const edge = tiers.find( ( t ) => t > a.width && t <= b.width ) ?? b.width;
		if ( 'present' === b.value ) {
			lo = edge;
		} else {
			out.push( [ lo, edge ] );
			lo = null;
		}
	}
	null !== lo && out.push( [ lo, Infinity ] );
	return out;
}

// The widths an item is drawn at by the three read widths alone (no sweep): null when it is drawn at every one of them.
function readRanges( reads, id ) {
	const read = [ 375, 768, 1440 ].filter( ( w ) => reads.widths?.[ w ] && Object.keys( reads.widths[ w ] ).length );
	const drawn = read.filter( ( w ) => reads.widths[ w ][ id ] && ! reads.widths[ w ][ id ].missing );
	return drawn.length && drawn.length < read.length ? tierRanges( drawn ) : null;
}

// Takes each strip's item targets off the reads, keeping what they say: `rec.itemPresence` = { <n>: ranges | null } (the widths the
// draft's read draws item n at, null when it is drawn at every width read). Mutates `reads` and the records' targets; returns one
// line per strip.
export function foldItemGate( reads, nodes ) {
	const lines = [];
	for ( const rec of nodes ) {
		const items = rec.targets.filter( ( t ) => String( t.slot ).startsWith( ITEM_SLOT ) );
		if ( ! items.length ) {
			continue;
		}
		rec.itemPresence = {};
		for ( const t of items ) {
			const n = String( t.slot ).slice( ITEM_SLOT.length );
			const series = reads?.sweep?.[ t.id ]?.[ PRESENT ];
			const ranges = series?.length ? presenceRanges( series ) : readRanges( reads, t.id );
			rec.itemPresence[ n ] = ranges && 1 === ranges.length && 0 === ranges[ 0 ][ 0 ] && Infinity === ranges[ 0 ][ 1 ] ? null : ranges;
			for ( const w of Object.keys( reads?.widths || {} ) ) {
				delete reads.widths[ w ]?.[ t.id ];
				reads.declared?.[ w ] && delete reads.declared[ w ][ t.id ];
			}
			reads.sweep && delete reads.sweep[ t.id ];
		}
		rec.targets = rec.targets.filter( ( t ) => ! String( t.slot ).startsWith( ITEM_SLOT ) );
		const hidden = Object.entries( rec.itemPresence ).filter( ( [ , r ] ) => r ).map( ( [ n, r ] ) => `item ${ n } drawn at ${ r.map( span ).join( ', ' ) }` );
		lines.push( `node ${ rec.index }: ${ items.length } items read${ hidden.length ? `; ${ hidden.join( '; ' ) }` : '; every item drawn at every width' }` );
	}
	return lines;
}

// The widths item n is shown at: { shown, via, snaps }.
function itemShown( { rec, n, facts, rootComponent } ) {
	const finder = rec.node.draftSlots?.[ `${ ITEM_SLOT }${ n }` ];
	const logic = facts && finder ? shownAt( facts, tplKey( finder, rootComponent ) ) : null;
	const own = rec.node.draftItems?.shown?.[ n ];
	let shown = ALWAYS;
	const via = [];
	let snaps = [];
	if ( logic ) {
		const h = hiddenRanges( logic.shown );
		shown = complement( h.hidden );
		snaps = h.snaps;
		via.push( `the draft's condition (${ logic.via.join( ' and ' ) })` );
	} else if ( rec.itemPresence?.[ n ] ) {
		shown = rec.itemPresence[ n ];
		via.push( `the draft draws it at ${ shown.map( span ).join( ', ' ) }` );
	}
	if ( own ) {
		shown = intersect( shown, tierRanges( own ) );
		via.push( `its wording is drawn at ${ own.join( ' and ' ) }px` );
	}
	return { shown, via, snaps };
}

const rule = ( range, body ) => ( 0 === range[ 0 ] && Infinity === range[ 1 ] ? body : mediaRule( range, body ) );

// The hiding rules of every strip with items the draft does not draw everywhere, as writes of `sgsCustomCss` (and its scope key and
// label) on the strip's node. Returns { writes, notes, unmapped, ledger }.
export function itemGateWrites( { nodes, flat, refOf, facts, scope, entries = [], rootComponent = null, date = new Date().toISOString().slice( 0, 10 ) } ) {
	const out = { writes: [], notes: [], unmapped: [], ledger: [] };
	for ( const rec of nodes ) {
		const di = rec.node.draftItems;
		if ( ! di || ! rec.itemPresence ) {
			continue;
		}
		const node = flat[ rec.index ];
		const ref = refOf( node );
		const numbers = Object.keys( rec.itemPresence ).map( Number ).sort( ( a, b ) => a - b );
		const per = new Map( numbers.map( ( n ) => [ n, itemShown( { rec, n, facts, rootComponent } ) ] ) );
		const never = numbers.filter( ( n ) => ! per.get( n ).shown.length );
		never.forEach( ( n ) => out.unmapped.push( { node: ref, block: rec.name, slot: `${ ITEM_SLOT }${ n }`, property: 'item gate', value: per.get( n ).via.join( ' and ' ), reason: `item-gate: item ${ n } is drawn at no width, so it is never shown; nothing is written for it` } ) );
		const live = numbers.filter( ( n ) => per.get( n ).shown.length );
		const hiddenOf = ( n ) => complement( per.get( n ).shown );
		if ( ! live.some( ( n ) => hiddenOf( n ).length ) ) {
			continue;
		}
		for ( const n of live ) {
			for ( const s of per.get( n ).snaps ) {
				const e = snapEntry( { scope, ref, snap: s, entries: [ ...entries, ...out.ledger ], date } );
				e && out.ledger.push( e );
			}
		}
		const sep = di.separator && node.attributes?.textBadgeSeparator && 'grid' !== node.attributes?.layout ? di.separator : null;
		const rules = [];
		const said = [];
		for ( const n of live ) {
			const at = `& ${ di.part }:nth-of-type(${ n })`;
			hiddenOf( n ).forEach( ( r ) => rules.push( rule( r, `${ at } { display: none; }` ) ) );
			hiddenOf( n ).length && said.push( `item ${ n } hidden at ${ hiddenOf( n ).map( span ).join( ', ' ) }` );
			if ( sep ) {
				// The glyph after an item sits between it and a later item that shows: nowhere else.
				const later = live.filter( ( j ) => j > n ).reduce( ( at2, j ) => unite( at2, per.get( j ).shown ), [] );
				complement( intersect( per.get( n ).shown, later ) ).forEach( ( r ) => rules.push( rule( r, `${ at } + ${ sep } { display: none; }` ) ) );
			}
		}
		const puts = scopedCssPuts( node, { css: rules.join( ' ' ), index: rec.index, why: 'item gate', label: `Item gate: ${ said.join( '; ' ) }` } );
		puts.forEach( ( x ) => {
			const { before, after } = setAttr( node, { attr: x.attr, value: x.value } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: x.prop, attr: x.attr, before, after, widths: [], how: 'item-gate' } );
		} );
		puts.length && out.notes.push( `${ ref } ${ rec.name }: ${ said.join( '; ' ) } (${ [ ...new Set( live.flatMap( ( n ) => per.get( n ).via ) ) ].join( '; ' ) }); written as scoped @media rules in Additional CSS` );
	}
	return out;
}

// A separator glyph the draft holds as the last thing inside each item, which the strip prints as a box of its own between two
// items: the item's trailing padding would land before the glyph and nothing after it. The strip's gap takes the smaller of the
// two spaces (it applies on both sides of the glyph) and the item's paddings take the remainders.
export const GLYPH_SPACE = new WeakMap();
const PX = ( v ) => parseFloat( v ) || 0;
const px = ( v ) => `${ Math.round( v * 100 ) / 100 }px`;
const TIER_WIDTHS = [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ];

// readsAt: { <width>: { <slot>: the read } }. Returns { slot: the item's slot, at: { <width>: { inner, trail, left } } } or null.
export function trailingGlyph( { attributes = {}, readsAt = {} } ) {
	if ( ! attributes.textBadgeSeparator || 'grid' === attributes.layout ) {
		return null;
	}
	const at = {};
	let slot = null;
	for ( const [ w, reads ] of Object.entries( readsAt ) ) {
		const item = Object.keys( reads ).find( ( s ) => /:nth-of-type\(1\)$/.test( s ) );
		const glyph = item && reads[ Object.keys( reads ).find( ( s ) => s.startsWith( `${ item } > ` ) && /__separator$/.test( s ) ) ];
		const own = reads[ item ];
		if ( ! own?.rect || ! glyph?.rect || glyph.missing ) {
			continue;
		}
		const trail = PX( own.styles?.[ 'padding-right' ] );
		// The glyph ends where the item's content ends, with something of the item before it.
		if ( Math.abs( own.rect.x + own.rect.w - trail - ( glyph.rect.x + glyph.rect.w ) ) <= 1 && glyph.rect.x > own.rect.x + PX( own.styles?.[ 'padding-left' ] ) + 1 ) {
			slot = item;
			at[ w ] = { inner: PX( own.styles?.[ 'column-gap' ] ), trail, left: PX( own.styles?.[ 'padding-left' ] ) };
		}
	}
	return slot ? { slot, at } : null;
}

// The strip's gap and the items' padding that put the draft's spaces either side of the glyph. Returns { gap, itemPadding,
// widths: { <width>: the px the gap holds over the draft's } } or null where no tier changes.
export function glyphSpace( { glyph, attributes = {} } ) {
	const gap = { ...( attributes.gap ?? {} ) };
	const itemPadding = { ...( attributes.itemPadding ?? {} ) };
	const widths = {};
	let own = [ '0px' ];
	for ( const [ tier, w ] of TIER_WIDTHS ) {
		const stated = String( attributes.gap?.[ tier ] ?? '' ).trim();
		own = stated ? stated.split( /\s+/ ) : own;
		const f = glyph.at[ w ];
		if ( ! f ) {
			continue;
		}
		const row = PX( own[ 0 ] );
		const bar = PX( own[ 1 ] ?? own[ 0 ] );
		const after = f.trail + bar + f.left;
		const g = Math.min( f.inner, after );
		if ( g === bar && f.inner - g === f.trail ) {
			continue;
		}
		// One length sets both axes: a strip that may wrap keeps its row gap as a second length (`row column`).
		gap[ tier ] = row === g || 'nowrap' === attributes.flexWrap ? px( g ) : `${ px( row ) } ${ px( g ) }`;
		const held = itemPadding[ tier ] ?? {};
		itemPadding[ tier ] = { ...held, right: px( f.inner - g ), ...( after - g > 0 || undefined !== held.left ? { left: px( after - g ) } : {} ) };
		widths[ w ] = g - bar;
	}
	return Object.keys( widths ).length ? { gap, itemPadding, widths } : null;
}
