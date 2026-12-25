// A draft price range left to the browser (solid handle) takes the theme's thin slider; a draft that styles its own handles,
// a rail with no range and a draft with no rail are left alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decideShopOptions } from '../lib/site-build-shop-options.mjs';

const el = ( key, parentKey, tag, attrs = {} ) => ( { key, parentKey, tag, attrs, words: '', allText: '', box: {}, membership: [] } );
const shop = ( { type = 'range', source = '', rail = true } = {} ) => ( {
	inventory: { elements: [ el( 'a', null, 'div' ), el( 'b', 'a', 'div' ), el( 'c', 'b', 'input', { type } ) ] },
	proposal: rail ? { filterRail: { key: 'b', groups: [] } } : {},
	source: `<x-dc><div></div></x-dc>${ source }`,
} );
const decided = ( a ) => decideShopOptions( a ).set.sgs_shop_price_look?.value ?? null;

test( 'a native range in the rail is thin', () => assert.equal( decided( shop() ), 'thin' ) );
test( 'a draft that styles its own handles is not decided', () => assert.equal( decided( shop( { source: '<style>input::-webkit-slider-thumb{border:2px solid}</style>' } ) ), null ) );
test( 'a rail with no range, and no rail, write nothing', () => {
	assert.equal( decided( shop( { type: 'checkbox' } ) ), null );
	assert.equal( decided( shop( { rail: false } ) ), null );
} );
test( 'the option is one the theme reads, with the value it accepts', () => {
	const theme = readFileSync( new URL( '../../../theme/sgs-theme/inc/shop-controls-look-settings.php', import.meta.url ), 'utf8' );
	assert.match( theme, /'sgs_shop_price_look'\s*=> array\( array\( 'theme', 'thin' \), 'theme' \)/ );
} );
