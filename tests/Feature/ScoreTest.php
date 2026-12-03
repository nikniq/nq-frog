<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ScoreTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_cannot_post_score(): void
    {
        $this->postJson('/scores', ['score' => 100, 'level' => 1, 'duration_ms' => 60000])->assertUnauthorized();
    }

    public function test_user_score_is_saved_and_ranked(): void
    {
        $user = User::factory()->create(['name' => 'Hopper']);
        $this->actingAs($user)
            ->postJson('/scores', ['score' => 420, 'level' => 2, 'duration_ms' => 90000])
            ->assertOk()->assertJson(['saved' => true, 'best' => 420, 'rank' => 1]);

        $this->get('/leaderboard')->assertOk()->assertSee('Hopper')->assertSee('420');
    }

    public function test_implausible_score_is_rejected(): void
    {
        $this->actingAs(User::factory()->create())
            ->postJson('/scores', ['score' => 900000, 'level' => 1, 'duration_ms' => 2000])
            ->assertStatus(422);
    }

    public function test_pages_render(): void
    {
        foreach (['/', '/play', '/how-to-play', '/leaderboard', '/login', '/register'] as $url) {
            $this->get($url)->assertOk();
        }
    }
}
