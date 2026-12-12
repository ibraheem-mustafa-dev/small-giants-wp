// lib/fill-part-pairing.mjs::rootIsPart: a layout, gradient or inherited text value the draft reads on a block's one element is the
// block's own when that element is the block's root and the part its setting paints at once (R001, Spec 48 FR-48-109). Real cases,
// each from the clone's checked-in calibration records (tests/fixtures/records/<client>): a container whose draft element is the flex
// box (its root carries a `::before` border ring and, at Indus, an absolutely positioned background picture and SVG ground beside the
// inner box) takes its justify-content, align-items, flex-wrap and gap (MM-051, IN-128, MM-146); a standalone icon whose ground is a
// radial gradient keeps it (MM-149); a words setting read at the root beside another part with no draft element of its own takes the
// root's weight and size (EC-148). The records are the clone's own look; the rest is built from them by name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { unpairedPart } from '../lib/fill-part-pairing.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const MAMAS = 'mamas-munches-redesign';
const INDUS = 'indus-foods';
const EYE = 'eye-care-ward-end';
const cal = ( block, client ) => loadCalibration( FIXTURE_RECORDS, block, client );
const ROOT = [ { id: '0:', slot: '' } ];
const ask = ( block, c, attr, prop, value, { readSlot = '', targets = ROOT } = {} ) => unpairedPart( { db, block, cal: c, attr, readSlot, prop, value, targets } );
const GRADIENT = 'radial-gradient(circle at 30% 107%, rgb(253, 244, 151) 0%, rgb(253, 89, 73) 45%, rgb(214, 36, 159) 60%, rgb(40, 90, 235) 90%)';
const LAYOUT = [ [ 'justifyContent', 'justify-content', 'space-between' ], [ 'justifyContent', 'justify-content', 'center' ], [ 'alignItems', 'align-items', 'center' ], [ 'flexWrap', 'flex-wrap', 'wrap' ], [ 'gap', 'gap', '16px' ] ];
const withSetting = ( c, name, entry ) => ( { ...c, settings: { ...c.settings, [ name ]: entry } } );
const withElement = ( c, slot, paint ) => ( { ...c, elements: { ...c.elements, [ slot ]: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { display: 'block', ...paint } ] ) ) } } );

for ( const client of [ MAMAS, INDUS, EYE ] ) {
	test( `MUST FAIL: ${ client } container root that is the flex box takes the draft's justify-content, align-items, flex-wrap and gap`, () => {
		const c = cal( 'sgs/container', client );
		assert.deepEqual( LAYOUT.map( ( [ attr, prop, value ] ) => ask( 'sgs/container', c, attr, prop, value ) ), LAYOUT.map( () => null ) );
	} );
}

test( 'negative control: a box in the root\'s flow beside the inner part, a value read at another element, or a layer that is not drawn over the root keeps the refusal', () => {
	const c = cal( 'sgs/container', MAMAS );
	const beside = withElement( c, '.sgs-container__aside', { position: 'static' } );
	assert.match( ask( 'sgs/container', beside, 'justifyContent', 'justify-content', 'center' ) ?? 'null', /^unpaired-part/, 'an in-flow sibling places beside the inner box' );
	const absolute = withElement( c, '.sgs-container__aside', { position: 'absolute' } );
	assert.equal( ask( 'sgs/container', absolute, 'justifyContent', 'justify-content', 'center' ), null, 'the same box drawn absolute takes no part in placing' );
	const mixed = { ...absolute, elements: { ...absolute.elements, '.sgs-container__aside': { 375: { position: 'absolute' }, 768: { position: 'static' }, 1440: { position: 'absolute' } } } };
	assert.match( ask( 'sgs/container', mixed, 'justifyContent', 'justify-content', 'center' ) ?? 'null', /^unpaired-part/, 'absolute at only some widths is in the flow at the others' );
	assert.match( ask( 'sgs/container', c, 'justifyContent', 'justify-content', 'center', { readSlot: '.sgs-container__content' } ) ?? 'null', /^unpaired-part/ );
	const unringed = withSetting( withSetting( c, 'borderColourGradient', { ...c.settings.borderColourGradient, effects: [] } ), 'borderColourHoverGradient', { ...c.settings.borderColourHoverGradient, effects: [] } );
	assert.match( ask( 'sgs/container', unringed, 'justifyContent', 'justify-content', 'center' ) ?? 'null', /^unpaired-part/, 'a root layer with no position and inset declared is not shown to be out of flow' );
} );

test( 'MUST FAIL: a standalone icon whose ground is a radial gradient keeps it at Mama\'s and Eye Care', () => {
	for ( const client of [ MAMAS, EYE ] ) {
		const row = ask( 'sgs/icon', cal( 'sgs/icon', client ), 'backgroundColourGradient', 'background-image', GRADIENT );
		assert.equal( row, null, `${ client }: ${ row }` );
	}
} );

test( 'control: Indus\'s icon, which draws a label beside its shape, still refuses the gradient it cannot place on the shape alone', () => {
	assert.match( ask( 'sgs/icon', cal( 'sgs/icon', INDUS ), 'backgroundColourGradient', 'background-image', GRADIENT ) ?? 'null', /^unpaired-part/ );
} );

test( 'negative control: a percentage width, a second resting owner of the ground on the root, and a value read on the glyph stay refused', () => {
	const c = cal( 'sgs/icon', MAMAS );
	assert.match( ask( 'sgs/icon', c, 'shapeSize', 'width', '50%' ) ?? 'null', /^unpaired-part/ );
	assert.match( ask( 'sgs/icon', c, 'backgroundColourGradient', 'background-image', '50%' ) ?? 'null', /^unpaired-part/, 'a percentage that is no gradient' );
	const owned = withSetting( c, 'labelColourGradient', { ...c.settings.backgroundColourGradient, slot: '', slots: [ '' ] } );
	assert.match( ask( 'sgs/icon', owned, 'backgroundColourGradient', 'background-image', GRADIENT ) ?? 'null', /^unpaired-part/, 'a setting measured at the root paints background-image there too' );
	assert.match( ask( 'sgs/icon', withElement( c, '.sgs-icon__aside', { position: 'absolute' } ), 'backgroundColourGradient', 'background-image', GRADIENT ) ?? 'null', /^unpaired-part/, 'an absolute box beside the shape still shows the shape is not the root\'s only content (only a property that places children ignores it)' );
	assert.match( ask( 'sgs/icon', c, 'backgroundColourGradient', 'background-image', GRADIENT, { readSlot: '.sgs-icon__shape > .sgs-icon__glyph > svg' } ) ?? 'null', /^unpaired-part/ );
	assert.match( ask( 'sgs/icon', c, 'backgroundColourGradient', 'background-image', GRADIENT, { targets: [ ...ROOT, { id: '0:shape', slot: '.sgs-icon__shape' } ] } ) ?? 'null', /^unpaired-part/, 'the draft has its own element at the shape' );
} );

test( 'MUST FAIL: a words setting read at the root takes the root\'s weight, size and spacing where no other text part has a draft element', () => {
	const list = cal( 'sgs/icon-list', MAMAS );
	for ( const [ attr, prop, value ] of [ [ 'itemFontWeight', 'font-weight', '600' ], [ 'headingFontSize', 'font-size', '18px' ], [ 'itemLineHeight', 'line-height', '24px' ] ] ) {
		assert.equal( ask( 'sgs/icon-list', list, attr, prop, value ), null, `Mama's icon list ${ attr }` );
	}
	for ( const client of [ INDUS, EYE ] ) {
		const nav = cal( 'sgs/nav-bar-menu', client );
		assert.equal( ask( 'sgs/nav-bar-menu', nav, 'itemFontWeight', 'font-weight', '600' ), null, `${ client } nav item weight` );
		assert.equal( ask( 'sgs/nav-bar-menu', nav, 'itemFontSize', 'font-size', '15px' ), null, `${ client } nav item size` );
	}
} );

test( 'negative control: another text part with a draft element of its own, a part with no value of the property of its own, or the same property on a part with an element, keep the refusal', () => {
	const list = cal( 'sgs/icon-list', MAMAS );
	const words = list.settings.textElFontWeight.slot;
	assert.match( ask( 'sgs/icon-list', list, 'itemFontWeight', 'font-weight', '600', { targets: [ ...ROOT, { id: '0:words', slot: words } ] } ) ?? 'null', /^unpaired-part/, 'the item text has a draft element of its own' );
	assert.equal( ask( 'sgs/icon-list', list, 'itemFontWeight', 'font-weight', '600', { targets: [ ...ROOT, { id: '0:icon', slot: list.settings.iconColour.slot } ] } ), null, 'an icon element has no font weight of its own' );
	const nav = cal( 'sgs/nav-bar-menu', INDUS );
	assert.match( ask( 'sgs/nav-bar-menu', nav, 'itemFontWeight', 'font-weight', '600', { targets: [ ...ROOT, { id: '0:badge', slot: nav.settings.itemBadgeFontWeight.slot } ] } ) ?? 'null', /^unpaired-part/ );
	assert.match( ask( 'sgs/nav-bar-menu', nav, 'itemFontWeight', 'font-weight', '600', { readSlot: '.sgs-nav-bar-menu__bar' } ) ?? 'null', /^unpaired-part/, 'another element than the root' );
	assert.match( ask( 'sgs/nav-bar-menu', nav, 'itemFontWeight', 'font-weight', '600', { targets: [ { id: '0:', slot: '' }, { id: '0:item', slot: nav.settings.itemFontWeight.slot } ] } ) ?? 'null', /^unpaired-part/, 'the draft has its own element at the part' );
} );
