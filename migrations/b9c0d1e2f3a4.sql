CREATE TABLE admin_alerts (
    kind VARCHAR(50) NOT NULL,
    title VARCHAR(200) NOT NULL,
    text TEXT NOT NULL,
    count INTEGER DEFAULT '1' NOT NULL,
    last_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    seen BOOLEAN DEFAULT 'false' NOT NULL,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id)
);

CREATE TABLE app_mailings (
    id VARCHAR(36) NOT NULL,
    created_by BIGINT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    text TEXT NOT NULL,
    PRIMARY KEY (id)
);

CREATE TABLE categories (
    name VARCHAR(100) NOT NULL,
    price BIGINT NOT NULL,
    description TEXT NOT NULL,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id)
);

CREATE TABLE mailings (
    chat_id VARCHAR(20) NOT NULL,
    message_ids VARCHAR[] NOT NULL,
    was_notified BOOLEAN NOT NULL,
    was_stopped BOOLEAN,
    was_deleted BOOLEAN,
    scheduled_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    completed_at TIMESTAMP WITHOUT TIME ZONE,
    sent JSONB NOT NULL,
    user_id BIGINT,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id)
);

CREATE TABLE tracking_links (
    name VARCHAR(100) NOT NULL,
    code VARCHAR(64) NOT NULL,
    partner_id BIGINT,
    archived BOOLEAN DEFAULT 'false' NOT NULL,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (code)
);

CREATE INDEX ix_tracking_links_partner_id ON tracking_links (partner_id);

CREATE TABLE app_mailing_recipients (
    mailing_id VARCHAR(36) NOT NULL,
    user_id BIGINT NOT NULL,
    status VARCHAR(12) DEFAULT 'pending' NOT NULL,
    started_at TIMESTAMP WITH TIME ZONE,
    PRIMARY KEY (mailing_id, user_id),
    FOREIGN KEY(mailing_id) REFERENCES app_mailings (id) ON DELETE CASCADE
);

CREATE INDEX ix_app_mailing_recipients_status ON app_mailing_recipients (status);

CREATE TABLE tests (
    name VARCHAR(100) NOT NULL,
    description TEXT,
    free BOOLEAN NOT NULL,
    order_number INTEGER,
    hardcode_test TEXT,
    category_id BIGINT NOT NULL,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(category_id) REFERENCES categories (id) ON DELETE CASCADE
);

CREATE TABLE users (
    tg_first_name VARCHAR(64),
    tg_last_name VARCHAR(64),
    username VARCHAR(32),
    photo_url TEXT,
    has_opened_app BOOLEAN NOT NULL,
    registration_date DATE,
    invited_id VARCHAR(64),
    discount_pct INTEGER,
    balance INTEGER DEFAULT '0' NOT NULL,
    gender VARCHAR(20),
    diary_reminders BOOLEAN DEFAULT 'true' NOT NULL,
    admin BOOLEAN,
    banned BOOLEAN,
    first_opened_at TIMESTAMP WITHOUT TIME ZONE,
    premium_until TIMESTAMP WITHOUT TIME ZONE,
    yookassa_payment_method_id VARCHAR(100),
    autorenew_consent_payment_id BIGINT,
    autorenew_disabled_at TIMESTAMP WITHOUT TIME ZONE,
    autorenew_reminded_for TIMESTAMP WITHOUT TIME ZONE,
    autorenew_reminded_at TIMESTAMP WITHOUT TIME ZONE,
    has_career_access BOOLEAN DEFAULT 'false' NOT NULL,
    tracking_link_id BIGINT,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(tracking_link_id) REFERENCES tracking_links (id) ON DELETE SET NULL
);

CREATE TABLE app_openings (
    day DATE NOT NULL,
    user_id BIGINT NOT NULL,
    opened_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (day, user_id),
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_app_openings_opened_at ON app_openings (opened_at);

CREATE TABLE behavioral_reports (
    user_id BIGINT NOT NULL,
    title VARCHAR(255) NOT NULL,
    period_start DATE,
    period_end DATE,
    content TEXT NOT NULL,
    is_read BOOLEAN DEFAULT 'false' NOT NULL,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE bonuses (
    user_id BIGINT NOT NULL,
    kind VARCHAR(50) NOT NULL,
    amount INTEGER NOT NULL,
    seen BOOLEAN DEFAULT 'false' NOT NULL,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uq_bonuses_user_kind UNIQUE (user_id, kind),
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE compatibility_reports (
    user_id BIGINT NOT NULL,
    friend_id BIGINT NOT NULL,
    compat_type VARCHAR(50) NOT NULL,
    my_gender VARCHAR(20),
    friend_gender VARCHAR(20),
    content TEXT NOT NULL,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
    FOREIGN KEY(friend_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE content_logs (
    user_id BIGINT NOT NULL,
    kind VARCHAR(32) NOT NULL,
    detail VARCHAR(32),
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    id BIGSERIAL NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_content_logs_created_at ON content_logs (created_at);

CREATE TABLE diary_entries (
    user_id BIGINT NOT NULL,
    date DATE NOT NULL,
    event TEXT NOT NULL,
    reaction TEXT NOT NULL,
    addition TEXT,
    rating INTEGER,
    portrait_match_score INTEGER,
    portrait_match_explanation TEXT,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE dictation_logs (
    user_id BIGINT NOT NULL,
    status VARCHAR(20) NOT NULL,
    trial BOOLEAN DEFAULT 'false' NOT NULL,
    audio_seconds FLOAT,
    wait_seconds FLOAT,
    process_seconds FLOAT,
    total_seconds FLOAT,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_dictation_logs_user_id ON dictation_logs (user_id);

CREATE TABLE friendships (
    user_id BIGINT NOT NULL,
    friend_id BIGINT NOT NULL,
    status VARCHAR(20) NOT NULL,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
    FOREIGN KEY(friend_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE partner_accounts (
    user_id BIGINT NOT NULL,
    enabled BOOLEAN NOT NULL,
    changed_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (user_id),
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE partner_withdrawals (
    partner_id BIGINT NOT NULL,
    amount_kopecks BIGINT NOT NULL,
    status VARCHAR(12) NOT NULL,
    request_key VARCHAR(36) NOT NULL,
    resolved_at TIMESTAMP WITHOUT TIME ZONE,
    resolved_by BIGINT,
    note VARCHAR(240),
    payout_phone VARCHAR(12),
    payout_bank VARCHAR(100),
    payout_card_encrypted TEXT,
    payout_card_last4 VARCHAR(4),
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT ck_partner_withdrawals_amount CHECK (amount_kopecks > 0),
    CONSTRAINT ck_partner_withdrawals_status CHECK (status IN ('pending', 'paid', 'rejected')),
    CONSTRAINT uq_partner_withdrawals_request UNIQUE (partner_id, request_key),
    FOREIGN KEY(partner_id) REFERENCES users (id),
    FOREIGN KEY(resolved_by) REFERENCES users (id)
);

CREATE INDEX ix_partner_withdrawals_partner_id ON partner_withdrawals (partner_id);

CREATE TABLE payments (
    success BOOLEAN NOT NULL,
    url TEXT,
    uuid TEXT,
    is_premium_subscription BOOLEAN NOT NULL,
    is_recurring BOOLEAN NOT NULL,
    is_topup BOOLEAN DEFAULT 'false' NOT NULL,
    amount INTEGER,
    paid_at TIMESTAMP WITHOUT TIME ZONE,
    autorenew_consent_at TIMESTAMP WITHOUT TIME ZONE,
    autorenew_terms_version VARCHAR(32),
    autorenew_method_label VARCHAR(100),
    premium_period_days INTEGER,
    renewal_due_at TIMESTAMP WITHOUT TIME ZONE,
    renewal_key VARCHAR(36),
    renewal_method_id VARCHAR(100),
    renewal_started_at TIMESTAMP WITHOUT TIME ZONE,
    renewal_canceled_at TIMESTAMP WITHOUT TIME ZONE,
    category_id BIGINT,
    user_id BIGINT NOT NULL,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (renewal_key),
    FOREIGN KEY(category_id) REFERENCES categories (id),
    FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE TABLE personality_portraits (
    user_id BIGINT NOT NULL,
    content TEXT NOT NULL,
    tests_count INTEGER NOT NULL,
    technical_summary TEXT,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE portrait_logs (
    user_id BIGINT NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    id BIGSERIAL NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE TABLE progress_logs (
    user_id BIGINT NOT NULL,
    test_id BIGINT NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    id BIGSERIAL NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(user_id) REFERENCES users (id),
    FOREIGN KEY(test_id) REFERENCES tests (id)
);

CREATE TABLE progresses (
    test_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    value INTEGER,
    hardcode_value TEXT,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(test_id) REFERENCES tests (id),
    FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE TABLE questions (
    test_id BIGINT NOT NULL,
    name TEXT NOT NULL,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(test_id) REFERENCES tests (id) ON DELETE CASCADE
);

CREATE TABLE referral_attributions (
    user_id BIGINT NOT NULL,
    inviter_id BIGINT,
    partner_id BIGINT,
    source_id BIGINT,
    kind VARCHAR(16) NOT NULL,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (user_id),
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
    FOREIGN KEY(inviter_id) REFERENCES users (id) ON DELETE SET NULL,
    FOREIGN KEY(partner_id) REFERENCES users (id) ON DELETE SET NULL,
    FOREIGN KEY(source_id) REFERENCES tracking_links (id) ON DELETE SET NULL
);

CREATE INDEX ix_referral_attributions_inviter_id ON referral_attributions (inviter_id);

CREATE INDEX ix_referral_attributions_partner_id ON referral_attributions (partner_id);

CREATE INDEX ix_referral_attributions_source_id ON referral_attributions (source_id);

CREATE TABLE results (
    test_id BIGINT NOT NULL,
    range_from INTEGER NOT NULL,
    range_to INTEGER,
    name TEXT,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(test_id) REFERENCES tests (id)
);

CREATE TABLE token_movements (
    user_id BIGINT NOT NULL,
    kind VARCHAR(16) NOT NULL,
    feature VARCHAR(32),
    amount INTEGER NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    completed_at TIMESTAMP WITHOUT TIME ZONE,
    refunded_at TIMESTAMP WITHOUT TIME ZONE,
    id BIGSERIAL NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_token_movements_user_created ON token_movements (user_id, created_at);

CREATE TABLE answers (
    question_id BIGINT NOT NULL,
    name TEXT NOT NULL,
    value INTEGER NOT NULL,
    hardcode_value INTEGER,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(question_id) REFERENCES questions (id) ON DELETE CASCADE
);

CREATE TABLE partner_earnings (
    partner_id BIGINT NOT NULL,
    payment_id BIGINT,
    amount_kopecks BIGINT NOT NULL,
    available_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    id BIGSERIAL NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT ck_partner_earnings_amount CHECK (amount_kopecks > 0),
    FOREIGN KEY(partner_id) REFERENCES users (id),
    UNIQUE (payment_id),
    FOREIGN KEY(payment_id) REFERENCES payments (id)
);

CREATE INDEX ix_partner_earnings_partner_id ON partner_earnings (partner_id);

ALTER TABLE tracking_links ADD CONSTRAINT fk_tracking_links_partner FOREIGN KEY(partner_id) REFERENCES users (id) ON DELETE CASCADE;
