@extends('layout')
@section('title', 'Log in')
@section('content')
<div class="auth">
    <div class="auth-art" aria-hidden="true">@include('partials.logo')<h2>Welcome back</h2><p>Pick up where you left off.</p></div>
    <form method="POST" action="{{ route('login') }}" class="panel form">
        @csrf
        <h1>Log in</h1>
        <p class="small">New here? <a href="{{ route('register') }}">Create a free account</a></p>
        @include('auth._oauth')
        <label>Email <input type="email" name="email" value="{{ old('email') }}" required autofocus autocomplete="email"></label>
        @error('email')<p class="error">{{ $message }}</p>@enderror
        <p class="small muted">No passwords — we'll email you a sign-in link and a 6-digit code to confirm it's you.</p>
        <button class="btn big">Email me a sign-in link</button>
    </form>
</div>
@endsection
