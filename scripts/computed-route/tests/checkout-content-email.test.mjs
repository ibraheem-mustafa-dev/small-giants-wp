// The example address a draft shows inside its email box, under a label of its own, is the shop's `emailPlaceholder`; a box the
// draft names by its placeholder alone takes those words as its label and none inside it. Turns red under
// tests/checkout-content-email.mutations.json (from scripts/computed-route:
// node tools/mutate.mjs . tests/checkout-content-email.mutations.json tests/checkout-content-email.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkoutDraft, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const { inventory, source } = readCheckoutArtefacts( { repo: REPO, client: 'mamas-munches-redesign' } );
const words = ( inv ) => {
	const { emailLabel, emailPlaceholder } = checkoutDraft( { inventory: inv, source, link: () => null } ).strings;
	return [ emailLabel, emailPlaceholder ];
};

test( 'MUST FAIL: a labelled email box with an example address gives both', () => {
	const [ label, example ] = words( inventory );
	assert.equal( example, 'you@example.com' );
	assert.notEqual( label, example );
} );

test( 'negative control: a box with a placeholder and no label takes it as its label only', () => {
	const bare = { ...inventory, elements: inventory.elements.map( ( e ) => ( 'label' === e.tag && /mail/i.test( e.allText || '' ) ? { ...e, tag: 'div' } : e ) ) };
	assert.deepEqual( words( bare ), [ 'you@example.com', undefined ] );
} );
