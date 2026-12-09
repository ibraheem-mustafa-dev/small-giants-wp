// A pinned sideways track's header row (a counter, a progress bar and a hint) is the track block's own header row, read at its
// parts, and the swipe strip the draft draws instead on narrow screens is the block's width alternative
// (data/skeleton-decisions.json `rules.pinnedPanelRow`, lib/skeleton-pinned-track.mjs). Before this the row was built as a
// container holding a text block beside the timeline, its counter and bar were dropped, and the timeline had no hint, no bar
// look and no narrow form (2026-12-09, the Indus About timeline).
// Pure functions and a temporary folder only: no command, no site. Mutation list: tests/skeleton-pinned-track.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decisionsProblems } from '../lib/skeleton-facts.mjs';
import { facts, N, run, find, row, REPO } from './fixtures/skeleton-widgets/build.mjs';

const LOGIC = `class Component { renderVals() { return { ms: [ { year: '1962', title: 'A shop' }, { year: '1972', title: 'Formed' }, { year: '1975', title: 'Packing' }, { year: 'Now', title: 'Customers' } ] }; } }`;
const PIN = 'window scroll (rAF-throttled) -> move(). p = clamp((stickyTop - stage.top) / (stage.offsetHeight - sticky.offsetHeight), 0, 1)';
const rec = ( id, tpl, over ) => ( { id, name: id, mechanism: 'js-style-write', status: 'active', element: { dc: 'Root', template_tpl_id: String( tpl ), selector: '' }, trigger: { type: 'scroll-position', detail: PIN }, source: { file: 'Root.dc.html', function: 'move' }, properties: [], ...over } );
const TRACK = rec( 'J-5', 3, { properties: [ { property: 'transform', from: 'translate3d(0px,0,0)', to: 'translate3d(-dist px,0,0)', formula: 'dist = max(0, track.scrollWidth - innerWidth); translate3d(−p × dist px, 0, 0)' } ] } );
const COUNT = rec( 'J-11', 9, { mechanism: 'js-text-write', source: { file: 'Root.dc.html', function: 'move', code: 'cnt.textContent = String(best + 1).padStart(2, \'0\') + \' / \' + total' }, properties: [ { property: 'textContent', from: '01 / NN', to: 'NN / NN', formula: 'index of card nearest centre, zero-padded / total' } ] } );
const BAR = rec( 'J-6', 11, { properties: [ { property: 'transform', from: 'scaleX(0)', to: 'scaleX(1)', formula: 'scaleX(p)' } ] } );
const ANIMATIONS = { records: [ TRACK, COUNT, BAR ] };

// Template numbers: section 1, stage 2 (sticky), track 3 (its copies 4, words 5 and 6), a title 7, header row 8 (beside the track in the
// stage), counter 9, bar track 10 and fill 11, hint 12, an optional extra link 13, then the
// swipe strip.
const page = ( o = {} ) => N( 'section', { recordStyle: [ [ 'position', 'relative' ] ] }, [
	N( 'div', { recordStyle: [ [ 'position', 'sticky' ], [ 'overflow-x', 'hidden' ] ], shown: [ 1440 ] }, [
		N( 'div', { style: 'display:grid', shown: [ 1440 ] }, [ N( 'div', { loop: { list: 'ms', as: 'm', copies: 4 }, row: true, box: [ 150, 100 ] }, [
			N( 'span', { words: ( c ) => [ '1962', '1972', '1975', 'Now' ][ c ], text: 'm.year' } ), N( 'span', { words: ( c ) => [ 'A shop', 'Formed', 'Packing', 'Customers' ][ c ], text: 'm.title' } ),
		] ) ] ),
		N( 'div', { words: 'Our story' } ),
		N( 'div', { style: 'display:flex' }, [
			N( 'span', { words: '01 / 04' } ),
			N( 'div', { box: [ 200, 4 ] }, [ N( 'div', { box: [ 50, 4 ] } ) ] ),
			N( 'span', { words: 'Scroll to explore' } ),
			...( o.extra ? [ N( 'a', { words: 'Skip the story', attrs: { href: '#next' } } ) ] : [] ),
		] ),
	] ),
	N( 'div', { recordStyle: [ [ 'overflow-x', 'auto' ], [ 'scroll-snap-type', 'x mandatory' ] ], shown: o.stripShown || [ 375, 768 ] }, [ N( 'div', { words: '1962 A shop' } ) ] ),
] );
const TRACK_KEY = 'Root/3#0';
const decided = ( extra = {} ) => ( { surfaces: { fixture: { [ TRACK_KEY ]: { block: 'sgs/timeline' }, ...extra } } } );
const SLOTS = { row: '.sgs-timeline__panel-row', counter: '.sgs-timeline__counter', track: '.sgs-timeline__panel-track', fill: '.sgs-timeline__panel-fill', hint: '.sgs-timeline__panel-hint' };
const CAL = { panelRowGap: { slot: SLOTS.row }, counterColour: { slot: SLOTS.counter }, counterFontSize: { slot: SLOTS.counter }, panelBarHeight: { slot: SLOTS.track }, panelBarTrackColour: { slot: SLOTS.track }, panelBarFillGradient: { slot: SLOTS.fill }, hintColour: { slot: SLOTS.hint } };
const propose = ( o = {} ) => run( page( o ), LOGIC, { clientDecisions: o.decisions ?? decided(), calSettings: () => o.cal ?? CAL, animations: 'animations' in o ? o.animations : ANIMATIONS, off: o.off || [] } );
const timelineOf = ( r ) => find( r.skeleton, ( x ) => 'sgs/timeline' === x.name )[ 0 ];
const texts = ( r ) => find( r.skeleton, ( x ) => 'sgs/text' === x.name || 'sgs/heading' === x.name ).map( ( x ) => x.draftRef?.tpl );
const stripKey = ( o = {} ) => ( o.extra ? 'Root/14#0' : 'Root/13#0' );

test( 'MUST FAIL: the header row beside a pinned track is absorbed into the track\'s block, and its hint\'s words are the block\'s hint', () => {
	const r = propose();
	const header = row( r, 'Root/8#0' );
	assert.equal( header?.action, 'absorbed', `the header row is drawn by the timeline (got ${ header?.action })` );
	assert.equal( header.rule, 'pinnedPanelRow' );
	assert.equal( header.into, TRACK_KEY, 'into the block built at the track' );
	assert.equal( timelineOf( r ).attributes.panelHint, 'Scroll to explore' );
	assert.deepEqual( [ 'Root/9#0', 'Root/11#0', 'Root/12#0' ].map( ( k ) => [ row( r, k )?.action, row( r, k )?.into ] ), [ [ 'absorbed', TRACK_KEY ], [ 'absorbed', TRACK_KEY ], [ 'absorbed', TRACK_KEY ] ], 'the counter, the bar and the hint are recorded as drawn by the timeline' );
	assert.deepEqual( texts( r ).filter( ( k ) => /^Root\/(?:9|12)#/.test( k || '' ) ), [], 'neither the counter nor the hint is built as a text block' );
} );

test( 'MUST FAIL: each piece of the header row is read at the calibrated slot of the settings on its part', () => {
	const slots = timelineOf( propose() ).draftSlots || {};
	assert.deepEqual( slots[ SLOTS.row ], { tpl: 'Root/8#0' }, 'the row' );
	assert.deepEqual( slots[ SLOTS.counter ], { tpl: 'Root/9#0' }, 'the counter' );
	assert.deepEqual( slots[ SLOTS.track ], { tpl: 'Root/10#0' }, 'the bar\'s track, the fill\'s only parent' );
	assert.deepEqual( slots[ SLOTS.fill ], { tpl: 'Root/11#0' }, 'the fill the scroll writer scales' );
	assert.deepEqual( slots[ SLOTS.hint ], { tpl: 'Root/12#0' }, 'the hint' );
} );

test( 'MUST FAIL: the swipe strip drawn only where the pinned stage is not is the block\'s width alternative', () => {
	assert.deepEqual( timelineOf( propose() ).widthAlternatives, [ { key: stripKey(), shown: [ 375, 768 ] } ] );
} );

test( 'negative controls: a row holding more than the pieces, a client decision on the row, a track built as another block, no motion records, the rule off', () => {
	const extra = propose( { extra: true } );
	assert.notEqual( row( extra, 'Root/8#0' )?.action, 'absorbed', 'a row with a link beside the hint is the page\'s own row' );
	assert.equal( timelineOf( extra ).attributes.panelHint, undefined );
	assert.deepEqual( timelineOf( extra ).widthAlternatives, [ { key: stripKey( { extra: true } ), shown: [ 375, 768 ] } ], 'the strip is the alternative with or without a header row' );
	const own = propose( { decisions: decided( { 'Root/8#0': { block: 'sgs/container' } } ) } );
	assert.notEqual( row( own, 'Root/8#0' )?.action, 'absorbed', 'the client decided the row itself' );
	const other = propose( { decisions: { surfaces: { fixture: { [ TRACK_KEY ]: { block: 'sgs/container' } } } } } );
	assert.notEqual( row( other, 'Root/8#0' )?.action, 'absorbed', 'a track built as a container draws no header row' );
	const still = propose( { animations: null } );
	assert.notEqual( row( still, 'Root/8#0' )?.action, 'absorbed', 'no scroll writer, no pinned track' );
	assert.equal( timelineOf( still ).widthAlternatives, undefined );
	const off = propose( { off: [ 'pinnedPanelRow' ] } );
	assert.notEqual( row( off, 'Root/8#0' )?.action, 'absorbed', 'MUST FAIL without the rule' );
	assert.equal( timelineOf( off ).attributes.panelHint, undefined );
} );

test( 'negative controls: a strip drawn where the stage is too is no alternative; a part with no calibrated slot is noted, not read', () => {
	assert.equal( timelineOf( propose( { stripShown: [ 375, 768, 1440 ] } ) ).widthAlternatives, undefined );
	const r = propose( { cal: { counterColour: { slot: SLOTS.counter } } } );
	assert.deepEqual( Object.keys( timelineOf( r ).draftSlots || {} ).filter( ( k ) => Object.values( SLOTS ).includes( k ) ), [ SLOTS.counter ], 'only the calibrated part is read' );
	assert.ok( row( r, TRACK_KEY ).slotNotes.some( ( t ) => /Root\/12#0 is the hint part of sgs\/timeline, but the setting record has no drawn slot/.test( t ) ), 'the hint with no slot is noted' );
	assert.equal( timelineOf( r ).attributes.panelHint, 'Scroll to explore', 'the hint\'s words are read without a look slot' );
} );

test( 'MUST FAIL: the rule names settings, a track role, a hint setting and css_elements the block has', () => {
	const bad = ( over ) => {
		const f = facts( REPO );
		f.decisions.rules.pinnedPanelRow = { ...f.decisions.rules.pinnedPanelRow, ...over };
		return decisionsProblems( f ).filter( ( p ) => /pinnedPanelRow/.test( p ) );
	};
	assert.deepEqual( bad( {} ), [], 'the shipped rule is valid' );
	assert.equal( bad( { roles: { scrollEffect: 'track', noSuchSetting: 'counter' } } ).length, 1 );
	assert.equal( bad( { roles: { panelCounter: 'counter' } } ).length, 1, 'no setting is the track' );
	assert.equal( bad( { hint: 'noSuchHint' } ).length, 1 );
	assert.equal( bad( { parts: { row: 'noSuchPart' } } ).length, 1 );
	assert.ok( bad( { block: 'sgs/noSuchBlock' } ).length >= 1 );
} );
