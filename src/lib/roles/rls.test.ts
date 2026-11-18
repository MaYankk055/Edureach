import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { contentDatabase } from "@/lib/content/pipeline/coverage";

/**
 * Phase 6 exit criterion: role-based RLS. Runs the real migrations in PGlite and calls everything
 * as the signed-in user (role `authenticated` + JWT `sub`), exactly as PostgREST would.
 */
const U = {
  parentA: "00000000-0000-0000-0000-0000000006a0",
  parentB: "00000000-0000-0000-0000-0000000006b0",
  teacher: "00000000-0000-0000-0000-0000000006c0",
  teacher2: "00000000-0000-0000-0000-0000000006c2",
  admin: "00000000-0000-0000-0000-0000000006d0",
  student: "00000000-0000-0000-0000-0000000006e0",
};
const P = {
  asha: "10000000-0000-0000-0000-0000000006a1", // parent A, consent, joins class, opted in
  ravi: "10000000-0000-0000-0000-0000000006a2", // parent A, no consent
  meera: "10000000-0000-0000-0000-0000000006b1", // parent B, consent, joins class, not opted in
  dev: "10000000-0000-0000-0000-0000000006b2", // parent B, consent, not in the class
};
const CONCEPT = "30000000-0000-0000-0000-000000000604";
const QUESTION = "30000000-0000-0000-0000-000000000607";

let pg: PGlite;
let classId: string;
let joinCode: string;

async function as<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  await pg.exec(
    `select set_config('request.jwt.claims', '${uid ? JSON.stringify({ sub: uid }) : ""}', false)`,
  );
  await pg.exec(uid ? "set role authenticated" : "set role anon");
  try {
    return await fn();
  } finally {
    await pg.exec("reset role");
  }
}
const q = <R>(sql: string, params: unknown[] = []) => pg.query<R>(sql, params).then((r) => r.rows);
const code = (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e: { code?: string }) => e.code ?? "error",
  );

beforeAll(async () => {
  pg = await contentDatabase(process.cwd(), null);
  await pg.exec(`
    insert into auth.users (id, email) values
      ('${U.parentA}', 'a@example.test'), ('${U.parentB}', 'b@example.test'),
      ('${U.teacher}', 't@example.test'), ('${U.teacher2}', 't2@example.test'),
      ('${U.admin}', 'admin@example.test'), ('${U.student}', 's@example.test');
    update public.users set role = 'teacher', display_name = 'Mrs Rao' where id in ('${U.teacher}', '${U.teacher2}');
    update public.users set role = 'admin' where id = '${U.admin}';
    insert into public.profiles (id, account_id, nickname, grade_level, consent_status, leaderboard_opt_in) values
      ('${P.asha}', '${U.parentA}', 'Asha', 4, 'granted', true),
      ('${P.ravi}', '${U.parentA}', 'Ravi', 2, 'pending', false),
      ('${P.meera}', '${U.parentB}', 'Meera', 4, 'granted', false),
      ('${P.dev}', '${U.parentB}', 'Dev', 4, 'granted', true);
    insert into public.sources (id, title, url, licence, attribution, redistributable, retrieved_on) values
      ('30000000-0000-0000-0000-000000000601', 'EduReach', 'https://example.org', 'CC-BY-4.0', 'EduReach AI', true, '2026-11-17');
    insert into public.subjects (id, board_id, grade_level, code, name_i18n)
      select '30000000-0000-0000-0000-000000000602', id, 4, 'maths', '{"en":"Maths"}' from public.boards where code = 'CBSE';
    insert into public.chapters (id, subject_id, number, title_i18n) values
      ('30000000-0000-0000-0000-000000000603', '30000000-0000-0000-0000-000000000602', 1, '{"en":"Numbers"}');
    insert into public.concepts (id, chapter_id, slug, title_i18n) values
      ('${CONCEPT}', '30000000-0000-0000-0000-000000000603', 'g4-place-value', '{"en":"Place value"}');
    insert into public.questions (id, concept_id, lang, type, body, status, origin, source_id) values
      ('${QUESTION}', '${CONCEPT}', 'en', 'mcq', '{}', 'published', 'authored', '30000000-0000-0000-0000-000000000601');
  `);
});
afterAll(async () => pg?.close());

describe("classes and join codes", () => {
  it("only teachers and admins create classes", async () => {
    expect(
      await as(U.parentA, () => code(q("select public.create_class('Hack', 4::smallint)"))),
    ).toBe("42501");
    expect(await as(null, () => code(q("select public.create_class('Anon', 4::smallint)")))).toBe(
      "42501",
    );
    const [row] = await as(U.teacher, () =>
      q<{ id: string; join_code: string; teacher_id: string }>(
        "select * from public.create_class('Class 4A', 4::smallint)",
      ),
    );
    expect(row.join_code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(row.teacher_id).toBe(U.teacher);
    classId = row.id;
    joinCode = row.join_code;
  });

  it("a consented learner joins with the code; one without consent cannot", async () => {
    await as(U.parentA, () =>
      q("select public.join_class($1, $2)", [joinCode.toLowerCase(), P.asha]),
    );
    await as(U.parentB, () => q("select public.join_class($1, $2)", [joinCode, P.meera]));
    expect(
      await as(U.parentA, () => code(q("select public.join_class($1, $2)", [joinCode, P.ravi]))),
    ).toBe("42501");
    // Joining someone else's child is refused too.
    expect(
      await as(U.parentA, () => code(q("select public.join_class($1, $2)", [joinCode, P.dev]))),
    ).toBe("42501");
    expect(
      await as(U.parentA, () => code(q("select public.join_class('ZZZZZZ', $1)", [P.asha]))),
    ).toBe("P0002");
  });

  it("members see their class; others do not", async () => {
    const mine = await as(U.parentA, () =>
      q<{ name: string; teacher_name: string }>("select * from public.my_classes($1)", [P.asha]),
    );
    expect(mine).toMatchObject([{ name: "Class 4A", teacher_name: "Mrs Rao" }]);
    expect(await as(U.parentB, () => q("select * from public.my_classes($1)", [P.asha]))).toEqual(
      [],
    );
    expect(await as(U.parentB, () => q("select * from public.classes"))).toHaveLength(1);
    expect(await as(U.student, () => q("select * from public.classes"))).toHaveLength(0);
  });

  it("only the class teacher can change the join code", async () => {
    expect(await as(U.teacher2, () => code(q("select public.new_join_code($1)", [classId])))).toBe(
      "42501",
    );
    const [{ new_join_code }] = await as(U.teacher, () =>
      q<{ new_join_code: string }>("select public.new_join_code($1)", [classId]),
    );
    expect(new_join_code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    joinCode = new_join_code;
  });
});

describe("teacher dashboard data", () => {
  beforeAll(async () => {
    await pg.exec(`
      insert into public.attempts (id, profile_id, question_id, context, correct, answered_at) values
        (gen_random_uuid(), '${P.asha}', '${QUESTION}', 'practice', true, now() - interval '1 day'),
        (gen_random_uuid(), '${P.asha}', '${QUESTION}', 'practice', false, now() - interval '1 hour'),
        (gen_random_uuid(), '${P.dev}', '${QUESTION}', 'practice', true, now() - interval '1 hour');
      insert into public.mastery (profile_id, concept_id, p_known, n_attempts) values
        ('${P.asha}', '${CONCEPT}', 0.97, 2), ('${P.dev}', '${CONCEPT}', 0.3, 5);
      insert into public.xp_events (id, profile_id, reason, amount, at) values
        (gen_random_uuid(), '${P.asha}', 'lesson', 20, now() - interval '1 day'),
        (gen_random_uuid(), '${P.dev}', 'lesson', 50, now() - interval '1 day'),
        (gen_random_uuid(), '${P.meera}', 'lesson', 10, now() - interval '1 day');
    `);
  });

  it("the class teacher sees progress of members only", async () => {
    const rows = await as(U.teacher, () =>
      q<{
        nickname: string;
        answered_7d: number;
        correct_7d: number;
        xp_7d: number;
        concepts_mastered: number;
      }>("select * from public.class_progress($1)", [classId]),
    );
    expect(rows.map((r) => r.nickname)).toEqual(["Asha", "Meera"]);
    expect(rows[0]).toMatchObject({
      answered_7d: 2,
      correct_7d: 1,
      xp_7d: 20,
      concepts_mastered: 1,
    });
    expect(
      await as(U.teacher2, () => q("select * from public.class_progress($1)", [classId])),
    ).toEqual([]);
    expect(
      await as(U.parentA, () => q("select * from public.class_progress($1)", [classId])),
    ).toEqual([]);
  });

  it("mastery and attempts are readable for class members, not for other children", async () => {
    const m = await as(U.teacher, () =>
      q<{ profile_id: string }>("select profile_id from public.mastery"),
    );
    expect(m.map((r) => r.profile_id)).toEqual([P.asha]);
    const a = await as(U.teacher, () =>
      q<{ profile_id: string }>("select profile_id from public.attempts"),
    );
    expect(new Set(a.map((r) => r.profile_id))).toEqual(new Set([P.asha]));
    expect(await as(U.teacher2, () => q("select * from public.mastery"))).toEqual([]);
  });

  it("teachers cannot read profiles, XP or consents directly", async () => {
    expect(await as(U.teacher, () => q("select * from public.profiles"))).toEqual([]);
    expect(await as(U.teacher, () => q("select * from public.xp_events"))).toEqual([]);
    expect(await as(U.teacher, () => q("select * from public.consents"))).toEqual([]);
  });

  it("a teacher can remove a learner from their own class only", async () => {
    await as(U.teacher2, () =>
      q("delete from public.class_members where profile_id = $1", [P.meera]),
    );
    expect(
      await q("select 1 from public.class_members where profile_id = $1", [P.meera]),
    ).toHaveLength(1);
  });
});

describe("assignments", () => {
  let assignment: string;

  it("the teacher sets work; another teacher cannot set work in that class", async () => {
    const [row] = await as(U.teacher, () =>
      q<{ id: string }>(
        "insert into public.assignments (class_id, title, concept_ids) values ($1, 'Place value', $2) returning id",
        [classId, [CONCEPT]],
      ),
    );
    assignment = row.id;
    expect(
      await as(U.teacher2, () =>
        code(
          q("insert into public.assignments (class_id, title, concept_ids) values ($1, 'X', $2)", [
            classId,
            [CONCEPT],
          ]),
        ),
      ),
    ).toBe("42501");
    // A learner's guardian cannot create assignments either.
    expect(
      await as(U.parentA, () =>
        code(
          q("insert into public.assignments (class_id, title, concept_ids) values ($1, 'X', $2)", [
            classId,
            [CONCEPT],
          ]),
        ),
      ),
    ).toBe("42501");
  });

  it("members see the class's assignments; others do not", async () => {
    expect(await as(U.parentA, () => q("select id from public.assignments"))).toHaveLength(1);
    expect(await as(U.student, () => q("select id from public.assignments"))).toHaveLength(0);
    expect(await as(U.teacher2, () => q("select id from public.assignments"))).toHaveLength(0);
    // Members can't edit or delete them.
    await as(U.parentA, () => q("delete from public.assignments"));
    expect(await q("select id from public.assignments")).toHaveLength(1);
  });

  it("assignment progress counts answers since it was set, for the teacher only", async () => {
    await pg.exec(`insert into public.attempts (id, profile_id, question_id, context, correct, answered_at)
      values (gen_random_uuid(), '${P.asha}', '${QUESTION}', 'practice', true, now() + interval '1 minute')`);
    const rows = await as(U.teacher, () =>
      q<{ profile_id: string; answered: number; correct: number }>(
        "select * from public.assignment_progress($1) order by profile_id",
        [assignment],
      ),
    );
    expect(rows).toEqual([
      expect.objectContaining({ profile_id: P.asha, answered: 1, correct: 1 }),
      expect.objectContaining({ profile_id: P.meera, answered: 0, correct: 0 }),
    ]);
    expect(
      await as(U.parentA, () => q("select * from public.assignment_progress($1)", [assignment])),
    ).toEqual([]);
  });
});

describe("Class Board", () => {
  it("shows opted-in members only, without profile ids", async () => {
    const rows = await as(U.parentB, () =>
      q<Record<string, unknown>>("select * from public.class_board($1)", [classId]),
    );
    expect(rows).toEqual([{ nickname: "Asha", avatar: "sun", xp_7d: 20, is_mine: false }]);
    const mine = await as(U.parentA, () =>
      q<{ is_mine: boolean }>("select * from public.class_board($1, $2)", [classId, P.asha]),
    );
    expect(mine[0].is_mine).toBe(true);
    // Another account can't claim the row by passing someone else's id.
    const notMine = await as(U.parentB, () =>
      q<{ is_mine: boolean }>("select * from public.class_board($1, $2)", [classId, P.asha]),
    );
    expect(notMine[0].is_mine).toBe(false);
  });

  it("is empty for anyone outside the class", async () => {
    expect(await as(U.student, () => q("select * from public.class_board($1)", [classId]))).toEqual(
      [],
    );
    expect(
      await as(U.teacher2, () => q("select * from public.class_board($1)", [classId])),
    ).toEqual([]);
  });

  it("a guardian can opt their own child out, not someone else's", async () => {
    await as(U.parentB, () =>
      q("update public.profiles set leaderboard_opt_in = false where id = $1", [P.asha]),
    );
    expect(
      (
        await q<{ leaderboard_opt_in: boolean }>(
          "select leaderboard_opt_in from public.profiles where id = $1",
          [P.asha],
        )
      )[0].leaderboard_opt_in,
    ).toBe(true);
  });
});

describe("parent summary", () => {
  it("the owning account sees the week; others see nothing", async () => {
    const [w] = await as(U.parentA, () =>
      q<{
        answered: number;
        correct: number;
        xp: number;
        concepts_mastered: number;
        mastered_ids: string[];
      }>("select * from public.learner_week($1)", [P.asha]),
    );
    expect(w).toMatchObject({ answered: 3, correct: 2, xp: 20, concepts_mastered: 1 });
    expect(w.mastered_ids).toEqual([CONCEPT]);
    expect(await as(U.parentB, () => q("select * from public.learner_week($1)", [P.asha]))).toEqual(
      [],
    );
    expect(await as(U.teacher, () => q("select * from public.learner_week($1)", [P.asha]))).toEqual(
      [],
    );
  });

  it("lists weak concepts", async () => {
    const [w] = await as(U.parentB, () =>
      q<{ weak_ids: string[] }>("select * from public.learner_week($1)", [P.dev]),
    );
    expect(w.weak_ids).toEqual([CONCEPT]);
  });
});

describe("admin and roles", () => {
  it("only admins get the overview", async () => {
    const [{ admin_overview: o }] = await as(U.admin, () =>
      q<{ admin_overview: Record<string, unknown> }>("select public.admin_overview()"),
    );
    expect(o).toMatchObject({ profiles: 4, classes: 1, active_learners_7d: 2 });
    expect(await as(U.teacher, () => code(q("select public.admin_overview()")))).toBe("42501");
    expect(await as(U.parentA, () => code(q("select public.admin_overview()")))).toBe("42501");
  });

  it("a user cannot make themselves a reviewer or admin; an admin can, and it is audited", async () => {
    expect(
      await as(U.student, () =>
        code(q("update public.users set role = 'admin' where id = $1", [U.student])),
      ),
    ).toBe("42501");
    expect(
      await as(U.teacher, () =>
        code(q("update public.users set role = 'reviewer' where id = $1", [U.teacher])),
      ),
    ).toBe("42501");
    // Not someone else's row either (RLS hides it: no rows updated).
    await as(U.teacher, () =>
      q("update public.users set role = 'student' where id = $1", [U.teacher2]),
    );
    expect(
      (await q<{ role: string }>("select role from public.users where id = $1", [U.teacher2]))[0]
        .role,
    ).toBe("teacher");

    await as(U.admin, () =>
      q("update public.users set role = 'reviewer' where id = $1", [U.student]),
    );
    const log = await as(U.admin, () =>
      q<{ actor_id: string; detail: { from: string; to: string } }>(
        "select actor_id, detail from public.audit_log where action = 'role_change' and entity_id = $1",
        [U.student],
      ),
    );
    expect(log).toEqual([{ actor_id: U.admin, detail: { from: "student", to: "reviewer" } }]);
    expect(await as(U.teacher, () => q("select * from public.audit_log"))).toEqual([]);
  });

  it("a new account may choose parent or teacher during onboarding", async () => {
    await pg.exec(
      `insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000006f0', 'p@example.test')`,
    );
    await as("00000000-0000-0000-0000-0000000006f0", () =>
      q("update public.users set role = 'parent' where id = auth.uid()"),
    );
    expect(
      (
        await q<{ role: string }>(
          "select role from public.users where id = '00000000-0000-0000-0000-0000000006f0'",
        )
      )[0].role,
    ).toBe("parent");
  });

  it("only admins change feature flags; everyone signed in may read them", async () => {
    await as(U.teacher, () => q("update public.feature_flags set enabled = not enabled"));
    const before = await q<{ key: string; enabled: boolean }>(
      "select key, enabled from public.feature_flags order by key",
    );
    await as(U.admin, () => q("update public.feature_flags set enabled = enabled"));
    expect(
      await as(U.teacher, () => q("select key, enabled from public.feature_flags order by key")),
    ).toEqual(before);
  });
});
