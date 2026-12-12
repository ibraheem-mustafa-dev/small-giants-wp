// The residual Custom CSS pass (lib/fill-residual-css.mjs::residualCssWrites) never writes a property that a setting this node holds
// already paints on that element, and never lets a resting rule outrank a state setting of the same node. One rule, five shapes:
//   a masked gradient ring on the root (a non-visible overflow would clip it), a button icon circle (iconBackground draws the radius),
//   a map filter (mapFilter), a card's resting shadow (showShadow false draws none), and a resting value beside a hover setting.
// Inputs are saved Fill outputs of each clone: Indus's footer and map, Mama's arrow buttons and product cards, Eye Care's cards.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { world, row, calOf, css, db as realDb, W, snapshot } from './fixtures/fix-pipeline-world.mjs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { paintedByHeld } from '../lib/fill-residual-owned.mjs';
import { DB_PATH } from '../lib/db.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const BLOCKS = path.join( HERE, '..', '..', '..', 'plugins', 'sgs-blocks', 'src', 'blocks' );

// The framework DB as /sgs-update seeds it from this checkout: a private copy whose `owns_css` column holds every setting's
// `sgs.ownsCss` from block.json, the seeder's own rule (sorted, unique). The shared DB is only copied, never opened for writing.
function seededDb() {
	const file = path.join( process.env.TEMP || os.tmpdir(), `owns-css-${ process.pid }.db` );
	fs.copyFileSync( DB_PATH, file );
	const rw = new DatabaseSync( file );
	rw.exec( 'UPDATE block_attributes SET owns_css = NULL' );
	for ( const dir of fs.readdirSync( BLOCKS ) ) {
		const bj = path.join( BLOCKS, dir, 'block.json' );
		if ( ! fs.existsSync( bj ) ) {
			continue;
		}
		const j = JSON.parse( fs.readFileSync( bj, 'utf8' ) );
		for ( const [ attr, spec ] of Object.entries( j.attributes || {} ) ) {
			const owns = spec?.sgs?.ownsCss;
			Array.isArray( owns ) && owns.length && rw.prepare( 'UPDATE block_attributes SET owns_css = ? WHERE block_slug = ? AND attr_name = ?' ).run( JSON.stringify( [ ...new Set( owns ) ].sort() ), j.name, attr );
		}
	}
	rw.close();
	return new DatabaseSync( file, { readOnly: true } );
}
const seeded = seededDb();
test.after( () => seeded.close() );

// `runResidual` of the shared fixture on the DB as seeded from this checkout.
function run( w, rows, { client } = {} ) {
	const cal = calOf( w.block, client );
	return residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db: seeded, unmapped: rows, calFor: () => cal, snapshot, scope: 'fix', date: '2026-12-12' } );
}
const written = ( w ) => css( w ) ?? '';
const refusedProps = ( out ) => out.refused.map( ( r ) => r.property );

// Indus footer root (cr-ref-footer-0, build/footer.origin.json `decided`): a 5px gradient top border and the draft's clipping overflow.
const INDUS_FOOTER_ROOT = {
	borderWidth: { top: '5px', right: '0px', bottom: '0px', left: '0px' },
	borderStyle: { desktop: 'solid' },
	borderColourGradient: { desktop: 'linear-gradient(90deg, rgb(216, 202, 80) 0%, rgb(231, 215, 104) 30%, rgb(46, 173, 226) 70%, rgb(10, 126, 168) 100%)' },
	contentWidth: { desktop: 'full' },
	padding: { desktop: { top: '75px', right: '0px', bottom: '0px', left: '0px' }, mobile: { top: '51px', right: '0px', bottom: '0px', left: '0px' } },
};

test( 'Indus footer root: no overflow rule on a root that paints a gradient ring, whichever longhand or value the draft clips with', () => {
	for ( const [ prop, value ] of [ [ 'overflow-x', 'hidden' ], [ 'overflow-y', 'hidden' ], [ 'overflow-x', 'clip' ], [ 'overflow-y', 'auto' ] ] ) {
		const w = world( { block: 'sgs/site-footer', attrs: INDUS_FOOTER_ROOT } );
		const out = run( w, [ row( w, '', prop, value ) ] );
		assert.equal( css( w ), undefined, `${ prop }: ${ value } written on the gradient-bordered root: ${ css( w ) }` );
		assert.deepEqual( refusedProps( out ), [ prop ] );
		assert.match( out.refused[ 0 ].reason, /borderColourGradient/ );
	}
} );

test( 'a gradient ring on the root clips only through overflow: other residual rows of the same root are still written', () => {
	const w = world( { block: 'sgs/site-footer', attrs: INDUS_FOOTER_ROOT } );
	run( w, [ row( w, '', 'overflow-x', 'hidden' ), row( w, '', 'overflow-wrap', 'anywhere' ) ] );
	assert.match( written( w ), /overflow-wrap: anywhere/ );
	assert.doesNotMatch( written( w ), /overflow-x/ );
} );

test( 'control: an overflow rule is written where the ring is absent, and a visible overflow is never refused for a ring', () => {
	const bare = world( { block: 'sgs/site-footer', attrs: { borderWidth: { top: '5px' }, borderColour: 'brand' } } );
	run( bare, [ row( bare, '', 'overflow-x', 'hidden' ) ] );
	assert.match( written( bare ), /overflow-x: hidden/, 'a flat border has no ring, so the clip is the draft\'s' );
	const ring = world( { block: 'sgs/site-footer', attrs: INDUS_FOOTER_ROOT } );
	const out = run( ring, [ row( ring, '', 'overflow-x', 'visible' ) ] );
	assert.ok( ! refusedProps( out ).includes( 'overflow-x' ) || ! /borderColourGradient/.test( out.refused[ 0 ].reason ), 'visible clips nothing, so the ring is no reason to refuse it' );
} );

// Mama's arrow button (cr-ref-home-10, build/qa/fill/home fill report): iconBackground draws the circle; the residual rule repeated
// its radius, centring and shrink and also sized it at the draft's 40px.
const MAMAS_ARROW = { iconBackground: 'mm-cocoa', iconBackgroundHover: 'mm-cocoa', iconColour: 'mm-yellow', iconGap: { desktop: '14px' } };
const ICON = '.sgs-button__icon';

test( "Mama's arrow button: the radius, centring and shrink iconBackground draws are not written again, whatever the draft spells the radius as", () => {
	for ( const radius of [ '50%', '999px', '9999px' ] ) {
		const w = world( { block: 'sgs/button', attrs: MAMAS_ARROW, slots: [ ICON ] } );
		const out = run( w, [ row( w, ICON, 'border-radius', radius ), row( w, ICON, 'justify-content', 'center' ), row( w, ICON, 'flex-shrink', '1' ) ] );
		assert.equal( css( w ), undefined, `${ radius }: ${ css( w ) }` );
		assert.deepEqual( refusedProps( out ).sort(), [ 'border-radius', 'flex-shrink', 'justify-content' ] );
		assert.ok( out.refused.every( ( r ) => /iconBackground/.test( r.reason ) ) );
	}
} );

test( "Mama's arrow button: the draft's 40px size is still written (the circle's size has its own setting only once it lands), as are other parts", () => {
	const w = world( { block: 'sgs/button', attrs: MAMAS_ARROW, slots: [ ICON ] } );
	run( w, [ row( w, ICON, 'height', '40px' ), row( w, ICON, 'width', '40px' ) ] );
	assert.match( written( w ), /\.sgs-button__icon \{[^}]*height: 40px/ );
	assert.match( written( w ), /\.sgs-button__icon \{[^}]*width: 40px/ );
	const root = world( { block: 'sgs/button', attrs: MAMAS_ARROW } );
	run( root, [ row( root, '', 'overflow-x', 'hidden' ) ] );
	assert.match( written( root ), /^& \{ overflow-x: hidden;/, 'the button root is no icon circle' );
} );

test( 'Indus footer social button (cr-ref-footer-45): a bordered, unfilled circle has no iconBackground, so its radius stays written', () => {
	for ( const attrs of [ {}, { iconBackground: '' } ] ) {
		const w = world( { block: 'sgs/button', attrs, slots: [ ICON ] } );
		run( w, [ row( w, ICON, 'border-radius', '50%' ) ] );
		assert.match( written( w ), /border-radius: 50%/ );
	}
} );

// Indus footer map (cr-ref-footer-36): Fill wrote mapFilter (lib/fill-map.mjs); the residual rule repeated it on the block root, where
// it filters the root and the iframe inside it twice.
const INDUS_MAP = { displayType: 'map', mapZoom: 15, mapHeight: { desktop: '210px' }, mapFilter: 'grayscale(0.35) contrast(1.05)' };

test( 'Indus footer map: the filter is not written again beside mapFilter, in any spelling, while its size rows stay', () => {
	const w = world( { block: 'sgs/business-info', attrs: INDUS_MAP } );
	const out = run( w, [ row( w, '', 'filter', 'grayscale(0.35) contrast(1.05)' ), row( w, '', 'width', '100%' ), row( w, '', 'height', '210px' ) ] );
	assert.deepEqual( refusedProps( out ).filter( ( p ) => 'filter' === p ), [ 'filter' ] );
	assert.doesNotMatch( written( w ), /filter/ );
	assert.match( written( w ), /height: 210px/ );
	const other = world( { block: 'sgs/business-info', attrs: INDUS_MAP } );
	run( other, [ row( other, '', 'filter', 'sepia(1)' ) ] );
	assert.doesNotMatch( written( other ), /filter/, 'a rule would replace the setting\'s filter, whatever value the row holds' );
} );

test( 'control: a filter on a business-info block with no mapFilter is still written', () => {
	for ( const attrs of [ { displayType: 'map' }, { displayType: 'map', mapFilter: '' } ] ) {
		const w = world( { block: 'sgs/business-info', attrs } );
		run( w, [ row( w, '', 'filter', 'grayscale(1)' ) ] );
		assert.match( written( w ), /filter: grayscale\(1\)/ );
	}
} );

// Product cards: Mama's cr-ref-shop-18 and cr-ref-product-30 and Eye Care's cr-ref-home-19 hold showShadow false (part-look: the draft's
// wrapper has no box-shadow) and the residual pass also wrote `box-shadow: none`.
const CARD_HOVER = 'rgb(58, 42, 34) 8px 8px 0px 0px';

test( "product cards (Mama's and Eye Care): no box-shadow none rule beside showShadow false, in either clone's spelling", () => {
	for ( const none of [ 'none', '0px 0px 0px 0px rgba(0, 0, 0, 0)', '0 0 0 0 transparent' ] ) {
		const w = world( { block: 'sgs/product-card', attrs: { showShadow: false } } );
		const out = run( w, [ row( w, '', 'box-shadow', none ) ] );
		assert.equal( css( w ), undefined, `${ none }: ${ css( w ) }` );
	}
} );

test( 'control: a product card keeps a real resting shadow rule while showShadow is on or unsaved, and showShadow false keeps other parts\' rules', () => {
	for ( const attrs of [ {}, { showShadow: true } ] ) {
		const w = world( { block: 'sgs/product-card', attrs } );
		run( w, [ row( w, '', 'box-shadow', '0px 4px 12px 0px rgba(0, 0, 0, 0.2)' ) ] );
		assert.match( written( w ), /box-shadow: 0px 4px 12px/, JSON.stringify( attrs ) );
	}
	const off = world( { block: 'sgs/product-card', attrs: { showShadow: false } } );
	run( off, [ row( off, '', 'box-shadow', '0px 4px 12px 0px rgba(0, 0, 0, 0.2)' ) ] );
	assert.match( written( off ), /box-shadow: 0px 4px 12px/, 'a drawn shadow is not the "none" the setting states' );
} );

// A resting rule beside a state setting of the same node (Mama's gifts cards cr-ref-gifts-26..29 and Eye Care's home card hold
// cardShadowHover): the resting rule is written so it applies only while the element is not in that state, so the setting wins.
test( 'a resting rule beside a hover setting of the node never applies while hovered (the block\'s own state rule wins)', () => {
	const w = world( { block: 'sgs/product-card', attrs: { cardShadowHover: CARD_HOVER } } );
	run( w, [ row( w, '', 'box-shadow', '0px 2px 6px 0px rgba(0, 0, 0, 0.2)' ) ] );
	const text = written( w );
	assert.match( text, /box-shadow: 0px 2px 6px/, 'the draft\'s resting shadow is kept' );
	assert.match( text, /^& ?:where\(:not\(:hover\)[^{]*\{/, `the resting rule must exclude hover: ${ text }` );
} );

test( 'control: with no state setting held, or one for another property, the resting rule is a plain rule', () => {
	const none = world( { block: 'sgs/product-card', attrs: {} } );
	run( none, [ row( none, '', 'box-shadow', '0px 2px 6px 0px rgba(0, 0, 0, 0.2)' ) ] );
	assert.match( written( none ), /^& \{ box-shadow: 0px 2px 6px/ );
	const other = world( { block: 'sgs/product-card', attrs: { cardShadowHover: CARD_HOVER } } );
	run( other, [ row( other, '', 'opacity', '0.9' ) ] );
	assert.match( written( other ), /^& \{ opacity: 0\.9;/, 'a hover shadow says nothing about opacity' );
} );

test( 'another info-box hover setting: the same rule holds for any block (a hover shadow on info-box)', () => {
	const w = world( { block: 'sgs/info-box', attrs: { shadowHover: CARD_HOVER } } );
	run( w, [ row( w, '', 'box-shadow', '0px 2px 6px 0px rgba(0, 0, 0, 0.2)' ) ] );
	assert.match( written( w ), /:where\(:not\(:hover\)/ );
} );

// A setting that takes a value of its own (a position, a gap, a layout, a max width) is never refused for the properties its measured
// effect touches: calibration names the properties, not the value, so the draft's value stays in a rule. Real nodes of the saved Fill
// runs (the clones' build/qa/fill filled.tree.json): each of these rows was dropped by the effect branch before it looked at the value.
const EC = 'eye-care-ward-end';

test( "Mama's Just-had-a-baby label: sgsPosition absolute does not own the label's left and top offsets", () => {
	const w = world( { block: 'sgs/label', attrs: { sgsPosition: { desktop: 'absolute' }, backgroundColour: 'mm-yellow', textColourHover: 'mm-cocoa' } } );
	const out = run( w, [ row( w, '', 'left', '10px' ), row( w, '', 'top', '10px' ) ] );
	assert.deepEqual( refusedProps( out ), [] );
	assert.match( written( w ), /left: 10px/ );
	assert.match( written( w ), /top: 10px/ );
} );

test( "Mama's footer gallery: gap and layout do not own the 44% mobile track, the auto desktop track or the scroll snap", () => {
	const GRID = '.sgs-gallery__grid';
	const attrs = { gap: { desktop: '14px' }, layout: { mobile: 'scroll' }, columns: { tablet: 3, desktop: 6 } };
	// The two track rows are the width ladder's (lib/fill-width-ladder.mjs writes them: the residual pass classes them `route`), so
	// the filter is asked directly for each declaration of the saved Custom CSS, on the clone's own calibration.
	const cal = calOf( 'sgs/gallery' );
	for ( const [ prop, value ] of [ [ 'grid-auto-columns', '44%' ], [ 'grid-auto-columns', 'auto' ], [ 'scroll-snap-type', 'x mandatory' ] ] ) {
		assert.equal( paintedByHeld( { block: 'sgs/gallery', attributes: attrs, cal, slot: GRID, prop, stated: [ value ] } ), null, `${ prop }: ${ value }` );
	}
	const w = world( { block: 'sgs/gallery', attrs, slots: [ GRID ] } );
	const out = run( w, [ row( w, GRID, 'scroll-snap-type', 'x mandatory' ) ] );
	assert.deepEqual( refusedProps( out ), [] );
	assert.match( written( w ), /scroll-snap-type: x mandatory/ );
} );

test( "Eye Care header cart badge: pillBadgePosition does not own the badge's own -6px offsets", () => {
	const BADGE = '.sgs-cart__trigger > .sgs-cart__badge';
	const w = world( { block: 'sgs/cart', attrs: { pillBadgePosition: { desktop: 'static', tablet: 'static', mobile: 'absolute' } }, slots: [ BADGE ] } );
	const out = run( w, [ row( w, BADGE, 'top', '-6px' ), row( w, BADGE, 'right', '-6px' ) ], { client: EC } );
	assert.deepEqual( refusedProps( out ), [] );
	assert.match( written( w ), /top: -6px/ );
	assert.match( written( w ), /right: -6px/ );
} );

test( "Eye Care product tab: maxWidth none does not own the root's zero side margins", () => {
	const w = world( { block: 'sgs/tab', attrs: { maxWidth: { desktop: 'none' }, textColourHover: 'ink' } } );
	const out = run( w, [ row( w, '', 'margin-left', '0px' ), row( w, '', 'margin-right', '0px' ) ], { client: EC } );
	assert.deepEqual( refusedProps( out ), [] );
	assert.match( written( w ), /margin-left: 0px/ );
	assert.match( written( w ), /margin-right: 0px/ );
} );

test( 'Eye Care google reviews: a hover gradient setting does not own the write-review button\'s hover background-clip', () => {
	const BTN = '.sgs-google-reviews__aggregate > .sgs-google-reviews__cta > .sgs-google-reviews__write-review';
	const w = world( { block: 'sgs/google-reviews', attrs: { writeReviewColourTextHoverGradient: 'linear-gradient(90deg, rgb(0, 0, 0) 0%, rgb(255, 255, 255) 100%)' }, slots: [ BTN ] } );
	const out = run( w, [ row( w, BTN, 'background-clip', 'border-box', 'hover' ) ], { client: EC } );
	assert.deepEqual( refusedProps( out ), [] );
	assert.match( written( w ), /background-clip: border-box/ );
} );

test( 'Eye Care add-prescription-lenses flow: stickyFooter and showPricePanel do not own the footer\'s own padding or the summary\'s zero margin', () => {
	const FOOT = '.sgs-choice-flow__footer';
	const SUM = '.sgs-choice-flow__body > .sgs-choice-flow__summary';
	const attrs = { stickyFooter: true, showPricePanel: true };
	// The padding rows reach the filter through the width-aware passes, so the filter is asked for each declaration of the saved rule.
	const cal = calOf( 'sgs/choice-flow', EC );
	for ( const [ slot, prop, value ] of [ [ FOOT, 'padding-top', '14px' ], [ FOOT, 'padding-right', '28px' ], [ FOOT, 'padding-bottom', '16px' ], [ FOOT, 'padding-left', '18px' ], [ SUM, 'margin-bottom', '0px' ] ] ) {
		assert.equal( paintedByHeld( { block: 'sgs/choice-flow', attributes: attrs, cal, slot, prop, stated: [ value ] } ), null, `${ prop }: ${ value }` );
	}
	const w = world( { block: 'sgs/choice-flow', attrs, slots: [ FOOT, SUM ] } );
	const out = run( w, [ row( w, SUM, 'margin-bottom', '0px' ) ], { client: EC } );
	assert.deepEqual( refusedProps( out ), [] );
	assert.match( written( w ), /margin-bottom: 0px/ );
} );

test( 'control: only a colour filling the part is refused for its measured effect, and only at rest', () => {
	const cal = { settings: {
		iconOn: { slot: '.p', slots: [ '.p' ], property: 'background-color', forms: [ 'hex', 'slug' ], state: null, effects: [ '.p|border-radius', '.p|padding-top' ] },
		flag: { slot: '.p', slots: [ '.p' ], property: 'display', forms: [], state: null, effects: [ '.p|border-radius' ] },
		position: { slot: '', slots: [ '' ], property: 'position', forms: [], state: null, effects: [ '.p|border-radius' ] },
		tint: { slot: '.p', slots: [ '.p' ], property: 'color', forms: [ 'hex', 'slug' ], state: 'hover', effects: [ '.p|border-radius' ] },
	} };
	const ask = ( attributes, state = null ) => paintedByHeld( { block: 'sgs/x', attributes, cal, slot: '.p', prop: 'border-radius', state, stated: [ '999px' ] } );
	assert.equal( ask( { iconOn: 'mm-cocoa' } )?.attr, 'iconOn', 'a colour filling the part is a switch' );
	assert.equal( ask( { flag: true } ), null, 'a flag saved true draws no value of the draft\'s' );
	assert.equal( paintedByHeld( { block: 'sgs/x', attributes: { iconOn: 'mm-cocoa' }, cal, slot: '.p', prop: 'padding-top', stated: [ '14px' ] } ), null, 'a padding is the draft\'s own length' );
	assert.equal( ask( { iconOn: '' } ), null, 'an empty colour is off' );
	assert.equal( ask( { position: { desktop: 'absolute' } } ), null, 'a value the setting draws is not a switch' );
	assert.equal( ask( { position: 'absolute' } ), null, 'an enum string with no colour forms is not a switch' );
	assert.equal( ask( { tint: 'mm-cocoa' }, 'hover' ), null, 'a state setting is never refused for its effect' );
} );

test( 'W is the three read widths the world fixture draws', () => {
	assert.deepEqual( W, [ 375, 768, 1440 ] );
	assert.ok( realDb );
} );
