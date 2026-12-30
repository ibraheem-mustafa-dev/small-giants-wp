// lib/apply-space.mjs::spaceDiffs on readings written out by hand: which box a space is measured from, and which spaces are compared.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spaceDiffs } from '../lib/apply-space.mjs';

const it = ( kind, name, y, h, lh = 0 ) => ( { kind, name, x: 0, y, w: 300, h, lh, nested: false, parked: false, look: {}, sel: '.x', tag: 'div', variant: '', state: '', top: false, part: 'x' } );
const read = ( ...items ) => ( { root: { x: 0, y: 0, w: 300, h: 200 }, wide: false, bare: false, inside: {}, holds: [], items } );
const listed = ( draft, clone ) => spaceDiffs( draft, clone ).fix.map( ( s ) => [ s.mode, s.delta ] );

// A group whose title stands in its box's own line: the box begins at `top`, the title at 0 and the tile 20px under the title.
const group = ( top, tile = 50 ) => read( it( 'box', 'TitleForme', top, 200 - top ), it( 'words', 'Title', 0, 30, 30 ), it( 'words', 'For me', tile, 20, 20 ) );

test( 'MUST FAIL: a part is not measured from a box that holds its title on one side alone', () => {
	assert.deepEqual( listed( group( 0 ), group( 14.5 ) ), [] );
} );

test( 'a space that does differ in such a group is measured from the title', () => {
	assert.deepEqual( listed( group( 0 ), group( 14.5, 46 ) ), [ [ 'gap', 4 ] ] );
} );

test( 'negative control: a part in a box that holds the same parts on both sides is measured from that box', () => {
	const box = ( y ) => read( it( 'words', 'Title', 0, 20, 20 ), it( 'box', 'Forme', 40, 100 ), it( 'words', 'For me', y, 20, 20 ) );
	assert.deepEqual( listed( box( 60 ), box( 52 ) ), [ [ 'inset', 8 ] ] );
} );

// A label over a field: the label's line height, the space, the field's height.
const field = ( space, height, line = 20 ) => read( it( 'words', 'Your name', 0, line, line ), it( 'field', 'Your name', line + space, height ) );
const icon = ( top, height ) => read( it( 'field', 'Search', 0, 58 ), it( 'picture', '', top, height ) );

test( 'MUST FAIL: a space over a box drawn taller than the draft is compared', () => {
	assert.deepEqual( listed( field( 10, 49 ), field( 8, 50.5 ) ), [ [ 'gap', 2 ] ] );
} );

test( 'MUST FAIL: an icon drawn at another size is compared by its middle', () => {
	assert.deepEqual( listed( icon( 20.5, 15 ), icon( 21.5, 17 ) ), [ [ 'inset', -2 ] ] );
	assert.deepEqual( listed( icon( 20.5, 15 ), icon( 18.5, 19 ) ), [] );
} );

test( 'negative control: an equal space over a taller box, and a label with a taller line, are no space to close', () => {
	assert.deepEqual( listed( field( 10, 49 ), field( 10, 56 ) ), [] );
	assert.deepEqual( listed( field( 10, 49, 20 ), field( 6, 49, 24 ) ), [] );
} );
