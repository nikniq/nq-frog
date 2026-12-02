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
        <label>Password <span class="muted">(optional)</span> <input type="password" name="password" autocomplete="current-password"></label>
        <p class="small muted">Leave the password blank and we'll email you a sign-in link.</p>
        <label class="check"><input type="checkbox" name="remember"> Remember me</label>
        <button class="btn big">Continue</button>
    </form>
</div>
@endsection
