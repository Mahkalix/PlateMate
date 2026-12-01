CREATE TABLE connect_account_attempts (
 host_id uuid PRIMARY KEY REFERENCES host_profiles(user_id) ON DELETE CASCADE,
 request_id uuid
);
