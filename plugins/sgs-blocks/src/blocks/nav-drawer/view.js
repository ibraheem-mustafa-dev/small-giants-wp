/**
 * SGS Nav Drawer — frontend interactivity.
 *
 * The drawer owns no open/close behaviour of its own: open, close, focus, the Tab trap, the scroll lock, Escape,
 * the body-reparent, the scrim and the open motion state all live in the drawer controller
 * (src/shared/nav-interactivity/drawer-control.js, printed inline by includes/drawer-early.php), which resolves this
 * drawer by its `id` (= drawerRef) and its `[data-sgs-nav-close]` ×. Do NOT re-implement any of it here.
 *
 * Importing `@sgs/nav-store` registers `store('sgs/nav')`, so the store exists whenever a drawer is on the page.
 *
 * @package
 */

// eslint-disable-next-line import/no-unresolved -- a webpack external: the script module `@sgs/nav-store` (one copy per page).
import '@sgs/nav-store';
import { bootSvgParts } from '../../shared/svg-parts/svg-parts';

// A drawer logo printed inline can animate its named parts (src/shared/svg-parts/svg-parts.js).
bootSvgParts();
