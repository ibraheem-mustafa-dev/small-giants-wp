// Fix card R043: a nested container's page gutter is judged by what the wrapper really prints. Fill's gutter model
// (lib/fill-gutter.mjs::paysGutter through hasBand) calls any ancestor that is a banded block (a content width other than full and
// padding settings) "the gutter payer", so a container nested in the Indus home hero is judged nested (baseline the calibrated default,
// not the page gutter) and its draft zero side padding settles as "equal". In the render, core resets a nested gutter only below an
// ancestor that carries `has-global-padding` or `sgs-band-gutter` (class-sgs-container-wrapper.php), and a split hero prints neither:
// its wrapper runs with wrap_inner false, so the framework database lists its content band as absent in the `split` variant
// (block_supports sgs.elements.content-band.absentIn). The container inside it keeps its own gutter and pays 20/40px again (IN-059:
// the clone's hero content shows `has-global-padding` with padding-left 40px at 1440 inside a hero that has none of its own).
// A container nested in a container that carries the class is reset to 0 (measured on the Mama's, Indus and Eye Care clones: every
// has-global-padding inside a has-global-padding computes padding-left 0px), so that case stays equal.
// Fixture as tests/fill-gutter.test.mjs: the checked-in setting records (sgs/hero of Indus, sgs/container of Mama's).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const GUTTER = { mobile: '20px', tablet: '32px', desktop: '40px' };
const BOX = { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px' };
const CAL = { 'sgs/container': loadCalibration( FIXTURE_RECORDS, 'sgs/container', 'mamas-munches-redesign' ), 'sgs/hero': loadCalibration( FIXTURE_RECORDS, 'sgs/hero', 'indus-foods' ) };

function run( parent ) {
	const sk = [ { name: parent.name, draftRef: '.p', attributes: parent.attributes, innerBlocks: [ { name: 'sgs/container', draftRef: '.in', attributes: { tagName: 'div' }, innerBlocks: [] } ] } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const el = ( rect ) => ( { styles: { ...BOX }, pseudo: {}, rect, inFlow: true, words: '', href: null } );
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, { '0:': el( { x: 0, y: 0, w: 1000, h: 300 } ), '1:': el( { x: 0, y: 0, w: 1000, h: 100 } ) } ] ) );
	return fillTree( { tree, nodes: skeletonNodes( sk ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: { settings: { custom: { gutter: GUTTER } } }, calFor: ( b ) => CAL[ b ] ?? null, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
}
const SIDE = /^padding-(left|right)$/;
const equalSides = ( out ) => out.settled.filter( ( x ) => 'equal' === x.reason && SIDE.test( x.property ) && x.node.endsWith( '-1' ) ).map( ( x ) => x.property ).sort();

test( 'MUST FAIL: a container nested in a split hero (its wrapper prints no gutter class) is not settled equal on its side padding', () => {
	assert.deepEqual( equalSides( run( { name: 'sgs/hero', attributes: { variant: 'split', contentWidth: { desktop: 'wide' }, padding: { desktop: { top: '96px', bottom: '96px' } } } } ) ), [], 'the nested container pays the gutter again: the draft\'s zero is written or asked' );
} );

test( 'MUST FAIL: a container nested in a standard hero that saved only a padding (a band that carries has-global-padding) pays nothing, so its zero stays equal', () => {
	assert.deepEqual( equalSides( run( { name: 'sgs/hero', attributes: { variant: 'standard', padding: { desktop: { top: '96px', bottom: '96px' } } } } ) ), [ 'padding-left', 'padding-right' ] );
} );

test( 'control: a container nested in a banded container that saved only a vertical padding is reset by core, so its zero stays equal', () => {
	assert.deepEqual( equalSides( run( { name: 'sgs/container', attributes: { tagName: 'section', contentWidth: { desktop: 'wide' }, padding: { desktop: { top: '96px', bottom: '96px' } } } } ) ), [ 'padding-left', 'padding-right' ] );
} );

test( 'negative control: a container nested in a container that saved a horizontal padding (sgs-band-gutter) pays nothing, so its zero stays equal', () => {
	const padded = { name: 'sgs/container', attributes: { tagName: 'section', contentWidth: { desktop: 'wide' }, padding: { desktop: { left: '40px', right: '40px' } } } };
	assert.deepEqual( equalSides( run( padded ) ), [ 'padding-left', 'padding-right' ] );
} );
