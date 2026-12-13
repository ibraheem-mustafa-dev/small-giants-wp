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

// A parent's write at such an element of a setting that paints more than the property read (a preset: an accordion's
// `accordionStyle: card`, written for the closed row's ground, also draws a shadow and an 8px gap between the rows) where the
// block inside it wrote that property on its own root: the inner block's write gives the draft's value without the rest, so
// the parent's write is undone (the setting back to its value before Fill's first write of it) and settled `child-held`.
// Undone only when every write of that setting by the parent is such a write. `effectsOf( rec, attr )` is the calibration's
// list of the other paint the setting changes ("<path>|<property>"). Returns the number of settings undone.
export function childHeldWrites( st, effectsOf ) {
	let undone = 0;
	for ( const rec of st.nodes ) {
		const inner = below( st, rec.index ).filter( ( r ) => r.targets.some( ( t ) => '' === t.slot ) );
		const ref = refOf( st.flat[ rec.index ] );
		const mine = st.out.writes.filter( ( w ) => w.node === ref );
		const heldBy = ( w ) => {
			const t = rec.targets.find( ( x ) => '' !== x.slot && x.slot === ( w.readSlot ?? w.slot ) );
			const child = t && inner.find( ( r ) => json( r.targets.find( ( x ) => '' === x.slot ).finder ) === json( t.finder ) );
			const cref = child ? refOf( st.flat[ child.index ] ) : null;
			return child && st.out.writes.some( ( x ) => x.node === cref && '' === ( x.slot ?? '' ) && x.prop === w.prop && ! x.state === ! w.state ) ? child : null;
		};
		for ( const attr of [ ...new Set( mine.map( ( w ) => w.attr ) ) ] ) {
			const rows = mine.filter( ( w ) => w.attr === attr );
			const others = ( effectsOf( rec, attr ) || [] ).map( String ).filter( ( e ) => ! rows.some( ( w ) => e.endsWith( `|${ w.prop }` ) ) );
			const held = rows.map( heldBy );
			if ( ! others.length || held.some( ( c ) => ! c ) ) {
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
// it, the part's write kept) and settled `part-held`, when the part slot reads the same element and wrote that family's longhand.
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
		const partOf = ( w ) => mine.find( ( x ) => '' !== ( x.slot ?? '' ) && ! x.state && x.prop === w.prop && x.attr !== w.attr && rec.targets.some( ( t ) => t.slot === x.slot && json( t.finder ) === json( root.finder ) ) );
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
