<?php
$move  = $attributes['builtInMovement'] ?? true;
$other = $attributes['unlistedMovement'] ?? true;
printf( '<div data-move="%s" data-other="%s"></div>', esc_attr( $move ? '1' : '0' ), esc_attr( $other ? '1' : '0' ) );
