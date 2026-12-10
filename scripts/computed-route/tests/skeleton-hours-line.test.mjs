// Spec 48 FR-48-6 (rules.hoursRows) and lib/skeleton-hours-layout.mjs::hoursLineLayout: a draft that prints the whole week as
// one line of text ("Mon–Sat 9.30–17.30"), in a cell beside its "Hours" label or on a line of its own, is the business-info
// block's condensed layout on one line (`hoursCondensedInline`); before this the block drew one row per day (EC-152). A day
// with its own row, or a line with no day range, keeps the rows layout. Fixture slices in the inventory's shape; the pure
// function is tested without a site. Mutation list: tests/skeleton-hours-line.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { hoursLineLayout } from '../lib/skeleton-hours-layout.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const E = ( tag, o = {}, kids = [] ) => ( { tag, o, kids } );
function inventory( root ) {
	const elements = [];
	let n = 0;
	const walk = ( node, parentKey, depth ) => {
		const key = `Root/${ ++n }#0`;
		const words = node.o.words || '';
		const el = { key, parentKey, depth, tag: node.tag, template: 'Root', tpl: n, attrs: {}, words, allText: words, membership: [], srcTag: node.tag, srcOwnText: words,
			snippet: `<${ node.tag } data-dc-tpl="${ n }">${ words }</${ node.tag }>`,
			box: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { x: 0, y: n * 20, w: 100, h: 20 } ] ) ),
			visible: { 375: true, 768: true, 1440: true }, display: 'block', flexDirection: 'row', screenshots: {} };
		elements.push( el );
		el.allText = [ words, ...node.kids.map( ( k ) => walk( k, key, depth + 1 ) ) ].filter( Boolean ).join( ' ' );
		return el.allText;
	};
	walk( root, null, 0 );
	return { checks: {}, source: 'fixture', root: root.tag, generated: 'fixture', elements };
}
const run = ( root ) => proposeSkeleton( { inventory: inventory( root ), facts: loadFacts( { db, client: 'fixture-client', repo: REPO } ), surface: 'fixture', surfaceKind: 'page', surfaceName: 'Fixture', built: null, motion: new Set(), db } );
const hours = ( r ) => r.proposal.rows.find( ( x ) => 'hours' === x.attributes?.displayType )?.attributes;
// Eye Care's contact cell: an "Hours" label, the range line as the cell's own text, a line break.
const cell = ( line ) => E( 'main', {}, [ E( 'div', { words: line }, [ E( 'div', { words: 'Hours' } ), E( 'br' ) ] ) ] );
// The footer's line: a span holding the range line, among other contact details; and a wrapper holding only that span.
const footer = ( line ) => E( 'footer', {}, [ E( 'div', {}, [ E( 'span', { words: 'Birmingham' } ), E( 'span', { words: 'B8 2HQ' } ), E( 'span', { words: line } ), E( 'span', { words: 'info@example.org' } ) ] ) ] );
const wrapped = ( line ) => E( 'footer', {}, [ E( 'div', {}, [ E( 'span', { words: line } ) ] ) ] );
// A table row of a day cell and a time cell.
const table = ( rows ) => E( 'main', {}, rows.map( ( [ day, time ] ) => E( 'div', {}, [ E( 'span', { words: day } ), E( 'span', { words: time } ) ] ) ) );

test( 'MUST FAIL: the week printed as one range line is the condensed layout on one line, in a labelled cell and on its own', () => {
	assert.deepEqual( hours( run( cell( 'Mon–Sat 9.30–17.30' ) ) ), { displayType: 'hours', hoursLayout: 'condensed', hoursCondensedInline: true, hoursDayNames: 'short' } );
	assert.deepEqual( hours( run( footer( 'Mon–Sat 9.30–17.30' ) ) ), { displayType: 'hours', hoursLayout: 'condensed', hoursCondensedInline: true, hoursDayNames: 'short' } );
	assert.equal( hours( run( wrapped( 'Mon–Sat 9.30–17.30' ) ) ).hoursCondensedInline, true, 'a wrapper holding only the line' );
	assert.equal( hoursLineLayout( 'Monday to Friday: 9am – 5pm' ).hoursDayNames, 'long', 'whole day names are long' );
	assert.equal( hoursLineLayout( 'Mon-Fri 9-5' ).hoursLayout, 'condensed', 'a hyphen is a range too' );
} );

test( 'negative controls: a single day, a list of days and a line with no clock time keep the rows layout', () => {
	assert.equal( hours( run( cell( 'Mon 9.30–17.30' ) ) ).hoursLayout, 'rows', 'one day' );
	assert.equal( hours( run( cell( 'Mon, Sat 9.30–17.30' ) ) ).hoursLayout, 'rows', 'a list of days is no range' );
	assert.equal( hours( run( table( [ [ 'Mon – Fri', '9am – 5pm' ], [ 'Sat', '10am – 2pm' ] ] ) ) ).hoursCondensedInline, undefined, 'a day cell and a time cell is a table, stacked' );
	assert.equal( hours( run( table( [ [ 'Mon – Fri', '9am – 5pm' ] ] ) ) ).hoursLayout, 'condensed' );
	assert.deepEqual( hoursLineLayout( 'Mon–Sat by appointment' ), {}, 'no clock time after the range' );
	assert.deepEqual( hoursLineLayout( 'Open Monday' ), {} );
	assert.deepEqual( hoursLineLayout( null ), {} );
} );
