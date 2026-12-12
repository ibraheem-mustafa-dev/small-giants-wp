// Fix card R028: a full-width link whose text sits left, centre or right gets the button's own content alignment. The draft's
// 'Send one ->' is a block-level link (display block) whose text sits at the left (text-align left) across the card's full width.
// sgs/button is an inline-flex box that centres its content: Fill writes textAlign left and width 100% (stretched-fill), but
// text-align does nothing inside a flex box, so the label stays centred in the full-width button. The block's `contentAlign`
// (justify-content flex-start, center, flex-end) places the label and nothing writes it (MM-145). Through Fill with the real framework
// database and sgs/button's real setting record (the Mama's fixture record), as tests/fill-stretched-width.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const setting = ( property ) => ( { slot: '', slots: [ '' ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ] } );
const parentCal = { block: 'sgs/container', elements: { '': tiers( { display: 'block', width: 'auto', color: 'rgb(20, 20, 20)', 'font-size': '16px' } ) }, settings: { margin: setting( 'margin' ) } };
const buttonCal = loadCalibration( FIXTURE_RECORDS, 'sgs/button', 'mamas-munches-redesign' );

function run( { align = 'left', display = 'block', widthsPx = null, cal = buttonCal, aligns = null, block = 'sgs/button', href = '/x' } = {} ) {
	const skel = [ { name: 'sgs/container', draftRef: '.p', attributes: { layout: 'stack' }, innerBlocks: [ { name: block, draftRef: '.b', attributes: {} } ] } ];
	const snap = ( styles, rect ) => ( { rect, styles: { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'max-width': 'none', 'margin-left': '0px', 'margin-right': '0px', 'margin-top': '0px', 'margin-bottom': '0px', ...styles }, layoutDisplay: styles.display, layoutChildren: 1, inFlow: true, pseudo: {}, words: 'Send one', href } );
	const widths = Object.fromEntries( THREE.map( ( w ) => [ w, {
		'0:': snap( { display: 'flex', 'flex-direction': 'column', 'padding-left': '24px', 'padding-right': '24px' }, { x: 0, y: 0, w, h: 400 } ),
		'1:': snap( { display, 'text-align': aligns ? aligns[ w ] : align }, { x: 24, y: 0, w: widthsPx ? widthsPx[ w ] : w - 48, h: 53 } ),
	} ] ) );
	const decl = Object.fromEntries( THREE.map( ( w ) => [ w, { '1:': {} } ] ) );
	const tree = cleanTree( skel );
	addRefs( tree, 'fx' );
	const out = fillTree( { tree, nodes: skeletonNodes( skel ), reads: { widths, declared: decl, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => ( 'sgs/container' === b ? parentCal : cal ), ledger: [], ledgerStates: [], rawSnapshot: null } );
	return { box: tree[ 0 ].innerBlocks[ 0 ].attributes, ...out };
}
const flat = ( v ) => JSON.stringify( v );
const FLEX = /^(?:inline-)?flex$/;

for ( const [ align, word ] of [ [ 'left', 'flex-start' ], [ 'right', 'flex-end' ] ] ) {
	test( `a display:block link with text-align ${ align } also writes contentAlign ${ word }`, () => {
		const r = run( { align } );
		assert.ok( flat( r.box.contentAlign ?? null ).includes( word ), `contentAlign: ${ flat( r.box.contentAlign ) } (textAlign ${ flat( r.box.textAlign ) }, customWidth ${ flat( r.box.customWidth ) })` );
	} );
}

// The draft's values per device, as the reads hold them (copied, trimmed, from the clones' intake inventories): Mama's order
// confirmation 'Send one ->' (display block, text-align start, the card's line 287 / 294 / 442px wide) and Indus's block-level
// 'Call 0121 771 4330' link (text-align start, 125.391px wide at every width).
const MAMAS = { 375: 287, 768: 294, 1440: 442 };
const INDUS = { 375: 125.391, 768: 125.391, 1440: 125.391 };

test( 'the draft values: Mama\'s block link (text-align start) writes contentAlign flex-start, the same value at every device', () => {
	const r = run( { align: 'start', widthsPx: MAMAS } );
	assert.deepEqual( r.box.contentAlign, { desktop: 'flex-start' } , `contentAlign: ${ flat( r.box.contentAlign ) }` );
} );

test( 'the draft values: Indus\'s block link (text-align start) writes contentAlign flex-start too', () => {
	const r = run( { align: 'start', widthsPx: INDUS } );
	assert.deepEqual( r.box.contentAlign, { desktop: 'flex-start' }, `contentAlign: ${ flat( r.box.contentAlign ) }` );
} );

test( 'a text-align that differs per device is written per device: right on a phone, left above', () => {
	const r = run( { aligns: { 375: 'right', 768: 'left', 1440: 'left' } } );
	assert.deepEqual( r.box.contentAlign, { desktop: 'flex-start', mobile: 'flex-end' }, `contentAlign: ${ flat( r.box.contentAlign ) }` );
} );

test( 'control: a block link whose text is centred writes no contentAlign (the block centres by default)', () => {
	assert.equal( run( { align: 'center' } ).box.contentAlign, undefined );
} );

test( 'control: justified text has no content alignment value, so none is written', () => {
	assert.equal( run( { align: 'justify' } ).box.contentAlign, undefined );
} );

test( 'control: an inline-block draft link gets no contentAlign', () => {
	assert.equal( run( { display: 'inline-block', align: 'left' } ).box.contentAlign, undefined );
} );

test( 'control: a block whose own root paints display block (no flex box to place) gets no contentAlign', () => {
	const blockCal = JSON.parse( JSON.stringify( buttonCal ) );
	for ( const w of Object.keys( blockCal.elements[ '' ] ) ) {
		blockCal.elements[ '' ][ w ].display = 'block';
	}
	assert.equal( run( { align: 'left', cal: blockCal } ).box.contentAlign, undefined );
} );

test( 'negative control: a draft link that is itself a flex box (display flex) gets no contentAlign from text-align', () => {
	const r = run( { display: 'flex', align: 'left' } );
	assert.equal( r.box.contentAlign, undefined );
} );

// A hero or container whose draft root is a display:block box aligned left is not a link: the block's flex content placement is
// not this step's to write (the first version fired for any block over a flex root and wrote justifyContent on sgs/hero).
const heroIndus = loadCalibration( FIXTURE_RECORDS, 'sgs/hero', 'indus-foods' );
const heroEyeCare = loadCalibration( FIXTURE_RECORDS, 'sgs/hero', 'eye-care-ward-end' );
const rootPaint = ( cal, prop ) => THREE.map( ( w ) => cal.elements?.[ '' ]?.[ w ]?.[ prop ] );

for ( const [ client, cal ] of [ [ 'Indus', heroIndus ], [ 'Eye Care', heroEyeCare ] ] ) {
	test( `control (${ client }): sgs/hero with a display:block text-align left draft root writes nothing, linked or not`, () => {
		for ( const href of [ null, '/x' ] ) {
			const r = run( { block: 'sgs/hero', cal, align: 'left', href } );
			assert.equal( r.box.contentAlign, undefined, `href ${ href }: contentAlign ${ flat( r.box.contentAlign ) }` );
			assert.equal( r.box.justifyContent, undefined, `href ${ href }: justifyContent ${ flat( r.box.justifyContent ) }` );
		}
	} );
}

test( 'control: the Indus hero root paints a flex display, so only the link guard stops it', () => {
	assert.ok( rootPaint( heroIndus, 'display' ).every( ( d ) => FLEX.test( String( d ?? '' ) ) ), `hero root display: ${ flat( rootPaint( heroIndus, 'display' ) ) }` );
} );

test( 'control: a button whose draft root is not a link (no href read) gets no contentAlign', () => {
	assert.equal( run( { align: 'left', href: null } ).box.contentAlign, undefined );
} );

test( 'a container root with display:block and text-align left writes nothing', () => {
	const flexRoot = { block: 'sgs/container', elements: { '': tiers( { display: 'flex', width: 'auto', color: 'rgb(20, 20, 20)', 'font-size': '16px' } ) }, settings: { margin: setting( 'margin' ) } };
	const r = run( { block: 'sgs/container', cal: flexRoot, align: 'left' } );
	assert.equal( r.box.contentAlign, undefined );
	assert.equal( r.box.justifyContent, undefined );
} );
