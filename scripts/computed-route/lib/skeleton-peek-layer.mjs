// The layer and ring of a pointer-tracked image reveal are drawn by the card's cursor-field effect, never built as blocks (data/skeleton-decisions.json
// `rules.cursorRevealLayer`, Spec 48 FR-48-6). The draft's own pointer handler names the card: lib/motion-behaviours.mjs::recogniseBehaviour
// answers an effect row for a cursor-field image reveal, whose host hook (`[data-peek]`) the template elements carry
// (lib/motion-behaviours.mjs::hostsFromTemplate), and lib/motion-peek-parts.mjs::peekParts finds the layer, the ring and the layer's image under
// that card. Nothing here reads a class name.
import { recogniseBehaviour, hostOf, hostsFromTemplate } from './motion-behaviours.mjs';
import { peekParts } from './motion-peek-parts.mjs';
import { templateOf } from './motion-behaviour-settings.mjs';

// The reveal pieces of the draft, by template key: Map { <layer or ring key> => { host, role: 'layer' | 'ring', image } }.
// records: the intake motion inventory's records; factRecord: the client's fact record.
export function peekReveals( { records = [], factRecord = null } ) {
	const out = new Map();
	const template = factRecord ? templateOf( factRecord ) : null;
	if ( ! template || ! records.length ) {
		return out;
	}
	for ( const r of records ) {
		const hook = hostOf( r );
		const b = hook ? recogniseBehaviour( r, { records, template } ) : null;
		if ( 'effect' !== b?.kind || ! b.effects.some( ( e ) => 'cursor-field' === e.effect && 'image-reveal' === e.values?.field ) ) {
			continue;
		}
		for ( const host of hostsFromTemplate( template, [ hook ] ).get( hook ) || [] ) {
			const parts = peekParts( { host, template } );
			if ( ! parts ) {
				continue;
			}
			out.set( parts.layer, { host, role: 'layer', image: parts.image } );
			parts.ring && out.set( parts.ring, { host, role: 'ring', image: null } );
		}
	}
	return out;
}
