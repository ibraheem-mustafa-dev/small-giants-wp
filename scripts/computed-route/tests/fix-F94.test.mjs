// A display block (sgs/business-info) with typed words and no matched Site Info kind must not write the words into the setting its
// default kind reads (it would show that kind, a phone number, in place of the words): the plain text block draws them, listed for
// Site Info. The inventory is the Indus contact page's visit card (an address line the client decided as sgs/business-info).
import test from 'node:test';
import assert from 'node:assert/strict';
import { propose, fixture, nodeAt, rowAt } from './fix-skeleton-helper.mjs';

const ADDRESS = 'Root/535#0';
const run = ( key, block ) => {
	const inventory = fixture( 'fix-F94', 'indus-visit-card.inventory.json' );
	return propose( inventory, { surface: 'contact', surfaceName: 'Contact', clientDecisions: { surfaces: { contact: { [ key ]: { block, reason: 'decided in the review' } } } } } );
};

test( 'MUST FAIL: typed words no Site Info kind matches are drawn by the plain text block, with a Site Info handover', () => {
	const r = run( ADDRESS, 'sgs/business-info' );
	const node = nodeAt( r, ADDRESS );
	assert.equal( node.name, 'sgs/text' );
	assert.match( node.attributes.text, /Stratford Street North/ );
	assert.equal( node.attributes.copyrightPrefix, undefined );
	assert.ok( ( node.handover || [] ).some( ( h ) => 'site-info' === h.owner && /Stratford Street North/.test( h.detail ) ) );
	assert.equal( rowAt( r, ADDRESS ).block, 'sgs/text' );
} );

test( 'words a Site Info kind does match keep the display block, showing that kind', () => {
	const inventory = fixture( 'fix-F94', 'indus-visit-card.inventory.json' );
	const e = inventory.elements.find( ( x ) => x.key === ADDRESS );
	e.words = e.allText = e.srcOwnText = '0121 771 4330';
	const r = propose( inventory, { surface: 'contact', surfaceName: 'Contact', clientDecisions: { surfaces: { contact: { [ ADDRESS ]: { block: 'sgs/business-info', reason: 'decided in the review' } } } } } );
	const node = nodeAt( r, ADDRESS );
	assert.equal( node.name, 'sgs/business-info' );
	assert.equal( node.attributes.displayType, 'phone' );
	assert.equal( node.attributes.copyrightPrefix, undefined );
} );
