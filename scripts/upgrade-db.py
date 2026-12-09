"""Back up SQLite and apply the schema changes without reimporting schedules."""

from pathlib import Path
import datetime
import sqlite3
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
DATABASE = ROOT / "prisma" / "dev.db"
MIGRATIONS = ROOT / "prisma" / "migrations"


def columns(db, table):
    return {row[1] for row in db.execute(f'PRAGMA table_info("{table}")')}


def migration_sql(directory):
    # Windows must not use the system ANSI encoding when reading SQL files.
    return (MIGRATIONS / directory / "migration.sql").read_text(encoding="utf-8")


def atomic_sql(db, sql):
    try:
        db.executescript("BEGIN;\n" + sql + "\nCOMMIT;")
    except Exception:
        db.rollback()
        raise


def fold(value):
    normalized = unicodedata.normalize("NFD", value or "")
    return "".join(
        char for char in normalized if not unicodedata.category(char).startswith("M")
    ).lower().strip()


def upgrade(db):
    lesson_columns = columns(db, "Lesson")
    if "sourceKey" not in lesson_columns:
        raise SystemExit("Esquema anterior incompatível: migre primeiro para R2/R4/R8.")

    count = db.execute("SELECT COUNT(*) FROM Lesson").fetchone()[0]

    if "professorId" in lesson_columns:
        # This historical migration manages its own foreign-key configuration.
        db.executescript(migration_sql("20261208010000_remove_professors"))

    lesson_columns = columns(db, "Lesson")
    academic_sql = migration_sql("20261208020000_academic_calendar")
    if "semester" not in lesson_columns and "firstSemester" not in lesson_columns:
        atomic_sql(db, academic_sql)
    else:
        # Clean legacy rules/history even when the schema was upgraded earlier.
        cleanup = "\n".join(
            line for line in academic_sql.splitlines()
            if line.startswith(("DELETE FROM", 'UPDATE "ScheduleChange"'))
        )
        atomic_sql(db, cleanup)

    if "firstSemester" not in columns(db, "Lesson"):
        atomic_sql(db, migration_sql("20261208030000_binary_semester"))

    if "teacherName" not in columns(db, "Lesson"):
        atomic_sql(db, migration_sql("20261209010000_teacher_assignment"))

    db.execute("""
        INSERT OR IGNORE INTO "Rule"
          ("id", "code", "name", "description", "isActive", "severity", "parameters")
        VALUES (lower(hex(randomblob(16))), 'TEACHER_OVERLAP',
                'Conflito de docentes',
                'Um docente não pode estar atribuído a duas aulas simultâneas.',
                1, 'ERRO', NULL)
    """)

    rows = db.execute('''
        SELECT l.id, s.name, c.name, COALESCE(r.name, l.sourceRoom),
               l.groups, l.degreeSource, COALESCE(l.teacherName, '')
        FROM Lesson l
        JOIN Shift s ON s.id = l.shiftId
        JOIN Course c ON c.id = s.courseId
        LEFT JOIN Room r ON r.id = l.roomId
    ''').fetchall()
    db.executemany(
        "UPDATE Lesson SET searchText = ? WHERE id = ?",
        ((" | ".join(fold(value) for value in row[1:]), row[0]) for row in rows),
    )

    if db.execute("SELECT COUNT(*) FROM Lesson").fetchone()[0] != count:
        raise RuntimeError("A contagem de aulas mudou durante a migração.")
    if db.execute("PRAGMA foreign_key_check").fetchall():
        raise RuntimeError("Falha na integridade referencial.")
    return count


def main():
    if not DATABASE.exists():
        raise SystemExit("Base inexistente: use npm run setup:db.")

    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    backup = DATABASE.with_name(f"dev.db.backup-{stamp}")
    with sqlite3.connect(DATABASE) as db:
        with sqlite3.connect(backup) as destination:
            db.backup(destination)
        print("Cópia de segurança:", backup)
        count = upgrade(db)
    print("Atualização concluída; aulas preservadas:", count)


if __name__ == "__main__":
    main()
