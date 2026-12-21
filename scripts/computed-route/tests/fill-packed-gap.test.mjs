// The gap a block's row must reproduce is the one its items show where they sit packed together, not the one the draft's outer row
// declares when the draft groups the row's items differently (lib/fill-packed-gap.mjs). A drawer's top row: the draft declares a
// 10px row gap (logo to group, which space-between hides) and an 8px gap inside the group holding the icons and the close button;
// the block draws the icons slot and the close button as direct children of its row, so one gap setting paints between them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { packedGapDraft } from '../lib/fill-packed-gap.mjs';

const ROW = '.sgs-x__row';
const box = ( x, y, w, h ) => ( { x, y, w, h } );
const read = ( rect, styles = {} ) => ( { layoutRect: rect, rect, inFlow: true, styles } );

// A row of three items: the logo (a target of the node), then the icons node (phone, mail: two child nodes) and the close button
// (a target of the node), as the draft draws them in `widths`: { width: { id: read } }.
function scene( widths, { children = [ 3 ], rootOf = {} } = {} ) {
	const targets = [
		{ id: '0:', slot: '' },
		{ id: '0:row', slot: ROW },
		{ id: '0:logo', slot: `${ ROW } > .sgs-x__logo` },
		{ id: '0:close', slot: `${ ROW } > .sgs-x__close` },
		{ id: '0:close-icon', slot: `${ ROW } > .sgs-x__close > .sgs-x__close-icon` },
		{ id: '0:close-pseudo', slot: `${ ROW } > .sgs-x__close::before` },
		{ id: '0:badge', slot: `${ ROW } > .sgs-x__badge` },
	];
	const nodes = [ { targets, children }, , , { targets: [ { id: '3:', slot: '' } ], children: [ 4, 5 ] }, { targets: [ { id: '4:', slot: '' } ], children: [] }, { targets: [ { id: '5:', slot: '' } ], children: [] } ];
	return { st: { nodes, reads: { widths } }, rec: nodes[ 0 ], target: targets[ 1 ], rootOf };
}

const flexRow = { display: 'flex', 'flex-direction': 'row' };
// 375px wide: row padding 20; logo 20..180; phone 205..249, mail 257..301, close 309..355 (8px between each); the row declares 10px.
const drawn = ( over = {} ) => ( {
	375: {
		'0:row': read( box( 0, 0, 375, 76 ), flexRow ),
		'0:logo': read( box( 20, 10, 160, 56 ) ),
		'3:': read( box( 205, 16, 44, 44 ) ),
		'4:': read( box( 205, 16, 44, 44 ) ),
		'5:': read( box( 257, 16, 44, 44 ) ),
		'0:close': read( box( 309, 15, 46, 46 ) ),
		'0:close-icon': read( box( 320, 26, 24, 24 ) ),
		'0:close-pseudo': read( box( 350, 15, 4, 4 ) ),
		...over,
	},
} );
// A width the rule has no evidence for keeps its value and names nothing; one it held back for conflicting evidence names it (`held`).
const unchanged = ( r, draft = { 375: '10px' }, message ) => {
	assert.deepEqual( r.draft, draft, message );
	assert.deepEqual( r.changed, [], message );
	assert.deepEqual( r.kept, [], message );
};
const held = ( r ) => {
	assert.deepEqual( r.draft, { 375: '10px' } );
	assert.deepEqual( r.changed, [] );
	assert.equal( r.kept.length, 1 );
};
const ask = ( widths, extra = {}, draft = { 375: '10px' }, prop = 'column-gap', opts, drafts = {} ) => {
	const s = scene( widths, opts );
	return packedGapDraft( { st: s.st, rec: s.rec, target: { ...s.target, ...extra }, prop, draft, drafts } );
};

test( 'MUST FAIL: a row whose draft groups the icons and the close button writes the 8px they show, not the declared 10px', () => {
	const r = ask( drawn() );
	assert.deepEqual( r.draft, { 375: '8px' } );
	assert.deepEqual( r.changed.map( ( c ) => [ c.width, c.from, c.to, c.between ] ), [ [ 375, '10px', '8px', [ '3:', '0:close' ] ] ] );
} );

test( 'MUST FAIL: a node whose own element is the group round the close button stands as its icons alone', () => {
	const r = ask( drawn( { '3:': read( box( 205, 16, 150, 44 ) ) } ) );
	assert.deepEqual( r.draft, { 375: '8px' } );
} );

test( 'the same rule reads every width, each from its own boxes', () => {
	const widths = { ...drawn(), 768: { ...drawn()[ 375 ], '0:row': read( box( 0, 0, 440, 76 ), flexRow ), '5:': read( box( 257, 16, 44, 44 ) ), '0:close': read( box( 311, 15, 46, 46 ) ) } };
	const r = ask( widths, {}, { 375: '10px', 768: '10px' } );
	assert.deepEqual( r.draft, { 375: '8px', 768: '10px' }, 'at 768 the close sits 10px from the mail: the declared gap holds' );
	assert.deepEqual( r.changed.map( ( c ) => c.width ), [ 375 ] );
} );

test( 'MUST FAIL: the cross-axis gap of a row follows the main-axis one where the draft states one gap for both axes', () => {
	const both = { 'column-gap': { 375: '10px' }, 'row-gap': { 375: '10px' } };
	const r = ask( drawn(), {}, both[ 'row-gap' ], 'row-gap', undefined, both );
	assert.deepEqual( r.draft, { 375: '8px' } );
	assert.equal( r.changed.length, 1 );
	unchanged( ask( drawn(), {}, { 375: '14px' }, 'row-gap', undefined, { ...both, 'row-gap': { 375: '14px' } } ), { 375: '14px' }, 'a row gap of its own stays' );
	unchanged( ask( drawn(), {}, { 375: '10px' }, 'row-gap', undefined, { 'row-gap': { 375: '10px' } } ), undefined, 'no column gap read: nothing to follow' );
	unchanged( ask( drawn(), {}, {}, 'row-gap', undefined, both ), {}, 'a width the cross gap does not state is not added' );
	const col = { display: 'flex', 'flex-direction': 'column' };
	const stacked = { 375: { '0:row': read( box( 0, 0, 200, 400 ), col ), '0:logo': read( box( 0, 0, 200, 40 ) ), '3:': read( box( 0, 100, 200, 60 ) ), '4:': read( box( 0, 100, 200, 28 ) ), '5:': read( box( 0, 132, 200, 28 ) ), '0:close': read( box( 0, 168, 200, 30 ) ) } };
	assert.deepEqual( ask( stacked, {}, { 375: '20px' }, 'column-gap', undefined, { 'row-gap': { 375: '20px' }, 'column-gap': { 375: '20px' } } ).draft, { 375: '8px' }, 'a column takes it for its column gap' );
} );

test( 'a column of items takes the row gap from the distances between them', () => {
	const col = { display: 'flex', 'flex-direction': 'column' };
	const widths = { 375: {
		'0:row': read( box( 0, 0, 200, 400 ), col ),
		'0:logo': read( box( 0, 0, 200, 40 ) ),
		'3:': read( box( 0, 100, 200, 60 ) ),
		'4:': read( box( 0, 100, 200, 28 ) ),
		'5:': read( box( 0, 132, 200, 28 ) ),
		'0:close': read( box( 0, 168, 200, 30 ) ),
	} };
	assert.deepEqual( ask( widths, {}, { 375: '20px' }, 'row-gap' ).draft, { 375: '8px' } );
	assert.deepEqual( ask( widths, {}, { 375: '20px' }, 'column-gap' ).draft, { 375: '20px' }, 'a column gap paints nothing on a column' );
} );

test( 'a node whose own element is wider than its icons is the box the close button sits beside', () => {
	assert.deepEqual( ask( drawn( { '3:': read( box( 201, 16, 104, 44 ) ) } ) ).draft, { 375: '4px' } );
} );

test( 'a node whose descendant lies outside the row is the box of what lies inside', () => {
	assert.deepEqual( ask( drawn( { '4:': read( box( 330, 200, 44, 44 ) ) } ) ).draft, { 375: '8px' } );
} );

test( 'a margin on the side of the icons away from the close button leaves the pair a gap', () => {
	assert.deepEqual( ask( drawn( { '3:': read( box( 205, 16, 44, 44 ), { 'margin-left': '4px' } ) } ) ).draft, { 375: '8px' } );
} );

test( 'an item that lies outside the row is no item of it', () => {
	const w = drawn( { '0:row': read( box( 0, 0, 355, 76 ), flexRow ), '6:': read( box( 357, 16, 18, 44 ) ) } );
	const s = scene( { 375: w[ 375 ] }, { children: [ 3, 6 ] } );
	s.st.nodes[ 6 ] = { targets: [ { id: '6:', slot: '' } ], children: [] };
	assert.deepEqual( packedGapDraft( { st: s.st, rec: s.rec, target: s.target, prop: 'column-gap', draft: { 375: '10px' } } ).draft, { 375: '8px' } );
} );

test( 'negative controls: items at the declared gap, free space, a pair at the gap, packed pairs that disagree, margins, wrapped lines', () => {
	// Items at the declared gap, or farther apart (space-between): nothing is closer than the declared gap.
	unchanged( ask( drawn( { '0:close': read( box( 311, 15, 46, 46 ) ) } ) ), undefined, 'the close sits at the declared gap' );
	unchanged( ask( drawn( { '0:close': read( box( 329, 15, 46, 46 ) ) } ) ), undefined, 'free space between the icons and the close' );
	unchanged( ask( drawn( { '0:close': read( box( 300.7, 15, 46, 46 ) ) } ) ), undefined, 'touching boxes (a distance under zero within the tolerance) are no gap' );
	// A pair at the declared gap beside a closer one: one setting cannot hold both.
	const mixed = ask( drawn( { '0:logo': read( box( 20, 10, 175, 56 ) ) } ) );
	held( mixed );
	assert.equal( mixed.kept[ 0 ].width, 375 );
	assert.match( mixed.kept[ 0 ].reason, /at the declared gap/ );
	// Two packed pairs that show different gaps.
	const unequal = ask( drawn( { '0:logo': read( box( 20, 10, 178, 56 ) ) } ) );
	held( unequal );
	assert.match( unequal.kept[ 0 ].reason, /different gaps/ );
	// A margin on the facing sides makes the distance no evidence of the gap.
	unchanged( ask( drawn( { '0:close': read( box( 309, 15, 46, 46 ), { 'margin-left': '-2px' } ) } ) ), undefined, 'a margin on the close' );
	unchanged( ask( drawn( { '3:': read( box( 205, 16, 44, 44 ), { 'margin-right': '4px' } ) } ) ), undefined, 'a margin on the icons' );
	// Items on different lines of a wrapped row.
	unchanged( ask( drawn( { '0:close': read( box( 309, 100, 46, 46 ) ) } ) ), undefined, 'the close on the next line' );
} );

test( 'negative controls: a root target leaves its children to the children decision (planSpacing)', () => {
	const w = drawn( { '7:': read( box( 309, 15, 46, 46 ) ) } );
	const s = scene( { 375: w[ 375 ] }, { children: [ 3, 7 ] } );
	s.st.nodes[ 7 ] = { targets: [ { id: '7:', slot: '' } ], children: [] };
	const target = { id: '0:row', slot: '' };
	unchanged( packedGapDraft( { st: s.st, rec: s.rec, target, prop: 'column-gap', draft: { 375: '10px' } } ) );
} );

test( 'negative controls: a root target, a grid, an unread box, another property, items that run into each other', () => {
	const w = drawn();
	unchanged( ask( w, { slot: '' } ), undefined, 'the node\'s own root is the gap the children decision (planSpacing) holds' );
	unchanged( ask( { 375: { ...w[ 375 ], '0:row': read( box( 0, 0, 375, 76 ), { display: 'grid' } ) } } ), undefined, 'a grid' );
	unchanged( ask( { 375: { ...w[ 375 ], '0:row': { missing: true } } } ), undefined, 'a row the draft does not draw' );
	unchanged( ask( w, {}, { 375: '10px' }, 'row-gap' ), undefined, 'a row gap on a row paints nothing between its items' );
	unchanged( ask( w, {}, { 375: 'normal' } ), { 375: 'normal' }, 'no px gap declared' );
	unchanged( ask( { 375: { ...w[ 375 ], '0:close': read( box( 240, 15, 46, 46 ) ) } } ), undefined, 'overlapping items cannot be told apart' );
	unchanged( ask( drawn( { '0:badge': read( box( 320, 20, 10, 10 ) ) } ) ), undefined, 'an item inside the close button runs into it: the row is not told apart' );
	unchanged( ask( { 375: { ...w[ 375 ], '0:close': { ...read( box( 309, 15, 46, 46 ) ), inFlow: false } } } ), undefined, 'an out-of-flow item is no item: the pair left is far apart' );
} );

test( 'MUST FAIL: two child nodes whose elements overlap are compared without throwing', () => {
	assert.doesNotThrow( () => ask( drawn( { '4:': read( box( 205, 16, 80, 44 ) ), '5:': read( box( 257, 16, 44, 44 ) ) } ), {}, { 375: '10px' }, 'column-gap', { children: [ 4, 5 ] } ) );
} );
