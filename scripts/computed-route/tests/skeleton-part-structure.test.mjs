// The structure that tells a block's parts apart where the draft nests or orders them its own way (lib/skeleton-part-pairing.mjs):
// wrapper levels, the order two sides draw the same parts in, boxes told by what they hold, and what a lost button holds.
// The shapes are a block's parts and a draft's elements cut down to what decides.
// Run: node tools/run-tests.mjs tests/skeleton-part-structure.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pairAbsorbed, partModel } from '../lib/skeleton-part-pairing.mjs';

const at = ( tag, extra = {} ) => ( { 1440: { _tag: tag, _position: 'static', width: 'auto', display: 'block', 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-width': '0px', ...extra } } );
const el = ( n, tag, kids = [], words = '', x = {} ) => ( { key: String( n ).includes( '#' ) ? `Root/${ n }` : `Root/${ n }#0`, tag, kids, field: x.field ?? null, words, attrs: {}, visible: { 1440: true }, position: { 1440: 'static' }, box: { 1440: { w: x.w ?? 100, h: 40 } } } );
const all = ( e ) => e.kids.flatMap( ( k ) => [ k, ...all( k ) ] );
const cal = ( elements, bare = [] ) => ( { elements: { '': at( 'div', { width: '400px' } ), ...elements }, text: {}, settings: Object.fromEntries( Object.keys( elements ).filter( ( p ) => ! bare.includes( p ) ).map( ( p, i ) => [ `s${ i }`, { slot: p, property: 'color' } ] ) ) } );
const pair = ( kids, calibration, taken = {} ) => {
	const host = el( 1, 'div', kids, '', { w: 400 } );
	return pairAbsorbed( { host, absorbed: all( host ).map( ( element ) => ( { element, looks: null } ) ), kids: ( e ) => e.kids, calibration, finder: ( e ) => ( { tpl: e.key } ), taken, fieldOf: ( e ) => e.field } );
};
const read = ( ...a ) => Object.fromEntries( Object.entries( pair( ...a ).slots ).map( ( [ p, f ] ) => [ p.replaceAll( '.x__', '' ), f.tpl.replace( 'Root/', '' ) ] ) );

test( 'MUST FAIL: elements the same parts fit, as many as the parts, pair in the order both sides draw them', () => {
	const c = cal( { '.x__cta': at( 'div' ), '.x__cta > .x__all': at( 'a' ), '.x__cta > .x__write': at( 'a' ) } );
	const links = ( n, tags = [ 'a', 'a', 'a' ] ) => [ el( 2, 'div', Array.from( { length: n }, ( _, i ) => el( 3 + i, tags[ i ], [], `Link ${ i }`, { w: 100 + ( 50 * i ) } ) ) ), el( 9, 'img' ) ];
	const two = read( links( 2 ).map( ( e, i ) => ( i ? e : { ...e, kids: e.kids.map( ( k, j ) => ( { ...k, box: { 1440: { w: 100 + ( 50 * j ), h: 40 + ( 20 * j ) } } } ) ) } ) ), c );
	assert.deepEqual( [ two[ 'cta > all' ], two[ 'cta > write' ] ], [ '3#0', '4#0' ] );
	const one = read( links( 1 ), c );
	assert.deepEqual( [ one[ 'cta > all' ], one[ 'cta > write' ] ], [ undefined, undefined ], 'negative control: fewer elements than parts say nothing' );
} );

test( 'MUST FAIL: order says nothing inside a link, between parts of different boxes, or between a loop\'s copies', () => {
	const link = cal( { '.x__link': at( 'a' ), '.x__link > .x__ornament': at( 'span' ), '.x__link > .x__text': at( 'span' ) } );
	assert.equal( read( [ el( 2, 'a', [ el( 3, 'span', [], 'Taster Trio' ), el( 4, 'span', [], '3 for £5' ) ] ), el( 9, 'img' ) ], link )[ 'link > text' ], undefined, 'the label is not the ornament that leads it' );
	const apart = cal( { '.x__a': at( 'div' ), '.x__a > .x__one': at( 'span' ), '.x__b': at( 'div' ), '.x__b > .x__two': at( 'span' ) } );
	assert.deepEqual( read( [ el( 3, 'span', [], 'One word' ), el( 4, 'span', [], 'Two words' ) ], apart ), {}, 'two boxes' );
	const row = ( p ) => `.x__row:nth-of-type(1) > .x__${ p }`;
	const copies = cal( { '.x__row:nth-of-type(1)': at( 'div' ), [ row( 'one' ) ]: at( 'span' ), [ row( 'two' ) ]: at( 'span' ) } );
	assert.deepEqual( read( [ el( '3#0', 'span', [], 'First copy' ), el( '3#1', 'span', [], 'Second copy' ) ], copies ), {}, 'two copies of one element' );
} );

test( 'MUST FAIL: the box round a box and something else is the part round that box\'s part', () => {
	const c = cal( { '.x__row': at( 'div' ), '.x__row > .x__group': at( 'div' ), '.x__row > .x__group > .x__price': at( 'span' ), '.x__note': at( 'p' ) } );
	const price = el( 4, 'span', [], '£139', { field: 'price' } );
	const got = read( [ el( 9, 'img' ), el( 2, 'div', [ el( 3, 'div', [ price, el( 5, 'img' ) ] ), el( 6, 'img' ) ] ) ], c );
	assert.deepEqual( [ got.row, got[ 'row > group' ] ], [ '2#0', '3#0' ] );
	const only = read( [ el( 9, 'img' ), el( 2, 'div', [ el( 3, 'div', [ price, el( 5, 'img' ) ] ) ] ) ], c );
	assert.deepEqual( [ only.row, only[ 'row > group' ] ], [ undefined, '2#0' ], 'negative control: a box round nothing but another box is the same box' );
	const lone = read( [ el( 9, 'img' ), el( 3, 'div', [ price, el( 5, 'img' ) ] ) ], c );
	assert.deepEqual( [ lone.row, lone[ 'row > group' ] ], [ undefined, '3#0' ], 'negative control: one box is the tightest part' );
} );

test( 'MUST FAIL: a box is no part whose content stands outside it, and of two boxes claiming a part the one holding its content is it', () => {
	const c = cal( { '.x__row': at( 'div' ), '.x__row > .x__title': at( 'span' ), '.x__row > .x__tag': at( 'span' ), '.x__rating': at( 'div' ), '.x__rating > .x__stars': at( 'span' ), '.x__rating > .x__score': at( 'span' ) } );
	const got = read( [ el( 2, 'span', [], 'Aviator', { field: 'title' } ), el( 3, 'div', [ el( 4, 'span', [], '★★★★★' ), el( 5, 'span', [], '4.9 of 41' ) ] ) ], c );
	assert.deepEqual( got, { 'row > title': '2#0', rating: '3#0', 'rating > stars': '4#0', 'rating > score': '5#0' } );
	const list = cal( { '.x__slider': at( 'div' ), '.x__slider > .x__list': at( 'div' ), '.x__slider > .x__list > .x__quote': at( 'p' ), '.x__slider > .x__foot': at( 'p' ) } );
	const r = read( [ el( 9, 'img' ), el( 2, 'div', [ el( 3, 'div', [ el( 4, 'p', [], 'Lovely service', { field: 'quote' } ) ] ), el( 5, 'div', [ el( 6, 'i' ), el( 7, 'i' ) ] ) ] ) ], list );
	assert.equal( r[ 'slider > list' ], '3#0' );
} );

test( 'MUST FAIL: a box whose placed contents all lie outside a part is drawn flat, and a box round a picture is no part of words', () => {
	const c = cal( { '.x__head': at( 'div' ), '.x__head > .x__author': at( 'span' ), '.x__head > .x__meta': at( 'span' ), '.x__head > .x__avatar': at( 'div' ), '.x__head > .x__avatar > .x__initials': at( 'span' ), '.x__head > .x__avatar > .x__ring': at( 'span' ) } );
	const names = el( 4, 'div', [ el( 5, 'span', [], 'Anonymous M.', { field: 'author' } ), el( 6, 'span', [], '6 reviews', { field: 'meta' } ) ] );
	const got = pair( [ el( 9, 'img' ), el( 2, 'div', [ names, el( 7, 'i' ) ] ) ], c );
	assert.equal( got.slots[ '.x__head' ]?.tpl, 'Root/2#0' );
	assert.equal( got.slots[ '.x__head > .x__avatar' ], undefined );
	assert.ok( got.flat.some( ( f ) => 'Root/4#0' === f.key ), 'the block draws the names\' wrapper flat' );
	const logo = pair( [ el( 9, 'img' ), el( 2, 'div', [ el( 5, 'span', [], 'Anonymous M.', { field: 'author' } ), el( 7, 'div', [ el( 8, 'img' ) ] ) ] ) ], c );
	assert.equal( logo.slots[ '.x__head > .x__avatar' ], undefined, 'a logo\'s holder' );
} );

test( 'MUST FAIL: a box is the part whose own children are the same mix of kinds; a mix of one kind says nothing', () => {
	const c = cal( { '.x__main': at( 'div' ), '.x__main > .x__text': at( 'div' ), '.x__main > .x__text > .x__source': at( 'p' ), '.x__main > .x__text > .x__row': at( 'div' ), '.x__main > .x__text > .x__row > .x__b1': at( 'b' ), '.x__main > .x__text > .x__row > .x__b2': at( 'b' ), '.x__main > .x__by': at( 'div' ), '.x__main > .x__by > .x__s1': at( 'span' ), '.x__main > .x__by > .x__s2': at( 'span' ) } );
	const box = ( second ) => [ el( 9, 'img' ), el( 2, 'div', [ el( 8, 'img' ), el( 3, 'div', [ el( 4, 'p', [], 'Google Reviews' ), second ] ) ] ) ];
	const held = { '.x__main': { tpl: 'Root/2#0' } };
	assert.equal( read( box( el( 5, 'div', [ el( 6, 'b', [], 'Four seven' ), el( 7, 'i' ) ] ) ), c, held )[ 'main > text' ], '3#0' );
	assert.equal( read( box( el( 5, 'p', [], 'Fifteen reviews' ) ), c, held )[ 'main > by' ], undefined, 'negative control: two words fit several boxes of words' );
} );

test( 'MUST FAIL: a list\'s written-out items are its repeated part, and a number typed in an item is its number, never a drawn layer', () => {
	const s = ( k, p = '' ) => `.x__step:nth-of-type(${ k })${ p }`;
	const c = cal( Object.fromEntries( [ 1, 2 ].flatMap( ( k ) => [ [ s( k ), at( 'li' ) ], [ s( k, ' > .x__number' ), at( 'span', { 'background-color': 'rgb(1, 2, 3)' } ) ], [ s( k, '::after' ), { 1440: { width: '2px' } } ], [ s( k, ' > .x__body' ), at( 'p' ) ] ] ) ) );
	const item = ( n ) => el( n, 'li', [ el( n + 1, 'span', [], String( n / 10 ) ) ], 'Pick a frame' );
	const got = read( [ item( 10 ), item( 20 ) ], c );
	assert.deepEqual( [ 1, 2 ].map( ( k ) => got[ s( k, ' > .x__number' ).replaceAll( '.x__', '' ) ] ), [ '11#0', '21#0' ] );
} );

test( 'MUST FAIL: what a button with no part of its own holds is no part outside it; a button already read keeps its words', () => {
	const c = cal( { '.x__tag': at( 'span', { 'background-color': 'rgb(1, 2, 3)' } ) } );
	assert.deepEqual( read( [ el( 2, 'button', [ el( 3, 'svg' ) ] ), el( 9, 'img' ) ], c ), {}, 'a wishlist heart' );
	assert.deepEqual( read( [ el( 3, 'svg' ), el( 9, 'img' ) ], c ), { tag: '3#0' }, 'negative control: the same drawing outside a button' );
	const two = cal( { '.x__go': at( 'button' ), '.x__back': at( 'button' ), '.x__back > .x__arrow': at( 'svg' ) } );
	assert.equal( read( [ el( 2, 'button', [ el( 3, 'svg' ) ] ), el( 9, 'img' ) ], two )[ 'back > arrow' ], undefined, 'the icon of a button two parts fit' );
	const held = cal( { '.x__bar': at( 'ul' ), '.x__bar > .x__item': at( 'li' ), '.x__wrap': at( 'div' ), '.x__wrap > .x__burger': at( 'button' ), '.x__wrap > .x__burger > .x__label': at( 'span' ) } );
	assert.equal( read( [ el( 2, 'button', [ el( 3, 'span', [], 'Menu' ) ] ), el( 9, 'img' ) ], held, { '.x__bar': { tpl: 'Root/1#0' }, '.x__wrap > .x__burger': { tpl: 'Root/2#0' } } )[ 'wrap > burger > label' ], '3#0', 'the host is read as the bar, and the burger beside it keeps its label' );
} );

test( 'MUST FAIL: a part holding only a link in its words is a words part, and a bare tag no setting paints is sample content', () => {
	const parts = { '.x__body': at( 'div' ), '.x__body > p': at( 'p' ), '.x__body > .x__description': at( 'div' ), '.x__body > .x__description > a': at( 'a', { display: 'inline' } ) };
	assert.equal( partModel( { '': at( 'div' ), ...parts } ).groups.get( '.x__body > .x__description' ).kind, 'words' );
	const body = [ el( 9, 'img' ), el( 2, 'div', [ el( 3, 'p', [], 'A giant cookie' ), el( 4, 'img' ) ] ) ];
	assert.equal( read( body, cal( parts, [ '.x__body > p' ] ), { '.x__body': { tpl: 'Root/2#0' } } )[ 'body > description' ], '3#0' );
	assert.equal( read( body, cal( parts ), { '.x__body': { tpl: 'Root/2#0' } } )[ 'body > description' ], undefined, 'negative control: a bare tag with a setting is a part' );
} );
