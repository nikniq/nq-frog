@extends('layout')
@section('title', 'Play Frogger free in your browser')
@section('og_title', 'NQ Frog — the neon Frogger you can play in your browser')
@section('content')
@php
    // Cached briefly: this is the busiest page and doesn't need to be live to the second.
    [$top, $games] = \Illuminate\Support\Facades\Cache::remember('home-board', 60, fn () => [
        \App\Models\Score::query()
            ->selectRaw('user_id, MAX(score) as best')->groupBy('user_id')->orderByDesc('best')->limit(5)
            ->with('user:id,name')->get(),
        \App\Models\Score::count(),
    ]);
@endphp

<section class="hero">
    <div class="hero-copy">
        <span class="eyebrow">Free · No download · Solo or 2 players</span>
        <h1>Hop the traffic.<br><span class="grad">Ride the river.</span><br>Top the board.</h1>
        <p class="lead">A modern take on the arcade classic. Dodge neon traffic, surf logs and diving turtles, grab power-ups and golden eggs — then challenge a friend on the same keyboard.</p>
        <div class="cta-row">
            <a href="{{ route('play') }}" class="btn big-cta">▶ Play now — it's free</a>
            <a href="{{ route('play') }}#two" class="btn alt-cta">👥 2-player mode</a>
        </div>
        <p class="small muted">No account needed to play. <a href="{{ route('register') }}">Sign up with just your email</a> to post scores.</p>
    </div>
    <a href="{{ route('play') }}" class="hero-shot" aria-label="Play now">
        <img src="{{ asset('img/screenshot.jpg') }}" alt="NQ Frog gameplay: two frogs crossing a neon road below a river of logs and turtles" width="520" height="600">
        <span class="play-badge">▶</span>
    </a>
</section>

<section class="features">
    <h2 class="section-title">Everything you loved — <span class="grad">levelled up</span></h2>
    <div class="feature-grid">
        <article><span class="ic">⚡</span><h3>Power-ups</h3><p>Shields, slow-motion, double points and extra lives appear on the map. Grab them before they vanish.</p></article>
        <article><span class="ic">🥚</span><h3>Golden eggs</h3><p>Rescue eggs scattered across the road and river. Collect five for a bonus life.</p></article>
        <article><span class="ic">👥</span><h3>2 players, 1 keyboard</h3><p>WASD vs arrows. Race your friend for the home bays — highest score wins.</p></article>
        <article><span class="ic">🌙</span><h3>Day, night &amp; rain</h3><p>Every level changes the scene — dusk, a dark night lit by headlights, then a rainstorm.</p></article>
        <article><span class="ic">🔥</span><h3>Combos</h3><p>Fill bays back-to-back without losing a life to build a score multiplier up to ×4.</p></article>
        <article><span class="ic">🏆</span><h3>Global leaderboard</h3><p>Sign in with email, Google or nikniq.com and see how you stack up — all time, this month, this week.</p></article>
    </div>
</section>

<section class="steps">
    <div><b>1</b><h3>Hop</h3><p>Arrow keys, WASD, swipe or the on-screen pad.</p></div>
    <div><b>2</b><h3>Survive</h3><p>Cross five lanes of traffic, then ride logs and turtles over the river.</p></div>
    <div><b>3</b><h3>Fill the bays</h3><p>Land all five frogs home to clear the level. It only gets faster.</p></div>
</section>

<section class="split">
    <div class="panel">
        <h2>🏆 Top players</h2>
        @if ($top->isEmpty())
            <p class="muted">No scores yet. The top spot is yours for the taking.</p>
        @else
            <ol class="mini-board">
                @foreach ($top as $row)
                    <li><span>{{ $row->user?->name ?? 'Unknown' }}</span><b>{{ number_format($row->best) }}</b></li>
                @endforeach
            </ol>
        @endif
        <p class="small muted">{{ number_format($games) }} games played so far.</p>
        <a href="{{ route('leaderboard') }}" class="btn ghost">Full leaderboard →</a>
    </div>
    <div class="panel">
        <h2>📣 Challenge your friends</h2>
        <p class="muted">Send NQ Frog to someone who thinks they're better at Frogger than you.</p>
        @include('partials.share', ['text' => 'I just found a neon Frogger you can play in your browser 🐸 Think you can beat me?'])
    </div>
</section>

<section class="final-cta">
    <h2>Ready? Your frog is waiting.</h2>
    <a href="{{ route('play') }}" class="btn big-cta">▶ Start playing</a>
</section>
@endsection
