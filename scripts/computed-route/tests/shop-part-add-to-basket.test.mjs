// R136: the add-to-basket button's hover (Mama's: lifts 3px up and 3px left while its shadow grows from 3px to 7px).
// (1) the shop part buybox-add-to-basket gets a measuring target (lib/part-derive-shop.mjs::partElement finds no part for its
// settings today); (2) the option picker's target is no ancestor that also holds the button (Mama's Product/24, the whole
// configuration column); (3) the hover writer takes both axes and the shadow, not a straight-up lift
// (lib/fill-builtin-button.mjs::applyBuiltinButtons). Real Mama's shop-parts.json, real framework DB, and a trimmed copy of Mama's
// fact record (tests/fixtures/fix-R136/mamas-buybox-facts.json). Clone side unverified.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { buildLook, READ_PROPS } from '../lib/fill-part-look.mjs';
import { applyBuiltinButtons } from '../lib/fill-builtin-button.mjs';
import { locatedElement, partElement, shopPartTargets } from '../lib/part-derive-shop.mjs';
import { hoverLiftWrite } from '../lib/fill-builtin-button.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const record = JSON.parse( fs.readFileSync( path.join( HERE, '../../../sites/mamas-munches-redesign/build/shop-parts.json' ), 'utf8' ) );
const FACTS = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures/fix-R136/mamas-buybox-facts.json' ), 'utf8' ) );
const db = openDb();
const part = ( id ) => record.surfaces.flatMap( ( s ) => s.parts ).find( ( p ) => p.id === id );
const THREE = [ 375, 768, 1440 ];

test( 'the add-to-basket shop part is measured at the block\'s add-to-cart part', () => {
	const named = partElement( db, part( 'buybox-add-to-basket' ) );
	assert.deepEqual( named, { element: 'add-to-cart' }, `partElement gave ${ JSON.stringify( named ) }` );
} );

const PICK = '.sgs-buybox__pick-columns';
const ADD = '.sgs-buybox__add-to-cart';
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const slotOf = ( slot ) => ( { slot, slots: [ slot ], reaches: [ slot ], property: 'x', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const cal = { block: 'sgs/buybox', elements: { '': tiers( {} ), [ PICK ]: tiers( {} ), [ ADD ]: tiers( {} ) }, settings: { pickerStyle: slotOf( PICK ), addToCartFontSize: slotOf( ADD ) }, discovered: {} };

test( 'the option picker\'s target is not the column that also holds the add-to-basket button, and the button gets its own', () => {
	const nodes = skeletonNodes( [ { name: 'sgs/buybox', draftRef: { tpl: 'Root/1#0' }, attributes: {}, innerBlocks: [] } ] );
	const out = shopPartTargets( { record: { surfaces: [ { kind: 'buybox', parts: [ part( 'buybox-option-picker' ), part( 'buybox-add-to-basket' ) ] } ] }, nodes, facts: FACTS, rootComponent: 'Product', db, calFor: () => cal } );
	const at = ( slot ) => out.added.find( ( a ) => a.slot === slot )?.finder?.tpl;
	assert.notEqual( at( PICK ), 'Root/24#0', 'the picker is measured at Root/24#0, the whole configuration column that also holds the button' );
	assert.equal( at( ADD ), 'Root/108#0', `add-to-basket target: ${ at( ADD ) } (notes: ${ out.notes.filter( ( n ) => /add-to-basket/.test( n ) ).join( '; ' ) })` );
	assert.notEqual( at( PICK ), 'Root/24#0', 'the picker is measured at Root/24#0, the whole configuration column that also holds the button' );
} );

// The draft's button (Mama's): rests where it is, hovers 3px up and 3px left, its shadow growing 3px -> 7px.
const ROWS = [
	[ 'addToCartContentAlign', 'justify-content', null ], [ 'addToCartHoverLiftDistance', 'transform', 'hover' ], [ 'addToCartShadowHover', 'box-shadow', 'hover' ], [ 'addToCartShadow', 'box-shadow', null ],
].map( ( [ attr_name, css_property, css_state ] ) => ( { block_slug: 'sgs/buybox', attr_name, attr_type: 'string', source: 'sgs', css_element: 'add-to-cart', css_property, css_state, role: 'styling' } ) );
const fdb = openDb( fixtureDb( { blocks: [ { slug: 'sgs/buybox', title: 'Buy box', category: 'sgs', type: 'dynamic' } ], block_attributes: ROWS } ) );
const rows = ROWS.map( ( r ) => ( { is_responsive: 0, tier_shape: null, enum_values: null, css_tier: null, ...r } ) );
const names = new Set( ROWS.map( ( r ) => r.attr_name ) );
const base = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, '' ] ) );
const rest = { ...base, color: 'rgb(58, 42, 34)', 'background-color': 'rgb(249, 207, 110)', 'font-size': '15px', 'box-shadow': 'rgb(58, 42, 34) 3px 3px 0px 0px', transform: 'none', 'text-align': 'center' };
const hover = { 'background-color': 'rgb(249, 207, 110)', color: 'rgb(58, 42, 34)', 'box-shadow': 'rgb(58, 42, 34) 7px 7px 0px 0px', transform: 'matrix(1, 0, 0, 1, -3, -3)' };
const reads = { 'add-to-cart': Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, [ { key: 'b', tag: 'button', text: 'Add to basket', box: { w: 400, h: 64 }, styles: rest, hover } ] ] ) ) };

test( 'a button that hovers up and to the left with a growing shadow is not written as a straight-up lift', () => {
	const build = buildLook( { block: 'sgs/buybox', rows, names, locators: { anchors: {}, parts: { 'add-to-cart': {} } }, reads, snapshot: null } );
	applyBuiltinButtons( { block: 'sgs/buybox', build, rows, names, db: fdb, reads, presets: {}, snapshot: { palette: [], spacing: [], fontSizes: [] }, buttons: [ { prefix: 'addToCart', part: 'add-to-cart' } ], schemaOf: () => null } );
	const w = ( a ) => build.writes.find( ( x ) => x.attr === a )?.value;
	assert.notEqual( w( 'addToCartHoverLiftDistance' ), '3px', 'addToCartHoverLiftDistance 3px lifts the button straight up and drops the 3px move left' );
	assert.match( String( w( 'addToCartShadowHover' ) ), /7px/, `addToCartShadowHover written as ${ JSON.stringify( w( 'addToCartShadowHover' ) ) }; the draft's hovered shadow is 7px 7px` );
	assert.equal( build.settings.addToCartShadowHover?.code, 'hover', 'the hover shadow is the button writer\'s own write (the kit reads the hovered shadow), not a leftover of another writer' );
} );

// Controls and every client's real shop-parts record.
const EC = JSON.parse( fs.readFileSync( path.join( HERE, '../../../sites/eye-care-ward-end/build/shop-parts.json' ), 'utf8' ) );
const ecPart = ( id ) => EC.surfaces.flatMap( ( x ) => x.parts ).find( ( p ) => p.id === id );

test( 'Eye Care\'s record gets the same part for its add-to-basket button, and the parts that already named one keep it', () => {
	assert.deepEqual( partElement( db, ecPart( 'buybox-add-to-basket' ) ), { element: 'add-to-cart' } );
	assert.deepEqual( partElement( db, ecPart( 'drawer-remove' ) ), { element: 'itemRemove' }, 'a part whose settings name a part is unchanged' );
	assert.deepEqual( partElement( db, part( 'buybox-sticky-bar' ) ), { element: 'sticky-bar' } );
} );

test( 'control: a shop part no locator names, and a part the locators name that the block has no settings for, are still unmeasured with the reason', () => {
	assert.match( partElement( db, { ...ecPart( 'drawer-count' ), home: { ...ecPart( 'drawer-count' ).home, part: undefined } } ).why, /none of its settings paints a part/ );
	const bare = { surfaces: { product: { group: 'buybox', block: 'sgs/buybox' } }, groups: { buybox: { parts: { 'not-a-part': { from: 'page', match: { shopPart: 'buybox-add-to-basket' } } } } } };
	assert.match( partElement( db, part( 'buybox-add-to-basket' ), bare ).why, /none of its settings paints a part/, 'the located part is no part of the block' );
	const two = { surfaces: bare.surfaces, groups: { buybox: { parts: { 'add-to-cart': { match: { shopPart: 'buybox-add-to-basket' } }, 'sticky-bar': { match: { shopPart: 'buybox-add-to-basket' } } } } } };
	assert.match( partElement( db, part( 'buybox-add-to-basket' ), two ).why, /none of its settings paints a part/, 'two parts claiming one shop part name none' );
} );

const chain = ( parents ) => ( { template: { tag: 'div', parentChain: parents } } );
const facts = { elements: { a: chain( [ 'mid', 'col', 'page' ] ), b: chain( [ 'mid', 'col', 'page' ] ), btn: chain( [ 'col', 'page' ] ), other: chain( [ 'mid2', 'page' ] ), mid: chain( [ 'col', 'page' ] ), col: chain( [ 'page' ] ) } };

test( 'a shared ancestor that also holds another part is not the part\'s element, and the next one that does not is', () => {
	assert.deepEqual( locatedElement( facts, [ 'a', 'b' ], [ 'btn' ] ), { key: 'mid' }, 'the nearest shared ancestor holds neither' );
	assert.match( locatedElement( facts, [ 'a', 'b' ], [ 'mid' ] ).why, /also holds mid/, 'another part\'s own element is inside it' );
	assert.match( locatedElement( { elements: { a: chain( [ 'col' ] ), b: chain( [ 'col' ] ), btn: chain( [ 'col' ] ), col: chain( [] ) } }, [ 'a', 'b' ], [ 'btn' ] ).why, /also holds btn/, 'no shared ancestor is free of the other part: nothing is measured' );
} );

test( 'control: with no other part on the surface, or one outside the shared ancestor, the shared ancestor is the element as before', () => {
	assert.deepEqual( locatedElement( facts, [ 'a', 'b' ] ), { key: 'mid' } );
	assert.deepEqual( locatedElement( facts, [ 'a', 'b' ], [ 'other' ] ), { key: 'mid' } );
	assert.deepEqual( locatedElement( facts, [ 'a' ], [ 'btn' ] ), { key: 'a' }, 'one locator is the element' );
} );

const inst = ( transform, hoverTransform ) => ( { styles: { transform }, hover: { transform: hoverTransform } } );
test( 'a hover that moves the button straight up is a lift distance, one that also moves it sideways goes to the motion hover, and a still hover is 0px', () => {
	assert.equal( hoverLiftWrite( { attr: 'x', part: 'p', instance: inst( 'none', 'matrix(1, 0, 0, 1, 0, -3)' ) } ).write.value, '3px' );
	assert.equal( hoverLiftWrite( { attr: 'x', part: 'p', instance: inst( 'none', 'none' ) } ).write.value, '0px' );
	const side = hoverLiftWrite( { attr: 'x', part: 'p', instance: inst( 'none', 'matrix(1, 0, 0, 1, -3, -3)' ) } );
	assert.equal( side.write, undefined );
	assert.match( side.skip, /by -3px across/ );
	assert.deepEqual( side.motion, { x: -3, y: -3 }, 'the part\'s motion hover holds it' );
	const across = hoverLiftWrite( { attr: 'x', part: 'p', instance: inst( 'none', 'matrix(1, 0, 0, 1, 6, 0)' ) } );
	assert.deepEqual( [ across.write, across.motion ], [ undefined, { x: 6, y: 0 } ], 'a sideways move that goes nowhere up is the motion hover\'s, not a 0px lift that would cancel it' );
	assert.equal( hoverLiftWrite( { attr: 'x', part: 'p', instance: inst( 'matrix(1, 0, 0, 1, 2, 0)', 'matrix(1, 0, 0, 1, 2, -3)' ) } ).write.value, '3px', 'a resting offset that the hover keeps is no sideways move' );
} );

test( 'control: a locator a part shares with another part (a sticky bar that holds the part\'s own element) does not keep the part from the ancestor that holds it', () => {
	const nodes = skeletonNodes( [ { name: 'sgs/buybox', draftRef: { tpl: 'Root/1#0' }, attributes: {}, innerBlocks: [] } ] );
	const twin = { id: 'twin', home: { type: 'setting', block: 'sgs/buybox', settings: [] }, locators: [ 'Product/37' ] };
	const out = shopPartTargets( { record: { surfaces: [ { kind: 'buybox', parts: [ part( 'buybox-option-picker' ), twin ] } ] }, nodes, facts: FACTS, rootComponent: 'Product', db, calFor: () => cal } );
	assert.equal( out.added.find( ( a ) => a.slot === PICK )?.finder?.tpl, 'Root/24#0', 'the picker keeps its shared ancestor: the twin\'s only element is one of its own' );
} );
