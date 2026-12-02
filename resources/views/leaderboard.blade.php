@extends('layout')
@section('title', 'Leaderboard')
@section('content')
<article class="panel">
    <h1>Leaderboard</h1>
    <nav class="tabs" aria-label="Period">
        @foreach (['all' => 'All time', 'month' => 'This month', 'week' => 'This week'] as $k => $label)
            <a href="{{ route('leaderboard', $k === 'all' ? [] : ['period' => $k]) }}" @class(['active' => $period === $k])>{{ $label }}</a>
        @endforeach
    </nav>
    @if ($best->isEmpty())
        <p class="muted">No scores yet — <a href="{{ route('play') }}">be the first</a>.</p>
    @else
        <table class="board-table">
            <thead><tr><th>#</th><th>Player</th><th class="num">Best</th><th class="num">Top level</th><th class="num">Games</th></tr></thead>
            <tbody>
            @foreach ($best as $i => $row)
                <tr @class(['me' => auth()->id() === $row->user_id])>
                    <td>{{ $i + 1 }}</td>
                    <td>{{ $row->user?->name ?? 'Unknown' }}</td>
                    <td class="num">{{ number_format($row->best) }}</td>
                    <td class="num">{{ $row->level }}</td>
                    <td class="num">{{ $row->games }}</td>
                </tr>
            @endforeach
            </tbody>
        </table>
    @endif
    <p class="small muted" style="margin-top:16px">
        @auth Your personal best: <b>{{ number_format((int) $mine) }}</b>.
        @else <a href="{{ route('login') }}">Log in</a> to get on the board.
        @endauth
    </p>
    <p><a class="btn" href="{{ route('play') }}">Play now</a></p>
</article>
@endsection
