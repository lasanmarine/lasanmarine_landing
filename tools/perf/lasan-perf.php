<?php
/**
 * Plugin Name: Lasan perf probe (local only)
 * Description: For a request carrying "X-Lasan-Perf: 1" on a local site, appends an HTML comment
 * with the query count, time, peak memory and the callers that ran the most queries. Installed into
 * wp-content/mu-plugins by tools/perf/run.sh; never deployed (deploy ships themes, plugins, languages).
 *
 * @package Starter_Flexible
 */

if ( 'local' !== wp_get_environment_type() && 'development' !== wp_get_environment_type()
	&& ! str_starts_with( (string) ( $_SERVER['HTTP_HOST'] ?? '' ), '192.168.' )
	&& ! str_starts_with( (string) ( $_SERVER['HTTP_HOST'] ?? '' ), 'localhost' ) ) {
	return;
}
if ( '1' !== ( $_SERVER['HTTP_X_LASAN_PERF'] ?? '' ) ) {
	return;
}
if ( ! defined( 'SAVEQUERIES' ) ) {
	define( 'SAVEQUERIES', true ); // logs every query from here on; the few before mu-plugins are only counted
}

add_action(
	'shutdown',
	static function (): void {
		global $wpdb;
		if ( wp_doing_ajax() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) {
			return;
		}
		$callers = array();
		foreach ( (array) $wpdb->queries as $q ) {
			// Attribute each query to the first frame in our own code (theme or lasan plugins),
			// else to the outermost plugin/core function in the stack.
			$frames = array_map( 'trim', explode( ',', (string) ( $q[2] ?? '' ) ) );
			$own    = '';
			foreach ( array_reverse( $frames ) as $f ) {
				if ( preg_match( '/^(starter_flexible_|lasan_|Starter_Flexible_|Lasan\\\\)/', $f ) ) {
					$own = $f;
					break;
				}
			}
			$key             = '' !== $own ? $own : (string) end( $frames );
			$callers[ $key ] = ( $callers[ $key ] ?? 0 ) + 1;
		}
		arsort( $callers );
		$top = array();
		foreach ( array_slice( $callers, 0, 15, true ) as $fn => $n ) {
			$top[] = sprintf( '%4d  %s', $n, $fn );
		}
		printf(
			"\n<!-- lasan-perf queries=%d time_ms=%d peak_mb=%.1f\n%s\n-->\n",
			(int) $wpdb->num_queries,
			(int) round( ( microtime( true ) - (float) $_SERVER['REQUEST_TIME_FLOAT'] ) * 1000 ),
			memory_get_peak_usage() / 1048576,
			str_replace( '--', '- -', implode( "\n", $top ) )
		);
	},
	PHP_INT_MAX
);
