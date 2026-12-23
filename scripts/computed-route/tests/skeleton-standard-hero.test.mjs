// Proves two things the skeleton decides for a standard hero from the draft's own boxes (Spec 48 FR-48-8): the content band
// holds a centred, capped wrapper's cap plus the section's side padding at each device (lib/skeleton-standard-band.mjs), and a
// section that leaves its content at the top of a taller box is aligned top (lib/skeleton-hero-background.mjs::flowTop).
// Run: node --test tests/skeleton-standard-hero.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { standardBand } from '../lib/skeleton-standard-band.mjs';
import { flowTop } from '../lib/skeleton-hero-background.mjs';

const pad = ( side ) => ( { 'padding-left': `${ side }px`, 'padding-right': `${ side }px` } );
const hero = { key: 'S', resolved: { 1440: pad( 40 ), 768: pad( 32 ), 375: pad( 20 ) } };
const cap = ( value ) => ( { 'max-width': value } );
const wrapper = ( resolved = { 1440: cap( '1240px' ), 768: cap( '1240px' ), 375: cap( '1240px' ) } ) => ( { key: 'W', parentKey: 'S', resolved } );
const CENTRED = { 'max-width': '1240px', margin: '0 auto' };

test( 'MUST FAIL: the band is the wrapper\'s cap plus the section\'s side padding at each device', () => {
	assert.deepEqual( standardBand( { wrapper: wrapper(), hero, byKey: {}, st: CENTRED } ), { desktop: '1320px', tablet: '1304px', mobile: '1280px' } );
	const even = { key: 'S', resolved: { 1440: pad( 24 ), 768: pad( 24 ), 375: pad( 24 ) } };
	assert.deepEqual( standardBand( { wrapper: wrapper(), hero: even, byKey: {}, st: CENTRED } ), { desktop: '1288px' }, 'a tier is written only where it differs' );
} );

test( 'negative control: an uncapped wrapper, one that is not centred and one inside a padded box write nothing', () => {
	assert.equal( standardBand( { wrapper: wrapper( { 1440: cap( 'none' ), 768: cap( 'none' ), 375: cap( 'none' ) } ), hero, byKey: {}, st: CENTRED } ), null );
	assert.equal( standardBand( { wrapper: wrapper(), hero, byKey: {}, st: { 'max-width': '1240px' } } ), null );
	const between = { key: 'P', parentKey: 'S', resolved: { 1440: pad( 16 ) } };
	assert.equal( standardBand( { wrapper: { ...wrapper(), parentKey: 'P' }, hero, byKey: { P: between }, st: CENTRED } ), null );
} );

// A hero `h` tall with 44px above and 88px below its padding edge, holding one child `inner` tall drawn `lead` below the padding.
function section( { h, inner, lead = 0, position = 'static' } ) {
	const at = ( v ) => ( { 1440: v } );
	const box = { key: 'S', visible: at( true ), box: at( { y: 100, h } ), resolved: at( { 'padding-top': '44px', 'padding-bottom': '88px' } ) };
	const child = { key: 'C', visible: at( true ), box: at( { y: 144 + lead, h: inner } ), position: at( position ) };
	return { hero: box, m: { blockKids: () => [ child ] } };
}

test( 'MUST FAIL: content left at the top of a taller box is top', () => {
	assert.equal( flowTop( section( { h: 620, inner: 450 } ) ), 'top' );
} );

test( 'negative control: centred, bottom-set, filled and out-of-flow content decide nothing', () => {
	assert.equal( flowTop( section( { h: 620, inner: 450, lead: 19 } ) ), null, 'centred' );
	assert.equal( flowTop( section( { h: 620, inner: 450, lead: 38 } ) ), null, 'at the bottom' );
	assert.equal( flowTop( section( { h: 582, inner: 450 } ) ), null, 'no free space' );
	assert.equal( flowTop( section( { h: 620, inner: 450, position: 'absolute' } ) ), null );
} );
