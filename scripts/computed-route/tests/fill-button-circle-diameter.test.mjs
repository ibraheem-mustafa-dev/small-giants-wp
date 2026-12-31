// The circle behind a button's icon: sgs/button's `iconShapeSize` (its diameter, painted as width and height on the icon
// element once `iconBackground` draws the circle, includes/helpers-button-icon-circle.php::sgs_button_icon_circle_css) is placed
// in the setting record, so Fill writes the draft's circle size there and the glyph's own size to `iconSize`. Before, the
// setting sat in the record's testedNoPaint list with no css_property on its framework-DB row, so the route placed it nowhere
// and wrote the circle's height alone as custom CSS (an oval: IN-012 on the Indus CTA arrow, MM-075 on Mama's shop-card arrow).
// The record is client-independent: every client's setting record carries the placement (loadCalibration), and Fill writes it
// through the normal resolver (fillTree) for a draft circle of any size.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { openDb } from '../lib/db.mjs';
import { loadRecord, recordFixtures } from '../lib/setting-record.mjs';

const CLIENTS = [ 'mamas-munches-redesign', 'indus-foods', 'eye-care-ward-end' ];
const ICON = '.sgs-button__icon';
const SVG = '.sgs-button__icon > svg';
const FIXTURES = recordFixtures();
const db = openDb();
const WIDTHS = [ 375, 768, 1440 ];

// The record names the parts a setting paints; the elements those parts are come from the block's site look. A built look is
// generated (site-look/ is not committed), so each client reads the button's parts from the fixture look.
const LOOKS = fs.mkdtempSync( path.join( os.tmpdir(), 'button-circle-look-' ) );
test.after( () => fs.rmSync( LOOKS, { recursive: true, force: true } ) );
for ( const client of CLIENTS ) {
	fs.mkdirSync( path.join( LOOKS, client ) );
	fs.copyFileSync( new URL( './fixtures/button-circle-look/button.json', import.meta.url ), path.join( LOOKS, client, 'button.json' ) );
}
const recordOf = ( client ) => loadRecord( 'sgs/button', client, { dir: LOOKS, build: false } );
const snap = ( styles, w, h ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w, h }, inFlow: true, words: '', href: null } );
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const noBorder = Object.fromEntries( SIDES.flatMap( ( s ) => [ [ `border-${ s }-width`, '0px' ], [ `border-${ s }-style`, 'none' ] ] ) );
const TEAL = 'rgb(0, 128, 128)';

// A button whose arrow sits in a filled circle of `circle` px (the glyph `glyph` px inside it), or in no circle (`circle` null).
function run( client, { circle = 40, glyph = 20, ground = TEAL } = {} ) {
	const skeleton = [ { name: 'sgs/button', attributes: { label: 'Shop', icon: 'arrow-right' }, draftRef: '.btn', draftSlots: { [ ICON ]: '.btn > .arrow', [ SVG ]: '.btn > .arrow > svg' } } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'cta' );
	const at = ( slot ) => nodes[ 0 ].targets.find( ( t ) => slot === t.slot );
	const [ root, icon, svg ] = [ '', ICON, SVG ].map( at );
	const box = circle ?? glyph;
	const iconStyles = { display: 'flex', width: `${ box }px`, height: `${ box }px`, 'background-color': circle ? ground : 'rgba(0, 0, 0, 0)', 'background-image': 'none', 'border-top-left-radius': '50%', 'border-top-right-radius': '50%', 'border-bottom-left-radius': '50%', 'border-bottom-right-radius': '50%', ...noBorder };
	const rootBox = { display: 'inline-flex', width: `${ box + 120 }px`, height: `${ Math.max( box, 48 ) }px` };
	const glyphBox = { display: 'block', width: `${ glyph }px`, height: `${ glyph }px`, color: 'rgb(255, 255, 255)' };
	const reads = {
		widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { [ root.id ]: snap( rootBox, box + 120, Math.max( box, 48 ) ), [ icon.id ]: snap( iconStyles, box, box ), [ svg.id ]: snap( glyphBox, glyph, glyph ) } ] ) ),
		declared: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { [ root.id ]: {}, [ icon.id ]: { width: `${ box }px`, height: `${ box }px` }, [ svg.id ]: { width: `${ glyph }px`, height: `${ glyph }px` } } ] ) ),
		sweep: {},
		origin: 'http://127.0.0.1:1',
	};
	const cal = recordOf( client );
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, fixtures: FIXTURES, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { attrs: tree[ 0 ].attributes, out };
}

for ( const client of CLIENTS ) {
	test( `MUST FAIL: ${ client }'s setting record places iconShapeSize on the icon element, painting width and height, apart from iconSize`, () => {
		const cal = recordOf( client );
		const s = cal.settings.iconShapeSize;
		assert.ok( s, `iconShapeSize is placed (dead: ${ cal.dead.includes( 'iconShapeSize' ) })` );
		assert.equal( s.slot, ICON, 'the circle is the icon element' );
		assert.deepEqual( [ ...( s.properties || [ s.property ] ) ].sort(), [ 'height', 'width' ] );
		assert.ok( ! cal.dead.includes( 'iconShapeSize' ), 'not listed dead' );
		assert.equal( cal.settings.iconSize.slot, SVG, 'the glyph size stays on the svg' );
		assert.ok( cal.dead.includes( 'addAfter' ), 'control: a setting that paints nothing stays dead' );
	} );
}

for ( const [ circle, glyph ] of [ [ 40, 20 ], [ 34, 18 ], [ 56, 24 ] ] ) {
	test( `MUST FAIL: a draft arrow circle of ${ circle }px holding a ${ glyph }px glyph is written to iconShapeSize ${ circle } and iconSize ${ glyph }, with iconBackground`, () => {
		const { attrs } = run( 'indus-foods', { circle, glyph } );
		assert.match( JSON.stringify( attrs.iconShapeSize ?? null ), new RegExp( `"desktop":"?${ circle }(px)?"?` ), `iconShapeSize: ${ JSON.stringify( attrs.iconShapeSize ) }` );
		assert.match( JSON.stringify( attrs.iconSize ?? null ), new RegExp( `${ glyph }` ), `iconSize: ${ JSON.stringify( attrs.iconSize ) }` );
		assert.doesNotMatch( JSON.stringify( attrs.iconSize ?? null ), new RegExp( `${ circle }` ), 'the glyph does not take the circle size' );
		assert.ok( undefined !== attrs.iconBackground, `the circle's ground is written: ${ JSON.stringify( attrs.iconBackground ) }` );
	} );
}

test( 'negative control: a bare arrow (no ground) draws no circle: no iconBackground, and no diameter larger than the glyph\'s box', () => {
	const { attrs } = run( 'indus-foods', { circle: null, glyph: 20 } );
	assert.equal( attrs.iconBackground, undefined, 'no ground is written' );
	// iconShapeSize paints only while iconBackground is set (the block's description), so the draft's 20px icon box is harmless there.
	assert.doesNotMatch( JSON.stringify( attrs.iconShapeSize ?? null ), /"desktop":"?(2[1-9]|[3-9]\d)/, `iconShapeSize: ${ JSON.stringify( attrs.iconShapeSize ) }` );
} );
