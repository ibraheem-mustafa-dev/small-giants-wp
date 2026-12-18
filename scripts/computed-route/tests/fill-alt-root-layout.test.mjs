// A width alternative stands for its node's root, so the root's layout (justify-content, align-items, flex-direction, gap) is read
// from the alternative's own element, never from a part of the node the single-child chain below it leads to. A menu's compact bar
// holds one button (the menu's own burger part) and the button lays out its bars: the bar's `justify-content: normal` is the root's
// layout, where the button's `center` is the burger's (Mama's MM-007: the nav read `center` at 375 and 768 from the button, so the
// burger was centred in the column instead of at its start edge). Read side: lib/fill-read-alternates.mjs::alternateJobs marks the
// alternative's root job `layoutSelf`, lib/fill-read-collect.mjs stamps each part `data-fill-part`, parity/lib/collect.mjs::collectPair
// stops the layout descent at a part. Real browser over a planted draft.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { alternateJobs } from '../lib/fill-read-alternates.mjs';

const BURGER = '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger';
const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body { margin: 0 }
.desk { display: flex; justify-content: center; width: 600px }
.comp { display: none; width: 280px; justify-content: normal }
.btn { display: flex; flex-direction: column; justify-content: center; align-items: center; width: 48px; height: 48px; border: 0 }
.btn i { display: block; width: 20px; height: 2px; background: #000; margin: 2px 0 }
@media (max-width: 1023px) { .desk { display: none } .comp { display: flex } }
.deskb { display: flex; justify-content: center; width: 600px }
.compb { display: none; flex-direction: row; justify-content: normal }
.inner { display: flex; justify-content: space-between; width: 280px }
@media (max-width: 1023px) { .deskb { display: none } .compb { display: flex } }
.deskc { display: flex; justify-content: center; width: 600px }
.compc { display: none; width: 280px }
.wrapc { display: flex; justify-content: space-around; gap: 12px }
@media (max-width: 1023px) { .deskc { display: none } .compc { display: block } }
</style></head><body><div class="sc-host" data-sc-name="Root">
<header>
<nav class="desk" data-dc-tpl="2"><a>One</a><a>Two</a></nav>
<div class="comp" data-dc-tpl="3"><button class="btn" data-dc-tpl="4"><i></i><i></i><i></i></button></div>
<nav class="deskb" data-dc-tpl="6"><a>One</a><a>Two</a></nav>
<div class="compb" data-dc-tpl="7"><div class="inner" data-dc-tpl="8"><span>A</span><span>B</span></div></div>
<nav class="deskc" data-dc-tpl="9"><a>One</a><a>Two</a></nav>
<div class="compc" data-dc-tpl="10"><div class="wrapc" data-dc-tpl="11"><button class="btn" data-dc-tpl="12"><i></i><i></i><i></i></button></div></div>
</header></div></body></html>`;
const TREE = [
	{ name: 'sgs/nav-bar-menu', draftRef: { tpl: 'Root/2#0' }, draftSlots: { [ BURGER ]: { tpl: 'Root/4#0' } }, widthAlternatives: [ { key: 'Root/3#0', shown: [ 375, 768 ] } ], attributes: {}, innerBlocks: [] },
	{ name: 'sgs/nav-bar-menu', draftRef: { tpl: 'Root/6#0' }, widthAlternatives: [ { key: 'Root/7#0', shown: [ 375, 768 ] } ], attributes: {}, innerBlocks: [] },
	{ name: 'sgs/nav-bar-menu', draftRef: { tpl: 'Root/9#0' }, draftSlots: { [ BURGER ]: { tpl: 'Root/12#0' } }, widthAlternatives: [ { key: 'Root/10#0', shown: [ 375, 768 ] } ], attributes: {}, innerBlocks: [] },
];
let served;
let nodes;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'alt-root-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	nodes = skeletonNodes( TREE );
	read = await readDraft( { url: served.url, nodes, headless: true, sweep: false, external: false } );
} );
after( () => served?.close() );
const rootId = ( i ) => nodes[ i ].targets.find( ( t ) => '' === t.slot ).id;

test( 'the alternative\'s root job is marked as standing for the root\'s own layout', () => {
	const jobs = alternateJobs( nodes );
	assert.ok( jobs.filter( ( j ) => j.root ).every( ( j ) => true === j.layoutSelf ), JSON.stringify( jobs.map( ( j ) => [ j.id, j.layoutSelf ] ) ) );
} );

test( 'MUST FAIL: a compact bar holding one burger button reads its own justify-content, not the button\'s centring', () => {
	for ( const w of [ 375, 768 ] ) {
		const s = read.widths[ w ][ rootId( 0 ) ];
		assert.equal( s.styles[ 'justify-content' ], 'normal', `${ w }: ${ s.styles[ 'justify-content' ] }` );
		assert.equal( s.styles[ 'flex-direction' ], 'row', `${ w }: the bar lays out in a row, the button in a column` );
		assert.equal( read.widths[ w ][ rootId( 0 ) ].layoutDisplay, 'flex' );
	}
	assert.equal( read.widths[ 1440 ][ rootId( 0 ) ].styles[ 'justify-content' ], 'center', 'the desktop bar is its own read' );
} );

test( 'negative control: a compact bar whose single child is no part of the node still reads the inner band\'s layout', () => {
	for ( const w of [ 375, 768 ] ) {
		assert.equal( read.widths[ w ][ rootId( 1 ) ].styles[ 'justify-content' ], 'space-between', `${ w }: the inner band lays the items out` );
	}
} );

// A compact bar that is a plain block holding a flex wrapper (no part of the node) that holds the button: the wrapper lays the items out
// (its justify-content and gap are the root's layout), so the layout stops at the wrapper, the nearest element above the part that is no part itself.
test( 'MUST FAIL: a non-part flex wrapper between the alternative\'s root and the burger button supplies the layout (justify-content and gap)', () => {
	for ( const w of [ 375, 768 ] ) {
		const s = read.widths[ w ][ rootId( 2 ) ];
		assert.equal( s.styles[ 'justify-content' ], 'space-around', `${ w }: ${ s.styles[ 'justify-content' ] }` );
		assert.equal( s.styles[ 'column-gap' ], '12px', `${ w }: the wrapper's gap, not the block root's` );
		assert.equal( s.layoutDisplay, 'flex', `${ w }: the wrapper lays out` );
	}
} );
