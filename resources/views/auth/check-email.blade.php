@extends('layout')
@section('title', 'Check your email')
@section('content')
<div class="panel prose center narrow">
    <h1>Check your email 📬</h1>
    <p>We've sent a sign-in link and a 6-digit code to <b>{{ $email ?: 'your email address' }}</b> (if it can be used). Click the link, or type the code here.</p>
    @if ($email)
        <form method="POST" action="{{ route('auth.code') }}" class="form code-form">
            @csrf
            <label for="code" class="sr-only">6-digit code</label>
            <input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" placeholder="123 456" required autofocus>
            @error('code')<p class="error">{{ $message }}</p>@enderror
            <button class="btn big">Verify &amp; sign in</button>
        </form>
    @endif
    <p class="small muted">The code expires in {{ \App\Http\Controllers\AuthController::CODE_MINUTES }} minutes, the link in {{ \App\Notifications\EmailSignInLink::MINUTES }}. Nothing arrived? Check spam, or <a href="{{ route('login') }}">request another</a>.</p>
    <p><a class="btn ghost" href="{{ route('play') }}">Keep playing as a guest</a></p>
</div>
@endsection
