// A property the root reads that belongs to the part sharing its draft element (lib/fill-shared-element.mjs::rootTwinProps): the
// part's own target defers it to the root (`root-held`: no setting of the part paints it), and the root's row is refused for a
// setting that sits on another part (`unpaired-part`: a badge's line height named for the basket button's own). The value then
// reaches no element. Where the root's row is refused that way, a part of the block shares the root's draft element and no setting of
// that part paints or reads the property, the row is the part's: it is raised again at the part's slot as a `no-setting` row, which the
// Custom CSS pass writes on that part (the button's own line height; a button's UA style sets it where its parent's does not reach).
// Returns { unmapped: the rows with the re-aimed ones replaced, aimed: [ the re-aimed rows ] }.
import { canonicalName } from './css-families.mjs';
import { rootTwinProps } from './fill-shared-element.mjs';


export function twinReaim( { unmapped, nodes, flat, refOf, calFor } ) {
	const byRef = new Map( nodes.map( ( rec ) => [ refOf( flat[ rec.index ] ), rec ] ) );
	const aimed = [];
	const rows = unmapped.map( ( row ) => {
		if ( '' !== ( row.slot ?? '' ) || row.state || ! /^unpaired-part:/.test( String( row.reason ?? '' ) ) ) {
			return row;
		}
		const rec = byRef.get( row.node );
		const root = rec?.targets.find( ( t ) => '' === t.slot );
		const cal = rec ? calFor( rec.name, rec ) : null;
		if ( ! root || ! cal ) {
			return row;
		}
		const prop = canonicalName( row.property );
		const part = rec.targets.find( ( t ) => t.slot && rootTwinProps( cal, rec, t ) && ! rootTwinProps( cal, rec, t ).has( prop ) );
		if ( ! part ) {
			return row;
		}
		const next = { ...row, slot: part.slot, reason: `no-setting: no setting of ${ rec.name } paints ${ prop } on ${ part.slot }, the part that shares this draft element with the root (${ row.reason.slice( 0, 90 ) })` };
		aimed.push( next );
		return next;
	} );
	return { unmapped: rows, aimed };
}
