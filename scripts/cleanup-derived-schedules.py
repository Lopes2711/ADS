"""Remove only derived timetable versions, preserving all original/root schedules.

Dry-run by default. Pass --apply to perform the deletion after creating a SQLite backup.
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
        roots = db.execute(
            'SELECT id, name FROM "Schedule" WHERE "parentId" IS NULL ORDER BY "createdAt"'
        ).fetchall()
        derived = db.execute(
            'SELECT id, name FROM "Schedule" WHERE "parentId" IS NOT NULL ORDER BY "createdAt"'
        ).fetchall()

        if not roots:
            raise SystemExit("Não foi encontrado nenhum horário original. A operação foi cancelada.")

        print("Horários originais a preservar:", len(roots))
        for _, name in roots:
            print("  [PRESERVAR]", name)
        print("Versões derivadas a remover:", len(derived))
        for _, name in derived:
            print("  [REMOVER]", name)

        if not apply:
            print("\nSimulação apenas. Para apagar as versões derivadas, execute:")
            print("  npm run cleanup:derived -- --apply")
            return

        stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        backup = DATABASE.with_name(f"dev.db.backup-cleanup-{stamp}")
        with sqlite3.connect(backup) as destination:
            db.backup(destination)
        print("\nCópia de segurança:", backup)

        db.execute("BEGIN IMMEDIATE")
        db.execute('DELETE FROM "Schedule" WHERE "parentId" IS NOT NULL')
        # Split operations create child Shift records. Remove only children that
        # are now unused; original/root shifts are never touched.
        db.execute('''
            DELETE FROM "Shift"
            WHERE "parentShiftId" IS NOT NULL
              AND NOT EXISTS (
                SELECT 1 FROM "Lesson" WHERE "Lesson"."shiftId" = "Shift"."id"
              )
        ''')
        remaining_roots = db.execute(
            'SELECT COUNT(*) FROM "Schedule" WHERE "parentId" IS NULL'
        ).fetchone()[0]
        remaining_derived = db.execute(
            'SELECT COUNT(*) FROM "Schedule" WHERE "parentId" IS NOT NULL'
        ).fetchone()[0]
        if remaining_roots != len(roots) or remaining_derived != 0:
            db.rollback()
            raise RuntimeError("A limpeza não preservou os horários originais ou deixou versões derivadas.")
        if db.execute("PRAGMA foreign_key_check").fetchall():
            db.rollback()
            raise RuntimeError("A limpeza detetou referências inválidas.")
        db.commit()

    print("\nLimpeza concluída.")
    print("Horários originais preservados:", len(roots))
    print("Versões derivadas removidas:", len(derived))


if __name__ == "__main__":
    main()
