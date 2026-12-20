// A part the draft draws only in a state of its own surface (lib/fill-appearing.mjs): a header's account button wears a dot while the visitor
// is signed in, an `sc-if` child absent from the page Fill reads at rest. The surface's record names the state (`signed in`) and the way in
// (`L.setState({user: {...}})`); the reader enters it, lists the stamped elements that exist only there, pairs the one inside a node's own
// draft element with the one part of the block printed under a boolean setting, and gives the node a target read in that state.
// MUST FAIL: without the reader the page at rest shows no dot, so no part is paired and the show setting is never written.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { appearingWays, readAppearing, switchedParts, pairAppearing, addAppearing, partPresenceDecisions } from '../lib/fill-appearing.mjs';

let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( async () => {
	await browser?.close();
} );

// A draft stand-in: component Root draws two buttons (tpl 3 and tpl 5), each holding a stamped label; while `user` is set the first button
// also holds a stamped dot (tpl 4) and, with `two`, a second dot (tpl 6) of the same tag. `ul` is a stamped element drawn only while `menu` is set.
const PAGE = ( { two = false, inner = false } ) => `<!doctype html><body><div class="sc-host" data-sc-name="Root" id="h"></div><script>
const host = document.getElementById('h');
const logic = { state: { user: null, menu: false }, setState(p) { Object.assign(this.state, p); draw(); } };
host['__reactFiber$x'] = { stateNode: { logic, __name: 'Root' }, return: null };
function draw() {
	const u = logic.state.user;
	host.innerHTML = '<button data-dc-tpl="3"><span data-dc-tpl="7">A</span>' + (u ? '<span data-dc-tpl="4">' + (${ inner } ? '<span data-dc-tpl="10"></span>' : '') + '</span>' + (${ two } ? '<span data-dc-tpl="6"></span>' : '') : '') + '</button>'
		+ '<button data-dc-tpl="5"><span data-dc-tpl="8">B</span></button>' + (logic.state.menu ? '<ul data-dc-tpl="9"></ul>' : '');
}
draw();
</script></body>`;

const open = async ( opts = {} ) => {
	const page = await browser.newPage( { viewport: { width: 1440, height: 800 } } );
	await page.setContent( PAGE( opts ) );
	return page;
};

const RECORD = {
	dc: 'Root',
	states: [
		{ name: 'default', state_keys: {}, how_to_reach: '' },
		{ name: 'signed in (a dot on the account icon)', state_keys: { user: '{first,last}' }, how_to_reach: 'L.setState({user:{first:"Aisha",last:"Khan"}})' },
		{ name: 'menu', state_keys: { menu: true }, how_to_reach: '' },
	],
};

const CAL = { conditionalParts: { '.sgs-icon__shape > .sgs-icon__dot': { tag: 'span', setting: 'showSignedInDot', parent: '.sgs-icon__shape' }, '.sgs-icon__link': { tag: 'a', setting: 'linkUrl' } } };
const SCHEMA = { showSignedInDot: { type: 'boolean', default: false }, linkUrl: { type: 'string', default: '' } };
const nodes = () => [ { index: 0, name: 'sgs/icon', node: { draftRef: { tpl: 'Root/3#0' } }, targets: [] }, { index: 1, name: 'sgs/icon', node: { draftRef: { tpl: 'Root/5#0' } }, targets: [] } ];
const calFor = () => CAL;
const schemaOf = () => SCHEMA;

test( 'the ways into a surface\'s non-default states: a setState call and a key, never the page at rest', () => {
	const ways = appearingWays( { record: RECORD } );
	assert.deepEqual( ways.map( ( w ) => [ w.state, w.via ] ), [ [ 'signed in (a dot on the account icon)', 'reach' ], [ 'menu', 'state' ] ], 'a key whose value is a description is no key to set; the how_to_reach call is the way' );
	assert.equal( ways[ 0 ].calls[ 0 ].args, '{user:{first:"Aisha",last:"Khan"}}' );
	assert.ok( ! ways.some( ( w ) => /default/.test( w.state ) ), 'a state named default is the page at rest' );
	assert.deepEqual( appearingWays( { record: null } ), [] );
} );

test( 'MUST FAIL WITHOUT THE READER: the dot that exists only signed in is found inside the account button and read there', async () => {
	const page = await open();
	const ways = appearingWays( { record: RECORD } ).filter( ( w ) => /signed in/.test( w.state ) );
	const seen = await readAppearing( { page, ways } );
	assert.deepEqual( seen.gaps, [] );
	assert.deepEqual( seen.found.map( ( f ) => [ f.key, f.tag ] ), [ [ 'Root/4#0', 'span' ] ] );
	assert.ok( seen.found[ 0 ].parent === 'Root/3#0', 'the dot sits directly in the first button' );
	const paired = pairAppearing( { nodes: nodes(), found: seen.found, calFor, schemaOf } );
	assert.deepEqual( paired.pairs.map( ( p ) => [ p.index, p.slot, p.finder.tpl, p.setting ] ), [ [ 0, '.sgs-icon__shape > .sgs-icon__dot', 'Root/4#0', 'showSignedInDot' ] ] );
	assert.deepEqual( paired.ambiguous, [] );
	const ns = nodes();
	addAppearing( ns, paired.pairs );
	assert.deepEqual( ns[ 0 ].targets.map( ( t ) => [ t.slot, t.finder, t.scoped ] ), [ [ '.sgs-icon__shape > .sgs-icon__dot', { tpl: 'Root/4#0' }, true ] ] );
	const reveal = ns[ 0 ].targets[ 0 ].reveal;
	assert.equal( reveal.component, 'Root', 'a reveal reads the part in the state that shows it' );
	assert.equal( reveal.calls[ 0 ].ident, 'L' );
	assert.deepEqual( ns[ 0 ].node.draftSlotReveals[ '.sgs-icon__shape > .sgs-icon__dot' ], reveal );
	assert.deepEqual( ns[ 1 ].targets, [], 'the other account button holds no such part' );
	assert.ok( ns[ 0 ].node.draftSlots[ '.sgs-icon__shape > .sgs-icon__dot' ] );
	await page.close();
} );

test( 'a way entered by a setState call (the shape the handoff records) reaches the same dot and restores the draft', async () => {
	const page = await open();
	const calls = { component: 'Root', via: 'reach', state: 'signed in', keep: [], calls: [ { ident: 'L', args: '{user:{first:"Aisha"}}' } ] };
	const seen = await readAppearing( { page, ways: [ calls ] } );
	assert.deepEqual( seen.found.map( ( f ) => f.key ), [ 'Root/4#0' ] );
	assert.equal( await page.evaluate( () => document.querySelectorAll( '[data-dc-tpl="4"]' ).length ), 0, 'the draft is back at rest after the read' );
	await page.close();
} );

test( 'the draft state is restored after every state, so a later state is judged against the page at rest', async () => {
	const page = await open();
	const seen = await readAppearing( { page, ways: appearingWays( { record: RECORD } ) } );
	assert.deepEqual( seen.found.map( ( f ) => [ f.way.state.slice( 0, 6 ), f.key ] ).sort(), [ [ 'menu', 'Root/9#0' ], [ 'signed', 'Root/4#0' ] ].sort() );
	assert.equal( await page.evaluate( () => document.querySelectorAll( '[data-dc-tpl="4"], [data-dc-tpl="9"]' ).length ), 0 );
	await page.close();
} );

test( 'two elements of the part\'s tag appearing in one node pair nothing and are named', async () => {
	const page = await open( { two: true } );
	const seen = await readAppearing( { page, ways: appearingWays( { record: RECORD } ).filter( ( w ) => /signed in/.test( w.state ) ) } );
	const paired = pairAppearing( { nodes: nodes(), found: seen.found, calFor, schemaOf } );
	assert.deepEqual( paired.pairs, [] );
	assert.equal( paired.ambiguous.length, 2 );
	assert.match( paired.ambiguous[ 0 ].reason, /2 such elements appear/ );
	await page.close();
} );

test( 'an element that appears outside every node, or of a tag no switched part prints as, is paired to nothing', async () => {
	const page = await open();
	const seen = await readAppearing( { page, ways: appearingWays( { record: RECORD } ) } );
	const paired = pairAppearing( { nodes: nodes(), found: seen.found, calFor, schemaOf } );
	assert.deepEqual( paired.pairs.map( ( p ) => p.finder.tpl ), [ 'Root/4#0' ], 'the menu list (Root/9#0) is in no node' );
	const ul = pairAppearing( { nodes: nodes(), found: [ { way: { state: 's', component: 'Root', via: 'state', keys: {} }, key: 'Root/4#0', tag: 'ul', parent: 'Root/3#0', inside: [ 'Root/3#0' ] } ], calFor, schemaOf } );
	assert.deepEqual( ul.pairs, [], 'a <ul> is no part the block prints under a boolean' );
	await page.close();
} );

test( 'a part the node already holds a draft element for is not read again', () => {
	const ns = nodes();
	ns[ 0 ].node.draftSlots = { '.sgs-icon__shape > .sgs-icon__dot': { tpl: 'Root/99#0' } };
	const f = [ { way: { state: 's', component: 'Root', via: 'state', keys: {} }, key: 'Root/4#0', tag: 'span', parent: 'Root/3#0', inside: [ 'Root/3#0' ] } ];
	assert.deepEqual( pairAppearing( { nodes: ns, found: f, calFor, schemaOf } ).pairs, [] );
} );

test( 'only a part printed under a boolean setting that is off by default is switched', () => {
	assert.deepEqual( switchedParts( { cal: CAL, schema: SCHEMA } ), { '.sgs-icon__shape > .sgs-icon__dot': { tag: 'span', setting: 'showSignedInDot' } } );
	assert.deepEqual( switchedParts( { cal: CAL, schema: { showSignedInDot: { type: 'boolean', default: true } } } ), {}, 'a part printed by default is not switched on by the draft' );
} );

test( 'a drawn switched part writes its show setting on; a skeleton value that contradicts it is a note', () => {
	const evidence = { '.sgs-icon__shape > .sgs-icon__dot': true, '.sgs-icon__link': true };
	const on = partPresenceDecisions( { calibration: CAL, schema: SCHEMA, attributes: {}, evidence } );
	assert.deepEqual( on.writes, [ { attr: 'showSignedInDot', value: true, merge: 'replace' } ] );
	assert.deepEqual( partPresenceDecisions( { calibration: CAL, schema: SCHEMA, attributes: {}, evidence: {} } ).writes, [] );
	assert.deepEqual( partPresenceDecisions( { calibration: CAL, schema: SCHEMA, attributes: { showSignedInDot: true }, evidence } ).writes, [] );
	const no = partPresenceDecisions( { calibration: CAL, schema: SCHEMA, attributes: { showSignedInDot: false }, evidence } );
	assert.deepEqual( no.writes, [] );
	assert.equal( no.notes.length, 1 );
} );

test( 'what sits inside an element that appears is that element\'s own: only the outermost new element is a part', async () => {
	const page = await open( { inner: true } );
	const seen = await readAppearing( { page, ways: appearingWays( { record: RECORD } ).filter( ( w ) => /signed in/.test( w.state ) ) } );
	assert.deepEqual( seen.found.map( ( f ) => f.key ), [ 'Root/4#0' ] );
	assert.equal( pairAppearing( { nodes: nodes(), found: seen.found, calFor, schemaOf } ).pairs.length, 1 );
	await page.close();
} );

test( 'a state that holds at some widths only is a layout of the page, never entered as a visitor\'s state', () => {
	const record = { dc: 'Root', states: [ { name: 'narrow bar', state_keys: { w: '< 768', menu: true }, how_to_reach: '' }, ...RECORD.states ] };
	const ways = appearingWays( { record, widthKeys: new Map( [ [ 'Root', new Set( [ 'w' ] ) ] ] ) } );
	assert.ok( ! ways.some( ( w ) => /narrow/.test( w.state ) ) );
	assert.ok( ways.some( ( w ) => /signed in/.test( w.state ) ) );
} );
