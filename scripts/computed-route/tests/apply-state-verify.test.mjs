// Apply's state family only verifies: Fill writes every state look (lib/fill-state.mjs::fillStates), so a hover the live page still
// shows differently from the draft is a `differs` row and never a second write over the value Fill saved (R249).
// Run: node --test tests/apply-state-verify.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { state } from '../lib/apply-family-state.mjs';
import { stateItem } from '../lib/apply-state-resolve.mjs';
import { decideSurface } from '../apply.mjs';
import { ledgerIndex } from '../lib/apply-ledger.mjs';
import { loadSnapshot } from '../lib/normalise.mjs';
import { partOfLive } from '../lib/apply-state-scope.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const snapshot = loadSnapshot( path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..', 'sites', 'indus-foods', 'theme-snapshot.json' ) );
const target = { ref: 'cr-ref-x-1', tpl: 'Root/9#0' };
const TEXT = '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(1) > .sgs-icon-list__text';
const ICON = '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(1) > .sgs-icon-list__icon';
const setting = ( slot ) => ( { slot, slots: [ slot ], property: 'color', state: 'hover', forms: [ 'hex', 'slug' ], reachedAt: [ 375, 768, 1440 ] } );
const parts = () => ( { elements: { '': {}, [ TEXT ]: {}, [ ICON ]: {} }, settings: { textColourHover: setting( TEXT ), iconColourHover: setting( ICON ) } } );
const root = () => ( { elements: { '': {} }, settings: { textColourHover: setting( '' ) } } );
const read = ( styles, hover ) => ( { 1440: { styles, hover } } );
const GOLD = 'rgb(216, 202, 80)';
const WHITE = 'rgb(255, 255, 255)';
const ctx = ( o ) => ( { target, block: 'sgs/icon-list', saved: {}, recordsIndex: new Map(), db, rawSnapshot: null, snapshot, calFor: parts, draft: read( {}, { color: GOLD } ), live: read( {}, { color: WHITE } ), ...o } );
const colour = ( items ) => items.filter( ( i ) => 'color' === i.prop && 'hover' === i.state );
const written = ( items ) => items.filter( ( i ) => 'op' === i.status );

test( 'a root hover setting Fill wrote is not written again: the difference is a verify row', () => {
	const rows = colour( state.decide( ctx( { calFor: root, saved: { textColourHover: '#111111' } } ) ) );
	assert.equal( rows.length, 1 );
	assert.equal( rows[ 0 ].status, 'differs' );
	assert.equal( rows[ 0 ].writes, undefined );
	assert.match( rows[ 0 ].why, /Fill/ );
	assert.match( rows[ 0 ].why, /textColourHover/ );
} );

test( 'part hover settings Fill wrote are not written again, whether they hold a value of their own or none', () => {
	const own = state.decide( ctx( { saved: { textColourHover: '#111111', iconColourHover: '#222222' } } ) );
	assert.deepEqual( written( own ), [] );
	assert.equal( colour( own )[ 0 ].status, 'differs' );
	assert.match( colour( own )[ 0 ].why, /iconColourHover, textColourHover|textColourHover, iconColourHover/ );
	const none = state.decide( ctx( {} ) );
	assert.deepEqual( written( none ), [] );
	assert.equal( colour( none )[ 0 ].status, 'differs' );
} );

test( 'a whole surface plans no write for a hover difference', () => {
	const rec = { 1440: { styles: {}, hover: { color: GOLD } } };
	const lived = { 1440: { styles: {}, hover: { color: WHITE } } };
	const pair = { ...target, key: target.ref };
	const { ops, rows } = decideSurface( {
		surface: { name: 's', postId: 1, pairs: [ pair ], coverage: false },
		drafts: { 1440: { facts: { [ pair.key ]: rec[ 1440 ] } } }, lives: { 1440: { facts: { [ pair.key ]: lived[ 1440 ] } } },
		blocks: { 1: { blocks: { [ target.ref ]: { block: 'sgs/icon-list', attrs: { textColourHover: '#111111', iconColourHover: '#222222' } } } } },
		families: [ state ], ledger: ledgerIndex( [], { surfaces: [] } ), db, records: [], recordsIndex: new Map(), calFor: parts, snapshot,
	} );
	assert.deepEqual( ops, [] );
	assert.deepEqual( rows.filter( ( r ) => 'color' === r.prop ).map( ( r ) => [ r.family, r.status ] ), [ [ 'state', 'differs' ] ] );
} );

test( 'a hover the saved setting already holds is equal, and a property no setting paints stays a named gap', () => {
	const held = stateItem( { ctx: ctx( { calFor: root } ), prop: 'color', value: GOLD, state: 'hover', slot: '' } ).writes[ 0 ].value;
	const rows = colour( state.decide( ctx( { calFor: root, saved: { textColourHover: held } } ) ) );
	assert.deepEqual( rows.map( ( r ) => r.status ), [ 'equal' ] );
	const gap = state.decide( ctx( { draft: read( {}, { 'letter-spacing': '2px' } ), live: read( {}, { 'letter-spacing': 'normal' } ) } ) ).find( ( i ) => 'letter-spacing' === i.prop );
	assert.equal( gap.status, 'no-setting' );
} );

test( 'negative control: the gradient ground a hover must keep is still written, since Fill writes no hover gradient', () => {
	const item = state.decide( ctx( { saved: { backgroundColourGradient: 'linear-gradient(red, blue)' }, draft: read( {}, { 'background-color': GOLD } ), live: read( {}, { 'background-color': 'rgb(1, 2, 3)' } ) } ) ).find( ( i ) => 'background-color' === i.prop );
	assert.equal( item.status, 'op' );
	assert.deepEqual( item.writes.map( ( w ) => w.attr ), [ 'backgroundColourHoverGradient' ] );
} );

test( 'a hover colour no root setting paints is verified against the settings of the parts that paint it', () => {
	const item = colour( state.decide( ctx( {} ) ) )[ 0 ];
	assert.equal( item.status, 'differs' );
	assert.match( item.why, /iconColourHover/ );
	assert.match( item.why, /textColourHover/ );
} );

test( 'a setting calibrated on the root names the root setting only', () => {
	const item = colour( state.decide( ctx( { calFor: root } ) ) )[ 0 ];
	assert.equal( item.status, 'differs' );
	assert.match( item.why, /textColourHover/ );
	assert.doesNotMatch( item.why, /iconColourHover/ );
} );

test( 'a draft element that is only a part of the live block gives no resting row, and a like-for-like pair still does', () => {
	const box = ( w ) => ( { x: 0, y: 0, w, h: 59 } );
	const held = { 'background-color': 'rgb(0, 0, 0)' };
	const draft = { styles: held, hover: held, text: 'Apply for a trade account', box: box( 259 ) };
	const rows = ( liveFacts ) => state.decide( ctx( { block: 'sgs/multi-button', draft: { 1440: draft }, live: { 1440: liveFacts } } ) ).filter( ( i ) => 'background-color' === i.prop );
	const lived = { styles: { 'background-color': 'rgba(0, 0, 0, 0)' }, hover: { 'background-color': 'rgba(0, 0, 0, 0)' } };
	const part = rows( { ...lived, text: 'Apply for a trade account Request a catalogue', box: box( 540 ) } );
	assert.equal( part[ 0 ].status, 'unpaired' );
	assert.match( part[ 0 ].why, /part of the live block/ );
	assert.equal( rows( { ...lived, text: 'Apply for a trade account', box: box( 259 ) } )[ 0 ].status, 'no-setting' );
	assert.equal( rows( { ...lived, text: 'Something else entirely here now', box: box( 540 ) } )[ 0 ].status, 'no-setting' );
} );

test( 'partOfLive: needs words and boxes on both sides', () => {
	assert.equal( partOfLive( { text: '', box: { w: 1, h: 1 } }, { text: 'a b', box: { w: 9, h: 9 } } ), null );
	assert.equal( partOfLive( { text: 'ab cd', box: { w: 1, h: 1 } }, { text: 'ab cd ef', box: null } ), null );
	assert.match( partOfLive( { text: 'ab cd', box: { w: 10, h: 10 } }, { text: 'ab cd ef', box: { w: 40, h: 10 } } ), /part of the live block/ );
} );

test( 'an underline colour on an element with no underline gives no row; with an underline it does', () => {
	const hover = ( line ) => ( { 'text-decoration-line': line, 'text-decoration-color': 'none' } );
	const rows = ( line ) => state.decide( ctx( { draft: read( {}, hover( line ) ), live: read( {}, { 'text-decoration-line': line, 'text-decoration-color': 'rgb(1, 2, 3)' } ) } ) ).filter( ( i ) => 'text-decoration-color' === i.prop );
	assert.deepEqual( rows( 'none' ), [] );
	assert.equal( rows( 'underline' ).length, 1 );
} );

// MUST FAIL without the shared-target rule in lib/apply-state-verify.mjs::stateRow: the lens flow's "?" button (a shared target on the
// step block, matched by position) took its white hover text as the step's textColourHover.
test( 'a shared target\'s hover is judged against the block\'s part settings, never its root', () => {
	const shared = { ref: 'cr-ref-x-1', key: 'cr-ref-x-1@1338', tpl: 'Root/1338#0', shared: true };
	const gap = colour( state.decide( ctx( { target: shared, calFor: root, draft: read( {}, { color: WHITE } ), live: read( {}, { color: 'rgb(20, 20, 20)' } ) } ) ) )[ 0 ];
	assert.equal( gap.status, 'no-setting' );
	assert.match( gap.why, /Root\/1338#0 is a part of sgs\/icon-list, not its root/ );
	const parts = colour( state.decide( ctx( { target: shared } ) ) )[ 0 ];
	assert.equal( parts.status, 'differs', 'a part setting still holds the look' );
	assert.match( parts.why, /iconColourHover/ );
	assert.match( parts.why, /textColourHover/ );
	assert.equal( colour( state.decide( ctx( { target: { ...target, shared: false }, calFor: root } ) ) )[ 0 ].status, 'differs', 'the same look on a target of its own is judged on the root' );
} );

test( 'a shared target leaves the root\'s gradient ground alone; the block\'s own pair keeps it', () => {
	const grad = { backgroundColourGradient: 'linear-gradient(red, blue)' };
	const bg = ( t ) => state.decide( ctx( { target: t, saved: grad, draft: read( {}, { 'background-color': GOLD } ), live: read( {}, { 'background-color': 'rgb(1, 2, 3)' } ) } ) ).find( ( i ) => 'background-color' === i.prop );
	assert.equal( bg( { ...target, shared: true } ).writes, undefined );
	assert.deepEqual( bg( target ).writes.map( ( w ) => w.attr ), [ 'backgroundColourHoverGradient' ] );
} );

// The records-driven items (a hover that spans elements, a transition timing) are Fill's too: Fill reads the same looks from the draft's code.
const rec = ( id, type, props ) => ( { id, element: { dc: 'Root', template_tpl_id: '9' }, trigger: { type }, properties: props, duration_ms: 200 } );
test( 'a record\'s transition timing is a verify row too, never a write', () => {
	const records = recordIndex( [ { ...rec( 'TR-1', 'state', [ { property: 'color', to: 'red' } ] ), mechanism: 'css-transition' } ], 'Root' );
	const calFor = () => ( { elements: { '': {} }, settings: { itemMotionDuration: { slot: '', slots: [ '' ], property: 'transition-duration', forms: [ 'ms' ], reachedAt: [ 375, 768, 1440 ] } } } );
	const items = state.decide( ctx( { block: 'sgs/nav-bar-menu', calFor, recordsIndex: records, draft: read( {}, {} ), live: read( {}, {} ) } ) );
	assert.deepEqual( written( items ), [] );
	assert.ok( items.some( ( i ) => 'differs' === i.status && /transition-duration/.test( i.prop ) ), JSON.stringify( items ) );
} );

// The footer's Back to top (the hover that spans a button and its ring, tests/apply-hover-span.test.mjs): every write the span plans is a verify row.
test( 'a hover that spans elements is verified on each element, never written', () => {
	const HERE = path.dirname( fileURLToPath( import.meta.url ) );
	const handoff = JSON.parse( fs.readFileSync( path.join( HERE, '..', '..', '..', 'sites', 'indus-foods', 'handoff', 'animations.json' ), 'utf8' ) );
	const button = { ref: 'cr-ref-footer-45', key: 'cr-ref-footer-45', tpl: 'Root/726#0' };
	const ring = { ref: 'cr-ref-footer-46', key: 'cr-ref-footer-46', tpl: 'Root/727#0' };
	const blocks = { [ button.ref ]: { block: 'sgs/button', attrs: {} }, [ ring.ref ]: { block: 'sgs/icon', attrs: {} } };
	const wanted = handoff.records.filter( ( r ) => [ 'TR-105', 'TR-106' ].includes( r.id ) );
	const items = state.decide( ctx( {
		target: button, block: 'sgs/button', surface: { pairs: [ button, ring ] }, all: { blocks }, recordsIndex: recordIndex( wanted, handoff.drafts?.[ 0 ]?.dc ),
		calFor: ( block ) => loadCalibration( FIXTURE_RECORDS, block, 'indus-foods' ), draft: read( {}, {} ), live: read( {}, {} ),
	} ) );
	assert.deepEqual( written( items ), [] );
	assert.deepEqual( items.filter( ( i ) => 'differs' === i.status && i.ref ).map( ( i ) => i.ref ).sort(), [ ring.ref, ring.ref ] );
	assert.ok( items.some( ( i ) => 'differs' === i.status && ! i.ref && /colourTextHover/.test( i.why ) ), JSON.stringify( items ) );
} );
