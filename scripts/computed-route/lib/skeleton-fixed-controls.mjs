// What a draft fixes to the viewport that is no block (Spec 48 FR-48-6, FR-48-84; Spec 18). A back-to-top control and a reading
// progress bar are the Floating UI's site options: the row of the removed element carries them (`siteOptions`), and the site build
// applies them (lib/site-build-options.mjs::skeletonSiteOptions). A bar pinned across the bottom edge, a cookie consent banner and a
// popup that opens by itself are features the framework does not have: the row says which (`missingFeature`,
// lib/intake-missing.mjs::skeletonMissing). The option names, limits and words are data/skeleton-decisions.json's
// (`rules.backToTop.floating`, `rules.readingProgress`, `rules.persistentBar`, `rules.cookieConsent`, `rules.timedPopup`).
import { specHit } from './skeleton-facts.mjs';
import { renderedWidths } from './element-facts.mjs';
import { parseColour, toHex } from './normalise.mjs';

// Whether the browser draws the element fixed to the viewport at every width it shows.
export const fixedThroughout = ( e ) => renderedWidths( e ).length > 0 && renderedWidths( e ).every( ( w ) => 'fixed' === e.position?.[ w ] );

// A declared colour as the Customiser's colour settings hold one (six digits), or null: a colour with any transparency, a gradient
// or a keyword is no value they take.
const opaqueHex = ( value ) => {
	const c = parseColour( value ?? '' );
	return c && 1 === c.a ? toHex( c ) : null;
};

// The back-to-top options a fixed control sets: switched on, the side of the screen it sits on (where its box is drawn at the
// widest width it shows), and its background and glyph colour where the draft declares an opaque one. options: the option
// names ({ enabled, position, background, icon }); st: the element's declared style.
export function backToTopOptions( { e, st, options } ) {
	const widest = renderedWidths( e ).at( -1 );
	const box = e.box?.[ widest ];
	const background = opaqueHex( st[ 'background-color' ] || st.background );
	const icon = opaqueHex( st.color );
	return {
		[ options.enabled ]: true,
		...( box ? { [ options.position ]: box.x + box.w / 2 < widest / 2 ? 'left' : 'right' } : {} ),
		...( background ? { [ options.background ]: background } : {} ),
		...( icon ? { [ options.icon ]: icon } : {} ),
	};
}

// The feature a fixed element is that the framework lacks, as { rule, missingFeature }, or null. A cookie consent banner is told by
// its words. A persistent bar is drawn across the viewport (`minShare` of it, no taller than `maxHeightPx`, at every width it shows),
// declares the bottom edge and no top, and holds a link or a button; on a commerce surface such a bar is the product block's
// own (its sticky add-to-basket bar), so none is listed there.
export function missingFixedFeature( { e, st, text, R, m, commerce = null } ) {
	if ( ! fixedThroughout( e ) ) {
		return null;
	}
	if ( R.cookieConsent && specHit( R.cookieConsent, `${ text } ${ e.allText ?? '' } ${ e.attrs?.[ 'aria-label' ] ?? '' }` ) ) {
		return { rule: 'cookieConsent', missingFeature: R.cookieConsent.reason };
	}
	const bar = R.persistentBar;
	const holds = ( x ) => [ 'a', 'button' ].includes( x.tag ) || m.kids( x ).some( holds );
	const across = ( w ) => e.box?.[ w ]?.w >= bar.minShare * w && e.box[ w ].h <= bar.maxHeightPx;
	const atBottom = 0 === Number.parseFloat( st.bottom ) && ! st.top;
	return bar && ! commerce && atBottom && renderedWidths( e ).every( across ) && holds( e ) ? { rule: 'persistentBar', missingFeature: bar.reason } : null;
}

// The missing feature a modal surface is when the handoff says it opens by itself (`openedBy`, its surfaces.json opened_by words:
// after a delay, on exit intent), or null.
export const timedPopup = ( { kind, openedBy, R } ) => ( 'modal' === kind && R.timedPopup && openedBy && specHit( R.timedPopup, openedBy ) ? `${ R.timedPopup.reason } (the handoff: "${ openedBy.slice( 0, 80 ) }")` : null );
