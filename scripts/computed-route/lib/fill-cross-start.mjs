// A flex column that stretches its items (align-items normal or stretch) where the draft keeps one of them at its own width,
// and the clone would stretch it (Spec 48 FR-48-8, a block's look judged where it stands). The draft's item is one element
// whose declared width the clone carries to a part of the block (lib/fill-part-pairing.mjs::rootIsPart: an icon disc's 56px
// goes to the icon's shape), so the block's root keeps an auto width, the column stretches it across the card, and the root's
// own alignment places the part (the icon root centres its shape). The draft's item sits at the column's start, so the column
// is written to start its items (the parent block's align-items setting, as the hand-finished site holds it; on one line that
// does not wrap, `start` and `flex-start` are the same place, and the framework's setting takes `start`).
//
// crossStart( st, readable )   Fill's pass after every node's look is written, so each child's writes are known. It acts on a
//   node whose root the draft reads as a one-line flex column stretching its items, at every width read, when:
//   - at least one child node sits at the column's start narrower than the line, aligned by the column (align-self auto,
//     normal or stretch), and its root's declared width was written to a part of its block (a `width` write read at the root
//     and placed on another slot), so nothing holds the root's own width;
//   - every other child in flow draws the same once the column starts its items: it is narrower than the line already (the
//     column's start is where it sits), or it is a leaf (no child nodes) holding its own text, in block flow, painting no box
//     (no background colour or image, no border, no shadow, no outline) and starting its text at the start edge, so its
//     content width leaves every line where the stretched box put it.
//   It also acts on a row (a one-line flex row or a grid with its items in one line) stretching its items, at every width read,
//   where the draft holds an item at the row's top at its own height (shorter than the line) and that height was written to a part
//   of its block (a `height` write), so the block's root would stretch and place the part where it centres it: every other child
//   in flow must look the same stretched or not (at the top and shorter than the line already, or painting no box and laying its
//   content out from the top), so a card that draws a box keeps its stretched height.
//   Returns the nodes written. Never a block name, a slot name or a pixel value of a client: the boxes and styles are the
//   draft's reads, and the setting is the one the parent's calibration places on align-items.
import { resolveProperty, defaultPaint } from './fill-prop.mjs';
import { refOf } from './tree.mjs';
import { apply } from './fill-resolve-element.mjs';

const WIDTHS = [ 375, 768, 1440 ];
// Sub-pixel layout rounding between a box and the line it sits in.
const TOL = 1;
const FLEX = /^(?:inline-)?flex$/;
const COLUMN = /^column(?:-reverse)?$/;
const STRETCHES = /^(?:normal|stretch)$/;
const BY_PARENT = /^(?:auto|normal|stretch)$/;
const BLOCK_FLOW = /^(?:block|flow-root|list-item)$/;
const GRID = /^(?:inline-)?grid$/;
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const START = 'start';
const STARTS = /^(?:flex-)?start$/;

const px = ( v ) => ( /^-?[\d.]+px$/.test( String( v ?? '' ).trim() ) ? parseFloat( v ) : null );
const transparent = ( v ) => 'transparent' === v || /^rgba\([^)]*,\s*0\)$/.test( String( v ?? '' ).replace( /\s+/g, ' ' ) );

// The inline padding and border of a read element on each side, or null when a side is unread.
function inlineSides( s ) {
	const [ bl, br, pl, pr ] = [ 'border-left-width', 'border-right-width', 'padding-left', 'padding-right' ].map( ( p ) => px( s[ p ] ) );
	return [ bl, br, pl, pr ].includes( null ) ? null : { left: bl + pl, right: br + pr };
}

// A read element's layout box: its border box with transforms off (`layoutRect`, lib/fill-read-collect.mjs::collectMany), so a
// card turned by a degree measures its own box; the transformed box where an older read has none (as planSpacing reads it).
const boxOf = ( snap ) => snap?.layoutRect || snap?.rect || null;

// Whether a read element paints no box of its own: every one of these styles is read and none draws.
export function paintsNoBox( s = {} ) {
	return transparent( s[ 'background-color' ] ) && 'none' === s[ 'background-image' ] && SIDES.every( ( d ) => 0 === px( s[ `border-${ d }-width` ] ) ) && 'none' === s[ 'box-shadow' ] && ( undefined === s[ 'outline-style' ] || 'none' === s[ 'outline-style' ] );
}

// Whether a read element's text starts at the start edge of its line (left in a left-to-right line, right in a right-to-left one).
export function startsAtStart( s = {} ) {
	const along = 'rtl' === s.direction ? 'right' : 'left';
	return [ 'start', along ].includes( s[ 'text-align' ] );
}

// Whether node `index` had its root's declared width written to another of its block's elements (a part the root read pairs with).
const widthCarried = ( st, index ) => st.out.writes.some( ( w ) => w.index === index && 'width' === w.prop && '' === w.readSlot && '' !== ( w.slot ?? '' ) );

// Whether a child node draws the same at its content width as stretched across the line: a leaf holding its own text in
// block flow, painting no box and starting its text at the start edge.
function textLeaf( st, kid, snap ) {
	const s = snap.styles || {};
	return ! st.nodes.some( ( n ) => n.parent === kid.index ) && ! snap.img && 'own' === snap.textFrom && BLOCK_FLOW.test( s.display ?? '' ) && paintsNoBox( s ) && startsAtStart( s );
}

// Where a box stands in its holder along the line: `off`, how far its start edge is from the start of its place, and `room`, how
// much wider than the box that place is. The place is the holder's content box or, in a grid whose columns the read gives in px
// and packs at the start, the column the box starts in. Null where the read cannot say.
function standsIn( holder, own ) {
	const s = holder?.styles || {};
	const box = boxOf( holder );
	const sides = inlineSides( s );
	if ( ! box || ! sides || ! own ) {
		return null;
	}
	const line = { from: box.x + sides.left, to: box.x + box.w - sides.right };
	// Measured from the line's start: its left in a left-to-right line, its right in a right-to-left one.
	const off = 'rtl' === s.direction ? line.to - ( own.x + own.w ) : own.x - line.from;
	if ( ! GRID.test( s.display ?? '' ) ) {
		return { off, room: line.to - line.from - own.w };
	}
	const columns = String( s[ 'grid-template-columns' ] ?? '' ).trim().split( /\s+/ ).map( px );
	if ( columns.includes( null ) || ! /^(?:normal|flex-start|start|left)$/.test( s[ 'justify-content' ] ?? 'normal' ) ) {
		return null;
	}
	let from = 0;
	for ( const column of columns ) {
		if ( off < from + column - TOL ) {
			return { off: off - from, room: column - own.w };
		}
		from += column + ( px( s[ 'column-gap' ] ) ?? 0 );
	}
	return null;
}

// Whether the column read at width `w` stretches a kept child the clone would widen, and every other child is safe at the start.
export function keepsAtStart( st, rec, w ) {
	const read = ( t ) => {
		const s = t ? st.reads.widths?.[ w ]?.[ t.id ] : null;
		return s && ! s.missing ? s : null;
	};
	const self = read( rec.targets.find( ( t ) => '' === t.slot ) );
	const s = self?.styles || {};
	if ( ! FLEX.test( s.display ?? '' ) || ! COLUMN.test( s[ 'flex-direction' ] ?? '' ) || ! STRETCHES.test( s[ 'align-items' ] ?? '' ) || 'nowrap' !== ( s[ 'flex-wrap' ] ?? 'nowrap' ) ) {
		return false;
	}
	if ( ! boxOf( self ) || ! inlineSides( s ) ) {
		return false;
	}
	let kept = 0;
	for ( const kid of st.nodes.filter( ( n ) => n.parent === rec.index ) ) {
		const snap = read( kid.targets.find( ( t ) => '' === t.slot ) );
		const own = boxOf( snap );
		if ( ! own ) {
			return false;
		}
		const stands = standsIn( self, own );
		if ( false === snap.inFlow || own.w <= 0 ) {
			continue;
		}
		// The draft reads align-self only where its code declares it: unread is the column's own alignment.
		const byParent = BY_PARENT.test( snap.styles?.[ 'align-self' ] ?? 'auto' );
		if ( stands.room > TOL ) {
			kept += byParent && Math.abs( stands.off ) <= TOL && widthCarried( st, kid.index ) ? 1 : 0;
			continue;
		}
		if ( ! byParent || ! textLeaf( st, kid, snap ) ) {
			return false;
		}
	}
	return kept > 0;
}

// Whether, at width `w`, the draft shows the element of node `rec` at the start of its place with room beside it (true), fills
// its place so that where it sits cannot be read (null), or anything else (false): centred, at the end, further along, in a flex
// row, or unread.
function startsItsPlace( st, rec, w ) {
	const read = ( n ) => {
		const t = n?.targets.find( ( x ) => '' === x.slot );
		const s = t ? st.reads.widths?.[ w ]?.[ t.id ] : null;
		return s && ! s.missing ? s : null;
	};
	const self = read( rec );
	const own = boxOf( self );
	if ( ! own || own.w <= 0 || false === self.inFlow ) {
		return null;
	}
	const holder = read( st.nodes.find( ( n ) => n.index === rec.parent ) );
	const s = holder?.styles || {};
	const stands = FLEX.test( s.display ?? '' ) && ! COLUMN.test( s[ 'flex-direction' ] ?? 'row' ) ? null : standsIn( holder, own );
	if ( ! stands ) {
		return false;
	}
	return stands.room > TOL ? Math.abs( stands.off ) <= TOL : null;
}

// Where an element's own width went to a part of its block (an icon's disc), the alignment the draft element gives its content
// places that PART once it is saved on the block's root. It is taken back where the draft shows the element at the start of its
// place at every width that can say: the property along the line only (`justify-content`, or `align-items` on a flex column).
// Returns the nodes changed.
export function crossCentre( st, readable ) {
	const done = [];
	for ( const rec of st.nodes.filter( ( r ) => readable.has( r.index ) && widthCarried( st, r.index ) ) ) {
		const root = rec.targets.find( ( t ) => '' === t.slot );
		const s = ( root && WIDTHS.map( ( w ) => st.reads.widths?.[ w ]?.[ root.id ]?.styles ).filter( Boolean ).pop() ) || {};
		const along = FLEX.test( s.display ?? '' ) && COLUMN.test( s[ 'flex-direction' ] ?? '' ) ? 'align-items' : 'justify-content';
		const rows = st.out.writes.filter( ( w ) => w.index === rec.index && along === w.prop && '' === ( w.slot ?? '' ) && '' === ( w.readSlot ?? '' ) && ! w.state );
		const shown = rows.length ? WIDTHS.map( ( w ) => startsItsPlace( st, rec, w ) ).filter( ( v ) => null !== v ) : [];
		if ( ! shown.length || shown.includes( false ) ) {
			continue;
		}
		const node = st.flat[ rec.index ];
		const ref = refOf( node );
		for ( const w of rows ) {
			if ( null === w.before || undefined === w.before ) {
				delete node.attributes[ w.attr ];
			} else {
				node.attributes[ w.attr ] = structuredClone( w.before );
			}
			st.out.writes.splice( st.out.writes.indexOf( w ), 1 );
			( st.out.settled ??= [] ).push( { node: ref, block: rec.name, slot: '', property: along, value: JSON.stringify( w.after ), widths: w.widths, reason: 'part-holds-box', detail: `the draft element's width is on a part of ${ rec.name } and the draft shows it at the start of its place, so ${ along } places its own content and never the part (lib/fill-cross-start.mjs::crossCentre)` } );
		}
		done.push( ref );
	}
	return done;
}

// Whether node `index` had its root's declared height written to another of its block's elements.
const heightCarried = ( st, index ) => st.out.writes.some( ( w ) => w.index === index && 'height' === w.prop && '' === w.readSlot && '' !== ( w.slot ?? '' ) );

// Whether a read element lays its content from its top, so more height below the content moves nothing.
const laidFromTop = ( s ) => BLOCK_FLOW.test( s.display ?? '' ) || ( FLEX.test( s.display ?? '' ) && COLUMN.test( s[ 'flex-direction' ] ?? '' ) && /^(?:normal|flex-start|start)$/.test( s[ 'justify-content' ] ?? 'normal' ) && ! /reverse/.test( s[ 'flex-direction' ] ) );

// Whether the row read at width `w` holds a fixed-height item at its top that the clone would stretch, and every other child
// in flow draws the same once the row starts its items.
export function keepsAtTop( st, rec, w ) {
	const read = ( t ) => {
		const s = t ? st.reads.widths?.[ w ]?.[ t.id ] : null;
		return s && ! s.missing ? s : null;
	};
	const self = read( rec.targets.find( ( t ) => '' === t.slot ) );
	const s = self?.styles || {};
	const row = ( FLEX.test( s.display ?? '' ) && ! COLUMN.test( s[ 'flex-direction' ] ?? 'row' ) && 'nowrap' === ( s[ 'flex-wrap' ] ?? 'nowrap' ) ) || /^(?:inline-)?grid$/.test( s.display ?? '' );
	const box = boxOf( self );
	const [ bt, bb, pt, pb ] = [ 'border-top-width', 'border-bottom-width', 'padding-top', 'padding-bottom' ].map( ( p ) => px( s[ p ] ) );
	if ( ! row || ! STRETCHES.test( s[ 'align-items' ] ?? '' ) || ! box || [ bt, bb, pt, pb ].includes( null ) ) {
		return false;
	}
	const line = { from: box.y + bt + pt, height: box.h - bt - pt - pb - bb };
	let kept = 0;
	for ( const kid of st.nodes.filter( ( n ) => n.parent === rec.index ) ) {
		const snap = read( kid.targets.find( ( t ) => '' === t.slot ) );
		const own = boxOf( snap );
		if ( ! own ) {
			return false;
		}
		if ( false === snap.inFlow || own.h <= 0 ) {
			continue;
		}
		const styles = snap.styles || {};
		// Off the line's top: the draft places it by another rule, or the row has more than one line.
		if ( Math.abs( own.y - line.from ) > TOL || ! BY_PARENT.test( styles[ 'align-self' ] ?? 'auto' ) ) {
			return false;
		}
		if ( own.h < line.height - TOL ) {
			kept += heightCarried( st, kid.index ) ? 1 : 0;
			continue;
		}
		if ( snap.img || ! paintsNoBox( styles ) || ! laidFromTop( styles ) ) {
			return false;
		}
	}
	return kept > 0;
}

export function crossStart( st, readable ) {
	const written = [];
	for ( const rec of st.nodes.filter( ( r ) => readable.has( r.index ) ) ) {
		const root = rec.targets.find( ( t ) => '' === t.slot );
		const widths = root ? WIDTHS.filter( ( w ) => st.reads.widths?.[ w ]?.[ root.id ] && ! st.reads.widths[ w ][ root.id ].missing ) : [];
		const column = widths.length > 0 && widths.every( ( w ) => keepsAtStart( st, rec, w ) );
		if ( ! column && ! ( widths.length && widths.every( ( w ) => keepsAtTop( st, rec, w ) ) ) ) {
			continue;
		}
		const cal = st.calFor( rec.name, rec );
		// A block that already starts its items (either keyword: the same place on one line) leaves nothing to write.
		if ( widths.every( ( w ) => STARTS.test( String( defaultPaint( cal, '', w, 'align-items' ) ?? '' ) ) ) ) {
			continue;
		}
		const draft = Object.fromEntries( widths.map( ( w ) => [ w, START ] ) );
		const res = resolveProperty( { node: st.flat[ rec.index ], block: rec.name, prop: 'align-items', draft, baseline: ( slot, w ) => defaultPaint( cal, slot, w, 'align-items' ), slots: [ '' ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps } );
		if ( 'written' !== res.status ) {
			continue;
		}
		const ref = refOf( st.flat[ rec.index ] );
		apply( st, rec, ref, root, 'align-items', { ...res, how: 'cross-start', answers: widths }, res.slot );
		// The draft's own align-items (normal) was judged equal to the block's; the column's start now holds the kept child.
		st.out.settled = ( st.out.settled || [] ).filter( ( r ) => ! ( r.node === ref && '' === ( r.slot ?? '' ) && 'align-items' === r.property && 'equal' === r.reason ) );
		st.out.notes?.push( `${ ref } ${ rec.name } align-items: ${ START } so a child the draft keeps at its own ${ column ? 'width' : 'height' } is not stretched (lib/fill-cross-start.mjs)` );
		written.push( ref );
	}
	return written;
}

// The mirror of crossStart: a flex column the draft starts its items in (align-items flex-start), where a child fills the line by
// its own declared `width: 100%` and the child's block has no width of its own to write (sgs/container has none, so a draft
// width of 100% is held as the block's default), so only the column's stretch fills it in the clone. The column's start is undone
// (the setting back to its value before Fill's first write, the block's own stretch) and settled `cross-stretch`, when at every
// width read:
//   - the column is a one-line flex column starting its items;
//   - at least one child in flow fills the line by a declared width of 100% and has no `width` written on its root;
//   - every other child in flow either fills the line by a declared 100% too, or sits at the start narrower than the line and is a
//     text leaf (no box painted, its text at the start edge, aligned by the column), which draws the same stretched.
// Returns the nodes changed.
export function keepsStretchable( st, rec, w ) {
	const read = ( t ) => {
		const s = t ? st.reads.widths?.[ w ]?.[ t.id ] : null;
		return s && ! s.missing ? s : null;
	};
	const self = read( rec.targets.find( ( t ) => '' === t.slot ) );
	const s = self?.styles || {};
	if ( ! FLEX.test( s.display ?? '' ) || ! COLUMN.test( s[ 'flex-direction' ] ?? '' ) || ! STARTS.test( s[ 'align-items' ] ?? '' ) || 'nowrap' !== ( s[ 'flex-wrap' ] ?? 'nowrap' ) ) {
		return null;
	}
	const box = boxOf( self );
	const sides = inlineSides( s );
	if ( ! box || ! sides ) {
		return null;
	}
	const line = { from: box.x + sides.left, to: box.x + box.w - sides.right };
	const filled = [];
	for ( const kid of st.nodes.filter( ( n ) => n.parent === rec.index ) ) {
		const target = kid.targets.find( ( t ) => '' === t.slot );
		const snap = read( target );
		const own = boxOf( snap );
		if ( ! own ) {
			return null;
		}
		if ( false === snap.inFlow || own.w <= 0 ) {
			continue;
		}
		const byParent = BY_PARENT.test( snap.styles?.[ 'align-self' ] ?? 'auto' );
		const declared = String( st.reads.declared?.[ w ]?.[ target.id ]?.width ?? '' ).trim();
		if ( own.w >= line.to - line.from - TOL && '100%' === declared && byParent ) {
			! st.out.writes.some( ( x ) => x.index === kid.index && 'width' === x.prop && '' === ( x.readSlot ?? x.slot ?? '' ) ) && filled.push( kid );
			continue;
		}
		const atStart = 'rtl' === s.direction ? Math.abs( line.to - ( own.x + own.w ) ) <= TOL : Math.abs( own.x - line.from ) <= TOL;
		if ( ! ( own.w < line.to - line.from - TOL && byParent && atStart && textLeaf( st, kid, snap ) ) ) {
			return null;
		}
	}
	return filled.length ? filled : null;
}

export function crossStretch( st, readable ) {
	const done = [];
	for ( const rec of st.nodes.filter( ( r ) => readable.has( r.index ) ) ) {
		const root = rec.targets.find( ( t ) => '' === t.slot );
		const widths = root ? WIDTHS.filter( ( w ) => st.reads.widths?.[ w ]?.[ root.id ] && ! st.reads.widths[ w ][ root.id ].missing ) : [];
		const ref = refOf( st.flat[ rec.index ] );
		const rows = st.out.writes.filter( ( w ) => w.node === ref && 'align-items' === w.prop && '' === ( w.readSlot ?? w.slot ?? '' ) && ! w.state );
		const kept = widths.map( ( w ) => keepsStretchable( st, rec, w ) );
		if ( ! rows.length || ! widths.length || kept.some( ( k ) => ! k ) ) {
			continue;
		}
		const cal = st.calFor( rec.name, rec );
		// The block's own alignment must stretch its items, or undoing the start leaves the column somewhere else.
		if ( ! widths.every( ( w ) => STRETCHES.test( String( defaultPaint( cal, '', w, 'align-items' ) ?? '' ) ) ) ) {
			continue;
		}
		const node = st.flat[ rec.index ];
		const attr = rows[ 0 ].attr;
		const before = rows[ 0 ].before;
		if ( null === before || undefined === before ) {
			delete node.attributes[ attr ];
		} else {
			node.attributes[ attr ] = structuredClone( before );
		}
		const names = kept[ 0 ].map( ( k ) => refOf( st.flat[ k.index ] ) ).join( ', ' );
		rows.forEach( ( w ) => {
			st.out.writes.splice( st.out.writes.indexOf( w ), 1 );
			( st.out.settled ??= [] ).push( { node: ref, block: rec.name, slot: '', property: 'align-items', value: JSON.stringify( w.after ), widths: w.widths, reason: 'cross-stretch', detail: `${ names } fill${ 1 === kept[ 0 ].length ? 's' : '' } the line by a declared width of 100% and ${ rec.name } has no width setting for it, so the column stretches its items instead of starting them (every other child draws the same stretched; lib/fill-cross-start.mjs::crossStretch)` } );
		} );
		done.push( ref );
	}
	return done;
}
