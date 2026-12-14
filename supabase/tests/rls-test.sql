\set ON_ERROR_STOP 0
insert into auth.users values
 ('aaaaaaaa-0000-0000-0000-000000000001','+919800000001'),
 ('aaaaaaaa-0000-0000-0000-000000000002','+919800000002'),
 ('bbbbbbbb-0000-0000-0000-000000000001','+919800000003'),
 ('cccccccc-0000-0000-0000-000000000001', null);
insert into dishes(name_en,name_hi) values ('Dal Tadka','दाल तड़का');

\echo == 1. anon cannot create
set role anon; select create_household('X'); reset role;

\echo == 2. user A creates household
set role authenticated; set request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000001';
select create_household('Goel','Gurgaon','122001','Kshitij') is not null as created;
select name, city, length(invite_code) from households;
select display_name, phone from app_users;
select diet from food_rules;
\echo == 3. A creates again -> error
select create_household('Again');
\echo == 4. A adds members with role, eats_dinner_at_home, taste score
insert into members(household_id,name,role,age_band,eats_dinner_at_home) values (my_household(),'Dadi','elder','elder',true),(my_household(),'Rohan','adult','adult',false);
insert into taste_scores(household_id,dish_id,initial_score) select my_household(), id, 1 from dishes;
select name, role, eats_dinner_at_home from members order by name;
select count(*) as dishes_visible from dishes;
\echo == 5. A tries direct household insert -> RLS error
insert into households(name) values ('sneaky');
reset role;
select invite_code as code from households where name='Goel' \gset

\echo == 6. user B creates own household, sees nothing of A
set role authenticated; set request.jwt.claim.sub='bbbbbbbb-0000-0000-0000-000000000001';
select create_household('Sharma') is not null as created;
select count(*) as households_seen from households;
select count(*) as members_seen from members;
\echo == 7. B tries to write into A household -> RLS error
insert into members(household_id,name) select id,'x' from households limit 0;
insert into members(household_id,name) values ((select household_id from app_users limit 0),'x');
\echo == 8. B tries to attach user A2 to B household directly -> error (no insert policy)
insert into app_users(id,household_id,phone) values ('aaaaaaaa-0000-0000-0000-000000000002', my_household(), '+91');
\echo == 9. B tries to move own row to A household -> 0 rows / error
reset role; select id as ahh from households where name='Goel' \gset
set role authenticated; set request.jwt.claim.sub='bbbbbbbb-0000-0000-0000-000000000001';
update app_users set household_id = :'ahh' where id = auth.uid();
\echo == 10. B tries to delete own household -> nothing deleted
delete from households; select count(*) as still_there from households;
reset role;

\echo == 11. A2 joins with bad code then good code (lowercase, spaces)
set role authenticated; set request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000002';
select join_household('NOPE1234');
select join_household('  ' || lower(:'code') || ' ', 'Priya') = :'ahh' as joined;
select count(*) as members_seen from members;
select count(*) as app_users_seen from app_users;
\echo == 12. A2 edits own display name ok, cannot edit A row
update app_users set display_name='Priya G' where id=auth.uid();
update app_users set display_name='hacked' where id='aaaaaaaa-0000-0000-0000-000000000001';
reset role; select display_name from app_users order by display_name;

\echo == 13. user with no phone cannot create
set role authenticated; set request.jwt.claim.sub='cccccccc-0000-0000-0000-000000000001';
select create_household('NoPhone');
\echo == 14. messages read-only for users
reset role; insert into messages(household_id,direction,audience) values (:'ahh','out','family');
set role authenticated; set request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000001';
select count(*) as msgs from messages;
insert into messages(household_id,direction,audience) values (my_household(),'out','cook');
reset role;
