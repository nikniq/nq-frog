<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Notifications\EmailSignInLink;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

/**
 * Email accounts are passwordless to start: registering (or signing in without a
 * password) emails a signed link that verifies the address and signs the player in.
 * A password can be added later from the account page.
 */
class AuthController extends Controller
{
    public function showLogin()
    {
        return view('auth.login');
    }

    public function login(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['nullable', 'string'],
        ]);
        $email = Str::lower($data['email']);

        if (filled($data['password'] ?? null)) {
            if (Auth::attempt(['email' => $email, 'password' => $data['password']], $request->boolean('remember'))) {
                $request->session()->regenerate();

                return redirect()->intended(route('play'));
            }

            return back()->withErrors(['email' => 'These credentials do not match our records. Leave the password blank to get a sign-in link instead.'])->onlyInput('email');
        }

        // Same response whether or not the address is registered, so emails can't be probed.
        if ($user = User::where('email', $email)->first()) {
            $user->notify(new EmailSignInLink(newAccount: false));
        }

        return redirect()->route('auth.check-email')->with('email', $email);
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
            $user->notify(new EmailSignInLink(newAccount: false));
        } else {
            $user ??= User::create(['name' => $data['name'], 'email' => $email]);
            $user->forceFill(['name' => $data['name']])->save();
            $user->notify(new EmailSignInLink(newAccount: true));
        }

        return redirect()->route('auth.check-email')->with('email', $email);
    }

    public function checkEmail()
    {
        return view('auth.check-email', ['email' => session('email')]);
    }

    /** Target of the signed link: verifies the email and signs in. */
    public function emailLink(Request $request, User $user, string $hash)
    {
        if (! hash_equals(sha1($user->getEmailForVerification()), $hash)) {
            abort(403);
        }

        if (! $user->email_verified_at) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }

        Auth::login($user, true);
        $request->session()->regenerate();

        return redirect()->intended(route('play'))->with('status', 'You are signed in as '.$user->name.'.');
    }

    public function showPassword()
    {
        return view('account.password', ['hasPassword' => filled($this->user()->password)]);
    }

    public function updatePassword(Request $request)
    {
        $user = $this->user();
        $rules = ['password' => ['required', 'confirmed', Password::min(8)]];
        if (filled($user->password)) {
            $rules['current_password'] = ['required', 'current_password'];
        }
        $request->validate($rules);

        $user->forceFill(['password' => $request->input('password')])->save();

        return redirect()->route('play')->with('status', 'Password saved. You can now sign in with it or with an email link.');
    }

    public function logout(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('play');
    }

    private function user(): User
    {
        return Auth::user();
    }
}
