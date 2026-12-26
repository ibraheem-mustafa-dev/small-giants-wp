// A parent's read of an element a block inside it reads itself (Spec 48 FR-48-6). A block that keeps its children's parts'
// look as its own settings (an accordion's item background when open, its answer padding) reads the draft's unit elements
// at its calibrated child paths (lib/skeleton-child-slots.mjs::unitSlots); the same draft element is a block inside it's own
// draftRef (the item's row, the answer's text). A property the parent has no setting for there, which that block's own read
// of the element also met, is that block's to write or report: the parent's row is settled `child-held`, naming the block,
// so one value is never reported twice. A property the inner block's read never met stays the parent's row.
import { refOf } from './tree.mjs';

const json = ( v ) => JSON.stringify( v );
// The reasons of a parent row an inner block's read stands for: the parent holds no setting for the property there.
const OWN = /^(?:no-setting|unpaired-part)\b/;

// Every node below `index`.
function below( st, index ) {
	return st.nodes.filter( ( r ) => {
		for ( let i = r.parent; null !== i && undefined !== i; i = st.nodes[ i ].parent ) {
			if ( i === index ) {
				return true;
			}
		}
		return false;
	} );
}

// Moves each such parent row into st.out.settled. Returns the number settled.
export function childHeld( st ) {
	let moved = 0;
	for ( const rec of st.nodes ) {
		const inner = below( st, rec.index ).filter( ( r ) => r.targets.some( ( t ) => '' === t.slot ) );
		for ( const t of rec.targets.filter( ( x ) => '' !== x.slot ) ) {
			const child = inner.find( ( r ) => json( r.targets.find( ( x ) => '' === x.slot ).finder ) === json( t.finder ) );
			if ( ! child ) {
				continue;
			}
			const ref = refOf( st.flat[ rec.index ] );
			const cref = refOf( st.flat[ child.index ] );
			const met = new Set( [ ...st.out.writes, ...st.out.unmapped, ...( st.out.settled || [] ) ].filter( ( x ) => x.node === cref && '' === ( x.slot ?? '' ) ).map( ( x ) => x.prop ?? x.property ) );
			for ( const row of st.out.unmapped.filter( ( u ) => u.node === ref && u.slot === t.slot && OWN.test( String( u.reason ) ) && met.has( u.property ) ) ) {
				st.out.unmapped.splice( st.out.unmapped.indexOf( row ), 1 );
				( st.out.settled ??= [] ).push( { node: ref, block: rec.name, slot: t.slot, property: row.property, value: row.value, widths: row.widths, reason: 'child-held', detail: `${ child.name } ${ cref } reads this draft element itself (its draftRef), so its own write or row there stands for this value (${ String( row.reason ).split( ';' )[ 0 ] })` } );
				moved++;
			}
		}
	}
	return moved;
}

// Whether one of `effects` ("<path>|<property>") paints a settled row's longhand at its slot.
const paints = ( effects, row ) => effects.some( ( e ) => [ `${ row.slot }|${ row.property }`, `${ row.slot }|${ String( row.property ).replace( /-(?:top|right|bottom|left)(?=-|$)/, '' ) }` ].includes( e ) );

// A length or `none` the draft was read to show (a row judged equal to the block's own paint, or one no setting took) that
// `reads` paints otherwise (a row naming no widths holds its value at every one).
const PLAIN = /^(?:-?[\d.]+px|none)$/;
const contradicts = ( reads, row ) => PLAIN.test( String( row.value ) ) && reads.some( ( r ) => r.slot === row.slot && r.prop === row.property && ( row.widths || Object.keys( r.read || {} ).map( Number ) ).some( ( w ) => PLAIN.test( String( r.read?.[ 1920 === w ? 1440 : w ] ) ) && String( r.read[ 1920 === w ? 1440 : w ] ) !== String( row.value ) ) );

// Whether a box setting written for `wrote` (`border-top-width`) saves the side `prop` names (`border-bottom-width`) as well: the
// two are one family, and the saved value, or its desktop tier, has that side.
const SIDE = /-(top|right|bottom|left)(?=-|$)/;
const savesSide = ( value, wrote, prop ) => {
	const side = SIDE.exec( prop )?.[ 1 ];
	return !! side && SIDE.test( wrote ) && wrote.replace( SIDE, '' ) === prop.replace( SIDE, '' ) && undefined !== ( value?.desktop ?? value )?.[ side ];
};

// A parent's write at such an element of a setting that paints more than the property read (a preset: an accordion's
// `accordionStyle: card`, written for the closed row's ground, also draws a shadow and an 8px gap between the rows) where the
// block inside it wrote that property on its own root: the inner block's write gives the draft's value without the rest, so
// the parent's write is undone (the setting back to its value before Fill's first write of it) and settled `child-held`.
// Undone only when every write of that setting by the parent is such a write, and the preset is not needed. It is needed
// where another value the draft shows was judged equal to what the preset paints (a settled `held-setting` row at one of its
// effects, which no block inside it writes: an accordion's flush preset is where its headers' side padding of 0 comes from)
// and it paints no length or `none` the draft was read to show otherwise (a card preset's 8px gap over rows the draft draws
// at 0 is not needed); a length the block inside writes itself is painted by its write whatever the preset holds, so it counts
// against nothing (the item's own bottom line under a flush preset that ends the list without one). `effectsOf( rec, attr )` is the calibration's list of the other paint the setting changes
// ("<path>|<property>", a box or border family by its shorthand); `readsOf( rec, attr, value )` what calibration read that
// value painting, [ { slot, prop, read: { width: value } } ]. Returns the number of settings undone.
export function childHeldWrites( st, effectsOf, readsOf = () => [] ) {
	let undone = 0;
	for ( const rec of st.nodes ) {
		const inner = below( st, rec.index ).filter( ( r ) => r.targets.some( ( t ) => '' === t.slot ) );
		const ref = refOf( st.flat[ rec.index ] );
		const mine = st.out.writes.filter( ( w ) => w.node === ref );
		// `side`: a write of another side of the same box counts where the setting it wrote saves this side too.
		const heldBy = ( w, side = false ) => {
			const t = rec.targets.find( ( x ) => '' !== x.slot && x.slot === ( w.readSlot ?? w.slot ) );
			const child = t && inner.find( ( r ) => json( r.targets.find( ( x ) => '' === x.slot ).finder ) === json( t.finder ) );
			const cref = child ? refOf( st.flat[ child.index ] ) : null;
			return child && st.out.writes.some( ( x ) => x.node === cref && '' === ( x.slot ?? '' ) && ( x.prop === w.prop || ( side && savesSide( st.flat[ child.index ].attributes[ x.attr ], x.prop, w.prop ) ) ) && ! x.state === ! w.state ) ? child : null;
		};
		for ( const attr of [ ...new Set( mine.map( ( w ) => w.attr ) ) ] ) {
			const rows = mine.filter( ( w ) => w.attr === attr );
			const others = ( effectsOf( rec, attr ) || [] ).map( String ).filter( ( e ) => ! rows.some( ( w ) => e.endsWith( `|${ w.prop }` ) ) );
			const held = rows.map( heldBy );
			if ( ! others.length || held.some( ( c ) => ! c ) ) {
				continue;
			}
			const equal = ( st.out.settled || [] ).filter( ( r ) => r.node === ref && 'equal' === r.reason );
			const needed = equal.some( ( r ) => 'held-setting' === r.baseline && paints( others, r ) && ! heldBy( { slot: r.slot, prop: r.property } ) );
			const reads = needed ? readsOf( rec, attr, st.flat[ rec.index ].attributes[ attr ] ) : [];
			// What the draft was read to show: judged against the block's own paint, left to the block inside, or taken by none.
			const shown = [ ...equal.filter( ( r ) => 'held-setting' !== r.baseline ), ...( st.out.settled || [] ).filter( ( r ) => r.node === ref && 'child-held' === r.reason ), ...( st.out.unmapped || [] ).filter( ( r ) => r.node === ref ) ];
			if ( needed && ! shown.some( ( r ) => contradicts( reads, r ) && ! heldBy( { slot: r.slot, prop: r.property }, true ) ) ) {
				continue;
			}
			const node = st.flat[ rec.index ];
			const before = rows[ 0 ].before;
			if ( null === before || undefined === before ) {
				delete node.attributes[ attr ];
			} else {
				node.attributes[ attr ] = structuredClone( before );
			}
			rows.forEach( ( w, i ) => {
				st.out.writes.splice( st.out.writes.indexOf( w ), 1 );
				( st.out.settled ??= [] ).push( { node: ref, block: rec.name, slot: w.slot, property: w.prop, value: json( w.after ), widths: w.widths, reason: 'child-held', detail: `${ held[ i ].name } ${ refOf( st.flat[ held[ i ].index ] ) } writes this draft element's ${ w.prop } on its own root, and ${ attr } paints more besides (${ others.slice( 0, 4 ).join( ', ' ) }${ others.length > 4 ? ', ...' : '' })` } );
			} );
			undone++;
		}
	}
	return undone;
}

// A block that reads one draft element as its root and, through a part slot, as one of its parts (the opening-hours block reads
// the usual row as both) takes the properties its skeleton node names (`draftRootApart`: property families such as `padding`) on the
// part alone: the part's setting (hoursRowPadding) is where the row's padding lives, and the root's own write of it as well would
// paint the box twice. The root's resting write of a family is undone (the setting back to its value before Fill's first write of
// it, the part's write kept) and settled `part-held`, when the part slot reads the same element and wrote, or already holds,
// that family's longhand.
// Returns the number of settings undone.
export function rootApartWrites( st ) {
	let undone = 0;
	for ( const rec of st.nodes ) {
		const families = rec.node?.draftRootApart;
		const root = rec.targets.find( ( t ) => '' === t.slot );
		if ( ! Array.isArray( families ) || ! families.length || ! root ) {
			continue;
		}
		const ref = refOf( st.flat[ rec.index ] );
		const mine = st.out.writes.filter( ( w ) => w.node === ref );
		const of = ( w, family ) => w.prop === family || w.prop.startsWith( `${ family }-` );
		// A longhand the part's setting already holds (another longhand's write set the whole box) is the part's write of it too.
		const heldOnPart = ( st.out.settled ?? [] ).filter( ( r ) => r.node === ref && 'already-set' === r.reason && r.attr );
		const partOf = ( w ) => [ ...mine, ...heldOnPart.map( ( r ) => ( { ...r, prop: r.property } ) ) ].find( ( x ) => '' !== ( x.slot ?? '' ) && ! x.state && x.prop === w.prop && x.attr !== w.attr && rec.targets.some( ( t ) => t.slot === x.slot && json( t.finder ) === json( root.finder ) ) );
		for ( const family of families ) {
			const rows = mine.filter( ( w ) => '' === ( w.slot ?? '' ) && ! w.state && of( w, family ) );
			for ( const attr of [ ...new Set( rows.map( ( w ) => w.attr ) ) ] ) {
				const held = rows.filter( ( w ) => w.attr === attr );
				const parts = held.map( partOf );
				if ( parts.some( ( p ) => ! p ) ) {
					continue;
				}
				const node = st.flat[ rec.index ];
				const before = held[ 0 ].before;
				if ( null === before || undefined === before ) {
					delete node.attributes[ attr ];
				} else {
					node.attributes[ attr ] = structuredClone( before );
				}
				held.forEach( ( w, i ) => {
					st.out.writes.splice( st.out.writes.indexOf( w ), 1 );
					( st.out.settled ??= [] ).push( { node: ref, block: rec.name, slot: '', property: w.prop, value: json( w.after ), widths: w.widths, reason: 'part-held', detail: `${ parts[ i ].attr } holds this draft element's ${ w.prop } on the ${ parts[ i ].slot } part of the same block, so the root does not take it too (the skeleton names ${ family } apart)` } );
				} );
				undone++;
			}
		}
	}
	return undone;
}
