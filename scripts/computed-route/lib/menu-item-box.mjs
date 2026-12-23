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
