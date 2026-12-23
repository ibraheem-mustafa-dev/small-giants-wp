// The resting colours of the year a pinned track's scroll writer colours (lib/fill-rest-read.mjs): the Indus draft's updatePins paints
// the year of the entry nearest the centre gold and every other year transparent with a blue outline. The draft is read with its first
// entry active, so the year read gold at the widths the pin runs at and transparent below them; the width ladder wrote that as a rule
// over every entry's year, and the next years drew filled gold (IN-098). The reads now hold the resting colour at every width, so the
// active look is the block's active-year setting alone. Pure functions over the real records of the Indus pinned writer and the fact
// record's template. Mutation list: tests/fill-rest-read.mutations.json.
// Run: node --test tests/fill-rest-read.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { activeLooks, computedColour, restReads } from '../lib/fill-rest-read.mjs';
import { validate } from '../lib/ledger.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const read = ( f ) => JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R067', f ), 'utf8' ) );
const RECORDS = read( 'indus-pinned-records.json' ).records;
const RECORD = read( 'indus-story-heritage.record.json' );
const TEMPLATE = RECORD.template ?? { elements: Object.fromEntries( Object.values( RECORD.elements ).map( ( e ) => [ e.template.key, e.template ] ) ) };
const ROOT = 'Indus Foods Website v2';
// The draft's writer as the intake inventory records it: one record per colour property (J-09 the year's colour, J-10 its outline), each stating its two values only in its formula.
const records = RECORDS;
const WRITERS = [ 'J-09', 'J-10' ];
const YEAR = { ...RECORDS.find( ( r ) => 'J-09' === r.id ), id: 'J-07' };
const without = ( list, ids ) => list.filter( ( r ) => ! ids.includes( r.id ) );
const DATE = '.sgs-timeline__list > .sgs-timeline__entry:nth-of-type(1) > .sgs-timeline__date';
const CARD = '.sgs-timeline__list > .sgs-timeline__entry:nth-of-type(1)';
const GOLD = 'rgb(216, 202, 80)';
const CLEAR = 'rgba(0, 0, 0, 0)';
const BLUE = 'rgb(10, 126, 168)';

const snap = ( color, stroke ) => ( { styles: { color, ...( stroke ? { '-webkit-text-stroke-color': stroke } : {} ) } } );
function setup( { year = 'Root/448#0', card = 'Root/446#0' } = {} ) {
	const nodes = [ { index: 0, name: 'sgs/timeline', parent: null, targets: [ { id: '0:', slot: '', finder: { tpl: 'Root/444#0' } }, { id: `0:${ DATE }`, slot: DATE, finder: { tpl: year } }, { id: `0:${ CARD }`, slot: CARD, finder: { tpl: card } } ] } ];
	const widths = {
		1440: { '0:': snap( GOLD ), [ `0:${ DATE }` ]: snap( GOLD, GOLD ), [ `0:${ CARD }` ]: snap( 'rgb(30, 42, 60)' ) },
		768: { '0:': snap( CLEAR ), [ `0:${ DATE }` ]: snap( CLEAR, BLUE ), [ `0:${ CARD }` ]: snap( 'rgb(30, 42, 60)' ) },
		375: { '0:': snap( CLEAR ), [ `0:${ DATE }` ]: snap( CLEAR, BLUE ), [ `0:${ CARD }` ]: snap( 'rgb(30, 42, 60)' ) },
	};
	const declared = { 1440: { [ `0:${ DATE }` ]: { color: GOLD } }, 768: { [ `0:${ DATE }` ]: { color: CLEAR } } };
	const sweep = { [ `0:${ DATE }` ]: { color: [ { width: 1040, value: GOLD }, { width: 900, value: CLEAR } ] } };
	return { reads: { widths, declared, sweep }, nodes };
}
const rest = ( s, extra = {} ) => restReads( { ...s, records, template: TEMPLATE, rootComponent: ROOT, flat: [ { ref: 'cr-ref-about-0' } ], refOf: ( n ) => n.ref, scope: 'about', entries: [], date: '2026-12-19', ...extra } );

test( 'the writer\'s records name the colours the year moves between, by the year\'s template key', () => {
	const looks = activeLooks( { records, ctx: { records, template: TEMPLATE } } );
	assert.deepEqual( [ ...looks.keys() ], [ `${ ROOT }/448` ] );
	assert.deepEqual( looks.get( `${ ROOT }/448` ), [ { prop: 'color', from: CLEAR, to: '#D8CA50' }, { prop: '-webkit-text-stroke-color', from: BLUE, to: '#D8CA50' } ] );
	assert.equal( computedColour( 'transparent' ), CLEAR );
	assert.equal( computedColour( '#0A7EA8' ), BLUE );
	assert.equal( computedColour( '#1a2b3c80' ), 'rgba(26, 43, 60, 0.502)' );
	assert.equal( computedColour( 'var(--x)' ), null );
} );

test( 'MUST FAIL: the year read in the writer\'s active colour is read at its resting colour, at every width, so the active look is the motion pass\'s setting alone', () => {
	const s = setup();
	const { lines, ledger } = rest( s );
	assert.deepEqual( [ 1440, 768, 375 ].map( ( w ) => s.reads.widths[ w ][ `0:${ DATE }` ].styles.color ), [ CLEAR, CLEAR, CLEAR ] );
	assert.deepEqual( [ 1440, 768, 375 ].map( ( w ) => s.reads.widths[ w ][ `0:${ DATE }` ].styles[ '-webkit-text-stroke-color' ] ), [ BLUE, BLUE, BLUE ] );
	assert.equal( s.reads.declared[ 1440 ][ `0:${ DATE }` ].color, CLEAR, 'the code-first read agrees' );
	assert.deepEqual( s.reads.sweep[ `0:${ DATE }` ].color.map( ( x ) => x.value ), [ CLEAR, CLEAR ], 'so does the width sweep that finds thresholds' );
	assert.equal( lines.length, 1 );
	assert.match( lines[ 0 ], /node 0 sgs\/timeline .*__date: .*color 1440/ );
	assert.deepEqual( ledger.map( ( e ) => [ e.node, e.path, e.property, e.widths, e.expected.value, e.state ] ), [
		[ 'cr-ref-about-0', DATE, 'color', [ 1440, 1920 ], CLEAR, '*' ],
		[ 'cr-ref-about-0', DATE, '-webkit-text-stroke-color', [ 1440, 1920 ], BLUE, '*' ],
	], 'the resting colour Fill writes where the draft reads the active one is named in the divergence ledger, at the widths it replaced' );
	assert.equal( validate( ledger ), true, 'the entries are well formed, with distinct ids' );
	assert.deepEqual( rest( setup(), { entries: ledger } ).ledger, [], 'an entry the ledger already holds is not added again' );
} );

test( 'negative controls: another element, a colour that is not the active one, a node with no pinned writer and a run with no template keep the reads', () => {
	const other = setup( { year: 'Root/450#0' } );
	assert.deepEqual( rest( other ), { lines: [], ledger: [] } );
	assert.equal( other.reads.widths[ 1440 ][ `0:${ DATE }` ].styles.color, GOLD, 'an element the writer does not colour' );
	const s = setup();
	assert.equal( s.reads.widths[ 1440 ][ `0:${ CARD }` ].styles.color, 'rgb(30, 42, 60)' );
	rest( s );
	assert.equal( s.reads.widths[ 1440 ][ `0:${ CARD }` ].styles.color, 'rgb(30, 42, 60)', 'the card holding the year is not the year' );
	assert.equal( s.reads.widths[ 1440 ][ '0:' ].styles.color, GOLD, 'only the target the writer paints is changed' );
	const custom = setup();
	custom.reads.widths[ 1440 ][ `0:${ DATE }` ].styles.color = 'rgb(1, 2, 3)';
	rest( custom );
	assert.equal( custom.reads.widths[ 1440 ][ `0:${ DATE }` ].styles.color, 'rgb(1, 2, 3)', 'a colour the writer does not paint is the draft\'s own' );
	const bare = setup();
	assert.deepEqual( restReads( { ...bare, records: records.filter( ( r ) => 'J-05' !== r.id ), template: TEMPLATE, rootComponent: ROOT } ), { lines: [], ledger: [] }, 'a colour write of a scroll writer that slides no track is no pinned timeline\'s active look' );
	assert.equal( bare.reads.widths[ 1440 ][ `0:${ DATE }` ].styles.color, GOLD );
	const noTemplate = setup();
	assert.deepEqual( restReads( { ...noTemplate, records, template: null, rootComponent: ROOT } ), { lines: [], ledger: [] } );
	assert.equal( noTemplate.reads.widths[ 1440 ][ `0:${ DATE }` ].styles.color, GOLD );
	const same = setup();
	const still = { ...YEAR, properties: [ { property: 'color', from: '#D8CA50', to: '#D8CA50' } ] };
	assert.deepEqual( restReads( { ...same, records: [ ...without( records, WRITERS ), still ], template: TEMPLATE, rootComponent: ROOT } ), { lines: [], ledger: [] }, 'a write that keeps the colour moves nothing' );
	const dashless = setup();
	const noDash = { ...YEAR, properties: [ { property: 'webkit-text-stroke-color', from: '#0A7EA8', to: '#D8CA50' } ] };
	rest( dashless, { records: [ ...without( records, WRITERS ), noDash ] } );
	assert.equal( dashless.reads.widths[ 1440 ][ `0:${ DATE }` ].styles[ '-webkit-text-stroke-color' ], BLUE, 'a record that spells the outline without the vendor dash names the same property' );
} );

test( 'MUST FAIL: the year\'s own colour (the one a state hold takes as its resting value) is the resting colour too, so the date colour hover row holds one value at every width', () => {
	const s = setup();
	Object.assign( s.reads.widths[ 1440 ][ `0:${ DATE }` ], { ownColour: GOLD } );
	Object.assign( s.reads.widths[ 768 ][ `0:${ DATE }` ], { ownColour: CLEAR } );
	const { ledger } = rest( s );
	assert.deepEqual( [ 1440, 768 ].map( ( w ) => s.reads.widths[ w ][ `0:${ DATE }` ].ownColour ), [ CLEAR, CLEAR ] );
	assert.deepEqual( ledger.map( ( e ) => [ e.property, e.state, e.expected.value ] ), [ [ 'color', '*', CLEAR ], [ '-webkit-text-stroke-color', '*', BLUE ] ], 'one entry for every state, the hover look included' );
	const other = setup();
	Object.assign( other.reads.widths[ 1440 ][ `0:${ CARD }` ], { ownColour: GOLD } );
	rest( other );
	assert.equal( other.reads.widths[ 1440 ][ `0:${ CARD }` ].ownColour, GOLD, 'an element the writer does not colour keeps its own colour' );
} );

test( 'Fill runs the pass on the draft reads before the width ladder judges them', () => {
	const fill = fs.readFileSync( new URL( '../fill.mjs', import.meta.url ), 'utf8' );
	assert.match( fill, /restReads\( \{ reads, nodes, flat, refOf, records: intakeParts\.records, template: templateOf\( facts \), rootComponent: intakeParts\.rootComponent, scope: o\.surface, entries: divergenceLedger\.entries\(\) \} \)/ );
	assert.match( fill, /divergenceLedger\.add\( restRead\.ledger \)/ );
	assert.ok( fill.indexOf( 'restReads( {' ) < fill.indexOf( 'const ladder = widthLadderWrites(' ), 'before the ladder' );
} );
