// R073: a picture the draft lays out of flow over its tile (a span that fills the tile and paints the image as its background)
// is the block's painted frame box (a painted box part at the tile's level) where no part drawn out of flow is a
// picture (lib/skeleton-part-pairing.mjs::pairAbsorbed, `frames`). The whole-page proof is tests/fix-R073.test.mjs (Eye Care
// Home's tiles and the card grid's record); these pin the rule on a small block, with the cases it must leave alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pairAbsorbed } from '../lib/skeleton-part-pairing.mjs';

const at = ( tag, extra = {} ) => ( { 1440: { _tag: tag, _position: 'static', display: 'block', 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-width': '0px', ...extra } } );
const PAINT = { 'background-color': 'rgb(10, 20, 30)' };
const el = ( key, tag, kids = [], extra = {} ) => ( { key, tag, kids, visible: { 1440: true }, box: { 1440: { w: 100, h: 60 } }, position: { 1440: extra.position ?? 'static' }, words: extra.words ?? '', attrs: extra.attrs ?? {} } );
const kids = ( e ) => e.kids;
const finder = ( e ) => ( { tpl: e.key } );
const SPAN = { style: 'background-image:url(a.jpg);position:absolute;inset:0' };
const cal = ( elements ) => ( { elements: { '': at( 'div' ), ...elements }, settings: Object.fromEntries( Object.keys( elements ).filter( ( k ) => ! k.includes( ' > ' ) ).map( ( k ) => [ `bg${ k }`, { slot: k, property: 'background-color' } ] ) ), text: {} } );
const pair = ( calibration, span ) => pairAbsorbed( { host: el( 'Root/1#0', 'div', [ span ] ), absorbed: [ { element: span, looks: [ 'background' ] } ], kids, calibration, finder } );
// The block draws its picture in flow inside a painted frame, and has another painted box and an unpainted holder round a picture.
const FRAMED = cal( { '.badge': at( 'div', PAINT ), '.holder': at( 'div' ), '.holder > .pic2': at( 'img' ), '.frame': at( 'div', PAINT ), '.frame > .pic': at( 'img' ) } );

test( 'R073: an out-of-flow picture span is the painted frame that holds the block\'s picture, not another painted box or an unpainted holder', () => {
	const made = pair( FRAMED, el( 'Root/2#0', 'span', [], { attrs: SPAN, position: 'absolute' } ) );
	assert.deepEqual( made.ambiguous, [] );
	assert.deepEqual( made.paired.map( ( p ) => p.part ), [ '.frame' ] );
	assert.deepEqual( made.slots[ '.frame' ], { tpl: 'Root/2#0' } );
} );

test( 'R073 negative controls: a picture in flow takes the picture part, and a block with no frame round a picture leaves the span unpaired', () => {
	const flowed = pair( FRAMED, el( 'Root/2#0', 'span', [], { attrs: SPAN } ) );
	assert.ok( ! flowed.paired.some( ( p ) => '.frame' === p.part ), 'a picture drawn in flow is not read as the frame' );
	const bare = pair( cal( { '.badge': at( 'div', PAINT ), '.holder': at( 'div' ), '.holder > .pic2': at( 'img' ) } ), el( 'Root/2#0', 'span', [], { attrs: SPAN, position: 'absolute' } ) );
	assert.deepEqual( bare.paired.map( ( p ) => p.part ), [] );
} );

// The frame holds the block's picture: a painted box that holds none (a text card, a link wrapper, an svg wrapper) is not the frame of
// a picture, however alike their paint, so the out-of-flow span stays unpaired there.
const out = () => el( 'Root/2#0', 'span', [], { attrs: SPAN, position: 'absolute' } );
const NOT_FRAMES = {
	'a painted text card': cal( { '.card': at( 'div', PAINT ), '.card > .t': at( 'p' ) } ),
	'a painted link wrapper': cal( { '.cta': at( 'div', PAINT ), '.cta > .l': at( 'a' ) } ),
	'a painted svg wrapper': cal( { '.ico': at( 'div', PAINT ), '.ico > .s': at( 'svg' ) } ),
};
for ( const [ name, calibration ] of Object.entries( NOT_FRAMES ) ) {
	test( `R073 negative control: ${ name } that holds no picture is not the span's frame`, () => {
		const made = pair( calibration, out() );
		assert.deepEqual( made.paired.map( ( p ) => p.part ), [] );
		assert.deepEqual( made.slots, {} );
	} );
}
