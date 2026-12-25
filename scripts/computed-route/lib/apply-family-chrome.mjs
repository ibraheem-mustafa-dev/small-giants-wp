// Applier family: chrome. Header, footer and drawer settings the clone leaves at their defaults and the draft shows: the animated
// logo, the header strip leaving with the page, burger bars, drawer row and card hovers, a mega panel's drawer look (-drawer-look) and the tiers of the blocks inside it (-drawer-tiers), the open-status badge, the footer list
// shift, the process steps' connector and the order of a post grid's filter chips. Rules sit in apply-chrome-logo, -hover and -state; each (and -icons, a row's child icons) reads the draft's records, a
// computed read, or the client's data file, and returns nothing for a block it does not govern.
import { logoRule } from './apply-chrome-logo.mjs';
import { claimedRecords, hoverRule } from './apply-chrome-hover.mjs';
import { chipOrderRule } from './apply-chrome-chips.mjs';
import { drawerHideRule, drawerLookRule } from './apply-chrome-drawer-look.mjs';
import { drawerButtonRule, drawerGridRule } from './apply-chrome-drawer-grid.mjs';
import { drawerTiersRule } from './apply-chrome-drawer-tiers.mjs';
import { iconRule } from './apply-chrome-icons.mjs';
import { groundRule } from './apply-chrome-ground.mjs';
import { headingLevel } from './apply-chrome-heading.mjs';
import { arrowHover, itemCardHover } from './apply-chrome-cards.mjs';
import { burgerBars, connectorLine, openStatusTarget, pulseDot, stateRule, statusRules } from './apply-chrome-state.mjs';
import { closeGlyph } from './apply-chrome-closeicon.mjs';
import { drawerRowAux, drawerRowInset } from './apply-chrome-drawer-row.mjs';

export const chrome = {
	name: 'chrome',
	slots: true,
	props: [ 'display', 'position', 'color', 'height', 'width', 'column-gap', 'background-color', 'background-image', 'right', 'bottom', 'border-top-width', 'border-top-style', 'border-top-color', 'border-bottom-width', 'border-bottom-style', 'border-bottom-color', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'transform-origin' ],
	// Whether a surface needs the closed-clock read: it holds an open-status badge.
	closedClock( { saved } ) {
		return Object.values( saved ).some( ( b ) => 'sgs/business-info' === b.block && 'open-status' === b.attrs?.displayType );
	},
	// Targets for a block no pair reaches because only its parts name draft elements: `rule` names the one rule that reads each.
	partTargets: openStatusTarget,
	rules: statusRules,
	// Extra draft elements a block's rule reads beside its own.
	aux( ctx ) {
		if ( ctx.target.slot ) {
			return [];
		}
		return { 'sgs/nav-bar-menu': burgerBars, 'sgs/process-steps': connectorLine, 'sgs/timeline': connectorLine, 'sgs/business-info': pulseDot, 'sgs/nav-drawer': ( c ) => [ ...closeGlyph( c ), ...drawerRowAux( c ) ] }[ ctx.block ]?.( ctx ) ?? [];
	},
	decide( ctx ) {
		// The drawer look runs first and the rules after it read its writes as saved: the row arrow's hover colour keeps the label
		// colour this pass writes, not the one saved before it.
		const look = drawerLookRule( ctx );
		const pending = Object.fromEntries( look.filter( ( i ) => 'op' === i.status ).flatMap( ( i ) => i.writes ).filter( ( w ) => ! w.unset ).map( ( w ) => [ w.attr, w.value ] ) );
		const after = Object.keys( pending ).length ? { ...ctx, saved: { ...ctx.saved, ...pending } } : ctx;
		return [ ...look, ...drawerHideRule( ctx ), ...drawerGridRule( ctx ), ...drawerButtonRule( ctx ), ...[ drawerTiersRule, drawerRowInset, logoRule, hoverRule, iconRule, stateRule, groundRule, ( c ) => itemCardHover( { ...c, claimed: new Set( claimedRecords( c ) ) } ), arrowHover, headingLevel, chipOrderRule ].flatMap( ( rule ) => rule( after ) ) ];
	},
};
