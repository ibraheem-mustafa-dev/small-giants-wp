// A loop's copies are one element of the draft (lib/skeleton-part-pairing.mjs::pairAbsorbed): a later card is paired as the first card
// is, so the words one card happens to hold never read the whole loop at another part. The shapes are a block of cards and a draft
// loop cut down to what decides.
// Run: node tools/run-tests.mjs tests/skeleton-loop-copies.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pairAbsorbed } from '../lib/skeleton-part-pairing.mjs';

const at = ( tag ) => ( { 1440: { _tag: tag, _position: 'static', width: 'auto', display: 'block', 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-width': '0px' } } );
const el = ( key, tag, kids = [], words = '' ) => ( { key: `Root/${ key }`, tag, kids, words, attrs: {}, visible: { 1440: true }, position: { 1440: 'static' }, box: { 1440: { w: 100, h: 40 } } } );
const all = ( e ) => e.kids.flatMap( ( k ) => [ k, ...all( k ) ] );
const CARD = ( k, p ) => `.card:nth-of-type(${ k }) > .${ p }`;
const PARTS = [ 'area', 'when', 'mood' ];
const WORDS = { area: 'Leeds', when: '12', mood: 'Calm' };
const calibration = {
	text: {}, parts: Object.fromEntries( [ 1, 2 ].flatMap( ( k ) => PARTS.map( ( p ) => [ CARD( k, p ), { words: WORDS[ p ] } ] ) ) ),
	elements: { '': at( 'div' ), ...Object.fromEntries( [ 1, 2 ].flatMap( ( k ) => [ [ `.card:nth-of-type(${ k })`, at( 'div' ) ], ...PARTS.map( ( p ) => [ CARD( k, p ), at( 'span' ) ] ) ] ) ) },
	settings: Object.fromEntries( PARTS.map( ( p ) => [ p, { slot: CARD( 1, p ), slots: [ CARD( 1, p ), CARD( 2, p ) ], property: 'color' } ] ) ),
};
// Each card prints one line; `lines` are the cards' words.
const run = ( lines, tpls = lines.map( ( _, i ) => `3#${ i }` ), { look = calibration, more = () => [], inside = () => [] } = {} ) => {
	const host = el( '1#0', 'div', [ el( '9#0', 'div', lines.map( ( w, i ) => el( `2#${ i }`, 'div', [ el( tpls[ i ], 'span', inside( i ), w ), el( `4#${ i }`, 'img' ), ...more( i ) ] ) ) ), el( '8#0', 'img' ) ] );
	return pairAbsorbed( { host, absorbed: all( host ).filter( ( e ) => 'span' === e.tag ).map( ( element ) => ( { element, looks: null } ) ), kids: ( e ) => e.kids, calibration: look, finder: ( e ) => ( { tpl: e.key } ) } );
};
const pair = ( ...a ) => Object.fromEntries( Object.entries( run( ...a ).slots ).map( ( [ p, f ] ) => [ p.replaceAll( ':nth-of-type', '' ), f.tpl ] ) );

test( 'MUST FAIL: a later card whose words are another part\'s is still the part the first card is', () => {
	assert.deepEqual( pair( [ 'Leeds', 'Calm' ] ), { '.card(1) > .area': 'Root/3#0', '.card(2) > .area': 'Root/3#1' } );
} );

test( 'negative controls: elements the draft wrote apart are each their own part, and a first card that says nothing decides nothing', () => {
	assert.equal( pair( [ 'Leeds', 'Calm' ], [ '3#0', '5#0' ] )[ '.card(2) > .mood' ], 'Root/5#0', 'two templates' );
	assert.equal( pair( [ 'Other words', 'Calm' ] )[ '.card(2) > .mood' ], 'Root/3#1', 'the first card fits several parts, so the card that names one decides' );
} );

test( 'MUST FAIL: a line only a later card holds never unsettles the part the first card is', () => {
	const made = run( [ 'Leeds', 'Leeds' ], undefined, { more: ( i ) => ( i ? [ el( '5#0', 'span', [], 'Leeds' ) ] : [] ) } );
	assert.deepEqual( made.paired.map( ( p ) => p.key ), [ 'Root/3#0', 'Root/3#1' ] );
	assert.deepEqual( made.ambiguous.map( ( p ) => p.key ), [ 'Root/5#0' ], 'the stray line is the one left unpaired' );
} );

test( 'negative control: a later copy that part does not fit (a picture where the first holds words) is not that part', () => {
	assert.equal( pair( [ 'Leeds', '' ], undefined, { inside: ( i ) => ( i ? [ el( '6#0', 'img' ) ] : [] ) } )[ '.card(2) > .area' ], undefined );
} );

test( 'MUST FAIL: where cards differ in kind, a later card follows the first of its own kind', () => {
	const panel = ( k ) => ( { [ `.card:nth-of-type(${ k }) > .more` ]: at( 'details' ) } );
	const third = Object.fromEntries( [ 'div', ...PARTS ].map( ( p ) => ( 'div' === p ? [ '.card:nth-of-type(3)', at( 'div' ) ] : [ CARD( 3, p ), at( 'span' ) ] ) ) );
	const look = { ...calibration, elements: { ...calibration.elements, ...third, ...panel( 2 ), ...panel( 3 ) }, settings: Object.fromEntries( PARTS.map( ( p ) => [ p, { slot: CARD( 1, p ), slots: [ 1, 2, 3 ].map( ( k ) => CARD( k, p ) ), property: 'color' } ] ) ) };
	const got = pair( [ 'Other words', 'Leeds', 'Calm' ], undefined, { look, more: ( i ) => ( i ? [ el( `7#${ i }`, 'details' ) ] : [] ) } );
	assert.deepEqual( [ got[ '.card(2) > .area' ], got[ '.card(3) > .area' ], got[ '.card(3) > .mood' ] ], [ 'Root/3#1', 'Root/3#2', undefined ] );
} );
