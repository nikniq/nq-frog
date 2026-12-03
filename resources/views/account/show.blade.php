@extends('layout')
@section('title', 'Your account')
@section('content')
<div class="panel prose narrow">
    <h1>Your account</h1>
    <div class="stat-grid">
        <div><b>{{ number_format($best) }}</b><span>Best score</span></div>
        <div><b>{{ $topLevel ?: '—' }}</b><span>Top level</span></div>
        <div><b>{{ $games }}</b><span>Games</span></div>
    </div>
    <form method="POST" action="{{ route('account') }}" class="form">
        @csrf
        <label>Display name (shown on the leaderboard)
            <input name="name" value="{{ old('name', $user->name) }}" required maxlength="50">
        </label>
        @error('name')<p class="error">{{ $message }}</p>@enderror
        <button class="btn big">Save</button>
    </form>
    <h2>Signing in</h2>
    <ul>
        <li>Email: <b>{{ $user->email }}</b> {{ $user->email_verified_at ? '✓ verified' : '' }} — sign in any time with an emailed link or code.</li>
        @if ($user->google_id)<li>Google account linked ✓</li>@endif
        @if ($user->nikniq_id)<li>nikniq.com account linked ✓</li>@endif
    </ul>
</div>
@endsection
