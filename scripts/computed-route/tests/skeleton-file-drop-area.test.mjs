// A file control's own drop area gives the file field its zone words (lib/skeleton-choice-flow.mjs::dropZoneWords).
import test from 'node:test';
import assert from 'node:assert/strict';
import { dropZoneWords } from '../lib/skeleton-choice-flow.mjs';

const look = ( ...pairs ) => ( { static: pairs } );
const style = look( [ 'display', 'flex' ], [ 'border-top-style', 'dashed' ], [ 'padding-top', '40px' ] );
const lines = [
	{ text: 'Drop a photo here', style: look( [ 'font-size', '16px' ] ) },
	{ text: 'A phone photo is fine.', style: look( [ 'font-size', '13.5px' ] ) },
	{ text: 'Choose file', style: look( [ 'margin-top', '6px' ], [ 'border-top-style', 'solid' ], [ 'padding-top', '10px' ] ) },
];

test( 'a bordered area with a button-look line gives the zone its words', () => {
	assert.deepEqual( dropZoneWords( { style, lines } ), { uploadText: 'Drop a photo here', hintText: 'A phone photo is fine.', buttonLabel: 'Choose file' } );
} );

test( 'no button-look line, no border of its own, or only the button: not a drop area', () => {
	assert.equal( dropZoneWords( { style, lines: lines.slice( 0, 2 ) } ), null );
	assert.equal( dropZoneWords( { style: look( [ 'border-top-style', 'none' ] ), lines } ), null );
	assert.equal( dropZoneWords( { style, lines: lines.slice( 2 ) } ), null );
} );
