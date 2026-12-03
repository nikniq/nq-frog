<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>@yield('title', 'Play') · NQ Frog</title>
    @php($metaDesc = trim($__env->yieldContent('description')) ?: 'Play Frogger free in your browser — dodge neon traffic, ride the logs, grab power-ups and climb the leaderboard. Solo or 2 players.')
    <meta name="description" content="{{ $metaDesc }}">
    <link rel="canonical" href="{{ url()->current() }}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="NQ Frog">
    <meta property="og:title" content="@yield('og_title', 'NQ Frog — play Frogger free in your browser')">
    <meta property="og:description" content="{{ $metaDesc }}">
    <meta property="og:url" content="{{ url()->current() }}">
    <meta property="og:image" content="{{ asset('img/og.png') }}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="@yield('og_title', 'NQ Frog — play Frogger free in your browser')">
    <meta name="twitter:description" content="{{ $metaDesc }}">
    <meta name="twitter:image" content="{{ asset('img/og.png') }}">
    <meta name="theme-color" content="#070b16">
    <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect x='1' y='1' width='30' height='30' rx='7' fill='%2314532d'/><text x='16' y='22' text-anchor='middle' font-size='16' font-weight='700' fill='white' font-family='sans-serif'>🐸</text></svg>">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="{{ asset('css/frog.css') }}?v={{ filemtime(public_path('css/frog.css')) }}">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>

<div class="nq-strip">
    <a href="https://nikniq.com">@include('partials.nikniq-mark') <span>← Back to <b>nikniq.com</b> games</span></a>
</div>

<header class="topbar">
    <div class="topbar-inner">
        <a href="{{ route('home') }}" class="brand">@include('partials.logo')<span>Frogger<small>by NQ</small></span></a>

        <details class="menu">
            <summary aria-label="Menu"><span></span><span></span><span></span></summary>
            <nav aria-label="Main">
                <a href="{{ route('home') }}" @class(['active' => request()->routeIs('home')])>Home</a>
                <a href="{{ route('play') }}" @class(['active' => request()->routeIs('play')])>Play</a>
                <a href="{{ route('leaderboard') }}" @class(['active' => request()->routeIs('leaderboard')])>Leaderboard</a>
                <a href="{{ route('rules') }}" @class(['active' => request()->routeIs('rules')])>How to play</a>
                <a href="https://nikniq.com" class="ext">More games ↗</a>
                <span class="sep" aria-hidden="true"></span>
                @auth
                    <a href="{{ route('account') }}" class="user" title="Account">
                        @if (auth()->user()->avatar)
                            <img src="{{ auth()->user()->avatar }}" alt="" class="avatar" referrerpolicy="no-referrer">
                        @else
                            <span class="avatar initial">{{ mb_strtoupper(mb_substr(auth()->user()->name, 0, 1)) }}</span>
                        @endif
                        <span class="uname">{{ auth()->user()->name }}</span>
                    </a>
                    <form method="POST" action="{{ route('logout') }}" class="inline">
                        @csrf
                        <button type="submit" class="btn ghost small">Log out</button>
                    </form>
                @else
                    <a href="{{ route('login') }}" @class(['active' => request()->routeIs('login')])>Log in</a>
                    <a href="{{ route('register') }}" class="btn small">Sign up free</a>
                @endauth
            </nav>
        </details>
    </div>
</header>

<main id="main" class="container">
    @if (session('status'))<div class="flash">{{ session('status') }}</div>@endif
    @yield('content')
</main>

<footer class="footer">
    <div class="footer-inner">
        <div class="f-brand">
            <a href="{{ route('home') }}" class="brand">@include('partials.logo')<span>Frogger<small>by NQ</small></span></a>
            <p>Hop across the road and river. Free in your browser — sign in to post your score.</p>
            <a href="https://nikniq.com" class="nq-back">@include('partials.nikniq-mark') Part of the <b>nikniq.com</b> games family →</a>
        </div>
        <nav aria-label="Game">
            <h4>Game</h4>
            <a href="{{ route('play') }}">Play now</a>
            <a href="{{ route('rules') }}">How to play</a>
            <a href="{{ route('leaderboard') }}">Leaderboard</a>
        </nav>
        <nav aria-label="Account">
            <h4>Account</h4>
            @auth
                <span class="muted">Signed in as {{ auth()->user()->name }}</span>
                <a href="{{ route('account') }}">Account</a>
            @else
                <a href="{{ route('login') }}">Log in</a>
                <a href="{{ route('register') }}">Create an account</a>
            @endauth
        </nav>
        <nav aria-label="nikniq.com">
            <h4>nikniq.com</h4>
            <a href="https://nikniq.com">All games</a>
        </nav>
    </div>
    <div class="footer-base">
        <span>&copy; {{ date('Y') }} NQ Frog · <a href="https://nikniq.com">nikniq.com</a></span>
    </div>
</footer>
<script>
    // The menu is a <details>: always open on wide screens, a toggle on phones.
    (() => {
        const m = document.querySelector('.menu'), mq = matchMedia('(min-width: 761px)');
        const sync = () => { m.open = mq.matches; };
        sync(); mq.addEventListener('change', sync);
    })();
</script>
<script>
    // Share buttons: native share sheet where available, copy-link fallback.
    document.addEventListener('click', async e => {
        const b = e.target.closest('[data-share]');
        if (!b) return;
        const box = b.closest('.share'), url = box.dataset.url, text = box.dataset.text;
        if (b.dataset.share === 'native' && navigator.share) {
            try { await navigator.share({ title: document.title, text, url }); } catch {}
        } else {
            try { await navigator.clipboard.writeText(`${text} ${url}`); } catch {}
            const old = b.innerHTML; b.textContent = 'Copied!'; setTimeout(() => (b.innerHTML = old), 1500);
        }
    });
    document.querySelectorAll('[data-share=native]').forEach(b => { if (!navigator.share) b.hidden = true; });
</script>
@stack('scripts')
</body>
</html>
