// R183 (IN-046, D8-b): lib/apply-chrome-cards.mjs::arrowHover hard-codes source 'group' for the icon hover, but sgs/button declares no item
// host (supports.sgs.animationItems), so a group-sourced layer has nothing to listen to and the footer button's ring never moves. Without a
// declared host the layer plays on the part's own hover (the host check lib/fill-motion.mjs::itemHost applies to the same layer).
// The older arrow-hover case in apply-chrome-rules.test.mjs asserts 'group' for sgs/button and is replaced by this when the fix is built.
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
const ctxOf = ( over = {} ) => ( { db, rawSnapshot, block: 'sgs/button', saved: {}, target: pair( 'btn', 418 ), surface: { pairs: [ pair( 'card', 410 ), pair( 'btn', 418 ), pair( 'next', 421 ) ] }, all: { blocks: { card: { block: 'sgs/container', attrs: {} }, btn: {}, next: {} } }, recordsIndex: recordIndex( records, 'D' ), ...over } );
const sourceOf = ( ctx ) => arrowHover( ctx )[ 0 ].writes[ 0 ].value.elements.icon.hover.state.source;

test( 'negative control: the row or card the draft drives the arrow from is a linked block (a hover group), so the layer keeps the group source', () => {
	const all = { blocks: { card: { block: 'sgs/container', attrs: { sgsBlockLink: '/x' } }, btn: {}, next: {} } };
	assert.equal( sourceOf( ctxOf( { all } ) ), 'group' );
	assert.equal( sourceOf( ctxOf( { all: { blocks: { card: { block: 'sgs/container', attrs: { sgsBlockLinkAuto: true } }, btn: {} } } } ) ), 'group' );
} );

test( 'a card block with no link is no hover group: the layer plays on the icon\'s own hover', () => {
	assert.equal( sourceOf( ctxOf() ), undefined );
} );

test( 'the arrow driven by the block\'s own hover takes the block root as its source', () => {
	const own = [ rec( 'TR-106', 419, [ { property: 'transform', from: 'translateX(var(--ax,0px))', to: 'translateX(4px)', duration_ms: 300 } ], ':hover - parent-driven: --ax set by :hover on tpl 418', 'span {{ arrowIcon }}' ) ];
	assert.equal( sourceOf( ctxOf( { recordsIndex: recordIndex( own, 'D' ) } ) ), 'root' );
} );

test( 'only the block the arrow is driven from decides: a linked block elsewhere on the surface does not make a group', () => {
	const surface = { pairs: [ pair( 'other', 300 ), pair( 'card', 410 ), pair( 'btn', 418 ) ] };
	const all = { blocks: { other: { block: 'sgs/container', attrs: { sgsBlockLink: '/y' } }, card: { block: 'sgs/container', attrs: {} }, btn: {} } };
	assert.equal( sourceOf( ctxOf( { surface, all } ) ), undefined );
} );
