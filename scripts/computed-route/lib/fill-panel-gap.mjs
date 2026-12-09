// The offset of a panel the header opens below the header (lib/header-opens.mjs): the draft's shell sets it as its own
// top margin, and the clone's header menu places every panel it opens at the header's bottom plus its `submenuTopOffset`
// (includes/nav-menu-submenu-css.php), which Apply writes from the draft (lib/apply-panel-gap.mjs). So the surface root's
// `margin-top` row is settled here, never written on the panel: written there too, the gap would be painted twice.
import { perNode, regroup, answer, rowTarget, WIDTHS } from './fill-regap.mjs';

const PROP = 'margin-top';

// Settles the root's margin-top rows of a surface the header opens (`opened`); every other row is left as it was.
// Returns { unmapped, answered, notes }.
export function panelGapSettled( { unmapped, nodes, flat, refOf, opened } ) {
	const out = { unmapped: [], answered: [], notes: [] };
	for ( const row of perNode( unmapped ) ) {
		const hit = opened && PROP === row.property && ! row.state && '' === ( row.slot ?? '' ) ? rowTarget( { nodes, flat, refOf }, row ) : null;
		if ( ! hit || ! ( null === hit.rec.parent || undefined === hit.rec.parent ) ) {
			out.unmapped.push( row );
			continue;
		}
		out.answered.push( answer( row, WIDTHS ) );
		out.notes.push( `${ row.node } ${ hit.rec.name } margin-top: the gap below the header, held by the header menu's submenuTopOffset (lib/apply-panel-gap.mjs)` );
	}
	out.unmapped = regroup( out.unmapped );
	return out;
}
