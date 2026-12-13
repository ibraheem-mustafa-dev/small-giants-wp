// How a decorative layer's blocks sit inside it (sgs/decorative-image `justifyContent`, `alignItems`, the standard layout settings; Spec 48 FR-48-1, R-47-3):
// a draft element that is a layer (a round sticker) and a flex column centring its own words at once reads its justify-content and
// align-items at the layer root; the layer's content box is the part those settings paint, and the draft has no element of its own
// there, so the values land on the settings (lib/fill-part-pairing.mjs::rootIsPart). Through fillTree with the real framework
// database; it needs a database seeded from a block.json that declares the two settings on the content part, and is skipped before that reseed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const seeded = !! db.prepare( "SELECT 1 FROM block_attributes WHERE block_slug = 'sgs/decorative-image' AND attr_name = 'justifyContent'" ).get();
const THREE = [ 375, 768, 1440 ];
const PART = '.sgs-decorative-image__content';
const ROOT_PAINT = { display: 'block', 'justify-content': 'normal', 'align-items': 'normal', 'flex-direction': 'row', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'font-weight': '400', 'line-height': '24px' };
const PART_PAINT = { ...ROOT_PAINT, display: 'flow-root' };
const per = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const enumReads = ( prop, values ) => Object.fromEntries( values.map( ( v ) => [ v, { [ prop ]: Object.fromEntries( THREE.map( ( w ) => [ w, v ] ) ) } ] ) );
const setting = ( prop, values ) => ( { slot: PART, slots: [ PART ], reaches: [], property: prop, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ], enumReads: enumReads( prop, values ) } );
const cal = { 'sgs/decorative-image': { block: 'sgs/decorative-image', elements: { '': per( ROOT_PAINT ), [ PART ]: per( PART_PAINT ) }, settings: {
	justifyContent: setting( 'justify-content', [ 'flex-start', 'center', 'flex-end', 'space-between' ] ),
	alignItems: setting( 'align-items', [ 'start', 'center', 'end', 'stretch' ] ),
}, discovered: {} } };

const SKEL = [ { name: 'sgs/decorative-image', draftRef: '.sticker', attributes: {}, innerBlocks: [ { name: 'sgs/text', draftRef: '.a', attributes: { text: 'Baked' } } ] } ];
function run( circle ) {
	const rect = ( w, h ) => ( { rect: { x: 0, y: 0, w, h }, inFlow: true } );
	const widths = Object.fromEntries( THREE.map( ( w ) => [ w, { '0:': { ...rect( 132, 132 ), styles: { ...ROOT_PAINT, ...circle } }, '1:': { ...rect( 60, 20 ), styles: { ...ROOT_PAINT, display: 'block' } } } ] ) );
	const declared = Object.fromEntries( THREE.map( ( w ) => [ w, { '0:': { 'justify-content': circle[ 'justify-content' ], 'align-items': circle[ 'align-items' ] } } ] ) );
	const tree = cleanTree( SKEL );
	addRefs( tree, 'fx' );
	const out = fillTree( { tree, nodes: skeletonNodes( SKEL ), reads: { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => cal[ b ] ?? null, ledger: [], ledgerStates: [], rawSnapshot: null, origin: 'http://127.0.0.1:1' } );
	return { tree, ...out };
}
const FLEX = { display: 'flex', 'flex-direction': 'column' };

test( 'MUST FAIL THROUGH FILL: a layer that centres its own blocks both ways is justifyContent center and alignItems center', { skip: ! seeded && 'needs the reseed that places justifyContent and alignItems on decorative-image' }, () => {
	const r = run( { ...FLEX, 'justify-content': 'center', 'align-items': 'center' } );
	assert.deepEqual( r.tree[ 0 ].attributes.justifyContent, { desktop: 'center' } );
	assert.deepEqual( r.tree[ 0 ].attributes.alignItems, { desktop: 'center' } );
} );

test( 'MUST FAIL THROUGH FILL: a layer that puts its blocks at the foot, stretched, is flex-end and stretch (the value is read, not assumed centre), as the per-device object the standard settings hold', { skip: ! seeded && 'needs the reseed that places justifyContent and alignItems on decorative-image' }, () => {
	const r = run( { ...FLEX, 'justify-content': 'flex-end', 'align-items': 'stretch' } );
	assert.deepEqual( r.tree[ 0 ].attributes.justifyContent, { desktop: 'flex-end' } );
	assert.deepEqual( r.tree[ 0 ].attributes.alignItems, { desktop: 'stretch' } );
} );

test( 'negative control: a layer whose box lays nothing out (block flow, normal alignment) writes neither setting', { skip: ! seeded && 'needs the reseed that places justifyContent and alignItems on decorative-image' }, () => {
	const r = run( { 'justify-content': 'normal', 'align-items': 'normal' } );
	assert.equal( 'justifyContent' in r.tree[ 0 ].attributes, false );
	assert.equal( 'alignItems' in r.tree[ 0 ].attributes, false );
} );
