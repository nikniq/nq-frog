<?php

use App\Models\Score;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

// Operations commands, run on the server through cx.sh (GAME section).

Artisan::command('frog:top {limit=10} {--period=all : all|week|month}', function (int $limit) {
    $period = $this->option('period');
    $rows = Score::query()
        ->select('user_id', DB::raw('MAX(score) as best'), DB::raw('MAX(level) as level'), DB::raw('COUNT(*) as games'))
        ->when($period === 'week', fn ($q) => $q->where('created_at', '>=', now()->subWeek()))
        ->when($period === 'month', fn ($q) => $q->where('created_at', '>=', now()->subMonth()))
        ->groupBy('user_id')->orderByDesc('best')->limit($limit)->with('user:id,name,email')->get();

    $this->table(['#', 'User ID', 'Name', 'Email', 'Best', 'Level', 'Games'], $rows->values()->map(fn ($r, $i) => [
        $i + 1, $r->user_id, $r->user?->name, $r->user?->email, $r->best, $r->level, $r->games,
    ]));
})->purpose('Show the leaderboard');

Artisan::command('frog:stats', function () {
    $this->table(['Metric', 'Value'], [
        ['Users', User::count()],
        ['  via Google', User::whereNotNull('google_id')->count()],
        ['  via nikniq.com', User::whereNotNull('nikniq_id')->count()],
        ['  new in last 7 days', User::where('created_at', '>=', now()->subWeek())->count()],
        ['Games recorded', Score::count()],
        ['  in last 24 hours', Score::where('created_at', '>=', now()->subDay())->count()],
        ['  in last 7 days', Score::where('created_at', '>=', now()->subWeek())->count()],
        ['Players with a score', Score::distinct('user_id')->count('user_id')],
        ['Top score', (int) Score::max('score')],
        ['Average score', (int) Score::avg('score')],
    ]);
})->purpose('Player and game statistics');

Artisan::command('frog:scores {user : user id or email} {limit=20}', function (string $user, int $limit) {
    $u = is_numeric($user) ? User::find($user) : User::where('email', $user)->first();
    if (! $u) return $this->error('No such user.') ?? 1;
    $this->info("{$u->name} <{$u->email}> (id {$u->id})");
    $this->table(['Score ID', 'Score', 'Level', 'Duration', 'When'], $u->scores()->latest()->limit($limit)->get()->map(fn ($s) => [
        $s->id, $s->score, $s->level, gmdate('H:i:s', intdiv($s->duration_ms, 1000)), $s->created_at,
    ]));
})->purpose("List a player's recent scores");

Artisan::command('frog:delete-score {id* : score id(s)}', function (array $id) {
    $n = Score::whereIn('id', $id)->delete();
    $this->info("Deleted {$n} score(s).");
})->purpose('Remove cheated or bad scores');

Artisan::command('frog:wipe-user-scores {user : user id or email}', function (string $user) {
    $u = is_numeric($user) ? User::find($user) : User::where('email', $user)->first();
    if (! $u) return $this->error('No such user.') ?? 1;
    $this->info('Deleted '.$u->scores()->delete()." score(s) for {$u->email}.");
})->purpose("Remove all of a player's scores");

Artisan::command('frog:oauth-check', function () {
    $show = fn ($k) => config($k) ? 'set' : 'MISSING';
    $this->table(['Setting', 'Status / value'], [
        ['APP_URL', config('app.url')],
        ['GOOGLE_CLIENT_ID', $show('services.google.client_id')],
        ['GOOGLE_CLIENT_SECRET', $show('services.google.client_secret')],
        ['Google redirect', url(config('services.google.redirect'))],
        ['NIKNIQ_URL', config('services.nikniq.url')],
        ['NIKNIQ_CLIENT_ID', $show('services.nikniq.client_id')],
        ['NIKNIQ_CLIENT_SECRET', config('services.nikniq.client_secret') ? 'set' : 'not set (PKCE public client — OK)'],
        ['nikniq redirect', \App\Http\Controllers\Auth\NikniqController::redirectUri()],
    ]);
    $this->line('Register the two redirect URIs above with Google and nikniq.com exactly as shown.');
})->purpose('Show OAuth configuration (secrets hidden)');
