create table app_state (id int primary key, data jsonb not null);
alter table app_state enable row level security;
grant select, insert, update on app_state to service_role;
