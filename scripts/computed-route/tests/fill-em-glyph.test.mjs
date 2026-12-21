// A glyph part the block draws one em square is sized by its font size, and the draft's glyph is read as the svg it draws
// (lib/fill-em-glyph.mjs, data/glyph-parts.json `emBox`, lib/fill-resolve.mjs). Real case: Indus's drawer menu ends each link row in a 40px
// ring round a 15px arrow. The block's trailing icon (`itemTrailingIconSize`, `font-size` on `.sgs-nav-drawer-menu__trailing-icon`) is a box of
// 1em with its svg at 100%; the ring's own font size is the button's inherited 13.33px, so nothing wrote the setting and the clone drew the
// arrow at the block's 10px default, smaller than the draft's chevrons.
// Run: node tools/run-tests.mjs tests/fill-em-glyph.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { skeletonNodes as nodesOf } from '../lib/fill-skeleton.mjs';
import { emGlyphSize, emBoxPart } from '../lib/fill-em-glyph.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const BLOCK = 'sgs/nav-drawer-menu';
const TRAIL = '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item:nth-of-type(1) > .sgs-nav-drawer-menu__link > .sgs-nav-drawer-menu__trailing-icon';

const ring = ( svgSize, extra = {} ) => ( { styles: { display: 'inline-flex', 'font-size': '13.333px' }, svg: { markup: '<svg/>', size: svgSize }, glyphs: 1, rect: { x: 0, y: 0, w: 40, h: 40 }, ...extra } );

test( 'MUST FAIL BEFORE: the trailing icon part\'s font size is the width of the svg the draft draws in its ring (15px), not the ring\'s inherited 13.333px', () => {
	const read = emGlyphSize( { block: BLOCK, slot: TRAIL, snaps: { 375: ring( { w: 15, h: 15 } ), 768: ring( { w: 15, h: 15 } ) } } );
	assert.equal( read.snaps[ 375 ].styles[ 'font-size' ], '15px' );
	assert.equal( read.snaps[ 768 ].styles[ 'font-size' ], '15px' );
	assert.match( read.notes.join( ' ' ), /15px square.*itemTrailingIconSize/ );
} );

test( 'negative controls: no svg size, a drawing that is not square, two drawings, another part and another block leave the read as it was', () => {
	const unchanged = ( snaps, block = BLOCK, slot = TRAIL ) => assert.deepEqual( emGlyphSize( { block, slot, snaps } ).snaps, snaps );
	unchanged( { 375: ring( undefined ) } );
	unchanged( { 375: ring( { w: 24, h: 15 } ) } );
	unchanged( { 375: ring( { w: 0, h: 0 } ) } );
	unchanged( { 375: ring( { w: 15, h: 15 }, { glyphs: 2 } ) } );
	unchanged( { 375: ring( { w: 15, h: 15 } ) }, BLOCK, '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item > .sgs-nav-drawer-menu__link' );
	unchanged( { 375: ring( { w: 15, h: 15 } ) }, 'sgs/nav-bar-menu' );
	assert.equal( emBoxPart( 'sgs/nav-bar-menu', '.sgs-nav-drawer-menu__trailing-icon' ), undefined, 'the class of another block\'s part takes no entry' );
} );

const paint = ( styles ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'inline-flex', ...styles } ] ) );
const CAL = {
	block: BLOCK,
	elements: { '': paint( {} ), [ TRAIL ]: paint( { 'font-size': '10px' } ) },
	settings: { itemTrailingIconSize: { slot: TRAIL, slots: [ TRAIL ], property: 'font-size', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } },
	discovered: {},
};

function run( svgSize ) {
	const skeleton = [ { name: BLOCK, draftRef: '.nav', draftSlots: { [ TRAIL ]: 'ring' }, attributes: {}, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'eg' );
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, { '0:': { styles: { display: 'flex' }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: '', href: null }, [ `0:${ TRAIL }` ]: { ...ring( svgSize ), pseudo: {}, inFlow: true, words: '', href: null } } ] ) );
	const reads = { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => CAL, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { attrs: tree[ 0 ].attributes, out };
}

test( 'MUST FAIL BEFORE: Fill writes itemTrailingIconSize 15px from the svg the draft draws in the ring', () => {
	const written = run( { w: 15, h: 15 } ).attrs.itemTrailingIconSize;
	assert.ok( written, 'the setting is written' );
	assert.match( JSON.stringify( written ), /15px/ );
} );

test( 'negative control: a ring whose svg size is not read keeps the ring\'s own font size, never 15px', () => {
	assert.doesNotMatch( JSON.stringify( run( undefined ).attrs.itemTrailingIconSize ?? null ), /15px/ );
} );

test( 'the nav drawer entry of data/glyph-parts.json is true of the block\'s stylesheet and settings', () => {
	const entry = JSON.parse( fs.readFileSync( new URL( '../data/glyph-parts.json', import.meta.url ), 'utf8' ) ).parts[ BLOCK ][ 'sgs-nav-drawer-menu__trailing-icon' ].emBox;
	const root = new URL( '../../../plugins/sgs-blocks/src/blocks/nav-drawer-menu/', import.meta.url );
	const css = fs.readFileSync( new URL( 'style.css', root ), 'utf8' );
	const rule = /\.sgs-nav-drawer-menu__trailing-icon \{([^}]*)\}/.exec( css )?.[ 1 ] ?? '';
	for ( const decl of entry.css.split( ';' ).map( ( d ) => d.trim().replace( /\s+/g, ' ' ) ) ) {
		assert.ok( rule.replace( /\s+/g, ' ' ).includes( decl.replace( /: /, ': ' ) ), `the part's rule holds "${ decl }"` );
	}
	assert.match( css, /\.sgs-nav-drawer-menu__trailing-icon svg \{[^}]*height: 100%;[^}]*width: 100%;/, 'its svg fills the em box' );
	const meta = JSON.parse( fs.readFileSync( new URL( 'block.json', root ), 'utf8' ) );
	const part = meta.supports.sgs.elements[ 'trailing-icon' ];
	assert.equal( part.attrMap[ 'css:font-size' ], entry.setting, 'block.json maps font-size on the part to the setting' );
	assert.ok( meta.attributes[ entry.setting ], 'the block has the setting' );
} );

// The page read: the ring the draft draws round an arrow carries the size its one svg is drawn at (lib/fill-read-collect.mjs::collectMany `svg.size`).
test( 'MUST FAIL BEFORE: the draft read carries the drawn size of the one svg an element holds (a 15px arrow in a 40px ring)', async () => {
	const { default: os } = await import( 'node:os' );
	const { default: path } = await import( 'node:path' );
	const { serveDraft } = await import( '../lib/draft.mjs' );
	const { readDraft } = await import( '../lib/fill-read.mjs' );
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-em-glyph-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;font:13.333px sans-serif}</style></head><body>
<span class="ring" style="display:flex;width:40px;height:40px;border-radius:50%;align-items:center;justify-content:center"><svg width="15" height="15" viewBox="0 0 16 16" style="display:block"><line x1="3" y1="8" x2="12" y2="8" stroke="#000" stroke-width="1.8"/></svg></span>
<span class="none">no drawing</span>
</body></html>` );
	const served = await serveDraft( dir );
	try {
		const tree = [ '.ring', '.none' ].map( ( draftRef ) => ( { name: 'sgs/responsive-logo', draftRef, attributes: {} } ) );
		const read = await readDraft( { url: served.url, nodes: nodesOf( tree ), headless: true, sweep: false } );
		assert.deepEqual( read.widths[ 375 ][ '0:' ].svg.size, { w: 15, h: 15 } );
		assert.equal( read.widths[ 375 ][ '1:' ].svg, null, 'an element with no drawing carries none' );
	} finally {
		await served.close();
	}
} );
