# NQ Frog

Frogger-style game (Laravel 13, public dir `public_html`). Email/password + magic-link login, Google and nikniq.com OAuth, and a leaderboard.

```sh
cp .env.example .env && composer install && php artisan key:generate
touch database/database.sqlite && php artisan migrate
php artisan serve
```

Set `GOOGLE_CLIENT_ID/SECRET` and `NIKNIQ_CLIENT_ID` in `.env` to enable the OAuth buttons.
