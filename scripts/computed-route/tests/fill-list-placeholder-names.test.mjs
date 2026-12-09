// An image placeholder's `placeholder` attribute names a loop item only where nothing else in the item does
// (lib/fill-list-items.mjs::placeholderField, loopItems): a grid of brand tiles that are links holding only an empty picture
// placeholder (`<a href="{{ logo.href }}"><image-slot placeholder="{{ logo.name }}"></a>`) gives each tile its brand name,
// so the tile link is named; a tile named by an aria-label or alt, or showing words, keeps its own name. The inventory records
// the placeholder a custom element carries (lib/skeleton-inventory.mjs collect). Synthetic inventories and fact records in
// the readers' shapes. Tests marked MUST FAIL fail before the reader; each carries its negative control. Mutation list:
// tests/fill-list-placeholder-names.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { loopItems, placeholderField } from '../lib/fill-list-items.mjs';
import { listContentWrites } from '../lib/fill-list-content.mjs';

const C = 'Root';
const LOOP = { key: `${ C }/301`, list: '{{ logos }}', as: 'logo' };
const BRANDS = [ 'Sanam', 'Shan', 'Green Leaf', 'Lemon Tree' ];
// o.label: the link also carries aria-label="{{ logo.label }}"; o.words: a caption span shows words; o.whole: false puts words
// around the placeholder hole; o.read: false leaves the placeholder unread in the inventory; o.alt: the picture carries alt.
function draft( o = {} ) {
	const hole = ( where, p, whole = true ) => ( { where, path: p, expr: p, whole } );
	const fact = ( n, tag, holes ) => [ `${ C }/${ n }`, { template: { key: `${ C }/${ n }`, tag, realTag: tag, holes, parentChain: [], membership: { scFor: 301 === n || 300 === n ? [] : [ LOOP ] } } } ];
	const facts = { elements: Object.fromEntries( [
		fact( 300, 'div', [] ),
		fact( 301, 'sc-for', [ hole( 'attr:list', 'logos' ) ] ),
		fact( 302, 'a', [ hole( 'attr:href', 'logo.href' ), ...( o.label ? [ hole( 'attr:aria-label', 'logo.label' ) ] : [] ) ] ),
		fact( 303, 'image-slot', [ hole( 'attr:id', 'logo.id' ), hole( 'attr:placeholder', 'logo.name', o.whole ?? true ), ...( o.alt ? [ hole( 'attr:alt', 'logo.alt' ) ] : [] ) ] ),
		fact( 304, 'span', [] ),
	] ) };
	const inLoop = [ { kind: 'sc-for', tpl: '301', as: 'logo' } ];
	const elements = [ { key: 'Root/300#0', parentKey: null, tag: 'div', words: '', attrs: {}, membership: [] } ];
	BRANDS.forEach( ( b, i ) => {
		elements.push( { key: `Root/302#${ i }`, parentKey: 'Root/300#0', tag: 'a', words: '', attrs: { href: `/brands/${ i }/`, ...( o.label ? { 'aria-label': `Label ${ i }` } : {} ) }, membership: inLoop } );
		elements.push( { key: `Root/303#${ i }`, parentKey: `Root/302#${ i }`, tag: 'image-slot', words: '', attrs: { ...( false === o.read ? {} : { placeholder: b } ), ...( o.alt ? { alt: `Alt ${ i }` } : {} ) }, membership: inLoop } );
		o.words && elements.push( { key: `Root/304#${ i }`, parentKey: `Root/302#${ i }`, tag: 'span', words: 'Visit', attrs: {}, membership: inLoop } );
	} );
	return { inventory: { elements }, facts };
}
const fixture = ( o = {} ) => loopItems( { ...draft( o ), rootKey: 'Root/300#0', rootComponent: C } );

test( 'MUST FAIL: a tile holding only a picture placeholder takes the placeholder as its name, beside its address', () => {
	const list = fixture();
	assert.deepEqual( list.items.map( ( i ) => i.name ), BRANDS );
	assert.deepEqual( list.items.map( ( i ) => i.href ), BRANDS.map( ( b, i ) => `/brands/${ i }/` ) );
	assert.deepEqual( list.fields.find( ( f ) => 'name' === f.name ), { name: 'name', image: false, text: false } );
} );

test( 'NEGATIVE: a tile named by an aria-label or alt, or showing words, keeps its own name; words around the hole or an unread placeholder name nothing', () => {
	const labelled = fixture( { label: true } );
	assert.deepEqual( labelled.items.map( ( i ) => i.label ), [ 'Label 0', 'Label 1', 'Label 2', 'Label 3' ] );
	assert.equal( labelled.fields.some( ( f ) => 'name' === f.name ), false, 'the aria-label names the tile' );
	assert.equal( fixture( { alt: true } ).fields.some( ( f ) => 'name' === f.name ), false, 'the picture\'s alt names the tile' );
	assert.equal( fixture( { words: true } ).fields.some( ( f ) => 'name' === f.name ), false, 'words in the tile name it' );
	assert.equal( fixture( { whole: false } ).fields.some( ( f ) => 'name' === f.name ), false, 'a placeholder with words around the hole is no field\'s value' );
	const unread = fixture( { read: false } );
	assert.equal( unread.fields.some( ( f ) => 'name' === f.name ), false, 'an unread placeholder adds no field' );
	assert.equal( unread.items.some( ( i ) => 'name' in i ), false, 'and writes no empty name' );
} );

test( 'placeholderField reads only a whole placeholder hole of an image placeholder with a loop head', () => {
	assert.deepEqual( placeholderField( { where: 'attr:placeholder', path: 'logo.name', whole: true }, 'image-slot' ), { head: 'logo', name: 'name', image: false, text: false, attr: 'placeholder', placeholder: true } );
	assert.equal( placeholderField( { where: 'attr:placeholder', path: 'logo.name', whole: true }, 'input' ), null, 'a form field\'s hint is no name' );
	assert.equal( placeholderField( { where: 'attr:placeholder', path: 'name', whole: true }, 'image-slot' ), null, 'no loop head' );
	assert.equal( placeholderField( { where: 'attr:id', path: 'logo.id', whole: true }, 'image-slot' ), null );
} );

test( 'MUST FAIL: Fill writes each brand link tile its name as the link label, beside its address', () => {
	const db = new DatabaseSync( ':memory:' );
	db.exec( 'CREATE TABLE block_attributes ( block_slug TEXT, attr_name TEXT, attr_type TEXT, role TEXT, css_property TEXT, alt_companion_attr TEXT )' );
	db.exec( 'CREATE TABLE block_composition ( block_slug TEXT, accepts_allowed_blocks TEXT )' );
	db.exec( "INSERT INTO block_attributes VALUES ( 'sgs/gallery', 'mediaItems', 'array', 'content', NULL, NULL )" );
	const schema = { mediaItems: { type: 'array', default: [], items: { type: 'object', properties: { source: { type: 'object', role: 'image-object' }, alt: { type: 'string', role: 'image-alt' }, caption: { type: 'string', role: 'text-content' }, linkUrl: { type: 'string', role: 'url-href' }, linkLabel: { type: 'string', role: 'a11y-text' } } } } };
	const write = ( o ) => {
		const flat = [ { name: 'sgs/gallery', attributes: { className: 'cr-ref-t-0' }, innerBlocks: [] } ];
		const nodes = [ { index: 0, name: 'sgs/gallery', targets: [ { id: '0:', slot: '', finder: { tpl: 'Root/300#0' } } ] } ];
		listContentWrites( { nodes, flat, refOf: ( n ) => n.attributes.className, ...draft( o ), idxFor: () => null, db, schemaOf: () => schema, media: {}, pages: [], rootComponent: C } );
		return flat[ 0 ].attributes.mediaItems || [];
	};
	assert.deepEqual( write().map( ( i ) => i.linkLabel ), BRANDS );
	assert.equal( write( { read: false } ).some( ( i ) => i.linkLabel ), false, 'no placeholder read, no label written' );
} );
