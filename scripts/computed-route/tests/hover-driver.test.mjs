// What sets off a hover effect (lib/hover-driver.mjs, Spec 48 FR-48-78): the draft's hover on a row or card drives things
// inside it, so the clone's layer listens to that card's hover group and the card is made one; an element's own hover stays
// its own. Fill (lib/fill-motion.mjs), Apply (arrow, process steps, timeline) and intake read the same decision, and
// lint.mjs refuses a second copy of it. Run: node --test tests/hover-driver.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { arrowHover } from '../lib/apply-chrome-cards.mjs';
import { numberHover } from '../lib/apply-chrome-number.mjs';
import { stateRule } from '../lib/apply-chrome-state.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
const { secondHoverDeciders } = await import( '../lint.mjs' );

// Loaded by name, so on a tree without the module each test that needs it fails on its own.
const driver = await import( '../lib/hover-driver.mjs' ).catch( () => ( {} ) );

const db = openDb();
const mdb = motionDb( db );
const schema = loadMotionSchema();
const rawSnapshot = { settings: { custom: { easing: { default: 'ease' }, duration: { fast: '250ms' }, distance: { md: '6px' } } } };

const rec = ( id, tpl, detail, props = [ { property: 'transform', from: 'translateX(var(--ax,0px))', to: 'translateX(4px)', duration_ms: 300 } ], description = 'span {{ arrowIcon }}' ) => ( {
	id, mechanism: 'css-transition', status: 'active', element: { dc: 'D', template_tpl_id: String( tpl ), description },
	trigger: { type: 'hover', detail }, duration_ms: 300, easing: 'ease', properties: props,
} );
const fromCard = ( id ) => `:hover - parent-driven: --ax set by :hover on tpl ${ id }`;
const OWN = ':hover rule (style-hover), applied with !important';

// --- The decision ---
const entry = ( block, ids, attrs = {} ) => ( { block, attrs, draws: ( id ) => ids.includes( id ) } );
const cards = ( block ) => 'sgs/container' === block;
const decide = ( records, chain, over = {} ) => driver.hoverDriver( { stated: driver.statedDrivers( records ), chain, canHoverAsCard: cards, ...over } );
const short = ( d ) => [ d.source, Boolean( d.makeCard ), Boolean( d.unplaced ) ];

test( 'MUST FAIL: reported: an arrow the card drives listens to the card\'s hover group, and the card is made one', () => {
	assert.deepEqual( short( decide( [ rec( 'a', 61, fromCard( 59 ) ) ], [ entry( 'sgs/icon', [ 61 ] ), entry( 'sgs/container', [ 59 ] ) ] ) ), [ 'group', true, false ] );
} );

test( 'MUST FAIL: second case: a button in a card that is already a link listens to it, and nothing more is written', () => {
	const chain = [ entry( 'sgs/button', [ 153 ] ), entry( 'sgs/container', [ 152 ] ), entry( 'sgs/container', [ 151 ], { sgsBlockLink: '/a' } ) ];
	assert.deepEqual( short( decide( [ rec( 'a', 153, fromCard( 151 ) ) ], chain ) ), [ 'group', false, false ] );
} );

test( 'MUST FAIL: opposite: an element\'s own hover stays its own, whether stated on it or named as its own block', () => {
	const chain = [ entry( 'sgs/icon', [ 61 ] ), entry( 'sgs/container', [ 59 ] ) ];
	assert.deepEqual( short( decide( [ rec( 'a', 61, OWN ) ], chain ) ), [ null, false, false ] );
	assert.deepEqual( short( decide( [ rec( 'a', 61, 'style-hover on the same element' ) ], chain ) ), [ null, false, false ] );
	assert.deepEqual( short( decide( [ rec( 'a', 61, fromCard( 61 ) ) ], chain ) ), [ null, false, false ] );
	assert.equal( decide( [ rec( 'a', 61, fromCard( 61 ) ) ], chain, { part: 'icon' } ).source, 'root' );
} );

test( 'MUST FAIL: invented: a printed item, a nearer group in the way, a driver no block draws, and a move a browser saw', () => {
	const gallery = [ entry( 'sgs/brand-strip', [ 90 ] ) ];
	assert.equal( decide( [ rec( 'a', 90, fromCard( 7 ) ) ], gallery, { isItemHost: true } ).source, 'item' );
	assert.equal( decide( [ rec( 'a', 90, fromCard( 90 ) ) ], gallery, { isItemHost: true, part: 'item' } ).source, 'item' );
	const nested = [ entry( 'sgs/icon', [ 5 ] ), entry( 'sgs/container', [ 4 ], { sgsBlockLink: '/inner' } ), entry( 'sgs/container', [ 1 ] ) ];
	assert.deepEqual( short( decide( [ rec( 'a', 5, fromCard( 1 ) ) ], nested ) ), [ null, false, true ] );
	const stray = [ entry( 'sgs/icon', [ 5 ] ), entry( 'sgs/container', [ 4 ] ) ];
	assert.deepEqual( short( decide( [ rec( 'a', 5, fromCard( 99 ) ) ], stray ) ), [ null, false, true ] );
	// A state read saw an ancestor move it: the nearest box that can be a hover group.
	const seen = { id: 'r', trigger: { type: 'hover' }, ancestorDriven: { id: null }, properties: [] };
	assert.deepEqual( short( decide( [ seen ], stray ) ), [ 'group', true, false ] );
	assert.deepEqual( short( decide( [ { ...rec( 'a', 5, fromCard( 4 ) ), status: 'dead-code' } ], stray ) ), [ null, false, false ] );
} );

test( 'MUST FAIL: intake\'s wording for a custom property an ancestor sets is read back as that ancestor', () => {
	const detail = driver.parentDrivenDetail( [ '--ax', '--tb' ], 12 );
	assert.deepEqual( driver.namedDrivers( { trigger: { detail } } ), [ 12 ] );
	assert.equal( driver.isOwnStyleHover( { trigger: { detail: 'the parent\'s style-hover sets --ax' } } ), false );
	assert.equal( driver.isOwnStyleHover( { trigger: { detail: OWN } } ), true );
} );

// --- Fill ---
const node = ( index, name, tpl, parent ) => ( { index, name, parent, targets: [ { id: `${ index }:`, slot: '', finder: { tpl: `Site/${ tpl }#0` } } ] } );
const fill = ( record, attrs = {} ) => {
	const nodes = [ node( 0, 'sgs/container', 59, null ), node( 1, 'sgs/icon', 61, 0 ) ];
	const flat = [ { name: 'sgs/container', attributes: { ...attrs }, ref: 'card' }, { name: 'sgs/icon', attributes: {}, ref: 'arrow' } ];
	motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records: [ { ...record, element: { ...record.element, dc: 'Site' } } ], mdb, schema, rawSnapshot, db } );
	return { card: flat[ 0 ].attributes.hoverAsCard, source: flat[ 1 ].attributes.sgsMotion?.elements?.root?.hover?.state?.source, state: flat[ 1 ].attributes.sgsMotion?.elements?.root?.hover?.state };
};

test( 'MUST FAIL: Fill gives a parent-driven arrow the group source and makes its card a hover group', () => {
	const out = fill( rec( 'TR-015', 61, fromCard( 59 ) ) );
	assert.equal( out.state.values.translateX, 4 );
	assert.deepEqual( [ out.source, out.card ], [ 'group', true ] );
} );

test( 'negative control: Fill leaves an arrow with its own hover on its own hover, and the card as it was', () => {
	const out = fill( rec( 'TR-015', 61, OWN ) );
	assert.equal( out.state.values.translateX, 4 );
	assert.deepEqual( [ out.source, out.card ], [ undefined, undefined ] );
} );

// --- Apply ---
const pair = ( ref, id ) => ( { ref, tpl: `Root/${ id }#0` } );
const arrowCtx = ( records, blocks ) => ( { db, rawSnapshot, block: 'sgs/button', saved: blocks.btn.attrs, target: pair( 'btn', 418 ), surface: { pairs: [ pair( 'card', 410 ), pair( 'btn', 418 ) ] }, all: { blocks }, recordsIndex: recordIndex( records, 'D' ) } );
const arrow = [ rec( 'TR-106', 419, fromCard( 410 ) ) ];

test( 'MUST FAIL: Apply makes the card round a parent-driven button arrow a hover group and gives the layer the group source', () => {
	const items = arrowHover( arrowCtx( arrow, { card: { block: 'sgs/container', attrs: {} }, btn: { block: 'sgs/button', attrs: {}, parent: 'card' } } ) );
	assert.equal( items[ 0 ].writes[ 0 ].value.elements.icon.hover.state.source, 'group' );
	assert.deepEqual( [ items[ 1 ]?.ref, items[ 1 ]?.block, items[ 1 ]?.writes ], [ 'card', 'sgs/container', [ { attr: 'hoverAsCard', value: true } ] ] );
} );

test( 'MUST FAIL: a card that does not hold the button, or cannot be a hover group, gets nothing', () => {
	for ( const blocks of [
		{ card: { block: 'sgs/container', attrs: { sgsBlockLink: '/x' } }, btn: { block: 'sgs/button', attrs: {} } },
		{ card: { block: 'sgs/text', attrs: {} }, btn: { block: 'sgs/button', attrs: {}, parent: 'card' } },
	] ) {
		const items = arrowHover( arrowCtx( arrow, blocks ) );
		assert.equal( items.length, 1 );
		assert.equal( items[ 0 ].writes[ 0 ].value.elements.icon.hover.state.source, undefined );
	}
} );

const badge = ( detail ) => [ rec( 'TR-034', 12, detail, [ { property: 'transform', from: null, to: 'scale(1.1)' }, { property: 'background-color', from: '#000', to: '#fff' } ], 'div badge' ) ];
const stepsCtx = ( detail ) => ( { db, rawSnapshot, block: 'sgs/process-steps', saved: {}, target: { ref: 's', tpl: 'Root/10#0', owns: [ 12 ], reach: [ 12 ] }, draft: {}, aux: {}, recordsIndex: recordIndex( badge( detail ), 'D' ) } );
const badgeProps = ( detail ) => [ ...stateRule( stepsCtx( detail ) ), ...numberHover( stepsCtx( detail ) ) ].map( ( i ) => i.prop );

test( 'MUST FAIL: a badge the draft repaints from its parent\'s style-hover is not the badge\'s own hover', () => {
	assert.deepEqual( badgeProps( 'the parent\'s style-hover sets --bg' ), [] );
	assert.ok( badgeProps( OWN ).includes( 'numberHoverTrigger' ) );
} );

// --- One decision only ---
test( 'MUST FAIL: lint names each way a second copy of the decision is written, and passes a file that calls the module', () => {
	const copies = [
		'const p = /set by :hover on tpl (\\d+)/.exec( d );',
		'if ( /parent-driven/.test( d ) ) {}',
		'const own = /style-hover/.test( r.trigger?.detail ?? \'\' );',
		'const group = attrs.sgsBlockLink || attrs.sgsBlockLinkAuto;',
		'const FLAGS = [ \'hoverAsCard\', \'sgsBlockLink\' ];',
		'if ( saved.hoverAsCard || saved.sgsBlockLink ) {}',
		'layer.source = \'group\';',
		'return { values, source: \'item\' };',
	];
	copies.forEach( ( src ) => assert.ok( secondHoverDeciders( src ).length, src ) );
	const fine = [
		'// parent-driven records name the card\nconst n = namedDrivers( r );',
		'const link = attrs.sgsBlockLink || attrs.url; writes.push( { attr: \'hoverAsCard\', value: true } );',
		'const text = /style-hover="([^"]*)"/.exec( code );',
		'if ( \'group\' === layer.source ) {}',
	];
	fine.forEach( ( src ) => assert.deepEqual( secondHoverDeciders( src ), [], src ) );
} );
