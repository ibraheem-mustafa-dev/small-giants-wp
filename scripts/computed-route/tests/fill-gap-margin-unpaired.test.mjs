// A row gap whose every write is refused as unpaired is the margin under each stacked child that has a margin setting: a timeline
// entry's 16px gap between its date and title, which the only row-gap setting found (the panel row's) may not hold there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const ALL = [ 375, 768, 1024, 1440, 1920 ];
const THREE = [ 375, 768, 1440 ];
const ENTRY = '.sgs-timeline__list > .sgs-timeline__entry:nth-of-type(1)';
const DATE = `${ ENTRY } > .sgs-timeline__date`;
const TITLE = `${ ENTRY } > .sgs-timeline__title`;
const setting = ( slot, property ) => ( { slot, slots: [ slot ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } );
const at = ( styles ) => Object.fromEntries( THREE.map( ( w ) => [ w, styles ] ) );
const box = { display: 'block', 'margin-top': '0px', 'margin-bottom': '0px', 'row-gap': 'normal' };
const cal = { block: 'sgs/timeline',
	elements: { '': at( box ), '.sgs-timeline__panel-row': at( { ...box, display: 'flex' } ), [ ENTRY ]: at( box ), [ DATE ]: at( box ), [ TITLE ]: at( box ) },
	settings: { panelRowGap: setting( '.sgs-timeline__panel-row', 'gap' ), panelRowSpacing: setting( '.sgs-timeline__panel-row', 'margin-bottom' ), dateMargin: setting( DATE, 'margin' ) } };

test( 'MUST FAIL: a refused row gap on a timeline entry is written as the margin under the date above the title', () => {
	const skeleton = [ { name: 'sgs/timeline', draftRef: 'root', attributes: {}, draftSlots: { [ ENTRY ]: { tpl: 'e' }, [ DATE ]: { tpl: 'd' }, [ TITLE ]: { tpl: 't' } } } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'sp' );
	const node = ( styles, y, h ) => ( { styles, pseudo: {}, rect: { x: 0, y, w: 300, h }, inFlow: true } );
	const read = {
		'0:': node( { display: 'block' }, 0, 56 ),
		[ `0:${ ENTRY }` ]: node( { display: 'flex', 'flex-direction': 'column', 'row-gap': '16px' }, 0, 56 ),
		[ `0:${ DATE }` ]: node( { display: 'block', 'margin-bottom': '0px' }, 0, 20 ),
		[ `0:${ TITLE }` ]: node( { display: 'block', 'margin-bottom': '0px' }, 36, 20 ),
	};
	const declared = { ...Object.fromEntries( Object.keys( read ).map( ( k ) => [ k, {} ] ) ), [ `0:${ ENTRY }` ]: { display: 'flex', 'flex-direction': 'column', 'row-gap': '16px' } };
	const by = ( v ) => Object.fromEntries( ALL.map( ( w ) => [ w, v ] ) );
	const out = fillTree( { tree, nodes, reads: { widths: by( read ), declared: by( declared ), sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, ledger: [] } );
	const written = out.writes.filter( ( w ) => 'equivalent:gap-as-margin' === w.how ).map( ( w ) => w.attr );
	assert.deepEqual( [ ...new Set( written ) ], [ 'dateMargin' ], JSON.stringify( { writes: out.writes.map( ( w ) => [ w.attr, w.how ] ), unmapped: out.unmapped.map( ( u ) => [ u.property, u.slot, u.reason?.slice( 0, 60 ) ] ) } ) );
	assert.equal( tree[ 0 ].attributes.dateMargin?.desktop?.bottom, '16px', JSON.stringify( tree[ 0 ].attributes ) );
} );

test( 'MUST FAIL: a date beside its title on a phone and above it wider still takes the gap as its margin where it is above', () => {
	const skeleton = [ { name: 'sgs/timeline', draftRef: 'root', attributes: {}, draftSlots: { [ ENTRY ]: { tpl: 'e' }, [ DATE ]: { tpl: 'd' }, [ TITLE ]: { tpl: 't' } } } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'sq' );
	const node = ( styles, x, y, h ) => ( { styles, pseudo: {}, rect: { x, y, w: 300, h }, inFlow: true } );
	const entry = ( direction ) => ( { display: 'flex', 'flex-direction': direction, 'row-gap': '16px' } );
	const readAt = ( direction, title ) => ( {
		'0:': node( { display: 'block' }, 0, 0, 56 ),
		[ `0:${ ENTRY }` ]: node( entry( direction ), 0, 0, 56 ),
		[ `0:${ DATE }` ]: node( { display: 'block', 'margin-bottom': '0px' }, 0, 0, 20 ),
		[ `0:${ TITLE }` ]: node( { display: 'block', 'margin-bottom': '0px' }, ...title, 20 ),
	} );
	const phone = readAt( 'row', [ 56, 0 ] );
	const wide = readAt( 'column', [ 0, 36 ] );
	const by = ( v ) => Object.fromEntries( ALL.map( ( w ) => [ w, 375 === w ? v( phone, 'row' ) : v( wide, 'column' ) ] ) );
	const reads = by( ( read ) => read );
	const declared = by( ( read, direction ) => ( { ...Object.fromEntries( Object.keys( read ).map( ( k ) => [ k, {} ] ) ), [ `0:${ ENTRY }` ]: entry( direction ) } ) );
	const out = fillTree( { tree, nodes, reads: { widths: reads, declared, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, ledger: [] } );
	const margin = tree[ 0 ].attributes.dateMargin;
	assert.equal( margin?.desktop?.bottom, '16px', JSON.stringify( { margin, unmapped: out.unmapped.map( ( u ) => [ u.property, u.slot, u.reason?.slice( 0, 80 ) ] ) } ) );
	assert.equal( margin?.mobile?.bottom, '0px', JSON.stringify( margin ) );
} );
