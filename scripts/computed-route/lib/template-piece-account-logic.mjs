// What the account page's piece reads from a draft's logic (renderVals) rather than from its template (Spec 48 FR-48-87;
// lib/template-piece-account.mjs; lib/template-piece-account-read.mjs). Two facts the template alone does not carry:
//   - which signed-in panel is the Orders tab: a panel shown by a test `<state>.<prop> === '<value>'` that a second panel
//     shares and narrows with the opposite sides of one flag (`&& !od` for the list, `&& !!od` for one order opened): the list
//     with an order opened from it. Told by that pair, never by the tab's id or its words;
//   - the words a page band shows in one view of the sign-in draft: the band's heading (and the eyebrow above it) is one logic
//     value read from a table of words per mode (`copy = { forgot: [eyebrow, title], … }[mode]`), and a panel's condition
//     tests that mode (`mode === 'forgot'`); the words of the mode whose panel is the lost-password request (a form with an
//     email field and no password field) are the lost-password view's header.
import { splitDraft, parseLogic, classMethod, keyName, isFn } from './intake-ast.mjs';
import { renderValue } from './template-piece-account-greeting.mjs';

// A draft file's parsed logic, or null when it has none or it does not parse.
export function logicOf( text ) {
	try {
		const cut = splitDraft( String( text ?? '' ) );
		return cut.logic.trim() ? parseLogic( cut.logic, cut.logicLine ) : null;
	} catch {
		return null;
	}
}

const literal = ( n ) => ( 'StringLiteral' === n?.type ? n.value : null );
const isMember = ( n ) => 'MemberExpression' === n?.type && ! n.computed;
const flagOf = ( n ) => {
	if ( 'Identifier' === n?.type ) {
		return { flag: n.name, yes: true };
	}
	if ( 'UnaryExpression' === n?.type && '!' === n.operator ) {
		const inner = flagOf( n.argument );
		return inner ? { flag: inner.flag, yes: ! inner.yes } : null;
	}
	return null;
};

// What a render value tests: { prop, value, flag, yes } for `x.prop === 'value'` (flag null) or `… && <flag test>`; else null.
export function stateTest( node ) {
	if ( 'LogicalExpression' === node?.type && '&&' === node.operator ) {
		const base = stateTest( node.left );
		const f = flagOf( node.right );
		return base && ! base.flag && f ? { ...base, ...f } : null;
	}
	if ( 'BinaryExpression' === node?.type && '===' === node.operator ) {
		const [ read, value ] = isMember( node.left ) ? [ node.left, node.right ] : [ node.right, node.left ];
		return isMember( read ) && null !== literal( value ) ? { prop: read.property.name, value: literal( value ), flag: null, yes: true } : null;
	}
	return null;
}

export const holeName = ( value ) => /^\s*\{\{\s*([A-Za-z_$][\w$]*)\s*\}\}\s*$/.exec( String( value ?? '' ) )?.[ 1 ] ?? null;

// The list panel of an orders pair among `panels` (template nodes of conditions): the panel whose test another panel shares
// with the opposite side of one flag. { panel, detail } or null when no such pair, or more than one.
export function ordersPanel( idx, panels ) {
	if ( ! idx ) {
		return null;
	}
	const tests = panels.map( ( panel ) => ( { panel, test: stateTest( renderValue( idx, holeName( panel.attrs.value ) ) ) } ) ).filter( ( t ) => t.test?.flag );
	const pairs = tests.filter( ( t ) => ! t.test.yes ).flatMap( ( list ) => tests.filter( ( d ) => d.test.yes && d.test.prop === list.test.prop && d.test.value === list.test.value && d.test.flag === list.test.flag ).map( ( d ) => ( { panel: list.panel, detail: d.panel } ) ) );
	return 1 === pairs.length ? pairs[ 0 ] : null;
}

// The words a render value `table[mode][slot]` takes in one mode: the table is a local `x = { mode: [ words, … ], … }[modeVar]`
// in renderVals, the value `x[slot]`. null when the value is not that shape or the mode's entry is not plain words.
export function wordsInMode( idx, key, mode ) {
	const v = renderValue( idx, key );
	const rv = classMethod( idx, 'renderVals' );
	const fn = rv && ( isFn( rv ) ? rv : rv.value );
	if ( ! fn || 'MemberExpression' !== v?.type || ! v.computed || 'Identifier' !== v.object.type || 'NumericLiteral' !== v.property.type ) {
		return null;
	}
	const decl = idx.all.find( ( n ) => 'VariableDeclarator' === n.type && n.id?.name === v.object.name && n.start >= fn.start && n.end <= fn.end );
	const table = decl?.init;
	if ( 'MemberExpression' !== table?.type || ! table.computed || 'ObjectExpression' !== table.object.type || 'Identifier' !== table.property.type ) {
		return null;
	}
	const entry = table.object.properties.find( ( p ) => 'ObjectProperty' === p.type && keyName( p ) === mode )?.value;
	return 'ArrayExpression' === entry?.type ? literal( entry.elements[ v.property.value ] ) : null;
}

// The mode a panel's condition tests (`mode === 'forgot'` → { modeVar: 'mode', mode: 'forgot' }), or null.
export function modeOf( idx, panel ) {
	const v = renderValue( idx, holeName( panel.attrs.value ) );
	if ( 'BinaryExpression' !== v?.type || '===' !== v.operator ) {
		return null;
	}
	const [ read, value ] = 'Identifier' === v.left.type ? [ v.left, v.right ] : [ v.right, v.left ];
	return 'Identifier' === read.type && null !== literal( value ) ? { modeVar: read.name, mode: literal( value ) } : null;
}
