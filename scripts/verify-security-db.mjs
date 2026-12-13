import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Use an extracted PGlite package to run all migrations in a disposable database.
const packageDir = process.argv[2];
if (!packageDir) throw new Error('Pass the path to an extracted @electric-sql/pglite package.');
const { PGlite } = await import(pathToFileURL(resolve(packageDir, 'dist/index.js')).href);
const { btree_gist } = await import(pathToFileURL(resolve(packageDir, 'dist/contrib/btree_gist.js')).href);
const db = new PGlite({ extensions: { btree_gist } });
const migrations = new URL('../supabase/migrations/', import.meta.url);
const fixtures = {
  staff: '00000000-0000-4000-8000-000000000001',
  admin: '00000000-0000-4000-8000-000000000002',
  user: '00000000-0000-4000-8000-000000000003',
  vehicle: '00000000-0000-4000-8000-000000000004',
  instructor: '00000000-0000-4000-8000-000000000005',
  lesson: '00000000-0000-4000-8000-000000000006',
  payment: '00000000-0000-4000-8000-000000000007',
};
const { staff, admin, user, vehicle, instructor, lesson, payment } = fixtures;
let checks = 0;
const get = async (sql) => (await db.query(sql)).rows;
const run = sql => db.exec(sql);
const asRole = async (role, uid = '') => {
  await run('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid]);
  await run('set role ' + role);
};
const check = async (name, verify) => {
  await verify();
  checks++;
  console.log('PASS ' + name);
};
const denied = (sql, code) => assert.rejects(run(sql), error => error.code === code);

try {
  await run(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create schema storage;
    create schema extensions;
    grant usage on schema auth, storage to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create table storage.buckets (
      id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
    );
    create table storage.objects (bucket_id text, name text, primary key (bucket_id, name));
    alter table storage.objects enable row level security;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select (string_to_array(name, '/'))[1:cardinality(string_to_array(name, '/'))-1] $$;
  `);
  for (const file of (await readdir(migrations)).filter(file => file.endsWith('.sql')).sort()) {
    try {
      const sql = await readFile(new URL(file, migrations), 'utf8');
      await db.transaction(tx => tx.exec(sql));
    } catch (error) {
      throw new Error('Migration failed: ' + file, { cause: error });
    }
  }

  await check('new signups get profiles and no staff roles from metadata', async () => {
    await run(`insert into auth.users values
      ('${staff}', 'instructor@example.invalid', '{"full_name":"Test Instructor"}'),
      ('${admin}', 'admin@example.invalid', '{"full_name":"Test Admin"}'),
      ('${user}', 'user@example.invalid', '{"full_name":"Test User","role":"admin"}')`);
    await asRole('authenticated', user);
    assert.equal((await get('select * from profiles')).length, 1);
    assert.equal((await get('select * from user_roles')).length, 0);
    await denied(`insert into user_roles(user_id,role) values ('${user}','admin')`, '42501');
    await asRole('postgres');
    await run(`insert into user_roles(user_id,role) values
      ('${staff}','instructor'), ('${admin}','admin'), ('${user}','user')`);
  });

  const enroll = "select public.submit_enrollment('Test','Applicant','20123456','learner@example.invalid','B',null)";
  await check('anonymous enrollment, public contact fields, submission limits, and private table denial', async () => {
    await asRole('anon');
    const [contact] = await get('select * from school_contact()');
    assert.deepEqual(Object.keys(contact), ['school_name', 'address', 'phone', 'email', 'license_types']);
    await run(enroll);
    await denied(enroll, 'P0001');
    await denied("select submit_enrollment('Test','Applicant','123',null,'B',null)", '22023');
    await denied('select id from leads', '42501');
    await denied('select id from school_settings', '42501');
    await denied('select dashboard_summary()', '42501');
  });

  let student;
  await check('instructors convert a lead once and can read/update the resulting student', async () => {
    await asRole('authenticated', staff);
    const [{ id }] = await get('select id from leads');
    const convert = `select convert_enrollment('${id}') as id`;
    [{ id: student }] = await get(convert);
    assert.equal((await get(convert))[0].id, student);
    assert.equal((await get("select id from search_students('Test','all')")).length, 1);
    await run(`update students set notes = 'synthetic' where id = '${student}'`);
    assert.equal((await get(`select notes from students where id = '${student}'`))[0].notes, 'synthetic');
    assert.equal((await get("update school_settings set school_name='Denied' returning id")).length, 0);
  });

  const document = () => `${student}/sample.pdf`;
  await check('private document object policies allow admin upload and deny instructors', async () => {
    await denied(`insert into storage.objects values ('student-documents', '${document()}')`, '42501');
    await asRole('authenticated', admin);
    await run(`insert into storage.objects values ('student-documents', '${document()}')`);
    await denied("insert into storage.objects values ('student-documents','invalid/sample.pdf')", '42501');
    assert.equal((await get('select name from storage.objects')).length, 1);
    const [bucket] = await (async () => {
      await asRole('postgres');
      return get("select public, file_size_limit from storage.buckets where id = 'student-documents'");
    })();
    assert.equal(bucket.public, false);
    assert.equal(Number(bucket.file_size_limit), 8_388_608);
    await asRole('authenticated', staff);
    assert.deepEqual(await get('select name from storage.objects'), []);
  });

  await check('Parking eligibility, scheduling overlap and exam rules hold at the database', async () => {
    await asRole('authenticated', admin);
    await run(`
      insert into instructors(id,first_name,last_name,phone)
      values ('${instructor}','Test','Instructor','20123458');
      insert into vehicles(id,brand,model,license_plate,inspection_exempt,insurance_expiry)
      values ('${vehicle}','Test','Vehicle','TEST-001',true,current_date+30);
      update school_settings set notification_preferences = '{"emailLessonReminder":true}';
    `);
    await asRole('authenticated', staff);
    const booking = `insert into lessons(id,student_id,instructor_id,vehicle_id,lesson_type,scheduled_date,start_time,end_time)
      values ('${lesson}','${student}','${instructor}','${vehicle}','parking',
        date_trunc('hour',(now() at time zone 'Africa/Tunis')+interval '22 hours')::date,
        date_trunc('hour',(now() at time zone 'Africa/Tunis')+interval '22 hours')::time,
        date_trunc('hour',(now() at time zone 'Africa/Tunis')+interval '22 hours')::time+interval '5 minutes')`;
    await run(booking);
    await denied(booking.replace(lesson, '00000000-0000-4000-8000-000000000008'), '23P01');
    const exam = `insert into exams(student_id, exam_type, exam_date, result) values ('${student}','parking',current_date+3,`;
    await denied(exam + "'pass')", '23514');
    await run(exam + "'pending')");
    await denied(exam + "'pending')", '23505');
  });

  await check('payment retry preserves one record, receipts follow RLS, and only admin can adjust', async () => {
    const insert = `insert into payments(id,student_id,amount,receipt_number) values
      ('${payment}','${student}',42.125,'TEST RECEIPT') on conflict (id) do nothing`;
    await run(insert);
    await run(insert);
    assert.equal((await get(`select id from payment_directory where id = '${payment}' and status = 'completed'`)).length, 1);
    await denied(`insert into payments(student_id,amount,receipt_number)
      values ('${student}',42.125,' test receipt ')`, '23505');
    assert.deepEqual(await get(`update payments set amount=43 where id = '${payment}' returning id`), []);
    await asRole('authenticated', user);
    assert.deepEqual(await get(`select id from payment_directory where id = '${payment}'`), []);
    assert.deepEqual(await get('select id from students'), []);
    assert.deepEqual(await get('select id from payments'), []);
    await asRole('authenticated', admin);
    await run(`update payments set amount=43 where id = '${payment}'`);
    assert.deepEqual(await get(`delete from payments where id = '${payment}' returning id`), []);
    await asRole('postgres');
    assert.equal((await get('select id from app_private.payment_history')).length, 2);
  });

  await check('assistant rejects unassigned users and limits staff to ten requests per minute', async () => {
    await asRole('authenticated', user);
    assert.equal((await get('select allow_assistant_request() as allowed'))[0].allowed, false);
    await asRole('authenticated', staff);
    await db.transaction(async tx => {
      for (let i = 0; i < 11; i++) {
        const { rows } = await tx.query('select allow_assistant_request() as allowed');
        assert.equal(rows[0].allowed, i < 10);
      }
    });
    await denied('select * from claim_school_reminders()', '42501');
    await denied("select reminder_is_current(null,1,'test@example.invalid')", '42501');
  });

  await check('expenses remain admin-only and financial changes leave a private audit trail', async () => {
    await asRole('authenticated', staff);
    await denied("insert into expenses(category,amount) values ('other', 1)", '42501');
    assert.deepEqual(await get('select id from expenses'), []);
    await asRole('authenticated', admin);
    await run("insert into expenses(category,amount,notes) values ('other', 12.5, 'Synthetic private note')");
    await run("update expenses set amount=13.5 where category='other'; delete from expenses where category='other'");
    await denied('select * from app_private.expense_history', '42501');
    await asRole('postgres');
    const entries = await get('select changed_by, operation, previous, current from app_private.expense_history order by id');
    assert.deepEqual(entries.map(entry => entry.operation), ['INSERT', 'UPDATE', 'DELETE']);
    assert.ok(entries.every(entry => entry.changed_by === admin));
    assert.equal(entries[2].previous.amount, 13.5);
    assert.ok(entries.every(entry => !entry.previous?.notes && !entry.current?.notes));
  });

  await check('reminder claims, retry identity, and cancellation checks stay service-only', async () => {
    await asRole('service_role');
    const [claim] = await get('select * from claim_school_reminders()');
    assert.ok(claim);
    assert.equal(claim.recipient, 'learner@example.invalid');
    const current = `select reminder_is_current('${claim.delivery_id}', 1, 'learner@example.invalid') as current`;
    assert.equal((await get(current))[0].current, true);
    assert.deepEqual(await get('select * from claim_school_reminders()'), []);
    await run(`update reminder_deliveries set status='failed', next_attempt_at=now()-interval '1 second'
      where id='${claim.delivery_id}'`);
    const [retry] = await get('select * from claim_school_reminders()');
    assert.equal(retry.delivery_id, claim.delivery_id);
    assert.equal(retry.attempt, 2);
    assert.equal((await get(current))[0].current, false);
    const currentRetry = current.replace(", 1,", ", 2,");
    assert.equal((await get(currentRetry))[0].current, true);
    await asRole('authenticated', staff);
    await run(`update students set email='updated@example.invalid' where id='${student}'`);
    await asRole('service_role');
    assert.equal((await get(currentRetry))[0].current, false);
    await asRole('authenticated', staff);
    await run(`update students set email='learner@example.invalid' where id='${student}';
      update lessons set status='cancelled' where id='${lesson}'`);
    await asRole('service_role');
    assert.equal((await get(currentRetry))[0].current, false);
  });

  await check('no API roles can execute triggers, and all security definers pin search_path', async () => {
    await asRole('postgres');
    const exposed = await get(`
      select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public','app_private') and p.prorettype = 'trigger'::regtype
        and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
    `);
    assert.deepEqual(exposed, []);
    const definers = await get(`
      select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public','app_private') and p.prosecdef
        and not coalesce('search_path=""' = any(p.proconfig), false)
    `);
    assert.deepEqual(definers, []);
  });
  if (process.argv[3]) {
    await check('populated staging snapshot restores into a fresh database with its private document', async () => {
      const directory = resolve(process.argv[3]);
      const { source, tables } = JSON.parse(await readFile(resolve(directory, 'records.json'), 'utf8'));
      const expected = process.env.WHEELSUP_FIXTURE_PROJECT_REF;
      assert.match(expected ?? '', /^[a-z0-9]{20}$/, 'Set WHEELSUP_FIXTURE_PROJECT_REF to the approved synthetic fixture project');
      assert.equal(source, expected);
      const document = JSON.parse(await readFile(resolve(directory, 'document.json'), 'utf8'));
      assert.equal(document.bucket, 'student-documents');
      assert.ok(document.path.startsWith(document.student + '/'));
      const bytes = await readFile(resolve(directory, 'fixture-document.pdf'));
      assert.equal(bytes.length, document.length);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), document.sha256);

      const restoreTables = ['students', 'payments', 'lessons', 'leads', 'reminder_deliveries'];
      await asRole('postgres');
      await db.transaction(async tx => {
        for (const table of restoreTables) {
          assert.equal(tables[table].length, 1);
          await tx.query(`insert into public.${table} select * from jsonb_populate_recordset(null::public.${table}, $1)`,
            [JSON.stringify(tables[table])]);
        }
        await tx.query('insert into storage.objects (bucket_id, name) values ($1, $2)', [document.bucket, document.path]);
        const { rows: [restored] } = await tx.query(`
          select p.id, p.amount::text as amount, s.id as student_id, b.public, r.attempts
          from public.payments p
          join public.students s on s.id = p.student_id
          join public.lessons l on l.student_id = s.id
          join public.reminder_deliveries r on r.event_id = l.id
          join storage.objects o on o.name = $2 and split_part(o.name, '/', 1) = s.id::text
          join storage.buckets b on b.id = o.bucket_id
          where p.id = $1
        `, [tables.payments[0].id, document.path]);
        assert.equal(restored.student_id, document.student);
        assert.equal(Number(restored.amount), Number(tables.payments[0].amount));
        assert.equal(restored.public, false);
        assert.equal(restored.attempts, 1);
      });
      const target = resolve(directory, 'restored-document.pdf');
      await writeFile(target, bytes);
      assert.equal(createHash('sha256').update(await readFile(target)).digest('hex'), document.sha256);
    });
  }
  console.log(`${checks} isolated database checks passed`);
} finally {
  await db.close();
}
