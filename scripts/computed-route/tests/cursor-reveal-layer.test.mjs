// R176: the layer and ring of a card's pointer-tracked image reveal are drawn by the card's cursor-field effect, so the skeleton must not keep them
// as in-flow blocks (IN-179: the range cards came out 320 to 405px against the draft's 140 to 160px), and the effect carries the ring's geometry,
// the hover radius and a named row for the layer's image (A10-C2). The recogniser's verdict decides (lib/motion-behaviours.mjs::peekOf: a pointer
// handler writing the pointer's position), never a class name.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { N, run, find } from './fixtures/skeleton-widgets/build.mjs';
import { recogniseBehaviour } from '../lib/motion-behaviours.mjs';
import { peekReveals } from '../lib/skeleton-peek-layer.mjs';
import { peekParts } from '../lib/motion-peek-parts.mjs';

const fixture = ( name ) => JSON.parse( fs.readFileSync( new URL( `./fixtures/peek-reveal/${ name }-records.json`, import.meta.url ), 'utf8' ) );
const PEEK = {
	id: 'J-50', name: 'peek reveal', mechanism: 'js-style-write', status: 'active',
	element: { dc: 'Root', template_tpl_id: null, nearest_tpl_id: '2', selector: "e.target.closest('[data-peek]')" },
	source: { file: 'Root.dc.html', function: 'peekMove', code: "c.style.setProperty('--mx', x + 'px'); c.style.setProperty('--my', y + 'px'); c.style.setProperty('--pr', '110px')" },
	trigger: { type: 'pointer-move', detail: 'document pointermove over a [data-peek] card' },
	properties: [ { property: '--mx', from: null, to: null }, { property: '--my', from: null, to: null }, { property: '--pr', from: null, to: '110px' } ],
	duration_ms: 0, delay_ms: 0, stagger: null, easing: null, iterations: 1, direction: null,
};
// card (tpl 2) > text div (3) > heading (4); layer span (5, absolute, inset 0, clip-path circle) > image (6); ring span (7: square, bordered, shadowed).
const ring = 'position:absolute;width:180px;height:180px;border:3px solid #fff;box-shadow:rgba(20,40,60,0.45) 0 12px 30px -8px;transform:scale(0);transition:transform .4s,left .4s,top .4s';
// What the fact record holds for the two pieces (the computed declarations, as the real record of the range card does).
const layerRecord = [ [ 'position', 'absolute' ], [ 'z-index', '0' ], [ 'clip-path', 'circle(0px at 50% 50%)' ] ];
const ringRecord = [ [ 'position', 'absolute' ], [ 'width', '180px' ], [ 'height', '180px' ], [ 'border-top-width', '3px' ], [ 'border-top-style', 'solid' ], [ 'border-top-color', 'rgb(255, 255, 255)' ], [ 'box-shadow', 'rgba(20, 40, 60, 0.45) 0px 12px 30px -8px' ], [ 'transition-property', 'transform, left, top' ], [ 'transition-duration', '0.4s, 0.4s, 0.4s' ] ];
const card = ( attrs = { 'data-peek': '' } ) => N( 'main', {}, [
	N( 'div', { attrs, style: 'position:relative;padding:24px;background:#fff', box: [ 400, 150 ] }, [
		N( 'div', { box: [ 300, 60 ] }, [ N( 'h3', { words: 'Herbs', box: [ 300, 30 ] } ) ] ),
		N( 'span', { attrs: { 'data-peek-layer': '' }, style: 'position:absolute;inset:0;clip-path:circle(0px at 50% 50%)', recordStyle: layerRecord, box: [ 400, 150 ] }, [ N( 'img', { attrs: { src: 'herbs.jpg', alt: '' }, style: 'width:100%;height:100%;object-fit:cover', box: [ 400, 150 ] } ) ] ),
		N( 'span', { style: ring, recordStyle: ringRecord, box: [ 180, 180 ] } ),
	] ),
] );
const names = ( r ) => find( r.skeleton, () => true ).map( ( n ) => `${ n.name }:${ n.draftRef?.tpl }` );
const where = ( r, tpl ) => find( r.skeleton, ( n ) => tpl === n.draftRef?.tpl );

test( 'the layer, its image and the ring of a recognised cursor reveal are not blocks of the skeleton, and the card and its text are', () => {
	const r = run( card(), 'class Component {}', { animations: { records: [ PEEK ] } } );
	assert.equal( where( r, 'Root/5#0' ).length, 0, `no node for the reveal layer Root/5#0, got ${ names( r ).join( ', ' ) }` );
	assert.equal( where( r, 'Root/6#0' ).length, 0, 'no node for the layer\'s image' );
	assert.equal( where( r, 'Root/7#0' ).length, 0, 'no node for the ring' );
	assert.ok( where( r, 'Root/2#0' ).length, 'the card stays a block' );
	assert.ok( find( r.skeleton, ( n ) => 'Herbs' === n.attributes?.content || /Herbs/.test( JSON.stringify( n.attributes ) ) ).length, 'the card\'s heading words are kept' );
	const rows = r.proposal.rows;
	const layer = rows.find( ( x ) => 'Root/5#0' === x.key );
	assert.equal( layer.action, 'absorbed' );
	assert.equal( layer.into, 'Root/2#0', 'absorbed into the card the reveal names' );
	assert.equal( layer.rule, 'cursorRevealLayer' );
	assert.equal( rows.find( ( x ) => 'Root/7#0' === x.key ).action, 'absorbed', 'the ring is absorbed too' );
} );

test( 'control: a card with the same pieces but no pointer handler keeps them (the handler decides, not the markup)', () => {
	const r = run( card(), 'class Component {}', { animations: { records: [] } } );
	assert.ok( where( r, 'Root/5#0' ).length + where( r, 'Root/7#0' ).length > 0, `the layer and ring stay blocks with no recognised reveal, got ${ names( r ).join( ', ' ) }` );
} );

test( 'control: a handler naming another hook leaves this card\'s pieces alone', () => {
	const other = { ...PEEK, element: { ...PEEK.element, selector: "e.target.closest('[data-other]')" }, trigger: { ...PEEK.trigger, detail: 'document pointermove over a [data-other] card' } };
	const r = run( card(), 'class Component {}', { animations: { records: [ other ] } } );
	assert.ok( where( r, 'Root/5#0' ).length > 0, 'the layer is kept: no card carries [data-other]' );
} );

test( 'control: a different effect (a magnet) naming the same hook does not make the layer a reveal piece', () => {
	const magnet = { ...PEEK, id: 'J-51', properties: [ { property: 'translate', from: '0 0', to: null, formula: '((x - 0.5) * 10)px ((y - 0.5) * 8)px, x,y = pointer position in element (0..1)' } ], source: { file: 'Root.dc.html', function: 'pull', code: 'el.style.translate = ...' } };
	const r = run( card(), 'class Component {}', { animations: { records: [ magnet ] } } );
	assert.ok( where( r, 'Root/5#0' ).length > 0, 'the layer is kept: no cursor reveal is recognised' );
} );

test( 'a client decision for the layer is kept: the rule does not absorb it', () => {
	const r = run( card(), 'class Component {}', { animations: { records: [ PEEK ] }, clientDecisions: { surfaces: { fixture: { 'Root/5#0': { block: 'sgs/container' } } } } } );
	const layer = r.proposal.rows.find( ( x ) => 'Root/5#0' === x.key );
	assert.notEqual( layer.rule, 'cursorRevealLayer', 'the rule does not override the client' );
	assert.ok( where( r, 'Root/5#0' ).length > 0, 'the client\'s block is built' );
} );

test( 'the effect carries the draft\'s ring size, width, colour, shadow and lag, the hover radius and a named row for the layer\'s image', () => {
	const f = fixture( 'indus' );
	const template = { elements: f.elements };
	const css = [ '[data-peek]:hover{--pr:90px;--pk:1}', '[data-peek-layer]{clip-path:circle(var(--pr,0px) at var(--mx,50%) var(--my,50%));transition:clip-path .4s cubic-bezier(.16,.84,.32,1);}' ];
	const b = recogniseBehaviour( f.records.find( ( r ) => 'J-43' === r.id ), { records: f.records, template, css } );
	assert.equal( b.kind, 'effect' );
	assert.deepEqual( b.effects[ 0 ].values, { field: 'image-reveal', radius: 0, radiusDuration: 400, radiusEasing: 'cubic-bezier(.16,.84,.32,1)', hoverRadius: 90, ring: true, ringSize: 180, ringWidth: 3, ringColour: '#ffffff', ringShadow: true, ringLag: 400 } );
	assert.equal( b.unread.length, 1 );
	assert.equal( b.unread[ 0 ].field, 'image' );
	assert.match( b.unread[ 0 ].reason, /peekImg/, 'the row names the draft\'s image slot' );
} );

test( 'with no hover rule and no template the effect keeps what it had (no ring, no hover radius, no image row)', () => {
	const f = fixture( 'indus' );
	const b = recogniseBehaviour( f.records.find( ( r ) => 'J-43' === r.id ), { records: f.records } );
	assert.deepEqual( b.effects[ 0 ].values, { field: 'image-reveal' } );
	assert.equal( b.unread, undefined );
} );

test( 'Indus range card (real trimmed template): the layer is 495 and the ring 497 under the card 481, with the image slot 496', () => {
	const f = fixture( 'indus' );
	const P = 'Indus Foods Website v2/';
	const parts = peekParts( { host: `${ P }481`, template: { elements: f.elements } } );
	assert.equal( parts.layer, `${ P }495` );
	assert.equal( parts.ring, `${ P }497` );
	assert.equal( parts.image.key, `${ P }496` );
	assert.equal( parts.image.id, '{{ c.peekImg }}' );
	assert.equal( peekParts( { host: `${ P }485`, template: { elements: f.elements } } ), null, 'the card\'s text column holds no reveal layer' );
	const found = peekReveals( { records: f.records, factRecord: { elements: Object.fromEntries( Object.entries( f.elements ).map( ( [ k, t ] ) => [ k, { template: t } ] ) ) } } );
	assert.deepEqual( [ ...found.keys() ].sort(), [ `${ P }495`, `${ P }497` ] );
	assert.equal( found.get( `${ P }495` ).host, `${ P }481` );
} );

test( 'controls: Mama\'s and Eye Care\'s real motion records and data-hook elements hold no cursor reveal, so nothing is absorbed', () => {
	for ( const client of [ 'mamas', 'eye-care' ] ) {
		const f = fixture( client );
		const found = peekReveals( { records: f.records, factRecord: { elements: Object.fromEntries( Object.entries( f.elements ).map( ( [ k, t ] ) => [ k, { template: t } ] ) ) } } );
		assert.equal( found.size, 0, `${ client } has no reveal pieces` );
		assert.ok( f.records.length > 0 && Object.keys( f.elements ).length > 0, `${ client } fixture holds real records and hook elements` );
	}
} );
