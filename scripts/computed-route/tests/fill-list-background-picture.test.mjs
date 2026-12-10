// A loop tile whose picture is a CSS background (`background-image:url({{ s.img }})` on a span) has a picture field like one whose
// picture is an <img>: the template hole inside the declaration's url( ) is marked (lib/read-template.mjs::holesOf `url`) and
// lib/fill-list-items.mjs::holeField reads it as the item's image field, so Fill writes the draft's pictures into the block's items
// (before this the tiles' words were written and no picture, and the card grid drew its no-photo fallback where the draft shows photographs).
// Pure functions only. Mutation list: tests/fill-list-background-picture.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { holesOf } from '../lib/read-template.mjs';
import { holeField } from '../lib/fill-list-items.mjs';
import { itemAttrs, withPictures } from '../lib/fill-list-content.mjs';

const holes = ( style, name = 'style' ) => holesOf( { texts: [] }, [ [ name, style ] ] );

test( 'MUST FAIL: a hole inside a style declaration\'s url( ) is marked as a picture address, and no other hole is', () => {
	const [ h ] = holes( 'position:absolute;background-image:url({{ s.img }});background-size:cover' );
	assert.deepEqual( [ h.where, h.path, h.whole, h.url ], [ 'style:background-image', 's.img', false, true ] );
	assert.equal( holes( 'background:url("{{ s.img }}") center/cover' )[ 0 ].url, true, 'a quoted address, in the shorthand' );
	assert.equal( holes( "background:url('{{ s.img }}')" )[ 0 ].url, true );
	// Negative controls: a colour hole, a gradient stop, a hole beside a url( ) and a text hole carry no url mark.
	assert.equal( holes( 'background:{{ s.bg }}' )[ 0 ].url, undefined );
	assert.equal( holes( 'background:linear-gradient(135deg,{{ s.a }},#fff)' )[ 0 ].url, undefined );
	assert.equal( holes( 'background:url(a.png) {{ s.pos }}' )[ 0 ].url, undefined );
	assert.equal( holesOf( { texts: [ '{{ s.title }}' ] }, [] )[ 0 ].url, undefined );
	assert.equal( Object.hasOwn( holes( 'color:{{ s.fg }}' )[ 0 ], 'url' ), false, 'the key is absent unless true, so no existing record changes' );
} );

test( 'MUST FAIL: a background picture hole is the item\'s image field, on any tag; a colour or a gradient hole is not', () => {
	const bg = { where: 'style:background-image', path: 's.img', whole: false, url: true };
	assert.deepEqual( holeField( bg, 'span' ), { head: 's', name: 'img', image: true, text: false, attr: null, background: true } );
	assert.equal( holeField( { ...bg, where: 'style:background' }, 'div' ).image, true );
	// Negative controls: the same hole without the url mark (a gradient stop), another property, a path with no head and a whole colour hole.
	assert.equal( holeField( { ...bg, url: undefined }, 'span' ), null );
	assert.equal( holeField( { ...bg, where: 'style:color' }, 'span' ), null );
	assert.equal( holeField( { ...bg, path: 'img' }, 'span' ), null );
	assert.equal( holeField( { where: 'style:background', path: 's.bg', whole: true }, 'span' ), null );
	assert.equal( holeField( { where: 'attr:src', path: 's.img' }, 'img' ).image, true, 'an <img> keeps its own reading' );
	assert.equal( Object.hasOwn( holeField( { where: 'attr:src', path: 's.img' }, 'img' ), 'background' ), false, 'an <img> field is no background field' );
} );

// The list the loop reader gives for a grid whose tiles draw their picture as a background where the draft's condition allows: the
// tiles without a picture have no value for the field, the ones with one hold it unread (null).
const FIELD = { name: 'img', image: true, text: false, background: true };
const tiles = ( ...held ) => ( { fields: [ { name: 'name', image: false, text: true }, FIELD ], items: held.map( ( h, i ) => ( { name: `T${ i }`, ...( h ? { img: null } : {} ) } ) ) } );
const A = 'https://img.test/a.jpg';
const B = 'https://img.test/b.jpg';
const C = 'https://img.test/c.jpg';

test( 'MUST FAIL: each tile that draws a background picture takes its own, in document order, and a tile without one takes none', () => {
	const out = withPictures( tiles( false, true, true, true, false ), null, {}, [ A, B, C ] );
	assert.deepEqual( out.items.map( ( it ) => it.img ), [ undefined, A, B, C, undefined ] );
} );

test( 'negative control: a count that differs, no backgrounds read, or tiles that all hold the picture leave the list as it is', () => {
	const list = tiles( false, true, true );
	assert.deepEqual( withPictures( list, null, {}, [ A ] ), list, 'one picture for two tiles' );
	assert.deepEqual( withPictures( list, null, {}, [ A, B, C ] ), list, 'three pictures for two tiles' );
	assert.deepEqual( withPictures( list, null, {}, null ), list );
	assert.deepEqual( withPictures( tiles( false, false ), null, {}, [ A ] ), tiles( false, false ), 'no tile draws the element' );
	// An <img> field keeps its own reading: the document-order <img> list, one per item.
	const img = { fields: [ { name: 'img', image: true, text: false } ], items: [ { img: null }, { img: null } ] };
	assert.deepEqual( withPictures( img, [ A, B ], {}, [ C, C ] ).items.map( ( it ) => it.img ), [ A, B ] );
} );

test( 'MUST FAIL: a tile the draft draws without the picture hands nothing over, and one that draws it with no uploaded file is still handed over', () => {
	const keys = [ { key: 'source', role: 'image-object', type: 'object' } ];
	const map = { img: 'source' };
	const absent = itemAttrs( { name: 'Pilot' }, { map, keys, media: {}, label: 'draft item 1' } );
	assert.deepEqual( absent.rows, [] );
	const held = itemAttrs( { name: 'Wayfarer', img: A }, { map, keys, media: {}, label: 'draft item 2' } );
	assert.equal( held.rows.length, 1 );
	assert.equal( held.rows[ 0 ].picture, true );
} );
