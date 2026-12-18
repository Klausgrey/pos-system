create table if not exists users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    role VARCHAR(15) not null DEFAULT 'CASHIER' check (
        role in (
            'CASHIER',
            'SUPERVISOR',
            'ADMIN'
        )
    ),
    email VARCHAR(255) NOT null UNIQUE,
    password_hash text not null,
    approval_token_uses INTEGER not null default 0,
    created_at TIMESTAMPTZ not NULL default now()
)