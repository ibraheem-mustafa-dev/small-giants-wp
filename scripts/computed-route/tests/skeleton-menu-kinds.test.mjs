// A repeated item pairs with the block's item of its own kind (lib/skeleton-part-pairing.mjs::itemKinds): a menu's look draws plain
// links and items that open a panel at fixed positions, and a draft draws them at its own. The shapes are a drawer menu's look and a
// draft menu cut down to what decides.
// Run: node tools/run-tests.mjs tests/skeleton-menu-kinds.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { itemKinds, pairAbsorbed, partModel } from '../lib/skeleton-part-pairing.mjs';
import { childSlots } from '../lib/skeleton-child-slots.mjs';

const at = ( tag, extra = {} ) => ( { 1440: { _tag: tag, _position: 'static', width: 'auto', display: 'block', 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-width': '0px', ...extra } } );
const el = ( key, tag, kids = [], words = '', x = {} ) => ( { key: `Root/${ key }`, tag, kids, words, field: x.field ?? null, attrs: { style: x.style ?? '' }, visible: { 1440: ! x.hidden }, position: { 1440: 'static' }, box: { 1440: { w: 100, h: 40 } } } );
const all = ( e ) => e.kids.flatMap( ( k ) => [ k, ...all( k ) ] );
const finder = ( e ) => ( { tpl: e.key } );
const short = ( slots ) => Object.fromEntries( Object.entries( slots ).map( ( [ p, f ] ) => [ p.replaceAll( ':nth-of-type', '' ), f.tpl.replace( 'Root/', '' ) ] ) );

// The look: items 1, 2 and 4 are plain links, item 3 opens a submenu. `link` gives a link and what it draws.
const I = ( k ) => `.item:nth-of-type(${ k })`;
const link = ( p ) => ( { [ p ]: at( 'a' ), [ `${ p } > .orn` ]: at( 'span' ), [ `${ p } > .orn::before` ]: { 1440: { width: 'auto' } }, [ `${ p } > .text` ]: at( 'span' ) } );
const badge = at( 'span', { 'background-color': 'rgb(1, 2, 3)' } );
const LOOK = {
	'': at( 'nav' ),
	[ I( 1 ) ]: at( 'li' ), ...link( `${ I( 1 ) } > .link` ),
	[ I( 2 ) ]: at( 'li' ), ...link( `${ I( 2 ) } > .link` ), [ `${ I( 2 ) } > .link > .badge` ]: badge,
	[ I( 3 ) ]: at( 'li' ), [ `${ I( 3 ) } > .row` ]: at( 'div' ), ...link( `${ I( 3 ) } > .row > .link` ),
	[ `${ I( 3 ) } > .row > .acc` ]: at( 'details' ), [ `${ I( 3 ) } > .row > .acc > .sum` ]: at( 'summary', { _position: 'absolute' } ), [ `${ I( 3 ) } > .row > .acc > .sum > .caret` ]: at( 'span' ), [ `${ I( 3 ) } > .row > .acc > .sum > .caret > svg` ]: at( 'svg' ),
	[ I( 4 ) ]: at( 'li' ), ...link( `${ I( 4 ) } > .link` ), [ `${ I( 4 ) } > .link > .badge` ]: badge,
};
const cal = ( elements, without = /^$|::|sum$|svg$/ ) => ( { elements, text: {}, settings: Object.fromEntries( Object.keys( elements ).filter( ( p ) => ! without.test( p ) ).map( ( p, i ) => [ `s${ i }`, { slot: p, property: 'background-color' } ] ) ) } );

// A draft item: a wrapper round its button (a number, a label, a ring); an item that opens holds a turning caret in the ring and a
// hidden panel after the button.
const TURNS = 'transform: rotate(0deg); transition: transform 0.4s;';
const item = ( i, opens, { panel = opens, caret = opens } = {} ) => el( `2#${ i }`, 'div', [
	el( `3#${ i }`, 'button', [ el( `4#${ i }`, 'span', [], `0${ i + 1 }`, { field: 'num' } ), el( `5#${ i }`, 'span', [], `Label ${ 'abcdef'[ i ] }`, { field: 'label' } ), el( `6#${ i }`, 'span', caret ? [ el( `7#${ i }`, 'span', [], '', { style: TURNS } ) ] : [] ) ] ),
	...( panel ? [ el( `8#${ i }`, 'div', [ el( `9#${ i }`, 'a', [], 'Inside', { hidden: true } ) ], '', { hidden: true } ) ] : [] ),
] );
const pair = ( kinds, { elements = LOOK, taken = {}, onePerLoop = true, calibration = cal( elements ) } = {} ) => {
	const host = el( '1#0', 'nav', kinds.map( ( k, i ) => ( 'object' === typeof k ? item( i, false, k ) : item( i, k ) ) ) );
	return pairAbsorbed( { host, absorbed: all( host ).map( ( element ) => ( { element, looks: null } ) ), kids: ( e ) => e.kids, calibration, finder, taken, onePerLoop, fieldOf: ( e ) => e.field } );
};

test( 'MUST FAIL: each draft item is read at the block\'s item of its kind, whatever their places', () => {
	const got = short( pair( [ false, true, true, true, true, false ] ).slots );
	assert.deepEqual( [ 1, 2, 4 ].map( ( k ) => got[ `.item(${ k }) > .link` ] ), [ '3#0', '3#5', undefined ], 'two plain items fill the first two plain places' );
	assert.equal( got[ '.item(3) > .row > .link' ], '3#1', 'the first item that opens, though it is the draft\'s second' );
	assert.equal( got[ '.item(3) > .row' ], '2#1' );
} );

test( 'MUST FAIL: a ring round the caret is the summary\'s caret, and a plain item\'s ring is never a badge', () => {
	const got = short( pair( [ false, true, true, false ] ).slots );
	assert.equal( got[ '.item(3) > .row > .acc > .sum > .caret' ], '6#1' );
	assert.ok( ! Object.keys( got ).some( ( p ) => p.endsWith( '.badge' ) ), JSON.stringify( got ) );
} );

test( 'MUST FAIL: a number typed beside a row\'s label is the part that counts the rows, and the label the other', () => {
	const got = short( pair( [ false, true ] ).slots );
	assert.deepEqual( [ got[ '.item(1) > .link > .orn' ], got[ '.item(1) > .link > .text' ] ], [ '4#0', '5#0' ] );
	assert.deepEqual( [ got[ '.item(3) > .row > .link > .orn' ], got[ '.item(3) > .row > .link > .text' ] ], [ '4#1', '5#1' ] );
	const plain = Object.fromEntries( Object.entries( LOOK ).filter( ( [ p ] ) => ! p.endsWith( '::before' ) ) );
	const none = short( pair( [ false, true ], { elements: plain } ).slots );
	assert.equal( none[ '.item(1) > .link > .orn' ], undefined, 'negative control: a part with no counting layer is not the count' );
	const after = Object.fromEntries( Object.entries( LOOK ).map( ( [ p, v ] ) => [ p.replace( '::before', '::after' ), v ] ) );
	assert.equal( short( pair( [ false, true ], { elements: after } ).slots )[ '.item(1) > .link > .orn' ], undefined, 'negative control: a layer drawn after a part is not the count' );
} );

test( 'a draft of one kind fills that kind\'s places only, and a look of one kind pairs by place (negative controls)', () => {
	const got = short( pair( [ false, false, false ] ).slots );
	assert.deepEqual( [ 1, 2, 4 ].map( ( k ) => got[ `.item(${ k }) > .link` ] ), [ '3#0', '3#1', '3#2' ] );
	assert.ok( ! Object.keys( got ).some( ( p ) => p.startsWith( '.item(3) > ' ) ), 'nothing is read at the item that opens' );
	const one = Object.fromEntries( Object.entries( LOOK ).filter( ( [ p ] ) => ! p.startsWith( I( 3 ) ) ) );
	const same = short( pair( [ false, true, false, true ], { elements: one } ).slots );
	assert.deepEqual( [ 1, 2, 4 ].map( ( k ) => same[ `.item(${ k }) > .link` ] ), [ '3#0', '3#1', '3#3' ] );
} );

test( 'MUST FAIL: a hidden panel alone, or a caret alone, makes an item one that opens', () => {
	for ( const how of [ { panel: true, caret: false }, { panel: false, caret: true } ] ) {
		assert.equal( short( pair( [ false, how ] ).slots )[ '.item(3) > .row > .link' ], '3#1', JSON.stringify( how ) );
	}
} );

test( 'MUST FAIL: a plain item already read leaves the items that open to be read', () => {
	const got = short( pair( [ false, true, false ], { taken: { [ `${ I( 1 ) } > .link` ]: { tpl: 'Root/3#0' } } } ).slots );
	assert.equal( got[ '.item(3) > .row > .link' ], '3#1' );
	assert.equal( got[ '.item(2) > .link' ], undefined, 'the plain items stand for each other' );
} );

test( 'itemKinds: an item opens when it draws a disclosure or a part never displayed that holds parts', () => {
	const none = at( 'div', { display: 'none' } );
	const look = { [ I( 1 ) ]: at( 'li' ), [ `${ I( 1 ) } > .link` ]: at( 'a' ), [ `${ I( 1 ) } > .dot` ]: none, [ I( 2 ) ]: at( 'li' ), [ `${ I( 2 ) } > .mega` ]: none, [ `${ I( 2 ) } > .mega > p` ]: at( 'p' ) };
	const k = itemKinds( look );
	assert.deepEqual( k.copies( `${ I( 1 ) } > .link` ), { opens: [ 2 ], plain: [ 1 ] }, 'a hidden dot with nothing in it opens nothing' );
	assert.deepEqual( [ ...k.of( '.item:nth-of-type(n) > .mega > .new' ) ], [ true ], 'a part the default look lacks is drawn where the part round it is' );
	assert.equal( itemKinds( { [ I( 1 ) ]: at( 'li' ), [ I( 2 ) ]: at( 'li' ) } ).copies( I( 1 ) ), null );
} );

test( 'MUST FAIL: a repeated part some item draws as a link is a link, though its first item has no address', () => {
	assert.equal( partModel( { '': at( 'nav' ), [ `${ I( 1 ) } > .link` ]: at( 'span' ), [ `${ I( 1 ) } > .link > .text` ]: at( 'span' ), [ `${ I( 2 ) } > .link` ]: at( 'a' ) } ).groups.get( '.item:nth-of-type(n) > .link' ).kind, 'control' );
	assert.equal( partModel( { '': at( 'nav' ), [ `${ I( 1 ) } > .link` ]: at( 'a' ), [ `${ I( 2 ) } > .link` ]: at( 'span' ) } ).groups.get( '.item:nth-of-type(n) > .link' ).kind, 'control' );
} );

test( 'MUST FAIL: a menu item that only wraps its button is read at the button; one holding two is read itself', () => {
	const run = ( it ) => childSlots( { cfg: { resting: 'colour' }, items: [ it ], m: { kids: ( e ) => e.kids }, finder, settings: { colour: { slot: '.link' } } } ).slots[ '.link' ].tpl;
	assert.equal( run( item( 0, true ) ), 'Root/3#0', 'the links of its hidden panel are not its own' );
	assert.equal( run( el( '2#0', 'li', [ el( '3#0', 'a' ), el( '4#0', 'button' ) ] ) ), 'Root/2#0', 'negative control' );
	assert.equal( run( el( '2#0', 'a', [ el( '3#0', 'button' ) ] ) ), 'Root/2#0', 'negative control: the item is the link' );
} );
