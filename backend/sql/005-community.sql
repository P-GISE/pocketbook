CREATE TABLE IF NOT EXISTS binder_shares (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 owner_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 binder_id VARCHAR(200) COLLATE utf8mb4_bin NOT NULL,
 token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
 created_at BIGINT NOT NULL,
 revoked_at BIGINT,
 FOREIGN KEY (owner_id) REFERENCES app_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS card_conversations (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 owner_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 buyer_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 share_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 card_id VARCHAR(200) COLLATE utf8mb4_bin NOT NULL,
 card_summary JSON NOT NULL,
 state VARCHAR(16) NOT NULL,
 revision BIGINT NOT NULL DEFAULT 0,
 amount_minor BIGINT,
 currency VARCHAR(3),
 owner_confirmed_at BIGINT,
 buyer_confirmed_at BIGINT,
 created_at BIGINT NOT NULL,
 UNIQUE (owner_id,buyer_id,card_id),
 FOREIGN KEY (owner_id) REFERENCES app_users(id) ON DELETE CASCADE,
 FOREIGN KEY (buyer_id) REFERENCES app_users(id) ON DELETE CASCADE,
 FOREIGN KEY (share_id) REFERENCES binder_shares(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS card_trade_slots (
 owner_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 card_id VARCHAR(200) COLLATE utf8mb4_bin NOT NULL,
 conversation_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin,
 state VARCHAR(16) NOT NULL,
 revision BIGINT NOT NULL DEFAULT 0,
 PRIMARY KEY (owner_id,card_id),
 FOREIGN KEY (owner_id) REFERENCES app_users(id) ON DELETE CASCADE,
 FOREIGN KEY (conversation_id) REFERENCES card_conversations(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS card_messages (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 conversation_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 sender_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 client_message_id VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,
 sequence_number BIGINT NOT NULL,
 body TEXT NOT NULL,
 created_at BIGINT NOT NULL,
 UNIQUE (conversation_id,sender_id,client_message_id),
 UNIQUE (conversation_id,sequence_number),
 FOREIGN KEY (conversation_id) REFERENCES card_conversations(id) ON DELETE CASCADE,
 FOREIGN KEY (sender_id) REFERENCES app_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
