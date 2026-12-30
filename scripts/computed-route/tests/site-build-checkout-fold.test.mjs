// The summary rows a draft leaves out (lib/site-build-checkout-fold.mjs): at 768 and wider the delivery method's name goes where the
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
const WIDE = '@media (min-width: 768px) { & .wc-block-components-totals-shipping .wc-block-components-totals-item__description { display: none; } }';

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
