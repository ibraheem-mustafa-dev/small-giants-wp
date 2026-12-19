// A drawing the block's icon setting holds is never written again as the block's picture (lib/media/held-icon.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { drawingOf, elementsInside, withoutHeldIcons, withoutPartDrawings } from '../lib/media/held-icon.mjs';

const BAG = '<svg xmlns="http://www.w3.org/2000/svg" data-dc-tpl="46" width="18" height="18" viewBox="0 0 24 24"><path data-dc-tpl="47" d="M5 8h14l-1 12H6z"/><path data-dc-tpl="48" d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>';
const HELD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke="currentColor"><path d="M5 8h14l-1 12H6z" fill="none" stroke-width="1.6px"></path><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none"></path></svg>';
const CIRCLE = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg>';

test( 'MUST FAIL: the trigger\'s glyph, held by the icon setting, is not the block\'s picture', () => {
	assert.deepEqual( withoutHeldIcons( [ { tag: 'svg', markup: BAG } ], [ 'pill', null, HELD ] ), [] );
} );

test( 'another drawing, a photo, and a block that holds no icon keep their media (negative control)', () => {
	const media = [ { tag: 'svg', markup: BAG }, { tag: 'img', src: 'a.jpg' }, { tag: 'svg', markup: CIRCLE } ];
	assert.deepEqual( withoutHeldIcons( media, [ HELD ] ), media.slice( 1 ) );
	assert.equal( withoutHeldIcons( media, [ 'bag', {}, undefined ] ), media );
	assert.deepEqual( withoutHeldIcons( media, [ CIRCLE.replace( 'r="9"', 'r="4"' ) ] ), media, 'a circle of another size is another drawing' );
	assert.deepEqual( withoutHeldIcons( [ { tag: 'img', src: 'a.jpg' } ], [ '<svg></svg>' ] ), [ { tag: 'img', src: 'a.jpg' } ], 'a held icon with no shape is no drawing' );
} );

test( 'a drawing is its shapes: stamps, sizes and paint on the markup do not change it', () => {
	assert.equal( drawingOf( BAG ), drawingOf( HELD ) );
	assert.notEqual( drawingOf( BAG ), drawingOf( CIRCLE ) );
	assert.equal( drawingOf( undefined ), '' );
} );

test( 'MUST FAIL: Fill reads a node\'s media without its held icons, the icon writer\'s own write included', () => {
	const code = fs.readFileSync( new URL( '../lib/fill-resolve.mjs', import.meta.url ), 'utf8' );
	assert.match( code, /withoutHeldIcons\( withoutPartDrawings\( mediaAt\(/ );
	assert.match( code, /icon\.writes\.map\( \( w \) => w\.value \)/ );
	assert.match( code, /take\( icon \);/ );
} );

test( 'MUST FAIL: a drawing inside a search box another block draws is not this block\'s picture', () => {
	const elements = [ [ 'Root/9#0', null ], [ 'Root/13#0', 'Root/9#0' ], [ 'Root/14#0', 'Root/13#0' ], [ 'Root/46#0', 'Root/14#0' ], [ 'Root/20#0', 'Root/9#0' ] ].map( ( [ key, parentKey ] ) => ( { key, parentKey } ) );
	const keys = elementsInside( elements, new Set( [ 'Root/13' ] ) );
	assert.deepEqual( [ ...keys ].sort(), [ 'Root/13', 'Root/14', 'Root/46' ] );
	const media = [ { tag: 'svg', markup: BAG }, { tag: 'img', src: 'a.jpg' }, { tag: 'svg', markup: BAG.replace( 'data-dc-tpl="46"', 'data-dc-tpl="20"' ) } ];
	assert.deepEqual( withoutPartDrawings( media, 'Root', keys ), media.slice( 1 ) );
	assert.deepEqual( withoutPartDrawings( media, 'SiteHeader', keys ), media, 'the same number in another component is another element' );
	assert.equal( withoutPartDrawings( media, 'Root', elementsInside( elements, new Set() ) ), media, 'no filter on the page' );
} );
