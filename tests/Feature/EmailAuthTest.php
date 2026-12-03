<?php

namespace Tests\Feature;

use App\Http\Controllers\AuthController;
use App\Models\User;
use App\Notifications\EmailSignInLink;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class EmailAuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_register_sends_link_and_link_verifies_and_signs_in(): void
    {
        Notification::fake();

        $this->post('/register', ['name' => 'Ada', 'email' => 'Ada@Example.com'])
            ->assertRedirect(route('auth.check-email'));

        $user = User::where('email', 'ada@example.com')->firstOrFail();
        $this->assertNull($user->email_verified_at);
        $this->assertGuest();
        Notification::assertSentTo($user, EmailSignInLink::class);

        $this->get(EmailSignInLink::url($user))->assertRedirect(route('play'));
        $this->assertAuthenticatedAs($user);
        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_code_from_email_signs_in(): void
    {
        $user = User::create(['name' => 'Ed', 'email' => 'ed@example.com']);
        $this->withSession(['pending_email' => 'ed@example.com']);
        $code = AuthController::issueCode('ed@example.com');

        $this->post('/check-email', ['code' => substr($code, 0, 3).' '.substr($code, 3)])->assertRedirect(route('play'));
        $this->assertAuthenticatedAs($user);
        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_wrong_code_is_limited(): void
    {
        User::create(['name' => 'Fi', 'email' => 'fi@example.com']);
        $this->withSession(['pending_email' => 'fi@example.com']);
        $code = AuthController::issueCode('fi@example.com');
        $wrong = $code === '000000' ? '111111' : '000000';

        for ($i = 0; $i < AuthController::CODE_ATTEMPTS; $i++) {
            $this->post('/check-email', ['code' => $wrong])->assertSessionHasErrors('code');
        }
        // Even the right code is refused once attempts are used up.
        $this->post('/check-email', ['code' => $code])->assertSessionHasErrors('code');
        $this->assertGuest();
    }

    public function test_tampered_link_is_rejected(): void
    {
        $user = User::create(['name' => 'Bo', 'email' => 'bo@example.com']);
        $this->get(EmailSignInLink::url($user).'x')->assertForbidden();
        $this->assertGuest();
    }

    public function test_login_emails_link_and_unknown_email_looks_the_same(): void
    {
        Notification::fake();
        $user = User::create(['name' => 'Cy', 'email' => 'cy@example.com']);

        $this->post('/login', ['email' => 'cy@example.com'])->assertRedirect(route('auth.check-email'));
        $this->post('/login', ['email' => 'nobody@example.com'])->assertRedirect(route('auth.check-email'));

        Notification::assertSentTo($user, EmailSignInLink::class);
        Notification::assertCount(1);
        $this->assertGuest();
    }

    public function test_password_field_is_ignored(): void
    {
        $user = User::factory()->create(['email' => 'pw@example.com', 'password' => 'secret-pass']);
        $this->post('/login', ['email' => 'pw@example.com', 'password' => 'secret-pass'])->assertRedirect(route('auth.check-email'));
        $this->assertGuest();
    }

    public function test_account_page_updates_name(): void
    {
        $user = User::create(['name' => 'Old', 'email' => 'acct@example.com']);
        $this->actingAs($user)->get('/account')->assertOk()->assertSee('acct@example.com');
        $this->actingAs($user)->post('/account', ['name' => 'New Name'])->assertRedirect(route('account'));
        $this->assertSame('New Name', $user->fresh()->name);
    }

    public function test_pages_render(): void
    {
        $this->get('/register')->assertOk()->assertDontSee('type="password"', false);
        $this->get('/login')->assertOk()->assertDontSee('type="password"', false);
        $this->get('/check-email')->assertOk();
    }
}
