// Solve's layout rows are read only against the draft element the origin map names for the live part. At 768 the draft's burger
// button shows its icon and its "Menu" label, so its button lays two items out and reads a 10px gap (the icon-to-label gap); the
// clone's burger shows the icon alone, so its icon span lays the two bars out. Solve took the button's 10px as the bar gap and wrote
// burgerBarGap 10px over the draft's 5px. At 375 the label is hidden, both sides lay the bars out, and the rows are read.
// Run: node --test tests/solve-carrier.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeRound } from '../solve.mjs';
import { otherCarrierWidths } from '../lib/solve-carrier.mjs';
import { draftKeysByRef } from '../lib/solve-loop-body.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const ICON = '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger > .sgs-nav-bar-menu__burger-icon';
const KEYS = { 'cr-ref-h-4': { '': 'Root/15#0', [ ICON ]: 'Root/18#0', '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger': 'Root/17#0' } };
const cal = () => ( { elements: { '': {}, [ ICON ]: {} }, settings: { burgerBarGap: { slot: ICON, property: 'gap' } } } );
const tree = () => [ { name: 'sgs/nav-bar-menu', attributes: { className: 'cr-ref-h-4', burgerBarGap: { tablet: '5px' } } } ];
// 375: the draft's icon span lays the bars out (gap 5px, the clone's 5px); 768: the draft's button lays icon and label out (gap 10px);
// 1440: the draft shows no burger, so the pair's own nav lays out its links (gap 24px).
const run = ( width, gap, layoutKey, live ) => ( { state: 'opening', width, pairs: { nav: { draft: { styles: { gap }, ...( layoutKey ? { layoutKey } : {} ) }, diffs: [ { kind: 'style', key: 'gap', draft: gap, live, ref: 'cr-ref-h-4', path: ICON, width } ] } } } );
const report = ( keyAt768 = 'Root/17#0' ) => ( { runs: [ run( 375, '5px', 'Root/18#0', '5px' ), run( 768, '10px', keyAt768, '5px' ), run( 1440, '24px', 'Root/15#0', '5px' ) ] } );
const opts = { db, snapshot, log: [], stateMap: { opening: null }, calFor: cal, round: 1 };
const g = ( extra = {} ) => ( { ref: 'cr-ref-h-4', path: ICON, prop: 'gap', pair: 'nav', pseudo: null, walkerStates: null, ...extra } );

test( 'MUST FAIL: a width whose draft layout element is not the one the origin map names for the part is left out', () => {
	assert.deepEqual( otherCarrierWidths( report(), g(), KEYS ), [ 768, 1440 ], 'the 768 button and the 1440 nav; 375 reads the icon span itself' );
	assert.deepEqual( otherCarrierWidths( report(), g( { walkerStates: [ 'scrolled' ] } ), KEYS ), [], 'a state the group does not map reads no run' );
} );

test( 'controls: the same element, a root path, an unnamed part, no key, a non-layout property and a pseudo layer are all read as before', () => {
	assert.deepEqual( otherCarrierWidths( report( 'Root/18#0' ), g(), KEYS ), [ 1440 ], 'the named element itself is read at 768; the 1440 nav is not' );
	assert.deepEqual( otherCarrierWidths( report(), g( { path: '' } ), KEYS ), [], 'a root path compares a wrapper and its inner band as one layout' );
	assert.deepEqual( otherCarrierWidths( report(), g( { path: '.sgs-nav-bar-menu__bar' } ), KEYS ), [], 'the origin map names no element for this part' );
	assert.deepEqual( otherCarrierWidths( { runs: report().runs.map( ( r ) => ( { ...r, pairs: { nav: { ...r.pairs.nav, draft: { styles: r.pairs.nav.draft.styles } } } } ) ) }, g(), KEYS ), [], 'a snapshot without a key' );
	assert.deepEqual( otherCarrierWidths( report(), g( { prop: 'color' } ), KEYS ), [], 'a paint property is read on the pair element' );
	assert.deepEqual( otherCarrierWidths( report(), g( { pseudo: '::before' } ), KEYS ), [] );
	assert.deepEqual( otherCarrierWidths( report(), g(), {} ), [], 'no origin map' );
} );

test( 'MUST FAIL: Solve does not write the button\'s 10px over the bar gap; with the key unknown the same rows are written', () => {
	const kept = tree();
	const r = writeRound( report(), kept, { ...opts, draftKeys: KEYS } );
	assert.equal( JSON.stringify( r.writes.map( ( x ) => x.after ) ).includes( '10px' ), false, 'the button\'s 10px is written nowhere' );
	assert.equal( kept[ 0 ].attributes.burgerBarGap.tablet, '5px', 'the bar gap stays the draft icon\'s 5px' );
	assert.equal( JSON.stringify( kept[ 0 ].attributes.burgerBarGap ).includes( '24px' ), false, 'and the 1440 nav\'s 24px is no bar gap either' );
	const free = tree();
	const w = writeRound( report(), free, opts );
	assert.deepEqual( w.writes.map( ( x ) => x.attr ), [ 'burgerBarGap' ], 'negative control: with no origin keys Solve writes it' );
	assert.equal( free[ 0 ].attributes.burgerBarGap.tablet, '10px' );
	assert.equal( free[ 0 ].attributes.burgerBarGap.desktop, '24px', 'negative control: and the nav\'s 24px at 1440' );
} );

test( 'MUST FAIL: a group whose every width reads another element is a gap, never an answer', () => {
	const only = { runs: [ run( 768, '10px', 'Root/17#0', '5px' ) ] };
	const r = writeRound( only, tree(), { ...opts, draftKeys: KEYS } );
	assert.deepEqual( r.writes, [] );
	assert.deepEqual( Object.values( r.gaps ).map( ( x ) => x.gap ), [ 'other-element' ] );
} );

test( 'MUST FAIL: draftKeysByRef reads each node\'s root and slot keys from the origin map', () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'solve-carrier-' ) );
	fs.mkdirSync( path.join( repo, 'sites', 'c', 'build' ), { recursive: true } );
	fs.writeFileSync( path.join( repo, 'sites', 'c', 'build', 'header.origin.json' ), JSON.stringify( { 'cr-ref-h-4': { tpl: 'Root/15#0', slots: { [ ICON ]: 'Root/18#0' } }, 'cr-ref-h-5': { tpl: 'Root/16#0' }, 'cr-ref-h-6': { fingerprint: null } } ) );
	assert.deepEqual( draftKeysByRef( { repo, client: 'c', surface: 'header' } ), { 'cr-ref-h-4': { '': 'Root/15#0', [ ICON ]: 'Root/18#0' }, 'cr-ref-h-5': { '': 'Root/16#0' } } );
	assert.deepEqual( draftKeysByRef( { repo, client: 'c', surface: 'footer' } ), {}, 'no origin map, no keys' );
	fs.rmSync( repo, { recursive: true, force: true } );
	assert.match( fs.readFileSync( new URL( '../solve.mjs', import.meta.url ), 'utf8' ), /draftKeys: draftKeysByRef\( \{ repo: REPO, client, surface \} \)/, 'solve.mjs hands the keys to every round' );
} );
