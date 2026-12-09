// A panel a menu item opens (a mega-menu panel, lib/fill-width-gate.mjs::menuPanelFacts) is drawn by the bar's dropdown and by
// the drawer's accordion row alike, so the width part of its opening state's own sc-ifs (where the bar can open it) is never a
// hiding setting on the panel's post: written there it hides the drawer's copy on mobile and tablet. A gate of the panel's own
// content stays, and a surface no menu item opens (the drawer itself) keeps its state's gate. Run against the real framework DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { widthGateWrites, menuPanelFacts } from '../lib/fill-width-gate.mjs';
import fs from 'node:fs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const desk = { bp: 'd', is: true, when: { w: '>=', n: 1024 } };
const wide = { w: '>=', n: 1260 };
const gate = ( key, width, via ) => [ key, { template: { tag: 'sc-if', membership: { scIf: [] } }, logic: { holes: {}, width, via } } ];
const leaf = ( key, scIf ) => [ key, { template: { tag: 'div', membership: { scIf: scIf.map( ( k ) => ( { key: k, value: '{{ x }}' } ) ) } }, logic: { holes: {} } } ];
// The draft's panel: sc-if 63 (`panelOpen`, desktop only) and 66 (`panelOpen && kind`) are the open state's own; 70 gates an
// aside inside the panel at 1260 and up.
const facts = { elements: Object.fromEntries( [ gate( 'Page/63', desk, 'panelOpen' ), gate( 'Page/66', { all: [ desk ] }, "panelOpen && kind === 'simple'" ), gate( 'Page/70', wide, 'w >= 1260' ), leaf( 'Page/67', [ 'Page/63', 'Page/66' ] ), leaf( 'Page/71', [ 'Page/63', 'Page/66', 'Page/70' ] ) ] ) };
const opener = { state: 'open', dc: 'Page', expect: [ '63', '66', '75' ], ways: [ { via: 'state', state: 'open', expect: [ '63', '66', '75' ] } ] };
const menuRow = { slug: 'about', postType: 'sgs_mega_menu', menus: [ { menu: 'header', position: 2, parentItem: null } ] };

const run = ( f ) => {
	const specs = [ { name: 'sgs/mega-panel', n: 67, parent: null }, { name: 'sgs/container', n: 71, parent: 0 } ];
	const flat = specs.map( ( s, i ) => ( { name: s.name, attributes: {}, innerBlocks: [], ref: `r${ i }` } ) );
	const nodes = specs.map( ( s, index ) => ( { index, name: s.name, parent: s.parent, node: { draftRef: { tpl: `Page/${ s.n }#0` } }, children: [], targets: [] } ) );
	widthGateWrites( { nodes, flat, refOf: ( n ) => n.ref, facts: f, db, scope: 'mega-about', date: '2026-12-09' } );
	return flat.map( ( n ) => n.attributes );
};

test( 'negative control: with the record as read, the panel root is hidden on mobile and tablet (the fault)', () => {
	assert.deepEqual( run( facts )[ 0 ], { sgsHideOnMobile: true, sgsHideOnTablet: true } );
} );

test( 'MUST FAIL WITHOUT THE MENU-PANEL RULE: a panel a menu item opens gets no hiding setting from its opening state', () => {
	const [ root ] = run( menuPanelFacts( facts, { opener, row: menuRow } ) );
	assert.deepEqual( root, {} );
} );

test( "MUST FAIL WITHOUT THE STATE'S OWN SC-IFS ONLY: a gate of the panel's own content stays", () => {
	const [ , aside ] = run( menuPanelFacts( facts, { opener, row: menuRow } ) );
	assert.ok( aside.sgsCustomCss?.includes( '(max-width: 1259px)' ), 'the 1260 aside is still hidden below 1260' );
} );

test( 'MUST FAIL WITHOUT EVERY WAY: an sc-if named only by a second way of the opener is cleared too', () => {
	const two = { ...opener, expect: [ '75' ], ways: [ { expect: [ '75' ] }, { expect: [ '63', '66' ] } ] };
	assert.deepEqual( run( menuPanelFacts( facts, { opener: two, row: menuRow } ) )[ 0 ], {} );
} );

test( 'negative controls: no menu placement, no state opener, no fact record or another host leave the record as it is', () => {
	assert.equal( menuPanelFacts( facts, { opener, row: { slug: 'site-menu', postType: 'sgs_drawer', menus: [] } } ), facts, 'the drawer keeps its own state gate' );
	assert.equal( menuPanelFacts( facts, { opener, row: undefined } ), facts );
	assert.equal( menuPanelFacts( facts, { opener: { ...opener, state: null }, row: menuRow } ), facts );
	assert.equal( menuPanelFacts( null, { opener, row: menuRow } ), null );
	const other = menuPanelFacts( facts, { opener: { ...opener, dc: 'Other' }, row: menuRow } );
	assert.deepEqual( run( other )[ 0 ], { sgsHideOnMobile: true, sgsHideOnTablet: true }, 'sc-ifs of another draft file are not the state of this one' );
	assert.equal( facts.elements[ 'Page/63' ].logic.width, desk, 'the record read is never changed in place' );
} );

test( "MUST FAIL WITHOUT THE WIRING: Fill hands the width gate the record with the panel's opening state cleared, found by its page-map row", () => {
	const src = fs.readFileSync( new URL( '../fill.mjs', import.meta.url ), 'utf8' );
	assert.match( src, /const gateFacts = menuPanelFacts\( facts, \{ opener, row: .*surfaceKey\( r \) === o\.surface/ );
	assert.match( src, /widthGateWrites\( \{ nodes, flat, refOf, facts: gateFacts, / );
} );
