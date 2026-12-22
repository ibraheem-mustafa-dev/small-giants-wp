// A tpl finder names its draft element by position, so a finder written on one version of the draft can resolve to a neighbour on another.
// The skeleton records the element's tag (`draftFingerprint.tag`): a root finder that resolves to another tag reads the wrong element,
// and Fill refuses it. A node drawn from width alternatives (`widthAlternatives`) reads another element at some widths by design.
import { finderKind } from './fill-skeleton.mjs';

// nodes: lib/fill-skeleton.mjs::skeletonNodes; reads: lib/fill-read.mjs::readDraft's result. One record per node at its first misread width.
export function finderTagProblems( { nodes, reads } ) {
	const out = [];
	for ( const rec of nodes ) {
		const saved = rec.node.draftFingerprint?.tag;
		if ( ! saved || 'tpl' !== finderKind( rec.node.draftRef ) || rec.node.widthAlternatives ) {
			continue;
		}
		for ( const [ width, snaps ] of Object.entries( reads.widths || {} ) ) {
			const snap = snaps[ `${ rec.index }:` ];
			if ( snap && ! snap.missing && snap.tag && snap.tag !== saved ) {
				out.push( { index: rec.index, block: rec.name, tpl: rec.node.draftRef.tpl, saved, read: snap.tag, width: Number( width ) } );
				break;
			}
		}
	}
	return out;
}

export const finderTagMessage = ( surface, problems ) => `stale-finder: fill ${ surface }: ${ problems.length } finder${ 1 === problems.length ? ' resolves' : 's resolve' } to another element than the skeleton was written on; run the inventory and propose stages again (lib/fill-finder-tag.mjs): ${ problems.map( ( p ) => `node ${ p.index } ${ p.block } ${ p.tpl } saved <${ p.saved }>, read <${ p.read }> at ${ p.width }px` ).join( '; ' ) }`;
