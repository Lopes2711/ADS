"""Remove non-original timetable versions while preserving every main/original schedule.

Dry-run by default. Pass --apply to perform deletion after creating a SQLite backup.
"""
from pathlib import Path
import datetime
import sqlite3
import sys

ROOT = Path(__file__).resolve().parents[1]
DATABASE = ROOT / "prisma" / "dev.db"


def main():
    if not DATABASE.exists():
        raise SystemExit("Base de dados inexistente: execute npm run setup:db.")

    apply = "--apply" in sys.argv[1:]
    with sqlite3.connect(DATABASE) as db:
        db.execute("PRAGMA foreign_keys = ON")
        originals = db.execute(
            'SELECT id, name FROM "Schedule" WHERE "isMain" = 1 ORDER BY "createdAt"'
        ).fetchall()
        derived = db.execute(
            'SELECT id, name FROM "Schedule" WHERE "isMain" = 0 ORDER BY "createdAt"'
        ).fetchall()

        if not originals:
            raise SystemExit("Não foi encontrado nenhum horário original marcado como principal. Operação cancelada.")

        original_lesson_counts = {
            schedule_id: db.execute(
                'SELECT COUNT(*) FROM "Lesson" WHERE "scheduleId" = ?', (schedule_id,)
            ).fetchone()[0]
            for schedule_id, _ in originals
        }

        print("Horários originais/principais a preservar:", len(originals))
        for _, name in originals:
            print("  [PRESERVAR]", name)
        print("Horários não originais a remover:", len(derived))
        for _, name in derived:
            print("  [REMOVER]", name)

        if not apply:
            print("\nSimulação apenas. Para apagar as versões não originais, execute:")
            print("  npm run cleanup:derived -- --apply")
            return

        stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        backup = DATABASE.with_name(f"dev.db.backup-cleanup-{stamp}")
        with sqlite3.connect(backup) as destination:
            db.backup(destination)
        print("\nCópia de segurança:", backup)

        db.execute("BEGIN IMMEDIATE")
        db.execute('DELETE FROM "Schedule" WHERE "isMain" = 0')
        # Split operations create child Shift records. Remove only children that
        # are now unused; original/root shifts are never touched.
        db.execute('''
            DELETE FROM "Shift"
            WHERE "parentShiftId" IS NOT NULL
              AND NOT EXISTS (
                SELECT 1 FROM "Lesson" WHERE "Lesson"."shiftId" = "Shift"."id"
              )
        ''')

        remaining_originals = db.execute(
            'SELECT COUNT(*) FROM "Schedule" WHERE "isMain" = 1'
        ).fetchone()[0]
        remaining_derived = db.execute(
            'SELECT COUNT(*) FROM "Schedule" WHERE "isMain" = 0'
        ).fetchone()[0]
        remaining_lesson_counts = {
            schedule_id: db.execute(
                'SELECT COUNT(*) FROM "Lesson" WHERE "scheduleId" = ?', (schedule_id,)
            ).fetchone()[0]
            for schedule_id, _ in originals
        }

        if remaining_originals != len(originals) or remaining_derived != 0:
            db.rollback()
            raise RuntimeError("A limpeza não preservou os originais ou deixou versões não originais.")
        if remaining_lesson_counts != original_lesson_counts:
            db.rollback()
            raise RuntimeError("A contagem de aulas de um horário original foi alterada.")
        if db.execute("PRAGMA foreign_key_check").fetchall():
            db.rollback()
            raise RuntimeError("A limpeza detetou referências inválidas.")
        db.commit()

    print("\nLimpeza concluída.")
    print("Horários originais preservados:", len(originals))
    print("Aulas originais preservadas:", sum(original_lesson_counts.values()))
    print("Versões não originais removidas:", len(derived))


if __name__ == "__main__":
    main()
