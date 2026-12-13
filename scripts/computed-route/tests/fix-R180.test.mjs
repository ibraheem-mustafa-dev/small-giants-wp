// R180: every open entrance the apply stage writes states its close: the draft's own exit record for that element, else an explicit instant close
// (closeDuration 0). Without close values the framework plays the entrance back in reverse on close and the dialog waits for it.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { drawer } from '../lib/apply-family-drawer.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { openDb } from '../lib/db.mjs';
import { withClose } from '../lib/apply-drawer-core.mjs';

const db = openDb();
const rawSnapshot = JSON.parse( fs.readFileSync( new URL( '../../../sites/indus-foods/theme-snapshot.json', import.meta.url ), 'utf8' ) );
const rec = ( id, over = {} ) => ( {
	id, status: 'active', mechanism: 'waapi', group: 'g', element: { dc: 'Main', template_tpl_id: [ '10', '20' ] },
	trigger: { type: 'state', detail: 'state.mobileOpen false → true', state_keys: [ 'mobileOpen' ] },
	properties: [ { property: 'opacity', from: 0, to: 1 }, { property: 'transform', from: 'translateX(32px)', to: 'translateX(0)' } ],
	duration_ms: 520, delay_ms: 140, stagger: { ms: 55, base_ms: 140, cap_ms: null }, easing: 'cubic-bezier(.16,.84,.32,1)', iterations: 1, ...over,
} );
const base = { surface: { name: 's' }, skeleton: [], animate: {}, aux: {}, db, rawSnapshot, records: [] };

test( 'an open entrance written for an element the draft never animates out carries an explicit instant close', () => {
	const aux = { 'Root/10#0': { 1440: { tag: 'a' } }, 'Root/10#1': { 1440: { tag: 'a' } } };
	const ctx = { ...base, target: { ref: 'x-1', tpl: 'Root/20#0' }, block: 'sgs/container', saved: {}, recordsIndex: recordIndex( [ rec( 'R-1' ) ], 'Main' ), aux };
	const item = drawer.decide( ctx ).find( ( i ) => 'op' === i.status );
	const layer = item.writes[ 0 ].value.elements.root.entrance.base;
	assert.equal( layer.trigger, 'open' );
	assert.equal( layer.close?.closeDuration, 0, `expected closeDuration 0 (an instant close), got ${ JSON.stringify( layer.close ) }` );
} );

test( 'the items a menu stagger opens carry the instant close as well', () => {
	const r = rec( 'R-1', { element: { dc: 'Main', template_tpl_id: [ '30' ] } } );
	const saved = { sgsMotion: { v: 1, elements: { root: { entrance: { base: { trigger: 'open', values: { from: { opacity: 0, translateY: 14 }, to: { opacity: 1, translateY: 0 }, duration: 520 } } } } }, stagger: { apply: true, offset: 80, step: 45, cap: 440 } } };
	const ctx = { ...base, target: { ref: 'x-2', tpl: 'Root/29#0', owns: [ 29, 30 ], reach: [ 29, 30 ], via: 'pair' }, block: 'sgs/nav-drawer-menu', saved, recordsIndex: recordIndex( [ r ], 'Main' ) };
	const item = drawer.decide( ctx ).find( ( i ) => 'op' === i.status && 'open entrance' === i.prop );
	const layer = item.writes[ 0 ].value.elements.root.entrance.base;
	assert.equal( layer.close?.closeDuration, 0, `expected closeDuration 0 (an instant close), got ${ JSON.stringify( layer.close ) }` );
} );

const layerOf = ( items ) => items.find( ( i ) => 'op' === i.status )?.writes[ 0 ].value.elements.root.entrance.base;
const baseCtx = ( over = {} ) => ( { ...base, target: { ref: 'x-1', tpl: 'Root/20#0' }, block: 'sgs/container', saved: {}, recordsIndex: recordIndex( [ rec( 'R-1' ) ], 'Main' ), aux: { 'Root/10#0': { 1440: { tag: 'a' } }, 'Root/10#1': { 1440: { tag: 'a' } } }, ...over } );

test( 'idempotent: the saved layer with its instant close reads equal on the next run', () => {
	const first = layerOf( drawer.decide( baseCtx() ) );
	const saved = { sgsMotion: { v: 1, elements: { root: { entrance: { base: first } } } } };
	const again = drawer.decide( baseCtx( { saved } ) );
	assert.equal( again.some( ( i ) => 'op' === i.status ), false, JSON.stringify( again.map( ( i ) => [ i.status, i.why ] ) ) );
	assert.ok( again.some( ( i ) => 'equal' === i.status ) );
} );

test( 'a close the layer already saved is kept, never replaced by the instant one', () => {
	const first = layerOf( drawer.decide( baseCtx() ) );
	const slide = { to: { translateX: -32 }, closeDuration: 300, closeEasing: 'ease-out' };
	const saved = { sgsMotion: { v: 1, elements: { root: { entrance: { base: { ...first, close: slide } } } } } };
	const again = drawer.decide( baseCtx( { saved } ) );
	assert.equal( again.some( ( i ) => 'op' === i.status ), false, 'the saved slide-out still counts as the written entrance' );
} );

test( 'the draft\'s own slide-out from its exit record is the close, not the instant one', () => {
	const exit = rec( 'R-2', { element: { dc: 'Main', template_tpl_id: [ '20' ] }, trigger: { type: 'press', detail: 'click', state_keys: [ 'mobileOpen' ] }, properties: [ { property: 'transform', from: 'translateX(0)', to: 'translateX(32px)' } ], duration_ms: 300, delay_ms: 0, stagger: null } );
	const open = rec( 'R-1', { element: { dc: 'Main', template_tpl_id: [ '20' ] }, stagger: null, delay_ms: 0 } );
	const items = drawer.decide( baseCtx( { recordsIndex: recordIndex( [ open, exit ], 'Main' ) } ) );
	const layer = items.find( ( i ) => 'op' === i.status )?.writes[ 0 ].value.elements.root.entrance.base;
	assert.deepEqual( layer?.close?.to, { translateX: 32 }, JSON.stringify( layer?.close ) );
	assert.notEqual( layer.close.closeDuration, 0, 'the exit record\'s own duration, not an instant close' );
} );

test( 'negative control: a scroll or load entrance gets no close', () => {
	const load = rec( 'R-3', { trigger: { type: 'mount' }, stagger: null } );
	const items = drawer.decide( baseCtx( { recordsIndex: recordIndex( [ load ], 'Main' ) } ) );
	assert.equal( items.some( ( i ) => 'op' === i.status && i.writes?.[ 0 ]?.value?.elements?.root?.entrance?.base?.close ), false );
} );

test( 'a floating menu\'s panel entrance states its close as well', () => {
	const r = rec( 'R-9', { element: { dc: 'Main', description: 'The menu panel', template_tpl_id: [ '20' ] }, stagger: null, delay_ms: 0, trigger: { type: 'state', detail: 'state.open false → true', state_keys: [ 'open' ] } } );
	const ctx = baseCtx( { block: 'sgs/nav-bar-menu', target: { ref: 'x-3', tpl: 'Root/20#0', owns: [ 20 ], reach: [ 20 ] }, recordsIndex: recordIndex( [ r ], 'Main' ) } );
	const item = drawer.decide( ctx ).find( ( i ) => 'op' === i.status && 'panel entrance' === i.prop );
	assert.ok( item, 'the panel entrance is written' );
	assert.equal( item.writes[ 0 ].value.elements.panel.entrance.base.close?.closeDuration, 0 );
} );

test( 'only an open entrance takes the instant close; a scroll entrance and one that already states a close are left as they are', () => {
	const scroll = { trigger: 'scroll', values: { from: { opacity: 0 }, to: { opacity: 1 }, duration: 400 } };
	assert.equal( withClose( scroll ).close, undefined );
	const slide = { to: { translateX: -32 }, closeDuration: 300 };
	assert.deepEqual( withClose( { trigger: 'open', values: {}, close: slide } ).close, slide );
	assert.deepEqual( withClose( { trigger: 'open', values: {} } ).close, { closeDuration: 0 } );
} );
