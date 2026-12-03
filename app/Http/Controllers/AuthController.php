<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Notifications\EmailSignInLink;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * Email accounts are passwordless: every sign-in (and every sign-up) is confirmed
 * through the player's inbox. The email carries both a one-click signed link and a
 * 6-digit code, so a player who reads mail on their phone can type the code into
 * the device they are playing on. Either one verifies the address.
 */
class AuthController extends Controller
{
    public const CODE_MINUTES = 15;
    public const CODE_ATTEMPTS = 5;

    public function showLogin()
    {
        return view('auth.login');
    }

    public function login(Request $request)
    {
        $email = Str::lower($request->validate(['email' => ['required', 'email', 'max:255']])['email']);

        // Same response whether or not the address is registered, so emails can't be probed.
        if ($user = User::where('email', $email)->first()) {
            $this->sendLink($user, newAccount: false);
        }

        return $this->toCheckEmail($request, $email);
    }

    public function showRegister()
    {
        return view('auth.register');
    }

    public function register(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:50'],
            'email' => ['required', 'email', 'max:255'],
        ]);
        $email = Str::lower($data['email']);

        $user = User::where('email', $email)->first();
        if ($user && $user->email_verified_at) {
            // Already registered: just send a sign-in link rather than revealing the account exists.
            $this->sendLink($user, newAccount: false);
        } else {
            $user ??= User::create(['name' => $data['name'], 'email' => $email]);
            $user->forceFill(['name' => $data['name']])->save();
            $this->sendLink($user, newAccount: true);
        }

        return $this->toCheckEmail($request, $email);
    }

    public function checkEmail(Request $request)
    {
        return view('auth.check-email', ['email' => $request->session()->get('pending_email')]);
    }

    /** Target of the signed link: verifies the email and signs in. */
    public function emailLink(Request $request, User $user, string $hash)
    {
        if (! hash_equals(sha1($user->getEmailForVerification()), $hash)) {
            abort(403);
        }

        Cache::forget(self::codeKey($user->email));

        return $this->signIn($request, $user);
    }

    /** The 6-digit code from the same email, typed on the check-email page. */
    public function verifyCode(Request $request)
    {
        $code = preg_replace('/\D/', '', (string) $request->validate(['code' => ['required', 'string', 'max:12']])['code']);
        $email = (string) $request->session()->get('pending_email');
        $key = self::codeKey($email);
        $entry = $email ? Cache::get($key) : null;

        if (! $entry || $entry['attempts'] >= self::CODE_ATTEMPTS) {
            Cache::forget($key);

            return back()->withErrors(['code' => 'That code has expired. Request a new one below.']);
        }
        if (! hash_equals($entry['hash'], hash('sha256', $code))) {
            $entry['attempts']++;
            Cache::put($key, $entry, now()->addMinutes(self::CODE_MINUTES));
            $left = self::CODE_ATTEMPTS - $entry['attempts'];

            return back()->withErrors(['code' => "That code isn't right. {$left} attempt(s) left."]);
        }

        Cache::forget($key);
        $user = User::where('email', $email)->firstOrFail();
        $request->session()->forget('pending_email');

        return $this->signIn($request, $user);
    }

    public function showAccount(Request $request)
    {
        $user = $request->user();

        return view('account.show', [
            'user' => $user,
            'best' => (int) $user->scores()->max('score'),
            'games' => $user->scores()->count(),
            'topLevel' => (int) $user->scores()->max('level'),
        ]);
    }

    public function updateAccount(Request $request)
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:50']]);
        $request->user()->forceFill(['name' => trim($data['name'])])->save();

        return redirect()->route('account')->with('status', 'Name updated — it shows on the leaderboard.');
    }

    public function logout(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('home');
    }

    /** Exposed for tests: generates the code that goes into the email. */
    public static function issueCode(string $email): string
    {
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        Cache::put(self::codeKey($email), ['hash' => hash('sha256', $code), 'attempts' => 0], now()->addMinutes(self::CODE_MINUTES));

        return $code;
    }

    private static function codeKey(string $email): string
    {
        return 'login-code:'.sha1(Str::lower($email));
    }

    private function sendLink(User $user, bool $newAccount): void
    {
        $user->notify(new EmailSignInLink($newAccount, self::issueCode($user->email)));
    }

    private function toCheckEmail(Request $request, string $email)
    {
        $request->session()->put('pending_email', $email);

        return redirect()->route('auth.check-email');
    }

    private function signIn(Request $request, User $user)
    {
        if (! $user->email_verified_at) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }

        Auth::login($user, true);
        $request->session()->regenerate();

        return redirect()->intended(route('play'))->with('status', 'You are signed in as '.$user->name.'.');
    }
}
