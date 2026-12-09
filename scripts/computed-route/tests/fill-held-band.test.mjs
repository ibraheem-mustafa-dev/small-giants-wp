// A width wrapper that holds only some of its block's children (lib/fill-held-band.mjs::heldBandWrites): the band and side
// padding Fill read from it onto the host go to the children it holds, so a child standing outside it (a footer's bottom strip
// drawn edge to edge) is no longer capped and inset. The shape is the footer the finished site builds: the footer pads only its
// top, and its top and columns rows carry the width and the side padding.
import test from 'node:test';
import assert from 'node:assert/strict';
import { heldBandWrites, paddingSetting } from '../lib/fill-held-band.mjs';

const P = ( desktop, tablet, mobile ) => ( { desktop, ...( tablet ? { tablet } : {} ), ...( mobile ? { mobile } : {} ) } );
const ROOT_PAD = P( { top: '80px', right: '40px', left: '40px' }, { right: '32px', left: '32px' }, { top: '56px', right: '20px', left: '20px' } );
const COL_PAD = P( { top: '72px', bottom: '72px' }, null, { top: '48px', bottom: '48px' } );
const EL = ( key, parentKey, position = 'static' ) => ( { key, parentKey, position: { 375: position, 768: position, 1440: position }, box: { 375: { x: 0, y: 0, w: 10, h: 10 }, 768: { x: 0, y: 0, w: 10, h: 10 }, 1440: { x: 0, y: 0, w: 10, h: 10 } } } );

// The draft: footer F > layer L (absolute), wrapper W > [ top grid T, columns grid C ], bottom strip S (outside W unless `stripIn`,
// before W when `stripFirst`). The skeleton: footer (band slot W) > top row, columns row, bottom row, layer.
function footer( { stripIn = false, stripFirst = false, rootPad = ROOT_PAD, colPad = COL_PAD, colBand, slotRef = 'W', absorbed = false, rowPadSetting = true, colParent = 'W' } = {} ) {
	const inner = '.sgs-container__inner';
	const row = ( slot, tpl, attributes = {} ) => ( { name: 'sgs/site-footer-row', attributes: { rowSlot: slot, className: slot, ...attributes }, draftRef: { tpl }, innerBlocks: [] } );
	const rows = [ row( 'top', 'T' ), row( 'columns', 'C', { padding: colPad, ...( colBand ? { contentWidth: colBand } : {} ) } ), row( 'bottom', 'S', { padding: P( { top: '22px', right: '40px', bottom: '22px', left: '40px' } ), contentWidth: { desktop: '1240px' } } ) ];
	stripFirst && rows.unshift( rows.pop() );
	const layer = { name: 'sgs/decorative-image', attributes: { className: 'layer' }, draftRef: { tpl: 'L' }, innerBlocks: [] };
	const root = { name: 'sgs/site-footer', attributes: { className: 'root', padding: rootPad, contentWidth: { desktop: '1240px' } }, draftRef: { tpl: 'F' }, draftSlots: { [ `.sgs-container > ${ inner }` ]: { tpl: slotRef } }, ...( absorbed ? { draftAbsorbed: [ `.sgs-container > ${ inner }` ] } : {} ), innerBlocks: [ ...rows, layer ] };
	const flat = [ root, ...root.innerBlocks ];
	const nodes = flat.map( ( n, i ) => ( { index: i, name: n.name, node: n, parent: 0 === i ? null : 0 } ) );
	const inventory = { elements: [ EL( 'F', 'B', 'relative' ), EL( 'L', 'F', 'absolute' ), EL( 'W', 'F', 'relative' ), EL( 'T', 'W' ), EL( 'C', colParent ), EL( 'S', stripIn ? 'W' : 'F', 'relative' ) ] };
	const band = { 'sgs/site-footer': { attr: 'contentWidth', slot: `.sgs-container > ${ inner }` }, 'sgs/site-footer-row': { attr: 'contentWidth', slot: inner } };
	const out = heldBandWrites( {
		nodes,
		flat,
		refOf: ( n ) => n.attributes.className,
		inventory,
		bandOf: ( rec ) => band[ rec.name ] ?? null,
		calOf: ( rec ) => ( { settings: band[ rec.name ] && ( 'sgs/site-footer' === rec.name || rowPadSetting ) ? { padding: { property: 'padding', slot: band[ rec.name ].slot } } : {} } ),
		defaultOf: ( b, a ) => ( 'contentWidth' === a ? { desktop: 'full' } : undefined ),
	} );
	return { out, at: ( cls, attr ) => flat.find( ( n ) => n.attributes.className === cls )?.attributes?.[ attr ] };
}
const SIDES4 = ( top, right, bottom, left ) => ( { top: `${ top }px`, right: `${ right }px`, bottom: `${ bottom }px`, left: `${ left }px` } );

test( 'paddingSetting names the setting painting padding at a slot', () => {
	const cal = { settings: { gap: { property: 'gap', slot: '.a' }, padding: { property: 'padding', slot: '.a:nth-of-type(1)' } } };
	assert.equal( paddingSetting( cal, '.a' ), 'padding' );
	assert.equal( paddingSetting( cal, '.b' ), null );
} );

test( 'MUST FAIL: a wrapper holding the top and columns rows gives them its width and side padding; the footer keeps only its top', () => {
	const { at, out } = footer();
	assert.deepEqual( at( 'root', 'contentWidth' ), { desktop: 'full' }, 'the footer takes its default band, so the bottom strip spans the page' );
	assert.deepEqual( at( 'root', 'padding' ), { desktop: SIDES4( 80, 0, 0, 0 ), mobile: SIDES4( 56, 0, 0, 0 ) } );
	assert.deepEqual( at( 'top', 'contentWidth' ), { desktop: '1240px' } );
	assert.deepEqual( at( 'columns', 'contentWidth' ), { desktop: '1240px' } );
	assert.deepEqual( at( 'top', 'padding' ), { desktop: SIDES4( 0, 40, 0, 40 ), tablet: SIDES4( 0, 32, 0, 32 ), mobile: SIDES4( 0, 20, 0, 20 ) } );
	assert.deepEqual( at( 'columns', 'padding' ), { desktop: SIDES4( 72, 40, 72, 40 ), tablet: SIDES4( 72, 32, 72, 32 ), mobile: SIDES4( 48, 20, 48, 20 ) }, 'the row\'s own padding is kept and the wrapper\'s sides added' );
	assert.deepEqual( at( 'bottom', 'padding' ), P( { top: '22px', right: '40px', bottom: '22px', left: '40px' } ), 'the strip outside the wrapper keeps its own' );
	assert.ok( out.writes.every( ( w ) => 'held-band' === w.how ) );
	assert.match( out.notes.join( '\n' ), /holds 2 of its 3 children/ );
} );

test( 'MUST FAIL: a child before the wrapper takes the wrapper\'s top onto the first row it holds; with none after it the footer keeps the bottom', () => {
	const { at } = footer( { stripFirst: true, rootPad: P( { top: '80px', right: '40px', bottom: '30px', left: '40px' } ) } );
	assert.deepEqual( at( 'root', 'padding' ), { desktop: SIDES4( 0, 0, 30, 0 ) } );
	assert.deepEqual( at( 'top', 'padding' ), { desktop: SIDES4( 80, 40, 0, 40 ) } );
	assert.deepEqual( at( 'columns', 'padding' ).desktop, SIDES4( 72, 40, 72, 40 ) );
	const after = footer( { rootPad: P( { top: '80px', right: '40px', bottom: '30px', left: '40px' } ) } );
	assert.deepEqual( after.at( 'root', 'padding' ), { desktop: SIDES4( 80, 0, 0, 0 ) }, 'a strip after the wrapper: its bottom goes to the last row it holds' );
	assert.deepEqual( after.at( 'columns', 'padding' ).desktop, SIDES4( 72, 40, 102, 40 ) );
	assert.deepEqual( after.at( 'top', 'padding' ).desktop, SIDES4( 0, 40, 0, 40 ) );
} );

test( 'NEGATIVE: a wrapper holding every in-flow child, an absolute layer outside it, or a band read from the footer\'s own element moves nothing', () => {
	const all = footer( { stripIn: true } );
	assert.deepEqual( all.out.writes, [], 'the layer outside the wrapper is out of the flow and says nothing' );
	assert.deepEqual( all.out.notes, [], 'nothing is judged: the wrapper holds every child' );
	assert.deepEqual( all.at( 'root', 'padding' ), ROOT_PAD );
	assert.deepEqual( footer( { slotRef: 'F' } ).out.writes, [] );
	assert.deepEqual( footer( { slotRef: 'nowhere' } ).out.writes, [] );
} );

test( 'NEGATIVE: a held row with its own band, with no padding setting at its band, a summed absorbed wrapper or a padding not in px keeps the width on the footer', () => {
	for ( const [ opts, why ] of [ [ { colBand: { desktop: '900px' } }, /band value of its own/ ], [ { rowPadSetting: false }, /no padding setting/ ], [ { absorbed: true }, /sums a wrapper/ ], [ { colPad: P( { top: '4rem' } ) }, /not in px/ ] ] ) {
		const { out, at } = footer( opts );
		assert.deepEqual( out.writes, [], JSON.stringify( opts ) );
		assert.deepEqual( at( 'root', 'contentWidth' ), { desktop: '1240px' } );
		assert.match( out.notes.join( '\n' ), why );
	}
	const split = footer( { stripIn: true, colParent: 'F' } );
	assert.deepEqual( split.out.writes, [], 'a wrapper holding the top row and the strip but not the columns between them' );
	assert.match( split.out.notes.join( '\n' ), /not one run/ );
} );
