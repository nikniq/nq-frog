<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\URL;

/** One-click link that verifies the email address and signs the player in. */
class EmailSignInLink extends Notification
{
    public const MINUTES = 60;

    public function __construct(private bool $newAccount) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public static function url(User $user): string
    {
        return URL::temporarySignedRoute('auth.email-link', now()->addMinutes(self::MINUTES), [
            'user' => $user->getKey(),
            'hash' => sha1($user->getEmailForVerification()),
        ]);
    }

    public function toMail(User $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject($this->newAccount ? 'Confirm your email for '.config('app.name') : 'Your '.config('app.name').' sign-in link')
            ->greeting('Hi '.$notifiable->name.'!')
            ->line($this->newAccount
                ? 'Click below to confirm your email and finish creating your account. No password needed.'
                : 'Click below to sign in. No password needed.')
            ->action($this->newAccount ? 'Confirm email & sign in' : 'Sign in', self::url($notifiable))
            ->line('This link expires in '.self::MINUTES.' minutes. If you did not request it, you can ignore this email.');
    }
}
