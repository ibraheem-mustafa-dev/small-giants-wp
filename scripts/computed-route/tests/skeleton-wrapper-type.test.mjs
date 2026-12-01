// lib/skeleton-part-pairing.mjs: a wrapper with no words of its own round the words of two or more elements owns no typography (the
// type read at it is whichever of those words comes first), so it is never paired to a part whose settings carry typography. On the
// gifts draft a product card's body (padding and a column of the title, the description, the price and the button) had been paired
// to the card's description part, and Fill set the description in the title's type (22px serif). The real shape is the fixture: two
// tiles of the draft's skeleton inventory and the card's parts in the client's site look. A wrapper round one words element still
// takes the typographic part that element's words are (negative control).
// Run: node tools/run-tests.mjs tests/skeleton-wrapper-type.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { typedSlots } from '../lib/skeleton-part-pairing.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const db = openDb();
const facts = () => loadFacts( { db, client: 'eye-care-ward-end', repo: REPO, siteName: 'Acme' } );
const BLOCK = 'sgs/product-card';
const BODY = '.sgs-product-card__body';
const DESC = '.sgs-product-card__body > .sgs-product-card__description';
const is = ( b, yes, no ) => ( BLOCK === b ? yes : no );
const inv = ( elements ) => ( { generated: 'test', source: 'test', root: 'div', keyFormat: 'tpl', checks: { duplicateKeys: 0 }, elements } );
const CARRIED = { logo: () => null, menu: () => null, items: () => ( {} ), attribute: () => null, product: ( id ) => ( { id: 300 + id.length } ) };
const cards = ( tree, out = [] ) => {
	for ( const n of tree ) {
		BLOCK === n.name && out.push( n );
		cards( n.innerBlocks || [], out );
	}
	return out;
};
const propose = ( elements, cal, products ) => proposeSkeleton( { inventory: inv( elements ), facts: facts(), surface: 'test', db, products, carried: CARRIED,
	calSettings: ( b ) => is( b, cal.parts.settings, {} ), calKeys: ( b ) => is( b, cal.keys ?? Object.keys( cal.parts.elements ), [] ), calTags: ( b ) => is( b, cal.tags ?? {}, {} ), calParts: ( b ) => is( b, cal.parts, null ) } );

test( 'MUST FAIL: the gifts card body, a wrapper round the title, description and price, is the card\'s body part and never its description part', () => {
	const fx = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'skeleton-wrapper-type', 'gifts-card-tiles.json' ), 'utf8' ) );
	const { skeleton } = propose( fx.elements, fx.cal, [ { draftId: 'zookies', name: 'Zookies', brand: null }, { draftId: 'trial', name: 'Taster Trio', brand: null } ] );
	const slots = cards( skeleton ).map( ( n ) => n.draftSlots || {} );
	assert.equal( slots.length, 2 );
	assert.deepEqual( slots.map( ( s ) => s[ DESC ] ?? null ), [ null, null ], 'no description read at the body wrapper' );
	assert.deepEqual( slots.map( ( s ) => s[ BODY ]?.tpl ), [ 'Root>ProductCard@40#0/4#0', 'Root>ProductCard@40#1/4#0' ], 'the body wrapper is the body part' );
} );

// A card whose description is a wrapper round one paragraph: the wrapper's type is that paragraph's, so it is the description part.
const num = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const place = ( x, y, w = 300, h = 100 ) => ( { 375: { x, y, w, h }, 768: { x, y, w, h }, 1440: { x, y, w, h } } );
const el = ( key, parentKey, tag, words = '', x = {} ) => ( { key, parentKey, depth: 1, tag, template: x.template || 'Root', tpl: num( key ), attrs: x.style ? { style: x.style } : {}, words, allText: words, membership: [ ...( x.loop ? [ { kind: 'sc-for', list: '{{ featured }}', as: 'p', tpl: String( x.loop ) } ] : [] ), ...( x.imported ? [ { kind: 'inside-import', template: x.template } ] : [] ) ], srcTag: tag, srcOwnText: words, snippet: `<${ tag }>${ words }</${ tag }>`, box: x.box || place( 0, 100 ), visible: { 375: true, 768: true, 1440: true }, display: 'block', flexDirection: 'row', screenshots: {}, ...( x.type ? { resolved: { 375: x.type, 768: x.type, 1440: x.type } } : {} ) } );

test( 'negative control: a wrapper round one paragraph takes the description part its words are', () => {
	const C = { template: 'Card', imported: true };
	const TILES = [ [ 'Aviator Classic', '£139' ], [ 'Holbrook', '£119' ] ];
	const elements = [ el( 'Root/1#0', null, 'div' ), el( 'Root/3#0', 'Root/1#0', 'div' ), ...TILES.flatMap( ( [ name, price ], i ) => [
		el( `Root/4#${ i }`, 'Root/3#0', 'div', '', { loop: 5, box: place( i * 320, 200, 300, 440 ) } ),
		el( `Root>Card@4#${ i }/0#0`, `Root/4#${ i }`, 'div', '', { ...C, style: 'border:2px solid #000', box: place( i * 320, 200, 300, 440 ) } ),
		el( `Root>Card@4#${ i }/1#0`, `Root>Card@4#${ i }/0#0`, 'span', 'Best seller', { ...C, box: place( i * 320, 200, 300, 200 ) } ),
		el( `Root>Card@4#${ i }/4#0`, `Root>Card@4#${ i }/0#0`, 'div', '', { ...C, box: place( i * 320 + 18, 448, 264, 40 ) } ),
		el( `Root>Card@4#${ i }/7#0`, `Root>Card@4#${ i }/4#0`, 'p', 'A mix of cookies, gift-boxed.', { ...C, style: 'font-size:15px', box: place( i * 320 + 18, 448, 264, 40 ) } ),
		el( `Root>Card@4#${ i }/8#0`, `Root>Card@4#${ i }/0#0`, 'span', price, { ...C, box: place( i * 320 + 18, 500, 100, 24 ) } ),
		el( `Root>Card@4#${ i }/9#0`, `Root>Card@4#${ i }/0#0`, 'a', name, { ...C, box: place( i * 320 + 18, 520, 100, 24 ) } ),
	] ) ];
	const P = `${ DESC } > p`;
	const settings = { descFontSize: { slot: DESC, slots: [ DESC ], property: 'font-size' }, descTextFontSize: { slot: P, slots: [ P ], property: 'font-size' } };
	const parts = { elements: { '': { 1440: { _tag: 'div' } }, [ DESC ]: { 1440: { _tag: 'div', 'font-size': '15px' } }, [ P ]: { 1440: { _tag: 'p', 'font-size': '15px' } } }, parts: {}, settings, text: {} };
	const { skeleton } = propose( elements, { parts, keys: [ '', DESC, P ], tags: { '': 'div', [ DESC ]: 'div', [ P ]: 'p' } }, TILES.map( ( [ name ], i ) => ( { draftId: String( i + 1 ), name, brand: null } ) ) );
	assert.deepEqual( cards( skeleton ).map( ( n ) => n.draftSlots?.[ DESC ]?.tpl ), [ 'Root>Card@4#0/4#0', 'Root>Card@4#1/4#0' ] );
} );

// The card of the negative control with the description wrapper holding `inside(i)` (elements under `Root>Card@4#i/4#0`).
const BODY15 = { 'font-size': '15px', 'font-weight': '400', 'line-height': '22px' };
const TITLE22 = { 'font-size': '22px', 'font-weight': '400', 'line-height': '25px' };
function descCard( inside ) {
	const C = { template: 'Card', imported: true };
	const TILES = [ [ 'Aviator Classic', '£139' ], [ 'Holbrook', '£119' ] ];
	const elements = [ el( 'Root/1#0', null, 'div' ), el( 'Root/3#0', 'Root/1#0', 'div' ), ...TILES.flatMap( ( [ name, price ], i ) => [
		el( `Root/4#${ i }`, 'Root/3#0', 'div', '', { loop: 5, box: place( i * 320, 200, 300, 440 ) } ),
		el( `Root>Card@4#${ i }/0#0`, `Root/4#${ i }`, 'div', '', { ...C, style: 'border:2px solid #000', box: place( i * 320, 200, 300, 440 ) } ),
		el( `Root>Card@4#${ i }/1#0`, `Root>Card@4#${ i }/0#0`, 'span', 'Best seller', { ...C, box: place( i * 320, 200, 300, 200 ) } ),
		el( `Root>Card@4#${ i }/4#0`, `Root>Card@4#${ i }/0#0`, 'div', '', { ...C, box: place( i * 320 + 18, 448, 264, 40 ) } ),
		...inside( i, C ),
		el( `Root>Card@4#${ i }/8#0`, `Root>Card@4#${ i }/0#0`, 'span', price, { ...C, box: place( i * 320 + 18, 500, 100, 24 ) } ),
		el( `Root>Card@4#${ i }/9#0`, `Root>Card@4#${ i }/0#0`, 'a', name, { ...C, box: place( i * 320 + 18, 520, 100, 24 ) } ),
	] ) ];
	const P = `${ DESC } > p`;
	const settings = { descFontSize: { slot: DESC, slots: [ DESC ], property: 'font-size' }, descTextFontSize: { slot: P, slots: [ P ], property: 'font-size' } };
	const parts = { elements: { '': { 1440: { _tag: 'div' } }, [ DESC ]: { 1440: { _tag: 'div', 'font-size': '15px' } }, [ P ]: { 1440: { _tag: 'p', 'font-size': '15px' } } }, parts: {}, settings, text: {} };
	const { skeleton } = propose( elements, { parts, keys: [ '', DESC, P ], tags: { '': 'div', [ DESC ]: 'div', [ P ]: 'p' } }, TILES.map( ( [ name ], i ) => ( { draftId: String( i + 1 ), name, brand: null } ) ) );
	return cards( skeleton ).map( ( n ) => n.draftSlots?.[ DESC ]?.tpl ?? null );
}
const WRAPPERS = [ 'Root>Card@4#0/4#0', 'Root>Card@4#1/4#0' ];
const under = ( i, n ) => `Root>Card@4#${ i }/${ n }#0`;

test( 'MUST FAIL: a description wrapper round two paragraphs in one type, or round a paragraph holding a link, is still the description part', () => {
	const twoParas = descCard( ( i, C ) => [
		el( under( i, 7 ), under( i, 4 ), 'p', 'A mix of cookies, gift-boxed.', { ...C, type: BODY15, box: place( i * 320 + 18, 448, 264, 20 ) } ),
		el( under( i, 6 ), under( i, 4 ), 'p', 'Ships in two days.', { ...C, type: BODY15, box: place( i * 320 + 18, 470, 264, 20 ) } ),
	] );
	assert.deepEqual( twoParas, WRAPPERS, 'two paragraphs in the same type' );
	const linked = descCard( ( i, C ) => [
		el( under( i, 7 ), under( i, 4 ), 'p', 'Gift-boxed,', { ...C, type: BODY15, box: place( i * 320 + 18, 448, 264, 40 ) } ),
		el( under( i, 6 ), under( i, 7 ), 'a', 'see sizes', { ...C, type: { ...BODY15, 'font-weight': '700' }, box: place( i * 320 + 100, 448, 80, 20 ) } ),
	] );
	assert.deepEqual( linked, WRAPPERS, 'a bold link inside the paragraph is a run of it, not a second element in another type' );
} );

test( 'negative control: a wrapper round words in two types (a title above the description) is never the description part', () => {
	const mixed = descCard( ( i, C ) => [
		el( under( i, 6 ), under( i, 4 ), 'h3', 'Gift box', { ...C, type: TITLE22, box: place( i * 320 + 18, 448, 264, 20 ) } ),
		el( under( i, 7 ), under( i, 4 ), 'p', 'A mix of cookies, gift-boxed.', { ...C, type: BODY15, box: place( i * 320 + 18, 470, 264, 20 ) } ),
	] );
	assert.ok( ! WRAPPERS.some( ( w ) => mixed.includes( w ) ), JSON.stringify( mixed ) );
} );

test( 'MUST FAIL: a part is typographic by a resting setting of a type property, read from `properties` as from `property`', () => {
	const D = '.x__description';
	assert.deepEqual( [ ...typedSlots( { a: { slot: D, property: 'font-size' } } ) ], [ D ] );
	assert.deepEqual( [ ...typedSlots( { a: { slot: D, properties: [ 'font-size', 'line-height' ] } } ) ], [ D ], 'a setting listing its properties' );
	assert.deepEqual( [ ...typedSlots( { a: { slot: D, property: 'color', state: 'hover' } } ) ], [], 'a hover colour is no resting type' );
	assert.deepEqual( [ ...typedSlots( { a: { slot: D, property: 'color', state: 'current' } } ) ], [ D ], 'the current state rests' );
	assert.deepEqual( [ ...typedSlots( { a: { slot: D, property: 'padding-top' } } ) ], [] );
} );
