<?php
declare(strict_types=1);

require __DIR__ . '/EnvFile.php';
require __DIR__ . '/ProjectArchive.php';

// Cùng thư mục dữ liệu riêng với gemini.php, nằm ngoài vùng web.
$dataDir = getenv('SPECSOFT_DATA_DIR') ?: dirname(__DIR__, 4) . '/specsoft-loop-data';

$archive = new ProjectArchive(EnvFile::read($dataDir . '/.env'), fn () => new ProjectStore($dataDir . '/du-an.sqlite'));
$id = $_GET['id'] ?? '';
[$status, $answer] = $archive->handle(
    $_SERVER['REQUEST_METHOD'],
    $_SERVER['HTTP_X_OWNER_CODE'] ?? '',
    is_string($id) ? $id : '',
    (string) file_get_contents('php://input', false, null, 0, ProjectArchive::MAX_BODY_BYTES + 1),
    gmdate('Y-m-d\TH:i:s\Z')
);

http_response_code($status);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
echo json_encode($answer, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
