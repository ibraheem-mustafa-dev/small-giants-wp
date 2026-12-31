// A Fill scroll entrance against the draft's start line and the site reveal default (Spec 38A §8.1, FR-38A-62 to 64): the
// entrance carries the line the draft's observer states, and one the default already gives its block is not saved.
import { templateKey } from './fact-key.mjs';
import { defaultRule } from './apply-motion-default.mjs';
import { matchingRule, wrapsItems } from '../../../plugins/sgs-blocks/src/blocks/extensions/motion/entrance/site-default.js';

// The start line a draft's observer states: the bottom value of its negative `rootMargin`, in percent, else null. A record
// writes it as `rootMargin 0px 0px -4% 0px` or as the observer's own options (`rootMargin:'0px 0px -6% 0px'`).
export function startLine( detail ) {
	const m = /rootMargin['"]?\s*:?\s*['"]?[-\d.]+(?:px|%)?\s+[-\d.]+(?:px|%)?\s+-([\d.]+)%/.exec( detail ?? '' );
	return m ? Number( m[ 1 ] ) : null;
}

// The code's scroll records with `startLine`, taken from the animations.json records that target the same elements (the
// code-derived record names the observer but not its options). Elements that state different lines give none.
export function withStartLines( records, facts ) {
	return records.map( ( r ) => {
		if ( 'scroll-into-view' !== r.trigger?.type ) {
			return r;
		}
		const ids = [ r.element?.template_tpl_id ?? [] ].flat();
		const lines = new Set( ids.flatMap( ( tpl ) => ( facts?.elements?.[ templateKey( { dc: r.element.dc, tpl } ) ]?.effects ?? [] )
			.filter( ( e ) => 'self' === e.reach && 'scroll-into-view' === e.trigger?.type )
			.map( ( e ) => startLine( e.trigger.detail ) ) ).filter( ( x ) => null !== x ) );
		return 1 === lines.size ? { ...r, startLine: [ ...lines ][ 0 ] } : r;
	} );
}

// The blocks the default never reaches, with everything inside them (Sgs_Motion_Reveal_Default::excluded).
const OUTSIDE = /^sgs\/(?:site-header|site-footer|nav-bar|nav-drawer|mega-)/;
const outside = ( b ) => OUTSIDE.test( b.name ) || [ 'tagName', 'area', 'slug' ].some( ( k ) => [ 'header', 'footer' ].includes( b.attributes?.[ k ] ) );

// The delay the `item` rule gives the child at `index` of `total` (Sgs_Motion_Reveal_Default::delay).
function itemDelay( entrance, index, total ) {
	const step = Number( entrance.staggerStep );
	if ( ! ( step > 0 ) ) {
		return 0;
	}
	const every = Number( entrance.staggerEvery ) > 0 ? Number( entrance.staggerEvery ) : Math.max( 1, total );
	return Math.min( ( index % every ) * step, Number( entrance.staggerCap ?? Infinity ) );
}

// Whether the block's stored root entrance is exactly what `rule` would give it.
function sameAsRule( block, rule, delay, raw ) {
	const held = block.attributes?.sgsMotion?.elements?.root?.entrance;
	if ( ! held?.base || 1 !== Object.keys( held ).length || ( 'item' === rule && Number( held.base.values?.delay ?? 0 ) !== delay ) ) {
		return false;
	}
	const { entrance } = raw.settings.custom;
	const only = { ...raw, settings: { ...raw.settings, custom: { ...raw.settings.custom, entrance: { ...entrance, reveal: { [ rule ]: entrance.reveal[ rule ] } } } } };
	return null !== defaultRule( held.base, only );
}

// The document without its root entrance, or undefined when nothing is left in it.
function withoutEntrance( doc ) {
	const next = structuredClone( doc );
	delete next.elements.root.entrance;
	Object.keys( next.elements.root ).length || delete next.elements.root;
	return Object.keys( next.elements ).length || Object.keys( next ).some( ( k ) => ! [ 'v', 'elements' ].includes( k ) ) ? next : undefined;
}

// Removes from a page or post tree every root entrance the site default gives the same block, walking it as the renderer does
// (includes/motion/class-sgs-motion-reveal-default.php::resolve): outside the first section, header and footer parts, the h2
// and the text after it take `heading`, and each child of the outermost grid or wrapped row takes `item` with its own delay.
// Returns { writes, notes }: `writes` without the motion the tree no longer saves.
export function dropDefaultEntrances( { tree, writes, rawSnapshot, content, defaultsOf, refOf } ) {
	const reveal = rawSnapshot?.settings?.custom?.entrance?.reveal;
	if ( ! content || ! reveal ) {
		return { writes, notes: [] };
	}
	const dropped = new Map();
	const walk = ( list, up, sections = false ) => {
		let afterH2 = false;
		list.forEach( ( b, index ) => {
			const attributes = b.attributes ?? {};
			const defaults = defaultsOf( b.name );
			const off = up.off || outside( b );
			const first = up.first || ( sections && 0 === index );
			const rule = off || first ? null : matchingRule( { blockName: b.name, attributes, defaults, afterH2, parent: up.items ?? {}, reveal } );
			const delay = 'item' === rule ? itemDelay( rawSnapshot.settings.custom.entrance, index, list.length ) : 0;
			if ( rule && sameAsRule( b, rule, delay, rawSnapshot ) ) {
				const ref = refOf( b );
				const next = withoutEntrance( attributes.sgsMotion );
				dropped.set( ref, { block: b.name, rule, next } );
				next ? ( attributes.sgsMotion = next ) : delete attributes.sgsMotion;
			}
			afterH2 = 'sgs/heading' === b.name && 'h2' === ( attributes.level ?? defaults?.level?.default );
			const kids = b.innerBlocks ?? [];
			const claims = ! up.claimed && kids.length >= 2 && wrapsItems( attributes, defaults ) && 'div' === ( attributes.tagName ?? defaults?.tagName?.default ?? 'div' );
			walk( kids, { off, first, claimed: up.claimed || claims, items: claims && ! b.attributes?.sgsMotion?.stagger?.apply ? { attributes, defaults, childCount: kids.length } : null } );
		} );
	};
	// A lone `main` wrapper is transparent: its children are the page's sections.
	const lone = 1 === tree.length && 'main' === tree[ 0 ].attributes?.tagName;
	walk( lone ? tree[ 0 ].innerBlocks ?? [] : tree, { off: false, first: false, claimed: false, items: null }, true );
	const kept = writes.flatMap( ( w ) => {
		const gone = 'sgsMotion' === w.attr && dropped.get( w.node );
		if ( ! gone || ! w.after?.elements?.root?.entrance ) {
			return [ w ];
		}
		const after = withoutEntrance( w.after );
		return JSON.stringify( after ) === JSON.stringify( w.before ) ? [] : [ { ...w, after } ];
	} );
	return { writes: kept, notes: [ ...dropped ].map( ( [ node, d ] ) => `${ node } ${ d.block }: root entrance not saved, the site default's ${ d.rule } rule gives it` ) };
}
