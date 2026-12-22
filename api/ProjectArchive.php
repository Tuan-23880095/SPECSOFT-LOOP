<?php
declare(strict_types=1);

/** Bảng dự án trong SQLite: cột thường để liệt kê, cột JSON để mở lại toàn bộ. */
final class ProjectStore
{
    private const MAX_FILE_BYTES = 500 * 1024 * 1024;
    private const MAX_NEW_PER_DAY = 300;
    private const MAX_LISTED = 500;
    private PDO $db;

    public function __construct(private string $path)
    {
        $this->db = new PDO('sqlite:' . $path, null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_TIMEOUT => 5,
        ]);
        $this->db->exec('CREATE TABLE IF NOT EXISTS projects (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            raw_idea TEXT NOT NULL,
            current_step INTEGER NOT NULL,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            session_json TEXT NOT NULL
        )');
        $this->db->exec('CREATE INDEX IF NOT EXISTS projects_updated ON projects (updated_at)');
    }

    /** @return bool false khi đã đạt giới hạn, để người lạ không làm đầy ổ đĩa. */
    public function save(array $session, string $json, string $now): bool
    {
        clearstatcache(true, $this->path);
        if (filesize($this->path) + strlen($json) > self::MAX_FILE_BYTES) {
            return false;
        }
        $this->db->exec('BEGIN IMMEDIATE');
        try {
            $known = $this->query('SELECT 1 FROM projects WHERE id = ?', [$session['id']])->fetchColumn();
            $today = $this->query('SELECT COUNT(*) FROM projects WHERE created_at >= ?', [substr($now, 0, 10)])->fetchColumn();
            $allowed = $known || $today < self::MAX_NEW_PER_DAY;
            if ($allowed) {
                $this->query(
                    'INSERT INTO projects (id, title, raw_idea, current_step, status, created_at, updated_at, session_json)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                     ON CONFLICT (id) DO UPDATE SET title = excluded.title, raw_idea = excluded.raw_idea,
                       current_step = excluded.current_step, status = excluded.status,
                       updated_at = excluded.updated_at, session_json = excluded.session_json',
                    [$session['id'], $session['title'], $session['rawIdea'], $session['currentStep'], $session['status'], $now, $now, $json]
                );
            }
            $this->db->exec('COMMIT');
            return $allowed;
        } catch (Throwable $error) {
            $this->db->exec('ROLLBACK');
            throw $error;
        }
    }

    /** @return list<array<string, mixed>> Mới cập nhật đứng trước. */
    public function list(): array
    {
        return $this->query(
            'SELECT id, title, raw_idea AS rawIdea, current_step AS currentStep, status, created_at AS createdAt, updated_at AS updatedAt
             FROM projects ORDER BY updated_at DESC LIMIT ' . self::MAX_LISTED
        )->fetchAll();
    }

    public function find(string $id): ?string
    {
        $json = $this->query('SELECT session_json FROM projects WHERE id = ?', [$id])->fetchColumn();
        return $json === false ? null : $json;
    }

    private function query(string $sql, array $values = []): PDOStatement
    {
        $statement = $this->db->prepare($sql);
        $statement->execute($values);
        return $statement;
    }
}

/**
 * Lưu dự án của mọi người dùng và chỉ cho chủ trang xem lại.
 * Ai cũng gửi lên được, nhưng đọc thì phải có OWNER_CODE.
 */
final class ProjectArchive
{
    public const MAX_BODY_BYTES = 1000000;
    private const MIN_CODE_LENGTH = 10;

    /**
     * @param array<string, string> $env
     * @param Closure(): ProjectStore $openStore
     */
    public function __construct(private array $env, private Closure $openStore)
    {
    }

    /** @return array{0: int, 1: array<string, mixed>} Mã HTTP và nội dung JSON. */
    public function handle(string $method, string $code, string $id, string $body, string $now): array
    {
        try {
            return match ($method) {
                'POST' => $this->save($body, $now),
                'GET' => $this->read($code, $id),
                default => [405, ['error' => 'method']],
            };
        } catch (PDOException) {
            return [503, ['error' => 'storage']];
        }
    }

    private function save(string $body, string $now): array
    {
        if (strlen($body) > self::MAX_BODY_BYTES) {
            return [413, ['error' => 'too_large']];
        }
        $session = json_decode($body, true);
        $valid = is_array($session)
            && is_string($session['id'] ?? null) && preg_match('/\Aspec-\d{10,16}-[a-z0-9]{1,12}\z/', $session['id'])
            && is_string($session['rawIdea'] ?? null) && $session['rawIdea'] !== ''
            && is_int($session['currentStep'] ?? null) && $session['currentStep'] >= 1 && $session['currentStep'] <= 8
            && in_array($session['status'] ?? null, ['IN_PROGRESS', 'REVIEWING', 'FINALIZED'], true)
            && is_array($session['document'] ?? null);
        if (!$valid) {
            return [400, ['error' => 'bad_request']];
        }
        $title = $session['document']['projectTitle'] ?? '';
        $row = [
            'id' => $session['id'],
            'title' => mb_substr(is_string($title) ? $title : '', 0, 200),
            'rawIdea' => mb_substr($session['rawIdea'], 0, 500),
            'currentStep' => $session['currentStep'],
            'status' => $session['status'],
        ];
        return ($this->openStore)()->save($row, $body, $now) ? [200, ['saved' => true]] : [429, ['error' => 'limit']];
    }

    private function read(string $code, string $id): array
    {
        $expected = $this->env['OWNER_CODE'] ?? '';
        // Trùng mã dùng chung thì cả nhóm xem được, nên coi như chưa cài.
        if (strlen($expected) < self::MIN_CODE_LENGTH || $expected === ($this->env['ACCESS_CODE'] ?? '')) {
            return [503, ['error' => 'not_configured']];
        }
        if (!hash_equals($expected, $code)) {
            return [401, ['error' => 'owner_code']];
        }
        $store = ($this->openStore)();
        if ($id === '') {
            return [200, ['projects' => $store->list()]];
        }
        $json = $store->find($id);
        return $json === null ? [404, ['error' => 'not_found']] : [200, ['session' => json_decode($json)]];
    }
}
