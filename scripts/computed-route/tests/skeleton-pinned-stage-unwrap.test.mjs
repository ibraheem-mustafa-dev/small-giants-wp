// A pinned timeline holds its own stage while it slides, and sets its own pin length, so the draft's sticky stage and the tall
// wrapper that is only the scroll distance are unwrapped and the timeline is built in their place (data/skeleton-decisions.json
// `rules.pinnedPanelRow.unwrapStage`). Before this both stayed as containers around the timeline: the wrapper's 390vh height became a
// 593px box and the stage a second container, so the timeline never got its own pin spacer and the next section slid over it
// (Indus About, 2026-12-17). Pure functions and a temporary folder only. Mutation list: tests/skeleton-pinned-stage-unwrap.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, run, find, row } from './fixtures/skeleton-widgets/build.mjs';

const LOGIC = `class Component { renderVals() { return { ms: [ { year: '1962', title: 'A shop' }, { year: '1972', title: 'Formed' }, { year: '1975', title: 'Packing' }, { year: 'Now', title: 'Customers' } ] }; } }`;
const PIN = 'window scroll (rAF-throttled) -> move(). p = clamp((stickyTop - stage.top) / (stage.offsetHeight - sticky.offsetHeight), 0, 1)';
const rec = ( id, tpl, over ) => ( { id, name: id, mechanism: 'js-style-write', status: 'active', element: { dc: 'Root', template_tpl_id: String( tpl ), selector: '' }, trigger: { type: 'scroll-position', detail: PIN }, source: { file: 'Root.dc.html', function: 'move' }, properties: [], ...over } );
// Template numbers: section 1, tall wrapper 2 (or none), stage 3 (sticky), track 4 and its copies, counter, bar track and fill.
const TRACK = rec( 'J-5', 4, { properties: [ { property: 'transform', from: 'translate3d(0px,0,0)', to: 'translate3d(-dist px,0,0)', formula: 'dist = max(0, track.scrollWidth - innerWidth); translate3d(−p × dist px, 0, 0)' } ] } );
const COUNT = rec( 'J-11', 10, { mechanism: 'js-text-write', source: { file: 'Root.dc.html', function: 'move', code: 'cnt.textContent = String(best + 1).padStart(2, \'0\') + \' / \' + total' }, properties: [ { property: 'textContent', from: '01 / NN', to: 'NN / NN', formula: 'index of card nearest centre, zero-padded / total' } ] } );
const BAR = rec( 'J-6', 12, { properties: [ { property: 'scaleX', from: 'scaleX(0)', to: 'scaleX(1)', formula: 'scaleX(p)' } ].map( ( p ) => ( { ...p, property: 'transform' } ) ) } );
const ANIMATIONS = { records: [ TRACK, COUNT, BAR ] };
const stage = ( kids = [] ) => N( 'div', { recordStyle: [ [ 'position', 'sticky' ], [ 'overflow-x', 'hidden' ] ], shown: [ 1440 ] }, [
	N( 'div', { style: 'display:grid', shown: [ 1440 ] }, [ N( 'div', { loop: { list: 'ms', as: 'm', copies: 4 }, row: true, box: [ 150, 100 ] }, [
		N( 'span', { words: ( c ) => [ '1962', '1972', '1975', 'Now' ][ c ], text: 'm.year' } ), N( 'span', { words: ( c ) => [ 'A shop', 'Formed', 'Packing', 'Customers' ][ c ], text: 'm.title' } ),
	] ) ] ),
	N( 'div', { style: 'display:flex' }, [
		N( 'span', { words: '01 / 04' } ),
		N( 'div', { box: [ 200, 4 ] }, [ N( 'div', { box: [ 50, 4 ] } ) ] ),
	] ),
	...kids,
] );
const page = ( o = {} ) => N( 'section', { recordStyle: [ [ 'position', 'relative' ] ] }, [
	...( o.wrapped ? [ N( 'div', { style: 'height:390vh', ...( o.wrapper || {} ) }, [ stage() ] ) ] : [ stage() ] ),
	...( o.sibling ? [ N( 'div', { words: 'Next to the stage' } ) ] : [] ),
] );
const SLOTS = { row: '.sgs-timeline__panel-row', counter: '.sgs-timeline__counter', track: '.sgs-timeline__panel-track', fill: '.sgs-timeline__panel-fill' };
const CAL = { panelRowGap: { slot: SLOTS.row }, counterColour: { slot: SLOTS.counter }, panelBarHeight: { slot: SLOTS.track }, panelBarFillGradient: { slot: SLOTS.fill } };
const decided = ( track, extra = {} ) => ( { surfaces: { fixture: { [ track ]: { block: 'sgs/timeline' }, ...extra } } } );
const propose = ( o = {} ) => run( page( o ), LOGIC, { clientDecisions: o.decisions ?? decided( o.wrapped ? 'Root/4#0' : 'Root/3#0' ), calSettings: () => CAL, animations: 'animations' in o ? o.animations : ( o.wrapped ? ANIMATIONS : { records: ANIMATIONS.records.map( ( r ) => ( { ...r, element: { ...r.element, template_tpl_id: String( Number( r.element.template_tpl_id ) - 1 ) } } ) ) } ), off: o.off || [] } );
const timelineOf = ( r ) => find( r.skeleton, ( x ) => 'sgs/timeline' === x.name )[ 0 ];
const containers = ( r ) => find( r.skeleton, ( x ) => 'sgs/container' === x.name ).map( ( x ) => x.draftRef?.tpl );

test( 'MUST FAIL: the sticky stage and the tall wrapper of a pinned timeline are unwrapped, and the timeline is built in their place', () => {
	const r = propose( { wrapped: true } );
	assert.deepEqual( [ 'Root/2#0', 'Root/3#0' ].map( ( k ) => [ row( r, k )?.action, row( r, k )?.rule ] ), [ [ 'unwrap', 'pinnedPanelRow' ], [ 'unwrap', 'pinnedPanelRow' ] ] );
	assert.match( row( r, 'Root/3#0' )?.reason, /heading.*no longer stays in view/, 'the stage reason says a heading beside the track stops being sticky' );
	assert.ok( timelineOf( r ), 'the timeline is still built' );
	assert.deepEqual( containers( r ).filter( ( k ) => /^Root\/[23]#/.test( k || '' ) ), [], 'neither is built as a container' );
} );

test( 'MUST FAIL: a stage the section holds itself is unwrapped; the section, which holds more than the stage, is not', () => {
	const r = propose( { sibling: true } );
	assert.equal( row( r, 'Root/2#0' )?.action, 'unwrap', 'the stage' );
	assert.notEqual( row( r, 'Root/1#0' )?.rule, 'pinnedPanelRow' );
	const wrapped = propose( { wrapped: true, sibling: true } );
	assert.equal( row( wrapped, 'Root/2#0' )?.action, 'unwrap', 'the wrapper holds only the stage' );
	assert.notEqual( row( wrapped, 'Root/1#0' )?.rule, 'pinnedPanelRow', 'the section also holds a sibling of the wrapper' );
} );

test( 'negative controls: a client decision on the stage, no scroll writer, a track built as another block and the rule off leave the stage as it is', () => {
	const own = propose( { wrapped: true, decisions: decided( 'Root/4#0', { 'Root/3#0': { block: 'sgs/container' } } ) } );
	assert.notEqual( row( own, 'Root/3#0' )?.rule, 'pinnedPanelRow', 'the client decided the stage' );
	const wrapperOwn = propose( { wrapped: true, decisions: decided( 'Root/4#0', { 'Root/2#0': { block: 'sgs/container' } } ) } );
	assert.notEqual( row( wrapperOwn, 'Root/2#0' )?.rule, 'pinnedPanelRow', 'the client decided the wrapper' );
	assert.equal( row( wrapperOwn, 'Root/3#0' )?.action, 'unwrap', 'the stage is still the block\'s own' );
	assert.notEqual( row( propose( { wrapped: true, animations: null } ), 'Root/3#0' )?.rule, 'pinnedPanelRow', 'no scroll writer, no pinned track' );
	assert.notEqual( row( propose( { wrapped: true, decisions: decided( 'Root/4#0' ).surfaces && { surfaces: { fixture: { 'Root/4#0': { block: 'sgs/container' } } } } } ), 'Root/3#0' )?.rule, 'pinnedPanelRow', 'a track built as a container is no pinned timeline' );
	const off = propose( { wrapped: true, off: [ 'pinnedPanelRow.unwrapStage' ] } );
	assert.notEqual( row( off, 'Root/3#0' )?.rule, 'pinnedPanelRow', 'MUST FAIL without the rule' );
	assert.notEqual( row( off, 'Root/2#0' )?.rule, 'pinnedPanelRow' );
} );

test( 'MUST FAIL: a wrapper that paints is a section band and stays; one that paints and is several screens tall is still the scroll distance', () => {
	for ( const [ what, wrapper ] of [ [ 'a background', [ [ 'background-color', '#eef' ] ] ], [ 'a border', [ [ 'border', '1px solid #ccc' ] ] ], [ 'padding', [ [ 'padding', '40px 0' ] ] ] ] ) {
		const r = propose( { wrapped: true, wrapper: { recordStyle: wrapper } } );
		assert.notEqual( row( r, 'Root/2#0' )?.rule, 'pinnedPanelRow', `${ what } on the wrapper keeps it a container` );
		assert.equal( row( r, 'Root/3#0' )?.action, 'unwrap', 'the stage is still the block\'s own' );
	}
	const tall = propose( { wrapped: true, wrapper: { recordStyle: [ [ 'background-color', '#eef' ] ], box: [ 1440, 3510 ] } } );
	assert.equal( row( tall, 'Root/2#0' )?.action, 'unwrap', 'a painted wrapper of 3510px (390vh) is the pin distance' );
	const unpainted = propose( { wrapped: true } );
	assert.equal( row( unpainted, 'Root/2#0' )?.action, 'unwrap', 'an unpainted wrapper still goes' );
} );

test( 'MUST FAIL: the timeline names the stage it unwrapped (draftStage) so Fill reads the stage\'s own box; no stage, no name', () => {
	const r = propose( { wrapped: true } );
	assert.deepEqual( timelineOf( r ).draftStage, { tpl: 'Root/3#0' }, 'the sticky stage, not the tall wrapper' );
	const own = propose( { wrapped: true, decisions: decided( 'Root/4#0', { 'Root/3#0': { block: 'sgs/container' } } ) } );
	assert.equal( timelineOf( own ).draftStage, undefined, 'a stage the client decided stays a container of its own' );
	const off = propose( { wrapped: true, off: [ 'pinnedPanelRow.unwrapStage' ] } );
	assert.equal( timelineOf( off )?.draftStage, undefined, 'the rule off' );
} );
