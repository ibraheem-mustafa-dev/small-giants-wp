// The skeleton writer settles, from the draft's facts and the framework database, the elements the finaliser was asked about
// most and always answered the same way (Spec 48 §3.4): a short line directly before a heading is its kicker
// (rules.label.beforeHeading), a figure in no painted box is text (rules.figureText), words set as running text inside the
// generic wrapper are text (structural.bodyText), a row block made for exactly its children outranks the generic wrapper,
// and a picture no logo fact names is the media block. Each case MUST FAIL without its criterion; each negative control is
// an element whose facts do not decide, which stays low confidence for the finaliser or keeps its other block.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const facts = () => loadFacts( { db, client: 'fixture-client', repo: REPO } );

// E( tag, { words, style, attrs, resolved (one map for every width), y }, kids ).
const E = ( tag, o = {}, kids = [] ) => ( { tag, o, kids } );
const WIDTHS = [ 375, 768, 1440 ];
function inventory( root ) {
	const elements = [];
	let n = 0;
	const walk = ( node, parentKey, depth ) => {
		const id = ++n;
		const key = `Root/${ id }#0`;
		const words = node.o.words || '';
		const perWidth = ( v ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, v( w ) ] ) );
		const el = { key, parentKey, depth, tag: node.tag, template: 'Root', tpl: id, attrs: { ...( node.o.style ? { style: node.o.style } : {} ), ...( node.o.attrs || {} ) }, words, allText: words, membership: [], srcTag: node.tag, srcOwnText: words,
			snippet: `<${ node.tag } data-dc-tpl="${ id }">${ words }</${ node.tag }>`,
			box: perWidth( () => ( { x: 0, y: node.o.y ?? 0, w: 100, h: 20 } ) ),
			visible: perWidth( () => true ), position: perWidth( () => 'static' ), display: node.o.display || 'block', flexDirection: 'row', screenshots: {},
			...( node.o.resolved ? { resolved: perWidth( () => node.o.resolved ) } : {} ) };
		elements.push( el );
		const texts = node.kids.map( ( k ) => walk( k, key, depth + 1 ) );
		el.allText = [ words, ...texts ].filter( Boolean ).join( ' ' );
		return el.allText;
	};
	walk( root, null, 0 );
	return { checks: {}, source: 'fixture', root: root.tag, generated: 'fixture', elements };
}
const run = ( root ) => proposeSkeleton( { inventory: inventory( root ), facts: facts(), surface: 'fixture', surfaceKind: 'page', surfaceName: 'Fixture', built: null, motion: new Set(), db } );
const byWords = ( r, w ) => r.proposal.rows.find( ( x ) => x.words === w );
const byTag = ( r, tag ) => r.proposal.rows.filter( ( x ) => x.tag === tag );
const section = ( kids ) => E( 'section', { display: 'block' }, kids );
const box = ( kids ) => E( 'div', { style: 'display:flex;flex-direction:column;gap:8px', display: 'flex' }, kids );
const type = ( size, weight = '400', more = {} ) => ( { 'font-size': size, 'font-weight': weight, 'letter-spacing': 'normal', 'text-transform': 'none', ...more } );
const LOW = 0.7;

test( 'rules.label.beforeHeading: a short line directly before a heading is its kicker, whatever its face; MUST FAIL without the sibling reading', () => {
	const r = run( section( [
		box( [ E( 'div', { words: 'for the mum-to-be and the brand new mum', style: 'font-family:Caveat,cursive;font-size:28px', resolved: type( '28px' ) } ), E( 'h2', { words: 'A gift she will love' } ), E( 'p', { words: 'Boxes and cards.' } ) ] ),
		box( [ E( 'div', { words: 'say hello', style: 'font-family:Caveat,cursive;font-size:24px', resolved: type( '24px' ) } ), E( 'div', { words: 'Message us any time' } ) ] ),
		box( [ E( 'div', { words: '01', style: 'font-size:40px', resolved: type( '40px' ) } ), E( 'h3', { words: 'Below the high street price' } ) ] ),
		box( [ E( 'div', { words: '£15', style: 'font-size:22px', resolved: type( '22px' ) } ), E( 'h3', { words: 'The taster box' } ) ] ),
		box( [ E( 'div', { words: 'a line of eleven words that runs far too long for any kicker', resolved: type( '15px' ) } ), E( 'h2', { words: 'After a long line' } ) ] ),
	] ) );
	const kicker = byWords( r, 'for the mum-to-be and the brand new mum' );
	assert.equal( kicker.block, 'sgs/label' );
	assert.equal( kicker.rule, 'label' );
	assert.match( kicker.reason, /directly before a heading/ );
	assert.notEqual( byWords( r, 'say hello' ).block, 'sgs/label', 'negative control: the line before a plain div introduces no heading' );
	assert.notEqual( byWords( r, '01' ).block, 'sgs/label', 'negative control: a step number before its title is no kicker' );
	assert.notEqual( byWords( r, '£15' ).block, 'sgs/label', 'negative control: a price before its title holds no letter, so it is no kicker' );
	assert.notEqual( byWords( r, 'a line of eleven words that runs far too long for any kicker' ).block, 'sgs/label', 'negative control: more than maxWords words' );
} );

test( 'rules.figureText: a figure in no painted box is text by rule; a painted badge, a heading element, a control and words with a letter are not; MUST FAIL without the rule', () => {
	const r = run( section( [ box( [
		E( 'span', { words: '£21.50', style: 'font-family:"Young Serif",serif;font-size:30px', resolved: type( '30px' ) } ),
		E( 'span', { words: '+£30–£100', resolved: type( '34px', '500' ) } ),
		E( 'span', { words: '1', style: 'width:52px;height:52px;border-radius:999px;background:#F9CF6E;border:2px solid #3A2A22', resolved: type( '20px', '700' ) } ),
		E( 'h3', { words: '2024' } ),
		E( 'button', { words: '3', attrs: { type: 'button' } } ),
		E( 'span', { words: 'from £59', resolved: type( '26px', '500' ) } ),
	] ) ] ) );
	for ( const w of [ '£21.50', '+£30–£100' ] ) {
		assert.equal( byWords( r, w ).rule, 'figureText', w );
		assert.equal( byWords( r, w ).block, 'sgs/text', w );
		assert.equal( byWords( r, w ).confidence, 1, w );
	}
	assert.notEqual( byWords( r, '1' ).rule, 'figureText', 'negative control: a figure in a painted round badge stays with the finaliser' );
	assert.equal( byWords( r, '2024' ).block, 'sgs/heading', 'negative control: a heading element keeps its tag block' );
	assert.notEqual( byWords( r, '3' ).rule, 'figureText', 'negative control: a control the visitor operates' );
	assert.notEqual( byWords( r, 'from £59' ).rule, 'figureText', 'negative control: words with a letter are no figure' );
} );

test( 'structural.bodyText: running text in the generic wrapper is confident text; a face, a parent face, bold, large, capitals or paint leave it to the finaliser; MUST FAIL without the evidence', () => {
	const r = run( section( [ box( [
		E( 'span', { words: 'Skip, swap or cancel any time', style: 'font-size:13px;color:#5E4A3D', resolved: type( '13px' ) } ),
		E( 'div', { words: 'Rich in iron and loved by mums', style: 'font-size:15px;line-height:1.5', resolved: type( '15px' ) } ),
		E( 'div', { words: 'Oats and more oats', style: 'font-family:"Young Serif",serif;font-size:15px', resolved: type( '15px' ) } ),
		E( 'span', { words: 'Subscribe and save now', style: 'font-weight:700;font-size:16px', resolved: type( '16px', '700' ) } ),
		E( 'span', { words: 'Still not answered today', resolved: type( '24px' ) } ),
		E( 'span', { words: 'Photography to come front later', resolved: type( '12px', '400', { 'letter-spacing': '1.68px' } ) } ),
		E( 'div', { words: 'Handmade in a registered kitchen', style: 'border:2px dashed #3A2A22;border-radius:20px;padding:16px', resolved: type( '15px' ) } ),
	] ), E( 'div', { style: 'font-family:Caveat,cursive', display: 'flex' }, [ E( 'span', { words: 'In a face from the parent', resolved: type( '15px' ) } ), E( 'span', { words: 'Its twin line in the same face', resolved: type( '15px' ) } ) ] ) ] ) );
	for ( const w of [ 'Skip, swap or cancel any time', 'Rich in iron and loved by mums' ] ) {
		const x = byWords( r, w );
		assert.equal( x.block, 'sgs/text', w );
		assert.ok( x.confidence >= LOW, `${ w } is decided (${ x.confidence })` );
		assert.equal( x.low, false, w );
	}
	for ( const w of [ 'Oats and more oats', 'Subscribe and save now', 'Still not answered today', 'Photography to come front later', 'Handmade in a registered kitchen', 'In a face from the parent' ] ) {
		const x = byWords( r, w );
		assert.ok( x.confidence < LOW, `negative control: ${ w } stays with the finaliser (${ x.confidence })` );
	}
} );

test( 'row block: a row of buttons is the multi-button at a confidence the finaliser is not asked about; a row of a button and words stays the wrapper; MUST FAIL without the composition evidence', () => {
	const btn = ( w ) => E( 'a', { words: w, attrs: { href: `/${ w.toLowerCase().replace( /\s+/g, '-' ) }` } } );
	const r = run( section( [
		E( 'div', { style: 'display:flex;gap:12px', display: 'flex', attrs: { id: 'two' } }, [ btn( 'Shop the box' ), btn( 'Find a gift' ) ] ),
		E( 'div', { style: 'display:flex;gap:12px', display: 'flex', attrs: { id: 'mixed' } }, [ btn( 'Shop now' ), E( 'span', { words: 'or call us later today', resolved: type( '15px' ) } ) ] ),
	] ) );
	const [ two, mixed ] = byTag( r, 'div' );
	assert.equal( two.block, 'sgs/multi-button' );
	assert.ok( two.confidence >= LOW, `the row is decided (${ two.confidence })` );
	assert.notEqual( mixed.block, 'sgs/multi-button', 'negative control: not every child is a button' );
} );

test( 'img: a picture no logo fact names is the media block with no logo candidate; a logo file name or a home link keeps the logo candidate; MUST FAIL without the logo-fact test', () => {
	const r = run( section( [ box( [
		E( 'img', { attrs: { src: 'assets/photo-tray.jpg', srcBasename: 'photo-tray.jpg', alt: 'A tray of cookies' } } ),
		E( 'img', { attrs: { src: 'assets/logo-round.png', srcBasename: 'logo-round.png', alt: '' } } ),
		E( 'a', { attrs: { href: '/' } }, [ E( 'img', { attrs: { src: 'assets/mark.png', srcBasename: 'mark.png', alt: '' } } ) ] ),
	] ) ] ) );
	const [ photo, named ] = byTag( r, 'img' );
	assert.equal( photo.block, 'sgs/media' );
	assert.ok( photo.confidence >= LOW, `the photo is decided (${ photo.confidence })` );
	assert.ok( ! ( photo.candidates || [] ).some( ( c ) => 'sgs/responsive-logo' === c.block ), 'no fact names the photo as the logo' );
	assert.equal( named.block, 'sgs/responsive-logo', 'negative control: a file named as a logo keeps the logo block' );
	const home = r.proposal.rows.find( ( x ) => 'img' === x.tag && x.key !== photo.key && x.key !== named.key );
	assert.ok( ( home?.candidates || [] ).some( ( c ) => 'sgs/responsive-logo' === c.block ) || 'sgs/responsive-logo' === home?.block, 'negative control: a picture in the home link keeps the logo candidate' );
} );
