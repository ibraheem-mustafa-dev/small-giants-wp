// The checkout reader finds the page's root element of an inventory whose `root` is a selector (an intake surface cut out of a draft,
// e.g. `[data-dc-tpl="6"]:has(> [data-dc-tpl="16"])`), not only one whose root is a bare tag (lib/inventory-root.mjs::shownRootElement).
// Before, checkoutDraft matched `e.tag === inventory.root`, so a selector root matched nothing and no step, word or note was read.
// Turns red under tests/checkout-content-selector-root.mutations.json (from scripts/computed-route: node tools/mutate.mjs .
// tests/checkout-content-selector-root.mutations.json tests/checkout-content-selector-root.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkoutDraft, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';
import { shownRootElement } from '../lib/inventory-root.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const SELECTOR = '[data-dc-tpl="6"]:has(> [data-dc-tpl="16"])';
const link = () => null;

for ( const client of [ 'eye-care-ward-end', 'mamas-munches-redesign' ] ) {
	test( `MUST FAIL: ${ client }'s checkout reads the same steps, strings and notes when the inventory's root is a selector`, () => {
		const a = readCheckoutArtefacts( { repo: REPO, client } );
		const tagged = checkoutDraft( { inventory: a.inventory, source: a.source, link } );
		assert.ok( tagged.steps.length >= 3, 'the tag-rooted inventory reads the steps (the baseline)' );
		const inventory = JSON.parse( JSON.stringify( a.inventory ) );
		inventory.root = SELECTOR;
		const selected = checkoutDraft( { inventory, source: a.source, link } );
		assert.equal( selected.steps.length, tagged.steps.length, 'a selector root reads every step' );
		assert.deepEqual( selected.strings, tagged.strings );
		assert.equal( selected.notesBefore.length, tagged.notesBefore.length );
		assert.deepEqual( selected.gaps, tagged.gaps );
	} );
}

test( 'MUST FAIL: a selector root resolves to the element checks.rootKey names; a bare tag root to the first shown element of that tag', () => {
	const inventory = {
		root: SELECTOR,
		checks: { rootKey: 'Root/6#0' },
		elements: [
			{ key: 'Root/6#0', parentKey: null, tag: 'div', visible: { 1440: true } },
			{ key: 'Root/16#0', parentKey: 'Root/6#0', tag: 'main', visible: { 1440: true } },
		],
	};
	assert.equal( shownRootElement( inventory ).key, 'Root/6#0' );
	assert.equal( shownRootElement( { ...inventory, root: 'main' } ).key, 'Root/16#0' );
	assert.equal( shownRootElement( { ...inventory, checks: {} } ).key, 'Root/6#0', 'with no rootKey, the first parentless element' );
	assert.equal( shownRootElement( { ...inventory, elements: inventory.elements.map( ( e ) => ( { ...e, visible: { 1440: false } } ) ) } ), null, 'nothing shown, no root' );
} );
