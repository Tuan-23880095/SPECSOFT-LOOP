<?php
declare(strict_types=1);

/** Đọc cấu hình từ file .env dạng TÊN=giá trị. */
final class EnvFile
{
    /** @return array<string, string> Mảng rỗng khi không đọc được file. */
    public static function read(string $path): array
    {
        $text = is_file($path) ? @file_get_contents($path) : false;
        $values = [];
        foreach (preg_split('/\R/', $text === false ? '' : $text) as $line) {
            if (preg_match('/^(?:\xEF\xBB\xBF)?\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/', $line, $m)) {
                $values[$m[1]] = preg_replace('/^(["\'])(.*)\1$/', '$2', $m[2]);
            }
        }
        return $values;
    }
}

/** Đếm số lượt gọi trong ngày bằng một file có khóa, nên nhiều người gọi cùng lúc vẫn đếm đúng. */
final class DailyCounter
{
    public function __construct(private string $path)
    {
    }

    /** Giữ một lượt. Trả về false khi đã hết lượt của ngày. */
    public function take(string $day, int $limit): bool
    {
        $file = @fopen($this->path, 'c+');
        if ($file === false || !flock($file, LOCK_EX)) {
            throw new RuntimeException('Không ghi được file đếm lượt.');
        }
        try {
            [$savedDay, $count] = explode(' ', stream_get_contents($file) . ' 0');
            $count = $savedDay === $day ? (int) $count : 0;
            if ($count >= $limit) {
                return false;
            }
            $text = $day . ' ' . ($count + 1);
            if (!rewind($file) || !ftruncate($file, 0) || fwrite($file, $text) !== strlen($text)) {
                throw new RuntimeException('Không ghi được file đếm lượt.');
            }
            return true;
        } finally {
            fclose($file);
        }
    }
}

/**
 * Gọi Gemini thay cho trình duyệt để API key không rời máy chủ.
 * Chỉ nhận đúng các nhiệm vụ của SPECSOFT LOOP, với mô hình cố định, nên không dùng làm proxy chung được.
 */
final class GeminiGateway
{
    public const MODEL = 'gemini-3.8-flash';
    public const MAX_BODY_BYTES = 200000;
    private const MIN_CODE_LENGTH = 10;
    private const TASK = '/\ABạn là hệ thống SPECSOFT LOOP\. Nhiệm vụ: (?:analyze_idea|extract_signals|phrase_question|judge_evaluate|step_[1-8]_prompt|step_[1-7]_apply)\.\n/';

    /**
     * @param array<string, string> $env
     * @param Closure(string $url, string $apiKey, string $body): array{0: int, 1: string} $send Mã HTTP (0 khi không kết nối được) và nội dung.
     */
    public function __construct(private array $env, private DailyCounter $counter, private Closure $send)
    {
    }

    /** @return array{0: int, 1: array<string, string>} Mã HTTP và nội dung JSON trả cho trình duyệt. */
    public function handle(string $method, string $code, string $body, string $day): array
    {
        if ($method !== 'POST') {
            return [405, ['error' => 'method']];
        }
        $key = $this->env['GEMINI_API_KEY'] ?? '';
        $expected = $this->env['ACCESS_CODE'] ?? '';
        if ($key === '' || strlen($expected) < self::MIN_CODE_LENGTH) {
            return [503, ['error' => 'not_configured']];
        }
        if (!hash_equals($expected, $code)) {
            return [401, ['error' => 'access_code']];
        }
        if (strlen($body) > self::MAX_BODY_BYTES) {
            return [413, ['error' => 'too_large']];
        }
        $prompt = json_decode($body, true)['prompt'] ?? null;
        if (!is_string($prompt) || !preg_match(self::TASK, $prompt)) {
            return [400, ['error' => 'bad_request']];
        }
        try {
            if (!$this->counter->take($day, (int) ($this->env['DAILY_LIMIT'] ?? 300))) {
                return [429, ['error' => 'daily_limit']];
            }
        } catch (RuntimeException) {
            return [503, ['error' => 'not_configured']];
        }
        return $this->ask($prompt, $key);
    }

    /** @return array{0: int, 1: array<string, string>} */
    private function ask(string $prompt, string $key): array
    {
        [$status, $reply] = ($this->send)(
            'https://generativelanguage.googleapis.com/v1beta/models/' . self::MODEL . ':generateContent',
            $key,
            json_encode([
                'contents' => [['parts' => [['text' => $prompt]]]],
                'generationConfig' => ['responseMimeType' => 'application/json'],
            ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)
        );
        // Không chuyển nguyên lỗi của Google ra ngoài, vì có thể chứa thông tin về key và tài khoản.
        $error = match (true) {
            $status === 200 => null,
            $status === 429 => 'gemini_quota',
            in_array($status, [400, 401, 403], true) => 'gemini_rejected',
            default => 'gemini_unavailable',
        };
        if ($error !== null) {
            return [502, ['error' => $error]];
        }
        $parts = json_decode($reply, true)['candidates'][0]['content']['parts'] ?? [];
        $texts = array_map(fn ($p) => empty($p['thought']) ? (string) ($p['text'] ?? '') : '', $parts);
        return [200, ['text' => implode('', $texts)]];
    }
}
