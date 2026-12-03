@extends('layout')
@section('title', 'How to play')
@section('content')
<article class="panel prose">
    <h1>How to play</h1>
    <p>Guide your frog from the bottom of the screen to one of the five <b>home bays</b> at the top. First cross a busy road, then a river where you must ride <b>logs</b> and <b>turtles</b> — the water is deadly. Fill all five bays to advance to the next, faster level.</p>

    <h2>Controls</h2>
    <ul>
        <li>Arrow keys or <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to hop. <kbd>P</kbd> pauses, <kbd>M</kbd> mutes.</li>
        <li>On phones, swipe on the board or use the on-screen pad.</li>
        <li><b>2 players:</b> both frogs play at once on one keyboard — <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> for Player 1 (green), arrow keys for Player 2 (blue). Each has their own score, lives and timer; you share the home bays, so race for them. Highest score when both are out wins. Two-player games are not posted to the leaderboard.</li>
    </ul>

    <h2>Power-ups</h2>
    <p>Glowing bubbles pop up on the road, the median and on logs. They blink before they vanish — grab them quick.</p>
    <ul>
        <li>🛡️ <b>Shield</b> — absorbs one hit (car, water, snake or crocodile) and drops you back on safe ground.</li>
        <li>⏱️ <b>Slow-mo</b> — everything moves at half speed for 6 seconds.</li>
        <li>✨ <b>2× points</b> — doubles everything you score for 10 seconds.</li>
        <li>❤️ <b>Extra life</b> — rare. Grab it.</li>
    </ul>

    <h2>Golden eggs</h2>
    <p>Three eggs are scattered across the road and river every level. Each is worth +100, and every <b>5 eggs</b> you rescue earns a bonus life.</p>

    <h2>Hazards</h2>
    <ul>
        <li><b>Diving turtles</b> sink now and then — don't be on them when they do.</li>
        <li><b>Snake</b> (level 2+) slithers along the middle bank.</li>
        <li><b>Crocodiles</b> (level 3+) look like logs. Their back is safe; their snapping jaws are not.</li>
        <li>Scenes rotate each level: <b>dusk</b>, <b>night</b> (watch the headlights) and <b>rain</b> (with lightning).</li>
    </ul>

    <h2>Scoring</h2>
    <ul>
        <li>+10 for every new row reached on each trip.</li>
        <li>+50 for reaching a home bay, plus a bonus for time left.</li>
        <li>🔥 <b>Combo:</b> fill bays back-to-back without losing a life for ×2, ×3, up to ×4 bay points.</li>
        <li>+200 for catching the fly that visits empty bays.</li>
        <li>+1000 for filling all five bays.</li>
    </ul>
    <p>Signed-in players' solo scores are posted automatically to the <a href="{{ route('leaderboard') }}">leaderboard</a>.</p>
    <p><a class="btn" href="{{ route('play') }}">Play now</a></p>
    @include('partials.share')
</article>
@endsection
