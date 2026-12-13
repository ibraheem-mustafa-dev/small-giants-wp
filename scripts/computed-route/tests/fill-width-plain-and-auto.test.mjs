// A width the draft declares as a plain length at some widths and `auto` at others is written per device
// (lib/solve-rows.mjs::usedValueTarget). Real case: Indus's enquiry form Send button is `width: {{btnW}}` with
// btnW = mobile ? '100%' : 'auto' (declared 375 100%, 768 auto, 1440 auto; used 289px, 191.859px, 191.859px). One declared auto used to
// refuse the whole row ("used-value: width is the box's used size"), so the clone's 375 button stayed content-sized (191.859px) where
// the draft's fills its row (IN-151). Now the plain widths are written to the button's per-device customWidth with the switch that
// makes it paint (widthType custom), and an auto width no wider width cascades to is left to the block's own paint (a row settled as
// used-size, never an unmapped one); an auto narrower than a plain length is written `auto` so the wider value does not show there.
// Real Indus and Mama's button records.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { usedValueTarget, adoptUsedValue } from '../lib/solve-rows.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { recordFixtures } from '../lib/setting-record.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const BLOCK = 'sgs/button';
const ALL = [ 375, 768, 1440 ];
const FIXTURES = recordFixtures();
const snap = ( w ) => ( { styles: { display: 'inline-flex', width: w }, pseudo: {}, rect: { x: 0, y: 0, w: parseFloat( w ), h: 52 }, inFlow: true, words: 'Send message', href: null, layoutDisplay: 'block', layoutChildren: 0, el: '0.2' } );

function run( { client = 'indus-foods', used, declared } ) {
	const cal = loadCalibration( FIXTURE_RECORDS, BLOCK, client );
	const skeleton = [ { name: BLOCK, draftRef: 'b', attributes: { label: 'Send message' }, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ga' );
	const reads = { widths: Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': snap( used[ w ] ) } ] ) ), declared: Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': { width: declared[ w ] } } ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b ) => ( b === BLOCK ? cal : { block: b, elements: {}, settings: {}, discovered: {} } ), fixtures: FIXTURES, ledger: [], ledgerState: {} } );
	return { attrs: tree[ 0 ].attributes, out };
}
const widthRows = ( out ) => ( out.unmapped ?? [] ).filter( ( u ) => 'width' === u.property );
const INDUS = { used: { 375: '289px', 768: '191.859px', 1440: '191.859px' }, declared: { 375: '100%', 768: 'auto', 1440: 'auto' } };

for ( const client of [ 'indus-foods', 'mamas-munches-redesign' ] ) {
	test( `${ client }: a button declared 100% at 375 and auto above gets the 100% at mobile only, and no width row is refused`, () => {
		const { attrs, out } = run( { client, ...INDUS } );
		assert.deepEqual( attrs.customWidth, { mobile: '100%' } );
		assert.deepEqual( attrs.widthType, { desktop: 'custom', tablet: 'custom', mobile: 'custom' }, 'the switch customWidth needs to paint' );
		assert.deepEqual( widthRows( out ), [] );
		const left = ( out.settled ?? [] ).find( ( x ) => 'width' === x.property );
		assert.deepEqual( left?.widths, [ 768, 1440 ], 'the auto widths are named as the block\'s own paint' );
		assert.equal( left?.reason, 'used-size' );
	} );
}

test( 'an auto narrower than a plain length is written auto so the wider value does not cascade down', () => {
	const { attrs, out } = run( { used: { 375: '191.859px', 768: '600px', 1440: '800px' }, declared: { 375: 'auto', 768: '75%', 1440: '800px' } } );
	assert.equal( attrs.customWidth?.mobile, 'auto', JSON.stringify( attrs.customWidth ) );
	assert.equal( attrs.customWidth?.desktop, '800px' );
	assert.deepEqual( widthRows( out ), [] );
} );

test( 'controls: only auto widths, a calc or keyword width, and a plain length at every width behave as before', () => {
	const none = run( { used: INDUS.used, declared: { 375: 'auto', 768: 'auto', 1440: 'auto' } } );
	assert.equal( none.attrs.customWidth, undefined, 'nothing to write' );
	const calc = run( { used: INDUS.used, declared: { 375: '100%', 768: 'calc(50% - 4px)', 1440: 'auto' } } );
	assert.match( widthRows( calc.out )[ 0 ]?.reason ?? '', /^used-value/, 'a width that is neither plain nor auto is still a named row' );
	assert.equal( calc.attrs.customWidth, undefined );
	const keyword = run( { used: INDUS.used, declared: { 375: '100%', 768: 'max-content', 1440: 'auto' } } );
	assert.match( widthRows( keyword.out )[ 0 ]?.reason ?? '', /^used-value/ );
	const all = run( { used: { 375: '289px', 768: '400px', 1440: '400px' }, declared: { 375: '100%', 768: '400px', 1440: '400px' } } );
	assert.equal( all.attrs.customWidth?.mobile, '100%' );
	assert.equal( all.attrs.customWidth?.desktop, '400px' );
} );

test( 'usedValueTarget: the target keeps held widths, drops an auto nothing cascades to, and names every other form', () => {
	const target = ( declared, held = [] ) => usedValueTarget( 'width', { perWidth: { 375: '289px', 768: '191px', 1440: '191px' }, declared, held } );
	assert.deepEqual( target( { 375: '100%', 768: 'auto', 1440: 'auto' } ), { perWidth: { 375: '100%' }, left: [ '768', '1440' ] } );
	assert.deepEqual( target( { 375: 'auto', 768: 'auto', 1440: '50%' } ).perWidth, { 375: 'auto', 768: 'auto', 1440: '50%' } );
	assert.deepEqual( target( { 375: '100%', 768: '100%', 1440: '100%' } ), { perWidth: { 375: '100%', 768: '100%', 1440: '100%' }, left: [] } );
	assert.deepEqual( target( { 375: 'auto', 768: 'auto', 1440: 'auto' } ).gap, 'used-value', 'auto alone is no declared length' );
	assert.equal( target( { 375: '100%', 768: 'fit-content', 1440: 'auto' } ).gap, 'used-value' );
	assert.deepEqual( target( { 375: '100%', 768: 'auto', 1440: 'auto' }, [ '1440' ] ).perWidth, { 375: '100%', 768: 'auto', 1440: '191px' }, 'a held width keeps its decided value, and an auto below it is written so the held value does not cascade down' );
} );

// Solve (solve.mjs, the used-size branch) works on the group's measured widths, which hold every width's used pixels; the target
// it adopts must drop the widths left to the block, or the 191.859px the box happens to measure at tablet and desktop is written
// per device and freezes the fluid button (the R225 verifier's case).
test( 'MUST FAIL: Solve adopts the target and writes nothing at a width left to the block (declared 100%, auto, auto)', () => {
	const perWidth = { 375: '289px', 768: '191.859px', 1440: '191.859px' };
	const t = usedValueTarget( 'width', { perWidth: { ...perWidth }, declared: { 375: '100%', 768: 'auto', 1440: 'auto' } } );
	assert.deepEqual( t.left, [ '768', '1440' ] );
	assert.deepEqual( adoptUsedValue( perWidth, t ), { 375: '100%' } );
} );

test( 'control: an auto narrower than a plain length is adopted as auto, and a held width keeps its measured value', () => {
	const perWidth = { 375: '200px', 768: '320px', 1440: '640px' };
	const t = usedValueTarget( 'width', { perWidth: { ...perWidth }, declared: { 375: 'auto', 768: '50%' }, held: [ '1440' ] } );
	assert.deepEqual( adoptUsedValue( perWidth, t ), { 375: 'auto', 768: '50%', 1440: '640px' } );
} );
