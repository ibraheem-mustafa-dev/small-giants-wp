// The tone colours of a menu's row chips (rule badgeTones, data/skeleton-decisions.json; lib/skeleton-item-tones.mjs): propose set the
// block's per-item tone map (`itemBadgeTones`: { identifier: letter }) where the draft's chips paint more than one background, the
// first look being the block's own. This pass writes each tone's colours into the tone's own settings (`badgeColourA`,
// `badgeTextColourA`): the background the draft's chip of that look paints, and the text colour a read chip of that look shows, each
// written the way every colour of the site is (the palette token the snapshot carries, else the hex; Spec 32 FR-32-29).
// Nothing is written for a node whose tone map is empty, or whose chips share one look. Returns { writes, notes }.
import fs from 'fs';
import { parseColour, snapColour, toHex } from './normalise.mjs';
import { setAttr } from './tree.mjs';
import { chipRows, toneOfLooks } from './skeleton-item-tones.mjs';
import { inventoryModel } from './skeleton-model.mjs';
import { DECISIONS_FILE } from './skeleton-facts.mjs';

export const toneRule = () => JSON.parse( fs.readFileSync( DECISIONS_FILE, 'utf8' ) ).rules?.badgeTones ?? null;

const tokenOf = ( raw, snapshot ) => {
	const c = parseColour( String( raw ?? '' ) );
	if ( ! c || 0 === c.a ) {
		return null;
	}
	const hit = snapshot?.palette ? snapColour( toHex( c ), snapshot ) : null;
	return hit ? hit.value : toHex( c );
};

// nodes, flat, refOf: the run's; inventory: the surface's skeleton inventory; reads: the draft read; snapshot: the site's theme snapshot.
export function itemToneWrites( { nodes, flat, refOf, inventory, reads, snapshot = null, rule = toneRule() } ) {
	const out = { writes: [], notes: [] };
	if ( ! rule || ! inventory ) {
		return out;
	}
	const m = inventoryModel( inventory );
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		const nav = m.byKey[ rec.node?.draftRef?.tpl ];
		if ( rec.name !== rule.block || ! nav || ! Object.keys( node?.attributes?.[ rule.setting ] ?? {} ).length ) {
			continue;
		}
		const rows = chipRows( { nav, m } );
		const letters = toneOfLooks( rows, rule );
		for ( const [ look, letter ] of Object.entries( letters ) ) {
			const names = rule.tones?.[ letter ];
			if ( ! names ) {
				continue;
			}
			// A read chip of this look: the target whose draft element is a chip painting it.
			const chips = new Set( rows.filter( ( r ) => r.look === look ).map( ( r ) => r.chip.key ) );
			const target = rec.targets.find( ( t ) => chips.has( rec.node?.draftSlots?.[ t.slot ]?.tpl ) );
			const text = target ? [ 1440, 768, 375 ].map( ( w ) => reads.widths?.[ w ]?.[ target.id ]?.styles?.color ).find( Boolean ) : null;
			const values = { [ names.background ]: tokenOf( look, snapshot ), ...( text ? { [ names.colour ]: tokenOf( text, snapshot ) } : {} ) };
			for ( const [ attr, value ] of Object.entries( values ) ) {
				if ( ! value || JSON.stringify( value ) === JSON.stringify( node.attributes?.[ attr ] ) ) {
					continue;
				}
				const { before, after } = setAttr( node, { attr, value, merge: 'replace' } );
				out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: '(content)', attr, before, after, widths: [], how: 'content' } );
			}
			out.notes.push( `${ refOf( node ) } ${ rec.name }: the chips painted ${ look } are tone ${ letter } (${ names.background }${ text ? `, ${ names.colour }` : '' })` );
		}
	}
	return out;
}
