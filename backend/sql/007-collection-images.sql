CREATE TABLE IF NOT EXISTS collection_images (
 owner_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 image_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 image_data LONGTEXT NOT NULL,
 PRIMARY KEY (owner_id,image_id),
 FOREIGN KEY (owner_id) REFERENCES app_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
