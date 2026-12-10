// The animations a disclosure mounts when it opens (Spec 48 FR-48-25, EC-013): a template element inside an `sc-if` on a state
// key (`menuOpen`, `modalOpen`) is mounted when the key turns true, so its CSS animation starts then. The inventory's template
// records read the element's own `animation` declaration and called it `load` (it runs while the declaration applies), which
// Apply's drawer family cannot tell from a page-load entrance: it takes an animation the draft starts when a disclosure opens
// by its trigger (lib/apply-drawer-core.mjs::isOpenRecord: a `state` trigger that names the key or reads `false -> true`).
// A K record whose element sits wholly under the `sc-if`s of an interactive group that is a drawer, menu, modal or accordion
// surface, with a key the group forces to true, takes that state trigger and the key. The same rewrite makes the surface's
// state list the record's (lib/intake-inventory-surfaces.mjs lists the records a state names by `trigger.state_keys`).
// Never a block name or a draft name: the surface kinds are the handoff schema's.

// The surface kinds a user opens and closes: their mounted content plays when the state opens.
export const DISCLOSURE_KINDS = [ 'drawer', 'menu', 'modal', 'accordion' ];

// The template element numbers under one element of a component (itself included): `elements` is the stamped list
// (lib/intake-census-template.mjs), each with `n` and its `parent`'s `n`.
export function subtreeOf( elements, n ) {
	const kids = new Map();
	for ( const e of elements ) {
		kids.set( e.parent, [ ...( kids.get( e.parent ) || [] ), e.n ] );
	}
	const out = new Set( [ String( n ) ] );
	const walk = ( at ) => ( kids.get( at ) || [] ).forEach( ( k ) => out.has( k ) || ( out.add( k ), walk( k ) ) );
	walk( String( n ) );
	return out;
}

// The state keys the group's forcing patches set to `true` (lib/intake-defects-keys.mjs::patchesOf): the keys that open it.
export const openKeysOf = ( patches ) => [ ...new Set( patches.flatMap( ( p ) => Object.entries( p ) ).filter( ( [ , v ] ) => true === v ).map( ( [ k ] ) => k ) ) ];

// Rewrites the load trigger of the group's mounted K records to the open trigger. `records` the animation records, `metaOf( record )`
// their meta (`tpl`: `<component>:<n>` of each template element the record names), `group` { comp, patches (the forcing patches of the group's keys), rows (sc-if census rows) },
// `elements` the component's stamped elements, `kind` the surface's kind. Returns the records rewritten.
export function openTriggers( { records, metaOf, group, elements, kind } ) {
	const keys = openKeysOf( group.patches );
	if ( ! DISCLOSURE_KINDS.includes( kind ) || ! keys.length ) {
		return [];
	}
	const under = new Set( group.rows.flatMap( ( r ) => [ ...subtreeOf( elements, r.draftId.slice( r.draftId.lastIndexOf( ':' ) + 1 ) ) ] ) );
	const gate = group.rows.map( ( r ) => String( r.detail?.value ?? '' ).trim() ).filter( Boolean )[ 0 ] ?? keys.join( ', ' );
	const hit = records.filter( ( r ) => {
		const tpl = metaOf( r )?.tpl || [];
		return 'css-animation' === r.mechanism && 'load' === r.trigger?.type && 'active' === ( r.status ?? 'active' ) && tpl.length > 0
			&& tpl.every( ( t ) => t.startsWith( `${ group.comp }:` ) && under.has( t.slice( t.lastIndexOf( ':' ) + 1 ) ) );
	} );
	for ( const r of hit ) {
		r.trigger = { type: 'state', detail: `${ keys.join( ', ' ) } changes from false to true (the element mounts under the sc-if on ${ gate })`, state_keys: keys };
	}
	return hit;
}
