// A box the draft stretches across its column where the clone's block sizes itself to its content (lib/fill-stretched-width.mjs,
// Spec 48 FR-48-8, EC-017): a draft link `display: flex` in a column declares no width and fills the line, which Fill read as the
// box's used size and wrote nothing, so a block whose root paints `width: fit-content` shrank to its text in the clone.
// Through Fill with the real framework database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTENT_WIDTH, LEFT_TO_LAYOUT } from '../lib/fill-stretched-width.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const DEFAULT = { display: 'inline-flex', color: 'rgb(20, 20, 20)', 'font-size': '16px', width: 'fit-content', 'max-width': 'none', 'margin-left': '0px', 'margin-right': '0px', 'margin-top': '0px', 'margin-bottom': '0px' };
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const setting = ( property, extra = {} ) => ( { slot: '', slots: [ '' ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], ...extra } );
const calOf = ( block, paint = {} ) => ( { block, elements: { '': tiers( { ...DEFAULT, ...paint } ) }, settings: { customWidth: setting( 'width' ), margin: setting( 'margin' ) } } );

// A column holding one box. The draft's box is `boxW( w )` wide in a parent `w` wide with `pad` on each side.
function run( { block = 'sgs/button', parentAttrs = { layout: 'stack' }, boxW = ( w ) => w - 48, pad = '24px', declared = {}, paint = {}, drop = [], written = null, parentOnly = false, parentPaint = { display: 'block', width: 'auto' }, holder = null } = {} ) {
	const skel = [ { name: 'sgs/container', draftRef: '.p', attributes: { ...parentAttrs }, innerBlocks: [ { name: block, draftRef: '.b', attributes: { ...( written || {} ) } } ] } ];
	const snap = ( styles, rect ) => ( { rect, styles: { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'max-width': 'none', 'margin-left': '0px', 'margin-right': '0px', 'margin-top': '0px', 'margin-bottom': '0px', ...styles }, layoutDisplay: styles.display ?? 'block', layoutChildren: 1 } );
	const widths = Object.fromEntries( THREE.map( ( w ) => [ w, {
		'0:': snap( { display: 'flex', 'flex-direction': 'column', 'padding-left': pad, 'padding-right': pad }, { x: 0, y: 0, w, h: 400 } ),
		'1:': snap( { display: 'flex' }, { x: parseFloat( pad ), y: 0, w: 'function' === typeof boxW ? boxW( w ) : boxW, h: 53 } ),
	} ] ) );
	const decl = Object.fromEntries( THREE.map( ( w ) => [ w, { '1:': { ...( 'function' === typeof declared ? declared( w ) : declared ) } } ] ) );
	const cal = { 'sgs/container': holder ? { ...calOf( 'sgs/container', parentPaint ), elements: { '': tiers( { ...DEFAULT, ...parentPaint } ), '.inner': tiers( { ...DEFAULT, ...holder } ), '.inner > p': tiers( { ...DEFAULT, display: 'block' } ) }, pathClasses: { '.inner > p': [ 'wp-block-sgs-text' ] } } : calOf( 'sgs/container', parentPaint ), [ block ]: calOf( block, paint ) };
	drop.forEach( ( a ) => delete cal[ block ].settings[ a ] );
	const tree = cleanTree( skel );
	addRefs( tree, 'fx' );
	const out = fillTree( { tree, nodes: skeletonNodes( skel ), reads: { widths, declared: decl, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => cal[ b ] ?? null, ledger: [], ledgerStates: [], rawSnapshot: null } );
	return { box: tree[ 0 ].innerBlocks[ 0 ].attributes, ...out };
}
const WIDTH_ROWS = ( r ) => r.unmapped.filter( ( u ) => 'width' === u.property && /^no-setting: .* sizes itself to its content/.test( u.reason ) );

test( 'MUST FAIL: a button the draft stretches across its column takes width 100% at every width', () => {
	const r = run();
	assert.deepEqual( r.box.customWidth, { desktop: '100%' } );
	const write = r.writes.find( ( w ) => 'customWidth' === w.attr );
	assert.equal( write.how, 'stretched-fill' );
	for ( const width of [ 'auto', 'stretch', 'normal' ] ) {
		assert.deepEqual( run( { declared: { width } } ).box.customWidth, { desktop: '100%' }, `a declared ${ width } is the layout's` );
	}
} );

test( 'MUST FAIL: the column may be a flex layout with a column direction', () => {
	assert.deepEqual( run( { parentAttrs: { layout: 'flex', flexDirection: 'column' } } ).box.customWidth, { desktop: '100%' } );
} );

test( 'MUST FAIL: a block that sizes to its content with no width setting is an unmapped row, never a silent equal', () => {
	const r = run( { drop: [ 'customWidth' ], block: 'sgs/container', paint: { width: 'fit-content' } } );
	assert.equal( 'customWidth' in r.box, false );
	assert.deepEqual( WIDTH_ROWS( r ).map( ( u ) => JSON.parse( u.value ) ), [ { 375: '100%', 768: '100%', 1440: '100%' } ] );
} );

test( 'negative controls: a block that fills by itself, a width the draft declares, a box that does not fill, a parent that is not a column', () => {
	const none = ( r ) => 'customWidth' in r.box || WIDTH_ROWS( r ).length > 0;
	assert.equal( none( run( { paint: { width: 'auto' } } ) ), false, 'the block paints auto: it fills its line already' );
	assert.equal( none( run( { paint: { width: '100%' } } ) ), false, 'a percentage fills too' );
	assert.equal( none( run( { paint: { width: '154px' } } ) ), false, 'a length is not a content size keyword' );
	assert.equal( none( run( { declared: { width: '200px' } } ) ), false, 'a declared length is the declared-width path' );
	assert.equal( none( run( { declared: { width: '100%' } } ) ), false, 'a declared 100% is the full-width rule' );
	assert.equal( none( run( { boxW: () => 154 } ) ), false, 'a box narrower than its line is content-sized in the draft too' );
	assert.equal( none( run( { boxW: ( w ) => ( 1440 === w ? 300 : w - 48 ) } ) ), false, 'a width that does not fill at one device leaves the whole rule' );
	assert.equal( none( run( { parentAttrs: {}, parentPaint: { display: 'flex', 'flex-direction': 'row' } } ) ), false, 'a parent whose own look is a flex row' );
	assert.equal( none( run( { parentAttrs: {}, parentPaint: { display: 'grid' } } ) ), false, 'a parent whose own look is a grid' );
	assert.equal( none( run( { parentAttrs: { layout: 'grid' } } ) ), false );
	assert.equal( none( run( { parentAttrs: { layout: 'flex' } } ) ), false, 'a flex row' );
	assert.equal( none( run( { parentAttrs: { layout: 'flex', flexDirection: 'row' } } ) ), false );
} );

test( 'a width the node already holds is not written over', () => {
	const r = run( { written: { customWidth: { desktop: '50%' }, widthType: { desktop: 'custom' } } } );
	assert.deepEqual( r.box.customWidth, { desktop: '50%' } );
} );

test( 'the keywords: content sizes and layout-left widths', () => {
	for ( const v of [ 'fit-content', 'max-content', 'min-content', 'fit-content(300px)' ] ) {
		assert.equal( CONTENT_WIDTH.test( v ), true, v );
	}
	for ( const v of [ 'auto', '100%', '154px', 'stretch', '' ] ) {
		assert.equal( CONTENT_WIDTH.test( v ), false, v );
	}
	for ( const v of [ '', 'auto', 'normal', 'stretch' ] ) {
		assert.equal( LEFT_TO_LAYOUT.test( v ), true, v );
	}
	for ( const v of [ '100%', '300px', 'fit-content' ] ) {
		assert.equal( LEFT_TO_LAYOUT.test( v ), false, v );
	}
} );

test( 'MUST FAIL: IN-232, a button the draft stretches across a plain block-flow container takes width 100% at every width', () => {
	const r = run( { parentAttrs: {} } );
	assert.deepEqual( r.box.customWidth, { desktop: '100%' } );
	assert.equal( r.writes.find( ( w ) => 'customWidth' === w.attr ).how, 'stretched-fill' );
	assert.deepEqual( run( { parentAttrs: {}, parentPaint: { display: 'flow-root', width: 'auto' } } ).box.customWidth, { desktop: '100%' }, 'flow-root is block flow too' );
	assert.equal( 'customWidth' in run( { parentAttrs: {}, boxW: () => 154 } ).box, false, 'a box narrower than its line stays content-sized' );
	assert.equal( 'customWidth' in run( { parentAttrs: { layout: 'grid' } } ).box, false, 'a parent that writes a layout is not block flow' );
	assert.deepEqual( run( { parentAttrs: {}, holder: { display: 'block' } } ).box.customWidth, { desktop: '100%' }, 'a container whose child blocks sit in a block-display inner holder (the real container look)' );
	assert.equal( 'customWidth' in run( { parentAttrs: {}, holder: { display: 'flex', 'flex-direction': 'row' } } ).box, false, 'a holder that is a flex row is not block flow, whatever the root paints' );
} );
