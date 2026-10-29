-- Run against the database selected in Workbench. npm run db:init creates it.
CREATE TABLE IF NOT EXISTS data_sources (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 code VARCHAR(64) NOT NULL UNIQUE, name VARCHAR(120) NOT NULL,
 base_url VARCHAR(500) NOT NULL, attribution TEXT NOT NULL,
 last_success_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS catalog_cards (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 card_type VARCHAR(32) NOT NULL DEFAULT 'pokemon',
 official_name VARCHAR(200) NOT NULL, language_code VARCHAR(12) NOT NULL,
 set_code VARCHAR(80) NOT NULL, set_name VARCHAR(200) NOT NULL,
 card_number VARCHAR(40) NOT NULL, rarity VARCHAR(100) NULL,
 variants JSON NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 INDEX card_lookup (card_type, language_code, set_code, card_number),
 INDEX card_name (official_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS card_source_links (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 card_id BIGINT UNSIGNED NOT NULL, source_id BIGINT UNSIGNED NOT NULL,
 external_card_id VARCHAR(120) NOT NULL, language_code VARCHAR(12) NOT NULL,
 payload_hash CHAR(64) NOT NULL, raw_payload JSON NOT NULL,
 external_updated_at VARCHAR(80) NULL, last_seen_at DATETIME NOT NULL,
 UNIQUE KEY source_identity (source_id, language_code, external_card_id),
 FOREIGN KEY (card_id) REFERENCES catalog_cards(id),
 FOREIGN KEY (source_id) REFERENCES data_sources(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS card_images (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 card_id BIGINT UNSIGNED NOT NULL UNIQUE, source_url VARCHAR(1000) NOT NULL,
 image_data MEDIUMBLOB NOT NULL, mime_type VARCHAR(40) NOT NULL,
 file_size INT UNSIGNED NOT NULL, width INT UNSIGNED NOT NULL, height INT UNSIGNED NOT NULL,
 content_hash CHAR(64) NOT NULL,
 fingerprint JSON NOT NULL, feature_version VARCHAR(40) NOT NULL,
 checked_at DATETIME NOT NULL,
 FOREIGN KEY (card_id) REFERENCES catalog_cards(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS price_quotes (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 card_id BIGINT UNSIGNED NOT NULL, source_id BIGINT UNSIGNED NOT NULL,
 provider VARCHAR(40) NOT NULL, variant VARCHAR(80) NOT NULL,
 price_type VARCHAR(40) NOT NULL, currency CHAR(3) NOT NULL,
 amount DECIMAL(15,2) NOT NULL, observed_at DATETIME NOT NULL, fetched_at DATETIME NOT NULL,
 UNIQUE KEY observation (card_id, provider, variant, price_type, observed_at),
 FOREIGN KEY (card_id) REFERENCES catalog_cards(id),
 FOREIGN KEY (source_id) REFERENCES data_sources(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sync_runs (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, source_id BIGINT UNSIGNED NOT NULL,
 status VARCHAR(24) NOT NULL, started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 finished_at DATETIME NULL, added_count INT NOT NULL DEFAULT 0,
 updated_count INT NOT NULL DEFAULT 0, unchanged_count INT NOT NULL DEFAULT 0,
 failed_count INT NOT NULL DEFAULT 0, errors JSON NULL,
 FOREIGN KEY (source_id) REFERENCES data_sources(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS card_recognition_features (
 card_id BIGINT UNSIGNED PRIMARY KEY,
 image_hash CHAR(64) NOT NULL, feature_version VARCHAR(64) NOT NULL,
 edge_bits BLOB NOT NULL, edge_png MEDIUMBLOB NOT NULL, generated_at DATETIME NOT NULL,
 FOREIGN KEY (card_id) REFERENCES catalog_cards(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS card_price_status (
 card_id BIGINT UNSIGNED PRIMARY KEY, checked_at DATETIME NOT NULL,
 last_success_at DATETIME NULL, status VARCHAR(24) NOT NULL,
 FOREIGN KEY (card_id) REFERENCES catalog_cards(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
