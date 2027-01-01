// R056: the opening-hours list is read row by row (rules.hoursRows.parts, lib/skeleton-hours-parts.mjs): the draft row that is the loop's
// majority look is the row part, the one row that differs (today, bold and gold) is its own part, and the block's own element is the
// usual row, never today's. A label before and a note after the times stay as text blocks beside the hours block.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, propose, nodes, rowAt, wordsOf } from './skeleton-offline-helper.mjs';
import { hoursSplitLine } from '../lib/skeleton-hours-layout.mjs';
import { hoursParts, usualCells } from '../lib/skeleton-hours-parts.mjs';

const ROW = '.sgs-business-info > .sgs-business-hours__row:nth-of-type(1)';
const TODAY = '.sgs-business-info > .sgs-business-hours__row.sgs-business-info__hours-row--today';
const indus = ( mutate = ( inv ) => inv ) => propose( mutate( fixture( 'skeleton-hours-rows', 'indus-footer-hours.inventory.json' ) ), { client: 'indus', surface: 'footer', kind: 'footer' } );
const hoursNode = ( r ) => nodes( r.skeleton ).find( ( n ) => 'sgs/business-info' === n.name && 'hours' === n.attributes?.displayType );
// Draws a row's look onto another's: the style attribute and resolved looks of the row and of each cell in it, so the two rows look alike.
const lookLike = ( inv, from, to ) => {
	const copy = ( a, b ) => Object.assign( b, { attrs: { ...b.attrs, style: a.attrs?.style }, resolved: JSON.parse( JSON.stringify( a.resolved ) ) } );
	const at = ( key ) => inv.elements.find( ( e ) => e.key === key );
	const cells = ( key ) => inv.elements.filter( ( e ) => e.parentKey === key );
	copy( at( from ), at( to ) );
	cells( from ).forEach( ( cell, i ) => copy( cell, cells( to )[ i ] ) );
	return inv;
};

test( 'R056 (B1-b): Indus footer hours: today\'s row (Root/677#0, bold gold) is its own part and a usual row is the row part and the block\'s own element', () => {
	const r = indus();
	const hours = hoursNode( r );
	assert.ok( hours, 'the hours block is in the skeleton' );
	assert.deepEqual( Object.keys( hours.draftSlots || {} ).sort(), [ ROW, TODAY ].sort(), `expected the row part and the today part, got ${ JSON.stringify( hours.draftSlots ) }` );
	assert.equal( hours.draftSlots[ TODAY ].tpl, 'Root/677#0', 'today\'s row is the today part' );
	assert.ok( [ 'Root/677#1', 'Root/677#2', 'Root/677#3' ].includes( hours.draftSlots[ ROW ].tpl ), 'a usual row is the row part' );
	assert.notEqual( hours.draftRef.tpl, 'Root/677#0', 'the block root is not read at today\'s row' );
	assert.equal( hours.draftRef.tpl, hours.draftSlots[ ROW ].tpl, 'the block root is read at the usual row' );
	assert.equal( rowAt( r, 'Root/677#0' )?.cardAt, hours.draftRef.tpl, 'the first row\'s record names the row the block reads at' );
	assert.deepEqual( r.problems, [], 'the proposal raises no problem' );
} );

test( 'R056: rows that all look alike are one row part and no today part, and the block stays on the first row', () => {
	const r = indus( ( inv ) => lookLike( inv, 'Root/677#1', 'Root/677#0' ) );
	const hours = hoursNode( r );
	assert.deepEqual( Object.keys( hours.draftSlots || {} ), [ ROW ] );
	assert.equal( hours.draftRef.tpl, 'Root/677#0' );
	assert.equal( rowAt( r, 'Root/677#0' )?.cardAt, undefined );
} );

test( 'R056: rows split evenly between two looks name no usual row: the block keeps reading the first row and says why', () => {
	const r = indus( ( inv ) => lookLike( inv, 'Root/677#1', 'Root/677#2' ) && lookLike( inv, 'Root/677#0', 'Root/677#3' ) );
	const hours = hoursNode( r );
	assert.equal( hours.draftSlots, undefined );
	assert.equal( hours.draftRootApart, undefined, 'no row part is read, so the root keeps the padding' );
	assert.equal( hours.draftRef.tpl, 'Root/677#0' );
	assert.match( rowAt( r, 'Root/677#0' ).slotNotes.join( ' ' ), /split evenly between 2 looks/ );
} );

test( 'R056: two rows that differ from the usual look are no one\'s today row: the usual row is read, no today part', () => {
	// Three rows alike, two gold-and-bold of different looks: one row is gold bold, another italic-looking (its weight 300), the rest usual.
	const r = indus( ( inv ) => {
		[ 'Root/677#2', 'Root/677#3' ].forEach( ( k ) => lookLike( inv, 'Root/677#1', k ) );
		const odd = inv.elements.filter( ( e ) => e.key === 'Root/677#3' || e.parentKey === 'Root/677#3' );
		odd.forEach( ( e ) => Object.values( e.resolved ).forEach( ( w ) => ( w[ 'font-weight' ] = '300' ) ) );
		return inv;
	} );
	const hours = hoursNode( r );
	assert.deepEqual( Object.keys( hours.draftSlots || {} ), [ ROW ] );
	assert.equal( hours.draftRef.tpl, 'Root/677#1' );
	assert.match( rowAt( r, 'Root/677#0' ).slotNotes.join( ' ' ), /2 of the 4 hours rows .* differ from the usual look/ );
} );

test( 'R056: the row part is left out, and said, when the block\'s calibrated paths do not hold it', () => {
	const rows = [ 'a', 'b', 'c' ].map( ( key ) => ( { key, resolved: {}, attrs: { style: 'font-weight: 400;' } } ) );
	const read = hoursParts( { rows, kids: () => [], cfg: { row: ROW, today: TODAY }, calKeys: [ '.sgs-business-info' ], finder: ( e ) => ( { tpl: e.key } ) } );
	assert.deepEqual( read.slots, {} );
	assert.match( read.notes[ 0 ], /not in the block's calibrated paths/ );
	assert.equal( hoursParts( { rows: rows.slice( 0, 1 ), kids: () => [], cfg: { row: ROW }, finder: ( e ) => ( { tpl: e.key } ) } ), null, 'one row is no loop' );
} );

test( 'R056 (F4-4): Eye Care contact hours: the draft\'s one Hours cell is a container holding the label, the hours block and the note, so the grid has four cells', () => {
	const r = propose( fixture( 'skeleton-hours-rows', 'eye-contact-hours.inventory.json' ), { client: 'eye', surface: 'contact' } );
	const hours = hoursNode( r );
	assert.equal( hours.attributes.hoursCondensedInline, true, 'the times stay the block\'s one line' );
	const others = wordsOf( r.skeleton );
	assert.ok( others.includes( 'Hours' ), `expected a text block carrying the label "Hours" beside the hours block, the other blocks carry ${ JSON.stringify( others ) }` );
	assert.ok( others.includes( 'Collections by arrangement' ), `expected a text block carrying the note "Collections by arrangement", the other blocks carry ${ JSON.stringify( others ) }` );
	const grid = nodes( r.skeleton ).find( ( n ) => 'Root/668#0' === n.draftRef?.tpl );
	assert.equal( grid.innerBlocks.length, 4, `the draft's grid has four cells (Phone, Email, Clinic, Hours), got ${ JSON.stringify( grid.innerBlocks.map( ( n ) => n.draftRef?.tpl ?? n.name ) ) }` );
	const cell = grid.innerBlocks[ 3 ];
	assert.equal( cell.name, 'sgs/container', 'the Hours cell is a container like the other three' );
	assert.equal( cell.draftRef.tpl, 'Root/677#0', 'it reads the draft\'s Hours cell' );
	assert.deepEqual( cell.innerBlocks.map( ( n ) => ( 'sgs/business-info' === n.name ? 'hours' : n.attributes?.text ) ), [ 'Hours', 'hours', 'Collections by arrangement' ], 'label, then the hours, then the note' );
	assert.equal( cell.innerBlocks[ 1 ], hours );
	assert.equal( hours.draftRef, undefined, 'the hours block reads nothing of its own: the cell holds its look' );
	assert.equal( rowAt( r, 'Root/678#0' )?.block, 'sgs/label', 'the label is no longer absorbed' );
	assert.deepEqual( r.problems, [] );
} );

test( 'R056 (F4-4): a line that is only days and times keeps no sibling text', () => {
	const inv = fixture( 'skeleton-hours-rows', 'eye-contact-hours.inventory.json' );
	// The same line without its label and note.
	inv.elements = inv.elements.filter( ( e ) => ! [ 'Root/678#0', 'Root/679#0' ].includes( e.key ) );
	const e = inv.elements.find( ( x ) => 'Root/677#0' === x.key );
	e.words = 'Mon–Sat 9.30–17.30';
	e.allText = 'Mon–Sat 9.30–17.30';
	e.snippet = e.snippet.replace( /^(<[^>]*>)[\s\S]*$/, '$1Mon–Sat 9.30–17.30</div>' );
	const r = propose( inv, { client: 'eye', surface: 'contact' } );
	assert.equal( hoursNode( r )?.draftRef.tpl, 'Root/677#0', 'no label or note: the hours block reads the element itself and no cell is made' );
	assert.ok( ! wordsOf( r.skeleton ).includes( 'Collections by arrangement' ) );
} );

test( 'hoursSplitLine: the words after the times are the note; a line with no leading time span is all hours', () => {
	assert.deepEqual( hoursSplitLine( 'Mon–Sat 9.30–17.30 Collections by arrangement' ), { hours: 'Mon–Sat 9.30–17.30', note: 'Collections by arrangement' } );
	assert.deepEqual( hoursSplitLine( 'Mon–Sat 9.30–17.30' ), { hours: 'Mon–Sat 9.30–17.30', note: '' } );
	assert.deepEqual( hoursSplitLine( 'Monday to Friday: 9am - 5pm, 6pm – 8pm Closed bank holidays' ), { hours: 'Monday to Friday: 9am - 5pm, 6pm – 8pm', note: 'Closed bank holidays' } );
	assert.deepEqual( hoursSplitLine( 'Closed Sundays' ), { hours: 'Closed Sundays', note: '' } );
} );

test( 'R056 (IN-023): rows that each draw the same line under them are the block\'s row separator, and the usual row\'s padding is left to the row part', () => {
	const r = indus();
	const hours = hoursNode( r );
	assert.deepEqual( hours.attributes.separators, { row: { style: 'solid', width: { desktop: '1px' }, colour: '#FFFFFF14' } }, `expected the rows' line as separators.row, got ${ JSON.stringify( hours.attributes.separators ) }` );
	assert.deepEqual( hours.draftRootApart, [ 'padding' ], 'the root leaves the rows\' padding to the row part' );
	assert.deepEqual( r.problems, [] );
} );

test( 'R056 (IN-023): no separator is written when a row draws no line, the rows\' lines differ, or one tier\'s line differs in colour', () => {
	const rowsOf = ( inv ) => inv.elements.filter( ( e ) => /^Root\/677#\d$/.test( e.key ) );
	const set = ( inv, key, patch, widths = [ '375', '768', '1440' ] ) => widths.forEach( ( w ) => Object.assign( inv.elements.find( ( e ) => e.key === key ).resolved[ w ], patch ) );
	assert.ok( hoursNode( indus() ).attributes.separators, 'the control draws the line' );
	const none = hoursNode( indus( ( inv ) => ( set( inv, 'Root/677#2', { 'border-bottom-width': '0px' } ), inv ) ) );
	assert.equal( none.attributes.separators, undefined, 'a row with no line' );
	const differ = hoursNode( indus( ( inv ) => ( set( inv, 'Root/677#2', { 'border-bottom-color': 'rgb(255, 0, 0)' } ), inv ) ) );
	assert.equal( differ.attributes.separators, undefined, 'a row with another colour' );
	const tier = hoursNode( indus( ( inv ) => ( rowsOf( inv ).forEach( ( e ) => Object.assign( e.resolved[ '375' ], { 'border-bottom-color': 'rgb(255, 0, 0)' } ) ), inv ) ) );
	assert.equal( tier.attributes.separators, undefined, 'a tier with another colour' );
	const allNone = hoursNode( indus( ( inv ) => ( rowsOf( inv ).forEach( ( e ) => Object.values( e.resolved ).forEach( ( r ) => Object.assign( r, { 'border-bottom-width': '0px' } ) ) ), inv ) ) );
	assert.equal( allNone.attributes.separators, undefined, 'no row draws a line' );
	const clear = hoursNode( indus( ( inv ) => ( rowsOf( inv ).forEach( ( e ) => Object.values( e.resolved ).forEach( ( r ) => Object.assign( r, { 'border-bottom-color': 'rgba(255, 255, 255, 0)' } ) ) ), inv ) ) );
	assert.equal( clear.attributes.separators, undefined, 'a transparent line' );
	const tablet = hoursNode( indus( ( inv ) => ( rowsOf( inv ).forEach( ( e ) => Object.assign( e.resolved[ '768' ], { 'border-bottom-width': '3px' } ) ), inv ) ) );
	assert.deepEqual( tablet.attributes.separators.row.width, { desktop: '1px', tablet: '3px', mobile: '1px' }, 'a tier that differs in width writes that tier, and the next tier that differs from it' );
	const wide = hoursNode( indus( ( inv ) => ( rowsOf( inv ).forEach( ( e ) => Object.assign( e.resolved[ '375' ], { 'border-bottom-width': '2px' } ) ), inv ) ) );
	assert.deepEqual( wide.attributes.separators.row.width, { desktop: '1px', mobile: '2px' }, 'a tier that differs in width writes that tier' );
} );

test( 'R056 (IN-023): the one-line hours element has no rows, so no row separator and no root apart', () => {
	const inv = fixture( 'skeleton-hours-rows', 'eye-contact-hours.inventory.json' );
	const r = propose( inv, { client: 'eye', surface: 'contact' } );
	const hours = hoursNode( r );
	assert.equal( hours.attributes.separators, undefined );
	assert.equal( hours.draftRootApart, undefined );
} );

test( 'MUST FAIL: a slot that names a cell of today\'s row reads the same cell of a usual row, whichever row today is', () => {
	const cell = ( key ) => ( { key } );
	const slots = { 'row:nth-of-type(1) > day': { tpl: 'd0' }, 'row:nth-of-type(2) > day': { tpl: 'd1' }, 'row:nth-of-type(2) > time': { tpl: 't1' }, today: { tpl: 'r1' } };
	const got = usualCells( { slots, cells: [ [ cell( 'd1' ), cell( 't1' ) ], [ cell( 'd0' ), cell( 't0' ) ] ], finder: ( e ) => ( { tpl: e.key } ) } );
	assert.deepEqual( got, { 'row:nth-of-type(2) > day': { tpl: 'd0' }, 'row:nth-of-type(2) > time': { tpl: 't0' } } );
	assert.deepEqual( usualCells( { cells: [ [ cell( 'd1' ) ], [ cell( 'd0' ) ] ], finder: ( e ) => e } ), {} );
} );
