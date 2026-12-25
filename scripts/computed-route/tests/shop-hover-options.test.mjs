// The shop step's two filter hover looks (lib/site-build-shop-options.mjs): a colour swatch's growth and a tickable list
// row's text colour, both read from the filter rail's own `style-hover`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideShopOptions, SHOP_OPTIONS } from '../lib/site-build-shop-options.mjs';

const OPTIONS = SHOP_OPTIONS.filter( ( o ) => [ 'sgs_shop_filter_swatch_hover', 'sgs_shop_filter_list_hover' ].includes( o.option ) );
const decide = ( rail ) => decideShopOptions( {
	source: `<x-dc><aside>${ rail }</aside></x-dc>`,
	inventory: { elements: [ { key: 'Root/0#0', tpl: 0, tag: 'aside', attrs: {}, visible: { 1440: true }, words: '' } ] },
	proposal: { filterRail: { key: 'Root/0#0', groups: [] } },
}, OPTIONS ).set;

const swatch = ( hover ) => `<sc-if value="{{ g.isSwatch }}"><button aria-label="{{ i.name }}" style="width:30px;background: {{ i.hex }}" style-hover="${ hover }"></button></sc-if>`;
const row = ( hover ) => `<label style-hover="${ hover }"><span><input type="checkbox"><span>{{ b.name }}</span></span></label>`;

test( 'MUST FAIL: the swatch growth and the list row colour come from the rail\'s hover looks', () => {
	const set = decide( swatch( 'transform:scale(1.12)' ) + row( 'color:var(--ink,#6F6152)' ) );
	assert.equal( set.sgs_shop_filter_swatch_hover?.value, 112 );
	assert.equal( set.sgs_shop_filter_list_hover?.value, '#6F6152' );
} );

test( 'a button with words and a label with no tick box are neither', () => {
	const set = decide( '<button style="background: {{ i.bg }}" style-hover="transform:scale(1.2)">{{ i.name }}</button><label style-hover="color:#000000"><span>Sort</span></label>' );
	assert.deepEqual( Object.keys( set ), [] );
} );

test( 'swatches answering differently, a shrink and a row whose border alone changes write nothing', () => {
	assert.deepEqual( Object.keys( decide( swatch( 'transform:scale(1.1)' ) + swatch( 'transform:scale(1.2)' ) ) ), [] );
	assert.deepEqual( Object.keys( decide( swatch( 'transform:scale(0.9)' ) + row( 'border-color:#000000' ) ) ), [] );
} );
