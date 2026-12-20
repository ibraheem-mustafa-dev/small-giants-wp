// The gap the draft leaves between the header and a panel the header opens: Intake roots such a surface at its shell
// (lib/header-opens.mjs), Apply writes the gap on the header menu's submenuTopOffset (lib/apply-panel-gap.mjs) and Fill
// leaves the shell's margin-top off the panel (lib/fill-panel-gap.mjs), so it is painted once. Run: node --test tests/panel-gap.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { headerOpens } from '../lib/header-opens.mjs';
import { panelGapOf, menuPanelGap } from '../lib/apply-panel-gap.mjs';
import { panelGapSettled } from '../lib/fill-panel-gap.mjs';

const records = [
	{ id: 'h', kind: 'header' },
	{ id: 'a', kind: 'menu', parent: 'h' },
	{ id: 'b', kind: 'panel', parent: 'h' },
	{ id: 'm', kind: 'modal', parent: 'h' },
	{ id: 'f', kind: 'footer' },
	{ id: 'x', kind: 'menu', parent: 'f' },
];
const skeletons = { header: { id: 'h' }, about: { id: 'a' }, brands: { id: 'b' }, popup: { id: 'm' }, footer: { id: 'f' }, foot: { id: 'x' } };
// Inventory roots: the header 134 tall at the top; each panel's top per slug at 1440 (and 375, a width the menu does not open at).
const roots = ( tops ) => ( slug ) => ( 'header' === slug ? { box: { 375: { y: 0, h: 60 }, 1440: { y: 0, h: 134 } } } : slug in tops ? { box: { 1440: { y: tops[ slug ], h: 400 } } } : null );
const db = { prepare: () => ( { get: ( block, attr ) => ( 'submenuTopOffset' === attr ? {} : undefined ) } ) };

test( 'MUST FAIL: a menu or panel whose parent record is the header is opened by it; a modal, or a menu the footer holds, is not', () => {
	assert.deepEqual( records.map( ( r ) => headerOpens( r, records ) ), [ false, true, true, false, false, false ] );
	assert.equal( headerOpens( null, records ), false );
} );

test( 'MUST FAIL: every panel the header opens 12px below its bottom gives a 12px gap at the widest width read', () => {
	assert.deepEqual( panelGapOf( { records, skeletons, rootOf: roots( { about: 146, brands: 146 } ) } ), { px: 12, surfaces: [ 'about', 'brands' ], width: 1440 } );
} );

test( 'controls: panels that disagree are a conflict; a missing box, no header or no opened panel gives nothing', () => {
	assert.deepEqual( panelGapOf( { records, skeletons, rootOf: roots( { about: 146, brands: 150 } ) } ), { conflict: [ { slug: 'about', gap: 12 }, { slug: 'brands', gap: 16 } ] } );
	assert.equal( panelGapOf( { records, skeletons, rootOf: roots( { about: 146 } ) } ), null, 'a panel with no saved inventory' );
	assert.equal( panelGapOf( { records: records.filter( ( r ) => 'h' !== r.parent ), skeletons, rootOf: roots( {} ) } ), null, 'a header that opens nothing' );
	assert.equal( panelGapOf( { records, skeletons, rootOf: ( s ) => ( 'header' === s ? null : roots( { about: 146, brands: 146 } )( s ) ) } ), null, 'no header box' );
} );

test( 'MUST FAIL: the header menu\'s submenuTopOffset is written with the gap, and left unwritten when already saved', () => {
	const gap = { px: 12, surfaces: [ 'about' ], width: 1440 };
	const [ op ] = menuPanelGap( { block: 'sgs/nav-bar-menu', saved: {}, clientData: { panelGap: gap }, db } );
	assert.equal( op.status, 'op' );
	assert.deepEqual( op.writes, [ { attr: 'submenuTopOffset', value: '12px' } ] );
	assert.equal( menuPanelGap( { block: 'sgs/nav-bar-menu', saved: { submenuTopOffset: '12px' }, clientData: { panelGap: gap }, db } )[ 0 ].status, 'equal' );
	assert.deepEqual( menuPanelGap( { block: 'sgs/nav-bar-menu', saved: { submenuTopOffset: '8px' }, clientData: { panelGap: { ...gap, px: 0 } }, db } )[ 0 ].writes, [ { attr: 'submenuTopOffset', value: '' } ], 'no gap clears a saved offset' );
} );

test( 'controls: no gap writes nothing; a conflict or an undeclared attribute is reported as no setting', () => {
	assert.deepEqual( menuPanelGap( { block: 'sgs/nav-bar-menu', saved: {}, clientData: {}, db } ), [] );
	assert.equal( menuPanelGap( { block: 'sgs/nav-bar-menu', saved: {}, clientData: { panelGap: { conflict: [ { slug: 'a', gap: 1 } ] } }, db } )[ 0 ].status, 'no-setting' );
	const none = { prepare: () => ( { get: () => undefined } ) };
	assert.equal( menuPanelGap( { block: 'sgs/nav-bar-menu', saved: {}, clientData: { panelGap: { px: 12, surfaces: [], width: 1440 } }, db: none } )[ 0 ].status, 'no-setting' );
} );

// Fill: a surface root (parent null) and its child, each with a margin-top row.
const nodes = [ { index: 0, name: 'sgs/mega-panel', parent: null, targets: [ { id: 't0', slot: '' }, { id: 't0x', slot: '.x' } ] }, { index: 1, name: 'sgs/card-grid', parent: 0, targets: [ { id: 't1', slot: '' } ] } ];
const flat = [ { ref: 'n0' }, { ref: 'n1' } ];
const mt = ( node, extra = {} ) => ( { node, block: 'x', slot: '', property: 'margin-top', value: '12px', reason: 'no-setting', ...extra } );
const settled = ( unmapped, opened = true ) => panelGapSettled( { unmapped, nodes, flat, refOf: ( n ) => n.ref, opened } );

test( 'MUST FAIL: the root\'s margin-top of a surface the header opens is settled, not left for custom CSS', () => {
	const out = settled( [ mt( 'n0' ) ] );
	assert.equal( out.unmapped.length, 0 );
	assert.equal( out.answered.length, 1 );
} );

test( 'controls: a child\'s margin, another property, a state, a part, or a surface the header does not open keeps its row', () => {
	assert.equal( settled( [ mt( 'n1' ) ] ).unmapped.length, 1, 'a child' );
	assert.equal( settled( [ mt( 'n0', { property: 'margin-bottom' } ) ] ).unmapped.length, 1, 'margin-bottom' );
	assert.equal( settled( [ mt( 'n0', { state: 'hover' } ) ] ).unmapped.length, 1, 'a state' );
	assert.equal( settled( [ mt( 'n0', { slot: '.x' } ) ] ).unmapped.length, 1, 'a part' );
	assert.equal( settled( [ mt( 'n0' ) ], false ).unmapped.length, 1, 'not opened by the header' );
} );

test( 'MUST FAIL: one handoff record drawn as several panel surfaces is measured at every surface, so a panel that sits elsewhere is a conflict, not hidden behind the first', () => {
	const multi = { header: { id: 'h' }, about: { id: 'a' }, brands: { id: 'a' }, help: { id: 'a' } };
	const only = records.filter( ( r ) => 'b' !== r.id );
	assert.deepEqual( panelGapOf( { records: only, skeletons: multi, rootOf: roots( { about: 133, brands: 133, help: 133 } ) } ), { px: -1, surfaces: [ 'about', 'brands', 'help' ], width: 1440 } );
	assert.deepEqual( panelGapOf( { records: only, skeletons: multi, rootOf: roots( { about: 133, brands: 133, help: 150 } ) } ), { conflict: [ { slug: 'about', gap: -1 }, { slug: 'brands', gap: -1 }, { slug: 'help', gap: 16 } ] } );
	assert.equal( panelGapOf( { records: only, skeletons: multi, rootOf: roots( { about: 133, brands: 133 } ) } ), null, 'a surface of the record with no saved inventory' );
} );
