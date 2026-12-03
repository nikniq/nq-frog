<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\URL;

/** One-click link plus a 6-digit code; either verifies the email address and signs the player in. */
class EmailSignInLink extends Notification
{
    public const MINUTES = 60;

    public function __construct(private bool $newAccount, private ?string $code = null) {}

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
        $mail = (new MailMessage)
            ->subject($this->newAccount ? 'Confirm your email for '.config('app.name') : 'Your '.config('app.name').' sign-in link')
            ->greeting('Hi '.$notifiable->name.'!')
            ->line($this->newAccount
                ? 'Click below to confirm your email and finish creating your account. No password needed.'
                : 'Click below to sign in. No password needed.')
            ->action($this->newAccount ? 'Confirm email & sign in' : 'Sign in', self::url($notifiable));
        if ($this->code) {
            $mail->line('Playing on another device? Enter this code there instead:')
                ->line('**'.chunk_split($this->code, 3, ' ').'**')
                ->line('The code expires in '.\App\Http\Controllers\AuthController::CODE_MINUTES.' minutes.');
        }

        return $mail->line('The link expires in '.self::MINUTES.' minutes. If you did not request this, you can ignore this email.');
    }
}
