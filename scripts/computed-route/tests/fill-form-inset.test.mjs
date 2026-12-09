// A form card's inner padding when its steps came out of a padded body wrapper (Spec 48 FR-48-57): the skeleton marks the
// body (lib/skeleton-form-steps.mjs::formStepNodes, `draftFormBody`) and Fill moves the inset the children share onto the form
// (lib/fill-form-inset.mjs::formInsetWrites), the setting the finished site pads its form with.
import test from 'node:test';
import assert from 'node:assert/strict';
import { formInsetWrites, sideAt } from '../lib/fill-form-inset.mjs';
import { formStepNodes } from '../lib/skeleton-form-steps.mjs';

const P = ( desktop, mobile ) => ( { desktop, ...( mobile ? { mobile } : {} ) } );
// The draft card: a header strip padded 40 40 0 40 (22 on mobile), the steps, and the body's Next / Back row padded 28 40 40 40.
const card = ( { header = P( { top: '40px', right: '40px', left: '40px' }, { top: '22px', right: '22px', left: '22px' } ), body = P( { top: '28px', right: '40px', bottom: '40px', left: '40px' }, { right: '22px', bottom: '22px', left: '22px' } ), marked = true, order = 'hsb' } = {} ) => {
	const make = {
		h: { name: 'sgs/container', attributes: { padding: header }, innerBlocks: [], ref: 'header' },
		s: { name: 'sgs/form-step', attributes: { label: 'One' }, innerBlocks: [], ref: 'step' },
		b: { name: 'sgs/container', attributes: { padding: body }, innerBlocks: [], ref: 'body', ...( marked ? { draftFormBody: true } : {} ) },
	};
	const kids = [ ...order ].map( ( k ) => make[ k ] );
	const flat = [ { name: 'sgs/form', attributes: {}, innerBlocks: kids, ref: 'form' }, ...kids ];
	const nodes = flat.map( ( n, i ) => ( { index: i, name: n.name, node: n, parent: 0 === i ? null : 0 } ) );
	const out = formInsetWrites( { nodes, flat, refOf: ( n ) => n.ref, has: () => true } );
	return { out, at: ( ref ) => flat.find( ( n ) => n.ref === ref )?.attributes?.padding };
};

test( 'sideAt reads the side in force at a tier', () => {
	const p = P( { top: '28px', left: '40px' }, { left: '22px' } );
	assert.equal( sideAt( p, 'mobile', 'top' ), 28, 'a side the tier leaves unset is the larger tier\'s' );
	assert.equal( sideAt( p, 'tablet', 'left' ), 40 );
	assert.equal( sideAt( p, 'mobile', 'left' ), 22 );
	assert.equal( sideAt( p, 'desktop', 'bottom' ), 0 );
	assert.equal( sideAt( P( { left: '2rem' } ), 'desktop', 'left' ), null );
} );

test( 'MUST FAIL: the form takes the inset its body gave the steps; the header strip and the body give it up, and the steps keep the gap below the header', () => {
	const { at } = card();
	assert.deepEqual( at( 'form' ), { desktop: { top: '40px', right: '40px', bottom: '40px', left: '40px' }, mobile: { top: '22px', right: '22px', bottom: '22px', left: '22px' } } );
	assert.deepEqual( at( 'header' ), { desktop: { top: '0px', right: '0px', bottom: '0px', left: '0px' } }, 'the header strip keeps no padding: the form holds all of it' );
	assert.deepEqual( at( 'body' ), { desktop: { top: '0px', right: '0px', bottom: '0px', left: '0px' } }, 'the body\'s sides and bottom are the form\'s, its top the steps\'' );
	assert.deepEqual( at( 'step' ), { desktop: { top: '28px', right: '0px', bottom: '0px', left: '0px' } } );
} );

test( 'MUST FAIL: with no header strip the form\'s top is the body\'s and the steps take none; a body that is not last keeps its bottom', () => {
	const { at } = card( { order: 'sb' } );
	assert.deepEqual( at( 'form' ).desktop, { top: '28px', right: '40px', bottom: '40px', left: '40px' } );
	assert.equal( at( 'step' ), undefined );
	const mid = card( { order: 'hbs' } );
	assert.deepEqual( mid.at( 'form' ).desktop, { top: '40px', right: '40px', bottom: '0px', left: '40px' } );
	assert.deepEqual( mid.at( 'body' ).desktop, { top: '0px', right: '0px', bottom: '40px', left: '0px' } );
} );

test( 'NEGATIVE: nothing moves without the marked body, past a child padded less than the body, or with a value not in px', () => {
	const unmarked = card( { marked: false } );
	assert.equal( unmarked.at( 'form' ), undefined );
	assert.deepEqual( unmarked.out.writes, [] );
	const flush = card( { header: P( { top: '40px' } ) } );
	assert.equal( flush.at( 'form' ), undefined, 'a header drawn edge to edge would move inward' );
	assert.match( flush.out.notes.join( '\n' ), /padded less than the body/ );
	const rem = card( { body: P( { top: '28px', right: '2.5rem', bottom: '40px', left: '40px' } ) } );
	assert.equal( rem.at( 'form' ), undefined );
	assert.match( rem.out.notes.join( '\n' ), /not in px/ );
} );

test( 'MUST FAIL: the skeleton marks the body wrapper the step content came out of, when it still holds the Next / Back row', () => {
	const field = ( label ) => ( { name: 'sgs/form-field-text', attributes: { label }, innerBlocks: [] } );
	const header = { name: 'sgs/container', attributes: {}, innerBlocks: [ { name: 'sgs/text', attributes: { text: 'Saves as you go' }, innerBlocks: [] } ] };
	const nav = { name: 'sgs/container', attributes: {}, innerBlocks: [ { name: 'sgs/text', attributes: { text: 'Takes 5 minutes' }, innerBlocks: [] } ] };
	const body = { name: 'sgs/container', attributes: {}, innerBlocks: [ field( 'Name' ), nav ] };
	const form = { name: 'sgs/form', attributes: {}, innerBlocks: [ header, body ] };
	const SCHEMA = [ { key: 'a', label: 'One', fields: [ { name: 'name', label: 'Name' } ] }, { key: 'b', label: 'Two', fields: [ { name: 'city', label: 'City' } ] } ];
	const factRecord = { logic: { statics: { F: { entries: [ { name: 'schema', kind: 'array', value: SCHEMA } ] } } } };
	formStepNodes( [ form ], { factRecord, surfaceKind: 'form' } );
	assert.deepEqual( form.innerBlocks.map( ( n ) => n.name ), [ 'sgs/container', 'sgs/form-step', 'sgs/form-step', 'sgs/container' ] );
	assert.equal( body.draftFormBody, true );
	assert.equal( header.draftFormBody, undefined, 'NEGATIVE: the header strip held no step content' );
	const bare = { name: 'sgs/form', attributes: {}, innerBlocks: [ header, field( 'Name' ) ] };
	formStepNodes( [ bare ], { factRecord, surfaceKind: 'form' } );
	assert.ok( ! bare.innerBlocks.some( ( n ) => n.draftFormBody ), 'NEGATIVE: fields standing in the form itself mark no body' );
	const strip = { name: 'sgs/container', attributes: {}, innerBlocks: [ { name: 'sgs/text', attributes: { text: 'Saves as you go' }, innerBlocks: [] } ] };
	const empty = { name: 'sgs/form', attributes: {}, innerBlocks: [ strip ] };
	formStepNodes( [ empty ], { factRecord, surfaceKind: 'form' } );
	assert.equal( strip.draftFormBody, undefined, 'NEGATIVE: a form whose children hold no step content has no body' );
} );
