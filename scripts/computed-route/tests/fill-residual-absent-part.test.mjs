// A part the draft does not draw at a width where the block's own element is drawn is not styled there (lib/fill-residual-css.mjs):
// the pinned timeline's header row is drawn at 1440 and absent where the draft draws its swipe strip, so its padding and width cap
// (Custom CSS, no setting holds them) held over every width and pushed the narrow hint 40px right. The rule now holds over the widths
// the row is drawn at. Contacts no site (tools/run-tests.mjs). Mutation list: tests/fill-residual-absent-part.mutations.json.
// Run: node --test tests/fill-residual-absent-part.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const db = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/strip', title: 'Strip', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [ ...ext( 'sgs/strip' ) ],
} ) );
const W = [ 375, 768, 1440 ];
const perW = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const cal = { settings: {}, elements: { '': perW( { display: 'block' } ), '.s__row': perW( { display: 'block' } ) } };
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const PART = '.s__row';
const drawn = { rect: { x: 0, y: 0, w: 300, h: 40 }, styles: { display: 'block', 'padding-left': '40px' }, layoutDisplay: 'block' };

// One node with a root and a header row; `gone` are the widths the row is absent at, `rootGone` those the block's own element is.
function world( { gone = [ 375, 768 ], rootGone = [] } = {} ) {
	const flat = [ { name: 'sgs/strip', attributes: {}, ref: 'n0' } ];
	const nodes = [ { index: 0, name: 'sgs/strip', parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: `0:${ PART }`, index: 0, slot: PART, finder: 'b' } ] } ];
	const widths = Object.fromEntries( W.map( ( w ) => [ w, {
		'0:': rootGone.includes( w ) ? { missing: true } : { rect: { x: 0, y: 0, w: 300, h: 80 }, styles: { display: 'block' }, layoutDisplay: 'block' },
		[ `0:${ PART }` ]: gone.includes( w ) ? { missing: true } : drawn,
	} ] ) );
	return { flat, nodes, reads: { widths, sweep: {} }, refOf: ( n ) => n.ref };
}
const row = { node: 'n0', block: 'sgs/strip', slot: PART, state: null, property: 'padding-left', value: '40px', reason: 'no-setting: sgs/strip has no setting for padding-left; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting\'s measured effect reaches padding-left on this element | 5 judges: nothing written' };
const run = ( w ) => residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: [ row ], calFor: () => cal, snapshot, scope: 'about', date: '2026-12-19' } );
const css = ( w ) => w.flat[ 0 ].attributes.sgsCustomCss;

test( 'MUST FAIL: a part absent where the block\'s own element is drawn holds its rule over the widths it is drawn at only', () => {
	const w = world();
	const r = run( w );
	assert.match( css( w ), /^@media \(min-width: \d+px\) \{ & \.s__row \{ padding-left: 40px; \} \}$/, 'no rule below the width the row is drawn from' );
	assert.equal( r.rules.length, 1 );
	assert.doesNotMatch( css( w ), /max-width|^& \.s__row/ );
	assert.deepEqual( r.rules[ 0 ].range.match( /^(\d+)px and up$/ ) && true, true );
} );

test( 'negative controls: a part drawn at every width, and one absent where its block is too, keep the rule at every width', () => {
	const every = world( { gone: [] } );
	run( every );
	assert.equal( css( every ), '& .s__row { padding-left: 40px; }' );
	const both = world( { gone: [ 375, 768 ], rootGone: [ 375, 768 ] } );
	run( both );
	assert.equal( css( both ), '& .s__row { padding-left: 40px; }', 'the block is not drawn there either: nothing to leave out' );
} );
