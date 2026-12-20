// A drawer menu whose rows end in chips of two backgrounds: the first look is the block's own, the next is tone a. propose sets the tone
// per item identifier (lib/skeleton-item-tones.mjs) and Fill writes the tone's colours (lib/fill-item-tones.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { chipRows, toneOfLooks, itemTones } from '../lib/skeleton-item-tones.mjs';
import { itemToneWrites } from '../lib/fill-item-tones.mjs';

const RULE = { block: 'sgs/menu', setting: 'tones', letters: [ 'a', 'b' ], tones: { a: { background: 'bgA', colour: 'fgA' }, b: { background: 'bgB', colour: 'fgB' } } };
const el = ( key, parentKey, tag, words, bg ) => ( { key, parentKey, tag, words, visible: { 375: true }, resolved: { 375: bg ? { 'background-color': bg } : {} }, attrs: {} } );
const inventory = ( chips ) => ( { elements: [
	el( 'nav', null, 'nav' ),
	...chips.flatMap( ( [ label, bg, words ], i ) => [ el( `row${ i }`, 'nav', 'a', label ), ...( bg || undefined !== words ? [ el( `chip${ i }`, `row${ i }`, 'span', words ?? `tag ${ i }`, bg ) ] : [] ) ] ),
] } );
const known = { Shop: 'id:1', Zookies: 'id:2', Trio: 'id:3', Save: 'id:4' };
const YELLOW = 'rgb(249, 207, 110)';
const PINK = 'rgb(249, 213, 211)';

test( 'MUST FAIL: chips of two looks: the first is the block\'s own, the second is tone a, per item identifier', () => {
	const m = inventoryModel( inventory( [ [ 'Shop', null ], [ 'Zookies', null ], [ 'Trio', YELLOW ], [ 'Save', PINK ] ] ) );
	assert.deepEqual( chipRows( { nav: m.byKey.nav, m } ).map( ( r ) => r.look ), [ YELLOW, PINK ] );
	const r = itemTones( { nav: m.byKey.nav, rule: RULE, known, m } );
	assert.deepEqual( r.tones, { 'id:4': 'a' } );
	assert.deepEqual( r.looks, { [ PINK ]: 'a' } );
} );

test( 'negative control: a last child with words and no background, or a painted box with no words, is no chip', () => {
	const m = inventoryModel( inventory( [ [ 'Trio', YELLOW ], [ 'Save', null, 'plain words' ], [ 'Zookies', PINK, '' ] ] ) );
	assert.deepEqual( chipRows( { nav: m.byKey.nav, m } ).map( ( r ) => r.row.key ), [ 'row0' ] );
} );

test( 'negative control: chips that all share one look, and rows without chips, set no tone', () => {
	const m = inventoryModel( inventory( [ [ 'Shop', null ], [ 'Trio', YELLOW ], [ 'Save', YELLOW ] ] ) );
	assert.deepEqual( itemTones( { nav: m.byKey.nav, rule: RULE, known, m } ).tones, {} );
	assert.deepEqual( toneOfLooks( [], RULE ), {} );
} );

test( 'a look beyond the letters have no tone', () => {
	assert.deepEqual( toneOfLooks( [ { look: 'x' }, { look: 'y' }, { look: 'z' } ], { letters: [ 'a' ] } ), { y: 'a' } );
} );

test( 'a look beyond the letters the block offers has no tone, and an item no menu names is reported', () => {
	const m = inventoryModel( inventory( [ [ 'Trio', YELLOW ], [ 'Save', PINK ], [ 'Zookies', 'rgb(1, 2, 3)' ], [ 'Shop', 'rgb(4, 5, 6)' ] ] ) );
	assert.deepEqual( Object.values( itemTones( { nav: m.byKey.nav, rule: RULE, known, m } ).tones ).sort(), [ 'a', 'b' ] );
	const lone = inventoryModel( inventory( [ [ 'Trio', YELLOW ], [ 'Gone', PINK ] ] ) );
	assert.equal( itemTones( { nav: lone.byKey.nav, rule: RULE, known, m: lone } ).missing.length, 1 );
} );

const fillWorld = ( { tones = { 'id:4': 'a' } } = {} ) => {
	const node = { name: 'sgs/menu', attributes: { tones } };
	const chips = inventory( [ [ 'Trio', YELLOW ], [ 'Save', PINK ] ] );
	const rec = { index: 0, name: 'sgs/menu', node: { draftRef: { tpl: 'nav' }, draftSlots: { '.m__item:nth-of-type(2) > .m__chip': { tpl: 'chip1' } } }, targets: [ { id: 't1', slot: '.m__item:nth-of-type(2) > .m__chip' } ] };
	const reads = { widths: { 1440: { t1: { styles: { color: 'rgb(58, 42, 34)' } } } } };
	return { nodes: [ rec ], flat: [ node ], refOf: () => 'n0', inventory: chips, reads, snapshot: null, rule: RULE };
};

test( 'MUST FAIL: Fill writes the tone\'s background from the chip look and its text colour from a read chip of that look', () => {
	const w = fillWorld();
	const r = itemToneWrites( w );
	assert.deepEqual( r.writes.map( ( x ) => [ x.attr, x.after ] ), [ [ 'bgA', '#F9D5D3' ], [ 'fgA', '#3A2A22' ] ] );
	assert.equal( w.flat[ 0 ].attributes.bgA, '#F9D5D3' );
} );

test( 'negative control: a node with no tone map, or another block, is left alone', () => {
	assert.deepEqual( itemToneWrites( fillWorld( { tones: {} } ) ).writes, [] );
	assert.deepEqual( itemToneWrites( { ...fillWorld(), rule: { ...RULE, block: 'sgs/other' } } ).writes, [] );
} );
