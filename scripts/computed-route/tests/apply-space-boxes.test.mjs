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
