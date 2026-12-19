// The residual Custom CSS writer on a size cap the draft lifts where it cannot bind (lib/fill-residual-css.mjs::capUnbound, Spec 48
// FR-48-109). The draft's picture is an element with no cap (`max-width: none`); the block caps its picture at its container
// (`max-width: 100%`). The About timeline's photo box is 362px wide inside a 368px frame in the draft, so the two paint alike, but Fill
// wrote `max-width: none` as a rule: the clone's picture, whose width is its file's, then drew at 1600px inside the frame and showed a
// cropped slice of the photo (IN-098). A cap removal is settled as the block's own paint when the draft's box fits inside its
// container's at every stated width and the block's measured cap is a percentage of the container of 100 or more. Contacts no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const db = openDb( fixtureDb( { blocks: [ { slug: 'sgs/tl', title: 'Timeline', category: 'sgs', type: 'dynamic' } ], block_attributes: ext( 'sgs/tl' ) } ) );

const W = [ 375, 768, 1440 ];
const FRAME = '.tl__frame';
const PIC = `${ FRAME } > .tl__pic`;
const calWith = ( cap ) => ( { settings: {}, elements: Object.fromEntries( [ '', FRAME, PIC ].map( ( k ) => [ k, Object.fromEntries( W.map( ( w ) => [ w, { display: 'block', 'max-width': PIC === k ? cap : 'none', 'max-height': PIC === k ? cap : 'none' } ] ) ) ] ) ) } );
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };

function world( { pic = { w: 362, h: 452 }, frame = { w: 368, h: 460 } } = {} ) {
	const flat = [ { name: 'sgs/tl', attributes: {}, ref: 'n0' } ];
	const targets = [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: `0:${ FRAME }`, index: 0, slot: FRAME, finder: 'b' }, { id: `0:${ PIC }`, index: 0, slot: PIC, finder: 'c' } ];
	const nodes = [ { index: 0, name: 'sgs/tl', parent: null, node: flat[ 0 ], children: [], targets } ];
	const box = ( s ) => ( { rect: { x: 0, y: 0, w: s.w, h: s.h }, styles: { display: 'block' }, layoutDisplay: 'block' } );
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': box( { w: 900, h: 600 } ), [ `0:${ FRAME }` ]: box( frame ), [ `0:${ PIC }` ]: box( pic ) } ] ) );
	return { flat, nodes, reads: { widths, sweep: {} }, refOf: ( n ) => n.ref };
}
const row = ( property, value ) => ( { node: 'n0', block: 'sgs/tl', slot: PIC, state: null, property, value, reason: `no-setting: no ${ property } setting on sgs/tl paints "${ PIC }"; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting's measured effect reaches ${ property } on this element | 5 judges: nothing written, so the walker judges the row` } );
const run = ( w, cap, rows ) => residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: rows, calFor: () => calWith( cap ), snapshot, scope: 'tl', date: '2026-12-19' } );
const css = ( w ) => w.flat[ 0 ].attributes.sgsCustomCss;

test( 'MUST FAIL: max-width none on a picture that fits inside its frame, where the block caps it at 100%, is the block\'s own paint: no rule', () => {
	const w = world();
	const r = run( w, '100%', [ row( 'max-width', 'none' ) ] );
	assert.equal( css( w ), undefined, 'no max-width rule on the picture' );
	assert.equal( r.unmapped.length, 0 );
	assert.equal( r.answered.length, 1 );
	assert.match( r.answered[ 0 ].settledDetail, /caps this part at its container \(max-width 100%\) and the draft's box fits inside its container's at 375, 768, 1440/ );
} );

test( 'MUST FAIL: the same for the height cap', () => {
	const w = world();
	run( w, '100%', [ row( 'max-height', 'none' ) ] );
	assert.equal( css( w ), undefined );
} );

test( 'negative control: a picture wider than its frame in the draft is held to it by no cap there, so the rule is kept', () => {
	const w = world( { pic: { w: 500, h: 452 } } );
	run( w, '100%', [ row( 'max-width', 'none' ) ] );
	assert.match( css( w ), /max-width: none/ );
} );

test( 'negative control: a block cap in pixels can bind, so the lifted cap is written', () => {
	const w = world();
	run( w, '320px', [ row( 'max-width', 'none' ) ] );
	assert.match( css( w ), /max-width: none/ );
} );

test( 'negative control: a draft cap of its own (not none) is written', () => {
	const w = world();
	run( w, '100%', [ row( 'max-width', '300px' ) ] );
	assert.match( css( w ), /max-width: 300px/ );
} );

test( 'negative control: a cap the draft lifts at one width and sets at another is written', () => {
	const w = world();
	run( w, '100%', [ row( 'max-width', '{"375":"none","768":"none","1440":"300px"}' ) ] );
	assert.match( css( w ), /max-width/ );
} );

test( 'a value read as one per width (every width none) is held like the plain value', () => {
	const w = world();
	run( w, '100%', [ row( 'max-width', '{"375":"none","768":"none","1440":"none"}' ) ] );
	assert.equal( css( w ), undefined );
} );

test( 'negative control: a block cap under the whole container (50%) can bind, so the lifted cap is written', () => {
	const w = world();
	run( w, '50%', [ row( 'max-width', 'none' ) ] );
	assert.match( css( w ), /max-width: none/ );
} );
