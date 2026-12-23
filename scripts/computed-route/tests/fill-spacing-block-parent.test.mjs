// Spacing under a parent that cannot paint a gap (Spec 48 section 3.4 step 3, FR-48-101), through fillTree with the real
// resolver and framework database. The gap holder's laid-out display is `layoutDisplay` (parity/lib/collect.mjs), the field
// lib/fill-prop.mjs::gapPaintsNothing judges. The space between the children must land on the parent or on the children,
// never on neither.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { spacingOwnership } from '../lib/fill-spacing.mjs';
import { listLostSpacing } from '../lib/fill-resolve-state.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const THREE = [ 375, 768, 1440 ];
const DEFAULT = { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'margin-top': '0px', 'margin-right': '0px', 'margin-bottom': '0px', 'margin-left': '0px', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px', 'row-gap': '0px', 'column-gap': '0px' };
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const setting = ( property, extra = {} ) => ( { slot: '', slots: [ '' ], reaches: [ '' ], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ], ...extra } );
const CAL = {
	'sgs/text': { block: 'sgs/text', elements: { '': tiers( DEFAULT ) }, settings: { margin: setting( 'margin' ) }, discovered: {} },
	'sgs/container': { block: 'sgs/container', elements: { '': tiers( DEFAULT ), '.sgs-container__inner': tiers( DEFAULT ) }, settings: { gap: setting( 'gap', { slots: [ '', '.sgs-container__inner' ] } ), padding: setting( 'padding' ), margin: setting( 'margin' ) }, discovered: {} },
};
const snap = ( styles, rect, extra = {} ) => ( { styles: { ...DEFAULT, ...styles }, pseudo: {}, rect, inFlow: true, words: 'x', href: null, ...extra } );

// A parent laid out as `display` (undefined: not read) with three children 16px apart, the space being each child's bottom margin.
function run( display, styles = {}, kidStyles = { 'margin-bottom': '16px' } ) {
	const sk = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [ 'a', 'b', 'c' ].map( ( x ) => ( { name: 'sgs/text', draftRef: `.${ x }`, attributes: { text: x } } ) ) } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const parent = snap( { ...( display ? { display } : {} ), ...styles }, { x: 0, y: 0, w: 300, h: 168 }, display ? { layoutDisplay: display, layoutChildren: 3 } : {} );
	const kid = ( y ) => snap( kidStyles, { x: 0, y, w: 300, h: 40 } );
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': parent, '1:': kid( 0 ), '2:': kid( 56 ), '3:': kid( 112 ) } ] ) );
	const out = fillTree( { tree, nodes: skeletonNodes( sk ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => CAL[ b ] ?? null, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { gap: tree[ 0 ].attributes.gap, margins: tree[ 0 ].innerBlocks.map( ( k ) => k.attributes.margin?.desktop?.bottom ), tops: tree[ 0 ].innerBlocks.map( ( k ) => k.attributes.margin?.desktop?.top ), owner: out.spacing.find( ( s ) => 1440 === s.width )?.owner, gapSettled: out.settled.filter( ( s ) => 'row-gap' === s.property ).map( ( s ) => s.reason ) };
}

test( 'MUST FAIL: equal gaps under a plain block parent stay the children\'s margins, and the parent holds no gap', () => {
	const r = run( 'block' );
	assert.equal( r.gap, undefined, 'a block parent holds no gap' );
	assert.deepEqual( r.margins, [ '16px', '16px', '16px' ], `the children keep the margins the draft declares (owner ${ r.owner }, parent gap settled ${ r.gapSettled })` );
	assert.equal( r.owner, 'children' );
} );

test( 'negative control: the same gaps under a flex column, a grid with several rows or an unread parent are the parent\'s', () => {
	for ( const [ display, styles ] of [ [ 'flex', { 'flex-direction': 'column', 'flex-wrap': 'nowrap' } ], [ 'grid', { 'grid-template-rows': '40px 40px 40px', 'grid-template-columns': '300px' } ], [ undefined, {} ] ] ) {
		const r = run( display, styles );
		// Where the read does not say how the parent lays out, its column gap may paint, so the draft's 0px is kept beside the row gap.
		assert.equal( r.gap?.desktop, display ? '16px' : '16px 0px', String( display ) );
		assert.deepEqual( r.margins.slice( 0, 2 ), [ undefined, undefined ], String( display ) );
	}
} );

test( 'MUST FAIL: a grid with one row track paints no row gap, so the children keep their margins', () => {
	const r = run( 'grid', { 'grid-template-rows': '168px', 'grid-template-columns': '300px' } );
	assert.equal( r.gap, undefined );
	assert.deepEqual( r.margins, [ '16px', '16px', '16px' ] );
} );

test( 'MUST FAIL: touching margins under a block parent (they collapse to one 16px space) are each kept as the draft states them', () => {
	const r = run( 'block', {}, { 'margin-top': '10px', 'margin-bottom': '16px' } );
	assert.deepEqual( [ r.gap, r.margins, r.tops ], [ undefined, [ '16px', '16px', '16px' ], [ '10px', '10px', '10px' ] ] );
} );

// Boxes 40px high, one under another (or side by side) with the given gaps.
const stack = ( ...gaps ) => [ 0, ...gaps ].reduce( ( out, g ) => [ ...out, { x: 0, y: out.length ? out.at( -1 ).y + 40 + g : 0, w: 300, h: 40 } ], [] );
const row = ( ...gaps ) => [ 0, ...gaps ].reduce( ( out, g ) => [ ...out, { x: out.length ? out.at( -1 ).x + 100 + g : 0, y: 0, w: 100, h: 40 } ], [] );

test( 'MUST FAIL: an axis whose gap the parent cannot paint belongs to the children, declared or rendered, and says why', () => {
	const gapPaints = ( prop ) => ( 'row-gap' === prop ? 'row-gap on a block box' : null );
	const rendered = spacingOwnership( stack( 18, 18 ), { gapPaints } );
	assert.equal( rendered.owner, 'children' );
	assert.deepEqual( rendered.decisions, [ { prop: 'row-gap', owner: 'children', value: '0px', gaps: [ 18, 18 ], margins: [ 'margin-top', 'margin-bottom' ], source: 'rendered', unpainted: 'row-gap on a block box' } ] );
	const declared = spacingOwnership( stack( 18, 18 ), { gapPaints, declared: { display: 'grid', 'row-gap': '18px' } } );
	assert.equal( declared.owner, 'children', 'a declared gap that paints nothing owns nothing either' );
} );

test( 'negative control: the other axis, and a parent that can paint its gap, keep the parent as owner', () => {
	const r = spacingOwnership( row( 12, 12 ), { gapPaints: ( prop ) => ( 'row-gap' === prop ? 'one row track' : null ) } );
	assert.deepEqual( [ r.owner, r.decisions[ 0 ].value, r.decisions[ 0 ].unpainted ], [ 'parent', '12px', undefined ] );
	assert.equal( spacingOwnership( stack( 18, 18 ), { gapPaints: () => null } ).owner, 'parent' );
} );

// A run state after the walk: node n's gap holder is its `.part` slot, the parent was given a 28px row gap at 1440.
const after = ( settled, decision = {} ) => ( {
	calFor: () => ( { settings: { gap: { slot: '.part' } } } ),
	nodes: [ { name: 'sgs/x', targets: [ { slot: '', id: '0:' }, { slot: '.part', id: '0:.part' } ] } ],
	out: { unmapped: [], spacing: [ { node: 'n', index: 0, width: 1440, decisions: [ { prop: 'row-gap', owner: 'parent', value: '28px', ...decision } ] } ], settled: [ { node: 'n', slot: '.part', property: 'row-gap', widths: [ 1440 ], reason: 'not-painted', detail: 'why', ...settled } ] },
} );

const listed = ( st ) => {
	listLostSpacing( st );
	return st.out.unmapped;
};

test( 'a gap taken from the children and then dropped on its holder is listed, and the run goes on', () => {
	assert.deepEqual( listed( after( {} ) ), [ { node: 'n', block: 'sgs/x', slot: '.part', property: 'row-gap', value: '28px', widths: [ 1440 ], reason: "spacing-lost: taken from the children's margins and then dropped on the element that holds the gap (why)" } ] );
} );

test( 'one lost gap is one row with every width it is lost at; another value is another row', () => {
	const st = after( { widths: [ 375, 768, 1440 ] } );
	const at = ( width, value ) => ( { node: 'n', index: 0, width, decisions: [ { prop: 'row-gap', owner: 'parent', value } ] } );
	st.out.spacing = [ at( 375, '16px' ), at( 768, '28px' ), at( 1440, '28px' ) ];
	assert.deepEqual( listed( st ).map( ( r ) => [ r.value, r.widths ] ), [ [ '16px', [ 375 ] ], [ '28px', [ 768, 1440 ] ] ] );
} );

test( 'negative control: a dropped gap on another element, width, property or reason, or one the children own, lists nothing', () => {
	for ( const s of [ { slot: '.media' }, { slot: '' }, { widths: [ 375 ] }, { property: 'column-gap' }, { reason: 'already-set' }, { node: 'm' } ] ) {
		assert.deepEqual( listed( after( s ) ), [], JSON.stringify( s ) );
	}
	assert.deepEqual( listed( after( {}, { owner: 'children', value: '0px' } ) ), [] );
	assert.deepEqual( listed( after( {}, { value: '0px' } ) ), [], 'a 0px gap holds no space' );
} );
