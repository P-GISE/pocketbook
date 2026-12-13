CREATE TABLE IF NOT EXISTS collection_images (
 owner_id CHAR(36) COLLATE "C" NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
 content_hash CHAR(64) COLLATE "C" NOT NULL,
 mime_type VARCHAR(20) NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
 byte_size BIGINT NOT NULL CHECK (byte_size>0 AND byte_size<=15728640),
 status VARCHAR(10) NOT NULL CHECK (status IN ('pending','active','orphaned')),
 created_at BIGINT NOT NULL,
 orphaned_at BIGINT,
 PRIMARY KEY(owner_id,content_hash)
);
CREATE INDEX IF NOT EXISTS collection_images_expiry ON collection_images(status,orphaned_at,created_at);
