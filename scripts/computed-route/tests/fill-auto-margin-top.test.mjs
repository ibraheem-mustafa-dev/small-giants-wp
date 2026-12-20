// EC-248 (register G9): a box the draft pins to the far end of its flex or grid parent with `margin-top: auto` (the phone card and the social
// row at the foot of the nav drawer) reads a px margin that is the free space at that width (81px at 375, 169px at 1440), and Fill wrote those
// px as fixed margins plus a step-ladder custom CSS, so the clone's box followed the links instead of sitting at the bottom. The block-axis
// margins are held `auto` exactly as the side ones are (lib/fill-auto-centre.mjs, lib/fill-resolve-element.mjs), and only in a flex or grid
// parent in the draft AND in the clone (a clone parent that lays out as block flow computes the auto margin to 0, so the box would jump
// to the top). Same fixture as tests/fill-centre-auto-margin.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const THREE = [ 375, 768, 1440 ];
const DEFAULT = { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'font-weight': '400', 'line-height': '24px', 'margin-top': '0px', 'margin-right': '0px', 'margin-bottom': '0px', 'margin-left': '0px', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px' };
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const setting = ( property ) => ( { slot: '', slots: [ '' ], reaches: [ '' ], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
// hostDisplay: the display of the element the parent's children render in (`.sgs-container__body`), when the block has one.
const calOf = ( cloneDisplay, hostDisplay = null ) => ( {
	'sgs/text': { block: 'sgs/text', elements: { '': tiers( DEFAULT ) }, settings: { margin: setting( 'margin' ) }, discovered: {} },
	'sgs/container': { block: 'sgs/container', elements: { '': tiers( { ...DEFAULT, display: cloneDisplay } ), ...( hostDisplay ? { '.sgs-container__body': tiers( { ...DEFAULT, display: hostDisplay, 'flex-direction': 'column' } ), '.sgs-container__body > .sgs-text:nth-of-type(1)': tiers( DEFAULT ) } : {} ) }, settings: { margin: setting( 'margin' ) }, discovered: {} },
} );
const snap = ( styles, rect ) => ( { styles: { ...DEFAULT, ...styles }, pseudo: {}, rect, inFlow: true, words: '', href: null } );

// A parent with a first and a second child; the second child is the pinned one (margin-top `top` px, declared `declared`).
function run( { parent, top, declared, clone = 'flex', host = null } ) {
	const CAL = calOf( clone, host );
	const sk = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [ { name: 'sgs/text', draftRef: '.a', attributes: { text: 'A' } }, { name: 'sgs/text', draftRef: '.b', attributes: { text: 'B' } } ] } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const box = { x: 0, y: 0, w: 400, h: 800 };
	const widths = Object.fromEntries( THREE.map( ( w ) => [ w, {
		'0:': snap( parent, box ),
		'1:': snap( {}, { x: 0, y: 0, w: 400, h: 40 } ),
		'2:': snap( { 'margin-top': `${ top }px` }, { x: 0, y: 40 + top, w: 400, h: 40 } ),
	} ] ) );
	const decl = Object.fromEntries( THREE.map( ( w ) => [ w, { '0:': {}, '1:': {}, '2:': declared } ] ) );
	const out = fillTree( { tree, nodes: skeletonNodes( sk ), reads: { widths, declared: decl, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot, calFor: ( b ) => CAL[ b ] ?? null, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { out, margin: tree[ 0 ].innerBlocks[ 1 ].attributes.margin };
}
const topAt = ( margin, tier ) => margin?.[ tier ]?.top;

test( 'MUST FAIL before the fix: margin-top: auto in a flex column is held auto, never the px of the free space', () => {
	const r = run( { parent: { display: 'flex', 'flex-direction': 'column' }, top: 169, declared: { 'margin-top': 'auto' } } );
	assert.equal( topAt( r.margin, 'desktop' ), 'auto', JSON.stringify( r.margin ) );
	assert.equal( /\d+px/.test( JSON.stringify( r.margin ?? {} ) ), false, `no px margin: ${ JSON.stringify( r.margin ) }` );
} );

test( 'MUST FAIL before the fix: margin-top: auto in a grid parent is held auto too', () => {
	const r = run( { parent: { display: 'grid' }, top: 60, declared: { 'margin-top': 'auto' } } );
	assert.equal( topAt( r.margin, 'desktop' ), 'auto', JSON.stringify( r.margin ) );
} );

test( 'control: a margin-top the draft declares as a length is never written as auto', () => {
	const r = run( { parent: { display: 'flex', 'flex-direction': 'column' }, top: 24, declared: { 'margin-top': '24px' } } );
	assert.notEqual( topAt( r.margin, 'desktop' ), 'auto', JSON.stringify( r.margin ) );
	assert.equal( /auto/.test( JSON.stringify( r.margin ?? {} ) ), false );
} );

test( 'control: margin-top: auto in a block parent writes no margin even where the read shows px (a block box never shares block space)', () => {
	const r = run( { parent: { display: 'block' }, top: 40, declared: { 'margin-top': 'auto' } } );
	assert.equal( topAt( r.margin, 'desktop' ), undefined, JSON.stringify( r.margin ) );
} );

test( 'MUST FAIL: margin-top: auto that took no space at the height it was read at (a used 0px) is auto too, so a taller screen still pins the box to the foot', () => {
	const r = run( { parent: { display: 'flex', 'flex-direction': 'column' }, top: 0, declared: { 'margin-top': 'auto' } } );
	assert.equal( topAt( r.margin, 'desktop' ), 'auto', JSON.stringify( r.margin ) );
} );

test( 'MUST FAIL before the fix: margin-top: auto where the draft parent is flex but the clone parent lays out as a block is not written auto', () => {
	const r = run( { parent: { display: 'flex', 'flex-direction': 'column' }, top: 169, declared: { 'margin-top': 'auto' }, clone: 'block' } );
	assert.equal( /auto/.test( JSON.stringify( r.margin ?? {} ) ), false, `no auto where the clone cannot share the space: ${ JSON.stringify( r.margin ) }` );
	assert.equal( topAt( r.margin, 'desktop' ), undefined, JSON.stringify( r.margin ) );
	const row = ( r.out.settled ?? [] ).find( ( x ) => 'margin-top' === x.property && 'used-size' === x.reason );
	assert.ok( row, 'the used px is a recorded settled row' );
} );

test( 'the clone parent counts as flex or grid from its calibrated display, flex or grid alike', () => {
	assert.equal( topAt( run( { parent: { display: 'grid' }, top: 60, declared: { 'margin-top': 'auto' }, clone: 'grid' } ).margin, 'desktop' ), 'auto' );
	assert.equal( topAt( run( { parent: { display: 'grid' }, top: 60, declared: { 'margin-top': 'auto' }, clone: 'inline-block' } ).margin, 'desktop' ), undefined );
} );

test( 'MUST FAIL before the fix: the clone parent is judged by the element its children render in (a drawer whose root is a block and whose body is a flex column keeps the auto)', () => {
	const asked = { parent: { display: 'flex', 'flex-direction': 'column' }, top: 169, declared: { 'margin-top': 'auto' }, clone: 'block' };
	assert.equal( topAt( run( { ...asked, host: 'flex' } ).margin, 'desktop' ), 'auto', 'body is flex' );
	assert.equal( topAt( run( { ...asked, host: 'block' } ).margin, 'desktop' ), undefined, 'body is block' );
} );
