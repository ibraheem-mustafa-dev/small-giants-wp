// Shared scaffolding for the fix-card tests of the Fill stage (tests/fix-R0xx.test.mjs): a one-node page whose block holds `attrs`,
// whose draft elements sit at the given slots, run through lib/fill-residual-css.mjs::residualCssWrites with the real framework DB
// and the block's checked-in fixture record (tests/fixtures/records, written by tools/record-fixtures.mjs: a clean checkout has no
// site-look folder or cache, so a test never reads the live record). Contacts no site.
import { residualCssWrites } from '../../lib/fill-residual-css.mjs';
import fs from 'node:fs';
import { loadCalibration } from '../../lib/cache.mjs';
import { recordFixtureFile } from '../../lib/setting-record.mjs';
import { FIXTURE_RECORDS } from '../../tools/record-fixtures.mjs';
import { openDb } from '../../lib/db.mjs';

export const db = openDb();
export const W = [ 375, 768, 1440 ];
export const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
// The block's fixture record for the client; a missing one is an error (loadCalibration alone would fall back to the live record).
export function calOf( block, client = 'mamas-munches-redesign' ) {
	if ( ! fs.existsSync( recordFixtureFile( FIXTURE_RECORDS, block, client ) ) ) {
		throw new Error( `no fixture record for ${ block } in ${ client }: node tools/record-fixtures.mjs --client ${ client } --blocks ${ block }` );
	}
	return loadCalibration( FIXTURE_RECORDS, block, client );
}

// One node `block` holding `attrs`, drawn at each of `slots` (the root '' always) as a 300x40 block box.
export function world( { block, attrs = {}, slots = [] } ) {
	const flat = [ { name: block, attributes: { ...attrs }, ref: 'n0' } ];
	const all = [ '', ...slots.filter( ( s ) => '' !== s ) ];
	const targets = all.map( ( slot ) => ( { id: `0:${ slot }`, index: 0, slot, finder: slot || 'root' } ) );
	const nodes = [ { index: 0, name: block, parent: null, node: flat[ 0 ], children: [], targets } ];
	const box = { rect: { x: 0, y: 0, w: 300, h: 40 }, styles: { display: 'block' }, layoutDisplay: 'block' };
	const widths = Object.fromEntries( W.map( ( w ) => [ w, Object.fromEntries( targets.map( ( t ) => [ t.id, box ] ) ) ] ) );
	return { block, flat, nodes, reads: { widths, sweep: {} }, refOf: ( n ) => n.ref };
}

// A "no setting paints it" residual row, the form Fill's resolver leaves for the residual pass.
export const row = ( w, slot, property, value, state = null ) => ( { node: 'n0', block: w.block, slot, state, property, value, reason: `no-setting: no ${ property } setting on ${ w.block } paints "${ slot }"; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting's measured effect reaches ${ property } on this element | 5 judges: nothing written` } );

export function runResidual( w, rows, { client } = {} ) {
	const cal = calOf( w.block, client );
	return residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: rows, calFor: () => cal, snapshot, scope: 'fix', date: '2026-12-12' } );
}
export const css = ( w ) => w.flat[ 0 ].attributes.sgsCustomCss;
