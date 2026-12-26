// Proves FR-47-1 / R-47-3: one engine maps a measured property on a calibrated slot to a write in the block's
// storage shape, or returns a gap. Covers §3.1's done line: heading line-height as a tier object with its unit,
// container padding as a box inside a tier object, a flat_sibling logo width, and an unknown property.
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { resolve, resolveDiscovered, resolveViaAncestor, blockContext, splitProperty, tiersOf, fluidForm, timeToMs } from '../lib/resolve.mjs';
import { parseColour } from '../lib/normalise.mjs';

const db = openDb();
const snapshot = { palette: [ { slug: 'text-label', colour: parseColour( '#8A8278' ) } ], spacing: [], fontSizes: [] };
const cal = ( settings ) => ( { settings } );

test( 'heading line-height: a tier object in the unit companion (em), from measured px', () => {
	const r = resolve( { block: 'sgs/heading', slot: '', prop: 'line-height', perWidth: { 375: '21px', 768: '21px', 1440: '27px', 1920: '27px' }, fontPx: { 375: 14, 768: 14, 1440: 18 } },
		{ db, snapshot, calibration: cal( { lineHeight: { slot: '', property: 'line-height' } } ) } );
	assert.deepEqual( r.writes, [ { attr: 'lineHeight', value: { mobile: 1.5, tablet: 1.5, desktop: 1.5 }, merge: 'deep' } ] );
} );

test( 'container padding-top: one side of a box inside a tier object', () => {
	const r = resolve( { block: 'sgs/container', slot: '.sgs-container__inner', prop: 'padding-top', perWidth: { 375: '56px', 1440: '104px' } },
		{ db, snapshot, calibration: cal( { padding: { slot: '.sgs-container__inner', property: 'padding' } } ) } );
	assert.deepEqual( r.writes, [ { attr: 'padding', value: { mobile: { top: '56px' }, desktop: { top: '104px' } }, merge: 'deep' } ] );
} );

test( 'MUST FAIL: a box with a <name>Tier partner holds a narrower width in the partner, not a gap', () => {
	const ask = ( perWidth, attributes = {} ) => resolve( { block: 'sgs/product-card', slot: 'body', prop: 'padding-top', perWidth, node: { name: 'sgs/product-card', attributes } },
		{ db, snapshot, calibration: cal( { cardPadding: { slot: 'body', property: 'padding' } } ) } );
	assert.deepEqual( ask( { 375: '12px', 768: '16px', 1440: '16px' } ).writes, [ { attr: 'cardPadding', value: { top: '16px' }, merge: 'deep' }, { attr: 'cardPaddingTier', value: { mobile: { top: '12px' } }, merge: 'deep' } ] );
	assert.deepEqual( ask( { 375: '16px', 768: '16px', 1440: '16px' } ).writes, [ { attr: 'cardPadding', value: { top: '16px' }, merge: 'deep' } ] );
} );

test( 'MUST FAIL: every setting the database gives a <name>Tier partner holds a narrower value in it (the class, not one block)', () => {
	// A share of two columns is no length: lib/fill-buybox-columns.mjs works it out from the columns' widths and writes the partner itself.
	const pairs = db.prepare( "SELECT a.block_slug AS block, a.attr_name AS attr, a.css_property AS property, a.box_family AS family FROM block_attributes a JOIN block_attributes b ON b.block_slug = a.block_slug AND b.attr_name = a.attr_name || 'Tier' AND b.tier_shape = 'tier_object' WHERE a.css_property IS NOT NULL AND a.css_property <> 'grid-template-columns'" ).all();
	assert.ok( pairs.length, 'no pair to check' );
	for ( const p of pairs ) {
		const prop = /^(padding|margin)$/.test( p.property ) ? `${ p.property }-top` : p.property;
		const r = resolve( { block: p.block, slot: 'x', prop, perWidth: { 375: '12px', 768: '16px', 1440: '16px' }, node: { name: p.block, attributes: {} } }, { db, snapshot, calibration: cal( { [ p.attr ]: { slot: 'x', property: p.property } } ) } );
		assert.ok( r.writes?.some( ( w ) => w.attr === `${ p.attr }Tier` ), `${ p.block } ${ p.attr }: ${ JSON.stringify( r ) }` );
	}
} );

test( 'logo width: one flat_sibling attribute per tier, a tier equal to the wider one is not written', () => {
	const cals = cal( { width: { slot: '', property: 'width' }, widthTablet: { slot: '', property: 'width' }, widthMobile: { slot: '', property: 'width' } } );
	const three = resolve( { block: 'sgs/responsive-logo', slot: '', prop: 'width', perWidth: { 1440: '200px', 768: '160px', 375: '120px' } }, { db, snapshot, calibration: cals } );
	assert.deepEqual( three.writes.map( ( w ) => [ w.attr, w.value ] ).sort(), [ [ 'width', 200 ], [ 'widthMobile', 120 ], [ 'widthTablet', 160 ] ] );
	const two = resolve( { block: 'sgs/responsive-logo', slot: '', prop: 'width', perWidth: { 1440: '200px', 768: '200px', 375: '120px' } }, { db, snapshot, calibration: cals } );
	assert.deepEqual( two.writes.map( ( w ) => [ w.attr, w.value ] ).sort(), [ [ 'width', 200 ], [ 'widthMobile', 120 ] ] );
} );

test( 'container background image: no setting paints the picture (the media slot owns it), so the resolver reports a gap and writes no bare url', () => {
	const r = resolve( { block: 'sgs/container', slot: '', prop: 'background-image', perWidth: { 1440: 'url("https://x.test/a.jpg")', 375: 'url("https://x.test/b.jpg")' } }, { db, snapshot, calibration: cal( {} ) } );
	assert.equal( r.gap, 'no-setting' );
	assert.equal( r.writes, undefined );
} );

test( 'a colour snaps to the palette slug', () => {
	const r = resolve( { block: 'sgs/heading', slot: '', prop: 'color', perWidth: { 1440: 'rgb(138, 130, 120)', 375: 'rgb(138, 130, 120)' } },
		{ db, snapshot, calibration: cal( { textColour: { slot: '', property: 'color' } } ) } );
	assert.deepEqual( r.writes, [ { attr: 'textColour', value: 'text-label', merge: 'replace' } ] );
} );

test( 'gaps: uncalibrated, wrong slot, one-value setting differing by width', () => {
	const base = { block: 'sgs/heading', slot: '', prop: 'line-height', perWidth: { 1440: '27px' }, fontPx: { 1440: 18 } };
	assert.equal( resolve( base, { db, snapshot, calibration: null } ).gap, 'uncalibrated' );
	assert.equal( resolve( { ...base, slot: '.sgs-heading__inner' }, { db, snapshot, calibration: cal( { lineHeight: { slot: '' } } ) } ).gap, 'no-setting' );
	assert.equal( resolve( { block: 'sgs/heading', slot: '', prop: 'text-transform', perWidth: { 1440: 'uppercase', 375: 'none' } }, { db, snapshot, calibration: cal( { textTransform: { slot: '' } } ) } ).gap, 'shape' );
} );

// Spec 48 FR-48-74: the desktop tier is read at 1440 alone; 1920 confirms. A heading font size reading 48px at 1440 and
// 52px at 1920, on a setting whose calibration lists clamp and vw among its forms (as the live heading cache does).
const FONT = { block: 'sgs/heading', slot: '', prop: 'font-size', perWidth: { 375: '32px', 768: '40px', 1440: '48px', 1920: '52px' } };
const fontCal = ( forms ) => cal( { fontSize: { slot: '', property: 'font-size', forms } } );

test( 'MUST FAIL WITH THE 1920 MERGE: a 1440/1920 difference writes desktop from 1440, no gap, with an I-calibration note', () => {
	const r = resolve( FONT, { db, snapshot, calibration: fontCal( [ 'clamp', 'vw' ] ) } );
	assert.equal( r.gap, undefined );
	assert.deepEqual( r.writes, [ { attr: 'fontSize', value: { mobile: 32, tablet: 40, desktop: 48 }, merge: 'deep' } ] );
	assert.deepEqual( { ...r.instrumentDebt, detail: undefined }, { class: 'I-calibration', property: 'font-size', at1440: '48px', at1920: '52px', detail: undefined } );
	assert.equal( r.fluid, undefined );
	// Negative control: 1920 agreeing with 1440 carries no note.
	assert.equal( resolve( { ...FONT, perWidth: { ...FONT.perWidth, 1920: '48px' } }, { db, snapshot, calibration: fontCal( [ 'clamp', 'vw' ] ) } ).instrumentDebt, undefined );
	assert.deepEqual( tiersOf( FONT.perWidth, 'font-size' ), { tiers: { mobile: '32px', tablet: '40px', desktop: '48px' }, confirm: { at1440: '48px', at1920: '52px' } } );
} );

test( 'MUST FAIL WITH THE 1920 MERGE: a declared clamp() with the same readings goes to the fluid path', () => {
	const declared = 'clamp(32px, 2vw + 24px, 56px)';
	const r = resolve( { ...FONT, declared }, { db, snapshot, calibration: fontCal( [ 'clamp', 'vw' ] ) } );
	assert.equal( r.gap, undefined );
	assert.deepEqual( r.writes, [ { attr: 'fontSize', value: { desktop: declared }, merge: 'deep' } ] );
	assert.deepEqual( r.fluid, { declared, form: 'clamp', accepted: true } );
	assert.equal( r.instrumentDebt, undefined );
	// A declared value per width ({ width: value }) is read at 1440.
	assert.deepEqual( resolve( { ...FONT, declared: { 375: declared, 1440: declared } }, { db, snapshot, calibration: fontCal( [ 'clamp' ] ) } ).writes, r.writes );
	// Not over-broad: a setting whose calibration does not list clamp is written per tier from 375, 768 and 1440, as debt.
	const per = resolve( { ...FONT, declared }, { db, snapshot, calibration: fontCal( [] ) } );
	assert.deepEqual( per.writes, [ { attr: 'fontSize', value: { mobile: 32, tablet: 40, desktop: 48 }, merge: 'deep' } ] );
	assert.equal( per.fluid.accepted, false );
	assert.equal( per.instrumentDebt.class, 'I-calibration' );
} );

test( 'a shape gap stays for a value the setting cannot hold, 1920 aside', () => {
	assert.equal( resolve( { block: 'sgs/heading', slot: '', prop: 'text-transform', perWidth: { 1440: 'uppercase', 1920: 'none', 375: 'none' } }, { db, snapshot, calibration: cal( { textTransform: { slot: '' } } ) } ).gap, 'shape' );
	assert.equal( fluidForm( 'clamp(1rem, 2vw, 3rem)' ), 'clamp' );
	assert.equal( fluidForm( '4vw' ), 'vw' );
	assert.equal( fluidForm( '48px' ), null );
} );

test( 'a state setting with no calibration entry is uncalibrated, not a missing setting', () => {
	const row = db.prepare( "SELECT block_slug, css_property FROM block_attributes WHERE source='sgs' AND css_state='scrolled' AND css_property NOT LIKE '%,%' LIMIT 1" ).get();
	const r = resolve( { block: row.block_slug, slot: '', prop: row.css_property, state: 'scrolled', perWidth: { 1440: '1px' } }, { db, snapshot, calibration: cal( {} ) } );
	assert.equal( r.gap, 'uncalibrated' );
} );

test( 'MUST FAIL TO WRITE: an unknown property returns no-setting and no write', () => {
	const r = resolve( { block: 'sgs/heading', slot: '', prop: 'mask-composite', perWidth: { 1440: 'add' } }, { db, snapshot, calibration: cal( {} ) } );
	assert.equal( r.gap, 'no-setting' );
	assert.equal( r.writes, undefined );
} );

test( 'longhands map to the database shorthand and a side', () => {
	assert.deepEqual( splitProperty( 'margin-left' ), { short: 'margin', side: 'left' } );
	assert.deepEqual( splitProperty( 'border-top-color' ), { short: 'border-color', side: 'top' } );
	assert.deepEqual( tiersOf( { 375: '1px', 1440: '2px' }, 'x' ).tiers, { mobile: '1px', desktop: '2px' } );
} );

// A layout mode with no css_property, as calibration discovers it: flex and stack both give display flex on the inner
// element; only stack gives a column. The draft's other properties of that element decide.
const discovered = { discovered: { layout: {
	display: { slots: [ '.sgs-container__inner' ], values: { flex: { 375: 'flex', 768: 'flex', 1440: 'flex' }, stack: { 375: 'flex', 768: 'flex', 1440: 'flex' }, grid: { 375: 'grid', 768: 'grid', 1440: 'grid' } } },
	'flex-direction': { slots: [ '.sgs-container__inner' ], values: { stack: { 375: 'column', 768: 'column', 1440: 'column' } } },
} } };

test( 'a discovered layout setting: the value whose effects match the draft, ties broken by sibling properties', () => {
	const r = resolveDiscovered( { slot: '.sgs-container__inner', prop: 'display', perWidth: { 375: 'flex', 1440: 'flex', 1920: 'flex' }, siblings: { 'flex-direction': { 375: 'column', 1440: 'column' } } }, discovered );
	assert.deepEqual( r.writes, [ { attr: 'layout', value: 'stack', merge: 'replace' } ] );
	assert.equal( resolveDiscovered( { slot: '.sgs-container__inner', prop: 'display', perWidth: { 1440: 'block' } }, discovered ), null );
} );

test( 'MUST FAIL TO WRITE: two values with the same effect and no deciding sibling stay ambiguous', () => {
	const r = resolveDiscovered( { slot: '.sgs-container__inner', prop: 'display', perWidth: { 1440: 'flex' } }, discovered );
	assert.equal( r.gap, 'ambiguous' );
	assert.equal( r.writes, undefined );
} );

// The real sgs/container layout entries (cache/container.json, calibrated 2026-10-11, and the indus-test default paint
// cache/indus-test/container.paint.json), inlined. The three hide toggles paint display on the root at one width each;
// layout is discovered (no css_property): flex and stack both give display flex, only stack records a flex-direction
// (column), and the default instance paints display block, flex-direction row on both elements.
const layoutPaint = { display: 'block', 'flex-direction': 'row', 'flex-wrap': 'nowrap' };
const hide = ( w ) => ( { slot: '', slots: [ '' ], property: 'display', state: null, forms: [], transform: null, reachedAt: [ w ], effects: [ '|left', '|top', '|width', '|height' ], variants: [ 0, 1, 2, 3, 4 ] } );
const allHides = { sgsHideOnDesktop: hide( 1440 ), sgsHideOnMobile: hide( 375 ), sgsHideOnTablet: hide( 768 ) };
const layoutCal = ( settings = allHides ) => ( {
	settings,
	discovered: { layout: {
		display: { slots: [ '.sgs-container__inner', '' ], values: { flex: { 375: 'flex', 768: 'flex', 1440: 'flex' }, stack: { 375: 'flex', 768: 'flex', 1440: 'flex' }, grid: { 375: 'grid', 768: 'grid', 1440: 'grid' } } },
		'flex-wrap': { slots: [ '.sgs-container__inner' ], values: { flex: { 375: 'wrap', 768: 'wrap', 1440: 'wrap' } } },
		'flex-direction': { slots: [ '' ], values: { stack: { 375: 'column', 768: 'column', 1440: 'column' } } },
	} },
	elements: { '': { 375: layoutPaint, 768: layoutPaint, 1440: layoutPaint }, '.sgs-container__inner': { 375: layoutPaint, 768: layoutPaint, 1440: layoutPaint } },
} );
const every = ( v ) => ( { 375: v, 768: v, 1440: v } );
const layoutRow = ( slot, display, siblings = {} ) => resolve( { block: 'sgs/container', slot, prop: 'display', perWidth: every( display ), siblings, current: {} }, { db, snapshot, calibration: layoutCal() } );

test( 'MUST FAIL WITHOUT EITHER FIX: a root flex-row draft writes layout=flex (hide toggles cannot give flex; stack would turn it to a column)', () => {
	assert.deepEqual( layoutRow( '', 'flex', { 'flex-direction': every( 'row' ) } ).writes, [ { attr: 'layout', value: 'flex', merge: 'replace' } ] );
} );

test( 'MUST FAIL WITHOUT THE TOGGLE FILTER: a root grid draft writes layout=grid', () => {
	assert.deepEqual( layoutRow( '', 'grid' ).writes, [ { attr: 'layout', value: 'grid', merge: 'replace' } ] );
} );

test( 'MUST FAIL WITHOUT THE DEFAULT-PAINT RULE: an inner flex-row draft writes layout=flex; a root column draft writes stack (it needs the toggle filter too)', () => {
	assert.deepEqual( layoutRow( '.sgs-container__inner', 'flex', { 'flex-direction': every( 'row' ) } ).writes, [ { attr: 'layout', value: 'flex', merge: 'replace' } ] );
	assert.deepEqual( layoutRow( '', 'flex', { 'flex-direction': every( 'column' ) } ).writes, [ { attr: 'layout', value: 'stack', merge: 'replace' } ] );
	// No deciding sibling: still a tie, never a guess.
	assert.equal( layoutRow( '', 'flex' ).gap, 'ambiguous' );
} );

test( 'negative control: a desktop-only display:none still reaches the desktop hide toggle, the other two dropped', () => {
	const row = { block: 'sgs/container', slot: '', prop: 'display', perWidth: { 375: 'block', 768: 'block', 1440: 'none' }, current: {} };
	const r = resolve( row, { db, snapshot, calibration: layoutCal() } );
	// The toggle alone is tied, so the row reaches its value check (a yes/no setting never takes a measured keyword),
	// exactly as when it is the only setting calibrated; an over-broad filter would leave no-setting.
	assert.equal( r.gap, 'shape' );
	assert.deepEqual( r, resolve( row, { db, snapshot, calibration: layoutCal( { sgsHideOnDesktop: allHides.sgsHideOnDesktop } ) } ) );
} );

// A padding or margin box prints only its set sides (sgs_box_object_longhands, CR6), so a side written into an empty
// box is written alone: the others keep the stylesheet's value or a wider tier's. A border width prints 0 for every
// unset side, so the first side written into an empty width box brings the others at their calibrated default paint.
const padCal = { settings: { padding: { slot: '.sgs-container__inner', property: 'padding' } }, elements: { '.sgs-container__inner': {
	375: { 'padding-top': '12px', 'padding-right': '24px', 'padding-bottom': '12px', 'padding-left': '24px' },
	1440: { 'padding-top': '16px', 'padding-right': '24px', 'padding-bottom': '16px', 'padding-left': '24px' } } } };
const labelCal = { settings: { padding: { slot: '', property: 'padding' } }, elements: { '': padCal.elements[ '.sgs-container__inner' ] } };
const pillPaint = ( top, bottom ) => ( { 'border-top-width': top, 'border-right-width': '2px', 'border-bottom-width': bottom, 'border-left-width': '2px' } );
const pillCal = { settings: { pillBorderWidth: { slot: '', property: 'border-width', sides: [ 'flat', 'device' ] } }, elements: { '': { 375: pillPaint( '1px', '1px' ), 1440: pillPaint( '3px', '3px' ) } } };

test( 'MUST FAIL TO SEED: one side into an empty longhand box is written alone (CR6)', () => {
	const r = resolve( { block: 'sgs/container', slot: '.sgs-container__inner', prop: 'padding-top', perWidth: { 375: '0px', 1440: '0px' } }, { db, snapshot, calibration: padCal } );
	assert.deepEqual( r.writes[ 0 ].value, { mobile: { top: '0px' }, desktop: { top: '0px' } } );
} );

test( 'MUST FAIL TO SEED: a label padding box (a longhand box since P2-b) is written one side alone', () => {
	const r = resolve( { block: 'sgs/label', slot: '', prop: 'padding-top', perWidth: { 375: '0px', 1440: '0px' } }, { db, snapshot, calibration: labelCal } );
	assert.deepEqual( r.writes[ 0 ].value, { mobile: { top: '0px' }, desktop: { top: '0px' } } );
} );

test( 'not over-narrowed: a border width keeps the other sides at their default paint', () => {
	const r = resolve( { block: 'sgs/cart', slot: '', prop: 'border-top-width', perWidth: { 375: '0px', 1440: '0px' } }, { db, snapshot, calibration: pillCal } );
	assert.deepEqual( r.writes[ 0 ].value, { mobile: { top: '0px', right: '2px', bottom: '1px', left: '2px' }, desktop: { top: '0px', right: '2px', bottom: '3px', left: '2px' } } );
} );

test( 'a box that already holds sides is merged, never re-seeded', () => {
	const r = resolve( { block: 'sgs/container', slot: '.sgs-container__inner', prop: 'padding-top', perWidth: { 1440: '0px' }, current: { padding: { desktop: { bottom: '8px' } } } }, { db, snapshot, calibration: padCal } );
	assert.deepEqual( r.writes[ 0 ].value, { desktop: { top: '0px' } } );
} );

// An empty phone tier of a longhand box is not seeded at all: the cascade carries the node's desktop sides into it
// (Bean, 2026-10-07: a mobile tier that sets one side inherits the wider tier's other sides). Seeding would freeze
// sides the client never chose.
test( 'MUST FAIL TO FREEZE: an empty phone tier of a longhand box carries only the measured side (CR6)', () => {
	const r = resolve( { block: 'sgs/container', slot: '.sgs-container__inner', prop: 'padding-top', perWidth: { 375: '0px', 1440: '0px' }, current: { padding: { desktop: { left: '26px', right: '26px' } } } }, { db, snapshot, calibration: padCal } );
	assert.deepEqual( r.writes[ 0 ].value, { mobile: { top: '0px' }, desktop: { top: '0px' } } );
} );

test( 'MUST FAIL TO FREEZE: a label\'s empty phone tier carries only the measured side too', () => {
	const r = resolve( { block: 'sgs/label', slot: '', prop: 'padding-top', perWidth: { 375: '0px', 1440: '0px' }, current: { padding: { desktop: { left: '26px', right: '26px' } } } }, { db, snapshot, calibration: labelCal } );
	assert.deepEqual( r.writes[ 0 ].value, { mobile: { top: '0px' }, desktop: { top: '0px' } } );
} );

// A border-radius box stores corners per device (helpers-box.php::sgs_border_radius_tiers reads only topLeft,
// topRight, bottomLeft, bottomRight); side keys would be ignored on render.
import { radiusCorners } from '../lib/resolve.mjs';

test( 'quote border-radius: corners inside a tier object, from the computed shorthand', () => {
	const r = resolve( { block: 'sgs/quote', slot: '', prop: 'border-radius', perWidth: { 375: '4px', 1440: '8px 4px' } },
		{ db, snapshot, calibration: cal( { borderRadius: { slot: '', property: 'border-radius' } } ) } );
	assert.deepEqual( r.writes, [ { attr: 'borderRadius', merge: 'deep', value: {
		mobile: { topLeft: '4px', topRight: '4px', bottomRight: '4px', bottomLeft: '4px' },
		desktop: { topLeft: '8px', topRight: '4px', bottomRight: '8px', bottomLeft: '4px' },
	} } ] );
	assert.deepEqual( radiusCorners( '1px 2px 3px' ), { topLeft: '1px', topRight: '2px', bottomRight: '3px', bottomLeft: '2px' } );
	assert.equal( radiusCorners( '8px / 4px' ), null );
} );

test( 'MUST FAIL TO WRITE: a border-radius write never carries side keys', () => {
	const r = resolve( { block: 'sgs/quote', slot: '', prop: 'border-radius', perWidth: { 1440: '8px' } },
		{ db, snapshot, calibration: cal( { borderRadius: { slot: '', property: 'border-radius' } } ) } );
	for ( const tier of Object.values( r.writes[ 0 ].value ) ) {
		assert.ok( ! [ 'top', 'right', 'bottom', 'left' ].some( ( k ) => k in tier ) );
	}
} );

test( 'MUST FAIL (CR16): measured px grid tracks write as fr proportions; 1440 and 1920 agree when their proportions do', () => {
	const r = resolve( { block: 'sgs/container', slot: '.sgs-container__inner', prop: 'grid-template-columns', perWidth: { 1440: '496.562px 451.438px', 1920: '628.562px 571.438px' } },
		{ db, snapshot, calibration: cal( { gridTemplateColumns: { slot: '.sgs-container__inner', property: 'grid-template-columns' } } ) } );
	assert.deepEqual( r.writes, [ { attr: 'gridTemplateColumns', value: { desktop: 'minmax(0, 1.1fr) minmax(0, 1fr)' }, merge: 'deep' } ] );
	const kw = resolve( { block: 'sgs/container', slot: '.sgs-container__inner', prop: 'grid-template-columns', perWidth: { 1440: 'none' } },
		{ db, snapshot, calibration: cal( { gridTemplateColumns: { slot: '.sgs-container__inner', property: 'grid-template-columns' } } ) } );
	assert.equal( kw.gap, 'shape' );
	const equal = resolve( { block: 'sgs/container', slot: '.sgs-container__inner', prop: 'grid-template-columns', perWidth: { 768: '205.328px 205.328px 205.328px' } },
		{ db, snapshot, calibration: cal( { gridTemplateColumns: { slot: '.sgs-container__inner', property: 'grid-template-columns' } } ) } );
	assert.deepEqual( equal.writes[ 0 ].value, { tablet: 'repeat(3, minmax(0, 1fr))' } );
} );

test( 'MUST FAIL: an inherited setting writes a descendant row its value reaches; a setting painting the slot itself wins', () => {
	const row = { block: 'sgs/business-info', slot: '.sgs-business-info__link > .sgs-business-info__label', prop: 'color', state: 'hover', perWidth: { 768: 'rgb(111, 97, 82)', 1440: 'rgb(111, 97, 82)' } };
	const reach = { textColourHover: { slot: '', slots: [ '' ], reaches: [ '', row.slot ], property: 'color', state: 'hover' } };
	assert.deepEqual( resolve( row, { db, snapshot, calibration: cal( reach ) } ).writes.map( ( w ) => w.attr ), [ 'textColourHover' ] );
	const both = { ...reach, labelColourHover: { slot: row.slot, slots: [ row.slot ], property: 'color', state: 'hover' } };
	assert.deepEqual( resolve( row, { db, snapshot, calibration: cal( both ) } ).writes.map( ( w ) => w.attr ), [ 'labelColourHover' ] );
	assert.equal( resolve( { ...row, slot: '.sgs-business-hours__day' }, { db, snapshot, calibration: cal( reach ) } ).gap, 'no-setting' );
} );

test( 'MUST FAIL: a per-device discovered setting writes the value fitting each tier, smaller tiers only where they differ', () => {
	const calibration = { discovered: { sgsChildSizing: { 'flex-grow': { slots: [ '' ], tier: 'tier_object', values: { fill: { 375: '1', 768: '1', 1440: '1' }, fixed: { 375: '0', 768: '0', 1440: '0' } } } } } };
	const all = resolveDiscovered( { slot: '', prop: 'flex-grow', perWidth: { 375: '1', 768: '1', 1440: '1', 1920: '1' } }, calibration );
	assert.deepEqual( all.writes, [ { attr: 'sgsChildSizing', value: { desktop: 'fill' }, merge: 'deep' } ] );
	const wideOnly = resolveDiscovered( { slot: '', prop: 'flex-grow', perWidth: { 375: '2', 768: '1', 1440: '1' } }, calibration );
	assert.deepEqual( wideOnly.writes[ 0 ].value, { desktop: 'fill', mobile: '' } );
	assert.equal( resolveDiscovered( { slot: '.x', prop: 'flex-grow', perWidth: { 1440: '1' } }, calibration ), null );
} );

test( 'MUST FAIL: a per-device mode is chosen at a width only where its other keyword effects agree with the draft there: an item snap alignment declared at every width is a swipe row only where the draft grid scrolls', () => {
	const GRID = '.sgs-gallery__grid';
	const ITEM = `${ GRID } > .sgs-gallery__item:nth-of-type(1)`;
	const all = ( v ) => ( { 375: v, 768: v, 1440: v } );
	const calibration = { discovered: { layout: {
		'scroll-snap-align': { slots: [ ITEM ], tier: 'tier_object', values: { scroll: all( 'start' ), carousel: all( 'none' ) } },
		'overflow-x': { slots: [ GRID ], tier: 'tier_object', values: { scroll: all( 'auto' ), carousel: all( 'visible' ) } },
		'grid-auto-flow': { slots: [ GRID ], tier: 'tier_object', values: { scroll: all( 'column' ), carousel: all( 'row' ) } },
		'grid-auto-columns': { slots: [ GRID ], tier: 'tier_object', values: { scroll: { 375: '375px', 768: '376px', 1440: '469.333px' } } },
		'grid-template-columns': { slots: [ GRID ], tier: 'tier_object', values: { scroll: all( 'none' ) } },
	} } };
	// The draft: a six-column grid on tablet and desktop that becomes a sideways scroller below 768px, its items snapping at every width.
	const grid = { 'overflow-x': { 375: 'auto', 768: 'visible', 1440: 'visible' }, 'grid-auto-flow': { 375: 'column', 768: 'row', 1440: 'row' }, 'grid-auto-columns': { 375: '147.391px', 768: 'auto', 1440: 'auto' }, 'grid-template-columns': { 375: '147.391px 147.391px', 768: '195px 195px', 1440: '195px 195px' } };
	const drawnAt = ( s, p, w ) => ( s === GRID ? grid[ p ]?.[ w ] : undefined );
	const row = { slot: ITEM, prop: 'scroll-snap-align', perWidth: all( 'start' ) };
	assert.deepEqual( resolveDiscovered( { ...row, drawnAt }, calibration ).writes, [ { attr: 'layout', value: { desktop: '', mobile: 'scroll' }, merge: 'deep' } ], 'a swipe row on the phone, the grid above' );
	assert.deepEqual( resolveDiscovered( row, calibration ).writes[ 0 ].value, { desktop: 'scroll' }, 'negative control: with no other element read there is nothing to contradict' );
	const scrolls = ( s, p, w ) => ( s === GRID ? { 'overflow-x': 'auto', 'grid-auto-flow': 'column', 'grid-auto-columns': 'auto', 'grid-template-columns': '200px 200px' }[ p ] : undefined );
	assert.deepEqual( resolveDiscovered( { ...row, drawnAt: scrolls }, calibration ).writes[ 0 ].value, { desktop: 'scroll' }, 'a grid that scrolls at every width is a swipe row everywhere: a track length, recorded or drawn, is no contradiction' );
	assert.equal( resolveDiscovered( { ...row, drawnAt, state: 'hover' }, calibration ), null, 'a state row is not answered by resting discovery' );
} );

// A visibility toggle (an extension yes/no setting painting display) is no candidate for a draft that never hides the
// element, and never takes a measured keyword (formatValue): flex is the named layout gap, none still reaches the toggle.
test( 'a yes/no setting is never written from a measured display value', () => {
	const calibration = cal( { sgsHideOnDesktop: { slot: '', property: 'display' } } );
	const r = resolve( { block: 'sgs/container', slot: '', prop: 'display', perWidth: { 1440: 'flex', 1920: 'flex' } }, { db, snapshot, calibration } );
	assert.equal( r.gap, 'no-setting' );
	assert.match( r.detail, /no layout setting holds display:flex/ );
	assert.equal( r.writes, undefined );
	const hide = resolve( { block: 'sgs/container', slot: '', prop: 'display', perWidth: { 1440: 'none' } }, { db, snapshot, calibration } );
	assert.equal( hide.gap, 'shape' );
} );

// L1.2's keyword guard. A pseudo-namespaced setting (`anim:duration`) holds a keyword slug that the block clamps to its
// own list while block.json declares it `{ type: 'string', default: 'medium' }` with no enum. Writing the measured
// "0.3s" would be coerced back to the default on render, silently. The fixture database holds one such row.
test( 'MUST FAIL TO WRITE: a measured duration is never written into a keyword setting', () => {
	const fixture = new DatabaseSync( ':memory:' );
	fixture.exec( 'CREATE TABLE block_attributes (block_slug, attr_name, attr_type, default_value, enum_values, is_responsive, css_property, css_element, css_state, css_tier, tier_shape, box_family, source, role)' );
	fixture.exec( "INSERT INTO block_attributes (block_slug, attr_name, attr_type, default_value, css_property, source) VALUES ('sgs/card-grid', 'fixtureKeywordDuration', 'string', '\"medium\"', 'anim:duration', 'sgs-ext')" );
	const calibration = cal( { fixtureKeywordDuration: { slot: '', slots: [ '' ], property: 'animation-duration' } } );
	const r = resolve( { block: 'sgs/card-grid', slot: '', prop: 'animation-duration', perWidth: { 375: '0.3s', 768: '0.3s', 1440: '0.3s' } }, { db: fixture, snapshot, calibration } );
	assert.equal( r.gap, 'shape' );
	assert.equal( r.writes, undefined );
	assert.match( r.detail, /keyword/ );
} );

// L1.3: slots compare under the same loose rule as every other path comparison, so a setting discovered on the
// fixture's second repetition is found on a client's first; and a state-qualified row consults discovery, matching the
// state discovery recorded. No cache file records a state on a discovered entry today (94 files, 0 entries with a
// state), so the state half opens the path without moving a row: a resting measurement must never answer an open row.
const indexedDiscovery = { discovered: { sgsChildSizing: { 'flex-grow': {
	slots: [ '.sgs-mega-panel__content > .sgs-mega-group:nth-of-type(2)' ],
	values: { fill: { 375: '1', 768: '1', 1440: '1' } },
} } } };

test( 'MUST FAIL: a discovered slot matches a client path under anyIndex, and a state-qualified row reaches discovery', () => {
	const at = ( over ) => resolveDiscovered( { slot: '.sgs-mega-panel__content > .sgs-mega-group:nth-of-type(1)', prop: 'flex-grow', perWidth: { 1440: '1' }, ...over }, indexedDiscovery );
	assert.equal( at( {} ), null, 'without anyIndex the indices must still differ' );
	assert.deepEqual( at( { anyIndex: true } ).writes, [ { attr: 'sgsChildSizing', value: 'fill', merge: 'replace' } ] );
	// A hover row consults discovery, and an entry recording no state answers rest rows only.
	assert.equal( at( { anyIndex: true, state: 'hover' } ), null );
	const stated = { discovered: { hoverFadeDuration: { 'transition-duration': { slots: [ '' ], state: 'hover', values: { fast: { 1440: '0.15s' } } } } } };
	assert.deepEqual( resolveDiscovered( { slot: '', prop: 'transition-duration', perWidth: { 1440: '0.15s' }, state: 'hover' }, stated ).writes,
		[ { attr: 'hoverFadeDuration', value: 'fast', merge: 'replace' } ] );
	assert.equal( resolveDiscovered( { slot: '', prop: 'transition-duration', perWidth: { 1440: '0.15s' } }, stated ), null, 'a hover discovery never answers a rest row' );
} );

// ── FR-47-8 / R-47-12, the canvas-awareness hop (L1.4) ───────────────────────────────────────────────────────────────
// Every fixture below is a REAL draft node, named with the surface and ref it was measured on. No cache/ read: the
// calibration is inlined from what cache/<block>.json records for that setting.

// The mega-lenses mega-group padding row: sites/eye-care-ward-end/build/qa/solve/mega-lenses (2026-10-05), surface
// mega-lenses (canvas: true, states { "mega-lenses": null }), row cr-ref-mega-lenses-1, block sgs/mega-group, path "",
// padding-top 26px against 0px at 1440 and 1920. sgs/mega-group declares NO padding setting at all, and its nearest
// owner cr-ref-mega-lenses-0 is sgs/mega-panel at the path below. cache/mega-panel.json records panelPadding on the
// panel root alone, so nothing proves it paints the group: the hop cites it and refuses to write.
const MEGA_GROUP = { block: 'sgs/mega-group', slot: '', prop: 'padding-top', state: null, perWidth: { 1440: '26px', 1920: '26px' } };
const MEGA_PANEL = {
	ref: 'cr-ref-mega-lenses-0',
	block: 'sgs/mega-panel',
	path: '.sgs-mega-panel__content > .sgs-mega-group:nth-of-type(1)',
	tag: 'a',
	attributes: {},
	calibration: { settings: { panelPadding: { property: 'padding', slot: '', slots: [ '' ] }, brandsEyebrowPadding: { property: 'padding', slot: '.sgs-mega-panel__eyebrow', slots: [ '.sgs-mega-panel__eyebrow' ] } } },
};

test( 'MUST FAIL: the real mega-group padding row is canvas-settable, citing sgs/mega-panel::panelPadding, with no write', () => {
	const r = resolveViaAncestor( MEGA_GROUP, { db, snapshot, canvas: true, ancestors: [ MEGA_PANEL ], measuredSlots: [ MEGA_PANEL.path ] } );
	assert.equal( r.gap, 'canvas-settable' );
	assert.equal( r.writes, undefined );
	assert.equal( r.cite.block, 'sgs/mega-panel' );
	assert.equal( r.cite.setting, 'panelPadding' );
	assert.equal( r.cite.via, 'declared', 'the panel declares padding; nothing proves it paints the group' );
} );

test( 'the negative control: off a canvas the same row keeps its class and only gains the citation as evidence', () => {
	const r = resolveViaAncestor( MEGA_GROUP, { db, snapshot, canvas: false, ancestors: [ MEGA_PANEL ], measuredSlots: [ MEGA_PANEL.path ] } );
	assert.equal( r.gap, undefined );
	assert.equal( r.writes, undefined );
	assert.equal( r.cite.setting, 'panelPadding' );
} );

// The real accordion-item header-padding node: sites/eye-care-ward-end/build/qa/solve/help (2026-10-05), surface help
// (not a canvas), rows cr-ref-help-17 (pair faq-question-1, rest) and cr-ref-help-19 (pair faq-question-2, walker
// state faq-item2-open → setting state "open"), both on path ".sgs-accordion-item__header". Their owner
// cr-ref-help-16 is sgs/accordion. accordion-item/render.php reads the value from block context, and cache/
// accordion.json records headerPadding painting BOTH items' headers.
const ACCORDION = {
	ref: 'cr-ref-help-16',
	block: 'sgs/accordion',
	path: '.sgs-container:nth-of-type(2) > .sgs-accordion-item__header',
	tag: 'summary',
	attributes: {},
	calibration: { settings: { headerPadding: { property: 'padding', state: null, slot: '.sgs-container:nth-of-type(1) > .sgs-accordion-item__header',
		slots: [ '.sgs-container:nth-of-type(1) > .sgs-accordion-item__header', '.sgs-container:nth-of-type(2) > .sgs-accordion-item__header' ] } } },
};
const ITEM_HEADERS = [ '.sgs-container:nth-of-type(1) > .sgs-accordion-item__header', '.sgs-container:nth-of-type(2) > .sgs-accordion-item__header' ];

test( 'MUST FAIL: the block-context channel explains the real accordion header padding, citing sgs/accordion::headerPadding', () => {
	const row = { block: 'sgs/accordion-item', slot: '.sgs-accordion-item__header', prop: 'padding-top', state: null, perWidth: { 375: '20px', 768: '20px', 1440: '20px' } };
	const r = resolveViaAncestor( row, { db, snapshot, canvas: false, ancestors: [ ACCORDION ], measuredSlots: ITEM_HEADERS } );
	assert.equal( r.cite.block, 'sgs/accordion' );
	assert.equal( r.cite.setting, 'headerPadding' );
	assert.equal( r.cite.via, 'calibration' );
	// R-47-5: headerPadding paints both measured item headers, so the write belongs on the child, never on the parent.
	assert.deepEqual( r.cite.measuredDescendants.sort(), [ ...ITEM_HEADERS ].sort() );
	assert.equal( r.writes, undefined );
	// block.json's channel is read, not guessed: the item uses the key the accordion provides for that attribute.
	assert.equal( blockContext( 'sgs/accordion' ).provides[ 'sgs/accordionHeaderPadding' ], 'headerPadding' );
	assert.ok( blockContext( 'sgs/accordion-item' ).uses.includes( 'sgs/accordionHeaderPadding' ) );
} );

test( 'MUST REFUSE THE CITATION: the real open-state accordion row cites nothing, because no open-state setting exists', () => {
	// cr-ref-help-19 was measured in walker state faq-item2-open, which help maps to the setting state "open".
	// sgs/accordion declares padding at rest only, so citing headerPadding here would be the false positive this hop
	// exists to avoid: the row stays exactly as it is classed today.
	const row = { block: 'sgs/accordion-item', slot: '.sgs-accordion-item__header', prop: 'padding-top', state: 'open', perWidth: { 375: '20px', 1440: '20px' } };
	assert.equal( resolveViaAncestor( row, { db, snapshot, canvas: true, ancestors: [ ACCORDION ], measuredSlots: ITEM_HEADERS } ), null );
} );

test( 'MUST FAIL TO WRITE: a container ancestor whose typography reaches several measured descendants is never written', () => {
	const paths = [ '.sgs-container__inner > h3', '.sgs-container__inner > p', '.sgs-container__inner > .sgs-icon-list > .sgs-icon-list__item' ];
	const container = { ref: 'cr-ref-header-3', block: 'sgs/container', path: paths[ 0 ], tag: 'h3', attributes: {},
		calibration: { settings: { textColour: { property: 'color', slot: '', slots: [ '' ], reaches: [ '', ...paths ] } } } };
	const row = { block: 'sgs/heading', slot: '', prop: 'color', state: null, perWidth: { 1440: 'rgb(138, 130, 120)' } };
	const r = resolveViaAncestor( row, { db, snapshot, canvas: true, ancestors: [ container ], measuredSlots: paths } );
	assert.equal( r.gap, 'canvas-settable' );
	assert.equal( r.writes, undefined );
	assert.equal( r.cite.measuredDescendants.length, 3 );
	// One measured descendant and the write is proven, so the guard is a real gate and not a blanket refusal.
	const one = resolveViaAncestor( row, { db, snapshot, canvas: true, ancestors: [ container ], measuredSlots: [ paths[ 0 ] ] } );
	assert.deepEqual( one.writes.map( ( w ) => w.attr ), [ 'textColour' ] );
	assert.equal( one.on.block, 'sgs/container' );
} );

test( 'nothing in the chain declaring the property returns null, so the caller keeps its own gap', () => {
	const row = { block: 'sgs/mega-group', slot: '', prop: 'mask-composite', state: null, perWidth: { 1440: 'add' } };
	assert.equal( resolveViaAncestor( row, { db, snapshot, canvas: true, ancestors: [ MEGA_PANEL ], measuredSlots: [ MEGA_PANEL.path ] } ), null );
	assert.equal( resolveViaAncestor( MEGA_GROUP, { db, snapshot, canvas: true, ancestors: [] } ), null );
} );

// A time setting holds whole milliseconds (sgs/hero declares transitionDuration as a string, default "300").
const timeWrite = ( raw ) => resolve( { block: 'sgs/hero', slot: '', prop: 'transition-duration', perWidth: { 1440: raw, 375: raw } },
	{ db, snapshot, calibration: cal( { transitionDuration: { slot: '', property: 'transition-duration' } } ) } );

test( 'transition-duration: seconds become integer milliseconds (0.25s is 250, 1s is 1000), never a decimal or a unit', () => {
	assert.equal( timeToMs( '0.25s' ), 250 );
	assert.equal( timeToMs( '1s' ), 1000 );
	assert.equal( timeToMs( '0.3s' ), 300 );
	assert.equal( timeToMs( '0.0005s' ), 1 );
	const w = timeWrite( '0.25s' );
	assert.deepEqual( w.writes?.map( ( x ) => x.value ), [ '250' ], JSON.stringify( w ) );
	assert.equal( timeWrite( '1s' ).writes?.[ 0 ]?.value, '1000' );
} );

test( 'transition-duration: not over-suppressing, milliseconds and a real zero survive; a non-time is refused', () => {
	assert.equal( timeToMs( '250ms' ), 250 );
	assert.equal( timeToMs( '0s' ), 0 );
	assert.equal( timeToMs( '0ms' ), 0 );
	assert.equal( timeWrite( '250ms' ).writes?.[ 0 ]?.value, '250' );
	assert.equal( timeWrite( '0s' ).writes?.[ 0 ]?.value, '0' );
	assert.equal( timeToMs( '-1s' ), null );
	assert.equal( timeToMs( '0.2s, 0.3s' ), null );
	assert.equal( timeToMs( 'ease' ), null );
	assert.equal( timeWrite( 'ease' ).writes, undefined );
} );

test( 'scrim blur: a measured backdrop-filter blur() writes the length the per-device setting holds; none is no blur', () => {
	const calibration = cal( { scrimBlur: { slot: '@scrim', property: 'backdrop-filter' } } );
	const r = resolve( { block: 'sgs/nav-drawer', slot: '@scrim', prop: 'backdrop-filter', perWidth: { 375: 'blur(2px)', 768: 'blur(2px)', 1440: 'blur(2px)' } }, { db, snapshot, calibration } );
	assert.deepEqual( r.writes, [ { attr: 'scrimBlur', value: { mobile: '2px', tablet: '2px', desktop: '2px' }, merge: 'deep' } ] );
	const none = resolve( { block: 'sgs/nav-drawer', slot: '@scrim', prop: 'backdrop-filter', perWidth: { 1440: 'none' } }, { db, snapshot, calibration } );
	assert.deepEqual( none.writes, [ { attr: 'scrimBlur', value: { desktop: '0px' }, merge: 'deep' } ] );
	// A filter list the setting cannot hold (a second function) is a gap, never written as text.
	const list = resolve( { block: 'sgs/nav-drawer', slot: '@scrim', prop: 'backdrop-filter', perWidth: { 1440: 'blur(2px) saturate(1.2)' } }, { db, snapshot, calibration } );
	assert.ok( list.gap, `expected a gap, got ${ JSON.stringify( list ) }` );
} );
