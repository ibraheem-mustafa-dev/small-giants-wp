// The resting look of a copy the draft shows open at rest (Spec 48 FR-48-6). A block that keeps its units' open look as its
// own settings (an accordion's itemBackgroundOpen and itemShadowOpen) reads the open unit's element at a part it reads in that
// state (the target's `state`, lib/skeleton-child-slots.mjs::unitSlots). The unit block reading the same element as its root
// read it in that state too, so it wrote the open look as its own resting look (the first FAQ item yellow and shadowed while
// closed). For each property the block above wrote from that part, the unit's settings take the value its sibling copies of the
// same draft template hold (each closed copy read its own resting element); where the copies disagree the unit keeps its read.
// Never a block name, a slot name or a value.
import { refOf } from './tree.mjs';

const json = ( v ) => JSON.stringify( v );
// A finder's draft template: the copy index dropped (`Root/245#0` and `Root/245#1` are one template).
const tplOf = ( f ) => String( f?.tpl ?? f ?? '' ).replace( /#\d+$/, '' );

// The block above `rec` with a part read in a state at rec's own root element: { up, ref, target }, or null.
function stateHolder( st, rec, root ) {
	for ( let i = rec.parent; null !== i && undefined !== i; i = st.nodes[ i ].parent ) {
		const target = st.nodes[ i ].targets.find( ( t ) => '' !== t.slot && t.state && json( t.finder ) === json( root.finder ) );
		if ( target ) {
			return { up: st.nodes[ i ], ref: refOf( st.flat[ i ] ), target };
		}
	}
	return null;
}

// Rewrites each such unit's settings in place. Returns the number of settings changed and rows settled.
export function openCopyRest( st ) {
	let changed = 0;
	for ( const rec of st.nodes ) {
		const root = rec.targets.find( ( t ) => '' === t.slot );
		const hold = root?.finder && null !== rec.parent && undefined !== rec.parent ? stateHolder( st, rec, root ) : null;
		if ( ! hold ) {
			continue;
		}
		const held = st.out.writes.filter( ( w ) => w.node === hold.ref && ( w.readSlot ?? w.slot ) === hold.target.slot );
		const props = new Set( held.map( ( w ) => w.prop ) );
		const ref = refOf( st.flat[ rec.index ] );
		const own = st.out.writes.filter( ( w ) => w.node === ref && '' === ( w.slot ?? '' ) && props.has( w.prop ) );
		const copies = st.nodes[ rec.parent ].children.map( ( i ) => st.nodes[ i ] ).filter( ( r ) => {
			const t = r !== rec && r.name === rec.name ? r.targets.find( ( x ) => '' === x.slot ) : null;
			return !! t?.finder && json( t.finder ) !== json( root.finder ) && tplOf( t.finder ) === tplOf( root.finder );
		} );
		if ( ! copies.length ) {
			continue;
		}
		// A property of the open look no setting of the unit holds (its shadow: an UNMAPPED row that would become Custom CSS
		// drawing the open look at rest) is left to the block above where every copy reports the same resting value for it, or
		// none reports it: the copies' rows stand for the unit's resting look.
		const crefs = copies.map( ( c ) => refOf( st.flat[ c.index ] ) );
		for ( const u of st.out.unmapped.filter( ( x ) => x.node === ref && '' === ( x.slot ?? '' ) && props.has( x.property ) ) ) {
			const theirs = crefs.map( ( c ) => st.out.unmapped.find( ( x ) => x.node === c && '' === ( x.slot ?? '' ) && x.property === u.property ) );
			const reported = theirs.filter( Boolean );
			if ( reported.length && ( reported.length < theirs.length || reported.some( ( x ) => json( x.value ) !== json( reported[ 0 ].value ) ) ) ) {
				continue;
			}
			st.out.unmapped.splice( st.out.unmapped.indexOf( u ), 1 );
			( st.out.settled ??= [] ).push( { node: ref, block: rec.name, slot: '', property: u.property, value: u.value, widths: u.widths, reason: 'parent-held', detail: `${ hold.up.name } ${ hold.ref } reads this draft element in its ${ hold.target.state } state on its part "${ hold.target.slot }" and holds that look (${ [ ...new Set( held.filter( ( h ) => h.prop === u.property ).map( ( h ) => h.attr ) ) ].join( ', ' ) }); ${ reported.length ? `its sibling copies report ${ reported[ 0 ].value } at rest` : 'no sibling copy reports it at rest' } (${ String( u.reason ).split( ':' )[ 0 ] })` } );
			changed++;
		}
		const node = st.flat[ rec.index ];
		for ( const attr of [ ...new Set( own.map( ( w ) => w.attr ) ) ] ) {
			const values = copies.map( ( c ) => st.flat[ c.index ].attributes?.[ attr ] );
			if ( values.some( ( v ) => json( v ) !== json( values[ 0 ] ) ) ) {
				continue;
			}
			const rows = own.filter( ( w ) => w.attr === attr );
			const before = rows[ 0 ].before;
			const rest = values[ 0 ];
			if ( undefined === rest ) {
				delete node.attributes[ attr ];
			} else {
				node.attributes[ attr ] = structuredClone( rest );
			}
			for ( const w of rows ) {
				st.out.writes.splice( st.out.writes.indexOf( w ), 1 );
				( st.out.settled ??= [] ).push( { node: ref, block: rec.name, slot: '', property: w.prop, value: json( w.after ), widths: w.widths, reason: 'parent-held', detail: `${ hold.up.name } ${ hold.ref } reads this draft element in its ${ hold.target.state } state on its part "${ hold.target.slot }" and holds that look (${ [ ...new Set( held.filter( ( h ) => h.prop === w.prop ).map( ( h ) => h.attr ) ) ].join( ', ' ) }); this copy's resting ${ attr } is its sibling copies' (${ undefined === rest ? 'unset' : json( rest ) })` } );
			}
			if ( json( rest ) !== json( before ?? undefined ) && undefined !== rest ) {
				st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: rows[ 0 ].prop, attr, before, after: structuredClone( rest ), widths: rows[ 0 ].widths, how: 'open-copy-rest', note: `the resting value of the sibling copies of ${ tplOf( root.finder ) }, whose open look ${ hold.up.name } holds` } );
			}
			changed++;
		}
	}
	return changed;
}
