// A drawer row's hover: the draft slides the label alone, so the block's own label shift holds it and the row as a whole does not
// move as well (the number would move with it). Run: node --test tests/apply-chrome-drawer-row-shift.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { chrome } from '../lib/apply-family-chrome.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const rawSnapshot = { settings: { custom: { easing: { default: 'cubic-bezier(.34,1.56,.64,1)', emphasised: 'cubic-bezier(0.16, 0.84, 0.32, 1)' }, duration: { fast: '250ms' }, distance: { md: '6px' } } } };
const at = ( f ) => ( { 1440: f, 768: f, 375: f } );
const rec = ( id, tpl, props ) => ( { id, mechanism: 'css-transition', status: 'active', element: { dc: 'D', template_tpl_id: String( tpl ), description: 'span' }, trigger: { type: 'hover', detail: ':hover rule (style-hover)' }, properties: props } );
const slide = rec( 'TR-025', 127, [ { property: 'transform', from: 'translateX(var(--lx,0px))', to: 'translateX(5px)', duration_ms: 350 } ] );
const glow = rec( 'TR-026', 128, [ { property: 'box-shadow', from: null, to: '0 0 0 6px rgba(231,215,104,.22)', duration_ms: 350 } ] );
const lift = rec( 'TR-027', 130, [ { property: 'transform', from: null, to: 'translateY(-3px)', duration_ms: 350 } ] );
const ctx = ( records, o = {} ) => ( { db, rawSnapshot, saved: {}, draft: at( null ), live: at( null ), aux: {}, clientData: {}, block: 'sgs/nav-drawer-menu', recordsIndex: recordIndex( records, 'D' ),
	target: { ref: 'm', key: 'm', tpl: 'Root/122#0', owns: [ 122, 127, 128 ] }, surface: { pairs: [ { ref: 'm', tpl: 'Root/122#0' } ] }, all: { blocks: { m: {} } }, ...o } );
const motionPart = ( items, part ) => items.flatMap( ( i ) => i.writes ?? [] ).find( ( w ) => 'sgsMotion' === w.attr && w.value.elements?.[ part ] );

test( 'drawer row hover: the label slide becomes the label shift setting and the row does not also move as motion', () => {
	const items = chrome.decide( ctx( [ slide, glow ] ) );
	assert.ok( items.flatMap( ( i ) => i.writes ?? [] ).some( ( w ) => 'itemPaddingShiftHover' === w.attr && '5px' === w.value ) );
	assert.equal( motionPart( items, 'item' ), undefined, 'the row (number and label) must not translate with the label' );
} );

test( 'drawer row hover negative control: a hover record the label rules do not take is still the row motion', () => {
	const items = chrome.decide( ctx( [ slide, glow, lift ] ) );
	assert.equal( motionPart( items, 'item' )?.value.elements.item.hover.state.values.translateY, -3 );
	assert.equal( undefined === motionPart( items, 'item' )?.value.elements.item.hover.state.values.translateX, true, 'the claimed slide stays out of the row motion' );
} );

test( 'item card hover is unchanged for a block with no claimed record', () => {
	const post = chrome.decide( ctx( [ rec( 'TR-091', 606, [ { property: 'transform', from: null, to: 'translateX(6px)', duration_ms: 350 } ] ) ], { block: 'sgs/post-grid', target: { ref: 'm', key: 'm', tpl: 'Root/604#0', owns: [ 604, 606 ] }, surface: { pairs: [ { ref: 'm', tpl: 'Root/604#0' } ] } } ) );
	assert.equal( undefined !== motionPart( post, 'card' )?.value.elements.card.hover.state.values.translateX, true, 'a card slide is still the card motion, as only the drawer menu claims records' );
} );
