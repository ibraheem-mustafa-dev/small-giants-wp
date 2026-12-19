// The arrangement of the parts a block prints itself (lib/part-layout.mjs): rows and columns read from boxes, and the CSS that draws them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { arrange, around, gridCss, leaves, lineCss, marginOf, repeated, roomy, settle, signature, sits, statedTree } from '../lib/part-layout.mjs';

const b = ( x, y, w, h ) => ( { x, y, w, h } );
const part = ( name, ...box ) => ( { name, box: b( ...box ) } );
// An order card: number and badge on one line, the date and the pictures under them, the total and the button at the far side.
const ORDER = [ part( 'number', 430, 520, 99, 31 ), part( 'badge', 539, 523, 86, 25 ), part( 'date', 430, 557, 729, 17 ), part( 'pics', 430, 584, 729, 48 ), part( 'total', 1243, 544, 67, 31 ), part( 'view', 1175, 585, 135, 48 ) ];
const FRAME = b( 430, 520, 880, 113 );

test( 'rows and columns are cut where the widest clear space runs', () => {
	assert.equal( signature( arrange( ORDER ) ), 'row(col(row(number badge) date pics) col(total view))' );
	assert.equal( signature( arrange( [ part( 'a', 0, 0, 10, 10 ) ] ) ), 'a' );
	assert.equal( signature( arrange( [ part( 'b', 0, 30, 10, 10 ), part( 'a', 0, 0, 10, 10 ) ] ) ), 'col(a b)', 'the order is the drawn one' );
	const four = ( dx, dy ) => arrange( [ part( 'a', 0, 0, 100, 20 ), part( 'b', 100 + dx, 0, 100, 20 ), part( 'c', 0, 20 + dy, 100, 20 ), part( 'd', 100 + dx, 20 + dy, 100, 20 ) ] );
	assert.equal( signature( four( 10, 40 ) ), 'col(row(a b) row(c d))' );
	assert.equal( signature( four( 40, 10 ) ), 'row(col(a c) col(b d))' );
} );

test( 'a part under the taller of two columns goes on from its own column where the draft holds it there', () => {
	const held = ( name, key, ...box ) => ( { ...part( name, ...box ), keys: [ key ] } );
	const top = held( 'top', 'p>top', 0, 0, 200, 20 );
	const pair = ( link ) => [ top, held( 'items', 'p>two>0', 0, 40, 90, 50 ), held( 'address', 'p>two>1>0', 110, 40, 90, 40 ), held( 'note', 'p>two>1>1', 110, 98, 90, 40 ), held( 'link', link, 110, 156, 90, 10 ) ];
	assert.equal( signature( arrange( pair( 'p>two>1>2' ) ) ), 'col(top row(items col(address note link)))' );
	assert.equal( signature( arrange( pair( 'p>link' ) ) ), 'col(top row(items col(address note)) link)', 'a part of the page itself is a line of its own' );
	const grid = [ held( 'a', 'p>0', 0, 0, 100, 20 ), held( 'b', 'p>1', 110, 0, 100, 20 ), held( 'c', 'p>2', 0, 60, 100, 20 ), held( 'd', 'p>3', 110, 60, 100, 20 ) ];
	assert.equal( signature( arrange( grid ) ), 'col(row(a b) row(c d))', 'the cells of one grid are lines' );
	assert.equal( signature( arrange( [ held( 'a', 'p>0>0', 0, 0, 100, 20 ), held( 'b', 'p>1', 110, 0, 100, 20 ), held( 'c', 'p>0>1', 0, 60, 210, 20 ) ] ) ), 'col(row(a b) c)', 'a part as wide as the line is no column\'s' );
} );

test( 'parts of two columns that share their lines keep their own heights', () => {
	const two = gridCss( arrange( [ part( 'a', 0, 0, 100, 60 ), part( 'b', 0, 70, 100, 20 ), part( 'c', 140, 0, 100, 20 ), part( 'd', 140, 30, 100, 60 ) ] ) ).kids;
	assert.deepEqual( [ 'a', 'b', 'c', 'd' ].map( ( n ) => two[ n ][ 'align-self' ] ), [ 'start', 'start', 'start', 'start' ] );
	assert.equal( gridCss( arrange( [ part( 'a', 0, 0, 100, 60 ), part( 'b', 0, 70, 100, 20 ) ] ) ).kids.a[ 'align-self' ], 'stretch', 'a column on its own has no line to share' );
} );

test( 'a part drawn over another has no arrangement', () => {
	assert.equal( arrange( [ part( 'a', 0, 0, 100, 100 ), part( 'b', 20, 20, 30, 30 ) ] ), null );
	assert.equal( arrange( [ part( 'a', 0, 0, 100, 100 ), part( 'b', 20, 20, 30, 30 ), part( 'c', 0, 200, 100, 20 ) ] ), null, 'wherever it sits' );
} );

test( 'a stated arrangement loses the parts not drawn and folds what is left', () => {
	const tree = [ 'row', [ 'col', 'a', 'b' ], 'c', [ 'row', 'd', 'e' ] ];
	assert.equal( signature( statedTree( tree, () => true ) ), 'row(col(a b) c d e)', 'a row inside a row is the same row' );
	assert.equal( signature( statedTree( tree, ( p ) => [ 'b', 'c' ].includes( p ) ) ), 'row(b c)' );
	assert.equal( statedTree( tree, () => false ), null );
	assert.deepEqual( leaves( statedTree( tree, () => true ) ).map( ( l ) => l.name ), [ 'a', 'b', 'c', 'd', 'e' ] );
} );

test( 'the grid draws the arrangement: tracks, cells and the space above each part', () => {
	const { own, kids } = gridCss( arrange( ORDER ), FRAME );
	assert.deepEqual( own, { display: 'grid', 'grid-template-columns': 'auto minmax(0, 1fr) auto', gap: '0 10px', 'align-items': 'start', 'align-content': 'start' } );
	assert.equal( kids.number[ 'grid-area' ], '1 / 1 / span 1 / span 1' );
	assert.equal( kids.badge[ 'grid-area' ], '1 / 2 / span 1 / span 1' );
	assert.equal( kids.badge[ 'align-self' ], 'center' );
	assert.equal( kids.date[ 'grid-area' ], '2 / 1 / span 1 / span 2' );
	assert.equal( kids.date.margin, '6px 0 0 0' );
	assert.equal( kids.pics.margin, '10px 0 0 0' );
	assert.equal( kids.total[ 'grid-area' ], '1 / 3 / span 2 / span 1', 'down to the row its neighbour starts on' );
	assert.equal( kids.view[ 'grid-area' ], '3 / 3 / span 1 / span 1' );
	assert.equal( kids.total[ 'justify-self' ], 'end' );
} );

test( 'equal columns share the room, a column beside a longer one starts on the line the draft draws it at', () => {
	const tree = arrange( [ part( 'items', 0, 0, 461, 200 ), part( 'total', 0, 200, 461, 90 ), part( 'place', 479, 0, 461, 163 ), part( 'help', 479, 199, 461, 20 ) ] );
	const { own, kids } = gridCss( tree, b( 0, 0, 940, 290 ) );
	assert.equal( own[ 'grid-template-columns' ], 'repeat(2, minmax(0, 1fr))' );
	assert.equal( own.gap, '0 18px' );
	assert.equal( kids.place[ 'grid-area' ], '1 / 2 / span 1 / span 1' );
	assert.equal( kids.help[ 'grid-area' ], '2 / 2 / span 1 / span 1' );
} );

test( 'the room left over goes to the far side of a pushed row, the end of a short one, or the widest part', () => {
	const row = ( ...kids ) => ( { dir: 'row', kids, box: around( kids.map( ( k ) => k.box ) ) } );
	assert.deepEqual( [ ...roomy( row( part( 'words', 0, 0, 200, 10 ), part( 'price', 900, 0, 60, 10 ) ) ) ], [ 0 ] );
	assert.deepEqual( [ ...roomy( row( part( 'label', 0, 0, 60, 10 ), part( 'controls', 700, 0, 260, 10 ) ) ) ], [ 0 ], 'the near part, however narrow' );
	assert.deepEqual( [ ...roomy( row( part( 'title', 0, 0, 300, 10 ), part( 'badge', 312, 0, 80, 10 ) ), b( 0, 0, 940, 10 ) ) ], [ 1 ] );
	assert.deepEqual( [ ...roomy( row( part( 'photo', 0, 0, 52, 10 ), part( 'words', 64, 0, 293, 10 ), part( 'price', 369, 0, 48, 10 ) ) ) ], [ 1 ] );
	assert.deepEqual( [ ...roomy( row( part( 'a', 0, 0, 100, 10 ), part( 'b', 120, 0, 100, 10 ) ) ) ], [ 0, 1 ] );
} );

test( 'what the draft draws between two parts is not left as a hole', () => {
	const parts = () => arrange( [ part( 'head', 0, 0, 940, 70 ), part( 'steps', 0, 234, 940, 122 ) ] );
	assert.equal( gridCss( parts() ).kids.steps.margin, '164px 0 0 0' );
	assert.equal( gridCss( settle( parts(), [ b( 0, 88, 940, 128 ) ] ) ).kids.steps.margin, '18px 0 0 0', 'from the foot of the card between them' );
	assert.equal( gridCss( settle( parts(), [ b( 2000, 88, 100, 128 ) ] ) ).kids.steps.margin, '164px 0 0 0', 'never from something beside the part' );
} );

test( 'where a box sits across what holds it', () => {
	const hold = b( 0, 0, 100, 100 );
	assert.equal( sits( b( 0, 0, 100, 10 ), hold, 'x', 'w' ), 'stretch' );
	assert.equal( sits( b( 0, 0, 40, 10 ), hold, 'x', 'w' ), 'start' );
	assert.equal( sits( b( 60, 0, 40, 10 ), hold, 'x', 'w' ), 'end' );
	assert.equal( sits( b( 30, 0, 40, 10 ), hold, 'x', 'w' ), 'center' );
} );

test( 'a kept holder is one flex line, in the draft\'s order, with its own spaces', () => {
	const col = arrange( [ part( 'total', 68, 0, 67, 31 ), part( 'view', 0, 41, 135, 48 ) ] );
	assert.deepEqual( lineCss( col, [ 'total', 'view' ] ).own, { display: 'flex', 'flex-direction': 'column', gap: '10px', 'align-items': 'flex-end', 'justify-content': 'flex-start' } );
	assert.equal( lineCss( col, [ 'total', 'view' ] ).kids.view.order, undefined );
	assert.equal( lineCss( col, [ 'view', 'total' ] ).kids.view.order, '2', 'the block prints them the other way round' );
	const row = arrange( [ part( 'total', 0, 9, 67, 31 ), part( 'view', 160, 0, 135, 48 ) ] );
	assert.equal( lineCss( row, [ 'total', 'view' ], true ).own[ 'justify-content' ], 'space-between' );
	assert.equal( lineCss( row, [ 'total', 'view' ], false ).own.gap, '93px', 'a line that does not fill its place keeps the space' );
	const three = arrange( [ part( 'a', 0, 0, 10, 10 ), part( 'b', 20, 0, 10, 10 ), part( 'c', 50, 0, 10, 10 ) ] );
	assert.equal( lineCss( three, [ 'a', 'b', 'c' ] ).kids.c.margin, '0 0 0 10px' );
} );

test( 'equal boxes in rows give their columns and spaces', () => {
	assert.deepEqual( repeated( [ b( 0, 0, 226, 122 ), b( 238, 0, 226, 122 ), b( 0, 134, 226, 122 ) ] ), { columns: 2, gap: 12, rowGap: 12 } );
	assert.deepEqual( repeated( [ b( 0, 0, 226, 20 ), b( 0, 26, 226, 20 ) ] ), { columns: 1, gap: 6, rowGap: 6 } );
	assert.equal( repeated( [ b( 0, 0, 226, 122 ), b( 238, 0, 100, 122 ) ] ), null );
	assert.equal( repeated( [ b( 0, 0, 226, 122 ) ] ), null );
} );

test( 'a space is a whole pixel, and none is 0', () => {
	assert.equal( marginOf( 17.8, 0.2 ), '18px 0 0 0' );
	assert.equal( marginOf( 0, 0 ), '0' );
} );
