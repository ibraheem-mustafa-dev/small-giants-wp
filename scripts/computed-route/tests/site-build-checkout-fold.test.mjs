// The summary rows a draft leaves out (lib/site-build-checkout-fold.mjs): inside the panel a phone folds the summary into, a row
// the draft's opened panel does not draw is hidden at the folded widths; at 768 and wider the delivery method's name goes where the
// draft's delivery line holds its label and price only, and the gift card row stays. Runs the real reader and planner on the saved
// checkout drafts. Turns red under tests/site-build-checkout-fold.mutations.json (from scripts/computed-route: node tools/mutate.mjs . tests/site-build-checkout-fold.mutations.json tests/site-build-checkout-fold.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WC, checkoutDraft, planCheckoutContent, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';
import { wooContentNode } from '../lib/woo-content-tree.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const artefacts = ( client ) => readCheckoutArtefacts( { repo: REPO, client } );
const FOLDS = artefacts( 'mamas-munches-redesign' );
const setsOf = ( { inventory = FOLDS.inventory, source = FOLDS.source } = {} ) => {
	const draft = checkoutDraft( { inventory, source, link: () => null } );
	const sets = planCheckoutContent( draft ).sets.filter( ( s ) => Object.keys( s.attrs ).some( ( k ) => /^sgs(Hide|CustomCss)/.test( k ) ) );
	return { gaps: draft.gaps, css: sets.find( ( s ) => WC.checkout === s.block )?.attrs.sgsCustomCss ?? '', hidden: Object.fromEntries( sets.filter( ( s ) => WC.checkout !== s.block ).map( ( s ) => [ s.block.replace( /^.*summary-|-block$/g, '' ), s.attrs ] ) ) };
};
const swap = ( from, to ) => {
	const source = FOLDS.source.replace( from, to );
	assert.notEqual( source, FOLDS.source );
	return source;
};
// A row put in the draft's opened panel, after its item lines.
const inPanel = ( html ) => swap( /(<b>\{\{ it\.total \}\}<\/b><\/div><\/sc-for>)(\s*<\/div>\s*<\/sc-if>\s*<form)/, `$1${ html }$2` );
const PHONE = /@media \(max-width: 767\.98px\) \{ ([^{]*)\{ display: none; \} \}/;
const WIDE = '@media (min-width: 768px) { & .wc-block-components-totals-shipping .wc-block-components-totals-item__description { display: none; } }';
const ROW = ( label ) => `<div style="display:flex"><span>${ label }</span><b>{{ x }}</b></div>`;

test( 'MUST FAIL: a folded panel holding the item lines only hides the discount box, the totals rows and the total on phones', () => {
	const { css, hidden } = setsOf();
	assert.deepEqual( hidden, { 'coupon-form': { sgsHideOnMobile: true }, totals: { sgsHideOnMobile: true } } );
	assert.match( PHONE.exec( css )?.[ 1 ] ?? '', /^& \.wc-block-components-checkout-order-summary__content\.is-open \.wc-block-components-totals-wrapper:has\(> \.wc-block-components-totals-footer-item\) $/ );
} );

test( 'MUST FAIL: at 768 and wider the delivery method\'s name is hidden where the draft draws a label and a price, and the gift card row stays', () => {
	const { css } = setsOf();
	assert.ok( css.includes( WIDE ), css );
	assert.doesNotMatch( css, /gift-card/ );
} );

test( 'a delivery line that names its method keeps the name', () => {
	const row = FOLDS.inventory.elements.find( ( e ) => 'Delivery' === e.words && 'span' === e.tag );
	const name = { ...row, key: 'Root/9999#0', words: 'Tracked 48', allText: 'Tracked 48', srcOwnText: 'Tracked 48', snippet: '<span>Tracked 48</span>' };
	const elements = FOLDS.inventory.elements.flatMap( ( e ) => ( e === row ? [ e, name ] : [ e ] ) );
	assert.ok( ! setsOf( { inventory: { ...FOLDS.inventory, elements } } ).css.includes( WIDE ) );
} );

test( 'a row the opened panel draws is not hidden, and the rest of the rows are', () => {
	assert.doesNotMatch( setsOf( { source: inPanel( ROW( 'Total' ) ) } ).css, /totals-footer-item/ );
	assert.deepEqual( Object.keys( setsOf( { source: inPanel( '<input placeholder="Code">' ) } ).hidden ), [ 'totals' ] );
	const part = setsOf( { source: inPanel( ROW( 'Delivery' ) ) } );
	assert.deepEqual( Object.keys( part.hidden ).sort(), [ 'coupon-form', 'subtotal' ] );
	assert.match( PHONE.exec( part.css )[ 1 ], /sgs-gift-card-panel.*totals-item__description/ );
} );

test( 'MUST FAIL: a gift card box or line the opened panel draws is not hidden, and its field is not read as the discount box', () => {
	const field = setsOf( { source: inPanel( '<input placeholder="Gift card code">' ) } );
	assert.deepEqual( Object.keys( field.hidden ).sort(), [ 'coupon-form', 'shipping', 'subtotal' ] );
	assert.doesNotMatch( field.css, /gift-card/ );
	const line = setsOf( { source: inPanel( ROW( 'Gift card' ) + ROW( 'Delivery' ) ) } );
	assert.doesNotMatch( line.css, /gift-card/ );
	assert.match( setsOf( { source: inPanel( ROW( 'Delivery' ) + ROW( 'Gift note' ) ) } ).css, /sgs-gift-card-panel/ );
} );

test( 'a bar drawn at 768 too folds the summary on a tablet, so the rows are hidden there as well', () => {
	const elements = FOLDS.inventory.elements.map( ( e ) => ( 'button' === e.tag && /order summary/.test( e.allText || '' ) ? { ...e, visible: { ...e.visible, 768: true } } : e ) );
	const { css, hidden } = setsOf( { inventory: { ...FOLDS.inventory, elements } } );
	assert.deepEqual( hidden.totals, { sgsHideOnMobile: true, sgsHideOnTablet: true } );
	assert.match( css, /max-width: 1023\.98px/ );
} );

test( 'a panel that is not found, or whose line is named by the script, hides nothing and says so', () => {
	for ( const source of [ swap( /<sc-if value="\{\{ showSumTop \}\}"[^>]*>([\s\S]*?)<\/sc-if>(\s*<form)/, '<div>$1</div>$2' ), inPanel( ROW( '{{ lineName }}' ) ) ] ) {
		const { css, hidden, gaps } = setsOf( { source } );
		assert.deepEqual( hidden, {} );
		assert.doesNotMatch( css, /is-open/ );
		assert.ok( gaps.some( ( g ) => /every row of the opened summary is kept/.test( g ) ), gaps.join( '; ' ) );
	}
} );

test( 'a draft that folds nothing hides no summary row on phones', () => {
	const { inventory, source } = artefacts( 'eye-care-ward-end' );
	const { css, hidden } = setsOf( { inventory, source } );
	assert.deepEqual( hidden, {} );
	assert.doesNotMatch( css, /is-open/ );
} );

test( 'the checkout\'s tree carries the settings on the summary\'s blocks', () => {
	const { node } = wooContentNode( { role: 'checkout', inventory: FOLDS.inventory, source: FOLDS.source } );
	const all = ( n ) => [ n, ...n.innerBlocks.flatMap( all ) ];
	assert.deepEqual( all( node ).filter( ( n ) => n.attributes.sgsHideOnMobile ).map( ( n ) => n.name ), [ 'woocommerce/checkout-order-summary-coupon-form-block', WC.summaryTotals ] );
	assert.match( node.attributes.sgsCustomCss ?? node.decided?.sgsCustomCss ?? '', /is-open/ );
} );
