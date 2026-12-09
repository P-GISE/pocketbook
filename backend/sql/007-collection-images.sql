CREATE TABLE IF NOT EXISTS collection_images (
 owner_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 content_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 mime_type VARCHAR(20) NOT NULL,
 byte_size BIGINT UNSIGNED NOT NULL,
 status VARCHAR(10) NOT NULL,
 created_at BIGINT NOT NULL,
 orphaned_at BIGINT,
 PRIMARY KEY(owner_id,content_hash),
 KEY collection_images_expiry(status,orphaned_at,created_at),
 CONSTRAINT collection_image_owner FOREIGN KEY(owner_id) REFERENCES app_users(id) ON DELETE CASCADE
);
