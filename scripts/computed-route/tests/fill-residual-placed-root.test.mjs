// The residual writer on a block whose root and one inner part read one draft element (a logo block and its picture). Where the draft
// places that element out of flow, the position and offsets move the whole block: they are written on the root, never on the inner part,
// which would move inside a box still taking its place in the flow. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const db = openDb( fixtureDb( { blocks: [ { slug: 'sgs/mark', title: 'Mark', category: 'sgs', type: 'dynamic' } ], block_attributes: ext( 'sgs/mark' ) } ) );

const W = [ 375, 768, 1440 ];
const IMG = '.m__img';
const cal = { settings: {}, elements: Object.fromEntries( [ '', IMG ].map( ( k ) => [ k, Object.fromEntries( W.map( ( w ) => [ w, { display: 'block', position: 'static' } ] ) ) ] ) ) };
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };

function css( position, rows ) {
	const flat = [ { name: 'sgs/mark', attributes: {}, ref: 'n0' } ];
	const targets = [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: `0:${ IMG }`, index: 0, slot: IMG, finder: 'b' } ];
	const nodes = [ { index: 0, name: 'sgs/mark', parent: null, node: flat[ 0 ], children: [], targets } ];
	const box = { rect: { x: 300, y: 18, w: 40, h: 40 }, styles: { display: 'block', position }, layoutDisplay: 'block' };
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': box, [ `0:${ IMG }` ]: box } ] ) );
	const unmapped = [ '', IMG ].flatMap( ( slot ) => rows.map( ( [ property, value ] ) => ( { node: 'n0', block: 'sgs/mark', slot, state: null, property, value, reason: `no-setting: no ${ property } setting` } ) ) );
	residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, sweep: {} }, db, unmapped, calFor: () => cal, snapshot, scope: 'page', date: '2026-12-25' } );
	return flat[ 0 ].attributes.sgsCustomCss;
}

test( 'MUST FAIL: a fixed element\'s position and offsets are written on the root, not on the picture inside it', () => {
	const out = css( 'fixed', [ [ 'position', 'fixed' ], [ 'top', '18px' ], [ 'right', '18px' ] ] );
	assert.equal( out, '& { position: fixed; top: 18px; right: 18px; }' );
} );

test( 'negative control: an element left in the flow keeps its offsets on the inner part that paints it', () => {
	const out = css( 'relative', [ [ 'position', 'relative' ], [ 'top', '4px' ] ] );
	assert.match( out, /& \.m__img \{[^}]*top: 4px/ );
} );
