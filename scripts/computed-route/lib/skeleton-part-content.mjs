// Part pairing by content (Spec 48 section 3.4, FR-48-6): a part that shows one piece of a block's content is the draft element
// that prints that piece. Parts whose only difference is what they say (a review's text, its author and its date) are told apart
// this way where kind, structure and place cannot.
//
// What a part shows is named by the block: the text setting its look prints there (the site look's `text`: { <setting>: { path } }),
// else the part's own element name in the block's markup (`.sgs-x__author` shows the author). What a draft element prints is named
// by the draft: the field of its one text hole in the fact record (`{{ r.who }}` prints `who`; `{{ name }}` inside an imported
// component prints its `name` prop). A field goes to a part name in this order:
//   - the part of the field's own name;
//   - the one part whose every word the field's name holds, whatever the word's ending, when no other field does (`priceLabel` is the price, `saveLabel` the `savingLabel`);
//   - the one part with the role the field plays (lib/fill-list-content.mjs::matchFields with primaryOnly, the matcher Fill writes a
//     list's items with); several parts of one role (a step's label, a label) are no one's by role, and a name with a word that is no role's takes none (`saveLabel` is the saving).
// With no field, an element whose words are the value the skeleton wrote into a text setting is that setting's part, and one whose
// words are an item field of a list setting the skeleton wrote (a step's `title`) is the part of that field's name. Nothing here
// names a block, a part or a client.
import { matchFields, takeUnmatched, fieldRoles, keyRole, wordsOf } from './fill-list-content.mjs';
import { holeField } from './fill-list-items.mjs';
import { parseInstanceKey } from './fact-key.mjs';

// Whether a name says nothing but the role it plays: every word of it is a role's (`name`, `reviewDate`). A name with a word of its
// own is about that word (`saveLabel` is the saving, not a label; `step-count` the step's count), so no role speaks for it.
const plain = ( name ) => wordsOf( name ).every( ( w ) => fieldRoles( w ).length );

// The words of a name without the ending that only inflects them (`saving` and `save`, `prices` and `price` are one word); a word the ending leaves under three letters stays whole.
const stems = ( name ) => wordsOf( name ).map( ( w ) => /^(.{3,}?)(?:ings?|e[ds]?|s)$/.exec( w )?.[ 1 ] ?? w );

// The words of a value or an element, folded: white space collapsed, curly quotes straight, dashes one hyphen.
export const fold = ( s ) => String( s ?? '' ).replace( /[‘’‚‛]/g, '\'' ).replace( /[“”„‟]/g, '"' ).replace( /[‐-―−]/g, '-' ).replace( /\s+/g, ' ' ).trim();

// The element name of a part template's last step (`.sgs-x__list > .sgs-x__review-date:nth-of-type(n)` is `review-date`), or null for
// a step that is a bare tag or a pseudo-element.
export const partName = ( template ) => /__([a-z0-9-]+?)(?::nth-of-type\([^)]*\))?$/i.exec( String( template ).split( ' > ' ).pop() )?.[ 1 ] ?? null;

// The field a draft element prints as its words, or null: the one text hole of its fact-record template (an element printing two
// shows them run together, so it is neither's). template: the record's template entry; key: the element's instance key.
export function printedField( template, key ) {
	const holes = ( template?.holes || [] ).filter( ( h ) => 'text' === h.where );
	if ( 1 !== holes.length ) {
		return null;
	}
	const prop = ( parseInstanceKey( key )?.chain.length ?? 0 ) > 1 && /^[A-Za-z_$][\w$]*$/.test( holes[ 0 ].path ?? '' ) ? holes[ 0 ].path : null;
	return holeField( holes[ 0 ], template.realTag || template.tag )?.name ?? prop;
}

// Which part each printed piece of content is. parts: [ { id, name, setting? } ] (one entry per part that can show words; `setting` the
// text setting it prints, whose name then stands for the part); els: [ { id, field, words } ] in document order, one per template
// element; attributes: the node's settings. Returns { parts: Map( element id -> Set( part id ) ), reserved: Set( element id ) }: an
// element maps to several ids where the block draws the named part in several places, for structure to choose from; `reserved` are
// the elements printing a field that plays a content role no part of the block shows (a review's headline beside a testimonial's
// quote and name), which are that content's and no other part's. A field playing no role (an opening hour's `d`) leaves its element free.
export function contentParts( { parts = [], els = [], attributes = {} } ) {
	const out = { parts: new Map(), reserved: new Set() };
	const byName = new Map();
	for ( const p of parts ) {
		const name = p.setting ?? p.name;
		name && ( byName.get( name ) ?? byName.set( name, new Set() ).get( name ) ).add( p.id );
	}
	const fields = new Map();
	els.forEach( ( e ) => e.field && ( fields.get( e.field ) ?? fields.set( e.field, [] ).get( e.field ) ).push( e.id ) );
	const open = new Set( byName.keys() );
	const left = new Set( fields.keys() );
	const take = ( field, name ) => {
		open.delete( name );
		left.delete( field );
		fields.get( field ).forEach( ( id ) => out.parts.set( id, byName.get( name ) ) );
	};
	[ ...left ].forEach( ( f ) => open.has( f ) && take( f, f ) );
	for ( const name of [ ...open ] ) {
		const holding = [ ...left ].filter( ( f ) => stems( name ).every( ( w ) => stems( f ).includes( w ) ) );
		1 === holding.length && take( holding[ 0 ], name );
	}
	// Only a name that is nothing but its role rivals another: a part named for something of its own (`savingLabel` beside `title`) is about that.
	const alone = ( name ) => [ ...byName.keys() ].every( ( n ) => n === name || ! plain( n ) || keyRole( n ) !== keyRole( name ) );
	const { map } = matchFields( [ ...left ].filter( plain ).map( ( name ) => ( { name, text: true } ) ), [ ...open ].filter( ( n ) => plain( n ) && alone( n ) ).map( ( key ) => ( { key } ) ), { primaryOnly: true } );
	Object.entries( map ).forEach( ( [ f, name ] ) => take( f, name ) );
	// A field that plays a role no part of the block matched, and that the list pass writes into the block's unmatched-role item key
	// (a card's `subtitle`: a count beside the name), is that part's content: the pairing and the list pass agree where the field goes.
	const unmatched = takeUnmatched( [ ...left ].filter( ( f ) => plain( f ) ).map( ( name ) => ( { name, text: true } ) ), [ ...open ].filter( ( n ) => plain( n ) && alone( n ) ).map( ( key ) => ( { key } ) ) );
	Object.entries( unmatched ).forEach( ( [ f, name ] ) => take( f, name ) );
	left.forEach( ( f ) => byName.size && plain( f ) && fields.get( f ).forEach( ( id ) => out.reserved.add( id ) ) );
	// The setting a part stands for: the text setting its look prints there, else its own element name in the block's markup (the
	// setting of that name, `.sgs-counter__label` for `label`), which is how a part's words are named where the look's text paths
	// are not told apart (every text setting of a counter prints at one screen-reader element). The element may print a field no part
	// took (a loop's `{{ s.l }}`): its words are the setting's value, which is the evidence.
	const settingOf = ( x ) => x.setting ?? x.name;
	for ( const p of parts.filter( ( x ) => settingOf( x ) && open.has( settingOf( x ) ) && 'string' === typeof attributes[ settingOf( x ) ] && fold( attributes[ settingOf( x ) ] ) ) ) {
		const says = els.filter( ( e ) => ( ! e.field || left.has( e.field ) ) && ! out.reserved.has( e.id ) && ! out.parts.has( e.id ) && fold( e.words ) === fold( attributes[ settingOf( p ) ] ) );
		1 === says.length && out.parts.set( says[ 0 ].id, byName.get( settingOf( p ) ) );
	}
	// A list setting's items (`steps: [ { number, title, description } ]`): each item field that names a part prints that part, so the
	// one element whose words are a field's value is that part (a step's only sentence the skeleton wrote as its title is the title).
	const items = Object.values( attributes ).filter( Array.isArray ).flat().filter( ( it ) => it && 'object' === typeof it );
	for ( const it of items ) {
		for ( const [ field, value ] of Object.entries( it ) ) {
			if ( ! open.has( field ) || 'string' !== typeof value || ! fold( value ) ) {
				continue;
			}
			const says = els.filter( ( e ) => ! e.field && ! out.parts.has( e.id ) && fold( e.words ) === fold( value ) );
			1 === says.length && out.parts.set( says[ 0 ].id, byName.get( field ) );
		}
	}
	return out;
}
