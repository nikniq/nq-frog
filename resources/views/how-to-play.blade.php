@extends('layout')
@section('title', 'How to play')
@section('content')
<article class="panel prose">
    <h1>How to play Frogger</h1>
    <p>Guide your frog from the bottom of the screen to one of the five <b>home bays</b> at the top. First cross a busy road, then a river where you must ride on <b>logs</b> and <b>turtles</b> — the water is deadly. Fill all five bays to advance to the next, faster level.</p>
    <h2>Controls</h2>
    <ul>
        <li>Arrow keys or <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to hop. <kbd>P</kbd> pauses, <kbd>M</kbd> mutes.</li>
        <li><b>2 players:</b> both frogs play at once on one keyboard — <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> for Player 1 (green), arrow keys for Player 2 (blue). Each has their own score, lives and timer; you share the home bays, so race for them. Highest score when both are out wins. Two-player games are not posted to the leaderboard.</li>
        <li>On phones, swipe on the board or use the on-screen pad.</li>
    </ul>
    <h2>Scoring</h2>
    <ul>
        <li>+10 for every new row reached on each trip.</li>
        <li>+50 for reaching a home bay, plus a bonus for time left.</li>
        <li>+200 extra for catching the fly that visits empty bays.</li>
        <li>+1000 for filling all five bays.</li>
        <li>You lose a life if hit by a car, falling in the river, being carried off-screen or running out of time.</li>
    </ul>
    <p>Signed-in players' scores are posted automatically to the <a href="{{ route('leaderboard') }}">leaderboard</a>.</p>
    <p><a class="btn" href="{{ route('play') }}">Play now</a></p>
</article>
@endsection
