// The sign-in page's band, worded per view (Spec 48 FR-48-87). A sign-in draft keeps one band above its forms and changes the band's words
// with the view it shows: a band text is one logic value read from a table of words per mode (`copy = { signin: [ … ], forgot: [ … ] }[mode]`).
// The skeleton holds the words of the view the draft opens on, so without this every other view keeps them. Each band text gets one node per
// wording, each shown only on its views through the Show-to setting.
//
// Which view a mode is, is told by the panel its condition shows, never by the mode's name:
//   - the panel holding the sign-in form, and the one holding the create-account form;
//   - the panel holding a form that asks for an address and no password: the reset-link request;
//   - the panel holding a form of new-password fields only: the new-password view;
//   - the mode the request form's own submit handler sets: the link-sent view;
//   - the mode the new-password form's own submit handler sets: the new password saved. Where its panel draws a heading it is a screen of its
//     own, made of ordinary blocks shown at that moment (doneScreen); otherwise the site says it on the sign-in form and the mode is left out.
// A mode that is none of these (signed in already) has no view on the site and is left out, with a note where its words are its own. The site's two form tabs switch in the page, so their wordings use the tab rules.
// Pure over its inputs; `db` is read only for which setting holds the rule.
import { decidePaintingSettings } from '../lint.mjs';
import { below, authForms, holeKey } from './template-piece-account-read.mjs';
import { modeOf, modeSetBy, wordsInMode, holeName, modesOf } from './template-piece-account-logic.mjs';
import { boundAttr, ruleAttr, settingEnum } from './template-piece-order-plugin.mjs';
import { composedValues } from './composed-read.mjs';
import { fallbackNote, putLook, writtenLook } from './written-look.mjs';

const SIGN_IN = [ 'signin', 'register' ];
const LOST = [ 'request', 'sent', 'reset' ];
const RULES = { signin: 'account-tab-sign-in', register: 'account-tab-register', request: 'account-lost-request', sent: 'account-lost-sent', reset: 'account-lost-reset', done: 'account-password-saved' };

const fieldsOf = ( form ) => below( form ).filter( ( n ) => 'input' === n.tag );
const tokenOf = ( n ) => String( n.attrs.autocomplete ?? '' ).toLowerCase().trim();
const isPassword = ( n ) => 'password' === String( n.attrs.type ?? '' ).toLowerCase();

// The mode of each view: { signin, register, request, sent, reset } (a view the draft does not draw is left out).
export function viewModes( root, idx, tokens ) {
	const out = {};
	const panelMode = ( form ) => {
		for ( let p = form?.parent; p; p = p.parent ) {
			const m = [ 'sc-if', 'sc-else' ].includes( p.tag ) ? modeOf( idx, p ) : null;
			if ( m ) {
				return m;
			}
		}
		return null;
	};
	const take = ( view, form ) => {
		const m = form ? panelMode( form ) : null;
		m && ( out[ view ] = m.mode );
		return m;
	};
	const { signIn, register } = authForms( root, tokens );
	take( 'signin', signIn );
	take( 'register', register );
	const forms = below( root ).filter( ( n ) => 'form' === n.tag );
	const asks = forms.filter( ( f ) => ! fieldsOf( f ).some( isPassword ) && fieldsOf( f ).some( ( n ) => tokens.identity.includes( tokenOf( n ) ) || 'email' === n.attrs.type ) );
	const renews = forms.filter( ( f ) => f !== register && fieldsOf( f ).some( isPassword ) && fieldsOf( f ).every( ( n ) => isPassword( n ) && tokens.newPassword === tokenOf( n ) ) );
	if ( 1 === asks.length ) {
		const m = take( 'request', asks[ 0 ] );
		const sent = m ? modeSetBy( idx, holeKey( asks[ 0 ].attrs.onsubmit ), m.modeVar ) : null;
		sent && sent !== m.mode && ( out.sent = sent );
	}
	if ( 1 === renews.length ) {
		const m = take( 'reset', renews[ 0 ] );
		const saved = m ? modeSetBy( idx, holeKey( renews[ 0 ].attrs.onsubmit ), m.modeVar ) : null;
		saved && saved !== m.mode && ( out.done = saved );
	}
	return out;
}

const HEADING = /^h[1-6]$/;

// The page's own elements, which are no card.
const PAGE = [ '#root', 'html', 'body', 'x-dc', 'main' ];

// The card the views stand in: the nearest box around `panel` that paints a ground of its own and holds every one of `views`,
// whatever else it holds (a heading or a logo that stays on every view). The page's own frame (<main>, or the template's own
// wrapper) is no card, so a page that draws none answers null.
export function cardOf( panel, views = [ panel ] ) {
	const within = ( box, node ) => {
		for ( let p = node; p; p = p.parent ) {
			if ( p === box ) {
				return true;
			}
		}
		return false;
	};
	for ( let p = panel?.parent; p && ! PAGE.includes( p.tag ) && 'x-dc' !== p.parent?.tag; p = p.parent ) {
		if ( /(^|;)\s*(background(-color)?|border|box-shadow)\s*:/.test( p.attrs.style ?? '' ) && views.every( ( v ) => within( p, v ) ) ) {
			return p;
		}
	}
	return null;
}

// The screen the draft shows once a new password is saved, as a container of ordinary blocks shown at that moment (Show to), each carrying
// its draft element's own literal styles as the block's settings, the rest as Custom CSS (lib/written-look.mjs; what it cannot write is named in the notes): { node, notes }.
// No node where the draft draws no heading for that moment, or the framework holds no such Show-to value.
export function doneScreen( { root, idx, tokens, db, looks = null } ) {
	const none = ( note = null ) => ( { node: null, notes: note ? [ note ] : [] } );
	const mode = idx ? viewModes( root, idx, tokens ).done : null;
	const panel = mode ? below( root ).find( ( n ) => [ 'sc-if', 'sc-else' ].includes( n.tag ) && modeOf( idx, n )?.mode === mode ) : null;
	const wrap = 1 === panel?.children.length ? panel.children[ 0 ] : panel;
	if ( ! wrap?.children.some( ( n ) => HEADING.test( n.tag ) ) ) {
		return none();
	}
	const rule = ruleAttr( db, 'sgs/container', RULES.done );
	if ( ! rule ) {
		return none( 'gap: the draft follows a new password with a screen of its own, and sgs/container has no Show-to value for that moment' );
	}
	const notes = [];
	let at = 0;
	// `also`: rules for the block's own parts. The hover look is the element's `style-hover` and its style sheets' `:hover`.
	const styled = ( node, el, also = '', read = drawn.values.get( el ) ) => {
		const look = writtenLook( el, undefined, read, drawn.hovers.get( el ) );
		const { left } = look;
		left.length && notes.push( `the new-password-saved screen's ${ el.tag } is not given ${ left.join( ', ' ) }` );
		return putLook( node, look, { ctx: looks, also, label: 'New password saved screen', index: `done${ at++ }`, why: 'done screen' } );
	};
	const attrOf = ( name, role ) => db.prepare( 'SELECT attr_name FROM block_attributes WHERE block_slug = ? AND role = ? AND attr_type = ? ORDER BY id' ).all( name, role, 'string' )[ 0 ]?.attr_name ?? null;
	const blockOf = ( name, role, words, extra = {} ) => {
		const attr = attrOf( name, role );
		return attr ? { name, attributes: { [ attr ]: words, ...extra }, innerBlocks: [] } : null;
	};
	const modes = Object.values( viewModes( root, idx, tokens ) );
	const card = cardOf( panel, below( root ).filter( ( n ) => [ 'sc-if', 'sc-else' ].includes( n.tag ) && modes.includes( modeOf( idx, n )?.mode ) ) );
	// What the draft fills or inherits in this view, read off the view opened (lib/composed-read.mjs).
	const drawn = composedValues( looks, [ ...wrap.children.map( ( el ) => ( { element: el, kind: HEADING.test( el.tag ) ? el.tag : [ 'button', 'a' ].includes( el.tag ) || ! /[\p{L}\p{N}]/u.test( el.text ?? '' ) ? null : 'p' } ) ), { element: wrap, kind: null }, { element: card, kind: null } ] );
	notes.push( ...drawn.notes );
	const blocks = wrap.children.map( ( el ) => {
		const words = el.text;
		let node = null;
		if ( HEADING.test( el.tag ) ) {
			const level = settingEnum( db, 'sgs/heading', 'level' ).find( ( v ) => v === el.tag );
			node = blockOf( 'sgs/heading', 'text-content', words, level ? { level } : {} );
			node && styled( node, el );
		} else if ( [ 'button', 'a' ].includes( el.tag ) ) {
			// `?` is the page itself without WooCommerce's flag, so it opens on the sign-in form.
			node = blockOf( 'sgs/button', 'text-content', words );
			const href = node && attrOf( 'sgs/button', 'link-href' );
			href && ( node.attributes[ href ] = '?' );
			node && styled( node, el );
		} else if ( words && ! el.children.length && ! /[\p{L}\p{N}]/u.test( words ) ) {
			node = blockOf( 'sgs/icon', 'icon-emoji', words, { iconSource: 'emoji' } );
			// A glyph the draft gives no colour takes the text's (its shape too, which the glyph inherits from): the block's own default may be its ground's colour.
			const ink = /(^|;)\s*color\s*:/.test( el.attrs.style ?? '' ) ? '' : 'color:inherit;';
			node && styled( node, el, `${ ink && '& .sgs-icon__shape{color:inherit} ' }& .sgs-icon__emoji{${ ink }font-size:inherit;line-height:1}` );
		} else if ( words && ! el.children.length ) {
			node = blockOf( 'sgs/text', 'text-content', words );
			node && styled( node, el );
		}
		node || notes.push( `gap: the new-password-saved screen has a part no block takes (${ el.tag }${ words ? `, ${ JSON.stringify( words ) }` : '' })` );
		return node;
	} ).filter( Boolean );
	// The screen stands beside the account block, which draws the draft's card itself, so the screen takes that card's look.
	const outer = card ? { ...wrap, attrs: { ...wrap.attrs, style: `${ card.attrs.style };${ wrap.attrs.style ?? '' }` } } : wrap;
	const screen = styled( { name: 'sgs/container', attributes: { [ rule ]: RULES.done }, innerBlocks: blocks }, outer, '', { ...drawn.values.get( card ), ...drawn.values.get( wrap ) } );
	// No draft element stands behind these blocks for Fill to read, so their look is the skeleton's own and travels in `decided`.
	decidePaintingSettings( [ screen ], db );
	const fallback = fallbackNote( looks );
	fallback && notes.push( `the new-password-saved screen: ${ fallback }` );
	return { node: screen, notes };
}

// Puts the screen beside the account block, in the card the forms stand in: whether it found it.
export function placeDoneScreen( tree, account, screen ) {
	const list = tree || [];
	const i = list.indexOf( account );
	if ( i >= 0 ) {
		list.splice( i + 1, 0, screen );
		return true;
	}
	return list.some( ( n ) => placeDoneScreen( n.innerBlocks, account, screen ) );
}

// The Show-to rules that cover exactly these views: the whole sign-in pair or every lost-password view the draft draws as one rule.
export function rulesFor( views, drawn ) {
	const rest = new Set( views );
	const out = [];
	for ( const [ group, rule ] of [ [ SIGN_IN, 'account-sign-in' ], [ LOST, 'account-lost' ] ] ) {
		const of = group.filter( ( v ) => drawn.includes( v ) );
		if ( of.length && of.every( ( v ) => rest.has( v ) ) ) {
			out.push( rule );
			of.forEach( ( v ) => rest.delete( v ) );
		}
	}
	return [ ...out, ...[ ...rest ].map( ( v ) => RULES[ v ] ) ];
}

// What each band text says per view: [ { tpl, shown: [ { words, rules } ] } ] and notes. `els` are the surface's inventory elements
// ({ key, srcOwnText, words }). A text with one wording on every view is left alone.
export function modeBandPlan( { els, root, idx, tokens, done = false } ) {
	const plan = [];
	const notes = [];
	const modes = viewModes( root, idx, tokens );
	// The band words the saved screen only where that screen is on the page.
	done || delete modes.done;
	const drawn = Object.keys( modes );
	if ( ! idx || ! modes.signin || drawn.length < 2 ) {
		return { plan, notes };
	}
	for ( const e of els || [] ) {
		const key = holeName( e.srcOwnText );
		const own = key ? wordsInMode( idx, key, modes.signin ) : null;
		// The band holds the words of the view the draft opens on, which is the sign-in view.
		if ( null === own || own !== String( e.words ?? '' ).trim() ) {
			continue;
		}
		const byWords = new Map();
		for ( const view of drawn ) {
			const words = wordsInMode( idx, key, modes[ view ] );
			if ( null === words ) {
				notes.push( `${ e.key }: the draft's ${ view } view gives this text no plain words, so it has none there` );
				continue;
			}
			byWords.set( words, [ ...( byWords.get( words ) || [] ), view ] );
		}
		const unplaced = modesOf( idx, key ).filter( ( m ) => ! Object.values( modes ).includes( m ) ).map( ( m ) => wordsInMode( idx, key, m ) ).filter( ( w ) => w && ! byWords.has( w ) );
		unplaced.length && notes.push( `${ e.key }: the draft words this text ${ unplaced.map( ( w ) => JSON.stringify( w ) ).join( ', ' ) } in a view the site does not have` );
		byWords.size > 1 && plan.push( { tpl: e.key, shown: [ ...byWords ].map( ( [ words, views ] ) => ( { words, rules: rulesFor( views, drawn ) } ) ) } );
	}
	return { plan, notes };
}

// Applies the plan to the tree: { placed, notes }. The node keeps its own words for the sign-in view; a copy beside it takes each other
// wording, one copy per rule.
export function applyModeBand( { tree, plan, db, supported } ) {
	const placed = [];
	const notes = [];
	const visit = ( list ) => {
		for ( let i = 0; i < list.length; i++ ) {
			const node = list[ i ];
			const step = plan.find( ( p ) => p.tpl === node.draftRef?.tpl );
			if ( ! step ) {
				node.innerBlocks?.length && visit( node.innerBlocks );
				continue;
			}
			const attr = boundAttr( db, supported, node.name, 'text-content' );
			const rows = step.shown.flatMap( ( s ) => s.rules.map( ( rule ) => ( { words: s.words, rule, setting: ruleAttr( db, node.name, rule ) } ) ) );
			if ( ! attr || rows.some( ( r ) => ! r.setting ) ) {
				notes.push( `${ step.tpl }: ${ node.name } has no ${ attr ? 'Show-to setting for the account views' : 'words setting' }, so it keeps the sign-in view's words on every view` );
				continue;
			}
			const made = rows.map( ( r, at ) => {
				const n = 0 === at ? node : structuredClone( node );
				return [ n, r ];
			} );
			for ( const [ n, r ] of made ) {
				n.attributes = { ...( n.attributes || {} ), [ attr ]: n === node ? n.attributes?.[ attr ] : r.words, [ r.setting ]: r.rule };
				placed.push( { at: step.tpl, block: n.name, attribute: r.setting, rule: r.rule, words: r.words } );
			}
			list.splice( i + 1, 0, ...made.slice( 1 ).map( ( [ n ] ) => n ) );
			i += made.length - 1;
		}
	};
	visit( tree || [] );
	return { placed, notes };
}
