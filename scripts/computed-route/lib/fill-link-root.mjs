// The link a block's root is read through (lib/skeleton-wrapper-link-slot.mjs::linkSlotOf): the draft sizes a logo by the link
// round it (`<a style="width:240px; max-width:100%; margin:0 auto">` round an image of `width:100%`), and the logo block paints
// that size on its root, so the link is the root's box. The skeleton names the dissolved link in the node's `draftLinkRoot`
// ({ ref, looks }), read as a target of its own (LINK_ROOT_SLOT, lib/fill-skeleton.mjs). This pass, made on the draft reads
// before Fill resolves anything (fill.mjs, beside stackOverlayLayers), replaces the root's read of every property of those looks
// (lib/skeleton-paint-conservation.mjs::lookOfProperty: width, max-width, the side margins) with the link's, at every width, in
// the 16px sweep and in the declared values (the root's own declared `width: 100%` is a share of the link, no size of its own),
// and removes the link's reads and target. Every other property stays the root element's own (an svg logo's colour).
// Mutates `reads` and the records' targets; returns one line per node folded.
import { LINK_ROOT_SLOT } from './fill-skeleton.mjs';
import { lookOfProperty } from './skeleton-paint-conservation.mjs';

export function foldLinkRoot( reads, nodes ) {
	const lines = [];
	for ( const rec of nodes ) {
		const looks = rec.node?.draftLinkRoot?.looks;
		const linkId = `${ rec.index }:${ LINK_ROOT_SLOT }`;
		const rootId = `${ rec.index }:`;
		if ( ! Array.isArray( looks ) || ! looks.length || ! rec.targets.some( ( t ) => t.id === linkId ) || ! rec.targets.some( ( t ) => t.id === rootId ) ) {
			continue;
		}
		const ours = ( p ) => looks.includes( lookOfProperty( p ) );
		const moved = new Set();
		const at = [];
		for ( const w of Object.keys( reads?.widths || {} ) ) {
			const link = reads.widths[ w ]?.[ linkId ]?.styles;
			const root = reads.widths[ w ]?.[ rootId ]?.styles;
			if ( link && root ) {
				Object.keys( root ).filter( ours ).forEach( ( p ) => delete root[ p ] );
				Object.keys( link ).filter( ours ).forEach( ( p ) => {
					root[ p ] = link[ p ];
					moved.add( p );
				} );
				at.push( Number( w ) );
				const declared = reads.declared?.[ w ];
				if ( declared ) {
					const own = Object.entries( declared[ rootId ] || {} ).filter( ( [ p ] ) => ! ours( p ) );
					const taken = Object.entries( declared[ linkId ] || {} ).filter( ( [ p ] ) => ours( p ) );
					( own.length || taken.length || declared[ rootId ] ) && ( declared[ rootId ] = Object.fromEntries( [ ...own, ...taken ] ) );
				}
			}
			delete reads.widths[ w ]?.[ linkId ];
			reads.declared?.[ w ] && delete reads.declared[ w ][ linkId ];
		}
		const series = reads.sweep?.[ linkId ];
		if ( series && at.length ) {
			const root = reads.sweep[ rootId ] ?? ( reads.sweep[ rootId ] = {} );
			Object.keys( root ).filter( ours ).forEach( ( p ) => delete root[ p ] );
			Object.keys( series ).filter( ours ).forEach( ( p ) => ( root[ p ] = series[ p ] ) );
		}
		reads.sweep && delete reads.sweep[ linkId ];
		rec.targets = rec.targets.filter( ( t ) => t.id !== linkId );
		lines.push( at.length ? `node ${ rec.index }: ${ [ ...moved ].sort().join( ', ' ) || 'nothing' } read at the root from the link round it (${ looks.join( ', ' ) }; ${ at.sort( ( a, b ) => a - b ).join( ', ' ) }px)` : `node ${ rec.index }: the link round it was not read at any width, so the root keeps its own ${ looks.join( ', ' ) }` );
	}
	return lines;
}
