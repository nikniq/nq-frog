@extends('layout')
@section('title', 'Sign up')
@section('content')
<div class="auth">
    <div class="auth-art" aria-hidden="true">@include('partials.logo')<h2>Create your account</h2><p>Free. Keep your name and progress across devices.</p></div>
    <form method="POST" action="{{ route('register') }}" class="panel form">
        @csrf
        <h1>Create an account</h1>
        <p class="small">Already registered? <a href="{{ route('login') }}">Log in</a></p>
        @include('auth._oauth')
        <label>Name <input name="name" value="{{ old('name') }}" required autofocus maxlength="50" autocomplete="nickname"></label>
        @error('name')<p class="error">{{ $message }}</p>@enderror
        <label>Email <input type="email" name="email" value="{{ old('email') }}" required autocomplete="email"></label>
        @error('email')<p class="error">{{ $message }}</p>@enderror
        <p class="small muted">No password needed — we'll email you a link to confirm your address and sign in. You can add a password later.</p>
        <button class="btn big">Email me a sign-up link</button>
    </form>
</div>
@endsection
