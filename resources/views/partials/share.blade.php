{{-- Social share buttons. Pass $text and optionally $url. Links open each network's own share dialog; no tracking scripts. --}}
@php
    $url = $url ?? route('home');
    $text = $text ?? 'Can you beat my score? Play NQ Frog free in your browser 🐸';
    $u = rawurlencode($url); $t = rawurlencode($text);
@endphp
<div class="share" data-url="{{ $url }}" data-text="{{ $text }}" @if (!empty($hidden)) hidden @endif>
    <a class="sbtn x" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text={{ $t }}&url={{ $u }}" aria-label="Share on X">𝕏<span>Post</span></a>
    <a class="sbtn fb" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u={{ $u }}" aria-label="Share on Facebook">f<span>Facebook</span></a>
    <a class="sbtn wa" target="_blank" rel="noopener" href="https://wa.me/?text={{ $t }}%20{{ $u }}" aria-label="Share on WhatsApp">✆<span>WhatsApp</span></a>
    <a class="sbtn rd" target="_blank" rel="noopener" href="https://www.reddit.com/submit?url={{ $u }}&title={{ $t }}" aria-label="Share on Reddit">◉<span>Reddit</span></a>
    <a class="sbtn li" target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url={{ $u }}" aria-label="Share on LinkedIn">in<span>LinkedIn</span></a>
    <a class="sbtn tg" target="_blank" rel="noopener" href="https://t.me/share/url?url={{ $u }}&text={{ $t }}" aria-label="Share on Telegram">➤<span>Telegram</span></a>
    <button type="button" class="sbtn copy" data-share="copy" aria-label="Copy link">🔗<span>Copy link</span></button>
    <button type="button" class="sbtn native" data-share="native" aria-label="More sharing options">⇪<span>More</span></button>
</div>
