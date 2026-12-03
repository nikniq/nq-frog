@extends('layout')
@section('title', 'Play Frogger')
@section('content')
<div class="game">
    <div class="game-head">
        <div class="stats">
            <span><i class="dot p1"></i>Score <b id="score">0</b></span>
            <span id="p2stat" hidden><i class="dot p2"></i>P2 <b id="score2">0</b> · ♥ <b id="lives2">3</b></span>
            <span>Level <b id="level">1</b></span>
            <span>Lives <b id="lives">3</b></span>
            <span>Best <b id="best">{{ auth()->user()?->scores()->max('score') ?? 0 }}</b></span>
            <button type="button" id="mute" class="mute" aria-label="Toggle sound">🔊</button>
        </div>
        <a href="{{ route('leaderboard') }}" class="small">Leaderboard →</a>
    </div>

    <div class="board-wrap stage">
        <canvas id="canvas" width="520" height="600" aria-label="Frogger game board"></canvas>
        <div id="overlay" class="overlay">
            <div class="panel">
                <h2 id="ov-title">Frogger</h2>
                <p id="ov-msg">Get all five frogs home. Grab power-ups, rescue golden eggs, chain bays for combos. Arrow keys / WASD or swipe to hop.</p>
                <p class="small muted">2 players on one keyboard: <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> = P1 (green), arrows = P2 (blue).</p>
                @guest<p class="small"><a href="{{ route('login') }}">Log in</a> or <a href="{{ route('register') }}">sign up</a> to post your score on the leaderboard.</p>@endguest
                <div class="ov-actions">
                    <button type="button" class="btn" id="start">1 Player</button>
                    <button type="button" class="btn alt" id="start2">2 Players</button>
                </div>
                @include('partials.share', ['url' => route('home'), 'hidden' => true])
            </div>
        </div>
    </div>

    <div class="dpad" aria-label="Controls">
        <button type="button" data-d="up" aria-label="Up">▲</button>
        <button type="button" data-d="left" aria-label="Left">◀</button>
        <button type="button" data-d="down" aria-label="Down">▼</button>
        <button type="button" data-d="right" aria-label="Right">▶</button>
    </div>
</div>
@endsection

@push('scripts')
<script>
    window.FROG = {
        authed: @json(auth()->check()),
        scoreUrl: @json(route('scores.store')),
        debug: @json((bool) config('app.debug')),
    };
    // Guests keep their best score in this browser.
    if (!window.FROG.authed) document.getElementById('best').textContent = localStorage.getItem('frog-best') || 0;
</script>
<script src="{{ asset('js/frog.js') }}?v={{ filemtime(public_path('js/frog.js')) }}"></script>
@endpush
