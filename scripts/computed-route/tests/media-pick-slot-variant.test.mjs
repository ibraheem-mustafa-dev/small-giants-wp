// A block with two content media settings where only one carries the picture's meaning (Alt and Decorative) writes the draft's picture
// to that one: a responsive logo's `logoSource` (with logoAlt, logoDecorative) beside `logoDarkSource` (a Source and nothing else) was
// refused as "Fill cannot choose between them", so the logo's picture, alt text and decorative flag were never written
// (lib/media/slots.mjs::pickSlot).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickSlot, blockMediaSlots } from '../lib/media/slots.mjs';

const slot = ( source, extra = {} ) => ( { prefix: source, context: 'content', kinds: [ 'image' ], source, alt: null, decorative: null, ...extra } );

test( 'MUST FAIL: of two content settings the one with Alt and Decorative takes the draft picture', () => {
	const main = slot( 'logoSource', { alt: 'logoAlt', decorative: 'logoDecorative' } );
	const hit = pickSlot( [ main, slot( 'logoDarkSource' ) ], 'media', [ 'image' ] );
	assert.equal( hit.slot, main );
	assert.equal( hit.reason, null );
} );

test( 'two settings that both carry the meaning stay a choice Fill cannot make', () => {
	const both = [ slot( 'aSource', { alt: 'aAlt', decorative: 'aDecorative' } ), slot( 'bSource', { alt: 'bAlt', decorative: 'bDecorative' } ) ];
	const hit = pickSlot( both, 'media', [ 'image' ] );
	assert.equal( hit.slot, null );
	assert.match( hit.reason, /cannot choose/ );
} );

test( 'two settings with no meaning between them stay a choice Fill cannot make', () => {
	assert.equal( pickSlot( [ slot( 'aSource' ), slot( 'bSource' ) ], 'media', [ 'image' ] ).slot, null );
} );

test( 'the responsive logo block writes its picture to logoSource', () => {
	const hit = pickSlot( blockMediaSlots( 'sgs/responsive-logo' ), 'media', [ 'image' ] );
	assert.equal( hit.slot?.source, 'logoSource', hit.reason );
	assert.equal( hit.slot.alt, 'logoAlt' );
	assert.equal( hit.slot.decorative, 'logoDecorative' );
} );
