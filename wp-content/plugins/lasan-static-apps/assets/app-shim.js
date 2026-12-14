/*
 * Lasan Static Apps: written into an app's index.html (inline, first thing
 * in <head>) when the app needs it. Config comes in as `c`:
 *   slug, title  the app
 *   base    the version's folder URL ("https://…/static-apps/x/1.2.0/")
 *   routes  first path segments the app routes on (["login", "student"…]),
 *           or null when it has no routes of its own to fix
 *   api     server to send the app's API calls to ("https://api.example.com"),
 *           or ""; prefixes: the paths that are API calls (["/api"])
 *
 * Routes: an app built for the root of a domain (React Router, Vue Router…
 * with "/login", "/student") is not at the root here but in its version
 * folder, so it would show its "not found" page, and `location.href =
 * "/login"` would leave the app for the site's 404. In its frame the app is
 * told it is at "/" (the address of the frame only, nobody sees it), and a
 * page load to one of its routes is turned into an in-app move instead. Opened
 * on its own (not in a frame) the app first puts itself into a full-window
 * frame, so the same holds there and a reload still works.
 *
 * Plain ES5, no dependencies: it runs before the app's own code.
 */
( function ( c ) {
	var loc = window.location;

	if ( c.routes ) {
		var framed = false;
		try {
			framed = window.self !== window.top;
		} catch ( e ) {
			framed = true;
		}
		if ( ! framed ) {
			window.stop();
			document.documentElement.innerHTML =
				'<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"></head>' +
				'<body style="margin:0"><iframe allow="fullscreen; clipboard-write" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe></body>';
			document.title = c.title || '';
			document.querySelector( 'iframe' ).src = loc.href;
			return;
		}

		var own = new URL( c.base ).pathname;
		var mine = function ( u ) {
			if ( u.origin !== loc.origin || u.pathname.indexOf( own ) === 0 ) {
				return false;
			}
			if ( /\.[a-z0-9]{2,5}$/i.test( u.pathname ) ) {
				return false; // a file, not a route
			}
			var seg = u.pathname.split( '/' )[ 1 ] || '';
			return ! c.routes.length || seg === '' || c.routes.indexOf( seg ) !== -1;
		};
		var go = function ( path, replace ) {
			var s = window.history.state;
			var idx = s && typeof s.idx === 'number' ? s.idx : 0;
			var state = { usr: null, key: Math.random().toString( 36 ).slice( 2, 10 ), idx: replace ? idx : idx + 1 };
			window.history[ replace ? 'replaceState' : 'pushState' ]( state, '', path );
			window.dispatchEvent( new PopStateEvent( 'popstate', { state: state } ) );
		};

		// Which app this frame runs, for the server when a frame asks for one of
		// its routes as a page (a reload in Firefox, a move the browser could not
		// catch): it answers with the app instead of its 404 (Frame::serve()).
		document.cookie = 'lsa_frame=' + encodeURIComponent( c.slug ) + '; path=/; SameSite=Lax';

		// Start at the app's root ("/?lsa-app=…": the query keeps the page cache
		// off it, and names the app); the files keep their real address via <base>.
		// Served by the server at one of its routes already: stay there.
		if ( loc.pathname.indexOf( own ) === 0 ) {
			window.history.replaceState( window.history.state, '', '/?lsa-app=' + encodeURIComponent( c.slug ) + loc.hash );
		}

		if ( window.navigation && window.navigation.addEventListener ) {
			window.navigation.addEventListener( 'navigate', function ( e ) {
				if ( ! e.cancelable || e.hashChange || e.downloadRequest || e.formData || e.destination.sameDocument ) {
					return;
				}
				if ( e.navigationType !== 'push' && e.navigationType !== 'replace' ) {
					return;
				}
				var u = new URL( e.destination.url );
				if ( ! mine( u ) ) {
					return;
				}
				e.preventDefault();
				var replace = e.navigationType === 'replace';
				setTimeout( function () {
					go( u.pathname + u.search + u.hash, replace );
				}, 0 );
			} );
		}
	}

	if ( c.api ) {
		var api = c.api.replace( /\/+$/, '' );
		var fix = function ( raw ) {
			var u;
			try {
				u = new URL( String( raw ), loc.href );
			} catch ( e ) {
				return raw;
			}
			if ( u.origin !== loc.origin ) {
				return raw;
			}
			for ( var i = 0; i < c.prefixes.length; i++ ) {
				var p = c.prefixes[ i ];
				if ( u.pathname === p || u.pathname.indexOf( p + '/' ) === 0 ) {
					return api + u.pathname + u.search + u.hash;
				}
			}
			return raw;
		};
		var f = window.fetch;
		if ( f ) {
			window.fetch = function ( input, init ) {
				if ( input && typeof input === 'object' && 'url' in input ) {
					var to = fix( input.url );
					input = to !== input.url ? new Request( to, input ) : input;
				} else {
					input = fix( input );
				}
				return f.call( this, input, init );
			};
		}
		var open = XMLHttpRequest.prototype.open;
		XMLHttpRequest.prototype.open = function ( method, url ) {
			var args = Array.prototype.slice.call( arguments );
			args[ 1 ] = fix( url );
			return open.apply( this, args );
		};
	}
} )
