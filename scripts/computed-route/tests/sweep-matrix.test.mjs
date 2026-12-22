// The group sweep's coverage matrix (lib/sweep-matrix.mjs): every cell is read, marked not applicable with a reason, or reported missing, and
// a missing cell fails the check. The MUST FAIL cases plant a gap and assert it is reported; the negative controls plant none and assert silence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sweepWidths, missingFamilies, rowStates, stateCells, vocabularyRows, flipCells, motionCells, propertyCells, statusEvidence, conditionShown, surfacesWithoutLedger, staleBuild, missingCells, axisCounts, matrixMarkdown, BASE_WIDTHS, copyLevel } from '../lib/sweep-matrix.mjs';

const pw = ( o = {} ) => ( { targets: 10, draftShown: 8, liveShown: 8, hover: { items: 3, draftReached: 2, liveReached: 2 }, focus: { items: 0, draftReached: 0, liveReached: 0 }, active: { items: 0, draftReached: 0, liveReached: 0 }, missed: [], expander: null, signature: { draft: [], live: [] }, ...o } );
const ledger = ( o = {} ) => ( {
	reads: [ { state: 'rest', widths: [ 375, 1440 ], closed: [ { width: 768, reason: 'a surface of the desktop tier only' } ], perWidth: { 375: pw(), 1440: pw( { focus: { items: 2, draftReached: 1, liveReached: 1 } } ) } } ],
	rows: [ { state: 'rest', widths: [ 375 ], key: 'color' }, { state: 'rest hover', widths: [ 1440 ], key: 'color' } ],
	options: { hover: true, focusActive: true }, paired: [], unpaired: [], motion: {}, ...o,
} );

test( 'the sweep widths are the fixed five and one pixel either side of each flip', () => {
	assert.deepEqual( sweepWidths( [] ), BASE_WIDTHS );
	assert.deepEqual( sweepWidths( [ { flip: 1060 } ] ), [ 375, 768, 1024, 1059, 1060, 1440, 1920 ] );
	assert.deepEqual( sweepWidths( [ { flip: 336, range: [ 320, 336 ] } ], [ 375 ] ), [ 320, 336, 375 ], 'a value step the sweep only bracketed is read at both edges of its interval' );
	assert.deepEqual( sweepWidths( [ { flip: 768 } ] ), [ 375, 767, 768, 1024, 1440, 1920 ], 'a flip on a base width is not read twice' );
} );

test( 'a vocabulary family the DB states table does not name is reported', () => {
	assert.deepEqual( missingFamilies( [ { state: 'hover' } ], [ 'hover', 'open' ] ), [ 'open' ] );
	assert.deepEqual( missingFamilies( [ { state: 'hover' }, { state: 'open' } ], [ 'hover', 'open' ] ), [] );
} );

test( 'a row\'s surface state and element state are told apart', () => {
	assert.deepEqual( rowStates( { state: 'hover' }, [ 'rest', 'open' ], 'rest' ), { surfaceState: 'rest', element: 'hover' } );
	assert.deepEqual( rowStates( { state: 'open hover' }, [ 'rest', 'open' ], 'rest' ), { surfaceState: 'open', element: 'hover' } );
	assert.deepEqual( rowStates( { state: 'open' }, [ 'rest', 'open' ], 'rest' ), { surfaceState: 'open', element: null } );
} );

test( 'state cells: read, element states read or not applicable, closed widths not applicable with the ledger reason', () => {
	const cells = stateCells( 'header', ledger(), [ 375, 768, 1440 ] );
	const get = ( axis, key, w ) => cells.find( ( c ) => c.axis === axis && c.key === key && c.width === w );
	assert.equal( get( 'state', 'rest', 375 ).status, 'read' );
	assert.equal( get( 'state', 'rest', 375 ).diffs, 1 );
	assert.equal( get( 'state', 'rest', 768 ).status, 'not-applicable' );
	assert.match( get( 'state', 'rest', 768 ).reason, /desktop tier/ );
	assert.equal( get( 'element-state', 'rest hover', 1440 ).status, 'read' );
	assert.equal( get( 'element-state', 'rest hover', 1440 ).diffs, 1, 'the hover difference row of width 1440 is counted' );
	assert.equal( get( 'element-state', 'rest focus', 1440 ).status, 'read' );
	assert.equal( get( 'element-state', 'rest focus', 375 ).status, 'not-applicable' );
	assert.match( get( 'element-state', 'rest focus', 375 ).reason, /no element of the surface has a focus look/ );
	const low = ledger();
	low.reads[ 0 ].perWidth[ 375 ] = pw( { hover: { items: 0, draftReached: 0, liveReached: 0 } } );
	assert.match( stateCells( 'header', low, [ 375 ] ).find( ( c ) => 'rest hover' === c.key ).reason, /pointer hovers from the desktop tier/ );
	assert.deepEqual( missingCells( cells ), [] );
} );

test( 'MUST FAIL: a width the ledger did not run, an unrequested read and an unread nested expander are missing cells', () => {
	const none = stateCells( 'header', ledger(), [ 375, 1920 ] );
	assert.equal( none.find( ( c ) => c.axis === 'state' && c.width === 1920 ).status, 'missing' );
	const noFocus = stateCells( 'header', ledger( { options: { hover: false, focusActive: false } } ), [ 375 ] );
	assert.deepEqual( noFocus.filter( ( c ) => 'missing' === c.status ).map( ( c ) => c.key ).sort(), [ 'rest active', 'rest focus', 'rest hover' ] );
	const nested = ledger();
	nested.reads[ 0 ].perWidth[ 375 ] = pw( { expander: { draft: { nested: 3 }, live: { nested: 0 } } } );
	const cells = stateCells( 'header', nested, [ 375 ] );
	assert.equal( missingCells( cells ).length, 1 );
	assert.match( missingCells( cells )[ 0 ].reason, /3 more on the draft and 0 on the clone/ );
} );

const vocab = [ 'hover', 'focus', 'active', 'open', 'scrolled', 'current', 'disabled', 'status' ].map( ( state ) => ( { state } ) );
const V = ( o ) => vocabularyRows( { surface: 'header', text: '', overlay: false, readNames: [ 'rest' ], cells: [], vocab, ...o } );

test( 'vocabulary: a state the draft source has no evidence of is not applicable with the reason', () => {
	const rows = V();
	assert.ok( rows.every( ( r ) => 'not-applicable' === r.status && r.reason ) );
} );

test( 'MUST FAIL: a vocabulary state the draft has and no read reaches is missing; the same state read is read', () => {
	const text = 'window.addEventListener("scroll", f); <button aria-expanded={open} disabled>';
	const rows = V( { text } );
	const by = ( k ) => rows.find( ( r ) => r.key === k );
	assert.equal( by( 'scrolled' ).status, 'missing' );
	assert.equal( by( 'open' ).status, 'missing' );
	assert.equal( by( 'disabled' ).status, 'missing' );
	const read = V( { text, readNames: [ 'rest', 'scrolled', 'expand-1' ] } );
	assert.equal( read.find( ( r ) => r.key === 'scrolled' ).status, 'read' );
	assert.equal( read.find( ( r ) => r.key === 'open' ).status, 'read' );
	assert.equal( read.find( ( r ) => r.key === 'disabled' ).status, 'missing', 'there is no disabled read, so it stays missing' );
} );

test( 'vocabulary: an element state the surface was read for and no element has is not applicable with that reason; one not read at all is missing', () => {
	const na = [ { surface: 'mega', axis: 'element-state', key: 'open focus', width: 1440, status: 'not-applicable', reason: 'no element' } ];
	const r = V( { text: ':focus', cells: na } ).find( ( x ) => 'focus' === x.key );
	assert.equal( r.status, 'not-applicable' );
	assert.match( r.reason, /read for focus at every width.*no element of it has a focus look/ );
	assert.equal( V( { text: ':focus', cells: [] } ).find( ( x ) => 'focus' === x.key ).status, 'missing' );
	const read = [ ...na, { surface: 'mega', axis: 'element-state', key: 'open focus', width: 375, status: 'read' } ];
	assert.equal( V( { text: ':focus', cells: read } ).find( ( x ) => 'focus' === x.key ).status, 'read' );
} );

test( 'vocabulary: an overlay has no scrolled state; a family the DB lacks is not applicable', () => {
	assert.equal( V( { text: 'scrollY', overlay: true } ).find( ( r ) => r.key === 'scrolled' ).status, 'not-applicable' );
	const r = V( { text: ':hover', vocab: vocab.filter( ( v ) => 'hover' !== v.state ) } ).find( ( x ) => x.key === 'hover' );
	assert.equal( r.status, 'not-applicable' );
	assert.match( r.reason, /no `hover` state/ );
} );

const read = ( surface, signature ) => ( { reads: [ { widths: [ 1023, 1024 ], closed: [], perWidth: { 1023: { signature: signature[ 0 ] }, 1024: { signature: signature[ 1 ] } } } ] } );
const sig = ( d, l ) => ( { draft: d, live: l } );

test( 'flip cells: read with a verdict, not applicable where the surface is closed, missing where it was not read', () => {
	const f = [ { flip: 1024 } ];
	const ok = flipCells( 'header', f, [ read( 'h', [ sig( [ 'a' ], [ 'a' ] ), sig( [ 'b' ], [ 'b' ] ) ] ) ] );
	assert.equal( ok[ 0 ].status, 'read' );
	assert.equal( ok[ 0 ].verdict, 'match' );
	const closed = flipCells( 'header', f, [ { reads: [ { widths: [], closed: [ { width: 1023, reason: 'mobile only' } ], perWidth: {} } ] } ] );
	assert.equal( closed[ 0 ].status, 'not-applicable' );
	assert.equal( flipCells( 'header', f, [ { reads: [ { widths: [ 375 ], closed: [], perWidth: {} } ] } ] )[ 0 ].status, 'missing' );
	assert.equal( flipCells( 'header', f, [] )[ 0 ].status, 'missing' );
	const split = flipCells( 'header', f, [ { reads: [ { widths: [ 1023 ], closed: [], perWidth: { 1023: { signature: sig( [ 'a' ], [ 'a' ] ) } } } ] }, { reads: [ { widths: [ 1024 ], closed: [], perWidth: { 1024: { signature: sig( [ 'b' ], [ 'b' ] ) } } } ] } ] );
	assert.equal( split[ 0 ].verdict, 'match', 'one width from the flip run and the other from the main run' );
	const interval = flipCells( 'header', [ { flip: 336, range: [ 320, 336 ] } ], [ { reads: [ { widths: [ 320, 336 ], closed: [], perWidth: { 320: { signature: sig( [ 'a' ], [ 'a' ] ) }, 336: { signature: sig( [ 'b' ], [ 'b' ] ) } } } ] } ] );
	assert.equal( interval[ 0 ].verdict, 'match', 'read at the edges of the interval, not at 335' );
} );

const rec = ( o ) => ( { id: 'K-1', mechanism: 'css-transition', trigger: { type: 'hover' }, duration_ms: 200, status: 'active', element: { dc: 'Nav', template_tpl_id: 4 }, ...o } );
const drawn = new Set( [ 'Nav/4' ] );

test( 'motion cells: a declared record is checked on its paired element\'s transition rows', () => {
	const l = { paired: [ { draftKey: 'Nav@1#0/4#0' } ], rows: [ { key: 'transition-duration', draftKey: 'Nav@1#0/4#0', draft: '0.2s', live: '0s' } ], motion: {} };
	const [ c ] = motionCells( 'header', { records: [ rec() ], drawn, ledger: l } );
	assert.equal( c.status, 'read' );
	assert.equal( c.diffs, 1 );
	assert.match( c.differences[ 0 ], /transition-duration 0.2s/ );
	assert.deepEqual( motionCells( 'header', { records: [ rec( { element: { dc: 'Other', template_tpl_id: 1 } } ) ], drawn, ledger: l } ), [], 'a record of an element the surface does not draw is not its row' );
} );

test( 'MUST FAIL: an unpaired declared record, a script record with no --motion read or no block on both sides, are missing; a withdrawn record is not applicable', () => {
	const bare = { paired: [], rows: [], motion: {} };
	assert.equal( motionCells( 'header', { records: [ rec() ], drawn, ledger: bare } )[ 0 ].status, 'missing' );
	const script = rec( { mechanism: 'script-timeline' } );
	const gone = { ...bare, unpaired: [ { draftKey: 'Nav@1#0/4#0', notApplicable: 'the proposal removes it' } ] };
	const [ na ] = motionCells( 'header', { records: [ rec() ], drawn, ledger: gone } );
	assert.equal( na.status, 'not-applicable', 'an element the ledger names unpaired with a stated reason is judged by that reason' );
	assert.match( na.reason, /proposal removes it/ );
	const other = { ...bare, unpaired: [ { draftKey: 'Nav@1#0/9#0', notApplicable: 'x' }, { draftKey: 'Nav@1#0/4#0' } ] };
	assert.equal( motionCells( 'header', { records: [ rec() ], drawn, ledger: other } )[ 0 ].status, 'missing', 'another element\'s reason, or an unpaired entry with no reason, does not excuse the record' );
	assert.match( motionCells( 'header', { records: [ script ], drawn, ledger: bare } )[ 0 ].reason, /--motion/ );
	const empty = { ...bare, motion: { 1440: { draftBlocks: 0, liveBlocks: 2, rows: [] } } };
	assert.equal( motionCells( 'header', { records: [ script ], drawn, ledger: empty } )[ 0 ].status, 'missing' );
	const ok = { ...bare, motion: { 1440: { draftBlocks: 2, liveBlocks: 2, rows: [ { key: 'delay', draft: '0', live: '100' } ] } } };
	const c = motionCells( 'header', { records: [ script ], drawn, ledger: ok } )[ 0 ];
	assert.equal( c.status, 'read' );
	assert.equal( c.diffs, 1 );
	assert.equal( motionCells( 'header', { records: [ rec( { status: 'withdrawn' } ) ], drawn, ledger: bare } )[ 0 ].status, 'not-applicable' );
} );

test( 'property cells: a painted property no stage decided is read when the clone compare reads it and missing when it does not; a run ledger absent is missing too', () => {
	const l = { rows: [ { key: 'color' }, { key: 'color' }, { key: 'x' } ], propsRead: 40, propsList: [ 'color', 'font-size' ], run: { coverage: { byProperty: { 'font-size': 3, width: 1, 'vertical-align': 2 }, covered: 20, pairs: 26, elements: 9 } }, unpaired: [ { draftKey: 'a', widths: [ 375 ], paints: [ 'color' ], stage: 'fill' }, { draftKey: 'b', widths: [ 375 ], paints: [], stage: 'fill' } ] };
	const cells = propertyCells( 'header', l );
	assert.deepEqual( missingCells( cells ).map( ( c ) => c.key ), [ 'vertical-align', 'unpaired a' ], 'an unpaired element painting nothing is no cell; a width is read through the box' );
	assert.match( missingCells( cells )[ 0 ].reason, /2 named draft elements paint vertical-align/ );
	assert.equal( cells.find( ( c ) => 'font-size' === c.key ).status, 'read' );
	assert.match( cells.find( ( c ) => 'width' === c.key ).compared, /1 named draft element paints width/ );
	assert.equal( cells.find( ( c ) => 'compared properties' === c.key ).diffs, 3 );
	assert.equal( missingCells( propertyCells( 'header', { rows: [], unpaired: [] } ) )[ 0 ].key, 'run ledger' );
	assert.deepEqual( missingCells( propertyCells( 'header', { rows: [], unpaired: [], run: { coverage: { byProperty: {}, covered: 4, pairs: 4, elements: 2 } } } ) ), [] );
} );

test( 'the markdown lists every missing cell and the axis counts', () => {
	const cells = [ { surface: 's', axis: 'state', key: 'rest', width: 375, status: 'read' }, { surface: 's', axis: 'state', key: 'open', width: 1440, status: 'missing', reason: 'not run here' }, { surface: 's', axis: 'motion', key: 'K-1', record: 'K-1', mechanism: 'm', status: 'read', diffs: 0 } ];
	assert.deepEqual( axisCounts( cells ).state, { read: 1, 'not-applicable': 0, missing: 1 } );
	const md = matrixMarkdown( { client: 'c', group: 'header', surfaces: [ 's' ], widths: [ 375 ], site: 'u', generated: 'now', cells, surfaceRows: [ { surface: 's', kind: 'header', from: 'x', status: 'read' } ], breakpoints: [ { flip: 768, range: [ 767, 768 ], sources: [ { kind: 'js' } ], aligned: true, handled: { how: 'device-tier' } } ], stateSummary: [], vocabulary: {} } );
	assert.match( md, /## Missing cells \(1\)/ );
	assert.match( md, /- s \/ state \/ open @ 1440: not run here/ );
	assert.match( md, /\| 768px \| js \(1\) \| yes \| device-tier \|/ );
} );

test( 'status evidence: a top-level count or emptiness value in an element or its sc-if is evidence; a loop item\'s dotted count and an unrelated word are not', () => {
	const el = ( key, snippet, membership = [] ) => ( { key, snippet, membership } );
	assert.deepEqual( statusEvidence( [ el( 'R/1', '<span>{{ count }}</span>' ), el( 'R/2', '<i>x</i>', [ { kind: 'sc-if', value: '{{ hasItems }}' } ] ), el( 'R/3', '<b>{{ bagCount }}</b>' ) ] ).map( ( x ) => x.split( ' ' )[ 0 ] ), [ '1', '2', '3' ] );
	assert.deepEqual( statusEvidence( [ el( 'R/4', '<b>{{ b.count }}</b>' ), el( 'R/5', '<div style="align-items:center" data-items="{{ items }}"></div>' ) ] ), [], 'negative control: a loop item\'s content and a CSS word are no basket state' );
} );

test( 'vocabulary status: no element evidence is not applicable with the reason; evidence and the filled read is read; evidence and no read is missing; an unreachable draft basket is not applicable', () => {
	const st = ( o ) => vocabularyRows( { surface: 'header', text: '', overlay: false, readNames: [ 'rest' ], cells: [], vocab, ...o } ).find( ( r ) => 'status' === r.key );
	assert.equal( st( { status: [] } ).status, 'not-applicable' );
	assert.match( st( { status: [] } ).reason, /prints a basket count/ );
	assert.equal( st( { status: [ 'x {{ count }}' ], cells: [ { axis: 'state', key: 'cart-filled', status: 'read' } ] } ).status, 'read' );
	assert.equal( st( { status: [ 'x {{ count }}' ] } ).status, 'missing', 'the draft prints a count and nothing read the filled basket' );
	const na = st( { status: [ 'x {{ count }}' ], cells: [ { axis: 'state', key: 'cart-filled', status: 'not-applicable', reason: 'no add control' } ] } );
	assert.equal( na.status, 'not-applicable' );
	assert.match( na.reason, /not reachable on the draft: no add control/ );
	assert.equal( st( { status: [ 'x {{ count }}' ], readNames: [ 'rest', 'basket-items' ] } ).status, 'missing', 'a state merely named for items is no basket read' );
} );

test( 'cart states: a click the draft could not make is not applicable with its reason and skips the element states; a read one is read', () => {
	const l = ledger();
	l.reads.push( { state: 'cart-filled', widths: [ 375 ], closed: [], perWidth: { 375: pw( { missed: [ 'draft click ^\\s*add\\b' ] } ) } } );
	const cells = stateCells( 'header', l, [ 375 ] );
	const c = cells.find( ( x ) => 'cart-filled' === x.key );
	assert.equal( c.status, 'not-applicable' );
	assert.match( c.reason, /found nothing to press on the draft/ );
	assert.ok( ! cells.some( ( x ) => 'element-state' === x.axis && x.key.startsWith( 'cart-filled' ) ), 'no element state of a state that was not reached' );
	const ok = ledger();
	ok.reads.push( { state: 'cart-filled', widths: [ 375 ], closed: [], perWidth: { 375: pw() } } );
	assert.equal( stateCells( 'header', ok, [ 375 ] ).find( ( x ) => 'cart-filled' === x.key ).status, 'read', 'negative control: nothing missed, so it is read' );
} );

test( 'MUST FAIL: nested expander levels the reads did not cover are missing; covered, they are read', () => {
	const l = ledger();
	l.reads[ 0 ].perWidth[ 375 ] = pw( { expander: { draft: { nested: 2 }, live: { nested: 2 } } } );
	l.reads[ 0 ].state = 'expand-1';
	assert.equal( missingCells( stateCells( 'header', l, [ 375 ] ) ).length, 1 );
	l.reads.push( { state: 'expand-1.1', widths: [ 375 ], closed: [], perWidth: { 375: pw() } }, { state: 'expand-1.2', widths: [ 375 ], closed: [], perWidth: { 375: pw() } } );
	assert.deepEqual( missingCells( stateCells( 'header', l, [ 375 ] ) ), [], 'every revealed level is a state of its own' );
	const cloneOnly = ledger();
	cloneOnly.reads[ 0 ].perWidth[ 375 ] = pw( { expander: { draft: { nested: 0 }, live: { nested: 3 } } } );
	assert.deepEqual( missingCells( stateCells( 'header', cloneOnly, [ 375 ] ) ), [], 'levels only the clone revealed have no draft state to read' );
} );

test( 'clone-only expanders are one not-applicable cell naming them, never a missing cell', () => {
	const l = ledger( { expanders: { counts: { 375: { draft: 0, live: 2 }, 1440: { draft: 1, live: 1 } }, names: { 375: { draft: [], live: [ 'Open menu', 'Open basket' ] } } } } );
	const c = stateCells( 'header', l, [ 375 ] ).find( ( x ) => 'clone-only expanders' === x.key );
	assert.equal( c.status, 'not-applicable' );
	assert.match( c.reason, /375px: draft 0, clone 2: Open menu, Open basket/ );
	assert.doesNotMatch( c.reason, /1440px/, 'a width with equal counts is not listed' );
	assert.equal( stateCells( 'header', ledger(), [ 375 ] ).some( ( x ) => 'clone-only expanders' === x.key ), false );
} );

test( 'a bracketed value step needs the exact flip on both sides; with it the offset is stated', () => {
	const f = [ { flip: 336, range: [ 320, 336 ] } ];
	const base = { reads: [ { widths: [ 320, 336 ], closed: [], perWidth: { 320: { signature: sig( [ 'a' ], [ 'a' ] ) }, 336: { signature: sig( [ 'b' ], [ 'b' ] ) } } } ] };
	assert.equal( flipCells( 'header', f, [ base ] )[ 0 ].status, 'missing', 'bracketed only' );
	assert.match( flipCells( 'header', f, [ base ] )[ 0 ].reason, /exact flip width was not read on the draft/ );
	const half = { ...base, bisect: [ { range: [ 320, 336 ], draft: { read: true, flip: 327 }, live: { read: false } } ] };
	assert.match( flipCells( 'header', f, [ half ] )[ 0 ].reason, /on the clone/ );
	const both = { ...base, bisect: [ { range: [ 320, 336 ], draft: { read: true, flip: 327 }, live: { read: true, flip: 330 } } ] };
	const c = flipCells( 'header', f, [ both ] )[ 0 ];
	assert.deepEqual( [ c.status, c.draftFlip, c.liveFlip, c.offsetPx ], [ 'read', 327, 330, 3 ] );
	const none = { ...base, bisect: [ { range: [ 320, 336 ], draft: { read: true, flip: 327 }, live: { read: true, flip: null } } ] };
	assert.equal( flipCells( 'header', f, [ none ] )[ 0 ].offsetPx, undefined, 'a side that does not change in the interval has no offset' );
} );

test( 'property cells: an unpaired element the route removes is not applicable with the route\'s reason; the twins read are one read cell', () => {
	const l = { rows: [ { draftKey: 'R/9' } ], propsList: [], run: { coverage: { byProperty: {}, covered: 1, pairs: 1, elements: 1 } }, unpaired: [ { draftKey: 'R/1', widths: [ 375 ], paints: [ 'text' ], stage: 'no-node', notApplicable: 'the route removes this element on purpose' }, { draftKey: 'R/2', widths: [ 375 ], paints: [ 'text' ], stage: 'no-node' } ], twins: { adopted: [], looked: [ { draftKey: 'R/9', how: 'words' } ], notApplicable: [] } };
	const cells = propertyCells( 'header', l );
	assert.equal( cells.find( ( c ) => 'unpaired R/1' === c.key ).status, 'not-applicable' );
	assert.equal( cells.find( ( c ) => 'unpaired R/2' === c.key ).status, 'missing', 'negative control: an unpaired painted element nothing reads stays missing' );
	assert.equal( cells.find( ( c ) => 'unpaired draft elements read' === c.key ).diffs, 1 );
} );

test( 'a draft condition the state map cannot force is reached when a paired element under it is shown in the first read; hidden, it is not', () => {
	const inventory = { elements: [ { key: 'T/5', template: 'Mega', membership: [ { kind: 'sc-if', tpl: '63' } ] }, { key: 'T/6', template: 'Mega', membership: [] } ] };
	const ledgerOf = ( cell ) => ( { reads: [ { state: 'open', widths: [ 1440 ], perWidth: { 1440: { signature: { draft: [ '1|block', cell ] } } } } ], paired: [ { draftKey: 'T/6' }, { draftKey: 'T/5' } ] } );
	const r = conditionShown( { id: 'Mega:63', inventory, ledger: ledgerOf( '1|flex' ) } );
	assert.deepEqual( [ r.state, r.width, r.shown ], [ 'open', 1440, 1 ] );
	assert.equal( conditionShown( { id: 'Mega:63', inventory, ledger: ledgerOf( '0|none' ) } ), null, 'hidden on the draft: not reached' );
	assert.equal( conditionShown( { id: 'Mega:99', inventory, ledger: ledgerOf( '1|flex' ) } ), null, 'no element sits under another condition' );
} );

test( 'surfacesWithoutLedger names the surfaces whose ledger.json is absent, and none when each has one (negative control)', () => {
	const have = new Set( [ 'out/ledger/a/ledger.json', 'out/ledger/c/ledger.json' ] );
	assert.deepEqual( surfacesWithoutLedger( [ 'a', 'b', 'c', 'd' ], 'out/ledger/', ( f ) => have.has( f ) ), [ 'b', 'd' ] );
	assert.deepEqual( surfacesWithoutLedger( [ 'a', 'c' ], 'out/ledger', ( f ) => have.has( f ) ), [] );
	assert.deepEqual( surfacesWithoutLedger( [], 'out/ledger', () => false ), [] );
} );

test( 'MUST FAIL: a surface filled or applied before the latest commit to the building code is stale and the line names which; current, never filled, or no code stamp is not (negative controls)', () => {
	const code = { at: Date.parse( '2026-12-21T17:00:00Z' ), commit: 'abcdef0123456789' };
	const at = ( h ) => Date.parse( `2026-12-21T${ h }:00Z` );
	const fill = staleBuild( { surface: 'cart', fillAt: at( '13:37' ), applyAt: at( '18:00' ), code } );
	assert.match( fill, /^cart: built before the current code \(last Fill 2026-12-21T13:37:00Z, last Apply 2026-12-21T18:00:00Z; the code's latest commit abcdef012 is 2026-12-21T17:00:00Z\): rebuild Fill first$/ );
	assert.match( staleBuild( { surface: 'cart', fillAt: at( '18:00' ), applyAt: at( '14:00' ), code } ), /rebuild Apply first/ );
	assert.match( staleBuild( { surface: 'cart', fillAt: at( '12:00' ), applyAt: at( '14:00' ), code } ), /rebuild Fill and Apply first/ );
	assert.equal( staleBuild( { surface: 'cart', fillAt: at( '18:00' ), applyAt: at( '18:30' ), code } ), null, 'built after the code' );
	assert.equal( staleBuild( { surface: 'cart', fillAt: at( '18:00' ), applyAt: null, code } ), null, 'no Apply plan: Fill alone is judged' );
	assert.equal( staleBuild( { surface: 'cart', fillAt: null, applyAt: at( '12:00' ), code } ), null, 'never filled: the ledger cells say so' );
	assert.equal( staleBuild( { surface: 'cart', fillAt: at( '12:00' ), applyAt: null, code: null } ), null, 'no code stamp' );
} );

test( 'MUST FAIL: a panel\'s drawer copy is held by the drawer level named like it, and one the drawer has no level for is read on its own', () => {
	const drawers = [ { surface: 'drawer-menu', ledger: { expanders: { names: { 375: { draft: [ '02 About', '03 Sectors' ], live: [ 'About', 'Brands' ] } } } } } ];
	assert.deepEqual( copyLevel( 'mega-sectors', drawers ), { in: 'drawer-menu', level: '03 Sectors' } );
	assert.equal( copyLevel( 'mega-brands', drawers ), null );
	assert.equal( copyLevel( 'mega-sectors', [ { surface: 'drawer-menu', ledger: null } ] ), null );
} );

test( 'MUST FAIL: a read that did not answer is a missing cell naming the state and width', () => {
	const cells = stateCells( 's', { reads: [], unread: [ { state: 'open', width: 768, reason: 'no answer after 720 s' } ] }, [ 768 ] );
	assert.deepEqual( cells, [ { surface: 's', axis: 'state', key: 'open', width: 768, status: 'missing', reason: 'no answer after 720 s' } ] );
} );
