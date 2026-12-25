// What a part does at some widths only goes to the per-device settings holding it (lib/fill-row-states.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byDevice, hideSettings, rowStateWrites } from '../lib/fill-row-states.mjs';
import { openDb } from '../lib/db.mjs';

const ROW = '.form > .row';
const NOTE = '.form > .row > .note';
const SLOTS = { actionsStickyPadding: ROW, actionsNoteHidden: NOTE };
const db = openDb();

// A form node whose note sits inside an sc-if shown from `from` px up (or below `to` px), and whose row reads `rows`.
function run( { rows, shown = null, held = [], attributes = {} } ) {
	const node = { name: 'sgs/form', attributes: { className: 'cr-ref-x-1', ...attributes } };
	for ( const w of held ) {
		node.attributes[ w.attr ] = w.after;
	}
	const reads = { widths: {} };
	for ( const [ width, styles ] of Object.entries( rows ) ) {
		reads.widths[ width ] = { [ `0:${ ROW }` ]: { styles } };
	}
	const rec = { index: 0, name: 'sgs/form', targets: [ { slot: ROW, finder: { tpl: 'Root>Form@1#0/1#0' } }, { slot: NOTE, finder: { tpl: 'Root>Form@1#0/2#0' } } ] };
	const facts = { elements: { 'Form/2': { template: { membership: { scIf: shown ? [ { key: 'Form/9', value: 'x' } ] : [] } } }, 'Form/9': { logic: { width: shown, via: 'w' } } } };
	const writes = held.map( ( w ) => ( { index: 0, before: null, ...w } ) );
	const unmapped = [ { node: 'cr-ref-x-1', slot: ROW, property: 'position' }, { node: 'cr-ref-x-1', slot: ROW, property: 'flex-wrap' } ];
	const out = rowStateWrites( { nodes: [ rec ], flat: [ node ], refOf: ( n ) => n.attributes.className, reads, facts, db, slotOf: ( b, a ) => SLOTS[ a ] ?? null, writes, unmapped } );
	return { attributes: node.attributes, writes, unmapped, out };
}

const sticky = { position: 'sticky', 'padding-top': '14px', 'padding-right': '22px', 'padding-bottom': '14px', 'padding-left': '22px', 'margin-left': '-22px', 'box-shadow': 'rgba(0, 0, 0, 0.3) 0px -12px 24px -18px' };
const plain = { position: 'static', 'padding-top': '24px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px', 'margin-left': '0px', 'box-shadow': 'none' };
const heldPadding = [ { attr: 'actionsStickyPadding', after: { desktop: { top: '24px' } } }, { attr: 'actionsStickyBackground', after: 'surface-white' } ];

test( 'the block has per-device hide settings in the framework database', () => {
	assert.ok( hideSettings( db, 'sgs/form' ).includes( 'actionsNoteHidden' ) );
	assert.deepEqual( hideSettings( db, 'sgs/quote' ), [] );
} );

test( 'a device is written only where it differs from the one above it', () => {
	assert.deepEqual( byDevice( { desktop: false, tablet: false, mobile: true }, false ), { mobile: true } );
	assert.deepEqual( byDevice( { desktop: true, tablet: true, mobile: false }, false ), { desktop: true, mobile: false } );
} );

test( 'a row pinned on a phone only, with its note hidden there', () => {
	const r = run( { rows: { 1440: plain, 768: plain, 375: sticky }, shown: { w: '>=', n: 768 }, held: heldPadding } );
	assert.deepEqual( r.attributes.actionsNoteHidden, { mobile: true } );
	assert.deepEqual( r.attributes.actionsSticky, { mobile: true } );
	assert.deepEqual( r.attributes.actionsStickyPadding, { mobile: { top: '14px', right: '22px', bottom: '14px', left: '22px' } } );
	assert.deepEqual( r.attributes.actionsTopPadding, { desktop: '24px' } );
	assert.equal( r.attributes.actionsStickyBleed, '22px' );
	assert.equal( r.attributes.actionsStickyShadow, sticky[ 'box-shadow' ] );
	assert.equal( r.attributes.actionsStickyBackground, 'surface-white' );
	assert.deepEqual( r.unmapped.map( ( u ) => u.property ), [ 'flex-wrap' ] );
} );

test( 'a row pinned nowhere takes no pinned setting, only its space above', () => {
	const r = run( { rows: { 1440: plain, 768: plain, 375: plain }, held: heldPadding } );
	assert.equal( r.attributes.actionsSticky, undefined );
	assert.equal( r.attributes.actionsStickyPadding, undefined );
	assert.equal( r.attributes.actionsStickyBackground, undefined );
	assert.equal( r.attributes.actionsNoteHidden, undefined );
	assert.deepEqual( r.attributes.actionsTopPadding, { desktop: '24px' } );
	assert.deepEqual( r.writes, [], 'the pinned settings Fill wrote are taken back from its writes' );
} );

test( 'a row pinned on the wider devices and free on a phone', () => {
	const r = run( { rows: { 1440: sticky, 768: sticky, 375: plain } } );
	assert.deepEqual( r.attributes.actionsSticky, { desktop: true, mobile: false } );
} );

test( 'a note hidden on the desktop alone, and a setting already set is left alone', () => {
	const rows = { 1440: plain, 768: plain, 375: plain };
	assert.deepEqual( run( { rows, shown: { w: '<', n: 1024 } } ).attributes.actionsNoteHidden, { desktop: true, tablet: false } );
	assert.deepEqual( run( { rows, shown: { w: '<', n: 1024 }, attributes: { actionsNoteHidden: { mobile: true } } } ).attributes.actionsNoteHidden, { mobile: true } );
} );
