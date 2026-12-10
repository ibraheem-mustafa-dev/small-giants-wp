// A Fill row says which widths it covers, and every pass that reads its per-width values keeps them (lib/fill-row-widths.mjs).
// The producer (lib/fill-resolve-state.mjs::valueText, lib/fill-resolve-element.mjs) leaves a value judged at some of the widths the
// element was read at as { width: value }, never a plain value; the readers (lib/fill-regap.mjs::rowValues, lib/fill-residual-css.mjs,
// lib/fill-held.mjs, lib/confirm-live.mjs, lib/fill-motion-settle.mjs, lib/fill-rest-width.mjs) never expand a row to a width it
// does not state. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { widthMap, statedWidths, rowWidthValues } from '../lib/fill-row-widths.mjs';
import { valueText } from '../lib/fill-resolve-state.mjs';
import { rowValues } from '../lib/fill-regap.mjs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { judgeUnmapped } from '../lib/confirm-live.mjs';
import { motionSettled } from '../lib/fill-motion-settle.mjs';
import { restWidthWrites } from '../lib/fill-rest-width.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs, refOf } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const W = [ 375, 768, 1440 ];

// --- the shared reader ---------------------------------------------------------------------------------------------------

test( 'MUST FAIL: a row states the widths of its JSON value, or its own widths list, or every width the caller reads', () => {
	assert.deepEqual( widthMap( { value: '{"375":"-6px"}' } ), { 375: '-6px' } );
	assert.deepEqual( statedWidths( { value: '{"375":"-6px","1440":"4px"}' } ), [ 375, 1440 ] );
	assert.deepEqual( statedWidths( { value: '-6px', widths: [ 768 ] } ), [ 768 ] );
	assert.deepEqual( rowWidthValues( { value: '-6px', widths: [ 375 ] }, W ), { 375: '-6px' } );
	assert.deepEqual( rowWidthValues( { value: '{"375":"-6px"}' }, W ), { 375: '-6px' } );
	assert.deepEqual( rowWidthValues( { value: '-6px' }, [ 375, 1440 ] ), { 375: '-6px', 1440: '-6px' } );
} );

test( 'negative control: a plain value with no widths list is held at every width the caller reads; an object that is no width map is plain', () => {
	assert.equal( statedWidths( { value: '-6px' } ), null );
	assert.deepEqual( rowWidthValues( { value: '-6px' }, W ), { 375: '-6px', 768: '-6px', 1440: '-6px' } );
	assert.equal( widthMap( { value: '{"a":1}' } ), null );
	assert.equal( widthMap( { value: '[1,2]' } ), null );
	assert.deepEqual( rowWidthValues( { value: '{"a":1}' }, [ 375 ] ), { 375: '{"a":1}' } );
} );

// --- the producer ----------------------------------------------------------------------------------------------------------

test( 'MUST FAIL: a value judged at some of the widths the element was read at stays a per-width value, even when its widths agree', () => {
	assert.equal( valueText( { 375: '-6px' }, W ), '{"375":"-6px"}' );
	assert.equal( valueText( { 375: '-6px', 768: '-6px' }, W ), '{"375":"-6px","768":"-6px"}' );
	assert.deepEqual( widthMap( { value: valueText( { 375: '-6px' }, W ) } ), { 375: '-6px' } );
} );

test( 'negative control: a value that holds at every width read is plain; a draft read at fewer widths is plain over those; differing widths are per-width', () => {
	assert.equal( valueText( { 375: '-6px', 768: '-6px', 1440: '-6px' }, W ), '-6px' );
	assert.equal( valueText( { 768: '4px', 1440: '4px' }, [ 768, 1440 ] ), '4px' );
	assert.equal( valueText( { 375: '4px' } ), '4px', 'no widths read named: the draft is every width' );
	assert.equal( valueText( { 375: '1px', 768: '2px', 1440: '2px' }, W ), '{"375":"1px","768":"2px","1440":"2px"}' );
} );

const framework = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/box', title: 'Box', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [ { block_slug: 'sgs/box', attr_name: 'sgsCustomCss', attr_type: 'string', source: 'sgs-ext' } ],
} ) );
const base = { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px', 'background-color': 'rgba(0, 0, 0, 0)', 'box-shadow': 'none', 'z-index': 'auto' };
const snapOf = ( styles ) => ( { styles: { ...base, ...styles }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: '', href: null } );
const CAL = { 'sgs/box': { block: 'sgs/box', elements: { '': Object.fromEntries( W.map( ( w ) => [ w, { ...base } ] ) ) }, settings: {}, discovered: {} } };
function fill( perWidth ) {
	const skeleton = [ { name: 'sgs/box', draftRef: '.box', attributes: {} } ];
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': snapOf( perWidth[ w ] ) } ] ) );
	const declared = Object.fromEntries( W.map( ( w ) => [ w, { '0:': perWidth[ w ] } ] ) );
	return fillTree( { tree, nodes: skeletonNodes( skeleton ), reads: { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' }, db: framework, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: { settings: { custom: {} } }, calFor: ( b ) => CAL[ b ] ?? null, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
}

test( 'MUST FAIL: Fill\'s gap row for an offset the draft paints at 375 only (static at 768 and 1440) states 375, not every width', () => {
	const abs = { position: 'absolute', top: '-6px' };
	const stat = { position: 'static', top: '-6px' };
	const r = fill( { 375: abs, 768: stat, 1440: stat } );
	const rows = r.unmapped.filter( ( u ) => 'top' === u.property );
	assert.equal( rows.length, 1, JSON.stringify( r.unmapped.map( ( u ) => [ u.property, u.value ] ) ) );
	assert.deepEqual( widthMap( rows[ 0 ] ), { 375: '-6px' }, `the row says: ${ rows[ 0 ].value }` );
	assert.deepEqual( ( r.settled ?? [] ).filter( ( s ) => 'top' === s.property && 'not-painted' === s.reason ).map( ( s ) => s.widths ).flat().sort( ( a, b ) => a - b ), [ 768, 1440 ] );
	// Negative control: painted at every width, the row is plain.
	const all = fill( { 375: abs, 768: abs, 1440: abs } );
	assert.deepEqual( all.unmapped.filter( ( u ) => 'top' === u.property ).map( ( u ) => u.value ), [ '-6px' ] );
} );

// --- the readers -----------------------------------------------------------------------------------------------------------

test( 'MUST FAIL: regap\'s rowValues keeps a plain row with a widths list to those widths; the other widths take the draft\'s read, never the row\'s value', () => {
	const target = { id: 't' };
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, { t: { styles: { top: 'auto' } } } ] ) ) };
	assert.deepEqual( rowValues( { property: 'top', value: '-6px', widths: [ 375 ] }, reads, target ), { 375: '-6px', 768: 'auto', 1440: 'auto' } );
	assert.deepEqual( rowValues( { property: 'top', value: '{"375":"-6px"}' }, reads, target ), { 375: '-6px', 768: 'auto', 1440: 'auto' } );
	// Negative control: a plain value is every width.
	assert.deepEqual( rowValues( { property: 'top', value: '-6px' }, reads, target ), { 375: '-6px', 768: '-6px', 1440: '-6px' } );
} );

const gapReason = ( p ) => `no-setting: sgs/field has no setting for ${ p }; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting's measured effect reaches ${ p } on this element | 5 judges: nothing written`;
const field = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/field', title: 'Field', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [ ...[ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: 'sgs/field', attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) ) ],
} ) );
const fieldCal = { settings: {}, elements: { '': Object.fromEntries( W.map( ( w ) => [ w, { display: 'block', 'font-size': '16px', top: 'auto' } ] ) ) } };
function residual( row ) {
	const flat = [ { name: 'sgs/field', attributes: {}, ref: 'n0' } ];
	const nodes = [ { index: 0, name: 'sgs/field', parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'a' } ] } ];
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': { rect: { x: 0, y: 0, w: 300, h: 40 }, styles: { display: 'block', top: 'auto' }, layoutDisplay: 'block' } } ] ) );
	const out = residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, sweep: {} }, db: field, unmapped: [ { node: 'n0', block: 'sgs/field', slot: '', state: null, reason: gapReason( row.property ), ...row } ], calFor: () => fieldCal, snapshot: { palette: [], spacing: [], fontSizes: [], fontFamilies: [] }, scope: 'header', date: '2026-12-10' } );
	return { out, css: flat[ 0 ].attributes.sgsCustomCss };
}

test( 'MUST FAIL: a gap row stating 375 only is written inside the max-width 767.98px rule, never at every width', () => {
	for ( const row of [ { property: 'top', value: '{"375":"-6px"}' }, { property: 'top', value: '-6px', widths: [ 375 ] } ] ) {
		const { out, css } = residual( row );
		assert.match( css ?? '', /^@media \(max-width: 767(?:\.98)?px\) \{ & \{ top: -6px; \} \}$/, `${ row.value }: ${ css }` );
		assert.doesNotMatch( css, /min-width|top: auto/, 'no rule over the widths the row does not state' );
		assert.ok( out.writes.length && out.writes.every( ( x ) => 1 === x.widths.length && 375 === x.widths[ 0 ] ), 'the writes cover 375 only' );
		assert.deepEqual( out.answered.map( ( a ) => a.widths ), [ [ 375 ] ] );
	}
} );

test( 'negative control: a plain value read at every width is still written at every width', () => {
	const { css, out } = residual( { property: 'top', value: '-6px' } );
	assert.equal( css, '& { top: -6px; }' );
	assert.deepEqual( out.answered.map( ( a ) => a.widths ), [ [ 375, 768, 1440 ] ] );
	// A row stating two widths is written over those two, the third left alone.
	const two = residual( { property: 'top', value: '{"375":"-6px","768":"-6px"}' } );
	assert.match( two.css, /^@media \(max-width: 1023(?:\.98)?px\) \{ & \{ top: -6px; \} \}$/ );
	assert.doesNotMatch( two.css, /min-width/ );
} );

test( 'MUST FAIL: a row stating no width the element is read at stays raised with its reason, never dropped', () => {
	const { css, out } = residual( { property: 'top', value: '{"1920":"-6px"}' } );
	assert.equal( css, undefined );
	assert.equal( out.unmapped.length, 1 );
	assert.match( out.unmapped[ 0 ].reason, /residual-css: not written: the row states 1920|residual-css: not written: the row states no width/ );
} );

const report = ( styles ) => ( { runs: W.map( ( w ) => ( { state: 'rest', width: w, pairs: { a: { live: { trace: { ref: 'n0', path: '' }, styles: styles[ w ] }, diffs: [] } } } ) ) } );

test( 'MUST FAIL: confirm-live judges a row against the built page at the widths the row states only', () => {
	const rows = [ { node: 'n0', block: 'sgs/box', slot: '', property: 'top', value: '-6px', widths: [ 375 ], state: null, reason: 'no-setting: test' } ];
	const rep = report( { 375: { top: '-6px' }, 768: { top: 'auto' }, 1440: { top: 'auto' } } );
	assert.deepEqual( judgeUnmapped( rows, rep ).held.map( ( h ) => h.heldReason ), [ 'default' ] );
	assert.deepEqual( judgeUnmapped( [ { ...rows[ 0 ], widths: undefined, value: '{"375":"-6px"}' } ], rep ).held.length, 1 );
	// Negative control: a plain value is judged at every width, and the page paints auto at two.
	const plain = judgeUnmapped( [ { ...rows[ 0 ], widths: undefined } ], rep );
	assert.equal( plain.raised.length, 1 );
	assert.match( plain.raised[ 0 ].liveWhy, /paints auto at 768/ );
} );

const db = openDb();
const schema = loadMotionSchema();
const ICON = '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger > .sgs-nav-bar-menu__burger-icon';
const bar3 = `${ ICON } > .sgs-nav-bar-menu__burger-bar-3`;
const navNodes = [ { index: 0, name: 'sgs/nav-bar-menu', targets: [ { id: '0:', slot: '', finder: { tpl: 'Root/50#0' } }, { id: '0:bar3', slot: bar3, finder: { tpl: 'Root/63#0' } } ] } ];
const navRow = ( over ) => ( { node: 'r0', block: 'sgs/nav-bar-menu', slot: bar3, property: 'width', value: '16px', state: null, reason: 'no-setting: test', ...over } );

test( 'MUST FAIL: rest-width reads a plain row with a widths list at those widths only, so the other widths must hold its length too', () => {
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, { '0:bar3': { styles: { width: 375 === w ? '16px' : '22px' } } } ] ) ) };
	const run = ( row, rd ) => restWidthWrites( { unmapped: [ row ], nodes: navNodes, flat: [ { name: 'sgs/nav-bar-menu', attributes: {}, ref: 'r0' } ], refOf: ( x ) => x.ref, mdb: motionDb( db ), db, calFor: () => null, schema, reads: rd } );
	// The bar is 22px at 768 and 1440, so the 16px the row states at 375 is no resting width for every screen.
	const listed = run( navRow( { widths: [ 375 ] } ), reads );
	assert.equal( listed.answered.length, 0 );
	assert.equal( listed.writes.length, 0 );
	assert.match( listed.unmapped[ 0 ].reason, /states 16px at 375 only/ );
	// Negative control: a plain row is every width, so it is written (the read agrees at each).
	const every = run( navRow( {} ), { widths: Object.fromEntries( W.map( ( w ) => [ w, { '0:bar3': { styles: { width: '16px' } } } ] ) ) } );
	assert.deepEqual( every.answered.map( ( a ) => a.widths ), [ W ] );
} );

test( 'MUST FAIL: motion-settle answers a plain row with a widths list at those widths only', () => {
	const WRAP = '.sgs-nav-bar-menu__toggle-wrap';
	const bar = ( n ) => `${ WRAP } > .sgs-nav-bar-menu__burger > .sgs-nav-bar-menu__burger-icon > .sgs-nav-bar-menu__burger-bar:nth-of-type(${ n })`;
	const targets = [ 1, 2, 3 ].map( ( n ) => ( { target: `burger-bar-${ n }`, cssElement: `burger-bar-${ n }`, kind: 'part' } ) ).concat( { target: 'root', cssElement: 'root', kind: 'root' } );
	const cal = { settings: Object.fromEntries( [ 1, 2, 3 ].map( ( n ) => [ `burgerBar${ n }BorderRadius`, { slot: bar( n ) } ] ) ) };
	const nodes = [ { index: 0, name: 'sgs/nav-bar-menu', targets: [ { id: '0:', slot: '' }, ...[ 2, 3 ].map( ( n ) => ( { id: `0:${ n }`, slot: bar( n ) } ) ) ] } ];
	const doc = { v: 1, elements: { 'burger-bar-2': { hover: { state: { values: { restWidth: '13px', width: '18px' }, source: 'item' } } } } };
	const writes = [ { node: 'cr-ref-header-16', attr: 'sgsMotion', how: 'motion', after: doc } ];
	const run = ( over ) => motionSettled( { unmapped: [ { node: 'cr-ref-header-16', block: 'sgs/nav-bar-menu', slot: bar( 2 ), property: 'width', value: '13px', state: null, reason: 'no-setting: test', ...over } ], writes, nodes, flat: [ { ref: 'cr-ref-header-16' } ], refOf: ( x ) => x.ref, mdb: { targetsOf: () => targets }, db, calFor: () => cal, reads: null, rawSnapshot: { settings: { custom: {} } } } );
	assert.deepEqual( run( { widths: [ 375 ] } ).answered.map( ( a ) => a.widths ), [ [ 375 ] ] );
	assert.deepEqual( run( { value: '{"768":"13px"}' } ).answered.map( ( a ) => a.widths ), [ [ 768 ] ] );
	// Negative control: a plain value is every width.
	assert.deepEqual( run( {} ).answered.map( ( a ) => a.widths ), [ W ] );
} );

test( 'MUST FAIL: the held classifier judges a plain row with a widths list at those widths only (an inherited value the parent renders at 768 alone)', () => {
	const sk = () => [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [ { name: 'sgs/container', draftRef: '.row', attributes: {}, innerBlocks: [ { name: 'sgs/button', draftRef: '.b', attributes: { text: 'Go' } } ] } ] } ];
	const FIVE = [ 375, 768, 1024, 1440, 1920 ];
	const plainSnap = ( fs ) => snapOf( { 'font-size': fs, 'line-height': '29.45px' } );
	const reads = { widths: Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': plainSnap( 768 === w ? '19px' : '30px' ), '1:': plainSnap( '19px' ), '2:': { ...snapOf( { 'font-size': '19px' } ), words: 'Go' } } ] ) ), declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' };
	const calc = { block: 'sgs/container', elements: { '': Object.fromEntries( W.map( ( w ) => [ w, { ...base } ] ) ) }, settings: {}, discovered: {} };
	const skeleton = sk();
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const r = { tree, ...fillTree( { tree, nodes: skeletonNodes( skeleton ), reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: { settings: { custom: {} } }, calFor: ( b ) => ( 'sgs/container' === b ? calc : { ...calc, block: b } ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } ) };
	const inner = r.tree[ 0 ].innerBlocks[ 0 ];
	const row = ( over ) => ( { node: refOf( inner ), block: 'sgs/container', slot: '', property: 'font-size', value: '19px', reason: 'no-setting: sgs/container has no setting for font-size', ...over } );
	const settle = ( rows ) => r.settleHeld( { unmapped: rows, writes: r.writes } );
	assert.deepEqual( settle( [ row( { widths: [ 768 ] } ) ] ).alreadyHeld.map( ( h ) => h.heldReason ), [ 'inherited' ] );
	assert.deepEqual( settle( [ row( { value: '{"768":"19px"}' } ) ] ).alreadyHeld.map( ( h ) => h.heldReason ), [ 'inherited' ] );
	// Negative control: a plain value is every width, where the parent renders 30px at the others.
	assert.equal( settle( [ row( {} ) ] ).unmapped.length, 1 );
} );
