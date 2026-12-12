// A draft box that sits off its parent's edge because of automatic side margins (`margin: 0 auto`) or a self-alignment
// (`justify-self` as a grid item, `align-self` as a flex-column item) is placed on the block root's margin setting as `auto` on the
// sides that take the free space, per device (lib/fill-auto-centre.mjs, lib/fill-resolve-element.mjs). The old behaviour settled
// `margin-left/right: auto` as the used size and deleted it, so the box sat at the start edge.
// Geometry and values of the real-input tests are the clones' footer logos, copied from the clones' build records
// (footer.inventory.json `box` and `resolved`): Indus's logo link (`display:block; width:240px; max-width:100%; margin:0 auto`) and
// Mama's logo image (`justify-self` center at 375, end above; the box is its rotated bounding box).
// Fixture as tests/fill-settled.test.mjs: a container holding one text node narrower than its parent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { autoMargins } from '../lib/fill-auto-centre.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const THREE = [ 375, 768, 1440 ];
const DEFAULT = { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'font-weight': '400', 'line-height': '24px', 'margin-top': '0px', 'margin-right': '0px', 'margin-bottom': '0px', 'margin-left': '0px', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px', 'justify-self': 'auto', 'align-self': 'auto' };
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const setting = ( property ) => ( { slot: '', slots: [ '' ], reaches: [ '' ], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const CAL = {
	'sgs/text': { block: 'sgs/text', elements: { '': tiers( DEFAULT ) }, settings: { margin: setting( 'margin' ), fontSize: setting( 'font-size' ) }, discovered: {} },
	'sgs/container': { block: 'sgs/container', elements: { '': tiers( DEFAULT ) }, settings: { margin: setting( 'margin' ) }, discovered: {} },
};
const snap = ( styles, rect ) => ( { styles: { ...DEFAULT, ...styles }, pseudo: {}, rect, inFlow: true, words: '', href: null } );

// at: { width: { parent: styles, parentBox: rect, child: styles, childBox: rect, declared: declared values of the child } }
function runAt( at ) {
	const sk = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [ { name: 'sgs/text', draftRef: '.a', attributes: { text: 'A' } } ] } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const widths = Object.fromEntries( THREE.map( ( w ) => [ w, { '0:': snap( at[ w ].parent ?? {}, at[ w ].parentBox ), '1:': snap( at[ w ].child ?? {}, at[ w ].childBox ) } ] ) );
	const decl = Object.fromEntries( THREE.map( ( w ) => [ w, { '0:': {}, '1:': at[ w ].declared ?? {} } ] ) );
	const out = fillTree( { tree, nodes: skeletonNodes( sk ), reads: { widths, declared: decl, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot, calFor: ( b ) => CAL[ b ] ?? null, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { ...out, margin: tree[ 0 ].innerBlocks[ 0 ].attributes.margin };
}
// The same read at every width.
const everywhere = ( one ) => Object.fromEntries( THREE.map( ( w ) => [ w, one ] ) );
const box = ( x, w ) => ( { x, y: 0, w, h: 40 } );
const BOX = { x: 0, y: 0, w: 600, h: 200 };

// The side values the margin setting holds at one device tier ({} when the tier holds nothing).
const tier = ( margin, name ) => ( margin?.[ name ] ?? {} );
const holds = ( margin ) => Object.fromEntries( [ 'desktop', 'tablet', 'mobile' ].map( ( t ) => [ t, tier( margin, t ) ] ) );
const isAuto = ( margin, name, side ) => 'auto' === tier( margin, name )[ side ];
// What a width shows: its own tier, else the next wider one (a tier left empty inherits).
const CHAIN = { 375: [ 'mobile', 'tablet', 'desktop' ], 768: [ 'tablet', 'desktop' ], 1440: [ 'desktop' ] };
const shows = ( margin, width, side ) => CHAIN[ width ].map( ( name ) => tier( margin, name )[ side ] ).find( ( v ) => undefined !== v && '' !== v );
const anyPx = ( margin ) => /"(?:left|right)":"-?\d+(?:\.\d+)?px"/.test( JSON.stringify( margin ?? null ) );
const jsRow = ( r ) => r.unmapped.filter( ( u ) => /^(justify-self|align-self)$/.test( u.property ) );

test( 'an element the draft centres with auto side margins gets auto on both sides of the root margin setting, not its pixel offsets', () => {
	const r = runAt( everywhere( { parent: { width: '600px' }, parentBox: BOX, child: { width: '260px', 'margin-left': '170px', 'margin-right': '170px' }, childBox: box( 170, 260 ), declared: { 'margin-left': 'auto', 'margin-right': 'auto' } } ) );
	assert.ok( isAuto( r.margin, 'desktop', 'left' ) && isAuto( r.margin, 'desktop', 'right' ), `auto on both sides: ${ JSON.stringify( holds( r.margin ) ) }` );
	assert.equal( anyPx( r.margin ), false, `no pixel offset is written: ${ JSON.stringify( r.margin ) }` );
} );

test( 'a grid item the draft centres with justify-self: center gets auto on both sides of the root margin setting, and no justify-self row is left', () => {
	const r = runAt( everywhere( { parent: { display: 'grid', width: '600px' }, parentBox: BOX, child: { width: '260px', 'justify-self': 'center' }, childBox: box( 170, 260 ), declared: { 'justify-self': 'center' } } ) );
	assert.ok( isAuto( r.margin, 'desktop', 'left' ) && isAuto( r.margin, 'desktop', 'right' ), `auto on both sides: ${ JSON.stringify( holds( r.margin ) ) }` );
	assert.deepEqual( jsRow( r ), [], 'the self-alignment is answered by the margins, no row remains' );
} );

test( 'a flex-column item the draft centres with align-self: center is centred through the root margins', () => {
	const r = runAt( everywhere( { parent: { display: 'flex', 'flex-direction': 'column', width: '600px' }, parentBox: BOX, child: { width: '260px', 'align-self': 'center' }, childBox: box( 170, 260 ), declared: { 'align-self': 'center' } } ) );
	assert.ok( isAuto( r.margin, 'desktop', 'left' ) && isAuto( r.margin, 'desktop', 'right' ), JSON.stringify( holds( r.margin ) ) );
	assert.deepEqual( jsRow( r ), [] );
} );

test( 'only the side the draft makes automatic is auto: margin-left auto right-aligns the box, margin-right stays out', () => {
	const r = runAt( everywhere( { parent: { width: '600px' }, parentBox: BOX, child: { width: '260px', 'margin-left': '340px' }, childBox: box( 340, 260 ), declared: { 'margin-left': 'auto' } } ) );
	assert.ok( isAuto( r.margin, 'desktop', 'left' ), JSON.stringify( holds( r.margin ) ) );
	assert.equal( isAuto( r.margin, 'desktop', 'right' ), false );
} );

test( 'a grid item the draft ends with justify-self: end gets margin-left auto only', () => {
	const r = runAt( everywhere( { parent: { display: 'grid', width: '600px' }, parentBox: BOX, child: { width: '260px', 'justify-self': 'end' }, childBox: box( 340, 260 ), declared: { 'justify-self': 'end' } } ) );
	assert.ok( isAuto( r.margin, 'desktop', 'left' ), JSON.stringify( holds( r.margin ) ) );
	assert.equal( isAuto( r.margin, 'desktop', 'right' ), false );
	assert.deepEqual( jsRow( r ), [] );
} );

test( 'the centring follows the device: auto where the draft centres the box, nothing where it fills its parent', () => {
	const centred = { parent: { width: '600px' }, parentBox: BOX, child: { width: '260px', 'margin-left': '170px', 'margin-right': '170px' }, childBox: box( 170, 260 ), declared: { 'margin-left': 'auto', 'margin-right': 'auto' } };
	const filling = { parent: { width: '600px' }, parentBox: BOX, child: { width: '600px' }, childBox: box( 0, 600 ), declared: { 'margin-left': 'auto', 'margin-right': 'auto' } };
	const r = runAt( { 375: centred, 768: centred, 1440: filling } );
	for ( const w of [ 375, 768 ] ) {
		assert.ok( 'auto' === shows( r.margin, w, 'left' ) && 'auto' === shows( r.margin, w, 'right' ), `${ w } is centred: ${ JSON.stringify( r.margin ) }` );
	}
	assert.notEqual( shows( r.margin, 1440, 'left' ), 'auto', `1440 fills its parent: ${ JSON.stringify( r.margin ) }` );
	assert.notEqual( shows( r.margin, 1440, 'right' ), 'auto' );
} );

test( 'control: auto margins on a box that fills its parent leave nothing to centre, so nothing is written (the used size)', () => {
	const r = runAt( everywhere( { parent: { width: '600px' }, parentBox: BOX, child: { width: '600px' }, childBox: box( 0, 600 ), declared: { 'margin-left': 'auto', 'margin-right': 'auto' } } ) );
	assert.equal( JSON.stringify( r.margin ?? null ).includes( 'auto' ), false, JSON.stringify( r.margin ) );
	assert.ok( r.settled.some( ( s ) => 'margin-left' === s.property && 'used-size' === s.reason ), 'the used size is settled' );
} );

test( 'control: a box that fills its parent content box (the parent has padding) has no free space, so no auto is written', () => {
	const r = runAt( everywhere( { parent: { width: '600px', 'padding-left': '20px', 'padding-right': '20px' }, parentBox: BOX, child: { width: '560px' }, childBox: box( 20, 560 ), declared: { 'margin-left': 'auto', 'margin-right': 'auto' } } ) );
	assert.equal( JSON.stringify( r.margin ?? null ).includes( 'auto' ), false, JSON.stringify( r.margin ) );
} );

test( 'control: ordinary side margins stay plain lengths, never auto', () => {
	const r = runAt( everywhere( { parent: { width: '600px' }, parentBox: BOX, child: { width: '260px', 'margin-left': '24px', 'margin-right': '24px' }, childBox: box( 24, 260 ), declared: { 'margin-left': '24px', 'margin-right': '24px' } } ) );
	assert.equal( JSON.stringify( r.margin ?? null ).includes( 'auto' ), false );
	assert.match( JSON.stringify( r.margin ?? null ), /24px/ );
} );

test( 'control: a grid item at the start of its grid (justify-self auto or start) gets no auto margin', () => {
	for ( const value of [ 'auto', 'start' ] ) {
		const r = runAt( everywhere( { parent: { display: 'grid', width: '600px' }, parentBox: BOX, child: { width: '260px', 'justify-self': value }, childBox: box( 0, 260 ), declared: 'auto' === value ? {} : { 'justify-self': value } } ) );
		assert.equal( JSON.stringify( r.margin ?? null ).includes( 'auto' ), false, `${ value }: ${ JSON.stringify( r.margin ) }` );
	}
} );

test( 'control: justify-self centre where the parent is no grid does nothing (the property is inert on a block child), and align-self centre in a flex row is no horizontal centring', () => {
	const inert = runAt( everywhere( { parent: { display: 'block', width: '600px' }, parentBox: BOX, child: { width: '260px', 'justify-self': 'center' }, childBox: box( 0, 260 ), declared: { 'justify-self': 'center' } } ) );
	assert.equal( JSON.stringify( inert.margin ?? null ).includes( 'auto' ), false, JSON.stringify( inert.margin ) );
	const row = runAt( everywhere( { parent: { display: 'flex', 'flex-direction': 'row', width: '600px' }, parentBox: BOX, child: { width: '260px', 'align-self': 'center' }, childBox: box( 0, 260 ), declared: { 'align-self': 'center' } } ) );
	assert.equal( JSON.stringify( row.margin ?? null ).includes( 'auto' ), false, JSON.stringify( row.margin ) );
} );

test( 'real input, Indus footer logo link (margin 0 auto, 200px at 375, 240px above): auto on both sides, nothing in pixels', () => {
	const link = { display: 'block', 'max-width': '100%' };
	const r = runAt( {
		375: { parent: { width: '335px' }, parentBox: { x: 20, y: 0, w: 335, h: 448 }, child: { ...link, width: '200px' }, childBox: box( 87.5, 200 ), declared: { 'margin-left': 'auto', 'margin-right': 'auto', width: '240px' } },
		768: { parent: { width: '704px' }, parentBox: { x: 32, y: 0, w: 704, h: 418 }, child: { ...link, width: '240px' }, childBox: box( 264, 240 ), declared: { 'margin-left': 'auto', 'margin-right': 'auto', width: '240px' } },
		1440: { parent: { width: '422.6px' }, parentBox: { x: 140, y: 0, w: 422.6, h: 440 }, child: { ...link, width: '240px' }, childBox: box( 231.3, 240 ), declared: { 'margin-left': 'auto', 'margin-right': 'auto', width: '240px' } },
	} );
	assert.ok( isAuto( r.margin, 'desktop', 'left' ) && isAuto( r.margin, 'desktop', 'right' ), JSON.stringify( holds( r.margin ) ) );
	assert.equal( anyPx( r.margin ), false, JSON.stringify( r.margin ) );
} );

test( 'real input, Mama\'s footer logo (justify-self center at 375, end at 768 and 1440, in a grid): centred on mobile, end-aligned above', () => {
	const grid = { display: 'grid' };
	const r = runAt( {
		375: { parent: { ...grid, width: '335px' }, parentBox: { x: 20, y: 0, w: 335, h: 357 }, child: { width: '140px', 'justify-self': 'center' }, childBox: box( 108.9, 157.2 ), declared: { 'justify-self': 'center' } },
		768: { parent: { ...grid, width: '704px' }, parentBox: { x: 32, y: 0, w: 704, h: 236 }, child: { width: '150px', 'justify-self': 'end' }, childBox: box( 576.8, 168.4 ), declared: { 'justify-self': 'end' } },
		1440: { parent: { ...grid, width: '1240px' }, parentBox: { x: 100, y: 0, w: 1240, h: 296 }, child: { width: '190px', 'justify-self': 'end' }, childBox: box( 1138.3, 213.3 ), declared: { 'justify-self': 'end' } },
	} );
	assert.ok( 'auto' === shows( r.margin, 375, 'left' ) && 'auto' === shows( r.margin, 375, 'right' ), `centred at 375: ${ JSON.stringify( holds( r.margin ) ) }` );
	for ( const w of [ 768, 1440 ] ) {
		assert.equal( shows( r.margin, w, 'left' ), 'auto', `end-aligned at ${ w }: ${ JSON.stringify( holds( r.margin ) ) }` );
		assert.notEqual( shows( r.margin, w, 'right' ), 'auto', `the right margin is not auto where the box ends at ${ w }` );
	}
	assert.deepEqual( jsRow( r ), [], 'no justify-self row is left for custom CSS' );
} );

test( 'a page container the draft caps with max-width and centres: auto is written for the width where it is capped, and the widths where it fills the viewport write no tier of their own', () => {
	const r = runAt( { 375: { parent: { width: '375px' }, parentBox: { x: 0, y: 0, w: 375, h: 900 }, child: { width: '375px', 'max-width': '1240px' }, childBox: box( 0, 375 ), declared: { 'margin-left': 'auto', 'margin-right': 'auto' } }, 768: { parent: { width: '768px' }, parentBox: { x: 0, y: 0, w: 768, h: 900 }, child: { width: '768px' }, childBox: box( 0, 768 ), declared: { 'margin-left': 'auto', 'margin-right': 'auto' } }, 1440: { parent: { width: '1440px' }, parentBox: { x: 0, y: 0, w: 1440, h: 900 }, child: { width: '1240px', 'max-width': '1240px' }, childBox: box( 100, 1240 ), declared: { 'margin-left': 'auto', 'margin-right': 'auto' } } } );
	assert.ok( isAuto( r.margin, 'desktop', 'left' ) && isAuto( r.margin, 'desktop', 'right' ), JSON.stringify( r.margin ) );
	assert.deepEqual( [ tier( r.margin, 'mobile' ), tier( r.margin, 'tablet' ) ], [ {}, {} ], 'a box that fills the viewport has no tier of its own' );
} );

// A box the draft caps where the block's width cap centres it is placed by that setting's own place (lib/fill-capped-place.mjs::placeCapped,
// tests/fill-capped-place.test.mjs), which answers centred, start and end from the same margins: no margin setting is written for it here.
// The capped text box is the fill-capped-place fixture's (max-width 300px, margin-left auto, 75px of room at the start).
test( 'a capped box under a centring width cap is left to the cap\'s place, and the same box with no such cap is not', () => {
	const st = { nodes: [ { index: 0, parent: null, targets: [ { id: '0:', slot: '' } ] }, { index: 1, parent: 0, targets: [ { id: '1:', slot: '' } ] } ], reads: {
		widths: Object.fromEntries( THREE.map( ( w ) => [ w, { '0:': { rect: { x: 0, y: 0, w: 1000, h: 400 }, styles: {} }, '1:': { rect: { x: 75, y: 0, w: 300, h: 40 }, styles: {} } } ] ) ),
		declared: Object.fromEntries( THREE.map( ( w ) => [ w, { '1:': { 'max-width': '300px', 'margin-left': 'auto' } } ] ) ),
	} };
	const rec = { index: 1, parent: 0, targets: [ { id: '1:', slot: '' } ] };
	const target = rec.targets[ 0 ];
	const snaps = Object.fromEntries( THREE.map( ( w ) => [ w, { styles: {} } ] ) );
	const cap = { settings: { maxWidth: { property: 'max-width', slot: '', slots: [ '' ], state: null, effects: [ '|margin' ] } } };
	assert.deepEqual( [ ...autoMargins( { st, rec, target, snaps, cal: cap } )[ 'margin-left' ] ], [], 'the cap places it' );
	assert.deepEqual( [ ...autoMargins( { st, rec, target, snaps, cal: { settings: {} } } )[ 'margin-left' ] ].sort( ( a, b ) => a - b ), [ 375, 768, 1440 ], 'no cap: the auto margin is written' );
	const uncapped = { ...st, reads: { ...st.reads, declared: Object.fromEntries( THREE.map( ( w ) => [ w, { '1:': { 'margin-left': 'auto' } } ] ) ) } };
	assert.equal( autoMargins( { st: uncapped, rec, target, snaps, cal: cap } )[ 'margin-left' ].size, 3, 'a cap that is not declared on the box leaves it' );
} );
