// A picture whose draft height computes to nothing (height:100% of a parent whose height is not definite, as Mama's home cards:
// `width:100%; height:100%; min-height:300px` in a grid row of auto height) writes no Height, and the slot's Height setting stays the
// media writer's own: `decided.height` is held empty, so the universal property route (lib/resolve.mjs::ownedClash) refuses to write the
// declared 100% ("Match its space") that would turn the box into the fill helper and collapse the cards to the 300px floor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mediaDecisions } from '../lib/fill-media.mjs';
import { ownedClash } from '../lib/resolve.mjs';

const MAP = { sites: { 'acme-test': { files: [ { asset: 'sites/acme/handoff/assets/hero.png', id: 101, url: 'https://acme.test/wp-content/uploads/hero.png' } ] } } };
const SLOT = { prefix: '', context: 'content', kinds: [ 'image', 'video', 'embed', 'svg' ], source: 'source', alt: 'alt', decorative: 'decorative', caption: 'caption' };
const SIZED = { ...SLOT, ratio: 'ratio', height: 'height', minHeight: 'minHeight' };
const NO_HEIGHT = { ...SLOT, ratio: 'ratio', minHeight: 'minHeight' };
const media = { map: MAP, site: 'acme-test', origin: 'http://127.0.0.1:4000' };
const NATURAL = { w: 1500, h: 1000 };
const img = ( declared, parent ) => ( { tag: 'img', src: 'assets/hero.png', alt: 'x', natural: NATURAL, poster: null, markup: null, own: true, element: { computed: { position: 'static' }, hasText: false, declared, box: { w: 200, h: 150 }, natural: NATURAL, parent } } );
const INDEFINITE = { display: 'block', alignItems: '', definiteHeight: false };
const DEFINITE = { display: 'block', alignItems: '', definiteHeight: true };
const perWidth = ( by ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, [ by( w ) ] ] ) );
const run = ( by, slot = SIZED ) => mediaDecisions( { slots: [ slot ], reads: perWidth( by ), media } );
const HOME_CARD = { height: '100%', 'min-height': '300px' };
const ROUTE_WRITE = { attr: 'height', value: { desktop: '100%' }, merge: 'deep' };

test( 'height 100% of an indefinite parent at all three widths: no Height is written, the setting is held empty, the route is refused', () => {
	const r = run( () => img( HOME_CARD, INDEFINITE ) );
	assert.equal( r.writes.find( ( w ) => 'height' === w.attr ), undefined );
	assert.deepEqual( r.writes.find( ( w ) => 'minHeight' === w.attr )?.value, { desktop: '300px' }, 'the 300px floor is still written' );
	assert.deepEqual( r.decided.height, {} );
	assert.deepEqual( ownedClash( r.decided, [ ROUTE_WRITE ] ), ROUTE_WRITE );
} );

test( 'the verdict holds when only one width is inert and the others state no height', () => {
	const r = run( ( w ) => ( 375 === w ? img( { 'min-height': '300px' }, INDEFINITE ) : img( HOME_CARD, INDEFINITE ) ) );
	assert.deepEqual( r.decided.height, {} );
} );

test( 'control: a definite parent writes Height fill, owned as written, and the route cannot change it', () => {
	const r = run( () => img( { height: '100%' }, DEFINITE ) );
	assert.deepEqual( r.writes.find( ( w ) => 'height' === w.attr )?.value, { desktop: 'fill' } );
	assert.deepEqual( r.decided.height, { desktop: 'fill' } );
	assert.equal( ownedClash( r.decided, [ { attr: 'height', value: { desktop: 'fill' }, merge: 'deep' } ] ), null );
} );

test( 'control: a picture with no declared height holds nothing for Height, so the route is free', () => {
	const r = run( () => img( { 'min-height': '300px' }, INDEFINITE ) );
	assert.equal( Object.hasOwn( r.decided ?? {}, 'height' ), false );
	assert.equal( ownedClash( r.decided ?? {}, [ ROUTE_WRITE ] ), null );
} );

test( 'control: a px height is written and owned as the draft gives it, not held empty', () => {
	const r = run( () => img( { height: '320px' }, INDEFINITE ) );
	const written = r.writes.find( ( w ) => 'height' === w.attr )?.value;
	assert.ok( written, 'a Height is written' );
	assert.deepEqual( r.decided.height, written );
} );

test( 'control: a width where a px height is stated beside an inert one keeps the written Height, never an empty hold', () => {
	const r = run( ( w ) => ( 375 === w ? img( { height: '240px' }, INDEFINITE ) : img( HOME_CARD, INDEFINITE ) ) );
	const written = r.writes.find( ( w ) => 'height' === w.attr )?.value;
	assert.ok( written );
	assert.deepEqual( r.decided.height, written );
} );

test( 'control: a slot with no Height setting registers no Height', () => {
	const r = run( () => img( HOME_CARD, INDEFINITE ), NO_HEIGHT );
	assert.equal( Object.hasOwn( r.decided ?? {}, 'height' ), false );
	assert.deepEqual( Object.keys( r.decided ?? {} ).filter( ( k ) => ! [ 'ratio', 'minHeight' ].includes( k ) ), [], 'no key but the slot\'s own settings' );
} );
