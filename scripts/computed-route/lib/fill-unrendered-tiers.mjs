// A surface fill opens by its state (a mega panel) renders only at the widths its opener reaches (lib/fill-read.mjs: a width it does not
// render at is not read, every target missing there). A pass that turns such a width's empty read into a value (a picture `{ kind: 'none' }`,
// a width `auto`) writes a tier no visitor to the draft ever sees: the panel is not on screen there. dropUnrendered takes every tablet or
// mobile tier a write holds at a width the surface did not render at, while the desktop width did render, off the node's setting and off the
// write, so that width inherits; what the drawer's own copy of a mega panel shows there is written by the apply stage's drawer rules
// (lib/apply-chrome-drawer-grid.mjs, lib/apply-chrome-drawer-look.mjs).
// `rendered`: lib/fill-read.mjs's `opener.widths` ({ [width]: { ok } }); `writes`: Fill's writes ({ index, attr, after }); `flat`: the tree's
// nodes by index. Returns { dropped: [ { node, attr, tiers } ], notes }.
import { WIDTH_TIER } from './media/kind-per-width.mjs';

// A per-device value: an object whose every key is a device (a setting may hold only its mobile tier).
const DEVICES = new Set( Object.values( WIDTH_TIER ) );
const tierObject = ( v ) => !! v && 'object' === typeof v && ! Array.isArray( v ) && Object.keys( v ).length > 0 && Object.keys( v ).every( ( k ) => DEVICES.has( k ) );

export function dropUnrendered( { rendered = {}, writes = [], flat = [] } ) {
	const shown = ( w ) => true === rendered[ w ]?.ok;
	const unseen = Object.entries( WIDTH_TIER ).sort( ( a, b ) => b[ 0 ] - a[ 0 ] ).filter( ( [ w, tier ] ) => 'desktop' !== tier && w in rendered && ! shown( w ) ).map( ( [ , tier ] ) => tier );
	const out = { dropped: [], notes: [] };
	if ( ! unseen.length || ! shown( Object.keys( WIDTH_TIER ).find( ( w ) => 'desktop' === WIDTH_TIER[ w ] ) ) ) {
		return out;
	}
	for ( const w of writes ) {
		const held = flat[ w.index ]?.attributes?.[ w.attr ];
		const tiers = unseen.filter( ( t ) => ( tierObject( held ) && t in held ) || ( tierObject( w.after ) && t in w.after ) );
		if ( ! tiers.length ) {
			continue;
		}
		tiers.forEach( ( t ) => {
			tierObject( held ) && delete held[ t ];
			tierObject( w.after ) && delete w.after[ t ];
		} );
		out.dropped.push( { node: w.node, attr: w.attr, tiers } );
	}
	out.dropped.length && out.notes.push( `tiers at widths the surface does not render at, dropped so they inherit: ${ out.dropped.map( ( d ) => `${ d.node } ${ d.attr } ${ d.tiers.join( '+' ) }` ).join( ', ' ) }` );
	return out;
}
