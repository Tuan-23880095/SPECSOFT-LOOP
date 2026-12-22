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
