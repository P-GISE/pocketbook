CREATE TABLE IF NOT EXISTS user_collections (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 revision BIGINT UNSIGNED NOT NULL,
 payload JSON NOT NULL,
 updated_at BIGINT NOT NULL,
 CONSTRAINT personal_collection_owner FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
