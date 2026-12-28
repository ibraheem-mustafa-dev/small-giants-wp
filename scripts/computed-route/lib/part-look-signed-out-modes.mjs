// The account block's words and switches on its create-account form and its lost-password views, from what the draft says on each (lib/part-look-signed-out.mjs). Each
// word was told by its place in the view (its heading, the line above it, the line under it, a field's label, the submit button), never by
// what it says; the look of the same elements is the part reader's (data/part-locators.json `account.viewParts`). Something the draft draws
// there that the block has no setting for is a gap row, never a guess.
// Pure: the views' words in, { writes, gaps, settings } out, in lib/part-look-modes.mjs::evaluateModes' shape, with `looks`: the rules written as
// the block's Custom CSS (lib/fill-part-css.mjs).
import { READER_EMAIL } from './part-look-signed-out.mjs';
import { formErrorModes } from './part-look-form-errors.mjs';
import { OWN_RULE } from './part-look-beyond.mjs';
import { mediaRule, TIER_RANGES } from './fill-width-gate.mjs';

const STRINGS = /^strings\.(.+)$/;

// `words` maps a view to { width: what it says }; `rows` are the block's database rows; `stringKeys` the keys its wording class supports; `icons` maps a typed
// glyph to the icon that draws it (data/picture-glyphs.json); `formGap` is the value this run writes for the forms' row gap (`authFormRowGap`).
export function signedOutModes( { block = 'sgs/account', words = {}, rows = [], stringKeys = [], icons = {}, formGap = null } ) {
	const out = { writes: [], gaps: [], settings: {}, looks: [] };
	const known = new Set( rows.map( ( r ) => r.attr_name ) );
	const holds = ( setting ) => ( STRINGS.test( setting ) ? known.has( 'strings' ) && stringKeys.includes( STRINGS.exec( setting )[ 1 ] ) : known.has( setting ) );
	const gap = ( setting, what, evidence ) => out.gaps.push( { block, setting, what, evidence: 'string' === typeof evidence ? evidence : JSON.stringify( evidence ) } );
	const write = ( setting, value, evidence ) => {
		if ( null === value || undefined === value || '' === value ) {
			return;
		}
		if ( ! holds( setting ) ) {
			gap( setting, 'the framework database holds no such setting for this block (or the wording class no such key)', evidence );
			return;
		}
		out.writes.push( { attr: setting, value, part: null, property: '(content)', mode: true, evidence, draft: { 1440: value } } );
		out.settings[ setting ] = { code: 'written' };
	};
	// The views say the same at every width; the widest read answers.
	const say = ( view ) => words[ view ]?.[ 1440 ] ?? words[ view ]?.[ 768 ] ?? words[ view ]?.[ 375 ] ?? null;
	const at = { request: say( 'lost' ), sent: say( 'lost-sent' ), reset: say( 'lost-reset' ), error: say( 'lost-error' ), done: say( 'lost-done' ) };
	const from = ( view, what, value ) => `the draft's ${ view } view ${ what } ${ JSON.stringify( value ) }`;
	const { request, sent, reset, error, done } = at;
	const row = registerForm( { words, said: say( 'register' ), write, from } );
	pairErrorOrder( { block, forms: words.errors ?? [], row, formGap, looks: out.looks } );
	// Only a form behind a tab has a switch; 0 is the draft's instant swap, which the block's theme speed would animate.
	const switchMs = say( 'register' )?.switchMs;
	write( 'authTabSwitchDuration', switchMs, switchMs ? `the draft's create-account form takes ${ switchMs } ms to come in when its tab is pressed` : 'the draft\'s create-account form shows at once when its tab is pressed' );
	// A draft that draws none but the new-password form's error, inside the form, says where every error goes.
	const forms = words.errors?.length ? words.errors : ( request && error?.message && error.messageInForm ? [ { fields: [], lines: [] } ] : [] );
	formErrorModes( { forms, write: ( setting, value, evidence ) => write( setting, value, forms === words.errors ? evidence : 'the one form error the draft draws stands inside its form' ), gap } );
	if ( ! request ) {
		return out;
	}
	write( 'headerLostEyebrow', request.eyebrow, from( 'forgotten-password', 'has the line above its heading', request.eyebrow ) );
	write( 'headerLostTitle', request.title, from( 'forgotten-password', 'is headed', request.title ) );
	write( 'headerLostIntro', request.intro, from( 'forgotten-password', 'says under its heading', request.intro ) );
	( request.title || request.intro ) && write( 'resetHideIntro', true, 'the draft\'s own heading and line stand above the form, and it draws no other paragraph in it' );
	const back = request.controls[ 0 ] ?? null;
	write( 'headerLostBackLabel', back, from( 'forgotten-password', 'has one control besides its submit button,', back ) );
	back && request.backAbove && write( 'headerLostBackPlacement', 'above-title', from( 'forgotten-password', 'draws above its heading the control', back ) );
	write( 'strings.lostUsernameLabel', request.labels[ 0 ], from( 'forgotten-password', 'labels its field', request.labels[ 0 ] ) );
	write( 'strings.resetPassword', request.submit, from( 'forgotten-password', 'submits with', request.submit ) );
	if ( sent ) {
		const intro = sent.intro?.split( READER_EMAIL ).join( '{email}' ) ?? null;
		write( 'headerLostSentTitle', sent.title, from( 'link-sent', 'is headed', sent.title ) );
		write( 'headerLostSentIntro', intro, from( 'link-sent', 'says under its heading', intro ) );
		sentMark( { words, mark: sent.mark, icon: icons[ String( sent.mark ?? '' ).replace( /\ufe0f/g, '' ) ] ?? null, write, gap, from } );
		const others = sent.controls.filter( ( c ) => c !== sent.opener && c !== back );
		// The view's one way out that is not the way back to sign in; its look is read at the view's last control.
		const again = 1 === others.length && ! sent.controls.includes( back ) && others[ 0 ] === sent.controls.at( -1 ) ? others[ 0 ] : null;
		write( 'headerLostSentAgainLabel', again, from( 'link-sent', 'has, in place of the way back to sign in, the control', again ) );
		! again && others.length && gap( 'headerLostBackLabel', 'the draft\'s link-sent view has a control the block does not print', others );
		sent.eyebrow !== request.eyebrow && gap( 'headerLostEyebrow', 'the link-sent view has another line above its heading, and the block has one for all these views', sent.eyebrow ?? '' );
	}
	if ( reset ) {
		write( 'headerLostResetTitle', reset.title, from( 'new-password', 'is headed', reset.title ) );
		write( 'headerLostResetIntro', reset.intro, from( 'new-password', 'says under its heading', reset.intro ) );
		// WooCommerce's own words for the first field; the block words only the second.
		reset.labels[ 0 ] && 'New password' !== reset.labels[ 0 ] && gap( 'strings', 'the new-password view\'s first field has a label the block cannot word', reset.labels[ 0 ] );
		const hint = reset.fields?.[ 0 ]?.placeholder;
		write( 'strings.newPasswordPlaceholder', hint, from( 'new-password', 'says inside its empty first field', hint ) );
		write( 'strings.resetConfirmLabel', reset.labels[ 1 ], from( 'new-password', 'labels its second field', reset.labels[ 1 ] ) );
		write( 'strings.savePassword', reset.submit, from( 'new-password', 'submits with', reset.submit ) );
	}
	if ( error?.message ) {
		write( 'strings.passwordMismatch', error.message, from( 'new-password', 'says when the two passwords differ', error.message ) );
		error.messageInForm && write( 'resetErrorsInline', true, 'the draft draws that message inside the form' );
	}
	if ( done ) {
		const said = done.message ?? done.title;
		write( 'strings.passwordChanged', said, `after a new password the draft says ${ JSON.stringify( said ) }` );
		! done.message && done.title && gap( 'strings.passwordChanged', 'the draft follows a new password with a screen of its own; the site goes to the sign-in form and says it there', [ done.mark, done.eyebrow, done.title, ...done.controls ].filter( Boolean ) );
	}
	return out;
}

// The picture above the link-sent heading: its icon, and the size of the glyph and of the shape behind it at each width.
function sentMark( { words, mark, icon, write, gap, from } ) {
	if ( ! mark ) {
		return;
	}
	if ( ! icon ) {
		gap( 'headerLostSentIcon', 'the draft draws a mark above the link-sent heading that data/picture-glyphs.json names no icon for', mark );
		return;
	}
	write( 'headerLostSentIcon', icon, from( 'link-sent', 'draws above its heading', mark ) );
	for ( const [ setting, key ] of [ [ 'headerLostSentIconSize', 'glyph' ], [ 'headerLostSentIconShapeSize', 'box' ] ] ) {
		const tiers = {};
		for ( const [ w, tier ] of [ [ 1440, 'desktop' ], [ 768, 'tablet' ], [ 375, 'mobile' ] ] ) {
			const px = Math.round( words[ 'lost-sent' ]?.[ w ]?.markSize?.[ key ] ?? 0 );
			px && px !== Object.values( tiers ).at( -1 ) && ( tiers[ tier ] = px );
		}
		Object.keys( tiers ).length && write( setting, tiers, from( 'link-sent', `draws that mark with a ${ key } of`, tiers ) );
	}
}

// The create-account form: its names and new password by their tokens, and whether the two names share a row at each width.
function registerForm( { words, said, write, from } ) {
	const field = ( view, token ) => ( view?.fields || [] ).find( ( f ) => f.token === token ) ?? null;
	const label = ( setting, token, name ) => {
		const f = field( said, token );
		f && write( setting, f.label, from( 'create-account', `labels its ${ name } field`, f.label ) );
	};
	label( 'registerFirstNameLabel', 'given-name', 'first-name' );
	label( 'registerLastNameLabel', 'family-name', 'last-name' );
	label( 'strings.registerPasswordLabel', 'new-password', 'password' );
	const inside = field( said, 'new-password' )?.placeholder;
	write( 'strings.registerPasswordPlaceholder', inside, from( 'create-account', 'says inside its empty password field', inside ) );
	const row = {};
	for ( const [ w, tier ] of [ [ 1440, 'desktop' ], [ 768, 'tablet' ], [ 375, 'mobile' ] ] ) {
		const [ a, b ] = [ 'given-name', 'family-name' ].map( ( t ) => field( words.register?.[ w ], t ) );
		if ( a && b ) {
			row[ tier ] = Math.abs( a.y - b.y ) <= 2;
		}
	}
	Object.values( row ).includes( true ) && write( 'registerNameRow', row, 'the draft draws the first and the last name side by side at these widths' );
	// WooCommerce prints a privacy paragraph in this form; a draft whose form holds no paragraph has none to show.
	field( said, 'new-password' ) && 0 === said.notes?.length && write( 'registerHidePrivacy', true, 'the draft\'s create-account form draws no paragraph besides its fields, labels and buttons' );
	return row;
}

// The names the create-account form asks for, as the live form prints them.
const REGISTER = 'form.woocommerce-form-register';
const NAMES = `${ REGISTER } p:is(:has(> #reg_first_name), :has(> #reg_last_name))`;

// The live form prints each name's error inside that name's own row, so a stacked pair has the first name's error between the two boxes. Where the
// draft's first-name error stands after the last-name field, the two rows are opened into the form's grid and both errors follow the pair, on the
// widths that stack the names. The opened rows take the form's row gap between label and box, which each box and error gives back.
function pairErrorOrder( { block, forms, row, formGap, looks } ) {
	const afterPair = forms.some( ( form ) => {
		const first = form.fields.find( ( f ) => 'given-name' === f.token )?.label?.toLowerCase();
		return !! first && form.lines.some( ( l ) => 'family-name' === form.fields[ l.field ]?.token && l.words.toLowerCase().includes( first ) );
	} );
	if ( ! afterPair ) {
		return;
	}
	const rules = [];
	let gap = '1rem';
	for ( const tier of [ 'desktop', 'tablet', 'mobile' ] ) {
		const own = 'object' === typeof formGap ? formGap?.[ tier ] : formGap;
		if ( null !== own && undefined !== own && '' !== own ) {
			gap = 'number' === typeof own ? `${ own }px` : own;
		}
		if ( false !== row[ tier ] ) {
			continue;
		}
		rules.push( mediaRule( TIER_RANGES[ tier ], [
			`& ${ NAMES } { display: contents; }`,
			`& ${ NAMES }::before, & ${ NAMES }::after { content: none; }`,
			`& ${ NAMES } > label + * { margin-top: calc(-1 * ${ gap }); }`,
			`& ${ REGISTER } :is(#reg_first_name-error, #reg_last_name-error) { order: 1; margin-top: calc(0.5rem - ${ gap }); }`,
			`& ${ REGISTER } p:has(> #reg_last_name) ~ * { order: 2; }`,
		].join( ' ' ) ) );
	}
	rules.length && looks.push( { block, part: 'registerPairErrors', property: OWN_RULE, selector: REGISTER, state: 'rest', draft: { 1440: rules.join( ' ' ) } } );
}
