// Fix card R030: the space between a field and the button below it is counted once, not twice. lib/fill-resolve-state.mjs::planSpacing
// asks lib/fill-spacing.mjs::carriedGaps whether the two margins between stacked children collapse; it read that from the DRAFT holder's
// display alone (block: they collapse), so a 20px rendered gap above a child with its own 14px margin-top was carried whole (20px) on the
// child above, while the clone block lays its children out as a grid or flex box, where margins add: the clone showed 20 + 14 where the
// draft shows 20 (EC-220: the contact form 68px taller). The carried bottom is now the gap less the lower child's margin (6px) wherever the
// clone block's own layout adds margins, and the whole gap (20px) where it is block flow. Through fillTree with the real framework
// database; a synthetic calibration for the general rule and each client's real calibrated block records for the reach.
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
const ALL = [ 375, 768, 1024, 1440, 1920 ];
const setting = ( property ) => ( { slot: '', slots: [ '' ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } );
const paint = ( display, extra = {} ) => ( { elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { display, 'row-gap': 'normal', 'column-gap': 'normal', 'margin-top': '0px', 'margin-bottom': '0px', ...extra } ] ) ) } } );
const synthetic = ( display, extra ) => ( { block: 'sgs/container', ...paint( display, extra ), settings: { gap: setting( 'gap' ) }, discovered: {} } );
const childCal = ( b ) => ( { block: b, ...paint( 'block' ), settings: { margin: setting( 'margin' ) }, discovered: {} } );

// The draft root: `display` block flow unless stated; a field 100px tall, then a row `marginTop`px below its own margin, `gap`px below the field.
function run( { block = 'sgs/container', cal, draftDisplay = 'block', gap = 20, marginTop = 14 } ) {
	const root = { styles: { display: draftDisplay, 'row-gap': 'normal', 'column-gap': 'normal' }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 300 }, inFlow: true, words: '', href: null, layoutDisplay: draftDisplay, layoutChildren: 2 };
	const kid = ( i ) => ( { styles: { display: 'block', 'margin-top': i ? `${ marginTop }px` : '0px', 'margin-bottom': '0px' }, pseudo: {}, rect: { x: 0, y: i ? 100 + gap : 0, w: 300, h: 100 }, inFlow: true, words: 'x', href: null } );
	const skeleton = [ { name: block, draftRef: 'root', attributes: {}, innerBlocks: [ 0, 1 ].map( ( i ) => ( { name: 'sgs/text', draftRef: `k${ i }`, attributes: {}, innerBlocks: [] } ) ) } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'cg' );
	const widths = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': root, '1:': kid( 0 ), '2:': kid( 1 ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( ALL.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b ) => ( b === block ? cal : childCal( b ) ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return tree[ 0 ].innerBlocks.map( ( k ) => k.attributes );
}
// The field's bottom margin per device, as written ({ desktop: '6px' } or the sides object's bottom), null where none is.
const bottoms = ( a ) => {
	const m = a.margin ?? null;
	return m && Object.fromEntries( Object.entries( m ).map( ( [ d, v ] ) => [ d, v && 'object' === typeof v ? v.bottom : v?.bottom ?? v ] ) );
};
const text = ( a ) => JSON.stringify( a.margin ?? null );
const bottomIs = ( a, px ) => { const b = bottoms( a ); return !! b && Object.values( b ).length > 0 && Object.values( b ).every( ( v ) => px === parseFloat( v ) ); };

// ---- the rule ------------------------------------------------------------------------------------------------------------------------
test( 'where the clone parent is a grid (margins add), the field carries 6px, the gap less the button row\'s own 14px', () => {
	const [ field ] = run( { cal: synthetic( 'grid' ) } );
	assert.ok( bottomIs( field, 6 ), `the field's margin: ${ text( field ) }` );
} );

test( 'where the clone parent is a flex box (margins add), the field carries 6px too', () => {
	const [ field ] = run( { cal: synthetic( 'flex', { 'flex-direction': 'column' } ) } );
	assert.ok( bottomIs( field, 6 ), `the field's margin: ${ text( field ) }` );
} );

test( 'the carried margin is the rendered gap less the lower child\'s margin at any size (a 30px gap over a 10px margin-top carries 20px)', () => {
	const [ field ] = run( { cal: synthetic( 'grid' ), gap: 30, marginTop: 10 } );
	assert.ok( bottomIs( field, 20 ), `the field's margin: ${ text( field ) }` );
} );

test( 'the button row keeps its own 14px margin-top and takes nothing on its bottom', () => {
	const [ , row ] = run( { cal: synthetic( 'grid' ) } );
	assert.equal( row.margin?.desktop?.top, '14px', `the row's margin: ${ text( row ) }` );
	assert.equal( row.margin?.desktop?.bottom, undefined, `the row's margin: ${ text( row ) }` );
} );

// ---- controls ------------------------------------------------------------------------------------------------------------------------
test( 'control: where the clone parent is block flow (margins collapse), the field carries the whole 20px', () => {
	const [ field ] = run( { cal: synthetic( 'block' ) } );
	assert.ok( bottomIs( field, 20 ), `the field's margin: ${ text( field ) }` );
} );

test( 'control: where the rendered gap is only the lower child\'s own margin (14px), nothing is carried, on a grid or a block', () => {
	for ( const display of [ 'grid', 'block' ] ) {
		const [ field ] = run( { cal: synthetic( display ), gap: 14 } );
		assert.equal( field.margin, undefined, `${ display }: the field's margin: ${ text( field ) }` );
	}
} );

// ---- the three clients' real calibrated blocks ---------------------------------------------------------------------------------------
const real = ( block, client ) => loadCalibration( FIXTURE_RECORDS, block, client );

test( 'Indus sgs/form (flex root, `.sgs-form__inner` a grid): the field carries 6px, not the whole 20px', () => {
	const [ field ] = run( { block: 'sgs/form', cal: real( 'sgs/form', 'indus-foods' ) } );
	assert.ok( bottomIs( field, 6 ), `the field's margin: ${ text( field ) }` );
} );

test( 'Eye Care sgs/site-footer-row (inner band a grid): the stacked child carries 6px', () => {
	const [ field ] = run( { block: 'sgs/site-footer-row', cal: real( 'sgs/site-footer-row', 'eye-care-ward-end' ) } );
	assert.ok( bottomIs( field, 6 ), `the field's margin: ${ text( field ) }` );
} );

for ( const client of [ 'mamas-munches-redesign', 'indus-foods', 'eye-care-ward-end' ] ) {
	test( `control (${ client }): sgs/container is block flow, so the margins collapse and the field carries the whole 20px`, () => {
		const [ field ] = run( { cal: real( 'sgs/container', client ) } );
		assert.ok( bottomIs( field, 20 ), `the field's margin: ${ text( field ) }` );
	} );
}

// A block that is block flow at its root but has a flex or grid element elsewhere (a testimonial's footer, an accordion item's header)
// lays its children out as block flow: only the element that holds the children counts, so margins still collapse and the field keeps 20px.
for ( const [ block, client ] of [ [ 'sgs/testimonial', 'mamas-munches-redesign' ], [ 'sgs/accordion-item', 'mamas-munches-redesign' ], [ 'sgs/business-info', 'mamas-munches-redesign' ], [ 'sgs/breadcrumbs', 'indus-foods' ] ] ) {
	test( `control (${ client } ${ block }): a block-flow root with an unrelated flex part keeps the whole 20px carried margin`, () => {
		const cal = real( block, client );
		assert.ok( Object.entries( cal.elements ).some( ( [ k, v ] ) => '' !== k && /^\.[\w-]+$/.test( k ) && /(flex|grid)$/.test( String( v?.[ 1440 ]?.display ?? '' ) ) ), 'the record has a flex or grid element that does not hold the children' );
		const [ field ] = run( { block, cal } );
		assert.ok( bottomIs( field, 20 ), `the field's margin: ${ text( field ) }` );
	} );
}
