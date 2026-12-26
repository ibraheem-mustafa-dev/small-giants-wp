// The entrances the draft gives the parts a block draws inside itself (lib/part-look-entrance.mjs). The account clones opened with no entrance on
// their header, forms, lost-password views and tab content: those parts are located by the part-look reader, not paired with nodes, so the motion
// step met their records on no node. Turns red under tests/part-look-entrance.mutations.json.
// Run: node --test tests/part-look-entrance.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { entranceHomes, partEntrances, partEntranceWrites } from '../lib/part-look-entrance.mjs';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';

const rise = ( id, tpl, over = {} ) => ( {
	id, name: `rise ${ id }`, mechanism: 'css-animation', status: 'active', trigger: { type: 'mount', detail: 'on first render' }, element: { dc: 'Account', template_tpl_id: tpl },
	properties: [ { property: 'opacity', from: '0', to: '1' }, { property: 'transform', from: 'translateY(18px)', to: 'none' } ], duration_ms: 500, easing: 'ease', delay_ms: 0, iterations: 1, ...over,
} );
const HOLDS = { headerBlock: [ 'title', 'sentTitle' ], tabContent: [ 'rows', 'card' ] };
const ELEMENTS = { 'Account/10': { parent: 'Account/1' }, 'Account/11': { parent: 'Account/10' }, 'Account/20': { parent: 'Account/2' }, 'Account/1': {}, 'Account/2': {}, 'Account/30': { parent: 'Account/3' }, 'Account/3': {} };
const of = ( over = {} ) => partEntrances( { homes: [ { title: [ 'Account/11' ] }, { sentTitle: [ 'Account/20' ] } ], holds: HOLDS, records: [ rise( 'K-1', 1 ), rise( 'K-2', [ 2 ] ) ], elements: ELEMENTS, ...over } );
const ids = ( got ) => Object.fromEntries( Object.entries( got.found ).map( ( [ k, r ] ) => [ k, r.id ] ) );

test( 'MUST FAIL: a part takes the entrance of the draft element round it, where every copy comes in the same way', () => {
	assert.deepEqual( ids( of() ), { headerBlock: 'K-1' } );
	assert.deepEqual( ids( of( { records: [ rise( 'K-1', 1 ) ] } ) ), {}, 'one of the two stays still' );
	assert.match( of( { records: [ rise( 'K-1', 1 ) ] } ).notes[ 0 ], /^headerBlock: .* 1 of 2 not at all/ );
	assert.deepEqual( ids( of( { records: [ rise( 'K-1', 1 ), rise( 'K-2', 2, { duration_ms: 900 } ) ] } ) ), {}, 'two speeds' );
	assert.deepEqual( ids( of( { elsewhere: new Set( [ 'Account/1', 'Account/2' ] ) } ) ), {}, 'an element another block stands for' );
	assert.deepEqual( ids( of( { records: [ rise( 'K-9', 10 ), rise( 'K-1', 1 ), rise( 'K-2', 2 ) ] } ) ), { headerBlock: 'K-9' }, 'the nearest one' );
} );

test( 'MUST FAIL: an endless loop, a hover and a switched-off record bring nothing in, and a view the code opens does', () => {
	const one = ( over ) => ids( of( { homes: [ { title: [ 'Account/10' ] } ], records: [ rise( 'K-1', 1, over ) ] } ) );
	assert.deepEqual( one( { trigger: { type: 'state', detail: 'view is sign-in' } } ), { headerBlock: 'K-1' } );
	assert.deepEqual( one( { trigger: { type: 'hover' } } ), {} );
	assert.deepEqual( one( { iterations: 'infinite' } ), {} );
	assert.deepEqual( one( { status: 'unused' } ), {} );
} );

test( 'MUST FAIL: the homes are the template elements of the named parts, each once, and a part read nowhere is left out', () => {
	const at = ( host, tpl ) => ( { host, tpl, styles: {} } );
	const reads = { title: { 1440: [ at( 'Account', 11 ) ], 375: [ at( 'Account', 11 ) ] }, rows: { 1440: [ at( 'Root', 7 ), { host: null, tpl: 8 } ] }, other: { 1440: [ at( 'Account', 5 ) ] } };
	assert.deepEqual( entranceHomes( { reads, holds: HOLDS } ), { title: [ 'Account/11' ], rows: [ 'Root/7' ] } );
	assert.deepEqual( ids( partEntrances( { homes: [ { rows: [ 'Root/10' ] } ], holds: HOLDS, records: [ rise( 'K-1', 1 ) ], elements: ELEMENTS, rootComponent: 'Account' } ) ), { tabContent: 'K-1' }, 'the served draft names its root Root' );
} );

const db = openDb();
const write = ( over = {}, attributes = {} ) => {
	const flat = [ { name: 'sgs/account', attributes } ];
	const out = partEntranceWrites( { entrances: [ { surface: 'my-account', block: 'sgs/account', holds: HOLDS, homes: { title: [ 'Account/11' ] } } ], records: [ rise( 'K-1', 1 ) ], template: { elements: ELEMENTS }, rootComponent: null, rawSnapshot: {}, nodes: [ { index: 0, name: 'sgs/account', targets: [] } ], flat, refOf: () => 'cr-ref-0', mdb: motionDb( db ), schema: loadMotionSchema(), ...over } );
	return { out, doc: flat[ 0 ].attributes.sgsMotion };
};

test( 'MUST FAIL: the entrance is written on the motion part of the one block, beside what it holds', () => {
	const { out, doc } = write();
	assert.deepEqual( out.writes.map( ( w ) => [ w.node, w.attr ] ), [ [ 'cr-ref-0', 'sgsMotion' ] ] );
	assert.ok( doc.elements.headerBlock.entrance );
	assert.equal( out.unmapped.length, 0 );
	const held = { v: 1, elements: { headerBlock: { entrance: doc.elements.headerBlock.entrance } } };
	assert.deepEqual( write( {}, { sgsMotion: structuredClone( held ) } ).out.writes, [], 'a part that has an entrance keeps it' );
	const two = [ { index: 0, name: 'sgs/account', targets: [] }, { index: 0, name: 'sgs/account', targets: [] } ];
	assert.deepEqual( write( { nodes: two } ).out.writes, [], 'two copies of the block: which one drew it is not known' );
} );

test( 'every motion part and located part the data names exists', () => {
	const data = JSON.parse( fs.readFileSync( new URL( '../data/part-entrances.json', import.meta.url ), 'utf8' ) );
	const groups = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups;
	const known = new Set( Object.values( groups ).flatMap( ( g ) => [ ...Object.keys( g.parts || {} ), ...Object.keys( g.viewParts || {} ) ] ) );
	for ( const [ block, holds ] of Object.entries( data ).filter( ( [ k ] ) => '_comment' !== k ) ) {
		const targets = motionDb( db ).targetsOf( block ).map( ( t ) => t.target );
		assert.deepEqual( Object.keys( holds ).filter( ( t ) => ! targets.includes( t ) ), [] );
		assert.deepEqual( Object.values( holds ).flat().map( ( p ) => p.replace( '>picture', '' ) ).filter( ( p ) => ! known.has( p ) ), [] );
	}
} );

// A frame at Page/10 holds its picture behind an `sc-if` (11), so the content read need not draw it; Page/20 is a column that rises.
const FRAME = { 'Page/10': { tag: 'div' }, 'Page/11': { tag: 'sc-if', parent: 'Page/10' }, 'Page/12': { tag: 'div', attrs: { role: 'img' }, parent: 'Page/11' }, 'Page/13': { tag: 'img', parent: 'Page/10' }, 'Page/20': { tag: 'div' } };
const zoom = ( id, tpl ) => rise( id, tpl, { element: { dc: 'Page', template_tpl_id: tpl } } );
const picture = ( records, holds = { photo: [ 'frame>picture' ] } ) => partEntrances( { homes: [ { frame: [ 'Page/10' ], column: [ 'Page/20' ] } ], holds, records, elements: FRAME } );

test( "MUST FAIL: a frame's picture brings its entrance to the picture part, where every picture the frame holds comes in the same way", () => {
	assert.deepEqual( ids( picture( [ zoom( 'K-12', 12 ), zoom( 'K-14', 13 ) ] ) ), { photo: 'K-12' } );
	assert.deepEqual( ids( picture( [ zoom( 'K-12', 12 ) ] ) ), {}, 'one picture moves and the other does not: the part is not moved' );
	assert.deepEqual( ids( picture( [ zoom( 'K-13', 20 ) ], { photo: [ 'frame>picture' ], column: [ 'column' ] } ) ), { column: 'K-13' }, 'a still picture takes none from the column beside it' );
} );

test( 'MUST FAIL: the records the parts took are named, so they are not listed as unplaced', () => {
	assert.deepEqual( write().out.used, [ { node: 'cr-ref-0', record: 'K-1' } ] );
} );

test( 'MUST FAIL: the buy box column and its photo are motion parts that can enter', () => {
	const data = JSON.parse( fs.readFileSync( new URL( '../data/part-entrances.json', import.meta.url ), 'utf8' ) );
	assert.deepEqual( data[ 'sgs/buybox' ], { 'config-col': [ 'config-col' ], 'main-photo': [ 'main-photo-frame>picture' ] } );
	assert.ok( motionDb( db ).targetsOf( 'sgs/buybox' ).some( ( t ) => 'config-col' === t.target ) );
} );

const grow = ( id, tpl, properties = [ { property: 'transform', from: null, to: 'scale(1.04)' }, { property: 'filter', from: null, to: 'brightness(1.1)' } ] ) => ( { ...zoom( id, tpl ), mechanism: 'css-transition', trigger: { type: 'hover' }, properties, duration_ms: 900 } );

test( 'MUST FAIL: a held picture that moves under the pointer gives its motion part that hover, read on the picture itself', () => {
	assert.deepEqual( picture( [ grow( 'T-1', 12 ), grow( 'T-2', 13 ) ] ).hovers.photo.properties.map( ( p ) => p.property ), [ 'transform' ], 'only what moves it' );
	assert.deepEqual( picture( [ grow( 'T-1', 12 ) ] ).hovers, {}, 'one picture moves and the other does not' );
	assert.deepEqual( picture( [ grow( 'T-1', 10 ) ] ).hovers, {}, 'a hover on the element round it moves more than the picture' );
	assert.deepEqual( picture( [ grow( 'T-1', 12, [ { property: 'filter', to: 'brightness(1.1)' } ] ), grow( 'T-2', 13, [ { property: 'filter', to: 'brightness(1.1)' } ] ) ] ).hovers, {}, 'a paint hover is not motion' );
} );

test( 'MUST FAIL: the picture hover is written on the buy box main photo, beside its entrance', () => {
	const flat = [ { name: 'sgs/buybox', attributes: {} } ];
	const out = partEntranceWrites( { entrances: [ { block: 'sgs/buybox', holds: { 'main-photo': [ 'frame>picture' ] }, homes: { frame: [ 'Page/10' ] } } ], records: [ grow( 'T-1', 12 ), grow( 'T-2', 13 ) ], template: { elements: FRAME }, rootComponent: null, rawSnapshot: {}, nodes: [ { index: 0, name: 'sgs/buybox', targets: [] } ], flat, refOf: () => 'cr-ref-0', mdb: motionDb( db ), schema: loadMotionSchema() } );
	const hover = flat[ 0 ].attributes.sgsMotion?.elements?.[ 'main-photo' ]?.hover;
	assert.equal( hover?.state?.values?.scale, 1.04, JSON.stringify( out.unmapped ) );
	assert.deepEqual( out.used, [ { node: 'cr-ref-0', record: 'T-1' } ] );
} );
