// Fix card R079: the star between the footer marquee's phrases becomes the strip's separator setting (MM-029).
// lib/skeleton-rules.mjs rules.marqueeCodeItems reads the code-built strip's items (the draft draws a sparkle glyph after every
// phrase) and only writes a slotNote that "the trust bar has no separator setting"; sgs/trust-bar has textBadgeSeparator and
// textBadgeSeparatorColour, which the header strip of the same clone already writes (rules.headerStripBar.separator).
// Inputs: Mama's saved footer inventory and the fact record's SiteFooter elements (the record is gitignored: the slice is copied to
// tests/fixtures/fix-R079/), proposed offline with the real facts and framework DB; the strip's loop is the draft's own animation.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts, decisionsProblems } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const FIX = path.join( HERE, 'fixtures', 'fix-R079' );
const read = ( f ) => JSON.parse( fs.readFileSync( path.join( FIX, f ), 'utf8' ) );
const db = openDb();
const nodes = ( list ) => list.flatMap( ( n ) => [ n, ...nodes( n.innerBlocks || [] ) ] );
const STRIP = 'Root>SiteFooter@250#0/18#0';
// The calibration's slots for the trust bar's parts, as the framework's calibration records them: the separator colour is read at the
// separator part of the first badge, the first item's own settings at the badge and its label.
const SEPARATOR = '.sgs-trust-bar__badge:nth-of-type(1) > .sgs-trust-bar__separator';
const calSettings = ( slug ) => ( 'sgs/trust-bar' === slug ? { textBadgeSeparatorColour: { slot: SEPARATOR }, itemGap: { slot: '.sgs-trust-bar__badge:nth-of-type(1)' } } : {} );

function propose( edit = ( inv ) => inv ) {
	const log = console.log;
	console.log = () => {};
	try {
		const facts = loadFacts( { db, client: 'mamas-munches-redesign', repo: REPO } );
		return proposeSkeleton( { inventory: edit( read( 'mamas-footer.inventory.json' ) ), facts, surface: 'footer', surfaceKind: 'footer', surfaceName: 'Footer', db, factRecord: read( 'mamas-footer.record.json' ), motion: new Set( [ 'SiteFooter/18' ] ), openers: {}, calSettings } );
	} finally {
		console.log = log;
	}
}

test( 'harness: the footer strip is the marquee trust bar of four phrases, each drawn with the same glyph after it', () => {
	const r = propose();
	const strip = nodes( r.skeleton ).find( ( n ) => n.draftRef?.tpl === STRIP );
	assert.equal( strip.name, 'sgs/trust-bar' );
	assert.equal( strip.attributes.items.length, 4 );
	const marks = new Set( read( 'mamas-footer.inventory.json' ).elements.find( ( e ) => e.key === STRIP ).codeItems.map( ( x ) => x.marks ) );
	assert.equal( marks.size, 1 );
} );

test( 'MUST FAIL: the glyph the draft repeats after every phrase is the trust bar\'s textBadgeSeparator, read at its own separator part', () => {
	const r = propose();
	const strip = nodes( r.skeleton ).find( ( n ) => n.draftRef?.tpl === STRIP );
	const glyph = read( 'mamas-footer.inventory.json' ).elements.find( ( e ) => e.key === STRIP ).codeItems[ 0 ].marks;
	assert.equal( strip.attributes.textBadgeSeparator, glyph, `textBadgeSeparator is ${ JSON.stringify( strip.attributes.textBadgeSeparator ) }; the draft draws ${ JSON.stringify( glyph ) } after every phrase` );
	assert.ok( strip.draftSlots?.[ SEPARATOR ], 'no draftSlots finder for the separator part (its colour has nothing to read)' );
	// The finder walks the first item's path and then its glyph child: the glyph element itself, found in a stand-in of the draft's strip.
	// eslint-disable-next-line no-new-func
	const find = new Function( `return (${ strip.draftSlots[ SEPARATOR ].js })` )();
	const glyphEl = { children: [] };
	assert.equal( find( { children: [ { children: [ { children: [ glyphEl ] } ] } ] } ), glyphEl );
	assert.equal( find( { children: [] } ), null );
	strip.attributes.items.forEach( ( x ) => assert.ok( ! x.label.includes( glyph ), `the glyph stays inside the label ${ JSON.stringify( x.label ) }` ) );
} );

const stripOf = ( r ) => nodes( r.skeleton ).find( ( n ) => n.draftRef?.tpl === STRIP );
const items = ( inv ) => inv.elements.find( ( e ) => e.key === STRIP ).codeItems;

test( 'NEGATIVE: differing glyphs are no one separator, and no glyph writes none', () => {
	const mixed = stripOf( propose( ( inv ) => ( items( inv )[ 1 ].marks = '•', inv ) ) );
	assert.equal( mixed.attributes.textBadgeSeparator, undefined );
	assert.equal( mixed.draftSlots?.[ SEPARATOR ], undefined );
	const none = stripOf( propose( ( inv ) => ( items( inv ).forEach( ( x ) => ( x.marks = '', x.marksAt = null ) ), inv ) ) );
	assert.equal( none.attributes.textBadgeSeparator, undefined );
} );

test( 'NEGATIVE: items that draw an icon print no separator', () => {
	const STAR = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"></path></svg>';
	const icons = stripOf( propose( ( inv ) => ( items( inv ).forEach( ( x ) => ( x.svg = STAR ) ), inv ) ) );
	assert.equal( icons.attributes.textBadgeSeparator, undefined );
} );

test( 'a read with no glyph element index (an older inventory) still writes the separator, and reads no part', () => {
	const old = stripOf( propose( ( inv ) => ( items( inv ).forEach( ( x ) => delete x.marksAt ), inv ) ) );
	assert.equal( old.attributes.textBadgeSeparator, '✦' );
	assert.equal( old.draftSlots?.[ SEPARATOR ], undefined );
} );

test( 'a separator setting the block lacks is a decisions problem', () => {
	const f = loadFacts( { db, client: 'mamas-munches-redesign', repo: REPO } );
	assert.ok( ! decisionsProblems( f ).some( ( p ) => /marqueeCodeItems/.test( p ) ), 'the shipped rule is sound' );
	const bad = structuredClone( f.decisions );
	bad.rules.marqueeCodeItems.items.separator = { setting: 'noSuchSeparator', part: 'separator' };
	assert.ok( decisionsProblems( { ...f, decisions: bad } ).some( ( p ) => /rules\.marqueeCodeItems\.items must name/.test( p ) ) );
} );
