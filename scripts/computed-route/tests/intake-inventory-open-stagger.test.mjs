// Spec 48 FR-48-25, EC-013: the animations a disclosure mounts when it opens take the open trigger
// (lib/intake-inventory-open.mjs), and a run of sibling elements the draft staggers by their own delays is one list record
// with a `stagger` (lib/intake-inventory-stagger.mjs). On hand-built censuses (no browser), through the inventory core.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryCore } from '../lib/intake-inventory.mjs';
import { openKeysOf, openTriggers, subtreeOf, DISCLOSURE_KINDS } from '../lib/intake-inventory-open.mjs';
import { steppedRuns, mergeStaggered } from '../lib/intake-inventory-stagger.mjs';
import { staggerOf } from '../lib/fill-motion-stagger.mjs';
import { isOpenRecord } from '../lib/apply-drawer-core.mjs';

const LOGIC = `class Component extends DCComponent {
state = { menuOpen: false, tab: 0 };
show() { this.setState( { menuOpen: true } ); }
hide() { this.setState( { menuOpen: false } ); }
renderVals() { return { menuOpen: this.state.menuOpen }; }
}`;
const style = ( delay, extra = 'rise .5s ease both' ) => `animation:${ extra };${ delay ? `animation-delay:${ delay }s` : '' }`;
const el = ( n, parent, tag, css = null, tail = [] ) => ( { n: String( n ), parent: parent ? String( parent ) : null, tag, attrs: [ ...( css ? [ [ 'style', css ] ] : [] ), ...tail ], texts: [], inFor: false, inHelmet: false } );

// A drawer under `sc-if {{ menuOpen }}`: a fade root (1), items 3 to 6 with the given delays, a nav (7), plus a page element (9) outside it.
function census( { delays = [ 0.05, 0.1, 0.15, 0.2 ], gate = '{{ menuOpen }}', outside = true, tags = [ 'a', 'a', 'a', 'span' ], itemAnim = ( i ) => style( delays[ i ] ) } = {} ) {
	const items = delays.map( ( d, i ) => el( 3 + i, 2, tags[ i ] ?? 'a', itemAnim( i ) ) );
	const elements = [ el( 1, null, 'sc-if', null, [ [ 'value', gate ] ] ), el( 2, 1, 'div', style( 0, 'fade .3s ease both' ) ), ...items, el( 20, 2, 'nav', style( 0.3 ) ), ...( outside ? [ el( 30, null, 'div', style( 0, 'rise .5s ease both' ) ) ] : [] ) ];
	const row = ( e, i ) => [ ...( e.attrs.find( ( [ a ] ) => 'style' === a ) ? [ { id: `k${ e.n }@App:${ e.n }`, kind: 'keyframes', component: 'App', draftId: `App:${ e.n }`, detail: { via: 'style', property: 'animation', value: e.attrs.find( ( [ a ] ) => 'style' === a )[ 1 ].split( ';' )[ 0 ].replace( /^animation:/, '' ) } } ] : [] ) ];
	const delayRows = elements.flatMap( ( e ) => ( /animation-delay:([\d.]+)s/.exec( e.attrs.find( ( [ a ] ) => 'style' === a )?.[ 1 ] ?? '' ) ? [ { id: `d${ e.n }@App:${ e.n }`, kind: 'keyframes', component: 'App', draftId: `App:${ e.n }`, detail: { via: 'style', property: 'animation-delay', value: `${ /animation-delay:([\d.]+)s/.exec( e.attrs.find( ( [ a ] ) => 'style' === a )[ 1 ] )[ 1 ] }s` } } ] : [] ) );
	return {
		sources: [ { component: 'App', file: 'App.dc.html', via: 'entry', logic: LOGIC, logicLine: 1, logicColumn: 0, scripts: [], stamped: { elements } } ],
		rows: [ { id: 'sc-if@App:1', kind: 'sc-if', component: 'App', draftId: 'App:1', detail: { value: gate } }, ...elements.flatMap( row ), ...delayRows ],
	};
}
const ks = ( c ) => inventoryCore( c ).anim.records.filter( ( r ) => 'css-animation' === r.mechanism );

test( 'MUST FAIL: the animations of a drawer\'s mounted content take the open trigger and the key, and the page element keeps load', () => {
	const recs = ks( census() );
	const inside = recs.filter( ( r ) => ! [].concat( r.element.template_tpl_id ).includes( '30' ) );
	assert.ok( inside.length >= 3 );
	for ( const r of inside ) {
		assert.equal( r.trigger.type, 'state', r.id );
		assert.deepEqual( r.trigger.state_keys, [ 'menuOpen' ] );
		assert.equal( isOpenRecord( r, new Set( [ 'open' ] ) ), true, `${ r.id } is an open record to the applier` );
	}
	assert.equal( recs.find( ( r ) => [].concat( r.element.template_tpl_id ).includes( '30' ) ).trigger.type, 'load', 'an element outside the sc-if is not mounted by it' );
} );

test( 'MUST FAIL: the surface\'s open state lists the records the content plays', () => {
	const core = inventoryCore( census() );
	const open = core.surf.records.flatMap( ( s ) => s.states ).find( ( s ) => s.state_keys?.menuOpen === true );
	assert.ok( open?.animation_ids?.length >= 2, JSON.stringify( open ) );
} );

test( 'MUST FAIL: four siblings with delays .05s .1s .15s .2s are one list record with stagger { ms: 50, base_ms: 50 }', () => {
	const recs = ks( census() );
	const list = recs.find( ( r ) => r.stagger );
	assert.deepEqual( [].concat( list.element.template_tpl_id ), [ '3', '4', '5', '6' ] );
	assert.deepEqual( { ms: list.stagger.ms, base_ms: list.stagger.base_ms, cap_ms: list.stagger.cap_ms }, { ms: 50, base_ms: 50, cap_ms: null } );
	assert.deepEqual( staggerOf( list ), { offset: 50, step: 50 }, 'the writer reads it as a list stagger' );
	assert.equal( recs.filter( ( r ) => r.stagger ).length, 1 );
	assert.equal( recs.some( ( r ) => [ '4', '5', '6' ].some( ( n ) => [].concat( r.element.template_tpl_id ).includes( n ) && r !== list ) ), false, 'the merged elements have no record of their own left' );
} );

test( 'the merged record stays a valid inventory and every census row still maps to a record', () => {
	const core = inventoryCore( census() );
	const ids = new Set( core.anim.records.map( ( r ) => r.id ) );
	for ( const [ , rows ] of core.anim.census ) {
		rows.forEach( ( id ) => assert.ok( ids.has( id ), `${ id } exists` ) );
	}
	assert.equal( new Set( core.anim.records.map( ( r ) => r.id ) ).size, core.anim.records.length, 'ids are unique' );
} );

test( 'negative controls: fewer than three, a step that changes, one field that differs, no sc-if and a surface that is not opened leave every record as it was', () => {
	assert.equal( ks( census( { delays: [ 0.05, 0.1 ], tags: [ 'a', 'a' ] } ) ).filter( ( r ) => r.stagger ).length, 0, 'two items are not a list' );
	assert.equal( ks( census( { delays: [ 0.05, 0.1, 0.2, 0.4 ], tags: [ 'a', 'a', 'a', 'a' ] } ) ).filter( ( r ) => r.stagger ).length, 0, 'a step that changes' );
	const differs = ks( census( { itemAnim: ( i ) => style( [ 0.05, 0.1, 0.15, 0.2 ][ i ], 2 === i ? 'rise .6s ease both' : 'rise .5s ease both' ) } ) );
	assert.equal( differs.filter( ( r ) => r.stagger ).length, 0, 'one duration differs: no list' );
	assert.equal( ks( census( { delays: [ 0.1, 0.1, 0.1 ], tags: [ 'a', 'a', 'a' ] } ) ).filter( ( r ) => r.stagger ).length, 0, 'equal delays are one moment, not a step' );
	const noGate = inventoryCore( census( { gate: '{{ other }}' } ) );
	assert.ok( noGate.anim.records.filter( ( r ) => 'css-animation' === r.mechanism ).every( ( r ) => 'state' !== r.trigger.type ), 'an sc-if on no state key opens nothing' );
	const toggled = inventoryCore( census( { gate: '{{ !menuOpen }}' } ) );
	assert.ok( toggled.anim.records.filter( ( r ) => 'css-animation' === r.mechanism ).every( ( r ) => 'load' === r.trigger.type ), 'content mounted while the key is false is not opened by it' );
} );

test( 'the helpers: runs by constant step, subtrees, the keys a patch opens, the surface kinds', () => {
	const rec = ( d ) => ( { delay_ms: d } );
	assert.deepEqual( steppedRuns( [ 50, 100, 150, 300, 360 ].map( rec ) ).map( ( r ) => r.map( ( x ) => x.delay_ms ) ), [ [ 50, 100, 150 ] ] );
	assert.deepEqual( steppedRuns( [ 0, 0, 0 ].map( rec ) ), [] );
	assert.deepEqual( steppedRuns( [ 100, 50, 0 ].map( rec ) ), [], 'a descending delay is not a stagger' );
	assert.deepEqual( steppedRuns( [ 10, 20, 30, 50, 70, 90 ].map( rec ) ).map( ( r ) => r.length ), [ 3, 3 ], 'two runs with different steps' );
	const elements = [ { n: '1', parent: null }, { n: '2', parent: '1' }, { n: '3', parent: '2' }, { n: '4', parent: null } ];
	assert.deepEqual( [ ...subtreeOf( elements, '2' ) ].sort(), [ '2', '3' ] );
	assert.deepEqual( openKeysOf( [ { menuOpen: true, tab: 2 }, { menuOpen: true } ] ), [ 'menuOpen' ] );
	assert.deepEqual( openKeysOf( [ { menuOpen: false } ] ), [] );
	assert.deepEqual( DISCLOSURE_KINDS, [ 'drawer', 'menu', 'modal', 'accordion' ] );
} );

// Direct calls with synthetic records: the cases the census fixture cannot reach.
const kRec = ( n, delay, over = {} ) => ( { _prefix: 'K', mechanism: 'css-animation', status: 'active', stagger: null, delay_ms: delay, duration_ms: 500, easing: 'ease', iterations: 1, direction: null, fill: 'both', properties: [ { property: 'animation-name', to: 'rise' } ], element: { dc: 'App', template_tpl_id: String( n ), selector: `template element data-dc-tpl=${ n }`, description: `<a> App:${ n }` }, source: { code: `animation:rise ${ n }` }, trigger: { type: 'load', detail: 'runs while the declaration applies' }, name: `r${ n }`, ...over } );
const metaFor = ( list, extra = {} ) => new Map( list.map( ( r ) => [ r, { tpl: [ `App:${ r.element.template_tpl_id }` ], via: [], members: [], ...( extra[ r.element.template_tpl_id ] || {} ) } ] ) );

test( 'MUST FAIL: a surface that is not opened and closed (a form step) keeps its load triggers, and so does a record that is not a CSS animation', () => {
	const elements = [ { n: '1', parent: null, tag: 'sc-if' }, { n: '2', parent: '1', tag: 'div' } ];
	const group = { comp: 'App', patches: [ { wizardOn: true } ], rows: [ { draftId: 'App:1', detail: { value: '{{ wizardOn }}' } } ] };
	const css = kRec( 2, 0 );
	const meta = metaFor( [ css ] );
	assert.equal( openTriggers( { records: [ css ], metaOf: ( r ) => meta.get( r ), group, elements, kind: 'form-step' } ).length, 0 );
	assert.equal( css.trigger.type, 'load' );
	const waapi = kRec( 2, 0, { mechanism: 'waapi' } );
	const m2 = metaFor( [ waapi ] );
	assert.equal( openTriggers( { records: [ waapi ], metaOf: ( r ) => m2.get( r ), group, elements, kind: 'drawer' } ).length, 0, 'a waapi record names its own trigger' );
	assert.equal( openTriggers( { records: [ css ], metaOf: ( r ) => meta.get( r ), group, elements, kind: 'drawer' } ).length, 1, 'the same record under a drawer opens' );
} );

test( 'MUST FAIL: siblings only: elements under two parents, or records bound to script values, are never one list', () => {
	const list = [ kRec( 3, 50 ), kRec( 4, 100 ), kRec( 5, 150 ) ];
	const elementsOf = ( parents ) => () => list.map( ( r, i ) => ( { n: r.element.template_tpl_id, parent: parents[ i ], tag: 'a' } ) );
	const run = ( recs, parents, extra = {} ) => {
		const meta = metaFor( recs, extra );
		return mergeStaggered( { list: [ ...recs ], covers: new Map(), metaOf: ( r ) => meta.get( r ), elementsOf: elementsOf( parents ) } );
	};
	assert.equal( run( [ kRec( 3, 50 ), kRec( 4, 100 ), kRec( 5, 150 ) ], [ '2', '2', '2' ] ).length, 1, 'one parent: a list' );
	assert.equal( run( [ kRec( 3, 50 ), kRec( 4, 100 ), kRec( 5, 150 ) ], [ '2', '9', '2' ] ).length, 0, 'two parents: no list of three' );
	assert.equal( run( [ kRec( 3, 50 ), kRec( 4, 100 ), kRec( 5, 150 ) ], [ '2', '2', '2' ], { 4: { bound: [ 'delay' ] } } ).length, 0, 'a bound record is no list member' );
} );
