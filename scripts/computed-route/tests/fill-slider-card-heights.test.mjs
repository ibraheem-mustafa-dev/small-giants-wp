// A draft slider that shows one card at a time, whose cards differ in height, against a slider block that stretches them all.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { ownRanges, pressCards, readWidthsFor, sliderCardHeightWrites, unequalRanges } from '../lib/fill-slider-card-heights.mjs';

const FX = JSON.parse( fs.readFileSync( new URL( './fixtures/slider-card-heights/current-slide.json', import.meta.url ), 'utf8' ) );
const RULE = '& .sgs-testimonial-slider__slide > .sgs-testimonial { flex-grow: 0; }';

// Runs the writer on the recorded skeleton with `seen` as what pressing the draft returned.
async function write( seen, { thresholds = FX.thresholds, skeleton = FX.skeleton, declares = () => true } = {} ) {
	const nodes = skeletonNodes( [ skeleton ] );
	const flat = nodes.map( ( n ) => ( { name: n.name, attributes: {} } ) );
	const asked = [];
	const res = await sliderCardHeightWrites( {
		nodes, flat, refOf: ( n ) => n.name, declares, thresholds, read: { url: 'http://draft/' },
		press: async ( read, args ) => {
			asked.push( args );
			return seen;
		},
	} );
	return { ...res, asked, css: res.writes.find( ( w ) => 'sgsCustomCss' === w.attr )?.after ?? null, flat };
}

test( 'the recorded draft: the rule is written for the two ranges whose cards differ, and no others', async () => {
	const { css, asked, flat } = await write( FX.pressed );
	assert.equal( css, `@media (max-width: 767px) { ${ RULE } } @media (min-width: 1024px) and (max-width: 1199px) { ${ RULE } }` );
	assert.equal( asked[ 0 ].arrows.length, 2 );
	assert.ok( asked[ 0 ].card, 'the one card the slide block stands for is the card read' );
	assert.equal( flat[ 0 ].attributes.sgsCustomCss, css );
} );

test( 'cards of one height at every width: nothing is written', async () => {
	const { writes } = await write( FX.equal );
	assert.deepEqual( writes, [] );
} );

test( 'a slider whose slides are each their own block (a track) is not pressed', async () => {
	const skeleton = structuredClone( FX.skeleton );
	const kids = skeleton.innerBlocks ?? skeleton.children;
	delete kids[ 0 ].itemTemplate;
	const { writes, asked } = await write( FX.pressed, { skeleton } );
	assert.deepEqual( [ writes, asked ], [ [], [] ] );
} );

test( 'a block with no Custom CSS setting is left alone', async () => {
	const { writes, asked } = await write( FX.pressed, { declares: () => false } );
	assert.deepEqual( [ writes, asked ], [ [], [] ] );
} );

// Invented: another draft's thresholds (600, 900) and seven reviews.
test( 'invented: differences only between 600 and 899 take the rule for that range alone', async () => {
	const level = [ 200, 200, 200, 200, 200, 200, 200 ];
	const { css, asked } = await write( { 375: level, 599: level, 600: [ 200, 200, 244, 200, 200, 200, 200 ], 900: level, 1440: level }, { thresholds: [ 900, 600 ] } );
	assert.equal( css, `@media (min-width: 600px) and (max-width: 899px) { ${ RULE } }` );
	assert.deepEqual( asked[ 0 ].widths, [ 375, 599, 600, 768, 899, 900, 1440 ] );
} );

test( 'invented: cards that differ at every width take the rule with no width condition; one pixel is not a difference', async () => {
	assert.equal( ( await write( { 375: [ 100, 140 ], 768: [ 100, 130 ] }, { thresholds: [] } ) ).css, RULE );
	assert.deepEqual( unequalRanges( { 375: [ 100, 101 ] }, ownRanges( [ 768 ] ) ), [] );
	assert.deepEqual( readWidthsFor( ownRanges( [ 320, 2000 ] ) ), [ 375, 768, 1440 ] );
} );

// The in-page press on an invented five-card slider that starts at its third card and loops.
test( 'pressing collects each card once and stops when the words repeat', async () => {
	const heights = [ 120, 180, 120, 150, 120 ];
	let at = 2;
	globalThis.cardStub = { card: () => ( { textContent: `review ${ at }`, offsetHeight: heights[ at ] } ), next: () => ( { click: () => ( at = ( at + 1 ) % heights.length ) } ) };
	const seen = await pressCards( { arrows: [ 'next' ], card: 'card', resolveSrc: '( key ) => globalThis.cardStub[ key ]()', most: 30 } );
	assert.deepEqual( seen, [ 120, 150, 120, 120, 180 ] );
	delete globalThis.cardStub;
} );
