// A loop tile whose picture is a CSS background (`background-image:url({{ s.img }})` on a span) has a picture field like one whose
// picture is an <img>: the template hole inside the declaration's url( ) is marked (lib/read-template.mjs::holesOf `url`) and
// lib/fill-list-items.mjs::holeField reads it as the item's image field, so Fill writes the draft's pictures into the block's items
// (before this the tiles' words were written and no picture, and the card grid drew its no-photo fallback where the draft shows photographs).
// Pure functions only. Mutation list: tests/fill-list-background-picture.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { holesOf } from '../lib/read-template.mjs';
import { holeField } from '../lib/fill-list-items.mjs';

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
	assert.deepEqual( holeField( bg, 'span' ), { head: 's', name: 'img', image: true, text: false, attr: null } );
	assert.equal( holeField( { ...bg, where: 'style:background' }, 'div' ).image, true );
	// Negative controls: the same hole without the url mark (a gradient stop), another property, a path with no head and a whole colour hole.
	assert.equal( holeField( { ...bg, url: undefined }, 'span' ), null );
	assert.equal( holeField( { ...bg, where: 'style:color' }, 'span' ), null );
	assert.equal( holeField( { ...bg, path: 'img' }, 'span' ), null );
	assert.equal( holeField( { where: 'style:background', path: 's.bg', whole: true }, 'span' ), null );
	assert.equal( holeField( { where: 'attr:src', path: 's.img' }, 'img' ).image, true, 'an <img> keeps its own reading' );
} );
