CREATE TABLE IF NOT EXISTS app_users (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 email VARCHAR(254) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
 nickname VARCHAR(40) NOT NULL,
 password_hash VARCHAR(150) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 auth_version BIGINT UNSIGNED NOT NULL DEFAULT 0,
 created_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS app_sessions (
 token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 created_at BIGINT NOT NULL,
 expires_at BIGINT NOT NULL,
 INDEX session_user (user_id),
 INDEX session_expiry (expires_at),
 CONSTRAINT account_session_owner FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
