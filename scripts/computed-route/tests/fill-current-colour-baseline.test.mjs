// A border, outline, text decoration or text stroke whose initial value is currentColor follows the element's own text colour, so a
// calibrated default of one is the colour the text had when calibration read it. Judged equal to a draft value, it must be compared
// after Fill has written the node's own colour (lib/equal-context.mjs::contextDiffs kind `own-colour`, lib/fill-resolve-state.mjs::
// contextBaseline). Real case: Indus's numbered badges: the calibrated text is white, so the border reads white; the draft's badge text is
// slate and its border white. Fill settled the border white "equal, calibrated-default" and wrote only the text colour, so the clone's border
// followed the text and turned slate. Now the draft's white border differs from what the node shows (slate) and is written; a border that
// equals the node's own colour stays unwritten (it follows the text), and a default that never followed the text is unchanged.
// Inputs: the Indus case with a white-text fixture paint; each client's real checked-in fixture record of sgs/container (a clean checkout
// has no site-look folder); controls for the boundaries. Contacts no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { calOf } from './fixtures/fix-pipeline-world.mjs';

const db = openDb();
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const THREE = [ 375, 768, 1440 ];
const WHITE = 'rgb(255, 255, 255)';
const SLATE = 'rgb(30, 42, 60)';
const BLUE = 'rgb(10, 126, 168)';
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const PAINT = { _parentDisplay: 'block', _position: 'static', display: 'block', opacity: '1', top: 'auto', 'font-size': '16px', 'line-height': '24px', color: WHITE, 'border-top-width': '2px', 'border-top-style': 'solid', 'outline-color': WHITE, 'outline-style': 'solid', 'outline-width': '2px', 'text-decoration-line': 'underline', 'text-decoration-color': WHITE, ...Object.fromEntries( SIDES.map( ( s ) => [ `border-${ s }-color`, WHITE ] ) ) };

// The calibrated record of sgs/container with its root's default paint replaced.
function withPaint( real, paint ) {
	return { ...real, elements: { ...real.elements, '': Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) ) } };
}
const synthetic = withPaint( calOf( 'sgs/container', 'indus-foods' ), PAINT );

// A text node holding one container child. `child`: the styles the child reads; `root`: the styles every element reads before them.
function run( { cal, child, root = PAINT, block = 'sgs/container' } ) {
	const skeleton = [ { name: 'sgs/text', draftRef: '.a', attributes: {}, innerBlocks: [ { name: block, draftRef: '.b', attributes: {} } ] } ];
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const read = ( st ) => ( { styles: { ...root, ...st }, position: 'static', layoutDisplay: 'block', pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: 'A', href: null } );
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': read( {} ), '1:': read( child ) } ] ) );
	return fillTree( { tree, nodes: skeletonNodes( skeleton ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( block ) => ( 'sgs/text' === block ? { ...cal, block } : cal ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
}
const colours = ( text, border, extra = {} ) => ( { color: text, ...Object.fromEntries( SIDES.map( ( s ) => [ `border-${ s }-color`, border ] ) ), ...extra } );
const ours = ( n ) => n.endsWith( '-1' );
const childRow = ( out, property ) => out.settled.find( ( r ) => 'equal' === r.reason && r.property === property && ours( r.node ) );
const asked = ( out, property ) => out.writes.some( ( w ) => ours( w.node ) && w.prop === property ) || out.unmapped.some( ( u ) => ours( u.node ) && u.property === property );
// What the clone is asked to show for the property: the written setting value (a hex), or the unmapped row's value text.
const askedValue = ( out, property ) => JSON.stringify( [ ...out.writes.filter( ( w ) => ours( w.node ) && w.prop === property ), ...out.unmapped.filter( ( u ) => ours( u.node ) && u.property === property ) ] );

test( 'a white border on a slate-text node is not settled equal to a white calibrated default that followed the text', () => {
	const out = run( { cal: synthetic, child: colours( SLATE, WHITE ) } );
	assert.ok( out.writes.some( ( w ) => ours( w.node ) && 'color' === w.prop ), 'the text colour is written' );
	assert.equal( childRow( out, 'border-top-color' )?.baseline, undefined, `border-top-color settled equal on ${ JSON.stringify( childRow( out, 'border-top-color' )?.baseline ) }` );
	assert.ok( asked( out, 'border-top-color' ), 'the white border is written or asked' );
	assert.match( askedValue( out, 'border-top-color' ), /#fff(fff)?\b|255, 255, 255/i, `the border asked for is the draft's white: ${ askedValue( out, 'border-top-color' ) }` );
	assert.doesNotMatch( askedValue( out, 'border-top-color' ), /1e2a3c|30, 42, 60/i, 'the slate text colour is not asked for as the border' );
} );

test( 'every side of the border and the other currentColor-following properties are compared after the node\'s colour', () => {
	const out = run( { cal: synthetic, child: colours( SLATE, WHITE, { 'outline-color': WHITE, 'text-decoration-color': WHITE } ) } );
	for ( const p of [ ...SIDES.map( ( s ) => `border-${ s }-color` ), 'outline-color', 'text-decoration-color' ] ) {
		assert.notEqual( childRow( out, p )?.baseline, 'calibrated-default', `${ p } settled equal to a default that followed the old text colour` );
		// One border setting paints the four sides, so a side after the first is already set by its sibling's write.
		const kept = asked( out, p ) || out.settled.some( ( r ) => ours( r.node ) && r.property === p && 'already-set' === r.reason );
		assert.ok( kept, `${ p } (white in the draft, slate text) is written, asked or already set` );
	}
} );

test( 'negative control: a node whose text and border both equal the calibrated default writes neither', () => {
	const out = run( { cal: synthetic, child: colours( WHITE, WHITE ) } );
	assert.equal( childRow( out, 'border-top-color' )?.baseline, 'calibrated-default' );
	assert.equal( asked( out, 'border-top-color' ), false );
} );

test( 'a property no setting of the block paints follows the node\'s own new text colour and writes nothing; one a setting paints is written', () => {
	const out = run( { cal: synthetic, child: colours( SLATE, SLATE, { 'outline-color': SLATE, 'text-decoration-color': SLATE } ) } );
	assert.ok( out.writes.some( ( w ) => ours( w.node ) && 'color' === w.prop ), 'the text colour is written' );
	for ( const p of [ 'outline-color' ] ) {
		assert.equal( childRow( out, p )?.baseline, 'own-colour', `${ p } follows the node's colour` );
		assert.equal( asked( out, p ), false, `${ p } writes nothing` );
	}
	// The container holds borderColour and a text-decoration colour setting at its root, so those are explicit values the block can hold:
	// the draft's colour is written (a redundant write costs nothing; one judged equal to the text colour without proof would be missed).
	for ( const p of [ 'border-top-color', 'text-decoration-color' ] ) {
		assert.notEqual( childRow( out, p )?.baseline, 'own-colour', `${ p } is not judged to follow the text` );
		assert.ok( asked( out, p ), `${ p } is written` );
	}
} );

// Mama's real sgs/button record (a checked-in fixture): the button's border is the preset token --sgs-btn-border, which reads as her ink
// colour, the same as her text, so calibration saw the border "following" the text without any proof that it does. A ghost button with
// white text and a white border must still write the white border, or the clone keeps the dark preset border.
const MAMAS_BUTTON = calOf( 'sgs/button', 'mamas-munches-redesign' );
test( 'Mama\'s ghost button: white text and a white border write the border, though the calibrated border equals the calibrated ink text', () => {
	const root = { ...PAINT, color: 'rgb(58, 42, 34)', ...Object.fromEntries( SIDES.map( ( s ) => [ `border-${ s }-color`, 'rgb(58, 42, 34)' ] ) ) };
	const out = run( { cal: MAMAS_BUTTON, block: 'sgs/button', root, child: colours( WHITE, WHITE ) } );
	assert.ok( out.writes.some( ( w ) => ours( w.node ) && 'color' === w.prop ), 'the white text colour is written' );
	assert.notEqual( childRow( out, 'border-top-color' )?.baseline, 'own-colour', 'the border is not judged to follow the text' );
	assert.ok( asked( out, 'border-top-color' ), `the white border is written: ${ askedValue( out, 'border-top-color' ) }` );
	assert.match( askedValue( out, 'border-top-color' ), /#fff(fff)?\b|255, 255, 255/i );
} );

test( 'negative control: a calibrated border that never followed the text stays equal to its default whatever the text colour', () => {
	const fixed = withPaint( calOf( 'sgs/container', 'indus-foods' ), { ...PAINT, ...Object.fromEntries( SIDES.map( ( s ) => [ `border-${ s }-color`, BLUE ] ) ) } );
	const out = run( { cal: fixed, child: colours( SLATE, BLUE ), root: { ...PAINT, ...Object.fromEntries( SIDES.map( ( s ) => [ `border-${ s }-color`, BLUE ] ) ) } } );
	assert.equal( childRow( out, 'border-top-color' )?.baseline, 'calibrated-default' );
	assert.equal( asked( out, 'border-top-color' ), false );
} );

test( 'negative control: a property whose initial value is not currentColor is judged as before, though its default paint equals the old text colour', () => {
	const paint = { ...PAINT, 'background-color': WHITE };
	const out = run( { cal: withPaint( calOf( 'sgs/container', 'indus-foods' ), paint ), child: { ...colours( SLATE, SLATE ), 'background-color': WHITE }, root: paint } );
	assert.equal( childRow( out, 'background-color' )?.baseline, 'calibrated-default' );
	assert.equal( asked( out, 'background-color' ), false );
} );

// Each client's real record of sgs/container: its root's currentColor-following properties all read the colour the calibration text had
// (the record keeps no `color`, an inherited property).
const CLIENTS = [ 'mamas-munches-redesign', 'indus-foods', 'eye-care-ward-end' ];
for ( const client of CLIENTS ) {
	const real = calOf( 'sgs/container', client );
	const paint = real.elements[ '' ][ 1440 ];
	const followed = paint[ '-webkit-text-stroke-color' ];
	const ink = 'rgb(200, 10, 10)';
	const rootRead = { ...paint, color: followed };
	// The child draws a visible border (a border that paints nothing is not compared).
	const drawn = { 'border-top-width': '2px', 'border-top-style': 'solid' };
	test( `${ client }: its real default border follows the text, so a draft border of the default colour on re-coloured text is written`, () => {
		assert.equal( paint[ 'border-top-color' ], followed, 'the record\'s border colour is the text colour calibration read' );
		const out = run( { cal: real, root: rootRead, child: { ...rootRead, ...drawn, ...colours( ink, followed ) } } );
		assert.ok( out.writes.some( ( w ) => ours( w.node ) && 'color' === w.prop ), 'the text colour is written' );
		assert.notEqual( childRow( out, 'border-top-color' )?.baseline, 'calibrated-default', 'not judged equal to the colour the old text had' );
		assert.ok( asked( out, 'border-top-color' ) );
	} );
	test( `${ client }: control: the same node with the default text colour and border writes neither`, () => {
		const out = run( { cal: real, root: rootRead, child: { ...rootRead, ...drawn, ...colours( followed, followed ) } } );
		assert.equal( childRow( out, 'border-top-color' )?.baseline, 'calibrated-default' );
		assert.equal( asked( out, 'border-top-color' ), false );
	} );
}
