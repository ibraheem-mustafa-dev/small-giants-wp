// The settings one element's block takes from the draft element (Spec 48 §3.4, split out of
// lib/skeleton-propose.mjs::proposeSkeleton): `contentAttrs` the content, identity and structure settings (a skeleton holds
// no style value, R-47-10) with the handover notes for what no setting can hold, and `carriedAttrs` the ids the build holds
// for the element's block (a logo block's Source, a menu block's `ref`).
// The factory takes the writer's shared context (`ctx`).
import { trailingIcons } from './skeleton-trailing-icons.mjs';
import { itemTones } from './skeleton-item-tones.mjs';
import { blockMediaSlots } from './media/slots.mjs';
import { itemSource } from './media/write.mjs';
import { NO_PAINT_SQL } from './db.mjs';
import { LOGO_HANDOVER } from './skeleton-write-units.mjs';
import { absorbedInto } from './skeleton-write-record.mjs';
import { templateOf, templateOfRecord } from './motion-behaviour-settings.mjs';
import { escText } from './skeleton-inline-flow.mjs';
import { weighedParts, weightSettings } from './skeleton-inline-weight.mjs';
import { alignOwnWords } from './skeleton-text-anchors.mjs';
import { FORMAT_TAG, formatOfTag, settingFormats } from './inline-text.mjs';
import { REPO } from './skeleton-facts.mjs';
import { handlerOf, linkWrite, nowhereRow, ownHandler } from './draft-link.mjs';
import { makeClock, timeTextRanges } from './skeleton-clock.mjs';
import { hoursLineLayout } from './skeleton-hours-layout.mjs';
import fs from 'fs';
import path from 'path';
import { decodeEntities, loadDraft } from './intake-ast.mjs';
import { declared as declaredRaw } from './skeleton-rules.mjs';
import { draftTokenLookup, handoffOf } from './draft-tokens.mjs';
import { ALL_TEXT_CAP } from './skeleton-model.mjs';
import { disabledLabels, surfaceMenus } from './site-build-menus.mjs';

// The words a draft's copyright line prints before its © mark (sgs/business-info prints `{copyrightPrefix} © {year} {line}`):
// "Copyright © 2026 Acme" gives "Copyright", "© 2026 Acme" gives "" (the block then omits the word). A line with no mark
// ("(c)" counts as one) reads its year as the mark, and a line with neither gives "". The words are a prefix only when
// they are a short run of words (PREFIX_WORDS at most, letters only) that does not hold the site name, the name the Site
// Info line prints after the year; anything else ("Acme Foods 1998 - 2026", "Acme Ltd, est. 2005. © 2026") gives "" and
// the words as `leftover`, so the name is never printed twice. Returns { prefix, leftover }.
export const PREFIX_WORDS = 3;
export function copyrightPrefixParts( text, siteName = null ) {
	const t = String( text ?? '' ).replace( /\s+/g, ' ' ).trim();
	const mark = /©|&copy;|\(c\)/i.exec( t ) ?? /\b(?:19|20)\d{2}\b/.exec( t );
	const words = mark ? t.slice( 0, mark.index ).trim() : '';
	const name = String( siteName ?? '' ).replace( /\s+/g, ' ' ).trim().toLowerCase();
	const short = /^\p{L}[\p{L}'’-]*(?: \p{L}[\p{L}'’-]*)*$/u.test( words ) && words.split( ' ' ).length <= PREFIX_WORDS;
	return short && ! ( name && words.toLowerCase().includes( name ) ) ? { prefix: words, leftover: '' } : { prefix: '', leftover: words };
}
export const copyrightPrefixOf = ( text, siteName = null ) => copyrightPrefixParts( text, siteName ).prefix;

// The settings the skeleton writer can give one block, from the facts alone (lib/skeleton-facts.mjs::loadFacts):
// { text, link, number, label, others }. `text` and `link` are the block's first text-content and link-href settings (firstAttrByRole), the
// ones a draft element's words and address go to; `number` is the block's number-typed content setting (a counter's number) and
// `label` its text-content setting of the label slot, set only where the block has a number: a draft text that is entirely a
// number goes to `number`, any other words of such a block to `label`, never to the first text setting, which is another part's
// (a counter's prefix); `others` are the identity and structure settings it writes by name: a
// wrapper shell's tag and layout, a section root's layout, the Site Info display type with its copyright prefix, a link's
// target, and the ids the build carries (a logo block's Source, any block's menu `ref`). contentAttrs and carriedAttrs
// write through this; lib/content-coverage.mjs asks it which settings a re-clone writes.
// A logo block's Source setting: its one content media slot that takes an image (lib/media/slots.mjs), as a list.
const logoSource = ( block ) => blockMediaSlots( block ).filter( ( m ) => 'content' === m.context && m.kinds.includes( 'image' ) ).slice( 0, 1 ).map( ( m ) => m.source );

// Whether a block's text setting prints words of its own when it holds none: a setting whose framework-database
// default is not empty (`sgs/button` `label` prints "Click Here", `sgs/form` `submitLabel` "Submit"). Such a setting left
// unwritten on a wordless draft element (a slider dot, a swatch) puts the default on the page (FR-48-97).
export function printsDefaultText( facts, block, attr ) {
	let value = attr ? facts.attr( block, attr )?.default_value : undefined;
	try {
		value = JSON.parse( value );
	} catch {
		// A default that is no JSON is the literal string.
	}
	return 'string' === typeof value && '' !== value.trim();
}

// The block's content setting that holds a number (a number-typed content setting of the number slot), or null.
const slotSetting = ( facts, block, sql ) => facts.q?.( `SELECT attr_name FROM block_attributes WHERE block_slug = ? AND ${ NO_PAINT_SQL } AND ${ sql } ORDER BY rowid LIMIT 1`, block )?.[ 0 ]?.attr_name ?? null;
const NUMBER = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/;
// A draft text that is entirely a number (digits, comma thousands separators, one decimal part), as that number; else null.
// The words either side of a template's one value hole, or null: no hole, several, no words round it, or a sentence broken over lines.
export function wordsRound( template ) {
	const parts = String( template ?? '' ).split( /\{\{[^}]*\}\}/ );
	if ( 2 !== parts.length || /<br/i.test( template ) || ! parts.some( ( p ) => /\p{L}/u.test( p ) ) ) {
		return null;
	}
	return { ...( parts[ 0 ] ? { textBefore: parts[ 0 ] } : {} ), ...( parts[ 1 ] ? { textAfter: parts[ 1 ] } : {} ) };
}
export const numberOf = ( words ) => ( NUMBER.test( String( words ?? '' ).trim() ) ? Number( String( words ).trim().replace( /,/g, '' ) ) : null );
// A draft figure with a symbol before or after it ("98%", "10,000+", "£1,200"): { number, digits (the figure as printed), prefix, suffix },
// the symbols being one to three characters that are neither letters, digits nor spaces; null for anything else (a word, a range, "3rd").
const AFFIXED = /^([^\p{L}\p{N}\s]{1,3})?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)([^\p{L}\p{N}\s]{1,3})?$/u;
export function affixedNumber( words ) {
	const m = AFFIXED.exec( String( words ?? '' ).trim() );
	return m && ( m[ 1 ] || m[ 3 ] ) ? { number: Number( m[ 2 ].replace( /,/g, '' ) ), digits: m[ 2 ], prefix: m[ 1 ] ?? '', suffix: m[ 3 ] ?? '' } : null;
}

export function skeletonSettings( facts, block ) {
	const has = ( name ) => !! facts.attr( block, name );
	const out = { text: null, link: null, number: null, label: null, others: [] };
	if ( facts.wrapperShells.includes( block ) ) {
		out.others.push( 'tagName', ...( has( 'layout' ) ? [ 'layout' ] : [] ) );
	} else if ( 'section-root' === facts.composition[ block ]?.composition_role ) {
		out.others.push( ...( has( 'layout' ) ? [ 'layout' ] : [] ) );
	} else if ( facts.logoBlocks.includes( block ) ) {
		out.others.push( ...logoSource( block ) );
	} else {
		out.text = facts.firstAttrByRole( block, 'text-content' );
		out.link = facts.firstAttrByRole( block, 'link-href' );
		out.number = slotSetting( facts, block, "role = 'content' AND attr_type = 'number' AND canonical_slot = 'number'" );
		out.number && ( out.label = slotSetting( facts, block, "role = 'text-content' AND canonical_slot = 'label'" ) );
		const kinds = ( facts.enumOf( block, 'displayType' ) || [] ).filter( ( k ) => facts.displayTypes.includes( k ) );
		kinds.length && out.others.push( 'displayType', ...( kinds.includes( 'copyright' ) && has( 'copyrightPrefix' ) ? [ 'copyrightPrefix' ] : [] ) );
		has( 'linkTarget' ) && out.others.push( 'linkTarget' );
	}
	has( 'ref' ) && out.others.push( 'ref' );
	has( 'disabledItemIds' ) && out.others.push( 'disabledItemIds' );
	const trailing = facts.decisions?.rules?.trailingGlyph;
	trailing?.block === block && [ trailing.setting, trailing.position?.setting ].filter( has ).forEach( ( a ) => out.others.push( a ) );
	return out;
}

export function makeContent( ctx ) {
	const { m, facts, view, carried, draftLinks, surfaceKind, surfaceId, siteLink } = ctx;
	const { composition, enumOf } = facts;
	const tokens = draftTokenLookup( handoffOf( facts ) );
	const declared = ( e ) => declaredRaw( e, tokens );
	const attrExists = ( slug, name ) => !! facts.attr( slug, name );
	const clock = makeClock( { facts, view, read: { textHoles: ( e ) => ( view.entry( e )?.template?.holes ?? [] ).filter( ( h ) => 'text' === h.where ) } } );
	// The time-based text option of a text block whose words the draft's code picks by the hour of the clock
	// (lib/skeleton-clock.mjs, rules.timeText): the hour ranges with their words, and the time zone when the code names one.
	// {} when the element's words are no such value or the block does not take the option (the framework DB).
	// An element whose own words sit beside inline children (a glyph before the greeting) passes its rich text as `inlineHtml`:
	// each range's words replace the element's own rendered words inside it, so the children stay in every range.
	const timeTextAttrs = ( block, e, inlineHtml = null ) => {
		const T = facts.decisions.rules?.timeText;
		const c = T?.attribute && attrExists( block, T.attribute ) ? clock( e ) : null;
		const own = String( m.words( e ) ).trim();
		// inlineHtml holds the words as a text setting does (angle brackets escaped), so both the words searched for and each range's words are put in that form.
		const ownHtml = escText( own );
		const around = ( x ) => ( inlineHtml && own && 2 === inlineHtml.split( ownHtml ).length ? inlineHtml.split( ownHtml ).join( escText( x ) ) : null );
		const bare = c && ! c.openStatus ? timeTextRanges( c ) : null;
		const ranges = inlineHtml ? ( bare?.every( ( r ) => null !== around( r.text ) ) ? bare.map( ( r ) => ( { ...r, text: around( r.text ) } ) ) : null ) : bare;
		return ranges ? { [ T.attribute ]: ranges, ...( c.zone && T.zoneAttribute && attrExists( block, T.zoneAttribute ) ? { [ T.zoneAttribute ]: c.zone } : {} ) } : {};
	};
	const layoutOf = ( slug, e ) => {
		const opts = attrExists( slug, 'layout' ) ? enumOf( slug, 'layout' ) || [] : [];
		const want = 'flex' === e.display && 'column' === e.flexDirection && opts.includes( 'stack' ) ? 'stack' : e.display;
		return opts.includes( want ) ? { layout: want } : {};
	};

	// The rich text of a heading whose children are all inline, or of an element whose own words sit beside inline children
	// (lib/skeleton-classify.mjs, structural.inlineHeading and structural.inlineText), read in
	// document order from the heading's own source in the draft file (the fact record's template number is its start tag's
	// place among the template's tags, lib/intake-ast.mjs::loadDraft; the inventory's snippet is cut short): its words; an
	// <img> as the Inline photo format with the media-map attachment of the file it draws (lib/skeleton-carried.mjs, as a
	// logo's Source is carried); a word whose only children are bare positioned layers as the Highlight format; a bare layer
	// holding no words is the format's own drawing and goes. Each child element in the source is the inventory's child in
	// the same place. A photo the build cannot carry is a handover row and leaves the words. When the source cannot be read
	// in order (no record entry, a binding or loop in it, a child that does not line up) the words are the element's rendered
	// words in order and every photo is a handover row. Returns { html, handover }.
	const VOID = new Set( [ 'img', 'br', 'wbr', 'hr', 'input', 'source' ] );
	const TAG = /<\/?([a-zA-Z][\w-]*)\b[^>]*>/g;
	const esc = ( x ) => String( x ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' ).replace( /"/g, '&quot;' );
	const drafts = new Map();
	// An element's outer source in its draft file, or null.
	const sourceOf = ( e ) => {
		const t = view?.entry( e )?.template;
		const folder = facts.repo && facts.client ? path.join( facts.repo, 'sites', facts.client, 'handoff' ) : null;
		const file = t && folder ? `${ t.component }.dc.html` : null;
		if ( ! file || ! fs.existsSync( path.join( folder, file ) ) ) {
			return null;
		}
		drafts.has( file ) || drafts.set( file, loadDraft( folder, file ) );
		const d = drafts.get( file );
		const start = d.tags?.[ Number( t.n ) ];
		if ( ! start || start.name.toLowerCase() !== String( t.tag || t.realTag ).toLowerCase() ) {
			return null;
		}
		const re = new RegExp( TAG.source, 'g' );
		re.lastIndex = start.index;
		let depth = 0;
		for ( let hit = re.exec( d.text ); hit; hit = re.exec( d.text ) ) {
			const name = hit[ 1 ].toLowerCase();
			if ( hit[ 0 ].startsWith( '</' ) ) {
				depth--;
			} else if ( ! VOID.has( name ) && ! hit[ 0 ].endsWith( '/>' ) ) {
				depth++;
			}
			if ( depth <= 0 ) {
				return d.text.slice( start.index, re.lastIndex );
			}
		}
		return null;
	};
	// The parts directly inside an element's outer source: [{ text } | { tag, html }].
	const topLevel = ( outer ) => {
		const inner = String( outer || '' ).replace( /^<[^>]*>/, '' ).replace( /<\/[a-z0-9-]+>\s*$/i, '' );
		const out = [];
		const re = new RegExp( TAG.source, 'g' );
		let depth = 0;
		let last = 0;
		let from = 0;
		for ( let hit = re.exec( inner ); hit; hit = re.exec( inner ) ) {
			0 === depth && hit.index > last && out.push( { text: inner.slice( last, hit.index ) } );
			const name = hit[ 1 ].toLowerCase();
			if ( hit[ 0 ].startsWith( '</' ) ) {
				depth--;
				0 === depth && out.push( { tag: out.pop().tag, html: inner.slice( from, re.lastIndex ) } );
			} else if ( VOID.has( name ) || hit[ 0 ].endsWith( '/>' ) ) {
				0 === depth && out.push( { tag: name, html: hit[ 0 ] } );
			} else {
				if ( 0 === depth ) {
					from = hit.index;
					out.push( { tag: name } );
				}
				depth++;
			}
			last = re.lastIndex;
		}
		last < inner.length && out.push( { text: inner.slice( last ) } );
		return out;
	};
	const wordless = ( k ) => ! String( k.allText ?? m.words( k ) ).trim() && 'img' !== k.tag && ! m.kids( k ).some( ( x ) => 'img' === x.tag || ! wordless( x ) );
	const positioned = ( k ) => /(?:^|;)\s*position\s*:\s*(?:absolute|fixed)/i.test( k.attrs?.style || '' );
	// A worded child set apart from the words beside it (its own margin or padding, a box of its own, or a flex or grid
	// parent's gap, the box read from the inventory's computed display): a space keeps the two apart in the rich text, where its box
	// is gone, so an element boundary between words never joins them.
	const boxDisplays = () => facts.decisions.structural?.inlineHeading?.boxDisplays || [];
	const ownBox = ( k ) => boxDisplays().includes( k.display );
	const apart = ( k, parent ) => /(?:^|;)\s*(?:margin|padding)[\w-]*\s*:\s*(?!0(?:px)?\s*(?:;|$))/i.test( k.attrs?.style || '' ) || ownBox( k ) || /^(?:inline-)?(?:flex|grid)$/.test( parent.display || '' ) || /(?:^|;)\s*display\s*:\s*(?:inline-)?(?:flex|grid)/i.test( parent.attrs?.style || '' );
	const join = ( a, b ) => ( a && b && ! /\s$/.test( a ) && ! /^\s/.test( b ) ? `${ a } ${ b }` : a + b );
	// The worded pieces of an inline heading its rich text cannot carry: a descendant that renders as a box of its own (the
	// inventory's computed display is one of IH.boxDisplays) or declares its own font size, weight or colour (IH.ownTypeProps)
	// other than the heading's, such as an eyebrow inside the heading. Each is a handover row naming what it loses (the heading
	// keeps its words; the piece is split off or restyled by hand). An inherited value is the heading's.
	const ownValue = ( v ) => null != v && ! /^(?:inherit|unset|currentcolor)$/i.test( v );
	// What the handover rows call the element: a heading, or the text an element of words is (structural.inlineText).
	const noun = ( e ) => ( /^h[1-6]$/.test( e.tag ) ? 'heading' : 'text' );
	// The lightest weight that draws as bold (CSS Fonts: `bold` is 700).
	const BOLD = 700;
	const weight = ( v ) => ( /^bold(?:er)?$/i.test( String( v ).trim() ) ? BOLD : /^(?:normal|lighter)$/i.test( String( v ).trim() ) ? 400 : parseFloat( v ) );
	// Whether an element's words are bold: the nearest weight declared on it or above, where a bold tag or a heading is bold by itself.
	const boldAt = ( k ) => {
		for ( let p = k; p; p = m.byKey[ p.parentKey ] ) {
			const w = declared( p )[ 'font-weight' ];
			if ( ownValue( w ) && ! Number.isNaN( weight( w ) ) ) {
				return weight( w ) >= BOLD;
			}
			if ( 'core/bold' === formatOfTag( p.tag ) || /^h[1-6]$/.test( p.tag ) ) {
				return true;
			}
		}
		return false;
	};
	// The formats a phrasing child draws, innermost first: those of its tag, and (never on a link, whose own type is a piece's) a
	// line through its words, a slant, and bold words among words that are not. A bold tag set to a lighter weight draws no bold.
	const formatsOf = ( kid ) => {
		const d = declared( kid );
		const tag = formatOfTag( kid.tag );
		const bold = 'core/bold' === tag ? boldAt( kid ) || ! ownValue( d[ 'font-weight' ] ) : ownValue( d[ 'font-weight' ] ) && boldAt( kid ) && ! boldAt( m.byKey[ kid.parentKey ] );
		const styled = 'a' !== kid.tag;
		return [
			...( 'core/strikethrough' === tag || ( styled && /\bline-through\b/i.test( String( d[ 'text-decoration-line' ] ?? d[ 'text-decoration' ] ?? '' ) ) ) ? [ 'core/strikethrough' ] : [] ),
			...( 'core/italic' === tag || ( styled && /^(?:italic|oblique)/i.test( String( d[ 'font-style' ] ?? '' ) ) ) ? [ 'core/italic' ] : [] ),
			...( styled && bold ? [ 'core/bold' ] : [] ),
		];
	};
	// The inline elements that hold every word of `e` between them: one round them all, or several of one look (one tag, address and
	// declared style). Their formatting is the block's own typography, which Fill reads from the element painting the words, so it
	// is neither markup nor a handover row (Bean, 2026-10-30). A link round every word stays a link: no text block links itself.
	const wholeOf = ( e ) => {
		const look = ( k ) => JSON.stringify( [ formatOfTag( k.tag ) ?? k.tag, k.attrs?.href ?? '', declared( k ) ] );
		const chains = [];
		const walk = ( x, chain ) => {
			m.words( x ) && chains.push( chain );
			m.kids( x ).filter( ( k ) => m.shownAt( k ).length ).forEach( ( k ) => walk( k, [ ...chain, k ] ) );
		};
		walk( e, [] );
		return new Set( chains.flat().filter( ( k ) => 'a' !== k.tag && chains.every( ( c ) => c.some( ( x ) => look( x ) === look( k ) ) ) ) );
	};
	const insideControl = ( k ) => {
		for ( let p = m.byKey[ k.parentKey ]; p; p = m.byKey[ p.parentKey ] ) {
			if ( 'a' === p.tag || 'button' === p.tag ) {
				return true;
			}
		}
		return false;
	};
	// `weighed`: the children whose own weight the block holds (weightsOf), so their weight is no loss.
	// `inRow`: the words are a control's one line (a label, a list link), where an item of its flex row is on no line of its own.
	const rowItem = ( k ) => /^(?:inline-)?(?:flex|grid)$/.test( m.byKey[ k.parentKey ]?.display ?? '' );
	const pieceRows = ( e, IH, words, kids = m.kids( e ), inRow = false, weighed = new Set() ) => {
		const out = [];
		const whole = wholeOf( e );
		const visit = ( list ) => list.forEach( ( k ) => {
			const text = String( k.allText ?? m.words( k ) ).replace( /\s+/g, ' ' ).trim();
			if ( whole.has( k ) ) {
				visit( m.kids( k ) );
				return;
			}
			const bold = weighed.has( k.key ) || formatsOf( k ).includes( 'core/bold' );
			const own = ( IH.ownTypeProps || [] ).filter( ( p ) => ownValue( declared( k )[ p ] ) && declared( k )[ p ] !== declared( e )[ p ] && ! ( bold && 'font-weight' === p ) ).map( ( p ) => `${ p } ${ declared( k )[ p ] }` );
			const lost = [ ...( ( IH.boxDisplays || [] ).includes( k.display ) && ! ( inRow && rowItem( k ) ) ? [ `its own ${ k.display } line` ] : [] ), ...( ctx.cls?.pill?.( k ) ? [ 'its own painted box' ] : [] ), ...own ];
			if ( text && lost.length ) {
				out.push( { owner: 'content-page', kind: 'text', detail: `the ${ noun( e ) } "${ words }" holds "${ text }" as a piece of its own (${ lost.join( ', ' ) }), which the ${ noun( e ) }'s rich text cannot carry: split it into its own block or restyle it` } );
				return;
			}
			visit( m.kids( k ) );
		} );
		visit( kids );
		return out;
	};
	const plain = ( h ) => decodeEntities( String( h ).replace( /<br>/g, ' ' ).replace( /<[^>]+>/g, '' ) ).replace( /\s+/g, ' ' ).trim();
	const bare = ( x ) => x.replace( /\s/g, '' );
	// The writer of one element's rich text: `render( x, parts, kids )` is the markup of a run of x's parts (null when they cannot
	// be read in order); `handover` is what it could not write, `filled` the words the draft's code fills and `formats` the
	// formats it wrote from a style. `to` ({ block, attr }) is the setting the words go to: a format it does not hold
	// (lib/inline-text.mjs) and a tag whose look no format draws keep their words and are named by `lostRow`.
	function inlineWriter( e, words, to, run = m.kids( e ) ) {
		const IH = facts.decisions.structural?.inlineHeading || {};
		const allowed = settingFormats( REPO, to.block, to.attr );
		const whole = wholeOf( e );
		const weights = to.weighs && allowed.includes( 'core/bold' ) ? weighedParts( m, run, { keepsBold: ( k ) => formatsOf( k ).includes( 'core/bold' ), skip: ( k ) => whole.has( k ) || wordless( k ) } ) : { keys: new Set(), css: '' };
		const lost = [];
		const handover = [];
		const filled = [];
		// The phrasing children written in a format their style draws: [ { key, format } ] (the row records it, kind `format`).
		const formats = [];
		const photoOf = ( img ) => {
			const hit = carried?.logo( img, view ) ?? null;
			if ( hit?.id && hit.url ) {
				if ( ! allowed.includes( 'sgs/inline-photo' ) ) {
					lost.push( `the inline photo ${ img.attrs?.srcBasename || img.attrs?.src || '' }` );
					return '';
				}
				return `<img class="${ esc( IH.photoClass ) } wp-image-${ hit.id }" src="${ esc( hit.url ) }" alt="${ esc( img.attrs?.alt || '' ) }"/>`;
			}
			handover.push( { owner: 'content-page', kind: 'presence', detail: `the inline photo ${ img.attrs?.srcBasename || img.attrs?.src || '' } in the ${ noun( e ) } "${ words }": ${ hit?.reason || 'no media map is read for this run' }; insert it with the Inline photo format` } );
			return '';
		};
		const renderAll = ( x, outer ) => render( x, topLevel( outer ), m.kids( x ) );
		// The words a text part with a hole took when its element holds several texts (render), by part.
		const ownText = new Map();
		// `all`: every part of x, when `parts` is one run of them.
		const render = ( x, parts, kids, all = parts ) => {
			if ( parts.filter( ( q ) => q.tag ).length !== kids.length ) {
				return null;
			}
			let out = '';
			let at = 0;
			let gap = false;
			// Text the draft's code fills (`{{ s.h }}`) is the element's rendered words when it is the element's only text; among several
			// texts, the words their literal texts leave (lib/skeleton-text-anchors.mjs).
			const texts = all.filter( ( q ) => undefined !== q.text && q.text.trim() );
			const held = texts.length > 1 && texts.some( ( q ) => /\{\{|\}\}/.test( q.text ) ) ? alignOwnWords( texts.map( ( q ) => q.text ), m.words( x ) ) : null;
			for ( const part of parts ) {
				if ( undefined !== part.text ) {
					let text = decodeEntities( part.text );
					if ( /\{\{|\}\}/.test( part.text ) ) {
						if ( 1 !== texts.length && ! held ) {
							return null;
						}
						text = held ? held[ texts.indexOf( part ) ] : ( /^\s/.test( part.text ) ? ' ' : '' ) + m.words( x ) + ( /\s$/.test( part.text ) ? ' ' : '' );
						held && ownText.set( part, text );
						filled.push( part.text.replace( /\s+/g, ' ' ).trim() );
					}
					out = gap ? join( out, escText( text ) ) : out + escText( text );
					gap = false;
					continue;
				}
				const kid = kids[ at++ ];
				if ( kid.tag !== part.tag ) {
					return null;
				}
				if ( 'br' === kid.tag ) {
					out += '<br>';
				} else if ( 'img' === kid.tag ) {
					out += photoOf( kid );
				} else if ( ! wordless( kid ) ) {
					const inner = renderAll( kid, part.html );
					if ( null === inner ) {
						return null;
					}
					const marked = allowed.includes( 'sgs/highlight' ) && IH.highlightClass && m.words( kid ) && m.kids( kid ).length && m.kids( kid ).every( ( k ) => wordless( k ) && positioned( k ) );
					const piece = format( kid, marked ? `<span class="${ esc( IH.highlightClass ) }">${ inner }</span>` : inner );
					out = apart( kid, x ) ? join( out, piece ) : out + piece;
					gap = apart( kid, x );
				}
			}
			return out;
		};
		// A bold, italic or struck child keeps its format; a link child its site address (lib/draft-link.mjs), unless it sits
		// inside a link or button already (a link in a link is invalid) or its address does not resolve (a handover row).
		function format( kid, inner ) {
			if ( whole.has( kid ) ) {
				return inner;
			}
			const said = plain( inner );
			( IH.lookTags || [] ).includes( kid.tag ) && lost.push( `the <${ kid.tag }> "${ said }"` );
			const drawn = formatsOf( kid );
			const wants = weights.keys.has( kid.key ) && ! drawn.includes( 'core/bold' ) ? [ ...drawn, 'core/bold' ] : drawn;
			wants.filter( ( f ) => ! allowed.includes( f ) ).forEach( ( f ) => lost.push( `the ${ f.replace( 'core/', '' ) } "${ said }"` ) );
			const kept = wants.filter( ( f ) => allowed.includes( f ) );
			kept.includes( 'core/strikethrough' ) && ! formatOfTag( kid.tag ) && formats.push( { key: kid.key, format: FORMAT_TAG[ 'core/strikethrough' ] } );
			inner = kept.reduce( ( x, f ) => `<${ FORMAT_TAG[ f ] }>${ x }</${ FORMAT_TAG[ f ] }>`, inner );
			const href = ( 'a' === kid.tag ? kid.attrs?.href : null ) ?? '';
			if ( ! siteLink || insideControl( kid ) || ( ! href && ! handlerOf( ownHandler( kid ) ) ) ) {
				return inner;
			}
			const r = siteLink( href, kid );
			const out = 'none' === r.kind ? { value: null, handover: { owner: 'behaviour', kind: 'link', detail: `the link "${ m.words( kid ) }" in the ${ noun( e ) } "${ words }": draft link "${ href }" has no destination in the draft; its words are kept without a link` } } : linkWrite( r, href );
			out.handover && handover.push( out.handover );
			if ( null !== out.value && ! allowed.includes( 'core/link' ) ) {
				lost.push( `the link "${ said }" (${ out.value })` );
				return inner;
			}
			return null === out.value ? inner : `<a href="${ esc( out.value ) }">${ inner }</a>`;
		}
		const lostRow = () => ( lost.length ? [ { owner: 'content-page', kind: 'text', detail: `${ to.block } ${ to.attr } holds ${ allowed.length ? `only ${ allowed.map( ( f ) => f.replace( /^\w+\//, '' ) ).join( ', ' ) }` : 'plain words only' }, so ${ lost.join( ', ' ) } in "${ words }" keep${ 1 === lost.length ? 's' : '' } only the words` } ] : [] );
		return { render, renderAll, handover, filled, formats, lostRow, ownText, weights };
	}
	// The row of a text holding words the draft's code fills.
	// `fills` is each such text, which the site's register must answer before a clone (parity/lib/words-ruling.mjs::unansweredFills).
	const filledRow = ( e, words, filled ) => ( { owner: 'content-page', kind: 'text', detail: `the ${ noun( e ) } "${ words }" holds words the draft's code fills (${ filled.join( ', ' ) }): its rendered words are written`, fills: filled } );
	// Whether a block can say what its bold words weigh (its Custom CSS), and the settings that say it on the block of `key`.
	// `held`: the settings the block already has (lib/skeleton-inline-weight.mjs::weightSettings).
	const weighs = ( block ) => !! block && attrExists( block, 'sgsCustomCss' );
	const weightAttrs = ( css, key, held ) => weightSettings( css, `${ surfaceId ?? '' } ${ key }`, held );
	// An element's own words as runs in document order, between the children that are blocks of their own (`boundary( kid )`):
	// [ { html, kids, handover, formats } | { key } ], or null when the draft's source cannot be read in order or does not say the
	// element's words. A run takes the inline children among its words; a glyph or a child never shown sits in neither.
	// `to`: the setting the runs go to (the text block's own, rules.wrappedWords).
	const bodyText = () => ( ( block ) => ( { block, attr: block ? skeletonSettings( facts, block ).text : null, weighs: weighs( block ) } ) )( facts.decisions.rules?.wrappedWords?.block );
	function wordRuns( e, boundary, to = bodyText() ) {
		const outer = sourceOf( e );
		const parts = outer ? topLevel( outer ) : [];
		const kids = m.kids( e );
		if ( ! parts.length || parts.filter( ( q ) => q.tag ).length !== kids.length ) {
			return null;
		}
		const out = [];
		let run = null;
		let at = 0;
		for ( const part of parts ) {
			const kid = part.tag ? kids[ at++ ] : null;
			if ( kid && kid.tag !== part.tag ) {
				return null;
			}
			if ( kid && 'br' !== kid.tag && m.isPart( kid ) ) {
				continue;
			}
			if ( kid && 'br' !== kid.tag && boundary( kid ) ) {
				out.push( { key: kid.key } );
				run = null;
				continue;
			}
			run || out.push( run = { parts: [], kids: [] } );
			run.parts.push( part );
			kid && run.kids.push( kid );
		}
		let own = '';
		for ( const r of out.filter( ( x ) => x.parts ) ) {
			const made = inlineWriter( e, m.words( e ), to, r.kids );
			const html = made.render( e, r.parts, r.kids, parts );
			if ( null === html ) {
				return null;
			}
			own += made.filled.length && ! made.ownText.size ? m.words( e ) : r.parts.map( ( q ) => made.ownText.get( q ) ?? decodeEntities( q.text ?? '' ) ).join( ' ' );
			const text = html.replace( /\s+/g, ' ' ).replace( /^(?:\s|<br>)+|(?:\s|<br>)+$/g, '' );
			Object.assign( r, { html: text, spaced: /^\s|\s$/.test( html ), filled: made.filled.length && r.kids.length ? [ filledRow( e, plain( text ), made.filled ) ] : [], handover: [ ...pieceRows( e, facts.decisions.structural?.inlineHeading || {}, plain( text ), r.kids, !! to.inRow, made.weights.keys ), ...made.handover, ...made.lostRow() ], formats: made.formats, weightCss: made.weights.css } );
		}
		return bare( own ) === bare( m.words( e ) ) ? out.filter( ( x ) => x.key || x.html ).map( ( { parts: _, ...x } ) => x ) : null;
	}
	// An element's words as the setting `to` ({ block, attr }) holds them, its inline children among them in the draft's order and
	// in the formats the setting takes; a child `skip` names (a marker glyph, a text with a setting of its own) is left out. Returns
	// { html, handover }, or null when the draft's source cannot be read in order.
	function settingText( e, to, skip = () => false ) {
		const runs = wordRuns( e, skip, { ...to, inRow: true } )?.filter( ( r ) => r.html );
		if ( ! runs?.length ) {
			return null;
		}
		const html = runs.map( ( r ) => r.html ).join( ' ' );
		return { html: settingFormats( REPO, to.block, to.attr ).length ? html : plain( html ), handover: runs.flatMap( ( r ) => r.handover ) };
	}
	// Several runs of one bold, italic or struck look that hold every word of an element with none of its own: one text in that
	// look. The copies of one draft loop are a list of things, never one text.
	function oneLook( e ) {
		const kids = m.blockKids( e );
		const whole = kids.length > 1 && ! m.words( e ) ? wholeOf( e ) : null;
		return !! whole && kids.every( ( k ) => whole.has( k ) && formatsOf( k ).length ) && new Set( kids.map( ( k ) => k.key.replace( /#\d+$/, '' ) ) ).size === kids.length;
	}
	function inlineContent( e, to ) {
		const IH = facts.decisions.structural?.inlineHeading || {};
		const words = String( e.allText ?? m.words( e ) ).replace( /\s+/g, ' ' ).trim();
		const { renderAll, handover, filled, formats, lostRow, weights } = inlineWriter( e, words, to );
		const outer = sourceOf( e );
		const html = outer ? renderAll( e, outer ) : null;
		// The rendered text is kept to ALL_TEXT_CAP characters: a longer element's source matches it as far as it goes. The cut is read from
		// the raw allText length, since the trimmed words of a text cut right after a space are one character short of the cap.
		const capped = String( e.allText ?? words ).length >= ALL_TEXT_CAP;
		if ( null !== html && ( capped ? bare( plain( html ) ).startsWith( bare( words ) ) : bare( plain( html ) ) === bare( words ) ) ) {
			filled.length && handover.unshift( filledRow( e, words, filled ) );
			return { html: html.replace( /\s+/g, ' ' ).trim(), handover: [ ...pieceRows( e, IH, plain( html ), undefined, false, weights.keys ), ...handover, ...lostRow() ], formats, weightCss: weights.css };
		}
		const imgs = [];
		const walk = ( x ) => m.kids( x ).forEach( ( k ) => ( 'img' === k.tag ? imgs.push( k ) : walk( k ) ) );
		walk( e );
		// The words the draft's code fills: the fact record's text holes of the heading and everything in it.
		const holes = ( x ) => [ ...( view?.entry( x )?.template.holes || [] ).filter( ( h ) => 'text' === h.where ).map( ( h ) => `{{ ${ h.expr } }}` ), ...m.kids( x ).flatMap( holes ) ];
		const bound = [ ...new Set( holes( e ) ) ];
		const said = bound.length ? [ filledRow( e, words, bound ) ] : [];
		const cut = capped ? [ { owner: 'content-page', kind: 'text', detail: `the ${ noun( e ) } "${ words }" is longer than the ${ ALL_TEXT_CAP } characters of rendered text the inventory keeps and its source cannot be read in order: type the rest of its words` } ] : [];
		return { html: escText( words ), handover: [ ...cut, ...pieceRows( e, IH, words ), ...said, ...imgs.map( ( img ) => ( { owner: 'content-page', kind: 'presence', detail: `the inline photo ${ img.attrs?.srcBasename || img.attrs?.src || '' } in the ${ noun( e ) } "${ words }": its place among the words is not readable from the draft's source; insert it with the Inline photo format` } ) ) ] };
	}

	// Whether an element's own words go to a body child of `block` (rules.wrappedWords): the block wraps a container and the
	// element has words and no block inside it.
	function wrappedBody( block, e ) {
		return !! facts.decisions.rules?.wrappedWords?.block && !! composition[ block ]?.wraps_block && !! m.words( e ) && ! m.blockKids( e ).length;
	}
	// The link setting of one element, into `a` and `handover`: its href, or for a control with none (`<button
	// sc-camel-on-click="{{ goShop }}">`) the page its own click handler reaches, as a site address (lib/draft-link.mjs: a draft
	// route is never written as it stands). A control whose handler moves no page (an opener, a toggle) is no link and says nothing.
	function linkSettings( block, e, top, linkAttr, a, handover ) {
		const href = e.attrs?.href;
		const handler = handlerOf( ownHandler( e ) );
		if ( ! href && ! handler ) {
			return;
		}
		const r = siteLink( href || '', e );
		if ( 'none' === r.kind ) {
			const said = href ? `draft link is "#"${ handler ? ` and navigates by script ${ handler }` : '' }` : `draft button navigates by script ${ handler }`;
			( href || r.navigates ) && handover.push( nowhereRow( r, said ) );
		} else if ( ! top.linkSource ) {
			const out = linkWrite( r, href || handler );
			null !== out.value && ( a[ linkAttr ] = out.value );
			out.handover && handover.push( out.handover );
		}
		e.attrs?.target && attrExists( block, 'linkTarget' ) && ( a.linkTarget = e.attrs.target );
	}

	// Whether the draft's link round a logo goes to the home page: false where no link or control holds the logo, or the one that
	// does goes elsewhere; null where its destination is not known (`#` with nowhere to go, a route no page-map row holds), which
	// leaves the block's own default. A box with a click handler that moves no page (a layer that closes on a click) is no link.
	function linkedHome( e ) {
		for ( const x of [ e, ...ancestorsOf( e ) ] ) {
			const control = 'a' === x.tag || 'button' === x.tag;
			if ( ! control && ! handlerOf( ownHandler( x ) ) ) {
				continue;
			}
			const r = siteLink?.( x.attrs?.href || '', x );
			if ( ! control && ( ! r || ( 'none' === r.kind && ! r.navigates ) ) ) {
				continue;
			}
			if ( ! r || 'none' === r.kind || 'unresolved' === r.kind ) {
				return null;
			}
			return [ 'address', 'site' ].includes( r.kind ) && /^\/(?:[?#]|$)/.test( r.value );
		}
		return false;
	}

	// The words of the label beside a figure (a stat's number over its label): the next or the previous element under the same
	// parent, a leaf with words that a client decision removed. Its words are carried into the block's label setting and its row is
	// recorded as absorbed into the block (lib/skeleton-write-record.mjs::record), so the removal drops no words. null when none.
	function labelBeside( block, e, labelAttr ) {
		const parent = m.byKey?.[ e.parentKey ];
		const kids = parent ? m.blockKids( parent ) : [];
		const at = kids.findIndex( ( k ) => k.key === e.key );
		const decided = ( k ) => !! k && m.words( k ) && ! m.blockKids( k ).length && 'client decision' === ctx.overrides?.( k, m.words( k ) )?.source && ctx.overrides( k, m.words( k ) ).remove;
		const label = [ kids[ at + 1 ], kids[ at - 1 ] ].find( decided );
		if ( label ) {
			const carried = { key: e.key, block, attr: labelAttr };
			ctx.carriedWords?.set( label.key, carried );
			// A label above the figure was recorded (as removed) before the figure was built: its row is settled now.
			const row = ctx.rowOf?.[ label.key ];
			'remove' === row?.action && Object.assign( row, absorbedInto( { action: row.action, reason: row.reason, source: row.source }, carried ) );
		}
		return label ? m.words( label ) : null;
	}

	// Whether the draft counts a figure up: { ms } where a script writes the text of the figure's element (or one inside it) over time (an
	// intake motion record of mechanism js-text-write, whose tween states its duration, `ms` null where it states none), { off: true } where
	// the draft's motion inventory is read and holds none, null where it is not read (nothing is then said either way).
	function countUp( e ) {
		const records = ctx.animations?.records;
		const key = view.entry( e )?.template?.key;
		if ( ! records?.length || ! ctx.factRecord || ! key ) {
			return null;
		}
		const template = templateOf( ctx.factRecord );
		const inside = ( k ) => k === key || ( template.elements[ k ]?.parentChain || [] ).includes( key );
		const hit = records.find( ( r ) => 'js-text-write' === r.mechanism && inside( templateOfRecord( r, { template } )?.key ) );
		return hit ? { ms: hit.duration_ms > 0 ? Math.round( hit.duration_ms ) : null } : { off: true };
	}

	// The content settings of one element's block. Returns { a (attributes), handover }.
	function contentAttrs( block, e, top ) {
		const a = {};
		const handover = [];
		const t = m.words( e );
		if ( top.inline && m.kids( e ).length ) {
			const { text: textAttr } = skeletonSettings( facts, block );
			const r = inlineContent( e, { block, attr: textAttr, weighs: weighs( block ) } );
			textAttr && ( a[ textAttr ] = r.html );
			textAttr && Object.assign( a, timeTextAttrs( block, e, r.html ) );
			const set = { ...a, ...( top.attributes || {} ) };
			return { a: { ...set, ...weightAttrs( r.weightCss, e.key, set ) }, handover: r.handover, formats: r.formats ?? [] };
		}
		if ( facts.wrapperShells.includes( block ) ) {
			a.tagName = ( enumOf( block, 'tagName' ) || [] ).includes( e.tag ) ? e.tag : 'div';
			return { a: { ...a, ...layoutOf( block, e ) }, handover };
		}
		if ( 'section-root' === composition[ block ]?.composition_role || ( composition[ block ]?.wraps_block && m.blockKids( e ).length ) ) {
			return { a: layoutOf( block, e ), handover };
		}
		if ( top.siteInfoKind && facts.displayTypes.includes( top.siteInfoKind ) && enumOf( block, 'displayType' ) ) {
			a.displayType = top.siteInfoKind;
			'hours' === top.siteInfoKind && Object.assign( a, hoursLineLayout( t ) );
			if ( 'copyright' === top.siteInfoKind && attrExists( block, 'copyrightPrefix' ) ) {
				const { prefix, leftover } = copyrightPrefixParts( t, facts.siteName );
				a.copyrightPrefix = prefix;
				leftover && handover.push( { owner: 'site-info', kind: 'text', detail: `the copyright line's words before its mark, "${ leftover }", are no prefix (not a short run of words, or they hold the site name): the Site Info copyright line holds them` } );
			}
			// A sentence round the value ("Call us on {{ phone }} today.") goes in the block's words before and after it.
			const around = attrExists( block, 'textBefore' ) && attrExists( block, 'textAfter' ) ? wordsRound( m.textWithBreaks( e ) ) : null;
			around && Object.assign( a, around );
			around || handover.push( { owner: 'site-info', kind: 'text', detail: `Site Info "${ top.siteInfoKind }" must read: ${ m.textWithBreaks( e ) }` } );
			return { a, handover };
		}
		if ( top.brand ) {
			Object.assign( a, { iconSource: 'brand', brandName: top.brand.slug, metadata: { bindings: { linkUrl: { source: 'sgs/site-info', args: { key: top.brand.siteInfoKey } } } } } );
			e.attrs?.target && attrExists( block, 'linkTarget' ) && ( a.linkTarget = e.attrs.target );
			return { a, handover };
		}
		if ( facts.logoBlocks.includes( block ) ) {
			handover.push( LOGO_HANDOVER );
			false === linkedHome( e ) && attrExists( block, 'linkToHome' ) && ( a.linkToHome = false );
			return { a, handover };
		}
		const { text: textAttr, link: linkAttr, number: numberAttr, label: labelAttr } = skeletonSettings( facts, block );
		// A block that holds its body as inner blocks (it wraps a container: sgs/quote) keeps an element's own words in a body
		// child (lib/skeleton-propose.mjs, rules.wrappedWords), never in its first text setting, which names another part (the
		// quote's attribution).
		if ( wrappedBody( block, e ) ) {
			return { a: { ...a, ...( top.attributes || {} ) }, handover };
		}
		// A block with a number (a counter): words that are entirely a number are its number, any other words its label; the stat's
		// label, a sibling element the client decided to remove, is carried into the label setting (labelBeside).
		// A figure with a symbol round it ("98%", "10,000+") is the number with the symbol as the block's prefix or suffix, where it holds those.
		const affixed = numberAttr && t && attrExists( block, 'prefix' ) && attrExists( block, 'suffix' ) ? affixedNumber( m.ownWords( e ) ) : null;
		const figure = affixed ? affixed.number : numberAttr && t ? numberOf( m.ownWords( e ) ) : null;
		if ( null !== figure ) {
			a[ numberAttr ] = figure;
			// The count-up: on as the block does by default (its duration the draft tween's, where it states one), or off (duration 0) where the draft prints the figure still.
			const counting = attrExists( block, 'duration' ) ? countUp( e ) : null;
			counting?.off && ( a.duration = 0 );
			counting?.ms && ( a.duration = counting.ms );
			affixed?.prefix && ( a.prefix = affixed.prefix );
			affixed?.suffix && ( a.suffix = affixed.suffix );
			// A figure the draft prints with no thousands separator (a year) is not given the block's separator.
			/^\d{4,}(?:\.\d+)?$/.test( affixed ? affixed.digits : m.ownWords( e ).trim() ) && attrExists( block, 'separator' ) && ( a.separator = false );
			const beside = labelAttr ? labelBeside( block, e, labelAttr ) : null;
			beside && ( a[ labelAttr ] = beside );
		} else {
			const words = numberAttr && labelAttr ? labelAttr : textAttr;
			words && t && ( a[ words ] = m.ownWords( e ) );
			textAttr && t && Object.assign( a, timeTextAttrs( block, e ) );
		}
		// A wordless element with no block inside it writes its text setting empty, so the block's default words never print. Only
		// a leaf block (the element is its text: button, heading, label) is that element's words: a composite block's first text
		// setting is another part's (sgs/cart's `panelHeading`), which a wordless trigger says nothing about.
		textAttr && ! t && ! m.blockKids( e ).length && 'leaf' === composition[ block ]?.composition_role && printsDefaultText( facts, block, textAttr ) && ( a[ textAttr ] = '' );
		top.linkSource && ( a.linkSource = top.linkSource );
		linkAttr && linkSettings( block, e, top, linkAttr, a, handover );
		return { a: { ...a, ...Object.fromEntries( Object.entries( top.attributes || {} ) ) }, handover };
	}

	// Which navigation group of the surface an element is (0 for the first). Only a drawer has groups: it binds the menu the page
	// map made for the same group, in document order (lib/site-build-map.mjs::boundMenu), so every other surface is group 0.
	// A drawer's navigation inside another navigation is no group (null), and the page map makes a menu only for a navigation
	// scope whose items it reads, and none at all for a drawer that holds no link (lib/intake-pagemap-surfaces.mjs, readItems):
	// a navigation that draws no link and no plain label, or any navigation of a drawer with no link, is no group, so the later
	// groups keep their own menus (a drawer the page map made no menu for shares the header menu: every navigation is a group
	// there). The inventory carries a template-relative line and no column, so the page map's per-menu
	// draft id cannot be matched to an element; the page map's own rule is read from the elements instead (`drawsItems`).
	const ancestorsOf = ( n ) => {
		const up = [];
		for ( let p = m.byKey[ n.parentKey ]; p; p = m.byKey[ p.parentKey ] ) {
			up.push( p );
		}
		return up;
	};
	const navAbove = ( n ) => ancestorsOf( n ).some( ( p ) => 'nav' === p.tag );
	// What readItems reads inside a navigation: a link, or (a drawer reads labels) an element that is no link and no control and
	// holds words of its own, with none of the elements it sits in a link, a control or a heading.
	const NOT_A_LABEL = new Set( [ 'a', 'button', 'input', 'select', 'textarea', 'img', 'svg', 'picture', 'video', 'audio', 'canvas', 'nav', 'ul', 'ol', 'dl', 'form', 'label', 'script', 'style', 'template', 'iframe', 'br', 'hr' ] );
	const isLabel = ( x ) => ! NOT_A_LABEL.has( x.tag ) && ! /^h[1-6]$/.test( x.tag ) && '' !== String( x.words ?? '' ).trim();
	const between = ( x, n ) => {
		const up = [];
		let p = m.byKey[ x.parentKey ];
		for ( ; p && p !== n; p = m.byKey[ p.parentKey ] ) {
			up.push( p );
		}
		return p === n ? up : null;
	};
	const drawsItems = ( n ) => m.els.some( ( x ) => {
		const up = x === n ? null : between( x, n );
		return !! up && ( 'a' === x.tag || ( isLabel( x ) && ! up.some( ( p ) => NOT_A_LABEL.has( p.tag ) || /^h[1-6]$/.test( p.tag ) ) ) );
	} );
	let groups = null;
	const navOrdinal = ( e ) => {
		if ( 'drawer' !== surfaceKind ) {
			return 0;
		}
		// Membership matters where the page map made menus for this drawer; a drawer it made none for shares the header menu.
		const anyLink = m.els.some( ( n ) => 'a' === n.tag );
		groups ||= m.els.filter( ( n ) => 'nav' === n.tag && ! navAbove( n ) && ( ! ownMenus || ( anyLink && drawsItems( n ) ) ) );
		const at = groups.indexOf( e );
		return at < 0 ? null : at;
	};
	// The drawer's own menus in the draft's document order, for navOrdinal to index (lib/site-build-menus.mjs::surfaceMenus).
	const ownMenus = surfaceMenus( draftLinks?.menuItems, surfaceKind, surfaceId );

	// The ids the build holds for this element's block: a logo block's Source (the attachment of the file the element
	// draws) and a menu block's `ref` (the menu site-build made for this surface). { attrs, said: { attr: where from } }.
	function carriedAttrs( block, e, top = null ) {
		const out = { attrs: {}, said: {}, missing: [] };
		// The drawer's own top-row logo (the picture of the top row the drawer block draws) is a link home unless told otherwise.
		if ( e === m.root && attrExists( block, 'chromeLogoLink' ) ) {
			const logo = m.blockKids( e ).flatMap( ( k ) => ctx.cls.classify( k, block ).parts ?? [] ).find( ( p ) => p.picture );
			logo && false === linkedHome( m.byKey[ logo.picture ] ) && ( out.attrs.chromeLogoLink = false );
		}
		if ( ! carried ) {
			return out;
		}
		// The menu's link-less labels (a nav item drawn as plain words) are the block's disabled items: the site build made
		// each a custom item, whose identifier the site recorded in menu-map.json (lib/site-build-map.mjs::itemIdentifier). A
		// label the site holds no item for writes nothing and is reported.
		const group = 'nav' === e.tag ? navOrdinal( e ) : null;
		const labels = null !== group && attrExists( block, 'disabledItemIds' ) && surfaceKind && draftLinks?.menuItems ? disabledLabels( draftLinks.menuItems, surfaceKind, group, surfaceId ) : [];
		if ( labels.length ) {
			const known = carried.items?.( surfaceKind, group, ownMenus ) || {};
			const ids = labels.filter( ( l ) => known[ l ] ).map( ( l ) => known[ l ] );
			ids.length && Object.assign( out.attrs, { disabledItemIds: ids } ) && ( out.said.disabledItemIds = `the draft's ${ surfaceKind } nav draws ${ ids.length } item(s) as plain words; menu-map.json: their item identifiers` );
			labels.filter( ( l ) => ! known[ l ] ).forEach( ( l ) => out.missing.push( `${ e.key }: no item identifier is carried for "${ l }": menu-map.json records no such item of the ${ surfaceKind } menu for this site (run site-build.mjs --menus --apply)` ) );
		}
		const [ logoAttr ] = facts.logoBlocks.includes( block ) ? logoSource( block ) : [];
		if ( logoAttr ) {
			const hit = carried.logo( e, view );
			hit?.id && hit.url && Object.assign( out.attrs, { [ logoAttr ]: itemSource( hit ) } ) && ( out.said[ logoAttr ] = `media-map.json: ${ hit.asset }` );
			hit?.reason && out.missing.push( `${ e.key }: no ${ logoAttr } is carried: ${ hit.reason }` );
		}
		if ( null !== group && attrExists( block, 'ref' ) && surfaceKind ) {
			const id = carried.menu( surfaceKind, group, ownMenus );
			id ? Object.assign( out.attrs, { ref: id } ) && ( out.said.ref = `menu-map.json: the ${ surfaceKind } menu` ) : 'drawer' === surfaceKind && false !== carried.menuRecord && out.missing.push( `${ e.key }: no menu ref is carried for navigation group ${ group + 1 } of the drawer: menu-map.json holds no menu for it on this site (run site-build.mjs --menus --apply)` );
		}
		// A header or drawer menu block of a clone whose draft marks a header item as a page's own (R104) reads the page's own item
		// from the page's meta (lib/nav-current-item.mjs); the setting has no stored default, so only a clone that needs it carries it.
		if ( null !== group && [ 'header', 'drawer' ].includes( surfaceKind ) && attrExists( block, 'markPageOwnItem' ) && carried.navCurrent?.() ) {
			Object.assign( out.attrs, { markPageOwnItem: true } );
			out.said.markPageOwnItem = 'sites/<client>/build/nav-current.json: the draft marks a header item as a page\'s own';
		}
		// A row of the menu that ends in an arrow, typed or drawn (rules.trailingGlyph), is the item's trailing icon.
		const T = ctx.R?.trailingGlyph;
		if ( null !== group && T && block === T.block && attrExists( block, T.setting ) && surfaceKind ) {
			const trail = trailingIcons( { nav: e, rule: T, known: carried.items?.( surfaceKind, group, ownMenus ) || {}, m } );
			Object.keys( trail.icons ).length && Object.assign( out.attrs, { [ T.setting ]: trail.icons } ) && ( out.said[ T.setting ] = `the draft's rows end in an arrow; menu-map.json: their item identifiers` );
			trail.rowEnd && attrExists( block, T.position?.setting ) && Object.assign( out.attrs, { [ T.position.setting ]: T.position.value } ) && ( out.said[ T.position.setting ] = 'the draft\'s label takes the row\'s free space, so its arrow sits at the row\'s end' );
			out.missing.push( ...trail.missing );
		}
		// A menu whose rows end in chips of different looks (rules.badgeTones): the first look is the block's own, each other look a tone of it, set per item.
		const B = ctx.R?.badgeTones;
		if ( null !== group && B && block === B.block && attrExists( block, B.setting ) && surfaceKind ) {
			const tone = itemTones( { nav: e, rule: B, known: carried.items?.( surfaceKind, group, ownMenus ) || {}, m } );
			Object.keys( tone.tones ).length && Object.assign( out.attrs, { [ B.setting ]: tone.tones } ) && ( out.said[ B.setting ] = 'the draft\'s menu rows end in chips of more than one look; menu-map.json: their item identifiers' );
			out.missing.push( ...tone.missing );
		}
		// A header control that opens a mega panel is a menu bar bound to the second header menu its page-map item sits in
		// (rules.megaOpenerMenu), and the far side's links of a split header menu a bar bound to the header menu
		// (rules.splitMenu). A menu the map lacks would draw an unbound, empty bar, so it is reported.
		if ( top?.menu && attrExists( block, 'ref' ) ) {
			const id = carried.menu( top.menu );
			id ? Object.assign( out.attrs, { ref: id } ) && ( out.said.ref = `menu-map.json: the ${ top.menu } menu` ) : out.missing.push( `${ e.key }: no menu ref is carried: menu-map.json holds no ${ top.menu } menu for this site (run site-build.mjs --menus --apply)` );
		}
		// A product tile's card (rules.productTile) and a pick builder's buy box (rules.pickBuilder) show the product the site
		// build made for the draft product they name, in the setting the verdict names (`productAttribute`, else productId).
		// Without it the block would show no product, so a missing one is reported.
		const productAttr = top?.productAttribute ?? 'productId';
		if ( top?.product && attrExists( block, productAttr ) && carried.product ) {
			const hit = carried.product( top.product );
			hit?.id && Object.assign( out.attrs, { [ productAttr ]: hit.id } ) && ( out.said[ productAttr ] = `catalogue.json: the product made for draft product ${ top.product }` );
			hit?.reason && out.missing.push( `${ e.key }: no ${ productAttr } is carried: ${ hit.reason }` );
		}
		// Each half of a split header menu names the item the split falls after by the identifier the site recorded for it
		// (lib/site-build-map.mjs::itemIdentifier). Without it the block draws every item in both halves, so a missing one is
		// reported, never left out in silence.
		if ( top?.split?.after && attrExists( block, 'splitAfterItemId' ) && surfaceKind ) {
			const id = ( carried.items?.( surfaceKind, group ?? 0, ownMenus ) || {} )[ top.split.after ];
			id ? Object.assign( out.attrs, { splitAfterItemId: id } ) && ( out.said.splitAfterItemId = `menu-map.json: the ${ surfaceKind } menu's item "${ top.split.after }"` ) : out.missing.push( `${ e.key }: no splitAfterItemId is carried: menu-map.json records no item "${ top.split.after }" of the ${ surfaceKind } menu for this site (run site-build.mjs --menus --apply)` );
		}
		return out;
	}
	return { contentAttrs, carriedAttrs, wrappedBody, timeTextAttrs, wordRuns, weightAttrs, settingText, oneLook };
}
