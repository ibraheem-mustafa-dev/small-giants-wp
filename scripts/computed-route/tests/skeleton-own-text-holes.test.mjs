// An element whose own words are several text parts, one of them holding a hole the draft's code fills, is resolved by its literal words as
// anchors: Mama's Baking pill `Baking on <b>{{ bakeDate }}</b> · with you from {{ arrive }}` keeps the date in <strong> (MM-147). The element's
// rendered own words are the literal parts and the hole's value run together; the anchors say which words each part took.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { N, run, find } from './fixtures/skeleton-widgets/build.mjs';
import { alignOwnWords } from '../lib/skeleton-text-anchors.mjs';
import { runWidgets, nodes } from './skeleton-offline-run.mjs';

// Mama's real Baking pill: the committed inventory slice holds the element's rendered own words and its bold child's words.
const REAL = JSON.parse( fs.readFileSync( path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'fixtures', 'template-piece-order', 'mamas-confirmation-inventory.json' ), 'utf8' ) ).elements;
const REAL_OWN = REAL.find( ( e ) => 'Root/18#0' === e.key ).words;
const REAL_DATE = REAL.find( ( e ) => 'Root/19#0' === e.key ).words;
const LOGIC = `class Component { renderVals() { return { bakeDate: 'Mon 14 Dec', arrive: 'Wed 16 Dec', note: 'two days', day: 'Friday' }; } }`;
const textsOf = ( root, own, all ) => nodes( runWidgets( root, LOGIC, { mutate: ( inv ) => {
	const e = inv.elements.find( ( x ) => 'span' === x.tag );
	e.words = own;
	e.allText = all;
} } ).skeleton ).filter( ( n ) => 'sgs/text' === n.name ).map( ( n ) => n.attributes?.text );
const wrap = ( span ) => N( 'section', {}, [ N( 'div', {}, [ span ] ) ] );

test( 'the Baking pill keeps the date bold: the literal words anchor the hole in the second text part', () => {
	const pill = N( 'span', { text: 'arrive', parts: [ 'Baking on ', 0, ' · with you from {{ arrive }}' ] }, [ N( 'b', { words: REAL_DATE, text: 'bakeDate' } ) ] );
	assert.equal( REAL_OWN, 'Baking on · with you from Wed 25 Nov', 'fixture: the real own words are the literal anchors and the hole\'s value' );
	const texts = textsOf( wrap( pill ), REAL_OWN, `Baking on ${ REAL_DATE } · with you from Wed 25 Nov` );
	assert.deepEqual( texts.map( ( t ) => t?.replace( /<(\/?)b>/g, '<$1strong>' ) ), [ `Baking on <strong>${ REAL_DATE }</strong> · with you from Wed 25 Nov` ] );
} );

test( 'other copy: a hole in the first text part and a second hole after the child', () => {
	const span = N( 'span', { text: 'day', parts: [ '{{ day }} delivery of ', 0, ' arrives {{ arrive }}' ] }, [ N( 'b', { words: 'your box', text: 'note' } ) ] );
	const texts = textsOf( wrap( span ), 'Friday delivery of arrives Wed 16 Dec', 'Friday delivery of your box arrives Wed 16 Dec' );
	assert.deepEqual( texts.map( ( t ) => t?.replace( /<(\/?)b>/g, '<$1strong>' ) ), [ 'Friday delivery of <strong>your box</strong> arrives Wed 16 Dec' ] );
} );

test( 'control: a single text part with a hole still takes the element\'s rendered words, its child kept', () => {
	const span = N( 'span', { text: 'arrive', parts: [ 'Baking on ', 0 ] }, [ N( 'b', { words: 'Mon 14 Dec', text: 'bakeDate' } ) ] );
	const texts = textsOf( wrap( span ), 'Baking on', 'Baking on Mon 14 Dec' );
	assert.deepEqual( texts.map( ( t ) => t?.replace( /<(\/?)b>/g, '<$1strong>' ) ), [ 'Baking on <strong>Mon 14 Dec</strong>' ] );
} );

test( 'control: words that do not follow the literal anchors fall back to the flat words, as before', () => {
	const pill = N( 'span', { text: 'arrive', parts: [ 'Baking on ', 0, ' · with you from {{ arrive }}' ] }, [ N( 'b', { words: 'Mon 14 Dec', text: 'bakeDate' } ) ] );
	const texts = textsOf( wrap( pill ), 'Something else entirely', 'Something else entirely' );
	assert.equal( texts.length, 1 );
	assert.doesNotMatch( texts[ 0 ], /<(strong|b)>/ );
} );

test( 'words with a hole on both sides of a pill are two texts in the draft\'s order, each hole\'s words from its own part', () => {
	const PILL = { style: 'padding:2px 8px;background:#f9cf6e', recordStyle: [ [ 'padding', '2px 8px' ], [ 'background', '#f9cf6e' ] ] };
	const p = N( 'p', { words: 'Hello Sam, back Friday', text: 'name', parts: [ 'Hello {{ name }}, ', 0, ' back {{ day }}' ] }, [ N( 'span', { words: '3', ...PILL } ) ] );
	const r = run( wrap( p ), LOGIC );
	const box = find( r.skeleton, ( n ) => 'Root/3#0' === n.draftRef?.tpl )?.[ 0 ];
	assert.deepEqual( box?.innerBlocks.map( ( k ) => k.attributes.text ), [ 'Hello Sam,', '3', 'back Friday' ] );
} );

test( 'alignOwnWords: anchors in order, holes lazy, spacing kept, nothing guessed', () => {
	assert.deepEqual( alignOwnWords( [ 'Baking on ', ' · with you from {{ arrive }}' ], 'Baking on · with you from Wed 16 Dec' ), [ 'Baking on ', ' · with you from Wed 16 Dec' ] );
	assert.deepEqual( alignOwnWords( [ '{{ a }} and ', '{{ b }} done' ], 'one and two done' ), [ 'one and ', 'two done' ] );
	assert.deepEqual( alignOwnWords( [ 'Hello {{ name }},', ' welcome' ], 'Hello Sam, welcome' ), [ 'Hello Sam,', ' welcome' ] );
	// A hole is lazy: it takes the fewest words that let the next anchor match.
	assert.deepEqual( alignOwnWords( [ '{{ a }} and ', '{{ b }}' ], 'tea and cake and jam' ), [ 'tea and ', 'cake and jam' ] );
	assert.equal( alignOwnWords( [ 'Baking on ', ' with {{ x }}' ], 'Roasting on with Ann' ), null );
	assert.equal( alignOwnWords( [ 'A ', '{{ x }} B' ], 'A one two' ), null );
} );
