// The bar a phone folds the order summary behind names itself in its own words ("Show order summary", "Hide order summary")
// where WooCommerce shows the summary heading. The closed words are the ones the draft shows, the open words the other half
// of the script's choice. Turns red under tests/checkout-content-summary-bar.mutations.json (from scripts/computed-route:
// node tools/mutate.mjs . tests/checkout-content-summary-bar.mutations.json tests/checkout-content-summary-bar.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkoutDraft, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const artefacts = ( client ) => readCheckoutArtefacts( { repo: REPO, client } );
const read = ( { inventory, source } ) => checkoutDraft( { inventory, source, link: () => null } ).strings;
const bar = ( strings ) => [ strings.summaryShowLabel, strings.summaryHideLabel ];

test( 'MUST FAIL: Mama\'s folding bar gives its closed and open words; Eye Care\'s draft, which folds nothing, gives none', () => {
	assert.deepEqual( bar( read( artefacts( 'mamas-munches-redesign' ) ) ), [ 'Show order summary ▾', 'Hide order summary ▴' ] );
	assert.deepEqual( bar( read( artefacts( 'eye-care-ward-end' ) ) ), [ undefined, undefined ] );
} );

test( 'MUST FAIL: a bar whose script names one word only keeps it for both states', () => {
	const { inventory, source } = artefacts( 'mamas-munches-redesign' );
	const fixed = source.replace( "S.sumOpen ? 'Hide order summary ▴' : 'Show order summary ▾'", "'Show order summary ▾'" );
	assert.notEqual( fixed, source );
	assert.deepEqual( bar( read( { inventory, source: fixed } ) ), [ 'Show order summary ▾', undefined ] );
} );

test( 'a button drawn on a wide screen too is no folding bar', () => {
	const { inventory, source } = artefacts( 'mamas-munches-redesign' );
	const wide = { ...inventory, elements: inventory.elements.map( ( e ) => ( 'button' === e.tag && /order summary/.test( e.allText || '' ) ? { ...e, visible: { ...e.visible, 1440: true } } : e ) ) };
	assert.deepEqual( bar( read( { inventory: wide, source } ) ), [ undefined, undefined ] );
} );
