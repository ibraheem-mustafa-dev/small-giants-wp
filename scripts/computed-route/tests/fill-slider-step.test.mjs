// The draft's arrow press becomes the slider's cards per press (lib/fill-slider-step.mjs): real pages served locally, pressed in
// a headless browser.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { sliderStepWrites, stepOf } from '../lib/fill-slider-step.mjs';

// A rail of six cards with a previous and a next button. `handler` is the script a press runs, given `way` (-1 or 1).
const page = ( handler ) => `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
<style>.rail{display:flex;gap:16px;overflow-x:auto;width:300px}@media(min-width:600px){.rail{width:700px}}
.card{flex:0 0 270px;height:80px}@media(min-width:600px){.card{flex-basis:340px}}</style>
<button id="prev">Previous</button><button id="next">Next</button>
<div class="rail"><div class="card"></div><div class="card"></div><div class="card"></div><div class="card"></div><div class="card"></div><div class="card"></div></div>
<script>const rail=document.querySelector('.rail');const press=(way)=>{${ handler }};
document.getElementById('prev').onclick=()=>press(-1);document.getElementById('next').onclick=()=>press(1);</script>`;

const PAGES = {
	'/two': page( "rail.scrollBy({left:way*(innerWidth<600?286:712),behavior:'smooth'})" ),
	'/one': page( "rail.scrollBy({left:way*(innerWidth<600?286:356)})" ),
	// Sets the position itself, and Previous at the start goes round to the far end.
	'/wrap': page( 'if(way<0&&rail.scrollLeft===0){rail.scrollTo({left:rail.scrollWidth})}else{rail.scrollLeft+=way*3*(innerWidth<600?286:356)}' ),
	'/transform': page( "rail.style.transform='translateX('+(-712*way)+'px)'" ),
};

let server;
let origin;
before( async () => {
	server = http.createServer( ( req, res ) => res.writeHead( 200, { 'content-type': 'text/html' } ).end( PAGES[ req.url ] || '' ) );
	await new Promise( ( done ) => server.listen( 0, '127.0.0.1', done ) );
	origin = `http://127.0.0.1:${ server.address().port }`;
} );
after( () => server.close() );

const BLOCK = 'sgs/google-reviews';
const slider = ( attributes = {} ) => {
	const node = { attributes };
	const rec = { index: 0, name: BLOCK, targets: [ { slot: '', finder: '.rail' }, { slot: '.sgs-google-reviews__arrow:nth-of-type(1)', finder: '#prev' }, { slot: '.sgs-google-reviews__arrow:nth-of-type(2)', finder: '#next' } ] };
	return { node, args: { nodes: [ rec ], flat: [ node ], refOf: () => 'r1', declares: () => true, arrowRowOf: () => ( { parts: [ 'arrow' ] } ) } };
};
const fill = async ( path, attributes, extra = {} ) => {
	const s = slider( attributes );
	const out = await sliderStepWrites( { ...s.args, ...extra, read: { url: origin + path } } );
	return { node: s.node, out };
};

test( 'a press that moves two cards on a wide screen and one on a phone is saved per device', async () => {
	const { node, out } = await fill( '/two' );
	assert.deepEqual( node.attributes.arrowStep, { desktop: 2, tablet: 2, mobile: 1 } );
	assert.equal( out.writes.length, 1 );
	assert.equal( out.writes[ 0 ].attr, 'arrowStep' );
} );

test( 'a press that moves one card writes nothing', async () => {
	const { node, out } = await fill( '/one' );
	assert.equal( node.attributes.arrowStep, undefined );
	assert.deepEqual( out.writes, [] );
} );

test( 'a draft that sets the position itself and goes round at the start reads the one move forward', async () => {
	const { node } = await fill( '/wrap' );
	assert.deepEqual( node.attributes.arrowStep, { desktop: 3, tablet: 3, mobile: 3 } );
} );

test( 'a slider paged without scrolling is left alone', async () => {
	const { node, out } = await fill( '/transform' );
	assert.equal( node.attributes.arrowStep, undefined );
	assert.deepEqual( out.writes, [] );
} );

test( 'a saved step, and a block with no such setting, are not pressed', async () => {
	const never = async () => assert.fail( 'the draft was pressed' );
	assert.deepEqual( ( await fill( '/two', { arrowStep: { desktop: 1 } }, { press: never } ) ).out.writes, [] );
	assert.deepEqual( ( await fill( '/two', {}, { press: never, declares: () => false } ) ).out.writes, [] );
} );

test( 'the step is the shortest move in cards, at most six', () => {
	assert.equal( stepOf( [ { distance: -2000, pitch: 356 }, { distance: 712, pitch: 356 } ] ), 2 );
	assert.equal( stepOf( [ { distance: 0, pitch: 356 }, { distance: 9999, pitch: 100 } ] ), 6 );
	assert.equal( stepOf( [ { distance: 712, pitch: 0 } ] ), null );
	assert.equal( stepOf( [] ), null );
} );
