<?php
declare(strict_types=1);

/**
 * NZ2508 · 2027 新年留言墙 — PHP 云函数（热铁盒网页托管）
 * 访问：/api/messages.php   GET 读取；POST 创建 / 点赞 / 回复
 * 数据：data/annual2027.json（路径相对站点根目录，不带前导斜杠）
 */

date_default_timezone_set('Asia/Shanghai');
\RthRunner\header('Content-Type: application/json; charset=utf-8');
\RthRunner\header('Cache-Control: no-store, max-age=0');
\RthRunner\header('X-Content-Type-Options: nosniff');

const NZ_DATA_FILE = 'data/annual2027.json';
const NZ_ROLES = ['student', 'teacher', 'guest'];
const NZ_MAX_NAME = 24;
const NZ_MAX_CONTENT = 1000;
const NZ_MAX_REPLY = 500;
/** 管理员登录状态有效期（秒），默认 12 小时 */
const NZ_ADMIN_TOKEN_TTL = 43200;
/** 保存管理员登录状态的 Cookie 名（HttpOnly，由云函数写入与清除） */
const NZ_ADMIN_COOKIE = 'nz2508_admin';

final class NzApiError extends Exception
{
    public int $status;
    public string $errorCode;

    public function __construct(int $status, string $errorCode, string $message)
    {
        parent::__construct($message);
        $this->status = $status;
        $this->errorCode = $errorCode;
    }
}

function nz_send(int $status, array $payload): void
{
    http_response_code($status);
    $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        http_response_code(500);
        echo '{"ok":false,"error":{"code":"ENCODING_ERROR","message":"服务器无法编码响应。"}}';
        exit;
    }
    echo $json;
    exit;
}

function nz_fail(int $status, string $code, string $message): void
{
    nz_send($status, ['ok' => false, 'error' => ['code' => $code, 'message' => $message]]);
}

function nz_text_length(string $value): int
{
    if (function_exists('mb_strlen')) {
        return (int) mb_strlen($value, 'UTF-8');
    }
    return (int) preg_match_all('/./us', $value);
}

function nz_initial_data(): array
{
    return [
        'meta' => [
            'title' => 'NZ2508 · 2027 新年留言墙',
            'version' => 1,
            'year' => 2027,
            'updatedAt' => date('c'),
        ],
        'messages' => [],
    ];
}

function nz_decode_store(string $raw): array
{
    if (trim($raw) === '') {
        return nz_initial_data();
    }
    $data = json_decode($raw, true);
    if (!is_array($data) || !isset($data['messages']) || !is_array($data['messages'])) {
        throw new NzApiError(500, 'DATA_CORRUPTED', '留言数据文件格式异常，请联系管理员。');
    }
    if (!isset($data['meta']) || !is_array($data['meta'])) {
        $data['meta'] = nz_initial_data()['meta'];
    }
    return $data;
}

function nz_read_store(): array
{
    if (!\RthRunner\file_exists(NZ_DATA_FILE)) {
        return nz_initial_data();
    }
    $raw = \RthRunner\file_get_contents(NZ_DATA_FILE);
    if ($raw === false) {
        throw new NzApiError(500, 'DATA_READ_FAILED', '读取留言数据失败，请稍后再试。');
    }
    return nz_decode_store($raw);
}

/** @return array{0: int, 1: array} status + payload from the mutator */
function nz_mutate(callable $mutator): array
{
    $raw = '';
    if (\RthRunner\file_exists(NZ_DATA_FILE)) {
        $read = \RthRunner\file_get_contents(NZ_DATA_FILE);
        if ($read === false) {
            throw new NzApiError(500, 'DATA_READ_FAILED', '读取留言数据失败，请稍后再试。');
        }
        $raw = $read;
    }
    $data = nz_decode_store($raw);
    [$status, $payload] = $mutator($data);
    $data['meta']['updatedAt'] = date('c');
    $encoded = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    if ($encoded === false) {
        throw new NzApiError(500, 'ENCODING_ERROR', '服务器无法保存留言数据。');
    }
    $written = @\RthRunner\file_put_contents(NZ_DATA_FILE, $encoded . "\n", LOCK_EX);
    if ($written === false) {
        throw new NzApiError(500, 'DATA_WRITE_FAILED', '写入留言数据失败，请稍后再试。');
    }
    return [$status, $payload];
}

function nz_role($role): string
{
    if (!is_string($role) || !in_array($role, NZ_ROLES, true)) {
        throw new NzApiError(422, 'INVALID_ROLE', '请选择有效的留言身份。');
    }
    return $role;
}

function nz_name($raw): string
{
    if (!is_string($raw)) {
        throw new NzApiError(422, 'INVALID_NAME', '请填写留言者名称。');
    }
    $name = trim($raw);
    if (function_exists('preg_replace')) {
        $compact = preg_replace('/\s+/u', ' ', $name);
        if (is_string($compact)) {
            $name = $compact;
        }
    }
    if ($name === '') {
        throw new NzApiError(422, 'INVALID_NAME', '请填写留言者名称。');
    }
    if (nz_text_length($name) > NZ_MAX_NAME) {
        throw new NzApiError(422, 'NAME_TOO_LONG', '留言者名称不能超过 ' . NZ_MAX_NAME . ' 个字。');
    }
    return $name;
}

function nz_content($raw, int $max, string $field): string
{
    if (!is_string($raw)) {
        throw new NzApiError(422, 'INVALID_CONTENT', '请填写' . $field . '。');
    }
    $value = str_replace(["\r\n", "\r"], "\n", $raw);
    $cleaned = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value);
    if (is_string($cleaned)) {
        $value = $cleaned;
    }
    $value = trim($value);
    if ($value === '') {
        throw new NzApiError(422, 'INVALID_CONTENT', '请填写' . $field . '。');
    }
    if (nz_text_length($value) > $max) {
        throw new NzApiError(422, 'CONTENT_TOO_LONG', $field . '不能超过 ' . $max . ' 个字。');
    }
    return $value;
}

function nz_find_message(array &$messages, string $id): int
{
    foreach ($messages as $index => $message) {
        if (isset($message['id']) && $message['id'] === $id) {
            return $index;
        }
    }
    throw new NzApiError(404, 'MESSAGE_NOT_FOUND', '这条留言不存在，可能已被删除。');
}

/** 表单字段都是字符串，这里把 true / "1" / "true" 之类的值统一成布尔 */
function nz_bool($value): ?bool
{
    if (is_bool($value)) {
        return $value;
    }
    if (is_int($value) || is_float($value)) {
        return $value != 0;
    }
    if (is_string($value)) {
        $normalized = strtolower(trim($value));
        if (in_array($normalized, ['1', 'true', 'yes', 'on'], true)) {
            return true;
        }
        if (in_array($normalized, ['0', 'false', 'no', 'off', ''], true)) {
            return false;
        }
    }
    return null;
}

/** 部署时注入的管理员凭据（api/_admin_config.php，不提交到公开仓库） */
function nz_admin_config(): array
{
    static $config = null;
    if (is_array($config)) {
        return $config;
    }
    /*
     * Retinbox 的 PHP 云函数运行在 Serverless 环境中，工作目录是网站根目录；
     * 官方文档明确要求引用站内文件时使用相对网站根目录的路径，不要依赖 __DIR__。
     * 这里优先使用 "api/_admin_config.php"；本地 PHP 直接执行 / CLI 场景下再回退到 __DIR__。
     */
    $file = null;
    foreach (['api/_admin_config.php', __DIR__ . '/_admin_config.php'] as $candidate) {
        if (is_file($candidate)) {
            $file = $candidate;
            break;
        }
    }
    if ($file === null) {
        throw new NzApiError(503, 'ADMIN_NOT_CONFIGURED', '管理员登录尚未配置，请检查部署密钥。');
    }
    if (!defined('NZ_ADMIN_CONFIG_LOADED')) {
        define('NZ_ADMIN_CONFIG_LOADED', true);
    }
    $loaded = require $file;
    if (
        !is_array($loaded)
        || !isset($loaded['passwordHash'], $loaded['signKey'])
        || !is_string($loaded['passwordHash'])
        || !is_string($loaded['signKey'])
        || $loaded['passwordHash'] === ''
        || $loaded['signKey'] === ''
    ) {
        throw new NzApiError(503, 'ADMIN_NOT_CONFIGURED', '管理员登录尚未配置，请检查部署密钥。');
    }
    $config = [
        'passwordHash' => $loaded['passwordHash'],
        'signKey' => $loaded['signKey'],
    ];
    return $config;
}

/** 管理员登录凭证：有效期时间戳 + HMAC 签名 */
function nz_admin_sign(int $expiresAt): string
{
    $config = nz_admin_config();
    return substr(hash_hmac('sha256', 'nz2508-admin|' . $expiresAt, $config['signKey']), 0, 32);
}

function nz_admin_issue_token(): array
{
    $expiresAt = time() + NZ_ADMIN_TOKEN_TTL;
    return [
        'token' => $expiresAt . '.' . nz_admin_sign($expiresAt),
        'expiresAt' => date('c', $expiresAt),
    ];
}

/** 请求是否走 HTTPS（用于给 Cookie 加 Secure 标记） */
function nz_admin_is_https(): bool
{
    if (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower((string) $_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https') {
        return true;
    }
    if (isset($_SERVER['SERVER_PORT']) && (int) $_SERVER['SERVER_PORT'] === 443) {
        return true;
    }
    return false;
}

/** 把登录凭证写进 Cookie：HttpOnly + SameSite=Lax，过期时间与 token 一致 */
function nz_admin_set_cookie(string $token, int $expiresAt): void
{
    if (headers_sent()) {
        return;
    }
    $options = [
        'expires' => $expiresAt,
        'path' => '/',
        'secure' => nz_admin_is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ];
    if (PHP_VERSION_ID >= 70300) {
        \RthRunner\setcookie(NZ_ADMIN_COOKIE, $token, $options);
    } else {
        \RthRunner\setcookie(NZ_ADMIN_COOKIE, $token, $expiresAt, '/', '', $options['secure'], true);
    }
}

/** 清除登录 Cookie（退出登录） */
function nz_admin_clear_cookie(): void
{
    if (headers_sent()) {
        return;
    }
    $options = [
        'expires' => time() - 86400,
        'path' => '/',
        'secure' => nz_admin_is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ];
    if (PHP_VERSION_ID >= 70300) {
        \RthRunner\setcookie(NZ_ADMIN_COOKIE, '', $options);
    } else {
        \RthRunner\setcookie(NZ_ADMIN_COOKIE, '', $options['expires'], '/', '', $options['secure'], true);
    }
}

function nz_admin_require($token): int
{
    // 请求体里没有带 token 时，回退读取登录 Cookie
    if ((!is_string($token) || $token === '') && isset($_COOKIE[NZ_ADMIN_COOKIE]) && is_string($_COOKIE[NZ_ADMIN_COOKIE])) {
        $token = $_COOKIE[NZ_ADMIN_COOKIE];
    }
    if (!is_string($token) || $token === '' || strpos($token, '.') === false) {
        throw new NzApiError(401, 'ADMIN_UNAUTHORIZED', '请先登录管理员。');
    }
    [$expRaw, $sig] = explode('.', $token, 2);
    if ($expRaw === '' || !ctype_digit($expRaw)) {
        throw new NzApiError(401, 'ADMIN_UNAUTHORIZED', '登录状态无效，请重新登录。');
    }
    $expiresAt = (int) $expRaw;
    if (!hash_equals(nz_admin_sign($expiresAt), $sig)) {
        throw new NzApiError(401, 'ADMIN_UNAUTHORIZED', '登录状态无效，请重新登录。');
    }
    if ($expiresAt < time()) {
        throw new NzApiError(401, 'ADMIN_EXPIRED', '登录已过期，请重新登录。');
    }
    return $expiresAt;
}

function nz_find_reply(array &$replies, string $replyId): int
{
    foreach ($replies as $index => $reply) {
        if (isset($reply['id']) && $reply['id'] === $replyId) {
            return $index;
        }
    }
    throw new NzApiError(404, 'REPLY_NOT_FOUND', '这条回复不存在，可能已被删除。');
}

function nz_admin_operate($token, callable $mutator): array
{
    nz_admin_require($token);
    return nz_mutate($mutator);
}

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        $data = nz_read_store();
        nz_send(200, [
            'ok' => true,
            'data' => [
                'messages' => array_values($data['messages']),
                'meta' => $data['meta'],
                'count' => count($data['messages']),
            ],
        ]);
    }

    if ($method !== 'POST') {
        \RthRunner\header('Allow: GET, POST');
        throw new NzApiError(405, 'METHOD_NOT_ALLOWED', '只支持 GET 或 POST 请求。');
    }

    $rawBody = \RthRunner\file_get_contents('php://input');
    if ($rawBody === false) {
        $rawBody = '';
    }
    if (strlen($rawBody) > 30000) {
        throw new NzApiError(413, 'BODY_TOO_LARGE', '请求内容过大。');
    }
    // 平台会把 JSON 请求体直接解析进 $_POST，同时 php://input 可能被转义，
    // 所以先尝试解析原始请求体，失败后再回退到 $_POST。
    $decoded = json_decode($rawBody, true);
    if (is_array($decoded)) {
        $body = $decoded;
    } elseif (is_array($_POST) && $_POST !== []) {
        $body = $_POST;
        if (isset($body['payload']) && is_string($body['payload'])) {
            $decodedPayload = json_decode($body['payload'], true);
            if (is_array($decodedPayload)) {
                $body = $decodedPayload;
            }
        }
    } else {
        throw new NzApiError(400, 'INVALID_JSON', '请求格式不正确。');
    }
    $action = isset($body['action']) && is_string($body['action']) ? $body['action'] : '';
    $now = time();
    $iso = date('c', $now);
    $ms = $now * 1000;

    if ($action === 'create') {
        $role = nz_role($body['role'] ?? null);
        $name = nz_name($body['name'] ?? null);
        $content = nz_content($body['content'] ?? null, NZ_MAX_CONTENT, '留言内容');
        $message = [
            'id' => 'm-' . date('YmdHis', $now) . '-' . bin2hex(\RthRunner\random_bytes(4)),
            'role' => $role,
            'name' => $name,
            'content' => $content,
            'createdAt' => $iso,
            'createdAtMs' => $ms,
            'likes' => 0,
            'replies' => [],
        ];
        [$status, $payload] = nz_mutate(function (array &$data) use ($message): array {
            $data['messages'][] = $message;
            return [201, ['message' => $message]];
        });
        nz_send($status, ['ok' => true, 'data' => $payload]);
    }

    if ($action === 'like') {
        $id = isset($body['id']) && is_string($body['id']) ? $body['id'] : '';
        if ($id === '') {
            throw new NzApiError(422, 'INVALID_ID', '缺少留言编号。');
        }
        $liked = true;
        if (array_key_exists('liked', $body)) {
            $parsedLiked = nz_bool($body['liked']);
            if ($parsedLiked === null) {
                throw new NzApiError(422, 'INVALID_REQUEST', 'liked 必须是布尔值。');
            }
            $liked = $parsedLiked;
        }
        [$status, $payload] = nz_mutate(function (array &$data) use ($id, $liked): array {
            $index = nz_find_message($data['messages'], $id);
            $likes = isset($data['messages'][$index]['likes']) ? (int) $data['messages'][$index]['likes'] : 0;
            $likes = max(0, $likes);
            $nextLikes = $liked ? $likes + 1 : max(0, $likes - 1);
            $data['messages'][$index]['likes'] = $nextLikes;
            return [200, ['id' => $id, 'likes' => $nextLikes, 'liked' => $liked]];
        });
        nz_send($status, ['ok' => true, 'data' => $payload]);
    }

    if ($action === 'reply') {
        $id = isset($body['id']) && is_string($body['id']) ? $body['id'] : '';
        if ($id === '') {
            throw new NzApiError(422, 'INVALID_ID', '缺少留言编号。');
        }
        $role = nz_role($body['role'] ?? null);
        $name = nz_name($body['name'] ?? null);
        $content = nz_content($body['content'] ?? null, NZ_MAX_REPLY, '回复内容');
        $reply = [
            'id' => 'r-' . date('YmdHis', $now) . '-' . bin2hex(\RthRunner\random_bytes(4)),
            'role' => $role,
            'name' => $name,
            'content' => $content,
            'createdAt' => $iso,
            'createdAtMs' => $ms,
        ];
        [$status, $payload] = nz_mutate(function (array &$data) use ($id, $reply): array {
            $index = nz_find_message($data['messages'], $id);
            if (!isset($data['messages'][$index]['replies']) || !is_array($data['messages'][$index]['replies'])) {
                $data['messages'][$index]['replies'] = [];
            }
            $data['messages'][$index]['replies'][] = $reply;
            return [201, [
                'messageId' => $id,
                'reply' => $reply,
                'replyCount' => count($data['messages'][$index]['replies']),
            ]];
        });
        nz_send($status, ['ok' => true, 'data' => $payload]);
    }

    if ($action === 'admin_login') {
        $password = isset($body['password']) && is_string($body['password']) ? $body['password'] : '';
        if ($password === '') {
            throw new NzApiError(422, 'INVALID_PASSWORD', '请输入管理密码。');
        }
        $config = nz_admin_config();
        if (!password_verify($password, $config['passwordHash'])) {
            usleep(400000);
            throw new NzApiError(401, 'ADMIN_WRONG_PASSWORD', '管理密码不正确。');
        }
        $issued = nz_admin_issue_token();
        $expiresAt = (int) explode('.', $issued['token'], 2)[0];
        nz_admin_set_cookie($issued['token'], $expiresAt);
        nz_send(200, ['ok' => true, 'data' => $issued]);
    }

    if ($action === 'admin_logout') {
        nz_admin_clear_cookie();
        nz_send(200, ['ok' => true, 'data' => ['loggedOut' => true]]);
    }

    if ($action === 'admin_check') {
        $expiresAt = nz_admin_require($body['token'] ?? null);
        nz_send(200, ['ok' => true, 'data' => ['expiresAt' => date('c', $expiresAt)]]);
    }

    if ($action === 'admin_reply') {
        $id = isset($body['id']) && is_string($body['id']) ? $body['id'] : '';
        if ($id === '') {
            throw new NzApiError(422, 'INVALID_ID', '缺少留言编号。');
        }
        $content = nz_content($body['content'] ?? null, NZ_MAX_REPLY, '回复内容');
        $reply = [
            'id' => 'r-' . date('YmdHis', $now) . '-' . bin2hex(\RthRunner\random_bytes(4)),
            'role' => 'teacher',
            'name' => '管理员',
            'content' => $content,
            'createdAt' => $iso,
            'createdAtMs' => $ms,
            'fromAdmin' => true,
        ];
        [$status, $payload] = nz_admin_operate($body['token'] ?? null, function (array &$data) use ($id, $reply): array {
            $index = nz_find_message($data['messages'], $id);
            if (!isset($data['messages'][$index]['replies']) || !is_array($data['messages'][$index]['replies'])) {
                $data['messages'][$index]['replies'] = [];
            }
            $data['messages'][$index]['replies'][] = $reply;
            return [201, [
                'messageId' => $id,
                'reply' => $reply,
                'replyCount' => count($data['messages'][$index]['replies']),
            ]];
        });
        nz_send($status, ['ok' => true, 'data' => $payload]);
    }

    if ($action === 'admin_delete_reply') {
        $id = isset($body['id']) && is_string($body['id']) ? $body['id'] : '';
        $replyId = isset($body['replyId']) && is_string($body['replyId']) ? $body['replyId'] : '';
        if ($id === '' || $replyId === '') {
            throw new NzApiError(422, 'INVALID_ID', '缺少留言或回复编号。');
        }
        [$status, $payload] = nz_admin_operate($body['token'] ?? null, function (array &$data) use ($id, $replyId): array {
            $index = nz_find_message($data['messages'], $id);
            if (!isset($data['messages'][$index]['replies']) || !is_array($data['messages'][$index]['replies'])) {
                $data['messages'][$index]['replies'] = [];
            }
            $replyIndex = nz_find_reply($data['messages'][$index]['replies'], $replyId);
            array_splice($data['messages'][$index]['replies'], $replyIndex, 1);
            $data['messages'][$index]['replies'] = array_values($data['messages'][$index]['replies']);
            return [200, [
                'messageId' => $id,
                'replyId' => $replyId,
                'replyCount' => count($data['messages'][$index]['replies']),
            ]];
        });
        nz_send($status, ['ok' => true, 'data' => $payload]);
    }

    if ($action === 'admin_delete_message') {
        $id = isset($body['id']) && is_string($body['id']) ? $body['id'] : '';
        if ($id === '') {
            throw new NzApiError(422, 'INVALID_ID', '缺少留言编号。');
        }
        [$status, $payload] = nz_admin_operate($body['token'] ?? null, function (array &$data) use ($id): array {
            $index = nz_find_message($data['messages'], $id);
            array_splice($data['messages'], $index, 1);
            $data['messages'] = array_values($data['messages']);
            return [200, ['id' => $id, 'count' => count($data['messages'])]];
        });
        nz_send($status, ['ok' => true, 'data' => $payload]);
    }

    throw new NzApiError(422, 'INVALID_ACTION', '未知操作，请刷新页面后重试。');
} catch (NzApiError $error) {
    nz_fail($error->status, $error->errorCode, $error->getMessage());
} catch (Throwable $error) {
    error_log('[nz2508] ' . $error->getMessage());
    nz_fail(500, 'INTERNAL_ERROR', '服务器开小差了，请稍后再试。');
}
