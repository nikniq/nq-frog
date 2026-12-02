<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\EmailSignInLink;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class EmailAuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_register_without_password_sends_link_and_link_verifies_and_signs_in(): void
    {
        Notification::fake();

        $this->post('/register', ['name' => 'Ada', 'email' => 'Ada@Example.com'])
            ->assertRedirect(route('auth.check-email'));

        $user = User::where('email', 'ada@example.com')->firstOrFail();
        $this->assertNull($user->password);
        $this->assertNull($user->email_verified_at);
        $this->assertGuest();
        Notification::assertSentTo($user, EmailSignInLink::class);

        $this->get(EmailSignInLink::url($user))->assertRedirect(route('play'));
        $this->assertAuthenticatedAs($user);
        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_tampered_link_is_rejected(): void
    {
        $user = User::create(['name' => 'Bo', 'email' => 'bo@example.com']);
        $this->get(EmailSignInLink::url($user).'x')->assertForbidden();
        $this->assertGuest();
    }

    public function test_login_without_password_emails_link_and_unknown_email_looks_the_same(): void
    {
        Notification::fake();
        $user = User::create(['name' => 'Cy', 'email' => 'cy@example.com']);

        $this->post('/login', ['email' => 'cy@example.com'])->assertRedirect(route('auth.check-email'));
        $this->post('/login', ['email' => 'nobody@example.com'])->assertRedirect(route('auth.check-email'));

        Notification::assertSentTo($user, EmailSignInLink::class);
        Notification::assertCount(1);
        $this->assertGuest();
    }

    public function test_user_can_set_password_later_and_log_in_with_it(): void
    {
        $user = User::create(['name' => 'Di', 'email' => 'di@example.com']);

        $this->actingAs($user)->post('/account/password', ['password' => 'secret-pass', 'password_confirmation' => 'secret-pass'])
            ->assertRedirect(route('play'));
        $this->post('/logout');

        $this->post('/login', ['email' => 'di@example.com', 'password' => 'secret-pass'])->assertRedirect(route('play'));
        $this->assertAuthenticatedAs($user);
    }

    public function test_pages_render(): void
    {
        $this->get('/register')->assertOk()->assertDontSee('name="password"', false);
        $this->get('/login')->assertOk();
        $this->get('/check-email')->assertOk();
    }
}
