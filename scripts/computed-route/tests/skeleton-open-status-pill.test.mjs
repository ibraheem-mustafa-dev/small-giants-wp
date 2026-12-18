// rules.openStatus.pillPart (Spec 48 FR-48-6): the draft's open-now pill span is the open-status display's own pill part, so the block's node
// reads that span at the pill part's calibrated slot (`.sgs-business-info > .sgs-open-status__pill`) and nothing at its root. Before the rule the
// span was the node's root: its padding (5px 12px), radius (999px) and tint were written on the block root, and the block drew its own pill
// inside it, so the clone showed two pills (IN-019). The look the proposal reads is the Indus look of sgs/business-info built with the
// open-status fixture variant (tests/fixtures/skeleton-open-status-pill/business-info.keys.json: `withPill`; `withoutPill` is the look before
// the variant). Reached: the Indus footer's hours card (the one clone whose draft computes an open or closed line from the clock; the Mama's and
// Eye Care proposals hold no openStatus row). Tests marked MUST FAIL fail on the skeleton writer before the rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const INDUS = { client: 'indus-foods', component: 'Indus Foods Website v2' };
const db = openDb();
const KEYS = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'skeleton-open-status-pill', 'business-info.keys.json' ), 'utf8' ) );
const PILL_SLOT = '.sgs-business-info > .sgs-open-status__pill';

const hashOf = ( file ) => crypto.createHash( 'sha256' ).update( fs.readFileSync( file ) ).digest( 'hex' );
const sourcesOf = ( { client, component } ) => ( { files: { [ `${ component }.dc.html` ]: hashOf( path.join( REPO, 'sites', client, 'handoff', `${ component }.dc.html` ) ) } } );
const box = ( n ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { x: 0, y: n * 20, w: 120, h: 20 } ] ) );

// el( n, parent n, tag, words, { display, hole (the element's text hole), allText } ): the inventory's shape and the fact-record entry.
function slice( who, list ) {
	const key = ( n ) => `${ who.component }/${ n }`;
	const chain = ( n ) => {
		const out = [];
		for ( let p = list.find( ( x ) => x[ 0 ] === n )?.[ 1 ]; p; p = list.find( ( x ) => x[ 0 ] === p )?.[ 1 ] ) {
			out.push( key( p ) );
		}
		return out;
	};
	const elements = list.map( ( [ n, p, tag, words, o = {} ] ) => ( { key: `${ key( n ) }#0`, parentKey: p ? `${ key( p ) }#0` : null, depth: chain( n ).length, tag, template: who.component, tpl: n, attrs: {}, words, allText: o.allText ?? words, membership: [], srcTag: tag, srcOwnText: words,
		snippet: `<${ tag } data-dc-tpl="${ n }">${ words }</${ tag }>`, visible: { 375: true, 768: true, 1440: true }, box: box( n ), display: o.display || 'block', flexDirection: 'row', screenshots: {} } ) );
	const record = Object.fromEntries( list.map( ( [ n, p, tag, words, o = {} ] ) => [ key( n ), { template: { key: key( n ), component: who.component, n: String( n ), tag, realTag: tag, attrs: {}, style: { static: [ ...( o.display ? [ [ 'display', o.display ] ] : [] ), ...( o.style || [] ) ], holes: [] }, pseudo: {},
		holes: o.hole ? [ { id: 'text#0', where: 'text', expr: o.hole, path: o.hole, whole: false } ] : [], parent: chain( n )[ 0 ] ?? null, realParent: chain( n )[ 0 ] ?? null, parentChain: chain( n ), membership: { scIf: [], scFor: [], dcImport: [] }, own: {}, inHelmet: false, inFor: false, ref: null, hooks: {}, events: [],
		words: o.hole ? `{{ ${ o.hole } }}` : words, srcLine: n }, logic: { holes: {} }, surfaces: [] } ] ) );
	return { inventory: { checks: {}, source: 'fixture', root: list[ 0 ][ 2 ], generated: 'fixture', elements }, record };
}
const DOT = `${ '.sgs-business-info > .sgs-open-status__pill' } > .sgs-open-status__dot`;
// The dot part's settings as the setting record gives them (what Fill writes at the dot's slot).
const DOT_SETTINGS = Object.fromEntries( [ [ 'dotColour', 'background-color' ], [ 'dotSize', 'width' ], [ 'dotRadius', 'border-radius' ] ].map( ( [ name, property ] ) => [ name, { slot: DOT, slots: [ DOT ], property } ] ) );
const PILL = '.sgs-business-info > .sgs-open-status__pill';
const DOT_ELEMENTS = { '': { 1440: { _tag: 'div', _position: 'static', width: '300px' } }, [ PILL ]: { 1440: { _tag: 'span', _position: 'static', width: '90px', 'background-color': 'rgba(46, 125, 50, 0.1)' } }, [ DOT ]: { 1440: { _tag: 'span', _position: 'static', width: '8px', height: '8px', 'border-top-left-radius': '50%', 'background-color': 'rgb(46, 125, 50)' } } };
function propose( list, keys = KEYS.withPill, extra = {} ) {
	const { inventory, record } = slice( INDUS, list );
	const f = loadFacts( { db, client: 'indus-foods', repo: REPO } );
	return proposeSkeleton( { inventory, facts: f, surface: 'fixture', surfaceKind: 'footer', surfaceName: 'Footer', db, calKeys: () => keys, ...extra, factRecord: { schema: '1', client: INDUS.client, elements: record, surfaces: {}, sources: sourcesOf( INDUS ) } } );
}
const flat = ( nodes ) => nodes.flatMap( ( n ) => [ n, ...flat( n.innerBlocks || [] ) ] );
const nodeOf = ( r, n ) => flat( r.skeleton ).find( ( x ) => x.name === 'sgs/business-info' && ( x.draftRef?.tpl ?? Object.values( x.draftSlots || {} )[ 0 ]?.tpl ) === `${ INDUS.component }/${ n }#0` );
const rowOf = ( r, n ) => r.proposal.rows.find( ( x ) => x.key === `${ INDUS.component }/${ n }#0` );

// Indus's footer hours card: the pill in the card's header (673, with its dot 674) and the line under the table (690).
const CARD = ( pill = 'Open now', line = 'Closes at 5pm today' ) => [
	[ 670, null, 'div', '', { allText: `Opening hours ${ pill } ${ line }` } ],
	[ 671, 670, 'div', '', { display: 'flex', allText: `Opening hours ${ pill }` } ],
	[ 672, 671, 'span', 'Opening hours' ],
	[ 673, 671, 'span', pill, { display: 'inline-flex', hole: 'hoursNow.label' } ],
	[ 674, 673, 'span', '', { style: [ [ 'width', '8px' ], [ 'height', '8px' ], [ 'border-radius', '50%' ], [ 'background-color', '#2e7d32' ] ] } ],
	[ 675, 670, 'div', '', { allText: 'Monday 9:30am' } ],
	[ 676, 675, 'span', 'Monday' ],
	[ 677, 675, 'span', '9:30am' ],
	[ 690, 670, 'span', line, { hole: 'hoursNow.sub' } ],
];

test( 'MUST FAIL: the pill span is read at the pill part\'s slot only; the block root has no draft element', () => {
	const r = propose( CARD() );
	const node = nodeOf( r, 673 );
	assert.ok( node, 'the pill span is the open-status block\'s node' );
	assert.deepEqual( node.draftSlots, { [ PILL_SLOT ]: { tpl: `${ INDUS.component }/673#0` } } );
	assert.equal( node.draftRef, undefined, 'the root reads no element: the pill span\'s padding, radius and tint are not written on it' );
	assert.equal( node.draftSlotsOnly, true );
	assert.deepEqual( rowOf( r, 673 ).attributes, { displayType: 'open-status', openStatusShowLine: false } );
	assert.equal( rowOf( r, 674 ).action, 'absorbed', 'the dot is still the block\'s' );
} );

test( 'MUST FAIL: the dot the pill holds is read at the pill part\'s dot slot (the pill span is a slots-only node, and the dot is painted inside it)', () => {
	const r = propose( CARD(), KEYS.withPill, { calSettings: ( b ) => ( 'sgs/business-info' === b ? DOT_SETTINGS : {} ), calParts: ( b ) => ( 'sgs/business-info' === b ? { elements: DOT_ELEMENTS, parts: {}, settings: DOT_SETTINGS, text: {} } : null ) } );
	const node = nodeOf( r, 673 );
	assert.deepEqual( node.draftSlots[ `${ PILL_SLOT } > .sgs-open-status__dot` ], { tpl: `${ INDUS.component }/674#0` }, 'the dot\'s radius, width and colour are written at the dot part' );
	assert.ok( ! r.proposal.problems.some( ( p ) => p.includes( 'host-unread' ) ), 'no painted element is left unread by the open-status block' );
} );

test( 'MUST FAIL: the same holds when the pill and its line are one display (no table between them)', () => {
	const list = [ ...CARD().slice( 0, 5 ), [ 680, 670, 'span', 'Closes at 5pm today', { hole: 'hoursNow.sub' } ] ];
	const r = propose( list );
	const node = nodeOf( r, 673 );
	assert.deepEqual( Object.keys( node.draftSlots ), [ PILL_SLOT ] );
	assert.equal( node.draftRef, undefined );
	assert.equal( rowOf( r, 680 ).into, rowOf( r, 673 ).key, 'the line stays part of the pill\'s display' );
} );

test( 'control: the line the table sets apart (the pill is not printed) keeps its element as the block root', () => {
	const r = propose( CARD() );
	const line = flat( r.skeleton ).find( ( x ) => x.draftRef?.tpl === `${ INDUS.component }/690#0` );
	assert.equal( line?.name, 'sgs/business-info' );
	assert.deepEqual( rowOf( r, 690 ).attributes, { displayType: 'open-status', openStatusShowPill: false } );
	assert.equal( line.draftSlotsOnly, undefined );
	assert.equal( line.draftSlots?.[ PILL_SLOT ], undefined, 'no pill is drawn, so no pill part is read' );
} );

test( 'control: a look that draws no pill part (before the open-status fixture variant) keeps the span as the root', () => {
	const r = propose( CARD(), KEYS.withoutPill );
	const node = nodeOf( r, 673 );
	assert.equal( node.draftRef?.tpl, `${ INDUS.component }/673#0` );
	assert.equal( node.draftSlotsOnly, undefined );
	assert.equal( node.draftSlots?.[ PILL_SLOT ], undefined );
} );

test( 'control: a look that draws the pill\'s dot and label but no pill part gives up no root (the dot\'s path is not the pill\'s)', () => {
	const r = propose( CARD(), KEYS.withPill.filter( ( k ) => ! k.endsWith( '.sgs-open-status__pill' ) ) );
	const node = nodeOf( r, 673 );
	assert.equal( node.draftRef?.tpl, `${ INDUS.component }/673#0` );
	assert.equal( node.draftSlotsOnly, undefined );
	assert.deepEqual( Object.keys( node.draftSlots || {} ).filter( ( k ) => k.includes( 'open-status' ) ), [] );
} );

test( 'control: the rule switched off by its decisions entry, or a static line in open-status words, makes no pill part', () => {
	const { inventory, record } = slice( INDUS, CARD() );
	const f = loadFacts( { db, client: 'indus-foods', repo: REPO } );
	f.decisions = structuredClone( f.decisions );
	delete f.decisions.rules.openStatus.pillPart;
	const off = proposeSkeleton( { inventory, facts: f, surface: 'fixture', surfaceKind: 'footer', surfaceName: 'Footer', db, calKeys: () => KEYS.withPill, factRecord: { schema: '1', client: INDUS.client, elements: record, surfaces: {}, sources: sourcesOf( INDUS ) } } );
	assert.equal( nodeOf( off, 673 ).draftRef?.tpl, `${ INDUS.component }/673#0` );
	const staticList = CARD( 'Open now', 'Open daily' ).map( ( x ) => ( x[ 4 ]?.hole ? [ x[ 0 ], x[ 1 ], x[ 2 ], x[ 3 ], { ...x[ 4 ], hole: '' } ] : x ) );
	const plain = propose( staticList );
	assert.ok( ! flat( plain.skeleton ).some( ( x ) => x.draftSlots?.[ PILL_SLOT ] ), 'words alone decide nothing: no open-status display, no pill part' );
} );
