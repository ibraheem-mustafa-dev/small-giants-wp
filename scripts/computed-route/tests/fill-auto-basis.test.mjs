// A flex item in a row with an `auto` basis is the width its code declares: a pinned row's card declaring
// `width: min(900px, 72vw)` is a basis of 72vw and a maximum width of 900px, never the word `auto`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { autoBasisRead, basisOfWidth } from '../lib/fill-auto-basis.mjs';

const db = openDb();
const ALL = [ 375, 768, 1024, 1440, 1920 ];
const THREE = [ 375, 768, 1440 ];
const LIST = '.sgs-timeline__list';
const ENTRY = `${ LIST } > .sgs-timeline__entry:nth-of-type(1)`;
const at = ( styles ) => Object.fromEntries( THREE.map( ( w ) => [ w, styles ] ) );
const box = { display: 'block', 'margin-top': '0px', 'margin-bottom': '0px', 'flex-basis': 'auto', 'max-width': 'none' };
const setting = ( property ) => ( { slot: ENTRY, slots: [ ENTRY ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } );
const cal = { block: 'sgs/timeline', elements: { '': at( box ), [ LIST ]: at( { ...box, display: 'flex' } ), [ ENTRY ]: at( box ) }, settings: { cardWidth: setting( 'flex-basis' ), cardMaxWidth: setting( 'max-width' ) } };

test( 'MUST FAIL: the card\'s declared width is written, as a share and a maximum, never auto', () => {
	const skeleton = [ { name: 'sgs/timeline', draftRef: 'root', attributes: {}, draftSlots: { [ LIST ]: { tpl: 'l' }, [ ENTRY ]: { tpl: 'e' } } } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'sp' );
	const node = ( styles, w ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w, h: 400 }, inFlow: true } );
	const read = { '0:': node( { display: 'block' }, 1440 ), [ `0:${ LIST }` ]: node( { display: 'flex', 'flex-direction': 'row' }, 1440 ),
		[ `0:${ ENTRY }` ]: node( { display: 'block', 'flex-basis': 'auto', 'max-width': 'none', width: '900px' }, 900 ) };
	const declared = { ...Object.fromEntries( Object.keys( read ).map( ( k ) => [ k, {} ] ) ), [ `0:${ ENTRY }` ]: { width: 'min(900px, 72vw)', 'flex-basis': 'auto' } };
	const by = ( v ) => Object.fromEntries( ALL.map( ( w ) => [ w, v ] ) );
	const out = fillTree( { tree, nodes, reads: { widths: by( read ), declared: by( declared ), sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, ledger: [] } );
	const why = JSON.stringify( { attrs: tree[ 0 ].attributes, unmapped: out.unmapped.map( ( u ) => [ u.property, u.value, u.reason?.slice( 0, 80 ) ] ) } );
	// The basis goes on to the width ladder (a value per device) as the share, never as `auto`.
	const rows = [ ...out.writes.filter( ( w ) => 'flex-basis' === w.prop ).map( ( w ) => w.after?.desktop ), ...out.unmapped.filter( ( u ) => 'flex-basis' === u.property ).map( ( u ) => u.value ) ];
	assert.deepEqual( rows, [ '72vw' ], why );
	assert.equal( tree[ 0 ].attributes.cardMaxWidth?.desktop, '900px', why );
} );

test( 'a plain declared width stands for auto; a column, a stated basis and a width nothing declares stay', () => {
	assert.deepEqual( basisOfWidth( '340px' ), { basis: '340px', max: null } );
	assert.deepEqual( basisOfWidth( 'min(78vw, 40rem)' ), { basis: '78vw', max: '40rem' } );
	assert.deepEqual( basisOfWidth( 'max(300px, 50vw)' ), { basis: 'max(300px, 50vw)', max: null } );
	const target = { id: 'c', slot: ENTRY };
	const rec = { targets: [ { id: 'p', slot: LIST }, target ] };
	const run = ( { direction = 'row', basis = 'auto', width = '340px' } ) => autoBasisRead( { reads: { widths: { 1440: { p: { styles: { display: 'flex', 'flex-direction': direction } } } } }, cal, rec, target, snaps: { 1440: { styles: { 'flex-basis': basis, 'max-width': 'none' } } }, declared: { 1440: { c: width ? { width } : {} } } } );
	assert.equal( run( {} ).snaps[ 1440 ].styles[ 'flex-basis' ], '340px' );
	assert.equal( run( { direction: 'column' } ), null );
	assert.equal( run( { basis: '56%' } ), null );
	assert.equal( run( { width: '' } ), null );
	assert.equal( run( { width: 'auto' } ), null );
} );
