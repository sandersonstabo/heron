create table account (
    id bigint generated always as identity primary key,
    name text not null unique,
    salt bytea not null,
    verifier bytea not null
);
create table access_key (
    fingerprint text primary key,
    owner bigint not null references account,
    scripted boolean not null,
    expires bigint not null
);
create table link (
    id bigint generated always as identity primary key,
    owner bigint not null references account,
    url text not null,
    title text not null,
    note text not null,
    tags text not null,
    updated bigint not null,
    deleted boolean not null,
    pending boolean not null
);
create table attempt (
    name text primary key,
    since bigint not null,
    attempts bigint not null
);
