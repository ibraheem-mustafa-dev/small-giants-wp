// R220 (IN-193). Indus Home reviews slider: the draft's review card has a round "logo" badge before the reviewer's name (a 58px
// circle holding an <image-slot id="{{ tCur.avatar }}" shape="circle" placeholder="logo">), and the draft ships no picture for it
// (the client adds them later), so it draws an empty circle. The slider rule (lib/skeleton-current-slide.mjs::absorbDecidedRemovals)
// re-recorded the badge's span and its image-slot as "drawn by sgs/testimonial", but sgs/testimonial drew an avatar only when its
// `avatarSource` held a picture, and the current-slide read drops picture fields: the badge was dropped.
// Fixed: sgs/testimonial's `avatarPlaceholder` (off by default) draws an empty round avatar when the card has no picture, and the
// route (rules.slider.avatarBadge, lib/skeleton-current-slide.mjs::avatarBadge) writes it on for a slide whose draft draws the
// picture as an empty image slot, reading the badge's size, fill and border at the setting's slot. The shape of the page is Indus
// Home's (Root/9 holds Root/10; the card's footer row holds the badge and the name).
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, run, find, row } from './fixtures/skeleton-widgets/build.mjs';
import { expandTemplate } from '../lib/fill-list-content.mjs';
import { avatarBadge } from '../lib/skeleton-current-slide.mjs';

const LOGIC = `class Component { state = { i: 0 }; renderVals() { return { reviews: [ { text: 'a', name: 'Ann', avatar: 't-avatar-1' }, { text: 'b', name: 'Bo', avatar: 't-avatar-2' } ] }; } }`;
const BADGE_SLOT = '.sgs-testimonial__avatar-placeholder';
const CAL = { quoteFontSize: { slot: '.sgs-testimonial__quote' }, nameFontWeight: { slot: '.n > .name' }, avatarPlaceholderSize: { slot: BADGE_SLOT } };
const BADGE = 'width:58px;height:58px;border-radius:50%;overflow:hidden;background:#FFFFFF;flex-shrink:0;border:2px solid #FFFFFF';
// `slot`: the avatar's image element as the draft draws it (an empty image slot, an image slot with a file, a plain img, or none).
const page = ( { badge = true, slot = { tag: 'image-slot', attrs: { shape: 'circle', fit: 'contain', placeholder: 'logo' } }, wrapped = true } = {} ) => {
	const pic = () => N( slot.tag, { attrs: slot.attrs, idHole: 'cur.avatar', box: [ 54, 54 ] } );
	return N( 'section', {}, [
		N( 'div', {}, [
			N( 'div', { style: 'display:flex' }, [
				N( 'button', { attrs: { 'aria-label': 'Previous' }, words: '<' } ),
				N( 'div', { style: 'background:#D8CA50;border-radius:16px;padding:24px' }, [
					N( 'span', { words: '“' } ),
					N( 'p', { text: 'cur.text', words: 'Lovely service.' } ),
					N( 'div', { style: 'display:flex;align-items:center;justify-content:center;gap:14px;margin-top:22px' }, [
						...( badge ? [ wrapped ? N( 'span', { style: BADGE, box: [ 58, 58 ] }, [ pic() ] ) : pic() ] : [] ),
						N( 'span', { text: 'cur.name', words: 'Ann' } ),
					] ),
				] ),
				N( 'button', { attrs: { 'aria-label': 'Next' }, words: '>' } ),
			] ),
		] ),
	] );
};
const decide = { surfaces: { fixture: { 'Root/2#0': { block: 'sgs/testimonial-slider' }, 'Root/3#0': { remove: true, reason: 'absorbed into its parent block' } } } };
const go = ( root, cal = CAL ) => run( root, LOGIC, { clientDecisions: decide, calSettings: ( slug ) => ( 'sgs/testimonial' === slug ? cal : {} ) } );
const slide = ( r ) => find( r.skeleton, ( x ) => 'sgs/testimonial' === x.name )[ 0 ];

test( 'MUST FAIL: an empty image slot beside the name is the slide’s empty round badge: avatarPlaceholder on, the badge read at its slot', () => {
	const r = go( page() );
	const s = slide( r );
	assert.ok( s, 'the slide node exists' );
	assert.equal( s.attributes?.avatarPlaceholder, true, `the slide writes the badge on: ${ JSON.stringify( s.attributes ) }` );
	assert.equal( s.draftSlots?.[ BADGE_SLOT ]?.tpl, 'Root/9#0', 'the circle (the span round the slot) is read at the badge slot, where its 58px size, white fill and 2px border are' );
	assert.deepEqual( Object.keys( s.draftSlots || {} ).filter( ( k ) => /avatar/.test( k ) ), [ BADGE_SLOT ] );
} );

test( 'MUST FAIL: the badge rows are no longer absorbed into a part that draws nothing: each names the empty round photo the slide draws', () => {
	const r = go( page() );
	for ( const key of [ 'Root/9#0', 'Root/10#0' ] ) {
		const b = row( r, key );
		assert.equal( 'absorbed', b?.action, `${ key } is the slide's own part` );
		assert.match( b?.reason ?? '', /its empty round photo \(avatarPlaceholder on\), read at \.sgs-testimonial__avatar-placeholder/, `${ key }: ${ b?.reason }` );
	}
	assert.doesNotMatch( row( r, 'Root/6#0' )?.reason ?? '', /empty round photo/, 'the quote mark keeps its own reason' );
} );

test( 'a slot with no wrapper is the badge itself', () => {
	const r = go( page( { wrapped: false } ) );
	assert.equal( slide( r ).attributes?.avatarPlaceholder, true );
	assert.equal( slide( r ).draftSlots?.[ BADGE_SLOT ]?.tpl, 'Root/9#0', 'the slot element, with nothing round it' );
} );

test( 'a calibration with no slot for the badge still switches the badge on and says its look is the block’s own', () => {
	const r = go( page(), { quoteFontSize: CAL.quoteFontSize, nameFontWeight: CAL.nameFontWeight } );
	assert.equal( slide( r ).attributes?.avatarPlaceholder, true );
	assert.deepEqual( Object.keys( slide( r ).draftSlots || {} ).filter( ( k ) => /avatar/.test( k ) ), [] );
	assert.match( find( r.skeleton, ( x ) => 'sgs/testimonial-slider' === x.name )[ 0 ] ? JSON.stringify( r.proposal.rows.map( ( x ) => x.slotNotes ) ) : '', /no element slot for avatarPlaceholderSize/ );
} );

test( 'negative control: a slot that holds a file (src) or an img is a picture, never the empty badge', () => {
	for ( const slot of [ { tag: 'image-slot', attrs: { src: 'assets/t-avatar-1.png', shape: 'circle' } }, { tag: 'img', attrs: { src: 'assets/t-avatar-1.png', alt: '' } }, { tag: 'img', attrs: { alt: '' } } ] ) {
		const s = slide( go( page( { slot } ) ) );
		assert.ok( s, 'the slide node exists' );
		assert.equal( s.attributes?.avatarPlaceholder, undefined, `${ slot.tag } with a file writes no badge` );
		assert.deepEqual( Object.keys( s.draftSlots || {} ).filter( ( k ) => /avatar/.test( k ) ), [] );
	}
} );

test( 'negative control: a review card with no badge writes no avatar setting', () => {
	const s = slide( go( page( { badge: false } ) ) );
	assert.ok( s, 'the slide node exists' );
	assert.equal( s.attributes?.avatarPlaceholder, undefined );
	assert.equal( s.attributes?.avatarSource, undefined );
	assert.deepEqual( Object.keys( s.draftSlots || {} ).filter( ( k ) => /avatar/.test( k ) ), [] );
} );

test( 'avatarBadge reads nothing without its rule, its calibrated setting, or the picture setting it names', () => {
	const m = { byKey: { s: { key: 's', tag: 'image-slot', attrs: {}, parentKey: 'c' }, c: { key: 'c' } }, kids: () => [], words: () => '', isPart: () => false };
	const args = { cfg: { image: 'avatarSource', on: 'avatarPlaceholder', slot: 'avatarPlaceholderSize' }, card: { key: 'c' }, m, finder: ( x ) => ( { tpl: x.key } ), settings: { avatarPlaceholderSize: { slot: '.b' } }, imageFields: [ { key: 'avatarSource', element: { key: 's' } } ] };
	assert.deepEqual( avatarBadge( args ).attributes, { avatarPlaceholder: true } );
	assert.deepEqual( avatarBadge( { ...args, cfg: undefined } ), { slots: {}, attributes: {}, absorb: [], notes: [] }, 'no rule' );
	assert.deepEqual( avatarBadge( { ...args, imageFields: [ { key: 'logoSource', element: { key: 's' } } ] } ).attributes, {}, 'another picture setting is not the avatar' );
	assert.match( avatarBadge( { ...args, settings: { avatarPlaceholderSize: { slot: '.b::before' } } } ).notes.join( ' ' ), /no element slot for avatarPlaceholderSize/, 'a pseudo-element slot is no element to read the badge at' );
} );

test( 'each item copy of the slide keeps the badge on, and a picture the item has is still its own', () => {
	const template = { name: 'sgs/testimonial', attributes: { avatarPlaceholder: true }, innerBlocks: [] };
	const copies = expandTemplate( template, [ { attributes: { quote: 'a', avatarSource: { desktop: { kind: 'image', id: 7 } } } }, { attributes: { quote: 'b' } } ] );
	assert.equal( copies[ 0 ].attributes.avatarPlaceholder, true );
	assert.equal( copies[ 0 ].attributes.avatarSource.desktop.id, 7, 'the item with a picture writes avatarSource as before (the block draws that picture, not the badge)' );
	assert.equal( copies[ 1 ].attributes.avatarSource, undefined );
	assert.equal( copies[ 1 ].attributes.avatarPlaceholder, true );
} );
