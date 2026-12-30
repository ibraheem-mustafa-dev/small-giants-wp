// A site's register may say that a draft text colour is not copied and which colour is written in its place (Spec 48 FR-48-137): an entry
// holding `textColour: { notCopied: [ colour ], written: colour }`. It rules the colour of words alone: backgrounds, borders, lines,
// outlines, icon fills and shadows in the same colour keep the draft's. The route applies it to what it reads off the draft, before any
// writer looks, and the checks count a row it rules as agreed.
import { parseColour } from '../../computed-route/lib/normalise.mjs';

// The `property` of a register entry holding `textColour`.
const TEXT_COLOUR = 'text-colour';
// The keys of a read that hold the colour of words.
const TEXT_KEYS = new Set( [ 'color', 'ownColour' ] );
// A field draws the words typed into it, so it holds words though it holds none yet.
const FIELD = /^(input|select|textarea)$/i;

// A colour as one comparable string; a `var()` is its fallback. null for anything that is no literal colour.
const key = ( v ) => {
	const fallback = String( v ?? '' ).trim().match( /^var\(\s*--[\w-]+\s*,(.*)\)$/ );
	const c = parseColour( fallback ? fallback[ 1 ].trim() : v ?? '' );
	return c ? `${ c.r },${ c.g },${ c.b },${ c.a }` : null;
};

// What is wrong with an entry's `textColour`, one line each.
export function textColourProblems( entry ) {
	const t = entry.textColour;
	if ( undefined === t ) {
		return [];
	}
	const out = [];
	if ( ! Array.isArray( t?.notCopied ) || ! t.notCopied.length || t.notCopied.some( ( c ) => null === key( c ) ) ) {
		out.push( `entry ${ entry.id } textColour.notCopied must be a non-empty list of colours` );
	}
	if ( null === key( t?.written ) ) {
		out.push( `entry ${ entry.id } textColour.written must be a colour` );
	}
	// No CSS property is named so: a reader matching entries by property never takes this one for an agreed colour difference.
	if ( TEXT_COLOUR !== entry.property || '*' !== entry.node ) {
		out.push( `entry ${ entry.id } holds textColour, so its property must be "${ TEXT_COLOUR }" and its node "*"` );
	}
	return out;
}

// The register's entries as one lookup: the computed colour written in place of each colour not copied. null when none rules.
export function textColourRuling( entries ) {
	const map = new Map();
	for ( const { textColour } of entries.filter( ( e ) => e.textColour ) ) {
		const c = parseColour( textColour.written );
		const written = 1 === c.a ? `rgb(${ c.r }, ${ c.g }, ${ c.b })` : `rgba(${ c.r }, ${ c.g }, ${ c.b }, ${ c.a })`;
		textColour.notCopied.forEach( ( colour ) => map.set( key( colour ), written ) );
	}
	return map.size ? map : null;
}

// Whether an entry holding `textColour` rules a compared row: the words' colour, the draft's one not copied, the page's the one written.
export function rulesTextColour( entry, { property, draft, live } ) {
	return 'color' === property && entry.textColour.notCopied.some( ( c ) => key( c ) === key( draft ) ) && key( entry.textColour.written ) === key( live );
}

// A generated layer draws words only where its content is a quoted string with something in it.
const wordless = ( name, layer ) => /^::(before|after)$/.test( name ) && ! /^(["']).+\1$/s.test( String( layer?.content ?? '' ) );

// Rewrites every text colour not copied inside one object of read looks, in place. Returns how many values changed.
export function recolourLooks( value, ruling ) {
	let changed = 0;
	if ( ! ruling || ! value || 'object' !== typeof value ) {
		return changed;
	}
	for ( const [ name, held ] of Object.entries( value ) ) {
		if ( wordless( name, held ) ) {
			continue;
		}
		if ( ! TEXT_KEYS.has( name ) ) {
			changed += recolourLooks( held, ruling );
			continue;
		}
		// One value, or a width sweep's [ { width, value } ].
		for ( const [ holder, at ] of Array.isArray( held ) ? held.map( ( step ) => [ step, 'value' ] ) : [ [ value, name ] ] ) {
			const written = ruling.get( key( holder[ at ] ) );
			if ( written ) {
				holder[ at ] = written;
				changed++;
			}
		}
	}
	return changed;
}

// Applies the ruling to lib/fill-read.mjs::readDraft's answer. An element that holds no words (`textless`) keeps its colour: there
// the colour paints an icon or a shape. Returns how many values changed.
export function recolourDraftRead( read, ruling ) {
	if ( ! ruling ) {
		return 0;
	}
	let changed = 0;
	const silent = new Set();
	for ( const [ width, snaps ] of Object.entries( read.widths ?? {} ) ) {
		for ( const [ id, snap ] of Object.entries( snaps ) ) {
			if ( snap.textless && ! FIELD.test( snap.tag ?? '' ) ) {
				silent.add( id );
				continue;
			}
			const ruled = ruling.get( key( snap.styles?.color ) );
			changed += recolourLooks( snap, ruling );
			// A colour the draft writes as a token is no longer that token's.
			if ( ruled ) {
				const declared = read.declared?.[ width ]?.[ id ];
				declared?.color && ( declared.color = ruled );
				delete read.declaredWritten?.[ width ]?.[ id ]?.color;
			}
		}
	}
	const byId = [ read.sweep, ...[ read.declared, read.declaredWritten ].flatMap( ( m ) => Object.values( m ?? {} ) ), ...Object.values( read.states ?? {} ).map( ( s ) => s?.looks ) ];
	for ( const map of byId ) {
		for ( const [ id, held ] of Object.entries( map ?? {} ) ) {
			changed += silent.has( id ) ? 0 : recolourLooks( held, ruling );
		}
	}
	return changed;
}

// Applies the ruling to lib/part-look-run.mjs::readParts' answer, `{ part: { width: [ instance ] } }`. Returns how many values changed.
export function recolourPartReads( reads, ruling ) {
	if ( ! ruling ) {
		return 0;
	}
	const instances = Object.values( reads ?? {} ).flatMap( ( byWidth ) => Object.values( byWidth ).flat() );
	return instances.reduce( ( changed, i ) => changed + ( '' === i.text && ! i.value && ! i.hint && ! FIELD.test( i.tag ?? '' ) ? 0 : recolourLooks( i, ruling ) ), 0 );
}

// A hint row's value is the placeholder's colour and opacity, "rgb(1, 2, 3) 1": the colour, and the opacity the ruling leaves alone.
const HINT = /^(.*\))\s+(\S+)$/;

// Splits the rows of the page comparison (lib/visitor-diff.mjs::diffReadings) into the differences and those the register's text
// colours rule: a word's or a field's colour, and a field's hint.
export function splitRuled( rows, entries ) {
	const held = entries.filter( ( e ) => e.textColour );
	const one = ( draft, live ) => held.some( ( e ) => rulesTextColour( e, { property: 'color', draft, live } ) );
	const ruled = ( r ) => {
		if ( 'words' !== r.kind && 'field' !== r.kind ) {
			return false;
		}
		if ( 'colour' === r.what ) {
			return one( r.draft, r.clone );
		}
		const [ d, c ] = 'hint' === r.what ? [ String( r.draft ).match( HINT ), String( r.clone ).match( HINT ) ] : [];
		return !! d && !! c && d[ 2 ] === c[ 2 ] && one( d[ 1 ], c[ 1 ] );
	};
	return { rows: rows.filter( ( r ) => ! ruled( r ) ), agreed: rows.filter( ruled ) };
}
