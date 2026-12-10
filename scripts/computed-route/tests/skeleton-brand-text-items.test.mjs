// A looping strip of text links is the brand strip showing names, and each link is the tile and the name at once: its first link is read
// at the name text part's calibrated slots (data/skeleton-decisions.json `rules.marquee.textItems.part`, lib/skeleton-part-slots.mjs::
// partElementSlots) and at the tile settings (`rules.marquee.itemSlots`), never at the strip's root, where the name settings paint
// nothing (Fill refused each with "unpaired-part ... read from \"\"": the clone's names came out in the body font, no capitals, no spacing).
// Pure functions and a temporary folder only: no command, no site. Mutation list: tests/skeleton-brand-text-items.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decisionsProblems } from '../lib/skeleton-facts.mjs';
import { partElementSlots } from '../lib/skeleton-part-slots.mjs';
import { facts, db, N, run, find, REPO } from './fixtures/skeleton-widgets/build.mjs';

const LOGIC = 'class Component { renderVals() { return { brands: [] }; } }';
const MOTION = new Set( [ 'Root/2' ] );
const ITEM = '.sgs-brand-strip__track > .sgs-brand-strip__set > .sgs-brand-strip__item:nth-of-type(1)';
const SET = ITEM.split( ' > ' ).slice( 0, -1 ).join( ' > ' );
const TEXT = `${ ITEM } > .sgs-brand-strip__brand-text`;
const SETTINGS = { brandTextFontFamily: TEXT, brandTextFontWeight: TEXT, brandTextLetterSpacing: TEXT, brandTextTextTransform: TEXT, brandTextMinWidth: ITEM, tilePadding: ITEM };
const CAL = Object.fromEntries( Object.entries( SETTINGS ).map( ( [ s, slot ] ) => [ s, { slot, slots: [ slot ] } ] ) );
const strip = ( words = 'Ray-Ban' ) => N( 'section', {}, [ N( 'div', { style: 'display:flex' }, [ N( 'a', { loop: { list: 'brands', as: 'l', copies: 4 }, row: true, attrs: { href: '#/brands' }, words, style: 'display:block;padding:0 26px', box: [ 174, 40 ] } ) ] ) ] );
const node = ( o = {} ) => find( run( o.tree || strip(), LOGIC, { motion: MOTION, calSettings: () => CAL, ...( o.run || {} ) } ).skeleton, ( x ) => 'sgs/brand-strip' === x.name )[ 0 ];

test( 'MUST FAIL: the first link of a strip of name links is read at the name text part\'s slots and the tile\'s', () => {
	const n = node();
	assert.equal( n.attributes.brandDisplay, 'text' );
	assert.deepEqual( Object.keys( n.draftSlots ?? {} ).sort(), [ SET, ITEM, TEXT ].sort(), 'the text part\'s and the tile\'s calibrated slots, each a path of the first link, and the set that holds the links' );
	assert.deepEqual( n.draftSlots[ TEXT ], n.draftSlots[ ITEM ], 'one draft element: the link is the tile and the name' );
} );

test( 'negative control: no calibrated text slot, the rule removed and a strip of logos stay as before', () => {
	assert.equal( node( { run: { calSettings: () => ( {} ) } } ).draftSlots, undefined, 'a block with no calibrated slot reads nothing' );
	assert.notEqual( node( { run: { off: [ 'marquee.textItems' ] } } )?.attributes?.brandDisplay, 'text', 'the strip is no names strip without textItems' );
	const logos = N( 'section', {}, [ N( 'div', { style: 'display:flex' }, [ N( 'a', { loop: { list: 'brands', as: 'l', copies: 4 }, row: true, attrs: { href: '#/brands', 'aria-label': 'Sanam' }, style: 'display:block', box: [ 150, 150 ] }, [ N( 'img', { attrs: { src: 'brand.png' } } ) ] ) ] ) ] );
	assert.equal( node( { tree: logos } )?.draftSlots?.[ TEXT ], undefined, 'a strip of logo tiles keeps its own tile read' );
} );

test( 'MUST FAIL: partElementSlots gives each resting setting of a part its calibrated slot, and says one it cannot', () => {
	const finder = { tpl: 'x' };
	const out = partElementSlots( { db, block: 'sgs/brand-strip', part: 'brand-text', finder, calibrated: CAL } );
	assert.deepEqual( Object.keys( out.slots ), [ TEXT, ITEM ].sort( ( a, b ) => Object.keys( out.slots ).indexOf( a ) - Object.keys( out.slots ).indexOf( b ) ) );
	assert.equal( out.slots[ TEXT ], finder );
	assert.ok( out.notes.some( ( x ) => /brandTextFontSize/.test( x ) ), 'a setting the calibration has no slot for is said' );
	assert.equal( out.slots[ `${ ITEM } > hover` ], undefined );
	// Negative controls: a root slot, a pseudo-element slot, a state setting and no part give nothing.
	const odd = partElementSlots( { db, block: 'sgs/brand-strip', part: 'brand-text', finder, calibrated: { brandTextFontSize: { slot: '' }, brandTextColour: { slot: `${ TEXT }::before` }, brandTextColourHover: { slot: TEXT } } } );
	assert.deepEqual( odd.slots, {} );
	assert.deepEqual( partElementSlots( { db, block: 'sgs/brand-strip', part: null, finder, calibrated: CAL } ).slots, {} );
	assert.deepEqual( partElementSlots( { db: null, block: 'sgs/brand-strip', part: 'brand-text', finder, calibrated: CAL } ).slots, {} );
} );

test( 'MUST FAIL: the rule\'s text part is a css_element of the logo block', () => {
	const bad = ( edit ) => {
		const f = facts( REPO );
		edit( f.decisions.rules.marquee );
		return decisionsProblems( f ).filter( ( p ) => /rules\.marquee\.textItems/.test( p ) );
	};
	assert.deepEqual( bad( () => {} ), [] );
	assert.equal( bad( ( m ) => ( m.textItems.part = 'noSuchPart' ) ).length, 1 );
} );
