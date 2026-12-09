<?php
/**
 * The login screen (wp-login.php) in the site's own look.
 *
 * A split screen: the home page's photograph of the yard on the left, under
 * a navy wash, with a small engineering caption; the form on plain white on
 * the right. No floating card, no glow, no pill buttons: hairlines, square
 * corners and one solid navy button. Phones get the form alone.
 *
 * Only CSS, a heading and two filters: the form, its fields and its security
 * (inc/security.php) are WordPress's own.
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_filter( 'login_headerurl', static fn() => home_url( '/' ) );
add_filter( 'login_headertext', static fn() => starter_flexible_company_name() );

// A heading for the plain sign-in form (not for lost password, reset, etc.).
add_filter(
	'login_message',
	static function ( $message ) {
		$action = isset( $_REQUEST['action'] ) ? sanitize_key( wp_unslash( $_REQUEST['action'] ) ) : 'login'; // phpcs:ignore WordPress.Security.NonceVerification
		if ( 'login' !== $action ) {
			return $message;
		}
		return '<div class="lm-login-head"><p class="lm-login-kicker">Lasan Marine · CMS</p><h2 class="lm-login-title">Đăng nhập quản trị</h2></div>' . $message;
	}
);

/** The photograph on the left: the home page hero, at a size that fills half a screen. */
function starter_flexible_login_photo(): string {
	$found = get_posts(
		array(
			'post_type'   => 'attachment',
			'name'        => 'look-up-look-down-photography-pl-vqprmpzi-unsplash',
			'numberposts' => 1,
		)
	);
	if ( ! $found ) {
		return '';
	}
	$src = wp_get_attachment_image_src( $found[0]->ID, '1536x1536' ) ?: wp_get_attachment_image_src( $found[0]->ID, 'full' );
	return $src ? (string) $src[0] : '';
}

add_action(
	'login_enqueue_scripts',
	static function () {
		$theme_uri = get_template_directory_uri();
		$dist      = $theme_uri . '/fe/dist/';
		$logo_id   = (int) starter_flexible_setting( 'header_logo', 0 );
		$logo      = $logo_id ? (string) wp_get_attachment_image_url( $logo_id, 'full' ) : $theme_uri . '/assets/images/logo-lasan.svg';
		$photo     = starter_flexible_login_photo();
		$photo_css = '' !== $photo ? "url('{$photo}') center / cover no-repeat," : '';

		$fonts = '';
		foreach ( array( 'vietnamese', 'latin-ext', 'latin' ) as $subset ) {
			$fonts .= "@font-face{font-family:'Manrope Variable';font-style:normal;font-weight:200 800;font-display:swap;src:url('{$dist}manrope-{$subset}-wght-normal.woff2') format('woff2')}";
			foreach ( array( 400, 500, 600 ) as $w ) {
				$fonts .= "@font-face{font-family:'Be Vietnam Pro';font-style:normal;font-weight:{$w};font-display:swap;src:url('{$dist}be-vietnam-pro-{$subset}-{$w}-normal.woff2') format('woff2')}";
			}
		}

		$css = $fonts . <<<CSS
:root {
	--lm-navy: #0b1b4c;
	--lm-marine: #0a72c8;
	--lm-aqua: #14c8c8;
	--lm-steel: #536173;
	--lm-mute: #7a8696;
	--lm-line: #dfe5ec;
	--lm-panel: 52vw;
}
html { background: #fff; }
body.login {
	min-height: 100vh;
	background: #fff;
	color: var(--lm-navy);
	font-family: 'Be Vietnam Pro', system-ui, sans-serif;
}

/* --- the photograph ------------------------------------------------------ */
body.login::before {
	content: '';
	position: fixed;
	inset: 0 auto 0 0;
	width: var(--lm-panel);
	background:
		linear-gradient(180deg, rgba(11, 27, 76, 0.35) 0%, rgba(11, 27, 76, 0.82) 100%),
		{$photo_css}
		var(--lm-navy);
}
/* The caption, set like a title block on a drawing. */
body.login::after {
	content: 'LASAN MARINE  —  Thiết kế tàu & phần mềm hàng hải\A Nha Trang, Khánh Hòa';
	white-space: pre;
	position: fixed;
	left: 48px;
	bottom: 44px;
	padding: 14px 0 0;
	border-top: 1px solid rgba(255, 255, 255, 0.45);
	color: rgba(255, 255, 255, 0.86);
	font-family: 'Manrope Variable', sans-serif;
	font-size: 12.5px;
	font-weight: 600;
	letter-spacing: 0.06em;
	line-height: 1.9;
}

/* --- the form column ----------------------------------------------------- */
#login {
	box-sizing: border-box;
	width: auto;
	max-width: none;
	min-height: calc(100vh - 90px);
	margin: 0 0 0 var(--lm-panel);
	padding: 12vh clamp(32px, 7vw, 120px) 24px;
	display: flex;
	flex-direction: column;
}
#login > *,
#login > * * { box-sizing: border-box; }
#login > * { width: 100%; max-width: 380px; }
.login h1 { text-align: left; }
.login h1 a {
	width: 168px;
	height: 26px;
	margin: 0 0 40px;
	background: url('{$logo}') left center / contain no-repeat;
}
.lm-login-head { margin: 0 0 24px; }
.lm-login-kicker {
	margin: 0 0 8px;
	color: var(--lm-marine);
	font-family: 'Manrope Variable', sans-serif;
	font-size: 12px;
	font-weight: 700;
	letter-spacing: 0.12em;
	text-transform: uppercase;
}
.lm-login-title {
	margin: 0;
	color: var(--lm-navy);
	font-family: 'Manrope Variable', sans-serif;
	font-size: 28px;
	font-weight: 700;
	letter-spacing: -0.02em;
	line-height: 1.2;
}
.login form {
	margin: 0;
	padding: 0;
	border: 0;
	background: none;
	box-shadow: none;
	overflow: visible;
}
.login form p,
.login .user-pass-wrap { margin-bottom: 0; }
.login label {
	display: block;
	margin-bottom: 6px;
	color: var(--lm-steel);
	font-size: 13.5px;
	font-weight: 500;
}
.login form .input,
.login input[type="text"],
.login input[type="password"],
.login input[type="email"] {
	min-height: 46px;
	margin: 0 0 18px;
	padding: 6px 12px;
	border: 1px solid var(--lm-line);
	border-radius: 4px;
	background: #fff;
	color: var(--lm-navy);
	font-size: 16px;
	box-shadow: none;
}
.login form .input:focus,
.login input[type="text"]:focus,
.login input[type="password"]:focus {
	border-color: var(--lm-navy);
	box-shadow: inset 0 0 0 1px var(--lm-navy);
	outline: none;
}
.login .button.wp-hide-pw { height: 46px; color: var(--lm-steel); }
.login .button.wp-hide-pw:hover { color: var(--lm-navy); }
.login .button.wp-hide-pw:focus { border-color: transparent; box-shadow: inset 0 0 0 2px var(--lm-navy); }
.login .forgetmenot { float: none; margin: 0 0 20px; }
.login .forgetmenot label { display: inline; margin: 0; font-size: 14px; color: var(--lm-steel); }
.login input[type="checkbox"] { accent-color: var(--lm-navy); border-color: var(--lm-line); border-radius: 3px; }
.login .submit { margin: 0; }
.wp-core-ui .button-primary,
.login .button-primary {
	float: none;
	width: 100%;
	min-height: 48px;
	border: 0;
	border-radius: 4px;
	background: var(--lm-navy);
	font-family: 'Manrope Variable', sans-serif;
	font-size: 15px;
	font-weight: 700;
	letter-spacing: 0.01em;
	text-shadow: none;
	box-shadow: none;
	transition: background 160ms ease;
}
.wp-core-ui .button-primary:hover { background: #13307e; }
.wp-core-ui .button-primary:focus { background: #13307e; box-shadow: 0 0 0 2px #fff, 0 0 0 4px var(--lm-navy); }

/* Links under the form, side by side and quiet. */
.login #nav,
.login #backtoblog {
	margin: 0;
	padding: 0;
	font-size: 13.5px;
	text-align: left;
}
.login #nav { margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--lm-line); }
.login #backtoblog { margin-top: 10px; }
.login #nav a,
.login #backtoblog a { color: var(--lm-steel); text-decoration: none; }
.login #nav a:hover,
.login #backtoblog a:hover { color: var(--lm-navy); text-decoration: underline; text-underline-offset: 3px; }

/* Messages: a ruled note, not a card. */
.login .message,
.login .notice,
.login .success,
.login #login_error {
	margin: 0 0 20px;
	padding: 10px 14px;
	border: 0;
	border-left: 3px solid var(--lm-marine);
	border-radius: 0;
	background: #f4f7fb;
	box-shadow: none;
	font-size: 14px;
}
.login #login_error { border-left-color: #c62828; background: #fdf3f3; }

.login .language-switcher {
	margin: 0 0 0 var(--lm-panel);
	padding: 0 clamp(32px, 7vw, 120px) 32px;
	text-align: left;
}
.login #language-switcher { display: flex; align-items: center; gap: 8px; }
.login .language-switcher label { margin: 0; color: var(--lm-mute); font-size: 13px; white-space: nowrap; }
.login .language-switcher .dashicons { display: none; }
.login .language-switcher select { min-height: 34px; border-color: var(--lm-line); border-radius: 4px; font-size: 13px; }
.login .language-switcher .button { min-height: 34px; border-color: var(--lm-line); border-radius: 4px; color: var(--lm-navy); font-size: 13px; }
.login .privacy-policy-page-link { text-align: left; }

/* Tablets and phones: the form alone, full width. */
@media (max-width: 900px) {
	body.login::before,
	body.login::after { display: none; }
	#login { margin: 0; padding: 48px 24px 32px; min-height: 0; }
	.login .language-switcher { margin: 0; padding: 0 24px 32px; }
	#login > * { max-width: 420px; margin-left: auto; margin-right: auto; }
}
CSS;

		wp_add_inline_style( 'login', $css );
	}
);
