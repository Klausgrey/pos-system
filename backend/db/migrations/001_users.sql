create table if not exists users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    name TEXT not null,
    email VARCHAR(255) NOT null,
    role VARCHAR(15) not null DEFAULT 'CASHIER' check (
        role in (
            'CASHIER',
            'SUPERVISOR',
            'ADMIN'
        )
    ),
    password_hash text not null,
    pin_hash text not null,
    failed_pin_attempts integer not null default 0,
    locked_until timestamptz,
    is_active boolean not null default true,
    created_at TIMESTAMPTZ not NULL default now()
);

create unique index if not exists check_lower_email on users (lower(email));

create table if not exists audit_log (
    id uuid primary key default gen_random_uuid (),
    user_id uuid not null REFERENCES users (id),
    action text not null check (
        action in (
            'LINE_VOIDED',
            'SALE_VOIDED',
            'PRICE_CHANGED',
            'DISCOUNT_APPROVED'
        )
    ),
    entity text not null,
    entity_id text not null,
    details JSONB not null DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ not null default now()
);

create table if not exists approval_token_uses (
    jti text primary key,
    used_at timestamptz not null default now()
);

create table if not exists settings (
    key text primary key,
    value text not null
);

insert into
    settings (key, value)
values (
        'shop_name',
        'Nick''s Supermarket'
    ),
    (
        'shop_address',
        '36 Ephrim Akoawo Calabar-Itu highway, Itu, Akwa Ibom State'
    ),
    (
        'shop_number',
        '0812 2168 624'
    ),
    (
        'receipt_footer',
        'Thank you for shopping with us'
    ),
    ('vat_rate_percent', '7.5'),
    ('discount_limit_percent', '5'),
    (
        'allow_negative_stock',
        'true'
    )
on conflict (key) do nothing;