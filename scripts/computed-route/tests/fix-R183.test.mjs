// R183 (IN-046, D8-b): a group-sourced layer needs a hover group round the block to listen to, so lib/apply-chrome-cards.mjs::arrowHover
// takes the source from lib/hover-driver.mjs: `group` only where a block that holds the button is, or can be made, a hover group.
// Run: node tools/run-tests.mjs tests/fix-R183.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { arrowHover } from '../lib/apply-chrome-cards.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const rawSnapshot = { settings: { custom: { easing: { default: 'cubic-bezier(.34,1.56,.64,1)' }, duration: { fast: '250ms' }, distance: { md: '6px' } } } };
const rec = ( id, tpl, props, detail, description ) => ( { id, mechanism: 'css-transition', status: 'active', element: { dc: 'D', template_tpl_id: String( tpl ), description }, trigger: { type: 'hover', detail }, duration_ms: 350, easing: 'cubic-bezier(.16,.84,.32,1)', properties: props } );
const pair = ( ref, id ) => ( { ref, tpl: `Root/${ id }#0` } );

test( 'R183: an arrow hover on a block that declares no item host plays on the icon\'s own hover, not as a group layer', () => {
	const records = [ rec( 'TR-106', 419, [ { property: 'transform', from: 'translateX(var(--ax,0px))', to: 'translateX(4px)', duration_ms: 300 } ], ':hover - parent-driven: --ax set by :hover on tpl 410', 'span {{ arrowIcon }}' ) ];
	const ctx = { db, rawSnapshot, block: 'sgs/button', saved: {}, target: pair( 'btn', 418 ), surface: { pairs: [ pair( 'btn', 418 ), pair( 'next', 421 ) ] }, all: { blocks: { btn: {}, next: {} } }, recordsIndex: recordIndex( records, 'D' ) };
	const [ item ] = arrowHover( ctx );
	assert.equal( item.status, 'op' );
	const state = item.writes[ 0 ].value.elements.icon.hover.state;
	assert.equal( state.values.translateX, 4 );
	assert.notEqual( state.source, 'group', `expected no group source (sgs/button declares no animationItems), got source ${ state.source }` );
} );

const records = [ rec( 'TR-106', 419, [ { property: 'transform', from: 'translateX(var(--ax,0px))', to: 'translateX(4px)', duration_ms: 300 } ], ':hover - parent-driven: --ax set by :hover on tpl 410', 'span {{ arrowIcon }}' ) ];
const ctxOf = ( over = {} ) => ( { db, rawSnapshot, block: 'sgs/button', saved: {}, target: pair( 'btn', 418 ), surface: { pairs: [ pair( 'card', 410 ), pair( 'btn', 418 ), pair( 'next', 421 ) ] }, all: { blocks: { card: { block: 'sgs/container', attrs: {} }, btn: { parent: 'card' }, next: {} } }, recordsIndex: recordIndex( records, 'D' ), ...over } );
const sourceOf = ( ctx ) => arrowHover( ctx )[ 0 ].writes[ 0 ].value.elements.icon.hover.state.source;

test( 'negative control: the row or card the draft drives the arrow from is a linked block (a hover group), so the layer keeps the group source', () => {
	const all = { blocks: { card: { block: 'sgs/container', attrs: { sgsBlockLink: '/x' } }, btn: { parent: 'card' }, next: {} } };
	assert.equal( sourceOf( ctxOf( { all } ) ), 'group' );
	assert.equal( sourceOf( ctxOf( { all: { blocks: { card: { block: 'sgs/container', attrs: { sgsBlockLinkAuto: true } }, btn: { parent: 'card' } } } } ) ), 'group' );
	// A linked block is a hover group as it stands: no `hoverAsCard` op is added for it.
	for ( const attrs of [ { sgsBlockLink: '/x' }, { sgsBlockLinkAuto: true } ] ) {
		const linked = { blocks: { card: { block: 'sgs/container', attrs }, btn: { parent: 'card' } } };
		assert.deepEqual( arrowHover( ctxOf( { all: linked } ) ).map( ( i ) => i.prop ), [ 'icon hover' ], JSON.stringify( attrs ) );
	}
} );

test( 'a card that is no hover group and cannot be one: the layer plays on the icon\'s own hover', () => {
	const all = { blocks: { card: { block: 'sgs/text', attrs: {} }, btn: { parent: 'card' } } };
	assert.equal( sourceOf( ctxOf( { all } ) ), undefined );
} );

test( 'the arrow driven by the block\'s own hover takes the block root as its source', () => {
	const own = [ rec( 'TR-106', 419, [ { property: 'transform', from: 'translateX(var(--ax,0px))', to: 'translateX(4px)', duration_ms: 300 } ], ':hover - parent-driven: --ax set by :hover on tpl 418', 'span {{ arrowIcon }}' ) ];
	assert.equal( sourceOf( ctxOf( { recordsIndex: recordIndex( own, 'D' ) } ) ), 'root' );
} );

test( 'only the block the arrow is driven from decides: a linked block elsewhere on the surface does not make a group', () => {
	const surface = { pairs: [ pair( 'other', 300 ), pair( 'card', 410 ), pair( 'btn', 418 ) ] };
	const all = { blocks: { other: { block: 'sgs/container', attrs: { sgsBlockLink: '/y' } }, card: { block: 'sgs/text', attrs: {} }, btn: { parent: 'card' } } };
	assert.equal( sourceOf( ctxOf( { surface, all } ) ), undefined );
	// Nor does a linked block round the button that does not draw the element the draft names as the driver.
	const wrapped = { pairs: [ pair( 'wrap', 300 ), pair( 'card', 410 ), pair( 'btn', 418 ) ] };
	const inWrap = { blocks: { wrap: { block: 'sgs/container', attrs: { sgsBlockLink: '/y' } }, card: { block: 'sgs/text', attrs: {} }, btn: { parent: 'wrap' } } };
	assert.equal( sourceOf( ctxOf( { surface: wrapped, all: inWrap } ) ), undefined );
} );
