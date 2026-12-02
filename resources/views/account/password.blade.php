@extends('layout')
@section('title', $hasPassword ? 'Change password' : 'Set a password')
@section('content')
<div class="auth" style="grid-template-columns:1fr;max-width:440px">
    <form method="POST" action="{{ route('account.password') }}" class="panel form">
        @csrf
        <h1>{{ $hasPassword ? 'Change password' : 'Set a password' }}</h1>
        <p class="small muted">Optional — you can always sign in with an email link instead.</p>
        @if ($hasPassword)
            <label>Current password <input type="password" name="current_password" required autocomplete="current-password"></label>
            @error('current_password')<p class="error">{{ $message }}</p>@enderror
        @endif
        <label>New password <input type="password" name="password" required minlength="8" autocomplete="new-password"></label>
        @error('password')<p class="error">{{ $message }}</p>@enderror
        <label>Confirm password <input type="password" name="password_confirmation" required autocomplete="new-password"></label>
        <button class="btn big">Save password</button>
    </form>
</div>
@endsection
