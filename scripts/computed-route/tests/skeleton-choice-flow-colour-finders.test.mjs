// Every colour setting the choice flow's stylesheet prints is read from a draft element: it has a row in
// rules.choiceFlow.slots.flow (data/skeleton-decisions.json), or a stated reason below why it needs none. A setting added
// without either is never read by Fill (Spec 48 FR-48-6).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { flowPieces } from '../lib/skeleton-choice-flow-refs.mjs';

const read = ( p ) => fs.readFileSync( new URL( p, import.meta.url ), 'utf8' );
const FLOW = JSON.parse( read( '../data/skeleton-decisions.json' ) ).rules.choiceFlow.slots.flow;
const NO_ROW = {
	stepperColour: 'the numbered-steps look: no piece of the model is a step circle and no draft draws one',
	stepperActiveColour: 'the numbered-steps look',
	stepperCircleBackground: 'the numbered-steps look',
	stepperActiveCircleBackground: 'the numbered-steps look',
	stepperConnectorColour: 'the numbered-steps look',
	continueHintColour: 'no draft draws a hint beside Continue',
	progressBadgeColour: 'no draft draws a badge on the progress bar',
	summaryNoPhotoColour: 'drawn only for a product with no photograph, which no read of a draft shows',
	infoToggleBorderColour: 'the help toggle, read through the `help` row (one element, one finder)',
	infoToggleBg: 'the help toggle, read through the `help` row',
};

test( 'every colour setting of the flow has a finder row or a stated reason', () => {
	const printed = [ ...new Set( [ ...read( '../../../plugins/sgs-blocks/includes/choice-flow-colour.php' ).matchAll( /'base'\s*=>\s*'(\w+)'/g ) ].map( ( m ) => m[ 1 ] ) ) ];
	assert.ok( printed.length > 10 );
	const rows = new Set( Object.values( FLOW ) );
	assert.deepEqual( printed.filter( ( a ) => ! rows.has( a ) && ! NO_ROW[ a ] ), [] );
	assert.ok( rows.has( 'skipColourText' ) );
} );

// A summary panel as the reading context sees it: box > row (label, price), row (label, no price); a total below; a note
// whose second line is a box inside its worded element.
test( 'the flow pieces name the priced row, the unpriced row, the total word, the note second line and Skip', () => {
	const parents = { aside: 'root', panel: 'aside', box: 'panel', loop: 'box', r1: 'loop', k1: 'r1', v1: 'r1', r2: 'loop', k2: 'r2', v2: 'r2', sum: 'panel', word: 'sum', total: 'sum', note: 'aside', first: 'note', sub: 'first' };
	const words = { k1: 'Frame', v1: '£10', k2: 'Extra', v2: 'not chosen', word: 'Total', total: '£10', first: 'Unsure?', sub: 'Ask us' };
	const keys = Object.keys( parents );
	const desc = ( k ) => keys.filter( ( x ) => { for ( let p = parents[ x ]; p; p = parents[ p ] ) { if ( p === k ) { return true; } } return false; } );
	const x = {
		t: { desc: ( k ) => ( 'root' === k ? keys : desc( k ) ), parent: ( k ) => parents[ k ], num: ( k ) => keys.indexOf( k ) },
		rec: ( k ) => ( { words: words[ k ] ?? '', realTag: 'loop' === k ? 'sc-for' : 'div' } ),
		real: ( k ) => 'loop' !== k,
		literal: ( k ) => words[ k ] ?? '',
		price: ( v ) => /£\d/.test( v ),
		textHoles: () => [],
		rootKey: 'root',
	};
	const p = flowPieces( x, { pieces: { skip: 'skipButton' }, aside: 'aside', note: 'note', lines: 'loop' } );
	assert.deepEqual( [ p.lines, p.line, p.mutedLine, p.totalLabel, p.noteSub, p.skip ], [ 'box', 'r1', 'r2', 'word', 'sub', 'skipButton' ] );
} );

test( 'a loop that prints one row template names the unpriced copy as the muted line', () => {
	const parents = { aside: 'root', box: 'aside', loop: 'box', row: 'loop', value: 'row' };
	const keys = Object.keys( parents );
	const desc = ( k ) => keys.filter( ( x ) => { for ( let p = parents[ x ]; p; p = parents[ p ] ) { if ( p === k ) { return true; } } return false; } );
	const x = {
		t: { desc: ( k ) => ( 'root' === k ? keys : desc( k ) ), parent: ( k ) => parents[ k ], num: ( k ) => keys.indexOf( k ) },
		rec: ( k ) => ( { words: '', realTag: 'loop' === k ? 'sc-for' : 'div' } ),
		real: ( k ) => 'loop' !== k,
		literal: () => '',
		price: ( v ) => /£\d/.test( v ),
		textHoles: ( list ) => ( list.includes( 'value' ) ? [ { k: 'value', vals: { v: [ '£10', 'not chosen' ], loop: true } } ] : [] ),
		rootKey: 'root',
	};
	const p = flowPieces( x, { aside: 'aside', lines: 'loop' } );
	assert.deepEqual( [ p.line, p.mutedLine ], [ 'row', 'row~1' ] );
} );
