// A block that draws its own rows (decisions rules.drawsChildren) owns the draft elements of those rows, in its own component, so
// its chrome rules read the rows' records. The target is built by the applier's own builder (pairsReport, withSkeleton, drawnRows);
// the draft is a header component mounted in the page, as a multi-file handoff records it.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as apply from '../apply.mjs';
import { spanAfter } from '../lib/apply-chrome-cards.mjs';
import { claimedRecords, hoverRule } from '../lib/apply-chrome-hover.mjs';
import { recordsOf } from '../lib/apply-chrome-records.mjs';
import { auxFor, positionOf, recordsIn } from '../lib/apply-drawer-core.mjs';
import { drawer } from '../lib/apply-family-drawer.mjs';
import { recordsOf as motionRecordsOf } from '../lib/apply-motion-calls.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { strayHovers } from '../lib/apply-stray.mjs';
import { pairsReport, withDrawnRows, withSkeleton } from '../lib/apply-targets.mjs';
import { openDb } from '../lib/db.mjs';

const MOUNT = 'Root>Header@7#0';
const el = ( parent, chain, extra = {} ) => ( { parent, parentChain: chain, ...extra } );
const row = () => el( 'Header/73', [ 'Header/73', 'Header/56' ], { style: { static: [ [ 'padding-left', '0px' ] ] }, pseudo: { hover: { static: [ [ 'padding-left', '8px' ] ] } } } );
const template = { elements: {
	'Header/56': el( null, [] ),
	'Header/73': el( 'Header/56', [ 'Header/56' ] ),
	'Header/74': row(),
	'Header/76': row(),
	'Header/90': el( 'Header/56', [ 'Header/56' ] ),
	'Home/74': el( 'Home/73', [ 'Home/73' ] ),
	'Home/75': el( 'Home/73', [ 'Home/73' ] ),
} };
const hover = ( id, dc, tpl, properties ) => ( { id, trigger: { type: 'hover' }, element: { dc, template_tpl_id: tpl }, properties } );
const records = [
	hover( 'TR-1', 'Header', '74', [ { property: 'padding', from: null, to: null } ] ),
	hover( 'TR-2', 'Header', '76', [ { property: 'padding', from: null, to: null } ] ),
	// The page's own element 74, and element 75, which the header does not have: neither is a row.
	hover( 'HOME-74', 'Home', '74', [ { property: 'transform', from: 'none', to: 'translateX(40px)' } ] ),
	hover( 'HOME-75', 'Home', '75', [ { property: 'box-shadow', from: 'none', to: '0 0 4px #000000' } ] ),
];
const recordsIndex = recordIndex( records, 'Home' );
const handoff = { drafts: [ { dc: 'Home', file: 'Home.dc.html' } ] };

function targetsFor( blocks, { elements = template, extraPairs = [] } = {} ) {
	const cfg = { pairs: [ ...Object.keys( blocks ).map( ( ref, i ) => ( { live: `.${ ref }`, draft: { tpl: `${ MOUNT }/${ [ 73, 90 ][ i ] }#0` } } ) ), ...extraPairs ] };
	const surface = { name: 'drawer', draftIndex: 'Home.dc.html', pairs: pairsReport( cfg ).pairs };
	const saved = Object.fromEntries( Object.entries( blocks ).map( ( [ ref, block ] ) => [ ref, { block, attrs: {} } ] ) );
	return withSkeleton( surface, saved, [], apply.drawnRows?.( elements, handoff, surface ) ).pairs;
}
const MENU = 'cr-ref-drawer-0';
const menu = () => targetsFor( { [ MENU ]: 'sgs/nav-drawer-menu', 'cr-ref-drawer-1': 'sgs/container' } )[ 0 ];
const ctxFor = ( target ) => ( { target, block: 'sgs/nav-drawer-menu', saved: {}, recordsIndex, template } );

test( 'MUST FAIL on old code: the menu owns its rows and the start-padding slide is written', () => {
	const target = menu();
	assert.deepEqual( target.owns, [ 73, 74, 76 ] );
	const [ item ] = hoverRule( ctxFor( target ) );
	assert.equal( item.status, 'op' );
	assert.deepEqual( item.writes, [ { attr: 'itemPaddingShiftHover', value: '8px' } ] );
	assert.deepEqual( claimedRecords( ctxFor( target ) ), [ 'TR-1', 'TR-2' ] );
} );

test( 'the rows are read in the target\'s own component, never the page\'s element of the same number', () => {
	const target = menu();
	assert.deepEqual( recordsOf( { target, recordsIndex } ).map( ( r ) => r.id ), [ 'TR-1', 'TR-2' ] );
	assert.deepEqual( motionRecordsOf( recordsIndex, target ).map( ( r ) => r.id ), [ 'TR-1', 'TR-2' ] );
	assert.deepEqual( spanAfter( { target, surface: { pairs: [ target ] }, all: {} } ), [ 74, 76 ] );
	// A target with no owned ids reads its own element in its own component.
	assert.deepEqual( recordsOf( { target: { tpl: `${ MOUNT }/76#0` }, recordsIndex } ).map( ( r ) => r.id ), [ 'TR-2' ] );
} );

test( 'a row that hovers in the draft keeps the menu\'s hover colour from being reported as stray', () => {
	const db = { prepare: () => ( { all: () => [ { attr_name: 'navColourHover', css_property: 'color', css_element: null } ] } ) };
	const out = strayHovers( { target: menu(), block: 'sgs/nav-drawer-menu', saved: { navColourHover: '#000000' }, surface: { pairs: [] }, recordsIndex: recordIndex( records.slice( 0, 2 ), 'Home' ), db, draft: { 1440: {} }, live: { 1440: { styles: { color: 'rgb(0, 0, 0)' } } } } );
	assert.deepEqual( out, [] );
} );

test( 'negative control: a block that does not draw its rows, and a sibling beside the menu, own none', () => {
	const [ plain ] = targetsFor( { [ MENU ]: 'sgs/container' } );
	assert.equal( plain.owns, undefined );
	assert.deepEqual( recordsOf( { target: plain, recordsIndex } ), [] );
	const sibling = targetsFor( { [ MENU ]: 'sgs/nav-drawer-menu', 'cr-ref-drawer-1': 'sgs/container' } )[ 1 ];
	assert.equal( sibling.owns, undefined );
} );

test( 'a row another pair holds is that pair\'s; the same number held in another component is not', () => {
	const held = targetsFor( { [ MENU ]: 'sgs/nav-drawer-menu' }, { extraPairs: [ { live: '.cr-ref-drawer-9', draft: { tpl: `${ MOUNT }/76#0` } } ] } )[ 0 ];
	assert.deepEqual( held.owns, [ 73, 74 ] );
	const elsewhere = targetsFor( { [ MENU ]: 'sgs/nav-drawer-menu' }, { extraPairs: [ { live: '.cr-ref-drawer-9', draft: { tpl: 'Root/76#0' } } ] } )[ 0 ];
	assert.deepEqual( elsewhere.owns, [ 73, 74, 76 ] );
} );

test( 'a menu in the page\'s own component reads the page\'s elements', () => {
	const cfg = { pairs: [ { live: `.${ MENU }`, draft: { tpl: 'Root/73#0' } } ] };
	const elements = { elements: { 'Home/73': el( null, [] ), ...template.elements } };
	const surface = { name: 'drawer', draftIndex: 'Home.dc.html', pairs: pairsReport( cfg ).pairs };
	const [ target ] = withSkeleton( surface, { [ MENU ]: { block: 'sgs/nav-drawer-menu' } }, [], apply.drawnRows?.( elements, handoff, surface ) ).pairs;
	assert.deepEqual( target.owns, [ 73, 74, 75 ] );
} );

test( 'ids a skeleton node gave the block stay as they are', () => {
	const pairs = withDrawnRows( [ { ref: MENU, tpl: `${ MOUNT }/73#0`, owns: [ 73, 74 ] } ], { [ MENU ]: { block: 'sgs/nav-drawer-menu' } }, apply.drawnRows?.( template, handoff, { draftIndex: 'Home.dc.html' } ) );
	assert.deepEqual( pairs[ 0 ].owns, [ 73, 74 ] );
	assert.equal( pairs[ 0 ].drawn, undefined );
} );

test( 'without the draft\'s template nothing is owned', () => {
	const [ target ] = targetsFor( { [ MENU ]: 'sgs/nav-drawer-menu' }, { elements: null } );
	assert.equal( target.owns, undefined );
} );

test( 'the drawer\'s staggered entrance starts where the menu\'s first row stands in the draft\'s run', () => {
	// The run starts at the drawer's label (element 60), so the menu's first row is item 1.
	const run = { id: 'A-1', mechanism: 'waapi', element: { dc: 'Header', template_tpl_id: [ '60', '74', '76' ] }, trigger: { type: 'state', detail: 'componentDidUpdate: nav changed false \u2192 true', state_keys: [ 'nav' ] }, properties: [ { property: 'opacity', from: 0, to: 1 } ], duration_ms: 420, stagger: { ms: 35, base_ms: 80, cap_ms: 350 }, easing: 'linear', fill: 'backwards', status: 'active' };
	const ctx = { ...ctxFor( menu() ), db: openDb(), recordsIndex: recordIndex( [ run ], 'Home' ), records: [ run ], animate: {}, aux: {}, skeleton: [], surface: { name: 'drawer' }, draft: {}, live: {} };
	const op = drawer.decide( ctx ).find( ( i ) => 'open entrance' === i.prop );
	assert.equal( op.writes[ 0 ].value.stagger.offset, 115 );
	// A block whose ids a skeleton gave keeps the run's own start: such a record can list one element per panel.
	const given = { ...menu(), drawn: undefined };
	assert.equal( drawer.decide( { ...ctx, target: given } ).find( ( i ) => 'open entrance' === i.prop ).writes[ 0 ].value.stagger.offset, 80 );
} );

test( 'a record\'s ids, earlier instances and reads stay in the target\'s component', () => {
	const r = { element: { template_tpl_id: [ '74', '76' ] } };
	const tpl = `${ MOUNT }/76#0`;
	assert.deepEqual( auxFor( r, tpl ).slice( 0, 2 ).map( ( a ) => a.tpl ), [ `${ MOUNT }/74#0`, `${ MOUNT }/74#1` ] );
	assert.equal( positionOf( r, tpl, { [ `${ MOUNT }/74#0` ]: { 1440: {} }, 'Root/74#1': { 1440: {} }, 'Root/74#2': { 1440: {} } } ), 1 );
	assert.deepEqual( recordsIn( recordsIndex, [ 74 ], tpl ).map( ( x ) => x.id ), [ 'TR-1' ] );
} );
