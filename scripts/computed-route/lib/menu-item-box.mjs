// A menu item's box (`.sgs-nav-bar-menu__box`, `.sgs-nav-drawer-menu__box`) owns its padding, fill, border, line, height and
// opacity. The box is the item's link itself, or the wrapper round the link and its arrow toggle, so a scoped rule on the
// link reaches only part of an item with an arrow: a rule for one of those properties goes on the box. Text properties stay
// on the link.
const BOX_PROPS = /^(padding|border|background|min-height|box-shadow|opacity)(-|$)/;

// `…__item(:nth-of-type(n)) [> wrappers] > …__link`: the item, then the path through its wrappers to its link.
const ITEM_LINK = /(\.sgs-nav-(bar|drawer)-menu__item(?::nth-[a-z-]+\(\d+\))?)(?:\s*>\s*\.sgs-nav-\2-menu__[\w-]+)*\s*>\s*\.sgs-nav-\2-menu__link$/;
const BARE_LINK = /\.sgs-nav-(bar|drawer)-menu__link$/;

// The selector of the item's box for a slot that ends on a menu link; any other slot comes back as it is.
export const menuBoxSlot = ( slot ) => ( ITEM_LINK.test( slot ) ? slot.replace( ITEM_LINK, '$1 .sgs-nav-$2-menu__box' ) : slot.replace( BARE_LINK, '.sgs-nav-$1-menu__box' ) );

// The slot a scoped rule for `prop` goes on.
export const ruleSlot = ( slot, prop ) => ( BOX_PROPS.test( prop ) ? menuBoxSlot( slot ) : slot );

// A declaration of a link's rule that the box draws: the box properties, its height, and `position: relative` (which on a
// link with an arrow confines the hit area the link stretches over its box).
const boxDecl = ( decl ) => {
	const [ prop, ...value ] = decl.split( ':' ).map( ( s ) => s.trim() );
	return BOX_PROPS.test( prop ) || 'height' === prop || ( 'position' === prop && /^relative(\s*!important)?$/.test( value.join( ':' ) ) );
};

// Splits `text` on `separator` outside brackets.
const splitOutside = ( text, separator ) => {
	const parts = [ '' ];
	let depth = 0;
	for ( const c of text ) {
		depth += '(['.includes( c ) ? 1 : ')]'.includes( c ) ? -1 : 0;
		if ( c === separator && 0 === depth ) {
			parts.push( '' );
		} else {
			parts[ parts.length - 1 ] += c;
		}
	}
	return parts;
};

// A qualifier of a compound selector: an attribute, a class or a pseudo-class with its argument.
const QUALIFIER = /\[[^\]]*\]|\.[\w-]+|:[\w-]+(?:\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))?/g;
// The box is hovered and pressed with its link, and a negation or `:where()` guard reads the same on either.
const SHARED = /^(:hover|:where|:not|\.sgs-pressed)/;
// `<path> <menu link><qualifiers><pseudo-element>`, the link being what the rule styles.
const SUBJECT = /^(.*?)\.sgs-nav-(bar|drawer)-menu__link(?![\w-])((?:\[[^\]]*\]|\.[\w-]+|:(?!:)[\w-]+(?:\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))?)*)(::?(?:before|after))?$/;

// One selector moved from a menu link to the item's box, or null where its subject is no menu link.
const boxSelector = ( selector ) => {
	const m = SUBJECT.exec( selector );
	if ( ! m ) {
		return null;
	}
	const [ , path, menu, qualifiers, pseudo = '' ] = m;
	const own = ( qualifiers.match( QUALIFIER ) || [] ).map( ( q ) => ( SHARED.test( q ) ? q : `:is(${ q }, :has(> ${ q }))` ) ).join( '' );
	const box = `.sgs-nav-${ menu }-menu__box`;
	// The path already passes through the box: the box is the subject.
	const through = new RegExp( `${ box.replace( '.', '\\.' ) }([^\\s>+~]*)\\s*>\\s*$` ).exec( path );
	if ( through ) {
		return `${ path.slice( 0, through.index ) }${ box }${ through[ 1 ] }${ own }${ pseudo }`;
	}
	// A bar item with an arrow holds its box inside a wrapper, so the box is found anywhere in the item; a drawer row's path
	// names the plain row or the accordion row it means.
	const moved = 'bar' === menu ? menuBoxSlot( `${ path }.sgs-nav-bar-menu__link` ) : `${ path }${ box }`;
	return `${ moved }${ own }${ pseudo }`;
};

// Scoped CSS with every rule for something a menu item's box draws (its line, fill, border, padding, height) selecting the
// box, whatever pass composed the selector; words and the parts inside the link stay on the link.
export const onItemBoxes = ( css ) => css.replace( /(\s*)([^{}]*[^{}\s])(\s*)\{([^{}]*)\}/g, ( rule, lead, selectors, gap, body ) => {
	const list = splitOutside( selectors, ',' ).map( ( s ) => s.trim() );
	const boxed = list.map( boxSelector );
	if ( boxed.every( ( b ) => null === b ) || /background-clip\s*:\s*text/.test( body ) ) {
		return rule;
	}
	const decls = splitOutside( body, ';' ).map( ( d ) => d.trim() ).filter( Boolean );
	// A link's pseudo-element rule is the line or fill the box draws, so it moves whole.
	const moves = ( i ) => ( /::?(before|after)$/.test( list[ i ] ) ? decls : decls.filter( boxDecl ) );
	if ( boxed.every( ( b, i ) => null === b || ! moves( i ).length ) ) {
		return rule;
	}
	const groups = new Map();
	const put = ( selector, ds ) => ds.length && groups.set( ds.join( '; ' ), [ ...( groups.get( ds.join( '; ' ) ) || [] ), selector ] );
	list.forEach( ( s, i ) => ( null === boxed[ i ] ? put( s, decls ) : put( boxed[ i ], moves( i ) ) ) );
	list.forEach( ( s, i ) => null !== boxed[ i ] && put( s, decls.filter( ( d ) => ! moves( i ).includes( d ) ) ) );
	return lead + [ ...groups ].map( ( [ ds, sels ] ) => `${ sels.join( ', ' ) } { ${ ds }; }` ).join( ' ' );
} );
