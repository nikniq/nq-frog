@extends('layout')
@section('title', 'Play Frogger')
@section('content')
<div class="game">
    <div class="game-head">
        <div class="stats">
            <span>Score <b id="score">0</b></span>
            <span>Level <b id="level">1</b></span>
            <span>Lives <b id="lives">3</b></span>
            <span>Best <b id="best">{{ auth()->user()?->scores()->max('score') ?? 0 }}</b></span>
            <button type="button" id="mute" class="mute" aria-label="Toggle sound">🔊</button>
        </div>
        <a href="{{ route('leaderboard') }}" class="small">Leaderboard →</a>
    </div>

    <div class="board-wrap">
        <canvas id="canvas" width="520" height="600" aria-label="Frogger game board"></canvas>
        <div id="overlay" class="overlay">
            <div class="panel">
                <h2 id="ov-title">Frogger</h2>
                <p id="ov-msg">Get all five frogs home. Arrow keys / WASD or swipe to hop. Catch the fly for +200!</p>
                @guest<p class="small"><a href="{{ route('login') }}">Log in</a> or <a href="{{ route('register') }}">sign up</a> to post your score on the leaderboard.</p>@endguest
                <button type="button" class="btn" id="start">Start</button>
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
    };
    // Guests keep their best score in this browser.
    if (!window.FROG.authed) document.getElementById('best').textContent = localStorage.getItem('frog-best') || 0;
</script>
<script src="{{ asset('js/frog.js') }}?v={{ filemtime(public_path('js/frog.js')) }}"></script>
@endpush
