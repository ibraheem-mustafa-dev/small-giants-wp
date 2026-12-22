// What a walker config's pairs tell Solve to leave as Fill wrote it (lib/fill-config.mjs::liveReads):
//   - `held` ({ property: why }): a property Solve does not write on the pair's block. It covers the block's root and the part the
//     pair reads that property on (`liveAt`), since a row on that property names whichever of the two the walker measured.
//   - `heldTiers` ({ ref, attr, widths }): a setting whose value Fill computed rather than copied from the draft (a list's gap with
//     the draft line's width added). No row of any property or part writes that setting's tier at those widths.
import { TIER_OF } from './fill-held.mjs';
import { setAttr } from './tree.mjs';

export function holdsOf( pairs = [] ) {
	const props = Object.fromEntries( pairs.filter( ( p ) => p.held ).map( ( p ) => [ p.name, { why: p.held, at: p.liveAt || {} } ] ) );
	const tiers = {};
	for ( const { heldTiers: h, held } of pairs.filter( ( p ) => p.heldTiers ) ) {
		( tiers[ h.ref ] ||= {} )[ h.attr ] = { tiers: h.widths.map( ( w ) => TIER_OF[ w ] ), why: Object.values( held || {} )[ 0 ] };
	}
	return { props, tiers };
}

// Why a group's property is not Solve's to write on its block, or null.
export function heldProperty( holds, group ) {
	const pair = holds.props?.[ group.pair ];
	const why = group.state ? null : pair?.why[ group.prop ];
	return why && [ '', pair.at[ group.prop ] ].includes( group.path ?? '' ) ? why : null;
}

// A write as it may be made on a node: the held tiers of its setting keep the node's own values. Returns { write } (the write
// itself where nothing of the setting is held), or { why } where only held tiers would change.
export function keepHeldTiers( holds, ref, node, write ) {
	const held = holds.tiers?.[ ref ]?.[ write.attr ];
	const current = node.attributes?.[ write.attr ];
	if ( ! held || ! current || 'object' !== typeof current ) {
		return { write };
	}
	const { after } = setAttr( structuredClone( node ), write );
	const value = { ...( after && 'object' === typeof after ? after : {} ) };
	for ( const tier of held.tiers ) {
		undefined === current[ tier ] ? delete value[ tier ] : ( value[ tier ] = current[ tier ] );
	}
	const changed = Object.keys( { ...value, ...current } ).some( ( k ) => JSON.stringify( value[ k ] ) !== JSON.stringify( current[ k ] ) );
	return changed ? { write: { ...write, value, merge: 'replace' } } : { why: held.why };
}
