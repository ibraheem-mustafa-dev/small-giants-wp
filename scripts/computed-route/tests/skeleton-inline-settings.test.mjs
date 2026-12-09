// One path writes the draft's inline words and formats into every block setting that takes text (Spec 48 FR-48-97,
// lib/skeleton-write-content.mjs::inlineWriter, lib/inline-text.mjs): a paragraph, a heading, a button label, a list link, an
// accordion's title and a tab's label hold every word in the draft's order, in the formats the framework records for that
// setting; a format it does not hold keeps its words and is named. Formatting that covers a whole text is the block's own
// typography (Bean, 2026-10-30). Pure functions and a temporary folder only.
// Mutation list: tests/skeleton-inline-settings.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REPO } from '../lib/skeleton-facts.mjs';
import { FORMAT_TAG, formatLists, formatOfTag, settingFormats } from '../lib/inline-text.mjs';
import { N, run, row, find } from './fixtures/skeleton-widgets/build.mjs';

const LOGIC = 'class Component { renderVals() { return {}; } }';
const FAQ_LOGIC = 'class Component { state = { faq: 0 }; renderVals() { const S = this.state; return { faqs: [ 1, 2 ].map( ( q, i ) => ( { open: S.faq === i, toggle: () => this.setState( { faq: S.faq === i ? -1 : i } ) } ) ) }; } }';
const page = ( ...els ) => N( 'section', {}, [ N( 'div', {}, els ) ] );
const EL = 'Root/3#0';
// An element whose own words and children are given in order: `T( tag, o, 'Read ', N( 'b', ... ), ' now' )`.
const T = ( tag, o, ...parts ) => {
	const kids = parts.filter( ( x ) => 'string' !== typeof x );
	return N( tag, { ...o, words: parts.filter( ( x ) => 'string' === typeof x ).join( '' ).replace( /\s+/g, ' ' ).trim(), parts: parts.map( ( x ) => ( 'string' === typeof x ? x : kids.indexOf( x ) ) ) }, kids );
};
const b = ( words, style, o = {} ) => N( 'b', { words, ...( style ? { style } : {} ), ...o } );
const span = ( words, style, o = {} ) => N( 'span', { words, ...( style ? { style } : {} ), ...o } );
const link = ( words, href = 'https://example.org/x' ) => N( 'a', { words, attrs: { href } } );
const BUTTON = { style: 'padding:12px 24px;background:#141414', attrs: { href: 'https://example.org/shop' } };
const PILL = { recordStyle: [ [ 'padding', '3px 10px' ], [ 'background', '#F9D5D3' ] ] };
const named = ( r, name ) => find( r.skeleton, ( n ) => name === n.name );
const hand = ( n ) => ( n?.handover || [] ).map( ( h ) => h.detail );
const textOf = ( el ) => row( run( page( el ), LOGIC ), EL ).attributes.text;
const faq = ( control, answer = N( 'div', { ifOn: '{{ f.open }}', shownIn: [ 0 ], words: 'Yes.' } ) ) => page( N( 'div', {}, [ N( 'div', { loop: { list: 'faqs', as: 'f', copies: 2 } }, [ control, answer ] ) ] ) );
const CONTROL = { click: 'f.toggle', attrs: { 'aria-expanded': 'false' } };

test( 'MUST FAIL: no word of the draft is dropped or reordered, whatever setting its text goes to', () => {
	const KEYS = [ 'category', 'title', 'content', 'text', 'label' ];
	const said = ( n ) => [ ...KEYS.map( ( k ) => n.attributes?.[ k ] ).filter( ( x ) => 'string' === typeof x ), ...( n.attributes?.items || [] ).map( ( i ) => i.text ), ...( n.innerBlocks || [] ).map( said ) ].flat( Infinity );
	const words = ( x ) => x.join( ' ' ).replace( /<br>/g, ' ' ).replace( /<[^>]+>/g, '' ).replace( /&amp;/g, '&' ).replace( /\s+/g, '' );
	const draft = ( n ) => ( n.o.parts ?? [ n.o.words ?? '', ...n.kids.map( ( _, i ) => i ) ] ).map( ( p ) => ( 'number' === typeof p ? draft( n.kids[ p ] ) : p ) ).join( '' );
	const runs = [
		() => [ b( 'One' ), ' two ', N( 'em', { words: 'three' } ), ' four' ],
		() => [ 'One ', link( 'two' ), ' three ', b( 'four' ) ],
		() => [ 'One ', span( 'two', 'font-weight:700' ), ', ', span( 'three', 'color:#c00' ), ' & four.' ],
		() => [ 'One ', T( 'b', {}, 'two ', N( 'i', { words: 'three' } ), ' four' ), ' five' ],
		() => [ 'One ', N( 'sup', { words: '2' } ), ' three ', N( 's', { words: 'four' } ), ' five' ],
		() => [ b( 'One two' ) ],
		() => [ b( 'One' ), ' ', b( 'two' ) ],
		() => [ 'One two' ],
	];
	const holders = { p: {}, div: {}, span: {}, h2: {}, h4: {}, li: {}, blockquote: {}, figcaption: {}, label: {} };
	let checked = 0;
	const check = ( what, el, tree = page( el ), logic = LOGIC, copies = 1 ) => {
		const r = run( tree, logic );
		assert.equal( words( said( { innerBlocks: r.skeleton } ) ), draft( el ).replace( /\s+/g, '' ).repeat( copies ), `${ what }: ${ JSON.stringify( r.proposal.rows.map( ( x ) => [ x.key, x.tag, x.block, x.action, x.attributes ] ) ) }` );
		checked++;
	};
	for ( const [ i, made ] of runs.entries() ) {
		const parts = made();
		Object.entries( holders ).forEach( ( [ tag, o ] ) => check( `<${ tag }> of run ${ i }`, T( tag, o, ...made() ) ) );
		// A link or a button holds no link.
		if ( ! parts.some( ( x ) => 'a' === x.tag ) ) {
			check( `a button of run ${ i }`, T( 'a', BUTTON, ...made() ) );
			check( `list links of run ${ i }`, N( 'div', {}, [ T( 'a', { attrs: { href: 'https://example.org/1' } }, ...made() ), T( 'a', { attrs: { href: 'https://example.org/2' } }, ...made() ) ] ) );
			const control = T( 'button', CONTROL, ...parts );
			const tree = faq( control, N( 'div', { ifOn: '{{ f.open }}', shownIn: [ 0 ], words: '' } ) );
			const own = parts.some( ( x ) => 'string' === typeof x && x.trim() );
			own && assert.deepEqual( named( run( tree, FAQ_LOGIC ), 'sgs/accordion-item' ).map( ( n ) => words( [ n.attributes.title ] ) ), Array( 2 ).fill( draft( control ).replace( /\s+/g, '' ) ), `an accordion title of run ${ i }` );
		}
	}
	assert.equal( checked, 8 * 9 + 7 * 2, 'every shape was checked' );
} );

test( 'MUST FAIL: a bold, slanted or struck style is the format its tag would be, among words that are not', () => {
	assert.equal( textOf( T( 'p', {}, 'Bake the ', span( 'whole', 'font-weight:700' ), ' batch.' ) ), 'Bake the <strong>whole</strong> batch.' );
	assert.equal( textOf( T( 'p', {}, 'Bake the ', span( 'whole', 'font-weight:bold;font-style:italic' ), ' batch.' ) ), 'Bake the <strong><em>whole</em></strong> batch.' );
	assert.equal( textOf( T( 'p', { style: 'font-weight:700' }, 'Bake the ', span( 'whole', 'font-weight:800' ), ' batch.' ) ), 'Bake the whole batch.', 'bold words among bold words are no bolder' );
	assert.equal( textOf( T( 'p', {}, 'Bake the ', b( 'whole', 'font-weight:400' ), ' batch.' ) ), 'Bake the whole batch.', 'a bold tag the draft sets light' );
	const r = run( page( T( 'p', {}, 'Bake the ', span( 'whole', 'font-weight:600' ), ' batch, ', span( 'today', 'font-weight:700' ) ) ), LOGIC );
	assert.equal( hand( named( r, 'sgs/text' )[ 0 ] ).filter( ( d ) => /font-weight/.test( d ) ).length, 1, 'a weight no format draws is named, the bold it wrote is not' );
	assert.match( hand( named( r, 'sgs/text' )[ 0 ] )[ 0 ], /"whole" as a piece of its own \(font-weight 600\)/ );
} );

test( 'MUST FAIL: a button label keeps the bold its setting holds and names the look and the strike it does not', () => {
	const r = run( page( T( 'a', BUTTON, 'Shop ', N( 'strong', { words: 'now' } ), ' ', N( 'code', { words: 'SALE' } ), ' ', N( 's', { words: '£9' } ) ) ), LOGIC );
	const [ button ] = named( r, 'sgs/button' );
	assert.equal( button?.attributes.label, 'Shop <strong>now</strong> SALE £9' );
	assert.equal( button.attributes.url, 'https://example.org/shop' );
	assert.equal( hand( button ).length, 1 );
	assert.match( hand( button )[ 0 ], /^sgs\/button label holds only bold, italic.*, so the <code> "SALE", the strikethrough "£9" in "Shop" keep only the words$/ );
	// A heading, a piece in its own size and a line break make the link a card.
	const card = ( ...parts ) => named( run( page( T( 'a', BUTTON, ...parts ) ), LOGIC ), 'sgs/button' ).length;
	assert.equal( card( 'Shop ', span( 'now', 'font-size:11px' ), span( 'today', 'font-size:9px' ) ), 0, 'pieces in their own size' );
	assert.equal( card( 'Shop ', span( 'now', 'display:block' ), span( 'today' ) ), 0, 'a piece on its own line' );
} );

test( 'MUST FAIL: a list link keeps every word of its children, and the bold and the badge a plain setting cannot hold are named', () => {
	const item = ( w ) => T( 'a', { attrs: { href: `https://example.org/${ w }` } }, b( w ), ' box' );
	const [ list ] = find( run( page( N( 'div', {}, [ item( 'Taster' ), item( 'Family' ) ] ) ), LOGIC ).skeleton, ( n ) => Array.isArray( n.attributes?.items ) );
	assert.deepEqual( list.attributes.items.map( ( i ) => i.text ), [ 'Taster box', 'Family box' ] );
	assert.deepEqual( hand( list ).map( ( d ) => /holds plain words only, so the bold "(\w+)"/.exec( d )?.[ 1 ] ), [ 'Taster', 'Family' ] );
	const less = () => N( 'a', { words: 'boxes < 3 kg', attrs: { href: 'https://example.org/less' }, parts: [ 0, ' boxes &lt; 3 kg' ] }, [ b( 'Small' ) ] );
	const [ plain ] = find( run( page( N( 'div', {}, [ less(), less() ] ) ), LOGIC ).skeleton, ( n ) => Array.isArray( n.attributes?.items ) );
	assert.equal( plain.attributes.items[ 0 ].text, 'Small boxes < 3 kg', 'a plain setting holds the characters, not their markup' );
	const badge = T( 'a', { style: 'display:flex', attrs: { href: 'https://example.org/b' } }, 'Subscribe & save', span( '10% off', 'padding:3px 10px;background:#F9D5D3', { display: 'block', ...PILL } ) );
	const [ nav ] = find( run( page( N( 'div', {}, [ T( 'a', { attrs: { href: 'https://example.org/a' } }, span( '→' ), 'Shop all' ), badge ] ) ), LOGIC ).skeleton, ( n ) => Array.isArray( n.attributes?.items ) );
	assert.deepEqual( nav.attributes.items.map( ( i ) => i.text ), [ 'Shop all', 'Subscribe & save 10% off' ], 'the typed marker is the list\'s own' );
	assert.equal( hand( nav ).length, 1 );
	assert.match( hand( nav )[ 0 ], /"10% off" as a piece of its own \(its own painted box\)/ );
} );

test( 'MUST FAIL: an accordion item\'s title keeps its bold run and its own category, and its answer its link', () => {
	const r = run( faq( T( 'button', CONTROL, b( 'Is' ), ' it vegan?' ), T( 'div', { ifOn: '{{ f.open }}', shownIn: [ 0 ] }, 'Yes, see ', link( 'the list' ), '.' ) ), FAQ_LOGIC );
	const [ item ] = named( r, 'sgs/accordion-item' );
	assert.equal( item.attributes.title, '<strong>Is</strong> it vegan?' );
	assert.equal( item.attributes.category, undefined, 'a run of the title is no category' );
	assert.match( JSON.stringify( item.innerBlocks ), /Yes, see <a href=.{0,4}https:\/\/example\.org\/x.{0,4}>the list<\/a>\./ );
	const sized = named( run( faq( T( 'button', { ...CONTROL, style: 'font-size:12px' }, 'Food', span( 'Is it vegan?', 'font-size:20px' ) ) ), FAQ_LOGIC ), 'sgs/accordion-item' )[ 0 ];
	assert.deepEqual( [ sized.attributes.title, sized.attributes.category ], [ 'Is it vegan?', 'Food' ], 'a text in its own size stays a text of its own' );
	const ring = named( run( faq( T( 'button', CONTROL, 'Is it ', b( 'vegan' ), '?', span( '+', 'display:flex' ) ) ), FAQ_LOGIC ), 'sgs/accordion-item' )[ 0 ];
	assert.equal( ring.attributes.title, 'Is it <strong>vegan</strong>?', 'the toggle glyph is no word of the title' );
	const two = named( run( faq( N( 'button', CONTROL, [ span( 'Food' ), span( 'Is it vegan?' ) ] ) ), FAQ_LOGIC ), 'sgs/accordion-item' )[ 0 ];
	assert.deepEqual( [ two.attributes.title, two.attributes.category ], [ 'Is it vegan?', 'Food' ], 'two texts beside no words of the control are two texts' );
} );

test( 'MUST FAIL: the cite of a blockquote is the attribution of the quote with its link, and every other word its body', () => {
	const cite = ( display ) => T( 'cite', { display }, 'Ana, ', link( 'Food Weekly' ) );
	for ( const display of [ 'inline', 'block' ] ) {
		const r = run( page( T( 'blockquote', {}, 'The ', b( 'best' ), ' bakes.', cite( display ) ) ), LOGIC );
		const [ quote ] = named( r, 'sgs/quote' );
		assert.deepEqual( quote?.attributes, { attribution: 'Ana, <a href="https://example.org/x">Food Weekly</a>' }, display );
		assert.deepEqual( quote.innerBlocks.map( ( n ) => [ n.name, n.attributes.text, n.draftRef?.tpl ] ), [ [ 'sgs/text', 'The <strong>best</strong> bakes.', EL ] ] );
		assert.equal( quote.decided, undefined, 'the cite is no piece of the line' );
		assert.deepEqual( [ row( r, 'Root/5#0' ).action, row( r, 'Root/5#0' ).into ], [ 'absorbed', EL ] );
	}
	const [ wrapped ] = named( run( page( N( 'blockquote', {}, [ N( 'p', { words: 'Best bakes.' } ), cite( 'inline' ) ] ) ), LOGIC ), 'sgs/quote' );
	assert.deepEqual( wrapped.innerBlocks.map( ( n ) => n.attributes.text ), [ 'Best bakes.' ] );
	// Negative controls: a cite in a sentence, and two of them.
	assert.equal( textOf( T( 'p', {}, 'Read ', N( 'cite', { words: 'Emma', display: 'inline' } ), ' again' ) ), 'Read Emma again' );
	assert.equal( named( run( page( N( 'blockquote', {}, [ cite( 'block' ), cite( 'block' ) ] ) ), LOGIC ), 'sgs/quote' ).length, 0 );
} );

test( 'MUST FAIL: formatting that covers a whole text is the block\'s own typography: no markup and no handover', () => {
	const whole = ( el ) => {
		const r = run( page( el ), LOGIC );
		const [ t ] = find( r.skeleton, ( n ) => [ 'sgs/text', 'sgs/heading' ].includes( n.name ) );
		return [ t.attributes.text ?? t.attributes.content, hand( t ) ];
	};
	assert.deepEqual( whole( T( 'h2', {}, b( 'Fresh bakes', 'color:#c00' ) ) ), [ 'Fresh bakes', [] ] );
	assert.deepEqual( whole( T( 'p', {}, b( 'Fresh bakes' ) ) ), [ 'Fresh bakes', [] ] );
	assert.deepEqual( whole( T( 'p', {}, b( 'Fresh' ), ' ', b( 'bakes' ) ) ), [ 'Fresh bakes', [] ], 'several runs of one look' );
	assert.deepEqual( whole( T( 'h2', {}, T( 'b', {}, 'Fresh ', N( 'em', { words: 'bakes' } ) ) ) ), [ 'Fresh <em>bakes</em>', [] ], 'the part inside it keeps its own format' );
	// Negative controls.
	assert.equal( textOf( T( 'p', {}, b( 'Fresh' ), ' bakes' ) ), '<strong>Fresh</strong> bakes', 'a partial bold' );
	assert.equal( whole( T( 'h2', {}, link( 'Fresh bakes' ) ) )[ 0 ], '<a href="https://example.org/x">Fresh bakes</a>', 'a link round every word stays a link' );
	assert.equal( named( run( page( N( 'p', {}, [ b( 'Fresh' ), b( 'bakes', 'color:#c00' ) ] ) ), LOGIC ), 'sgs/text' ).length, 2, 'two looks are two texts' );
	assert.equal( named( run( page( N( 'p', {}, [ span( 'Fresh' ), span( 'bakes' ) ] ) ), LOGIC ), 'sgs/text' ).length, 2, 'plain runs are two texts' );
	assert.equal( named( run( page( N( 'div', {}, [ N( 'b', { words: 'Fresh', loop: { list: 'tags', as: 't', copies: 3 } } ) ] ) ), 'class Component { renderVals() { return { tags: [ 1, 2, 3 ] }; } }' ), 'sgs/text' ).length, 3, 'the copies of a loop are a list' );
} );

test( 'a setting\'s formats are the framework\'s own record of them', () => {
	assert.deepEqual( settingFormats( REPO, 'sgs/icon-list', 'items.text' ), [], 'a list item holds plain words' );
	assert.ok( settingFormats( REPO, 'sgs/text', 'text' ).includes( 'core/link' ) && settingFormats( REPO, 'sgs/heading', 'content' ).includes( 'sgs/highlight' ) );
	assert.ok( settingFormats( REPO, 'sgs/button', 'label' ).includes( 'core/bold' ) && ! settingFormats( REPO, 'sgs/button', 'label' ).includes( 'core/link' ) );
	assert.ok( settingFormats( REPO, 'sgs/accordion-item', 'title' ).includes( 'core/bold' ) && ! settingFormats( REPO, 'sgs/accordion-item', 'title' ).includes( 'core/link' ) );
	assert.deepEqual( [ 'b', 'del', 'span' ].map( formatOfTag ), [ 'core/bold', 'core/strikethrough', null ] );
	assert.equal( FORMAT_TAG[ 'core/bold' ], 'strong' );
	assert.deepEqual( formatLists( "export const A = Object.freeze( [ 'x', 'y' ] ); export const B = Object.freeze( A.filter( ( n ) => 'x' !== n ) );" ), { A: [ 'x', 'y' ], B: [ 'y' ] } );
	assert.throws( () => formatLists( 'export const A = build();' ), /the format list A is no list of names/ );
} );
