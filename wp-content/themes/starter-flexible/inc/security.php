<?php
/**
 * Hardening that lives in the theme (the web server and Cloudflare rules are
 * documented in SECURITY.md at the repository root):
 *
 *   - the REST API does not list user accounts to visitors who are not
 *     logged in (/wp-json/wp/v2/users gave away the login names);
 *   - XML-RPC is off: nothing on the site uses it, and it is a common way to
 *     try many passwords in one request;
 *   - no WordPress version in the page head or feeds.
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_filter(
	'rest_endpoints',
	static function ( $endpoints ) {
		if ( is_user_logged_in() ) {
			return $endpoints; // the editor lists authors
		}
		foreach ( array_keys( $endpoints ) as $route ) {
			if ( 0 === strpos( $route, '/wp/v2/users' ) ) {
				unset( $endpoints[ $route ] );
			}
		}
		return $endpoints;
	}
);

// xmlrpc.php defines XMLRPC_REQUEST before it loads WordPress (and so this
// file): answer 403 before its server starts.
if ( defined( 'XMLRPC_REQUEST' ) && XMLRPC_REQUEST ) {
	status_header( 403 );
	header( 'Content-Type: text/plain; charset=utf-8' );
	exit( 'XML-RPC is disabled.' );
}
add_filter( 'xmlrpc_enabled', '__return_false' );
add_filter( 'xmlrpc_methods', static fn() => array() );
add_filter(
	'wp_headers',
	static function ( $headers ) {
		unset( $headers['X-Pingback'] );
		return $headers;
	}
);
remove_action( 'wp_head', 'wp_generator' );
add_filter( 'the_generator', '__return_empty_string' );
