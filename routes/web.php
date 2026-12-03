<?php

use App\Http\Controllers\Auth\GoogleController;
use App\Http\Controllers\Auth\NikniqController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ScoreController;
use Illuminate\Support\Facades\Route;

// Playing never requires an account.
Route::view('/', 'home')->name('home');
Route::view('/play', 'play')->name('play');
Route::view('/how-to-play', 'how-to-play')->name('rules');
Route::get('/leaderboard', [ScoreController::class, 'index'])->name('leaderboard');

Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
    Route::get('/register', [AuthController::class, 'showRegister'])->name('register');
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
    Route::get('/auth/nikniq', [NikniqController::class, 'redirect'])->middleware('throttle:20,1')->name('auth.nikniq');
    Route::get('/auth/nikniq/callback', [NikniqController::class, 'callback'])->middleware('throttle:20,1')->name('auth.nikniq.callback');
    Route::get('/auth/callback', [NikniqController::class, 'callback'])->middleware('throttle:20,1')->name('auth.callback');
    Route::get('/auth/google', [GoogleController::class, 'redirect'])->middleware('throttle:20,1')->name('auth.google');
    Route::get('/auth/google/callback', [GoogleController::class, 'callback'])->middleware('throttle:20,1')->name('auth.google.callback');
});

Route::get('/check-email', [AuthController::class, 'checkEmail'])->name('auth.check-email');
Route::post('/check-email', [AuthController::class, 'verifyCode'])->middleware('throttle:10,1')->name('auth.code');
Route::get('/auth/email/{user}/{hash}', [AuthController::class, 'emailLink'])
    ->middleware(['signed', 'throttle:20,1'])->name('auth.email-link');

Route::middleware('auth')->group(function () {
    Route::get('/account', [AuthController::class, 'showAccount'])->name('account');
    Route::post('/account', [AuthController::class, 'updateAccount'])->middleware('throttle:10,1');
    Route::post('/scores', [ScoreController::class, 'store'])->middleware('throttle:30,1')->name('scores.store');
});

Route::post('/logout', [AuthController::class, 'logout'])->middleware('auth')->name('logout');
