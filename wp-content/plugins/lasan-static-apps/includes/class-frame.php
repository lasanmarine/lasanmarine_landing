<?php
/**
 * The safety net for apps with route handling (Store::routing()). In its
 * frame such an app lives at "/", "/login", "/student"… (assets/app-shim.js).
 * When the frame asks the server for one of those as a page — Firefox
 * reloads a frame at the address it was last at, and a browser without the
 * Navigation API cannot turn `location.href = "/login"` into an in-app move —
 * the answer is the app itself instead of the site's 404 (or home page).
 *
 * Only requests the browser marks as loading a frame (Sec-Fetch-Dest: iframe)
 * are touched; page views never are. The app is the one named by the
 * request (?lsa-app=), else the one embedded on the page that holds the frame
 * (Referer), else the one the frame last ran (cookie lsa_frame).
 *
 * @package Lasan_Static_Apps
 */

namespace Lasan\StaticApps;

defined( 'ABSPATH' ) || exit;

final class Frame {

	public static function init(): void {
		add_action( 'template_redirect', array( __CLASS__, 'serve' ), 0 );
	}

	public static function serve(): void {
		if ( 'iframe' !== strtolower( (string) ( $_SERVER['HTTP_SEC_FETCH_DEST'] ?? '' ) ) ) {
			return;
		}
		if ( ! is_404() && ! is_front_page() && ! is_home() ) {
			return;
		}
		$slug = self::requested();
		if ( '' === $slug || ! Store::routing( $slug ) ) {
			return;
		}
		$version = Store::active( $slug );
		$index   = Store::version_dir( $slug, $version ) . '/index.html';
		if ( '' === $version || ! is_file( $index ) ) {
			return;
		}
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true ); // never stored by the page cache under this address
		}
		status_header( 200 );
		nocache_headers();
		header( 'Content-Type: text/html; charset=utf-8' );
		header( 'X-Robots-Tag: noindex' );
		readfile( $index ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		exit;
	}

	/** The app the frame runs, '' when it cannot be told. */
	private static function requested(): string {
		// phpcs:disable WordPress.Security.NonceVerification -- read-only, picks which public file to send
		$named = isset( $_GET['lsa-app'] ) ? sanitize_text_field( wp_unslash( $_GET['lsa-app'] ) ) : '';
		if ( '' !== $named ) {
			return self::known( $named );
		}
		// phpcs:enable
		$referer = (string) wp_get_raw_referer();
		if ( '' !== $referer && wp_parse_url( $referer, PHP_URL_HOST ) === wp_parse_url( home_url(), PHP_URL_HOST ) ) {
			$id = url_to_postid( $referer );
			if ( $id && preg_match( '#"app":"([a-z0-9-]+)"#', (string) get_post_field( 'post_content', $id ), $m ) ) {
				return self::known( $m[1] );
			}
		}
		$cookie = isset( $_COOKIE['lsa_frame'] ) ? sanitize_text_field( wp_unslash( $_COOKIE['lsa_frame'] ) ) : '';
		return '' !== $cookie ? self::known( $cookie ) : '';
	}

	private static function known( string $slug ): string {
		$slug = Store::resolve( Store::sanitize_slug( $slug ) );
		return Store::get( $slug ) ? $slug : '';
	}
}
