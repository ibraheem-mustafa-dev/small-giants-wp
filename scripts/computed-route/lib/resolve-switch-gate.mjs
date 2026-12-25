// The tie rule for settings that paint one element and the way a switch of the block draws it (lib/resolve.mjs::resolve). A block
// that draws a part only while one of its settings is on (a burger that scrolls off screen and returns as a fixed chip, drawn once
// `triggerDetach` is on) gives that mode its own settings beside the ordinary ones, and its stored selector says so: the mode's
// class (`.x__detach`) sits on an element above the part. The site look names such a class an undrawn part (`undrawnParts`: a
// class of the block's own that no render of the default look draws, with the settings the record places on it). A setting gated
// this way paints nothing on a node whose switches are not on, so in a tie it is no candidate; the draft's own node says whether
// the mode is on. Never a block, setting or class name: the record's rows and the look decide.
const classesOf = ( text ) => [ ...String( text ?? '' ).replace( /:(?:not|is|where|has)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, '' ).matchAll( /\.([A-Za-z0-9_-]+)/g ) ].map( ( m ) => m[ 1 ] );

// The switches a setting is gated by, as groups of settings of which any one turns the mode on (gates: the look's `undrawnParts`,
// { class: [ setting ] }): a group for every mode class that
// sits on an element above the part in each of the setting's rows. A setting that is itself one of a mode's switches, and a row
// whose rows sit on the mode's own element, are not gated by it. compoundsOf: setting-record.mjs::compounds.
export function gatedByOf( name, rows, gates, compoundsOf ) {
	const groups = [];
	for ( const [ cls, switches ] of Object.entries( gates ) ) {
		if ( switches.includes( name ) || ! rows.length ) {
			continue;
		}
		const above = ( r ) => {
			const comps = compoundsOf( r.selector );
			const own = String( r.part ?? '' ).split( '::' )[ 0 ].trim();
			if ( ! comps?.length || ! own || /\s/.test( own ) || 'ROOT' === own ) {
				return false;
			}
			const at = comps.map( ( c ) => classesOf( c.text ).includes( own ) ).lastIndexOf( true );
			return at > 0 && comps.slice( 0, at ).some( ( c ) => classesOf( c.text ).includes( cls ) );
		};
		if ( rows.every( above ) ) {
			groups.push( switches );
		}
	}
	return groups;
}

// Whether a stored switch value is on: a tier object is on when any device is on; an empty value, `off`, `inherit` and a false
// or zero are off.
const OFF = new Set( [ '', 'off', 'inherit', 'false', 'none', '0' ] );
export function switchOn( value ) {
	if ( undefined === value || null === value ) {
		return false;
	}
	if ( Array.isArray( value ) ) {
		return value.some( switchOn );
	}
	if ( 'object' === typeof value ) {
		return Object.values( value ).some( switchOn );
	}
	return ! ( false === value || 0 === value || OFF.has( String( value ).trim().toLowerCase() ) );
}

// The tied rows (attr_name) of the mode the node draws, or `rows` unchanged when none would remain. settings: the record's entries;
// current: the node's attributes; defaultOf( attr ): a setting's stored default. The record lists beside
// the setting that turns a mode on the ones the mode's rule also needs while they hold their default (a burger shown, a collapse
// width): they are on in every node, so only the settings that are off by default decide whether the node is in the mode, and a
// group of switches with none is on. declaredOf( attr ): a switch the block declares on the setting itself (block.json `gatedBy`),
// for a mode that prints no class of its own (a row pinned per device).
export function inSwitchedMode( rows, { settings, current = {}, defaultOf = () => undefined, declaredOf = () => undefined } ) {
	const drawn = rows.filter( ( r ) => [ ...( settings?.[ r.attr_name ]?.gatedBy || [] ), ...( declaredOf( r.attr_name ) ? [ [ declaredOf( r.attr_name ) ] ] : [] ) ].every( ( group ) => {
		const deciding = group.filter( ( a ) => ! switchOn( defaultOf( a ) ) );
		return ! deciding.length || deciding.some( ( a ) => switchOn( current[ a ] ) );
	} ) );
	return drawn.length ? drawn : rows;
}
