// Card R191, the root cause behind the lone hover colour. A draft element with no words of its own (Indus About's timeline list: a flex row
// of entries) has its text colour read off the paint carrying most of its text, the first date: transparent at 375 and 768 (an outlined
// number), gold at 1440 (the open entry). The list's own colour is the page's ink at every width. holdDefaults held the block's own hover
// colour at the nested date's gold (textColourHover = brand-gold) and the resting colour row, per-width from the same carrier, stayed open,
// so the clone showed ink at rest and gold on hover where the draft never changes. The page read now keeps each element's own colour
// (snap.ownColour) and a hold of a colour holds that, the colour `currentcolor` and the element's own inheritance paint; an open resting row
// read from the nested carrier states another element's colour and no longer holds it back.
// Part 1 reads a page built in the test (no site, no draft server beyond the test's own); part 2 is lib/fill-state.mjs::holdDefaults on the
// saved sgs/timeline calibration (tests/fixtures/fix-R191/timeline.calibration.json). Mutation list: tests/fix-R191-own.mutations.json.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { openDb, settingStates } from '../lib/db.mjs';
import { holdDefaults, interactionStates } from '../lib/fill-state.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const INK = 'rgb(30, 42, 60)';
const GOLD = 'rgb(216, 202, 80)';
const CLEAR = 'rgba(0, 0, 0, 0)';

const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
body { margin: 0; color: ${ INK } } .own { color: ${ GOLD } } .tl { display: flex } .date { color: ${ GOLD } } .words { color: ${ INK } }
</style></head><body><main>
<div class="tl"><div class="date">1962</div><div class="date">1972</div></div>
<p class="own">Words of its own</p>
<div class="tl"><span class="words">Plain</span></div>
</main></body></html>`;
const TREE = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [
	{ name: 'sgs/timeline', draftRef: '.tl', attributes: {} },
	{ name: 'sgs/text', draftRef: '.own', attributes: {} },
	{ name: 'sgs/container', draftRef: '.tl:nth-of-type(2)', attributes: {} },
] } ];

let served;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fix-r191-own-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	read = await readDraft( { url: served.url, nodes: skeletonNodes( TREE ), headless: true, sweep: false } );
} );
after( () => served?.close() );
const snap = ( id ) => read.widths[ 1440 ][ id ];

test( 'MUST FAIL: an element with no words of its own keeps its own colour beside the nested carrier\'s', () => {
	assert.equal( snap( '1:' ).styles.color, GOLD, 'the colour of the first text, read off the carrier (the part\'s, never the element\'s)' );
	assert.equal( snap( '1:' ).ownColour, INK, 'the list\'s own colour' );
} );

test( 'an element with words of its own reads its own colour as both', () => {
	assert.equal( snap( '2:' ).styles.color, GOLD );
	assert.equal( snap( '2:' ).ownColour, GOLD );
} );

const cal = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R191', 'timeline.calibration.json' ), 'utf8' ) );
const db = openDb();
const LIST = '.sgs-timeline__list';
const rowOpen = ( slot ) => ( { node: 'n0', block: 'sgs/timeline', slot, property: 'color', value: JSON.stringify( { 375: CLEAR, 768: CLEAR, 1440: INK } ), reason: 'shape: textColour holds one value for every width; draft has "#00000000", "ink"' } );

// A hold of the timeline target at `slot` read through a nested carrier (gold at 1440 alone, transparent at the other widths) whose own colour
// is `own` (undefined: a read that kept none, the cache of an older run); `open` the main pass's unmapped rows.
function hold( { slot = LIST, own = INK, open = [], widths = { 375: CLEAR, 768: CLEAR, 1440: GOLD } } = {} ) {
	const target = { id: 't0', slot, finder: {}, state: null };
	const rec = { name: 'sgs/timeline', index: 0, targets: [ target ] };
	const node = { name: 'sgs/timeline', attributes: {} };
	const at = ( color ) => ( { styles: { color }, tag: 'ul', ...( null === own ? {} : { ownColour: own } ) } );
	const reads = { widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { t0: widths[ w ] ? at( widths[ w ] ) : { missing: true } } ] ) ), declared: {} };
	const r = holdDefaults( { node, ref: 'n0', rec, target, cal, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, reads, drafts: new Map(), held: settingStates( db, 'sgs/timeline' ), interaction: interactionStates( db ), taken: new Map(), open } );
	return { node, ...r };
}

test( 'MUST FAIL: the hover colour holds the list\'s own ink, not the first date\'s gold, beside the open per-width resting row', () => {
	const r = hold( { open: [ rowOpen( '' ), rowOpen( LIST ) ] } );
	assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'textColourHover' ], JSON.stringify( r.unmapped.map( ( u ) => u.reason ) ) );
	assert.equal( r.node.attributes.textColourHover, '#1E2A3C' );
	assert.deepEqual( r.unmapped.filter( ( u ) => 'color' === u.property ), [] );
} );

test( 'MUST FAIL: the same at the root target (the draft\'s list is the block\'s root)', () => {
	const r = hold( { slot: '', open: [ rowOpen( '' ) ] } );
	assert.equal( r.node.attributes.textColourHover, '#1E2A3C' );
} );

test( 'negative control: a read that kept no own colour holds as before (the carrier\'s value, held back by an open resting row)', () => {
	const r = hold( { own: null, widths: { 1440: GOLD }, open: [ { ...rowOpen( LIST ), value: JSON.stringify( { 1440: GOLD } ) } ] } );
	assert.deepEqual( r.writes, [] );
	assert.ok( r.unmapped.some( ( u ) => 'color' === u.property && /only with the resting value/.test( u.reason ) ) );
} );

test( 'negative control: an own colour equal to the carrier\'s changes nothing (an open resting row still holds the hold back)', () => {
	const r = hold( { own: GOLD, widths: { 1440: GOLD }, open: [ { ...rowOpen( LIST ), value: JSON.stringify( { 1440: GOLD } ) } ] } );
	assert.deepEqual( r.writes, [] );
	assert.ok( r.unmapped.some( ( u ) => 'color' === u.property && /only with the resting value/.test( u.reason ) ) );
} );
