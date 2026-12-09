CREATE TABLE IF NOT EXISTS collection_images (
 owner_id CHAR(36) COLLATE "C" NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
 image_id CHAR(64) NOT NULL,
 image_data TEXT NOT NULL,
 PRIMARY KEY (owner_id,image_id)
);
