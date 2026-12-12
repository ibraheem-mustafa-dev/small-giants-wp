// A text the inventory cut at ALL_TEXT_CAP characters is recognised as cut from the raw allText length, not from the trimmed word string, so a text
// cut right after a space still keeps the inline link that follows it (Mama's Home, MM-058). Cases are general copy: only the cut position matters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_TEXT_CAP } from '../lib/skeleton-model.mjs';
import { N } from './fixtures/skeleton-widgets/build.mjs';
import { runWidgets, nodes } from './skeleton-offline-run.mjs';

const LOGIC = 'class Component { renderVals() { return {}; } }';
const LINK = 'Read our delivery page';
const HREF = 'https://example.com/delivery';
const FILL = 'Standard orders are with you in 3-5 working days and we bake each one fresh to order for you, so please allow us a little time and a bit more for the busy weeks. ';

// A paragraph of `lead` then a link then a full stop; the inventory keeps its rendered text only to ALL_TEXT_CAP characters.
function paragraph( lead, linkWords = LINK ) {
	const p = N( 'p', { words: `${ lead } .`, parts: [ `${ lead } `, 0, '.' ] }, [ N( 'a', { attrs: { href: HREF }, words: linkWords } ) ] );
	const r = runWidgets( N( 'section', {}, [ N( 'div', {}, [ p ] ) ] ), LOGIC, {
		mutate: ( inv ) => {
			const e = inv.elements.find( ( x ) => 'p' === x.tag );
			e.allText = `${ lead } ${ linkWords }.`.slice( 0, ALL_TEXT_CAP );
		},
	} );
	return { text: nodes( r.skeleton ).find( ( n ) => 'sgs/text' === n.name )?.attributes?.text ?? '', rows: r.proposal.rows };
}
const linked = ( text, linkWords = LINK ) => new RegExp( `<a [^>]*href="${ HREF.replace( /[.\/]/g, '\\$&' ) }"[^>]*>${ linkWords }</a>` ).test( text );

test( 'a paragraph cut at the cap right after a space keeps its link, words and address', () => {
	const lead = FILL.slice( 0, ALL_TEXT_CAP - 1 );
	assert.equal( lead.length + 1, ALL_TEXT_CAP, 'fixture: the cut falls right after the space' );
	assert.equal( lead.endsWith( ' ' ), false, 'fixture: the lead itself ends in a word, the space is the 120th character' );
	const { text } = paragraph( lead );
	assert.ok( linked( text ), `expected <a href="${ HREF }">${ LINK }</a> in the text, got ${ text.slice( -90 ) }` );
	assert.ok( text.startsWith( lead.slice( 0, 40 ) ), `expected the lead words first, got ${ text.slice( 0, 60 ) }` );
} );

test( 'a differently worded paragraph cut after a space keeps its link', () => {
	const lead = 'Every loaf is shaped by hand the evening before and left to prove overnight in the cool, which is why a small order needs two days notice '.slice( 0, ALL_TEXT_CAP - 1 );
	const { text } = paragraph( lead, 'See the baking guide' );
	assert.ok( linked( text, 'See the baking guide' ), `expected the guide link, got ${ text.slice( -90 ) }` );
} );

test( 'control: a paragraph cut mid-word keeps its link (the cut case that already worked)', () => {
	const lead = FILL.slice( 0, ALL_TEXT_CAP - 3 );
	const { text } = paragraph( lead );
	assert.ok( linked( text ), `got ${ text.slice( -90 ) }` );
} );

test( 'control: a paragraph well under the cap keeps its link and is not reported as cut', () => {
	const { text, rows } = paragraph( 'Delivery takes a few days.' );
	assert.ok( linked( text ), `got ${ text }` );
	assert.equal( JSON.stringify( rows ).includes( 'characters of rendered text the inventory keeps' ), false, 'a short paragraph is never reported as cut' );
} );
