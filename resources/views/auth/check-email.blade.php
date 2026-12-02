@extends('layout')
@section('title', 'Check your email')
@section('content')
<div class="panel prose center">
    <h1>Check your email 📬</h1>
    <p>We've sent a link to <b>{{ $email ?: 'your email address' }}</b> (if it can be used). Click it to sign in — it expires in {{ \App\Notifications\EmailSignInLink::MINUTES }} minutes.</p>
    <p class="small muted">Nothing arrived? Check your spam folder, or <a href="{{ route('login') }}">request another link</a>.</p>
    <p><a class="btn" href="{{ route('play') }}">Keep playing as a guest</a></p>
</div>
@endsection
