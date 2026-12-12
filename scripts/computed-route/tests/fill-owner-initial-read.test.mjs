// One setting read at two elements of a node (lib/fill-resolve-element.mjs::ownerKeeps): a read that states only the property's initial
// value is no evidence beside another element's stated value. The Indus article's "More from the blog" cards draw a picture box that
// states `aspect-ratio: 3 / 2` inside a wrapper at `auto`, and a card link at `border-radius: 22px` around a picture box at `0px`:
// the setting keeps 3 / 2 and 22px whichever element Fill reads first (Indus register IN-136). Two stated values keep the old
// ranking (the element the setting sits on, else the first); two initial reads keep it too.
// Pure functions only: no command, no site. Mutation list: tests/fill-owner-initial-read.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ownerKeeps, recordOwner } from '../lib/fill-resolve-element.mjs';
import { statesInitialOnly } from '../lib/fill-part-pairing.mjs';

const IMAGE = '.sgs-post-grid__image';
const CARD = '.sgs-post-grid__card';
const state = () => ( { flat: [ { attributes: {} } ], out: { unmapped: [] } } );
// One read of `prop` at `slot` writing `value` to `attr`, as Fill's resolve loop does: the setting's own slot is `own`.
function read( st, attr, own, slot, prop, draft, value = draft ) {
	const rec = { index: 0, name: 'sgs/post-grid' };
	const bare = statesInitialOnly( prop, draft );
	const kept = ownerKeeps( st, rec, 'r', { slot }, prop, { attr, value }, own, false, bare );
	if ( kept ) {
		st.flat[ 0 ].attributes[ attr ] = value;
		recordOwner( st, rec, { slot }, prop, attr, slot === own, false, bare );
	}
	return kept;
}

test( 'statesInitialOnly: every width reads the property\'s initial value, a shorthand by its first longhand', () => {
	assert.equal( statesInitialOnly( 'aspect-ratio', { 375: 'auto', 768: 'auto', 1440: 'auto' } ), true );
	assert.equal( statesInitialOnly( 'aspect-ratio', { 1440: '3 / 2' } ), false );
	assert.equal( statesInitialOnly( 'aspect-ratio', { 375: 'auto', 1440: '3 / 2' } ), false, 'one width that states a value is stated' );
	assert.equal( statesInitialOnly( 'border-radius', { 1440: '0px' } ), true );
	assert.equal( statesInitialOnly( 'border-radius', { 1440: '22px' } ), false );
	assert.equal( statesInitialOnly( 'height', { 1440: '210px' } ), false );
	assert.equal( statesInitialOnly( 'aspect-ratio', {} ), false, 'nothing read states nothing, so it is no initial read either' );
	assert.equal( statesInitialOnly( 'aspect-ratio', undefined ), false );
} );

test( 'the picture\'s stated ratio beats the wrapper\'s initial auto, in either order of reading', () => {
	const wrapperFirst = state();
	assert.equal( read( wrapperFirst, 'imageRatio', IMAGE, `${ IMAGE }-box`, 'aspect-ratio', { 1440: 'auto' }, { desktop: 'auto' } ), true );
	assert.equal( read( wrapperFirst, 'imageRatio', IMAGE, IMAGE, 'aspect-ratio', { 1440: '3 / 2' }, { desktop: '3 / 2' } ), true );
	assert.deepEqual( wrapperFirst.flat[ 0 ].attributes.imageRatio, { desktop: '3 / 2' } );
	assert.match( wrapperFirst.out.unmapped[ 0 ].reason, /read on \.sgs-post-grid__image-box differs from .* read on \.sgs-post-grid__image at desktop; the setting keeps the value an element states over one that shows only the property's initial value$/ );
	const pictureFirst = state();
	assert.equal( read( pictureFirst, 'imageRatio', IMAGE, IMAGE, 'aspect-ratio', { 1440: '3 / 2' }, { desktop: '3 / 2' } ), true );
	assert.equal( read( pictureFirst, 'imageRatio', IMAGE, `${ IMAGE }-box`, 'aspect-ratio', { 1440: 'auto' }, { desktop: 'auto' } ), false );
	assert.deepEqual( pictureFirst.flat[ 0 ].attributes.imageRatio, { desktop: '3 / 2' } );
} );

test( 'the card link\'s stated 22px radius beats the picture box\'s initial 0px, even where the picture box is the element the setting sits on', () => {
	const st = state();
	assert.equal( read( st, 'cardRadius', IMAGE, IMAGE, 'border-radius', { 1440: '0px' }, { desktop: '0px' } ), true );
	assert.equal( read( st, 'cardRadius', IMAGE, CARD, 'border-radius', { 1440: '22px' }, { desktop: '22px' } ), true, 'a carried stated value replaces a direct initial one' );
	assert.deepEqual( st.flat[ 0 ].attributes.cardRadius, { desktop: '22px' } );
	const back = state();
	assert.equal( read( back, 'cardRadius', IMAGE, CARD, 'border-radius', { 1440: '22px' }, { desktop: '22px' } ), true );
	assert.equal( read( back, 'cardRadius', IMAGE, IMAGE, 'border-radius', { 1440: '0px' }, { desktop: '0px' } ), false, 'the direct initial read does not overwrite it' );
	assert.deepEqual( back.flat[ 0 ].attributes.cardRadius, { desktop: '22px' } );
} );

test( 'controls: two stated values keep the old ranking, and two initial reads do too', () => {
	// Two stated, different: the element the setting sits on wins (rank), the carried one is refused.
	const a = state();
	read( a, 'cardRadius', IMAGE, IMAGE, 'border-radius', { 1440: '8px' }, { desktop: '8px' } );
	assert.equal( read( a, 'cardRadius', IMAGE, CARD, 'border-radius', { 1440: '22px' }, { desktop: '22px' } ), false );
	assert.match( a.out.unmapped[ 0 ].reason, /keeps the value of the element it sits on$/ );
	// Two stated carried values: the first stays.
	const b = state();
	read( b, 'cardRadius', IMAGE, CARD, 'border-radius', { 1440: '22px' }, { desktop: '22px' } );
	assert.equal( read( b, 'cardRadius', IMAGE, '.other', 'border-radius', { 1440: '4px' }, { desktop: '4px' } ), false );
	assert.match( b.out.unmapped[ 0 ].reason, /keeps the first value$/ );
	// Two initial reads that differ in their written value (a 0px and an `auto`-equivalent): the ranking, not the new rule.
	const c = state();
	read( c, 'imageRatio', IMAGE, `${ IMAGE }-box`, 'aspect-ratio', { 1440: 'auto' }, { desktop: 'auto' } );
	assert.equal( read( c, 'imageRatio', IMAGE, IMAGE, 'aspect-ratio', { 1440: 'auto' }, { desktop: 'auto 1 / 1' } ), true, 'the direct element wins by rank' );
	assert.match( c.out.unmapped[ 0 ].reason, /keeps the value of the element it sits on$/ );
	// The same value from two elements is no clash.
	const d = state();
	read( d, 'imageRatio', IMAGE, IMAGE, 'aspect-ratio', { 1440: '3 / 2' }, { desktop: '3 / 2' } );
	assert.equal( read( d, 'imageRatio', IMAGE, `${ IMAGE }-box`, 'aspect-ratio', { 1440: '3 / 2' }, { desktop: '3 / 2' } ), true );
	assert.equal( d.out.unmapped.length, 0 );
} );
