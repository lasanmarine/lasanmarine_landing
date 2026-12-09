<?php
/**
 * Hardening that lives in the theme (the web server and Cloudflare rules are
 * documented in SECURITY.md at the repository root):
 *
 *   - the REST API does not list user accounts to visitors who are not
 *     logged in (/wp-json/wp/v2/users gave away the login names);
 *   - XML-RPC is off: nothing on the site uses it, and it is a common way to
 *     try many passwords in one request;
 *   - no WordPress version in the page head or feeds;
 *   - login: 2 failed attempts from one address lock it out for an hour,
 *     and the error never says whether the user name exists;
 *   - browser security headers on every front-end response.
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

/* --- Login attempts --------------------------------------------------------- */

const STARTER_FLEXIBLE_LOGIN_MAX  = 2;
const STARTER_FLEXIBLE_LOGIN_LOCK = HOUR_IN_SECONDS;

/** The transient key for the visitor's address (nginx passes Cloudflare's real IP). */
function starter_flexible_login_key(): string {
	$ip = (string) ( $_SERVER['REMOTE_ADDR'] ?? '' ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
	return 'lm_login_' . md5( $ip );
}

add_action(
	'wp_login_failed',
	static function () {
		$key   = starter_flexible_login_key();
		$count = (int) get_transient( $key ) + 1;
		set_transient( $key, $count, STARTER_FLEXIBLE_LOGIN_LOCK );
	}
);
add_filter(
	'authenticate',
	static function ( $user, $username ) {
		if ( '' === (string) $username ) {
			return $user;
		}
		if ( (int) get_transient( starter_flexible_login_key() ) >= STARTER_FLEXIBLE_LOGIN_MAX ) {
			return new WP_Error( 'lm_locked', __( 'Đăng nhập sai quá nhiều lần. Địa chỉ IP của bạn bị chặn đăng nhập trong 1 giờ.', 'starter-flexible' ) );
		}
		return $user;
	},
	30,
	2
);
add_action(
	'wp_login',
	static function () {
		delete_transient( starter_flexible_login_key() );
	}
);
// One message for a wrong name and a wrong password alike.
add_filter(
	'login_errors',
	static function ( $error ) {
		global $errors;
		$codes = ( $errors instanceof WP_Error ) ? $errors->get_error_codes() : array();
		if ( in_array( 'lm_locked', $codes, true ) ) {
			return $error;
		}
		if ( array_intersect( $codes, array( 'invalid_username', 'invalid_email', 'incorrect_password' ) ) ) {
			return __( '<strong>Lỗi:</strong> Tên đăng nhập hoặc mật khẩu không đúng.', 'starter-flexible' );
		}
		return $error;
	}
);

/* --- Response headers ------------------------------------------------------- */

add_action(
	'send_headers',
	static function () {
		if ( is_admin() ) {
			return;
		}
		// (X-Content-Type-Options and X-Frame-Options come from the server's
		// nginx configuration already.)
		header( 'Referrer-Policy: strict-origin-when-cross-origin' );
		header( 'Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()' );
	}
);
