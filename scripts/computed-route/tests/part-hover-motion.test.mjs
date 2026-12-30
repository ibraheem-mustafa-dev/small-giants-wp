// The hover move of a part a block draws inside itself, held by one owner (register MM-160: the buy box's Add to bag button hovers 3px up and
// 3px left, and the kit's straight-up lift distance cannot hold that). A move straight up is the kit's `<prefix>HoverLiftDistance`
// (lib/fill-builtin-button.mjs::hoverMoveOwner); any other move is the part's sgsMotion hover (lib/part-hover-motion.mjs), on the motion target
// that is the part (the universal motion panel). The two never both write a move. Turns red under tests/part-hover-motion.mutations.json.
// Run: node --test tests/part-hover-motion.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { READ_PROPS, buildLook } from '../lib/fill-part-look.mjs';
import { applyBuiltinButtons, hoverLiftWrite, hoverMoveOwner } from '../lib/fill-builtin-button.mjs';
import { heldHover, hoverLooks } from '../lib/part-look-hover-css.mjs';
import { hoverMoves, moveOf, partHoverMotionWrites, transitionOf } from '../lib/part-hover-motion.mjs';

const m = ( x, y ) => `matrix(1, 0, 0, 1, ${ x }, ${ y })`;

test( 'MUST FAIL: a move straight up is the lift distance, any other move is the motion hover, and a still hover, a scale and an unreadable transform are neither', () => {
	const own = ( a, b ) => hoverMoveOwner( a, b );
	assert.deepEqual( own( 'none', m( 0, -3 ) ), { owner: 'distance', up: 3 } );
	assert.deepEqual( own( m( 2, -1 ), m( 2, -4 ) ), { owner: 'distance', up: 3 }, 'a resting offset the hover keeps is no sideways move' );
	assert.deepEqual( own( 'none', m( -3, -3 ) ), { owner: 'motion', x: -3, y: -3 }, 'up and to the left' );
	assert.deepEqual( own( 'none', m( 6, 0 ) ), { owner: 'motion', x: 6, y: 0 }, 'sideways only' );
	assert.deepEqual( own( 'none', m( 3, 4 ) ), { owner: 'motion', x: 3, y: 4 }, 'sideways and down' );
	assert.deepEqual( own( 'none', m( 0, 4 ) ), { owner: 'motion', x: 0, y: 4 }, 'a press straight down is the motion hover, not a 0px lift' );
	assert.deepEqual( own( m( 0, -1 ), m( 0, 2 ) ), { owner: 'motion', x: 0, y: 3 }, 'a press from a resting offset' );
	assert.deepEqual( own( 'none', m( 0, 0.4 ) ), { owner: 'none' }, 'a press that rounds to nothing stays still' );
	assert.deepEqual( own( 'none', m( 0.4, -0.4 ) ), { owner: 'none' }, 'a move that rounds to nothing' );
	assert.deepEqual( own( 'none', 'none' ), { owner: 'none' } );
	assert.deepEqual( own( 'none', 'matrix(1.05, 0, 0, 1.05, 0, -2)' ), { owner: 'scaled' } );
	assert.deepEqual( own( 'perspective(10px)', m( 0, -2 ) ), { owner: 'unread' } );
} );

const inst = ( rest, hover ) => ( { styles: { transform: rest }, hover: { transform: hover } } );
test( 'MUST FAIL: the distance is written for a straight-up lift and a still hover only (0px); a move the motion hover holds writes no distance, not even 0px', () => {
	const w = ( rest, hover ) => hoverLiftWrite( { attr: 'x', part: 'p', instance: inst( rest, hover ) } );
	assert.equal( w( 'none', m( 0, -3 ) ).write.value, '3px' );
	assert.equal( w( 'none', 'none' ).write.value, '0px' );
	for ( const [ hover, label ] of [ [ m( -3, -3 ), 'up and left' ], [ m( 6, 0 ), 'sideways' ], [ m( 3, 4 ), 'sideways and down' ], [ m( 0, 4 ), 'a press straight down' ] ] ) {
		const got = w( 'none', hover );
		assert.equal( got.write, undefined, `${ label }: a 0px distance would print translate:none and cancel the motion hover` );
		assert.ok( got.motion, label );
		assert.match( got.skip, /motion hover holds that move/, label );
	}
	assert.deepEqual( w( 'none', m( -3, -3 ) ).motion, { x: -3, y: -3 } );
	assert.equal( w( 'none', 'matrix(1.05, 0, 0, 1.05, 0, -2)' ).motion, undefined, 'a scale is no motion hover' );
} );

// The Mama's button: rests where it is, hovers 3px up and 3px left, its shadow growing. The buy box's Add to bag (prefix addToCart, part add-to-cart).
const ROWS = [
	[ 'addToCartContentAlign', 'justify-content', null ], [ 'addToCartHoverLiftDistance', 'transform', 'hover' ], [ 'addToCartShadowHover', 'box-shadow', 'hover' ], [ 'addToCartShadow', 'box-shadow', null ],
].map( ( [ attr_name, css_property, css_state ] ) => ( { block_slug: 'sgs/buybox', attr_name, attr_type: 'string', source: 'sgs', css_element: 'add-to-cart', css_property, css_state, role: 'styling' } ) );
const fdb = openDb( fixtureDb( { blocks: [ { slug: 'sgs/buybox', title: 'Buy box', category: 'sgs', type: 'dynamic' } ], block_attributes: ROWS } ) );
const rows = ROWS.map( ( r ) => ( { is_responsive: 0, tier_shape: null, enum_values: null, css_tier: null, ...r } ) );
const names = new Set( ROWS.map( ( r ) => r.attr_name ) );
const base = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, '' ] ) );
const restLook = { ...base, color: 'rgb(58, 42, 34)', 'background-color': 'rgb(249, 207, 110)', 'font-size': '15px', 'box-shadow': 'rgb(58, 42, 34) 3px 3px 0px 0px', transform: 'none', 'text-align': 'center' };
const hoverLook = ( transform ) => ( { 'background-color': 'rgb(249, 207, 110)', color: 'rgb(58, 42, 34)', 'box-shadow': 'rgb(58, 42, 34) 7px 7px 0px 0px', transform } );
const draftOf = ( transform, rest = 'none' ) => ( {
	'add-to-cart': Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, [ {
		key: 'b', tag: 'button', text: 'Add to basket', box: { w: 400, h: 64 }, styles: { ...restLook, transform: rest }, hover: hoverLook( transform ),
		hovered: { changed: [ 'transform' ], styles: { ...restLook, transform }, transition: 'all 0.2s ease 0s' },
	} ] ] ) ),
} );

// Fill's button pass and the part-look hover rows for one draft hover: { writes, build, out, rows (hoverLooks' rows) }.
function through( transform ) {
	const reads = draftOf( transform );
	const build = buildLook( { block: 'sgs/buybox', rows, names, locators: { anchors: {}, parts: { 'add-to-cart': {} } }, reads, snapshot: null } );
	const out = applyBuiltinButtons( { block: 'sgs/buybox', build, rows, names, db: fdb, reads, presets: {}, snapshot: { palette: [], spacing: [], fontSizes: [] }, buttons: [ { prefix: 'addToCart', part: 'add-to-cart' } ], schemaOf: () => null } );
	const got = hoverLooks( { block: 'sgs/buybox', reads, selectors: { 'add-to-cart': '.buybox__add-to-cart' }, read: () => [], held: ( part ) => heldHover( { part, rows, writes: build.writes, buttons: out.buttons } ) } );
	return { build, out, looks: got.looks, distance: build.writes.find( ( w ) => 'addToCartHoverLiftDistance' === w.attr )?.value };
}
const hoverRow = ( got ) => got.looks.find( ( l ) => 'transform' === l.property && 'hover' === l.state );

test( 'MUST FAIL: the buy box button that hovers up and to the left is held by the motion hover alone: no distance, a hover move row with its resting transform', () => {
	const got = through( m( -3, -3 ) );
	assert.equal( got.distance, undefined );
	assert.equal( got.build.settings.addToCartHoverLiftDistance.status, 'not-written' );
	assert.equal( got.build.settings.addToCartHoverLiftDistance.code, 'hoverMotion' );
	assert.deepEqual( got.out.buttons[ 0 ].motion, { x: -3, y: -3 } );
	assert.equal( got.out.buttons[ 0 ].lift, null );
	assert.equal( hoverRow( got ).draft[ 1440 ], 'translate(-3px, -3px)' );
	assert.deepEqual( hoverRow( got ).rest, { 1440: 'none', 768: 'none', 375: 'none' }, 'the move is a change from this' );
} );

test( 'MUST FAIL: one owner for every kind of hover: the distance for a lift and a still hover, the motion hover for the rest (a press straight down too), never both and never neither', () => {
	for ( const [ transform, owner ] of [ [ m( 0, -3 ), 'distance' ], [ 'none', 'distance' ], [ m( -3, -3 ), 'motion' ], [ m( 6, 0 ), 'motion' ], [ m( 3, 5 ), 'motion' ], [ m( 0, 5 ), 'motion' ] ] ) {
		const got = through( transform );
		const row = hoverRow( got );
		assert.equal( undefined !== got.distance, 'distance' === owner, `${ transform }: the distance is written only for its own moves` );
		assert.equal( !! row, 'motion' === owner, `${ transform }: a hover move row exists only where the distance is not written` );
	}
	assert.equal( through( m( 0, -3 ) ).distance, '3px' );
	assert.equal( through( 'none' ).distance, '0px' );
} );

test( 'a scaling hover is neither the distance nor a motion move: its row is no pure translation and stays a CSS row', () => {
	const got = through( 'matrix(1.05, 0, 0, 1.05, 0, -2)' );
	assert.equal( got.distance, undefined );
	assert.equal( got.build.settings.addToCartHoverLiftDistance.code, 'noDifference' );
	assert.equal( got.out.buttons[ 0 ].motion, null );
	assert.equal( moveOf( hoverRow( got ).draft[ 1440 ] ), null );
} );

test( 'the move text, the transition and a row\'s moves are read from the row', () => {
	assert.deepEqual( moveOf( 'translate(-3px, -3.5px)' ), { x: -3, y: -3.5 } );
	assert.deepEqual( moveOf( 'none' ), { x: 0, y: 0 } );
	assert.deepEqual( moveOf( m( 2, -4 ) ), { x: 2, y: -4 } );
	assert.equal( moveOf( 'rotate(3deg)' ), null );
	assert.deepEqual( transitionOf( 'background-color 0.2s ease 0s, transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) 0.1s' ), { duration_ms: 350, delay_ms: 100, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' } );
	assert.deepEqual( transitionOf( 'all 200ms ease-out 0s' ), { duration_ms: 200, delay_ms: 0, easing: 'ease-out' } );
	assert.deepEqual( transitionOf( 'background-color 0.2s ease 0s' ), {}, 'a transition that names no transform times none' );
	const rest = { 1440: 'none', 768: 'none', 375: 'none' };
	assert.deepEqual( hoverMoves( { draft: { 1440: 'translate(-3px, -3px)', 768: 'translate(-3px, -3px)', 375: 'none' }, rest } ), { base: 'translate(-3px, -3px)', tiers: { mobile: null } } );
	assert.deepEqual( hoverMoves( { draft: { 1440: 'translate(-3px, -3px)', 768: 'translate(-2px, -2px)', 375: 'translate(-3px, -3px)' }, rest } ), { base: 'translate(-3px, -3px)', tiers: { tablet: 'translate(-2px, -2px)' } } );
	assert.deepEqual( hoverMoves( { draft: { 1440: 'translate(-3px, -4px)' }, rest: { 1440: 'translate(0px, -1px)' } } ), { base: 'translate(-3px, -3px)', tiers: {} }, 'a change from the resting transform' );
	assert.match( hoverMoves( { draft: { 1440: 'none', 375: 'translate(-3px, -3px)' }, rest } ).gap, /narrower width/ );
	assert.match( hoverMoves( { draft: { 1440: 'translate(-3px, -3px)' }, rest: null } ).gap, /copies rest in different transforms/ );
	assert.match( hoverMoves( { draft: { 1440: 'rotate(3deg)' }, rest } ).gap, /not a pure move/ );
} );

const db = openDb();
const mdb = motionDb( db );
const schema = loadMotionSchema();
const PART = 'add-to-cart';
const move = ( over = {} ) => ( { block: 'sgs/buybox', part: PART, selector: '.buybox__add-to-cart', property: 'transform', draft: { 1440: 'translate(-3px, -3px)', 768: 'translate(-3px, -3px)', 375: 'translate(-3px, -3px)' }, rest: { 1440: 'none', 768: 'none', 375: 'none' }, state: 'hover', beyond: true, direct: true, ...over } );
const timed = ( over = {} ) => ( { block: 'sgs/buybox', part: PART, selector: '.buybox__add-to-cart', property: 'transition', draft: { 1440: 'all 0.2s ease 0s' }, state: 'rest', beyond: true, direct: true, ...over } );
function write( looks, { attributes = {}, nodes = [ { index: 0, name: 'sgs/buybox', targets: [] } ] } = {} ) {
	const flat = [ { name: 'sgs/buybox', attributes } ];
	const got = partHoverMotionWrites( { looks, records: [], template: { elements: {} }, rawSnapshot: {}, nodes, flat, refOf: () => 'cr-ref-0', mdb, schema } );
	return { got, doc: flat[ 0 ].attributes.sgsMotion };
}

test( 'MUST FAIL: the button\'s hover move is its motion hover: translate on both axes with the draft\'s timing, and the rows it took are named', () => {
	const [ a, t ] = [ move(), timed() ];
	const { got, doc } = write( [ a, t ] );
	assert.deepEqual( got.writes.map( ( w ) => [ w.node, w.attr, w.how ] ), [ [ 'cr-ref-0', 'sgsMotion', 'motion' ] ] );
	assert.deepEqual( doc.elements[ PART ].hover.state.values, { translateX: -3, translateY: -3, duration: 200, easing: 'ease' } );
	assert.equal( doc.elements[ PART ].hover.state.devices, undefined, 'the same move at every width' );
	assert.deepEqual( [ ...got.taken ], [ a, t ], 'the move row and the resting transition its timing came from' );
	assert.equal( got.unmapped.length, 0 );
	assert.match( got.notes.join( '\n' ), /the part's motion hover/ );
} );

test( 'MUST FAIL: a tablet or mobile move that differs is that device\'s, and a width where the part stays still is the neutral pose', () => {
	const { doc } = write( [ move( { draft: { 1440: 'translate(-3px, -3px)', 768: 'translate(-2px, -2px)', 375: 'none' } } ), timed() ] );
	// The mobile pose is the layer's neutral one, as for every hover record with a tier that has no move (lib/fill-state-motion.mjs::hoverDevices).
	assert.deepEqual( doc.elements[ PART ].hover.state.devices, { tablet: { translateX: -2, translateY: -2 }, mobile: { translateX: 0, translateY: 0, duration: 0 } } );
} );

test( 'a sideways-only move writes translateX alone, and the resting transform is taken off the hovered one', () => {
	const side = write( [ move( { draft: { 1440: 'translate(6px, 0px)' }, rest: { 1440: 'none' } } ) ] ).doc.elements[ PART ].hover.state.values;
	assert.equal( side.translateX, 6 );
	assert.ok( ! side.translateY, 'no vertical move' );
	const worn = write( [ move( { draft: { 1440: 'translate(-3px, -4px)' }, rest: { 1440: 'translate(0px, -1px)' } } ) ] ).doc.elements[ PART ].hover.state.values;
	assert.deepEqual( [ worn.translateX, worn.translateY ], [ -3, -3 ] );
} );

test( 'MUST FAIL: nothing is written for a part that is no motion target, a still look, a press, a scaled hover or copies resting differently, and the row stays for the CSS writer', () => {
	for ( const [ label, row ] of [
		[ 'no motion target', move( { part: 'not-a-motion-target' } ) ], [ 'a look that stays still', move( { still: true } ) ], [ 'a press', move( { state: 'active' } ) ],
		[ 'a scale', move( { draft: { 1440: 'matrix(1.05, 0, 0, 1.05, 0, 0)' } } ) ], [ 'copies resting differently', move( { rest: null } ) ],
		[ 'a width that moves where 1440 does not', move( { draft: { 1440: 'none', 375: 'translate(-3px, -3px)' } } ) ],
	] ) {
		const { got, doc } = write( [ row ] );
		assert.deepEqual( [ got.writes, doc, got.taken.size ], [ [], undefined, 0 ], label );
	}
} );

test( 'MUST FAIL: a button whose lift distance is set keeps it alone (no second write of the move), and a part whose motion hover is written is not written twice', () => {
	const a = move();
	const dist = write( [ a ], { attributes: { addToCartHoverLiftDistance: '3px' } } );
	assert.deepEqual( [ dist.got.writes, dist.got.taken.size ], [ [], 0 ], 'the distance owns the button\'s hover' );
	assert.match( dist.got.notes[ 0 ], /addToCartHoverLiftDistance holds this button's hover/ );
	const held = { v: 1, elements: { [ PART ]: { hover: { state: { values: { translateY: -2, duration: 150 } } } } } };
	const twice = write( [ a ], { attributes: { sgsMotion: structuredClone( held ) } } );
	assert.deepEqual( twice.got.writes, [] );
	assert.deepEqual( twice.doc, held, 'the hover that is there stays' );
	assert.ok( twice.got.taken.has( a ), 'the CSS writer does not paint the same move again' );
} );

// Several copies of the block on one surface (a row of product cards): the draft draws one look for the surface, as the CSS writer reads it.
function writeCopies( looks, attributes, more = {} ) {
	const flat = attributes.map( ( a ) => ( { name: 'sgs/buybox', attributes: a } ) );
	const nodes = attributes.map( ( a, index ) => ( { index, name: 'sgs/buybox', targets: [] } ) );
	const got = partHoverMotionWrites( { looks, records: [], template: { elements: {} }, rawSnapshot: {}, nodes, flat, refOf: ( n ) => `cr-ref-${ flat.indexOf( n ) }`, mdb, schema, ...more } );
	return { got, docs: flat.map( ( n ) => n.attributes.sgsMotion ) };
}

test( 'MUST FAIL: every copy of the block on the surface takes the part\'s hover move, and one whose lift distance is set keeps that alone', () => {
	const [ a, t ] = [ move(), timed() ];
	const { got, docs } = writeCopies( [ a, t ], [ {}, {}, { addToCartHoverLiftDistance: '3px' } ] );
	assert.deepEqual( got.writes.map( ( w ) => w.node ), [ 'cr-ref-0', 'cr-ref-1' ] );
	assert.equal( docs[ 1 ].elements[ PART ].hover.state.values.translateX, -3 );
	assert.equal( docs[ 2 ], undefined );
	assert.ok( got.taken.has( a ) && got.taken.has( t ) );
} );

test( 'MUST FAIL: a row read for some copies only reaches those, and a copy that does not draw the part takes nothing', () => {
	assert.deepEqual( writeCopies( [ move( { only: [ 1 ] } ) ], [ {}, {} ] ).got.writes.map( ( w ) => w.node ), [ 'cr-ref-1' ] );
	const drawn = writeCopies( [ move() ], [ { off: true }, {} ], { draws: ( look, attrs ) => ! attrs.off } );
	assert.deepEqual( drawn.got.writes.map( ( w ) => w.node ), [ 'cr-ref-1' ] );
} );

test( 'the same move read twice (a surface\'s own read and the loop-card read) is one move', () => {
	const { got, docs } = writeCopies( [ move(), move( { only: [ 0 ] } ) ], [ {} ] );
	assert.equal( got.writes.length, 1 );
	assert.equal( docs[ 0 ].elements[ PART ].hover.state.values.translateY, -3 );
} );

test( 'a block with no such rows writes nothing', () => {
	assert.deepEqual( write( [ move( { block: 'sgs/other' } ) ] ).got.writes, [] );
	assert.deepEqual( write( [] ).got.writes, [] );
} );

test( 'the timing the part\'s resting transition names goes into the hover, and a part with no such transition takes the layer\'s own', () => {
	const slow = write( [ move(), timed( { draft: { 1440: 'transform 0.35s ease-in-out 0s' } } ) ] ).doc.elements[ PART ].hover.state.values;
	assert.equal( slow.duration, 350 );
	assert.equal( slow.easing, 'ease-in-out' );
	const none = write( [ move() ] ).doc.elements[ PART ].hover.state.values;
	assert.deepEqual( [ none.translateX, none.translateY ], [ -3, -3 ] );
} );

test( 'the part\'s resting transition stays for the CSS writer while a hover look of the part is left to it', () => {
	const [ a, colour, t ] = [ move(), move( { property: 'background-color', draft: { 1440: '#fc0' } } ), timed() ];
	const { got } = write( [ a, colour, t ] );
	assert.ok( got.taken.has( a ) && ! got.taken.has( colour ) && ! got.taken.has( t ), 'the colour hover still needs the transition' );
} );

test( 'the hover move rows carry the part\'s resting transform, and every motion target part is a part the framework database lists', () => {
	assert.ok( mdb.targetsOf( 'sgs/buybox' ).some( ( t ) => PART === t.target ), 'the buy box lists add-to-cart as a motion target' );
	const src = fs.readFileSync( new URL( '../fill.mjs', import.meta.url ), 'utf8' );
	assert.match( src, /partHoverMotionWrites\( \{ looks: partModes\.moveLooks, draws,/, 'Fill writes the motion hover from the part-look rows, loop-card reads included' );
	assert.match( src, /unruledLooks\( \{ looks: partModes\.cssLooks\.filter\( \( l \) => ! partHover\.taken\.has\( l \) \)[\s\S]+partCssWrites\( \{ looks: unruled\.looks,/, 'and the CSS writer leaves the rows it took' );
} );

test( 'MUST FAIL: a wrapper part whose move the root already holds is not written a second time', () => {
	const looks = [ { block: 'sgs/product-card', part: 'box', selector: '.box', property: 'transform', draft: { 1440: 'translate(0px, -4px)' }, rest: { 1440: 'none' }, state: 'hover', beyond: true, direct: true } ];
	const node = { index: 0, name: 'sgs/product-card', targets: [] };
	const lifted = { sgsMotion: { v: 1, elements: { root: { hover: { state: { values: { translateY: -4 } } } } } } };
	const run = ( attributes ) => write( looks, { attributes, nodes: [ node ] } ).got;
	const held = run( lifted );
	assert.equal( held.writes.length, 0 );
	assert.equal( held.taken.size, 1 );
	// With no move on the root, the wrapper part holds it.
	assert.equal( run( {} ).writes.length, 1 );
} );

test( 'MUST FAIL: a part read from the same draft element as the block root holds the move alone; the root loses its translate and the timing of it', () => {
	const lifted = () => ( { sgsMotion: { v: 1, elements: { root: { hover: { state: { values: { translateX: -3, translateY: -3, duration: 200, easing: 'ease' } } } } } } } );
	const rested = ( at ) => ( { block: 'sgs/buybox', part: PART, selector: '.buybox__add-to-cart', property: 'color', draft: {}, state: 'rest', at: [ at ] } );
	const node = { index: 0, name: 'sgs/buybox', targets: [], node: { draftRef: { tpl: 'Root>Head@7#0/49#0' } } };
	const run = ( at, attributes ) => {
		const flat = [ { name: 'sgs/buybox', attributes } ];
		const got = partHoverMotionWrites( { looks: [ move(), rested( at ) ], records: [], template: { elements: {} }, rawSnapshot: {}, nodes: [ node ], flat, refOf: () => 'cr-ref-0', mdb, schema } );
		return { got, doc: flat[ 0 ].attributes.sgsMotion };
	};
	const same = run( 'Product>Head@7#0/49#0', lifted() );
	assert.equal( same.doc.elements.root, undefined );
	assert.equal( same.doc.elements[ PART ].hover.state.values.translateX, -3 );
	const painted = lifted();
	painted.sgsMotion.elements.root.hover.state.values.paintDuration = 200;
	assert.deepEqual( run( 'Product>Head@7#0/49#0', painted ).doc.elements.root.hover.state.values, { paintDuration: 200 }, 'the root keeps its paint timing' );
	const other = run( 'Product>Head@7#0/50#0', lifted() );
	assert.equal( other.doc.elements.root.hover.state.values.translateX, -3, 'a part that is another element leaves the root its move' );
} );

test( 'MUST FAIL: a part name that stands for two elements is not saved on the movement panel: the row stays for the CSS writer', () => {
	const node = { index: 0, name: 'sgs/account', targets: [] };
	const run = ( part ) => {
		const row = move( { block: 'sgs/account', part } );
		const flat = [ { name: 'sgs/account', attributes: {} } ];
		const got = partHoverMotionWrites( { looks: [ row ], records: [], template: { elements: {} }, rawSnapshot: {}, nodes: [ node ], flat, refOf: () => 'cr-ref-0', mdb, schema } );
		return { got, row, doc: flat[ 0 ].attributes.sgsMotion };
	};
	// The draft's card move is read on an order's card in the list; the panel's cardBox moves the account details cards.
	const other = run( 'cardBox' );
	assert.deepEqual( [ other.got.writes, other.doc, other.got.taken.size ], [ [], undefined, 0 ] );
	assert.match( other.got.notes[ 0 ], /does not reach the element/ );
	// A part whose two names are the one element is saved as before.
	const same = run( 'heading' );
	assert.equal( same.doc.elements.heading.hover.state.values.translateX, -3 );
	assert.ok( same.got.taken.has( same.row ) );
} );

test( 'MUST FAIL: the root gives its move up only to a part that holds it; a shared part that cannot takes no rule where the root makes its move', () => {
	const node = { index: 0, name: 'sgs/account', targets: [], node: { draftRef: { tpl: 'Root>Head@7#0/49#0' } } };
	const run = ( rootMove ) => {
		// The movement panel's cardBox does not reach the element the move was read on, so the part cannot hold it.
		const row = move( { block: 'sgs/account', part: 'cardBox', at: [ 'Account>Head@7#0/49#0' ] } );
		const flat = [ { name: 'sgs/account', attributes: { sgsMotion: { v: 1, elements: { root: { hover: { state: { values: rootMove } } } } } } } ];
		const got = partHoverMotionWrites( { looks: [ row ], records: [], template: { elements: {} }, rawSnapshot: {}, nodes: [ node ], flat, refOf: () => 'cr-ref-0', mdb, schema } );
		return { got, row, root: flat[ 0 ].attributes.sgsMotion.elements.root };
	};
	const same = run( { translateX: -3, translateY: -3 } );
	assert.equal( same.root.hover.state.values.translateX, -3, 'the root keeps its move' );
	assert.equal( same.got.writes.length, 0 );
	assert.ok( same.got.taken.has( same.row ), 'no rule repeats it on the part' );
	// Another move than the root's is left to the CSS writer.
	const differs = run( { translateX: -8, translateY: -8 } );
	assert.equal( differs.got.taken.size, 0 );
} );

test( 'MUST FAIL: a move given to a part is recorded on its write, for the CSS writer', () => {
	const node = { index: 0, name: 'sgs/buybox', targets: [], node: { draftRef: { tpl: 'Root>Head@7#0/49#0' } } };
	const flat = [ { name: 'sgs/buybox', attributes: { sgsMotion: { v: 1, elements: { root: { hover: { state: { values: { translateX: -3, translateY: -3 } } } } } } } } ];
	const got = partHoverMotionWrites( { looks: [ move( { at: [ 'Product>Head@7#0/49#0' ] } ) ], records: [], template: { elements: {} }, rawSnapshot: {}, nodes: [ node ], flat, refOf: () => 'cr-ref-0', mdb, schema } );
	assert.deepEqual( [ got.writes[ 0 ].holdsMove.part, got.writes[ 0 ].holdsMove.element ], [ PART, '>Head@7#0/49#0' ] );
} );

