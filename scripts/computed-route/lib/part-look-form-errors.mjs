// How a draft's own forms say what is wrong, and the account block's settings for it. A draft draws an error only after a form is sent with
// something missing, so each form of the page shown is emptied and sent, and the lines it then draws are read: their words, and the field each stands
// under. Told by structure and never by words: a line is new, stands inside the form that was sent, and belongs to the last field above it.
// A form whose empty fields the browser itself stops (native `required`) draws nothing here, and a form that goes on to another screen has no errors.
// formErrorsInPage runs in the page; readFormErrors drives it over the forms of one shown view; formErrorModes turns the finds into settings (pure).
import { settleAfter } from '../../parity/lib/devtools.mjs';

// In-page, one thing with the forms of the shown page that hold a field to type in (those of the main content; a header's search is not one):
//   { action: 'count' } how many; { action: 'lines', index } the words form `index` shows; { action: 'send', index } empties it and sends it
//   { action: 'read', index, before } { gone } where the form went away, else { fields, lines }: the form's fields in order ({ token, type, label }) and
//   its new lines ({ words, field: index of the last field above it, below: how many fields stand under it, stamp })
export function formErrorsInPage( { action, index = 0, before = [] } ) {
	const norm = ( s ) => String( s || '' ).replace( /\s+/g, ' ' ).trim();
	const root = [ ...document.querySelectorAll( 'main' ) ].find( ( m ) => m.getBoundingClientRect().height > 0 ) || document.body;
	const shown = ( el ) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0 && 'hidden' !== getComputedStyle( el ).visibility;
	const typed = ( el ) => 'INPUT' !== el.tagName || ! [ 'checkbox', 'radio', 'hidden', 'submit', 'button', 'reset', 'image', 'file' ].includes( ( el.getAttribute( 'type' ) || '' ).toLowerCase() );
	const fieldsOf = ( f ) => [ ...f.querySelectorAll( 'input, textarea' ) ].filter( ( i ) => typed( i ) && shown( i ) );
	const forms = [ ...root.querySelectorAll( 'form' ) ].filter( ( f ) => shown( f ) && fieldsOf( f ).length );
	if ( 'count' === action ) {
		return forms.length;
	}
	const form = forms[ index ];
	const lines = form ? [ ...form.querySelectorAll( '*' ) ].filter( ( el ) => shown( el ) && ! el.closest( 'svg, label, button, a' ) && [ ...el.childNodes ].some( ( n ) => 3 === n.nodeType && norm( n.textContent ) ) ) : [];
	if ( 'lines' === action ) {
		return lines.map( ( el ) => norm( el.textContent ) );
	}
	if ( 'send' === action ) {
		fieldsOf( form ).forEach( ( el ) => {
			Object.getOwnPropertyDescriptor( Object.getPrototypeOf( el ), 'value' ).set.call( el, '' );
			[ 'input', 'change' ].forEach( ( type ) => el.dispatchEvent( new Event( type, { bubbles: true } ) ) );
		} );
		const submit = [ ...form.querySelectorAll( 'button, input' ) ].find( ( b ) => 'submit' === b.type );
		submit ? form.requestSubmit( submit ) : form.requestSubmit();
		return null;
	}
	if ( ! form ) {
		return { gone: true, fields: [], lines: [] };
	}
	const fields = fieldsOf( form );
	const token = ( el ) => String( el.getAttribute( 'autocomplete' ) || el.getAttribute( 'sc-camel-auto-complete' ) || '' ).toLowerCase().split( /\s+/ ).filter( Boolean ).at( -1 ) ?? null;
	const label = ( i ) => norm( [ ...( i.labels?.[ 0 ]?.childNodes || [] ) ].filter( ( n ) => 3 === n.nodeType ).map( ( n ) => n.textContent ).join( ' ' ) || i.labels?.[ 0 ]?.textContent || i.getAttribute( 'aria-label' ) );
	const follows = ( a, b ) => !! ( a.compareDocumentPosition( b ) & Node.DOCUMENT_POSITION_FOLLOWING );
	return {
		gone: false,
		fields: fields.map( ( i ) => ( { token: token( i ), type: i.type, label: label( i ) } ) ),
		lines: lines.filter( ( el ) => ! before.includes( norm( el.textContent ) ) ).map( ( el ) => {
			const above = fields.filter( ( f ) => follows( f, el ) ).length;
			const of = el.closest( '[data-dc-tpl]' );
			return { words: norm( el.textContent ), field: above - 1, below: fields.length - above, stamp: of ? { tpl: of.getAttribute( 'data-dc-tpl' ), host: of.closest( '[data-sc-name]' )?.getAttribute( 'data-sc-name' ) ?? null } : null };
		} ),
	};
}

// Sends each form of the view the page shows and reads what it says: [ { fields, lines } ], only the forms that stay and say something. `drawn( line )`
// is called while the first such line is on the page, for its look.
export async function readFormErrors( { page, drawn = null, settle = () => settleAfter( page, 400 ) } ) {
	const out = [];
	const ask = ( input ) => page.evaluate( formErrorsInPage, input );
	const count = await ask( { action: 'count' } );
	for ( let index = 0; index < count; index++ ) {
		const before = await ask( { action: 'lines', index } );
		await ask( { action: 'send', index } );
		await settle();
		// A form that leads to another screen leaves nothing to send after it.
		if ( await ask( { action: 'count' } ) !== count ) {
			break;
		}
		const got = await ask( { action: 'read', index, before } );
		if ( got.lines.length ) {
			out.push( { fields: got.fields, lines: got.lines } );
			drawn && 1 === out.length && await drawn( got.lines[ 0 ] );
		}
	}
	return out;
}

const PASSWORDS = [ 'current-password', 'new-password' ];
const ADDRESS = [ 'address-line1', 'street-address', 'postal-code' ];
const kindOf = ( { fields } ) => {
	const has = ( list ) => fields.some( ( f ) => list.includes( f.token ) );
	return has( ADDRESS ) ? 'address' : ( fields.every( ( f ) => PASSWORDS.includes( f.token ) ) ? 'password' : ( has( PASSWORDS ) ? 'access' : 'details' ) );
};
// One line for a whole form, not for one of its boxes: the only line, under all of several fields.
const forWhole = ( { fields, lines } ) => 1 === lines.length && 0 === lines[ 0 ].below && fields.length > 1;
const isEmail = ( f ) => 'email' === f.type || [ 'email', 'username' ].includes( f.token );
// "Enter your first name" under the box labelled "First name" is "Enter your {field}"; null where the words do not name the box.
export function requiredTemplate( words, label ) {
	const at = label ? words.toLowerCase().indexOf( label.toLowerCase() ) : -1;
	return at < 0 ? null : `${ words.slice( 0, at ) }{field}${ words.slice( at + label.length ) }`;
}

// `forms` the finds of readFormErrors; `write( setting, value, evidence )` and `gap( setting, what, evidence )` the caller's.
export function formErrorModes( { forms = [], write, gap } ) {
	if ( ! forms.length ) {
		return;
	}
	const said = forms.flatMap( ( f ) => f.lines.map( ( l ) => l.words ) );
	write( 'fieldErrorsInline', true, `sent empty, the draft's forms say what is wrong inside themselves: ${ JSON.stringify( said ) }` );
	const got = new Map();
	const keep = ( setting, value, evidence ) => {
		if ( got.has( setting ) ) {
			got.get( setting ) !== value && gap( setting, 'the draft words this error in more than one way, and the block holds one', value );
			return;
		}
		got.set( setting, value );
		write( setting, value, evidence );
	};
	for ( const form of forms ) {
		const kind = kindOf( form );
		if ( forWhole( form ) && [ 'details', 'address' ].includes( kind ) ) {
			keep( `strings.${ 'address' === kind ? 'errorAddress' : 'errorDetails' }`, form.lines[ 0 ].words, `the draft's ${ kind } form says one line under all its fields` );
			continue;
		}
		for ( const line of form.lines ) {
			// A line under a row of boxes, or under a whole password form, is about the box its words name; any other about the one right above it.
			const above = form.fields.slice( 0, line.field + 1 );
			const field = above.findLast( ( f ) => requiredTemplate( line.words, f.label ) ) ?? above.at( -1 );
			if ( ! field ) {
				gap( 'fieldErrorsInline', 'the draft says an error above every field of its form', line.words );
			} else if ( isEmail( field ) ) {
				keep( 'strings.errorEmail', line.words, `the draft says so under its empty ${ JSON.stringify( field.label ) } box` );
			} else if ( 'new-password' === field.token && /\d/.test( line.words ) ) {
				keep( 'strings.errorPasswordShort', line.words, `the draft says so under its empty ${ JSON.stringify( field.label ) } box` );
			} else {
				const template = requiredTemplate( line.words, field.label );
				template ? keep( 'strings.errorRequired', template, `under its empty ${ JSON.stringify( field.label ) } box the draft says ${ JSON.stringify( line.words ) }` ) : gap( 'strings.errorRequired', 'the draft\'s words under an empty box do not name the box, and the block has one sentence for all of them', line.words );
			}
		}
	}
}
