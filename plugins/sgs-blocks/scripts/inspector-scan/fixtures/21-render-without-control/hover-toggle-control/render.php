<?php
$move = $attributes['builtInMovement'] ?? true;
printf( '<div data-move="%s"></div>', esc_attr( $move ? '1' : '0' ) );
