// RC10 restore review (2026-11-26): the settings behaviours are recognised from the element they target, read from the fact
// record's template (lib/motion-behaviour-settings.mjs::templateOf). Every caller outside Fill passes that template: the
// apply stage's behaviour writes (lib/apply-motion-behaviours.mjs::behaviourWrites), its descendant rows
// (lib/apply-owned.mjs::descendantRows), its stray-effect reads (lib/apply-stray.mjs::draftEffectNames, ::foreignEffects) and
// the intake review's effect rows (lib/intake-review.mjs::reviewRows). Without the template each names what it cannot read.
// The records and template are a real client's saved intake records (tests/fixtures/behaviour-shape/draft-records.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';
import { behaviourWrites, NO_TEMPLATE, templateNotice } from '../lib/apply-motion-behaviours.mjs';
import { descendantRows } from '../lib/apply-owned.mjs';
import { draftEffectNames, foreignEffects } from '../lib/apply-stray.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { reviewRows, renderReview, missingFacts, NO_FACTS_NOTICE } from '../lib/intake-review.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { motionFixtureDb } from './fixtures/motion-fixture-db.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FIX = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'behaviour-shape', 'draft-records.json' ), 'utf8' ) );
const TEMPLATE = FIX.template;
const RECORDS = FIX.records;
const byId = ( id ) => RECORDS.find( ( r ) => r.id === id );
const DC = RECORDS[ 0 ].element.dc;
const INDEX = recordIndex( RECORDS, DC );
const TIMELINE = [ 'scrollEffect', 'orientation', 'mobileLayout', 'panelCounter', 'panelCounterFormat', 'panelCounterBasis', 'dateActiveColour', 'dateActiveTextStrokeColour', 'panelProximityFocus', 'panelEdgeOpacity', 'panelFocusOpacity', 'panelEdgeScale', 'panelFocusScale' ];
const DB = openDb( fixtureDb( { blocks: [ { slug: 'sgs/timeline', title: 'Timeline', category: 'sgs', type: 'dynamic' } ], block_attributes: TIMELINE.map( ( a ) => ( { block_slug: 'sgs/timeline', attr_name: a, attr_type: 'string', role: 'layout' } ) ) } ) );
const writes = ( ids, template ) => behaviourWrites( { recs: ids.map( byId ), allRecords: RECORDS, block: 'sgs/timeline', part: 'root', doc: { v: 1, elements: {} }, saved: {}, mdb: null, schema: null, ctx: {}, db: DB, template } );

test( 'MUST FAIL: the apply stage writes the pinned timeline\'s settings from the fact record\'s template (J-05 track, J-09 year, J-11 counter)', () => {
	const out = writes( [ 'J-05', 'J-09', 'J-11' ], TEMPLATE );
	const attrs = out.settings.map( ( s ) => s.attr );
	assert.ok( [ 'scrollEffect', 'dateActiveColour', 'panelCounter', 'panelCounterFormat' ].every( ( a ) => attrs.includes( a ) ), JSON.stringify( out.settings ) );
	assert.deepEqual( out.ids.sort(), [ 'J-05', 'J-09', 'J-11' ] );
} );

test( 'negative control: with no fact record template the apply stage writes nothing from those records and says so once per run, never as a row per block', () => {
	const out = writes( [ 'J-05', 'J-09', 'J-11' ], null );
	assert.deepEqual( out.settings, [] );
	assert.ok( ! out.items.some( ( i ) => NO_TEMPLATE === i.why ), 'a block\'s rows are what its records give' );
	assert.equal( templateNotice( null ), NO_TEMPLATE );
	assert.equal( templateNotice( { elements: {} } ), null );
	assert.equal( templateNotice( TEMPLATE ), null );
} );

const tplOf = ( id ) => Number( [ byId( id ).element.template_tpl_id ].flat()[ 0 ] );

test( 'MUST FAIL: a descendant\'s pinned-timeline write is a row of the block that reaches it, read with the template', () => {
	const target = { ref: 'r1', tpl: 'Root/1#0', owns: [], reach: [ tplOf( 'J-05' ), tplOf( 'J-11' ) ] };
	const rows = ( template ) => descendantRows( { target, block: 'sgs/container', recordsIndex: INDEX, surface: { pairs: [] }, allRecords: RECORDS, template } ).map( ( r ) => r.prop ).sort();
	assert.deepEqual( rows( TEMPLATE ), [ 'J-05', 'J-11' ] );
	assert.deepEqual( rows( null ), [], 'without the template the shape cannot be read (the motion family names that through behaviourWrites)' );
} );

test( 'MUST FAIL: the stray-effect reads never take the pin\'s progress bar (J-06) for a scroll-progress effect: with the template it is the timeline\'s bar setting', () => {
	assert.ok( ! draftEffectNames( RECORDS, TEMPLATE ).has( 'scroll-progress' ), 'the pin bar is panelProgressBar, not an effect' );
	const target = { ref: 'r1', tpl: 'Root/1#0', owns: [], reach: [ tplOf( 'J-06' ) ] };
	const surface = { pairs: [ { ref: 'r2', tpl: `Root/${ tplOf( 'J-06' ) }#0`, owns: [] } ] };
	assert.ok( ! foreignEffects( { target, surface, recordsIndex: INDEX, records: RECORDS, facts: null, template: TEMPLATE } ).held.has( 'scroll-progress' ) );
} );

const intake = { inventory: { animations: { records: RECORDS } } };

test( 'MUST FAIL: the review lists the pinned timeline\'s effect rows when it is read with the template', () => {
	const ids = reviewRows( intake, { template: TEMPLATE } ).filter( ( r ) => 'effect' === r.rowType ).map( ( r ) => r.rowId );
	assert.ok( [ 'effect:J-05', 'effect:J-09', 'effect:J-11', 'effect:A-02', 'effect:J-31' ].every( ( id ) => ids.includes( id ) ), ids.join( ', ' ) );
} );

test( 'negative control: a review read without the template prints a warning naming the missing fact record (not a row, so it still applies); no records, no warning', () => {
	const rows = reviewRows( intake );
	assert.ok( ! rows.some( ( r ) => 'effect:J-05' === r.rowId ) );
	assert.ok( ! rows.some( ( r ) => 'notice' === r.rowType ), 'facts.json is gitignored: a checkout without it must still apply its review' );
	assert.ok( missingFacts( intake, null ) );
	assert.ok( renderReview( { ...intake, client: 'x', takenOn: 'd' } ).includes( NO_FACTS_NOTICE ) );
	assert.ok( ! renderReview( { ...intake, client: 'x', takenOn: 'd' }, { template: TEMPLATE } ).includes( NO_FACTS_NOTICE ) );
	assert.ok( ! missingFacts( { inventory: { animations: { records: [] } } }, null ) );
} );

test( 'MUST FAIL: Fill reads the pin\'s progress bar (J-06) from the template as the timeline\'s bar setting: a container holding it takes no scroll effect and names the timeline in its row', () => {
	const mdb = motionDb( openDb( motionFixtureDb( { 'sgs/container': [] } ) ) );
	const nodes = [ { index: 0, name: 'sgs/container', targets: [ { id: '0:', slot: '', finder: { tpl: `${ DC }/${ tplOf( 'J-06' ) }#0` } } ] } ];
	const run = ( template ) => {
		const flat = [ { name: 'sgs/container', attributes: {}, ref: 'r0' } ];
		const out = motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records: RECORDS, mdb, schema: loadMotionSchema(), rawSnapshot: { settings: { custom: {} } }, template, hasAttr: () => true, rootComponent: DC } );
		return { out, attrs: flat[ 0 ].attributes };
	};
	const { out, attrs } = run( TEMPLATE );
	assert.equal( attrs.sgsMotion, undefined, 'no scroll-progress effect on the container' );
	const rows = ( o ) => o.unmapped.filter( ( u ) => 'J-06' === u.value ).map( ( u ) => u.reason ).join( '\n' );
	assert.match( rows( out ), /^J-06 maps onto settings of sgs\/timeline; this element is sgs\/container$/, 'one row, naming the timeline, and no second row beside it' );
	const bare = rows( run( null ).out );
	assert.ok( bare && ! /sgs\/timeline/.test( bare ), 'without the template the record is a row, never silent, and the timeline is not read' );
} );

test( 'MUST FAIL: the element pass reads the template too: a route fade on the page\'s root, a target of the surface, is the site\'s page transition and nothing on the block', () => {
	const mdb = motionDb( openDb( motionFixtureDb( { 'sgs/container': [ { target: 'root', motion_support: '{}' } ] } ) ) );
	const template = { elements: { 'Site/8': { tag: 'div', realTag: 'div', parent: null, inHelmet: false }, 'Site/9': { tag: 'div', realTag: 'div', parent: 'Site/8' } } };
	const FADE = { id: 'P-30', name: 'P-30', mechanism: 'waapi', status: 'active', element: { dc: 'Site', template_tpl_id: '8', selector: 'ref setShellEl', description: 'animated element: ref setShellEl' }, trigger: { type: 'route', detail: 'componentDidUpdate when the page changes' }, properties: [ { property: 'opacity', from: 0, to: 1 } ], duration_ms: 380, delay_ms: 0, easing: 'ease-out', iterations: 1, direction: 'normal' };
	const nodes = [ { index: 0, name: 'sgs/container', targets: [ { id: '0:', slot: '', finder: { tpl: 'Site/8#0' } } ] } ];
	const flat = [ { name: 'sgs/container', attributes: {}, ref: 'r0' } ];
	const out = motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records: [ FADE ], mdb, schema: loadMotionSchema(), rawSnapshot: { settings: { custom: {} } }, template, hasAttr: () => true, rootComponent: 'Site' } );
	assert.deepEqual( out.site.map( ( s ) => s.option ), [ 'page-transition' ] );
	assert.equal( flat[ 0 ].attributes.sgsMotion, undefined, 'no entrance on the block' );
	assert.deepEqual( out.unmapped.filter( ( u ) => 'P-30' === u.value ), [], 'and no row beside the option' );
} );
