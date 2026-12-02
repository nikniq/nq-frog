<?php

namespace App\Http\Controllers;

use App\Models\Score;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\View\View;

class ScoreController extends Controller
{
    /** Best score per player; ?period=week|month|all. */
    public function index(Request $request): View
    {
        $period = in_array($request->query('period'), ['week', 'month'], true) ? $request->query('period') : 'all';

        $best = Score::query()
            ->select('user_id', DB::raw('MAX(score) as best'), DB::raw('MAX(level) as level'), DB::raw('COUNT(*) as games'))
            ->when($period === 'week', fn ($q) => $q->where('created_at', '>=', now()->subWeek()))
            ->when($period === 'month', fn ($q) => $q->where('created_at', '>=', now()->subMonth()))
            ->groupBy('user_id')
            ->orderByDesc('best')
            ->limit(50)
            ->with('user:id,name,avatar')
            ->get();

        $mine = $request->user()?->scores()->max('score');

        return view('leaderboard', compact('best', 'period', 'mine'));
    }

    /**
     * Records a finished game. Client-side games can't be made cheat-proof; the
     * plausibility check (points per second, per level) just rejects obvious junk.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'score' => ['required', 'integer', 'min:0', 'max:1000000'],
            'level' => ['required', 'integer', 'min:1', 'max:999'],
            'duration_ms' => ['required', 'integer', 'min:1000', 'max:86400000'],
        ]);

        // A home bay is worth at most ~(50 + 10*12 rows + time bonus) per few seconds.
        $maxPlausible = (int) (($data['duration_ms'] / 1000) * 120 + $data['level'] * 1000);
        if ($data['score'] > $maxPlausible) {
            return response()->json(['message' => 'Score rejected.'], 422);
        }

        $score = $request->user()->scores()->create($data);
        $rank = Score::query()
            ->select('user_id', DB::raw('MAX(score) as best'))
            ->groupBy('user_id')
            ->havingRaw('MAX(score) > ?', [$score->score])
            ->get()->count() + 1;

        return response()->json([
            'saved' => true,
            'best' => $request->user()->scores()->max('score'),
            'rank' => $rank,
        ]);
    }
}
