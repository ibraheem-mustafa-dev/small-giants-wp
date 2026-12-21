// Applier family: a drawer panel that scrolls its middle between a header and a footer band. The draft keeps the footer at the bottom
// of the panel while the list scrolls; the block's own settings do the same (lib/apply-drawer-pin.mjs): the drawer's `chromeSticky`
// and the footer container's `pinEdge` 'bottom'. The top pin of a sticky draft column is lib/apply-family-pin.mjs.
import { chromeStickyItem, footerPinItem } from './apply-drawer-pin.mjs';

export const drawerpin = {
	name: 'drawerpin',
	props: [ 'position', 'bottom' ],
	decide: ( ctx ) => [ ...chromeStickyItem( ctx ), ...footerPinItem( ctx ) ],
};
