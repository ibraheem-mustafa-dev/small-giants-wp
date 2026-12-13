// A layer that holds words and no picture is one draft element that is both the layer and its content box: its centring (flex,
// column, centre) is what the block's content part (justifyContent, alignItems) paints. The record's nesting test counted the
// layer's picture (`.sgs-media-el`, a conditional part the record lists, drawn only once a picture is set) as another box, so the
// root read was refused as "unpaired-part" and the clone's content box stayed a plain block with its words at the top of the circle
// (MM-042: the home page's "Baked to order" sticker). A conditional part takes no part in placing the content's children
// (lib/fill-part-pairing.mjs::rootIsPart). Real records of two clients.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { rootIsPart } from '../lib/fill-part-pairing.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const BLOCK = 'sgs/decorative-image';
const HOME = '.sgs-decorative-image__content';
const ALL = [ 375, 768, 1440 ];
const snap = ( styles ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w: 132, h: 132 }, inFlow: false, words: 'Baked to order', href: null, layoutDisplay: 'flex', layoutChildren: 1, el: '0.2' } );
const CENTRED = { display: 'flex', position: 'absolute', 'flex-direction': 'column', 'justify-content': 'center', 'align-items': 'center' };

function run( { client, styles = CENTRED, cal = loadCalibration( FIXTURE_RECORDS, BLOCK, client ) } ) {
	const skeleton = [ { name: BLOCK, draftRef: 'ly', attributes: {}, innerBlocks: [ { name: 'sgs/label', draftRef: 'ly', attributes: { text: 'Baked' }, innerBlocks: [] } ] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ga' );
	const widths = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': snap( styles ), '1:': snap( { display: 'block' } ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( ALL.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b ) => ( b === BLOCK ? cal : { block: b, elements: {}, settings: {}, discovered: {} } ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { attrs: tree[ 0 ].attributes, out };
}
const refused = ( out ) => ( out.unmapped ?? [] ).filter( ( u ) => /^unpaired-part/.test( u.reason ?? '' ) && /justify-content|align-items/.test( u.property ) );

for ( const client of [ 'mamas-munches-redesign', 'indus-foods' ] ) {
	test( `${ client }: a words-only layer drawn centred in the draft gets justifyContent and alignItems centre`, () => {
		const { attrs, out } = run( { client } );
		assert.deepEqual( attrs.justifyContent, { desktop: 'center' } );
		assert.deepEqual( attrs.alignItems, { desktop: 'center' } );
		assert.deepEqual( refused( out ), [] );
	} );
}

test( 'a layer the draft draws top-aligned (flex-start, start) is written as the standard settings', () => {
	const { attrs } = run( { client: 'mamas-munches-redesign', styles: { ...CENTRED, 'justify-content': 'flex-start', 'align-items': 'start' } } );
	assert.deepEqual( attrs.justifyContent, { desktop: 'flex-start' } );
	assert.deepEqual( attrs.alignItems, { desktop: 'start' } );
} );

test( 'control: another box the block always draws beside the content part keeps the refusal', () => {
	const cal = structuredClone( loadCalibration( FIXTURE_RECORDS, BLOCK, 'mamas-munches-redesign' ) );
	cal.elements[ '.sgs-decorative-image__badge' ] = structuredClone( cal.elements[ '.sgs-decorative-image__content > p' ] );
	assert.equal( rootIsPart( { db, block: BLOCK, cal, attr: 'justifyContent', readSlot: '', prop: 'justify-content', value: 'center', home: HOME, targets: [ { slot: '' } ] } ), false );
} );

test( 'control: the conditional picture is still a box for a property that is not a child-layout one', () => {
	const cal = loadCalibration( FIXTURE_RECORDS, BLOCK, 'mamas-munches-redesign' );
	assert.equal( rootIsPart( { db, block: BLOCK, cal, attr: 'justifyContent', readSlot: '', prop: 'border-top-color', value: 'rgb(0, 0, 0)', home: HOME, targets: [ { slot: '' } ] } ), false );
} );
