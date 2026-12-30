// What a list's groups show once they are opened (Spec 48 FR-48-61): a group closed at rest (a filter, an accordion) shows its body
// only in the states the inventory read by pressing its heading (`revealed`, lib/skeleton-reveal.mjs). A state's records hold only
// what it adds, and a loop is numbered from the top of each read, so an element's place is read in the state's own records:
//   - its own parents there, up to a group, and `within` where the record above it was dropped as one already listed
//     (lib/reveal-merge.mjs::mergeRevealRecords): the group is then exact, whatever it holds;
//   - in an inventory read without `within` the parent is only a number, so a group is known by its choices: two or more of the
//     `names` the caller gives, hanging from one place, and its body is what hangs from that place beside them.
//   - an element several states show is given once, in the state that joins theirs, with the inventory's own record in `record`.
// Pure: the inventory model in, elements out.
import { revealId, stable } from './reveal-merge.mjs';

const squash = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();
const shown = ( e ) => Object.values( e.visible || {} ).some( Boolean );

// One state for an element two states show (a phone's drawer, open, with the group open in it): both together where they agree.
const bothStates = ( a, b ) => ( a.component === b.component && Object.keys( b.keys ).every( ( k ) => ! ( k in a.keys ) || stable( a.keys[ k ] ) === stable( b.keys[ k ] ) ) ? { component: a.component, keys: { ...a.keys, ...b.keys } } : a );

// m: the inventory model; list: the element holding the groups; groups: [ { key, row } ], each group's element and the child of it
// holding its label, which is no part of its body; isControl( element ): whether an element is a control (words alone, with neither a
// control nor a choice, open no group). Returns { body( group key, names ) -> [ element ], loose() -> [ element ] }: `loose` is every
// worded element a state adds to the list whose group the inventory cannot say and no body took, beside those shown at rest.
export function openedGroups( { m, list, groups, isControl } ) {
	const rows = new Map( groups.map( ( g ) => [ g.key, g.row ] ) );
	const states = new Map();
	( m.revealed || [] ).filter( shown ).forEach( ( e ) => states.set( revealId( e.reveal ), [ ...( states.get( revealId( e.reveal ) ) || [] ), e ] ) );
	const added = new Map( ( m.revealed || [] ).map( ( e ) => [ e.key, e ] ) );
	const inList = ( key, seen = [] ) => key === list.key || ( !! key && ! seen.includes( key ) && inList( ( m.byKey[ key ] ?? added.get( key ) )?.parentKey, [ ...seen, key ] ) );
	const views = [ ...states.values() ].map( ( records ) => {
		const own = new Map( records.map( ( e ) => [ e.key, e ] ) );
		return records.map( ( e ) => {
			const path = [ e.key ];
			let top = e;
			while ( own.has( top.parentKey ) && ! rows.has( top.parentKey ) ) {
				top = own.get( top.parentKey );
				path.push( top.key );
			}
			path.push( ...( rows.has( top.parentKey ) ? [ top.parentKey ] : top.within ?? [] ) );
			const at = path.findIndex( ( k ) => rows.has( k ) );
			// `exact`: the state says which group the element is in, or that it is in none.
			return { e, top: top.key, from: top.parentKey, exact: at >= 0 || !! top.within, group: at > 0 && ! path.slice( 0, at ).includes( rows.get( path[ at ] ) ) ? path[ at ] : null };
		} );
	} );
	const lineOf = ( e ) => [ e.key.replace( /#\d+$/, '' ), e.tag, squash( m.words( e ) ) ].join( '|' );
	const taken = new Set();
	const read = new Map();
	const partIn = ( view, key, names ) => {
		const mine = view.filter( ( v ) => v.group === key );
		if ( mine.some( ( { e } ) => isControl( e ) || names.has( squash( m.words( e ) ) ) ) ) {
			return mine;
		}
		const options = view.filter( ( v ) => ! v.exact && names.has( squash( m.words( v.e ) ) ) && inList( v.from ) );
		const places = [ ...new Set( options.map( ( o ) => o.from ) ) ].filter( ( p ) => new Set( options.filter( ( o ) => o.from === p ).map( ( o ) => squash( m.words( o.e ) ) ) ).size >= 2 );
		return view.filter( ( v ) => ! v.exact && places.includes( v.from ) && v.top !== rows.get( key ) );
	};
	const body = ( key, names = new Set() ) => {
		const id = stable( [ key, [ ...names ] ] );
		if ( ! read.has( id ) ) {
			const found = new Map();
			for ( const view of views ) {
				// An element an earlier state showed under another number is the same element, never a second one.
				const before = new Set( [ ...found.values() ].map( lineOf ) );
				for ( const { e } of partIn( view, key, names ) ) {
					taken.add( e );
					const same = found.get( e.key );
					if ( same && lineOf( same ) === lineOf( e ) ) {
						found.set( e.key, { ...same, reveal: bothStates( same.reveal, e.reveal ), record: same.record ?? same } );
					} else if ( ! same && ! before.has( lineOf( e ) ) ) {
						found.set( e.key, e );
					}
				}
			}
			read.set( id, [ ...found.values() ] );
		}
		return read.get( id );
	};
	const loose = () => {
		const known = new Set( [ ...m.els.filter( shown ), ...taken ].map( lineOf ) );
		return views.flat().filter( ( v ) => ! v.exact && /\p{L}/u.test( m.words( v.e ) ) && inList( v.from ) && ! known.has( lineOf( v.e ) ) && known.add( lineOf( v.e ) ) ).map( ( v ) => v.e );
	};
	return { body, loose };
}
