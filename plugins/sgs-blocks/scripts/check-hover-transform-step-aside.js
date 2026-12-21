#!/usr/bin/env node
'use strict';

/**
 * check-hover-transform-step-aside.js: a block's built-in hover transform steps aside for the motion panel's hover movement.
 *
 * The universal motion panel (`sgsMotion`) writes an element's hover growth, lift and turn through the individual CSS
 * properties `scale`, `translate` and `rotate`, and marks the element `data-sgs-mh-scale`, `data-sgs-mh-move` and
 * `data-sgs-mh-rotate` (Sgs_Motion_Emitter::hover_part_markers). A stylesheet's own `:hover { transform: ... }` on the
 * same element composes with those properties instead of being replaced by them, so an arrow with a built-in
 * `scale(1.05)` and a motion hover scale of 1.1 grows by 1.155. This lists every `:hover` rule in
 * `src/blocks/<block>/style.css` that sets a transform on an element the motion panel can target (the block root, or a
 * part in `supports.sgs.elements` that is not marked `"motion": false`) and carries no step-aside: a
 * `[data-sgs-mh-...]` condition in the rule's own selector, or a transform written through a custom property that a
 * `[data-sgs-mh-...]` rule in the same file empties (the `.sgs-button` and `.sgs-post-grid__card` convention).
 *
 * A pseudo-element subject (`::before`) is judged by its owner element, whose markers it must read. Rules whose transform is `none`, or only returns an element to rest, are skipped.
 *
 * Usage (from plugins/sgs-blocks): node scripts/check-hover-transform-step-aside.js --check
 *                                  node scripts/check-hover-transform-step-aside.js --self-test
 *
 * @package SGS\Blocks
 */

const fs = require( 'fs' );
const path = require( 'path' );

const BLOCKS_DIR = path.join( __dirname, '..', 'src', 'blocks' );
const MARKER = 'data-sgs-mh-';
/** A transform that only returns an element to rest (a reveal's `translateY( 0 )`, `scale( 1 )`) moves nothing the motion panel could double. */
const IDENTITY = /^(?:(?:translate[XYZ]?|scale[XYZ]?)\(\s*[01]?(?:px|%)?\s*(?:,\s*[01]?(?:px|%)?\s*)*\)\s*)+$/;

/** Replace every balanced `( ... )` group by nothing, so `:where( ... )` and `:not( ... )` leave only the compound itself. */
function withoutParens( text ) {
	let depth = 0;
	let out = '';
	for ( const ch of text ) {
		if ( '(' === ch ) {
			depth++;
		} else if ( ')' === ch ) {
			depth = Math.max( 0, depth - 1 );
		} else if ( 0 === depth ) {
			out += ch;
		}
	}
	return out;
}

/** Split a selector list at its top-level commas. */
function splitList( selector ) {
	const parts = [];
	let depth = 0;
	let current = '';
	for ( const ch of selector ) {
		if ( '(' === ch || '[' === ch ) {
			depth++;
		} else if ( ')' === ch || ']' === ch ) {
			depth--;
		}
		if ( ',' === ch && 0 === depth ) {
			parts.push( current );
			current = '';
		} else {
			current += ch;
		}
	}
	parts.push( current );
	return parts.map( ( p ) => p.trim() ).filter( Boolean );
}

/** A selector that is wholly `:where( a, b )` or `:is( a, b )` (a zero-specificity group) as the selectors inside it. */
function unwrapGroups( complex ) {
	const m = complex.match( /^:(?:where|is)\(([\s\S]*)\)$/ );
	if ( ! m || withoutParens( complex ).trim() !== ':where' && withoutParens( complex ).trim() !== ':is' ) {
		return [ complex ];
	}
	return splitList( m[ 1 ] ).flatMap( unwrapGroups );
}

/** The last compound of one complex selector (the element the rule styles), split at its top-level combinators. */
function lastCompound( complex ) {
	let depth = 0;
	let start = 0;
	for ( let i = 0; i < complex.length; i++ ) {
		const ch = complex[ i ];
		if ( '(' === ch || '[' === ch ) {
			depth++;
		} else if ( ')' === ch || ']' === ch ) {
			depth--;
		} else if ( 0 === depth && /[\s>+~]/.test( ch ) ) {
			start = i + 1;
		}
	}
	return complex.slice( start ).trim();
}

function classesOf( compound ) {
	return [ ...withoutParens( compound ).matchAll( /\.([A-Za-z0-9_-]+)/g ) ].map( ( m ) => m[ 1 ] );
}

/** The classes the motion panel can target in one block: its root, and every part that is not marked `"motion": false`. */
function motionTargetClasses( dir, blockJson ) {
	const elements = blockJson?.supports?.sgs?.elements ?? {};
	const classes = new Set( [ `sgs-${ dir }`, `wp-block-sgs-${ dir }` ] );
	for ( const [ key, spec ] of Object.entries( elements ) ) {
		if ( spec && false === spec.motion ) {
			continue;
		}
		classes.add( `sgs-${ dir }__${ key }` );
		classes.add( `${ dir }__${ key }` );
		for ( const field of [ 'selector', 'motionSelector' ] ) {
			if ( spec && 'string' === typeof spec[ field ] ) {
				for ( const complex of splitList( spec[ field ] ) ) {
					classesOf( lastCompound( complex ) ).forEach( ( c ) => classes.add( c ) );
				}
			}
		}
	}
	return classes;
}

/** `[ { selector, body } ]` for every style rule, comments removed; at-rule headers are skipped, their inner rules kept. */
function rulesOf( css ) {
	const clean = css.replace( /\/\*[\s\S]*?\*\//g, '' );
	return [ ...clean.matchAll( /([^{}@]+)\{([^{}]*)\}/g ) ].map( ( m ) => ( { selector: m[ 1 ].trim(), body: m[ 2 ] } ) );
}

/** The custom properties a `[data-sgs-mh-...]` rule of this stylesheet declares (the step-aside variables). */
function emptiedByMarker( rules ) {
	const names = new Set();
	for ( const rule of rules ) {
		if ( rule.selector.includes( MARKER ) ) {
			for ( const m of rule.body.matchAll( /(--[A-Za-z0-9_-]+)\s*:/g ) ) {
				names.add( m[ 1 ] );
			}
		}
	}
	return names;
}

/**
 * @param {string} dir       Block directory name (`testimonial-slider`).
 * @param {Object} blockJson Parsed block.json.
 * @param {string} css       The block's style.css.
 * @return {string[]} One message per hover transform on a motion target with no step-aside.
 */
function problems( dir, blockJson, css ) {
	const targets = motionTargetClasses( dir, blockJson );
	const rules = rulesOf( css );
	const variables = emptiedByMarker( rules );
	const found = [];
	for ( const rule of rules ) {
		const decl = rule.body.match( /(?:^|[;\s])transform\s*:\s*([^;]+)/ );
		if ( ! decl || /^none\s*(!important)?$/.test( decl[ 1 ].trim() ) || IDENTITY.test( decl[ 1 ].trim() ) ) {
			continue;
		}
		const used = [ ...decl[ 1 ].matchAll( /var\(\s*(--[A-Za-z0-9_-]+)/g ) ].map( ( m ) => m[ 1 ] );
		const viaVariable = used.some( ( name ) => variables.has( name ) );
		for ( const complex of splitList( rule.selector ).flatMap( unwrapGroups ) ) {
			if ( ! complex.includes( ':hover' ) ) {
				continue;
			}
			const compound = lastCompound( complex );
			// A pseudo-element's own transform composes with the one its owner takes from the panel, so its owner is the target.
			if ( ! classesOf( compound.split( '::' )[ 0 ] ).some( ( c ) => targets.has( c ) ) ) {
				continue;
			}
			if ( compound.includes( MARKER ) || viaVariable ) {
				continue;
			}
			found.push( `${ dir }: ${ complex.replace( /\s+/g, ' ' ) } { transform: ${ decl[ 1 ].trim() } }` );
		}
	}
	return found;
}

function check() {
	const found = [];
	for ( const dir of fs.readdirSync( BLOCKS_DIR ).sort() ) {
		const jsonFile = path.join( BLOCKS_DIR, dir, 'block.json' );
		const cssFile = path.join( BLOCKS_DIR, dir, 'style.css' );
		if ( fs.existsSync( jsonFile ) && fs.existsSync( cssFile ) ) {
			found.push( ...problems( dir, JSON.parse( fs.readFileSync( jsonFile, 'utf8' ) ), fs.readFileSync( cssFile, 'utf8' ) ) );
		}
	}
	if ( found.length ) {
		console.error( `[hover-transform-step-aside] ${ found.length } built-in hover transform(s) on a motion target with no step-aside:` );
		found.forEach( ( f ) => console.error( `  ${ f }` ) );
		console.error( 'Add `:where(:not([data-sgs-mh-scale]))` (or -move / -rotate, whichever the transform carries) to the hover selector.' );
		return 1;
	}
	console.log( '[hover-transform-step-aside] every built-in hover transform on a motion target steps aside for the motion hover.' );
	return 0;
}

function selfTest() {
	const block = { supports: { sgs: { elements: { arrow: {}, dot: { motion: false }, icon: { selector: '.x-block__glyph' }, box: { isWrapper: true } } } } };
	const arrow = '.x-block__arrow:hover { transform: scale(1.05); }';
	const cases = [
		[ 'a part with a built-in hover scale and no step-aside is found', problems( 'x-block', block, arrow ).length === 1 ],
		[ 'the same rule with a data-sgs-mh-scale condition passes', problems( 'x-block', block, '.x-block__arrow:hover:where(:not([data-sgs-mh-scale])) { transform: scale(1.05); }' ).length === 0 ],
		[ 'a transform written through a variable that a marker rule empties passes', problems( 'x-block', block, '.x-block__arrow:hover { transform: var(--x-lift, translateY(-4px)); } .x-block__arrow[data-sgs-mh-move] { --x-lift: ; }' ).length === 0 ],
		[ 'a part marked motion false is not a target', problems( 'x-block', block, '.x-block__dot:hover { transform: scale(1.2); }' ).length === 0 ],
		[ 'a part found through its declared selector is a target', problems( 'x-block', block, '.x-block__glyph:hover { transform: scale(1.2); }' ).length === 1 ],
		[ 'the block root is a target', problems( 'x-block', block, '.sgs-x-block.is-on:hover { transform: scale(1.2); }' ).length === 1 ],
		[ 'a pseudo-element of a target is found through its owner', problems( 'x-block', block, '.x-block__arrow:hover::before { transform: scale(1.2); }' ).length === 1 ],
		[ 'a pseudo-element of a non-target is skipped', problems( 'x-block', block, '.x-block__dot:hover::before { transform: scale(1.2); }' ).length === 0 ],
		[ 'transform none is skipped', problems( 'x-block', block, '.x-block__arrow:hover { transform: none; }' ).length === 0 ],
		[ 'the subject is the last compound, not the hovered ancestor', problems( 'x-block', block, '.x-block__arrow:hover .x-block__plain { transform: scale(1.2); }' ).length === 0 ],
		[ 'a :where group is read member by member', problems( 'x-block', block, ':where( .x-block__arrow:hover, .x-block__plain:hover ) { transform: scale(1.2); }' ).length === 1 ],
		[ 'a reset to rest is skipped', problems( 'x-block', block, '.x-block__arrow:hover { transform: translateY( 0 ); }' ).length === 0 ],
		[ 'a rule inside a media query is read', problems( 'x-block', block, '@media (min-width: 1px) { .x-block__arrow:hover { transform: scale(1.2); } }' ).length === 1 ],
	];
	cases.forEach( ( [ label, ok ] ) => console.log( `${ ok ? 'ok  ' : 'FAIL' } ${ label }` ) );
	return cases.every( ( [ , ok ] ) => ok ) ? 0 : 1;
}

if ( require.main === module ) {
	const arg = process.argv[ 2 ];
	if ( '--self-test' === arg ) {
		process.exit( selfTest() );
	} else if ( '--check' === arg ) {
		process.exit( check() );
	} else {
		console.error( 'Usage: node scripts/check-hover-transform-step-aside.js --check | --self-test' );
		process.exit( 2 );
	}
}

module.exports = { problems, motionTargetClasses };
