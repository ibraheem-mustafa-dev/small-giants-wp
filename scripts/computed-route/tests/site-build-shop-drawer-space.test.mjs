// The filter drawer's side space and the one-choice rows' least height are read from the draft's own rail.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decideShopOptions } from '../lib/site-build-shop-options.mjs';

const OPTIONS = [ { option: 'sgs_shop_filter_drawer_pad_inline', read: 'drawerSideSpace' }, { option: 'sgs_shop_filter_segment_height', read: 'segmentHeight' } ];
const SOURCE = ( pad, open = 'S.open' ) => `<x-dc>
<aside><div style="display:flex;padding: {{ railPad }}"><div></div></div></aside>
</x-dc>
<script type="text/x-dc" data-dc-script>
class X extends DCLogic { renderVals() { const S = this.state; return { railPad: ${ open } ? '${ pad }' : '0' }; } }
</script>`;
const row = ( gap, minHeight ) => [ 0, 1, 2 ].map( ( i ) => ( { key: `b${ i }`, parentKey: 'row', tag: 'button', box: { 1440: { x: i * ( 100 + gap ), y: 10, w: 100, h: 42 } }, visible: { 1440: true }, resolved: { 1440: { 'min-height': minHeight } } } ) );
const artefacts = ( pad, gap, minHeight ) => ( {
	source: SOURCE( pad ), proposal: { filterRail: { key: 'rail' } }, tree: [],
	inventory: { elements: [ { key: 'rail', tag: 'aside', tpl: 0, visible: { 1440: true } }, { key: 'row', parentKey: 'rail', tag: 'div', visible: { 1440: true } }, ...row( gap, minHeight ) ] },
} );
const values = ( a ) => Object.fromEntries( Object.entries( decideShopOptions( a, OPTIONS ).set ).map( ( [ k, v ] ) => [ k, v.value ] ) );

test( 'MUST FAIL: the drawer branch states the side space and a row drawn edge to edge states its least height', () => {
	assert.deepEqual( values( artefacts( '0 24px 24px', 0, '42px' ) ), { sgs_shop_filter_drawer_pad_inline: '24px', sgs_shop_filter_segment_height: '42px' } );
} );

test( 'negative controls: unequal sides, spaced buttons and no stated height decide nothing', () => {
	assert.deepEqual( values( artefacts( '0 24px 24px 8px', 8, '42px' ) ), {} );
	assert.deepEqual( values( artefacts( '0', 0, '0px' ) ), {} );
} );
