# Tests for sprint/board.py: init is repeatable, add gives auto IDs, set + list work,
# and bad input fails with a clear message (no traceback).
import os
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOARD = os.path.join(ROOT, "sprint", "board.py")
SHEETS = ["Tasks", "Bugs", "Cycles", "Research", "Reader reports", "Ideas"]


def proc(env, *args):
    return subprocess.run([sys.executable, BOARD, *args], env=env,
                          capture_output=True, text=True)


def run(env, *args):
    out = proc(env, *args)
    assert out.returncode == 0, out.stderr
    return out.stdout


def run_fail(env, *args):
    out = proc(env, *args)
    assert out.returncode != 0, out.stdout
    assert "Traceback" not in out.stderr, out.stderr
    return out.stderr


def main():
    from openpyxl import load_workbook
    tmp = tempfile.mkdtemp()
    path = os.path.join(tmp, "test.xlsx")
    env = dict(os.environ, BOARD_PATH=path)

    # init twice: 6 sheets, header not doubled
    run(env, "init")
    run(env, "init")
    wb = load_workbook(path)
    assert wb.sheetnames == SHEETS, wb.sheetnames
    assert wb["Tasks"].max_row == 1, "header doubled"
    assert wb["Tasks"]["A1"].value == "ID"

    # add gives auto IDs
    assert "T-001" in run(env, "add", "Tasks", "Title=x")
    assert "T-002" in run(env, "add", "Tasks", "Title=y")

    # set + list
    run(env, "set", "Tasks", "T-001", "Status=Done")
    lines = [l for l in run(env, "list", "Tasks", "Status=Done").splitlines() if l.strip()]
    assert len(lines) == 1 and "T-001" in lines[0], lines

    # (a) importing the module has no side effects (no main() at import)
    imp = subprocess.run([sys.executable, "-c",
                          "import sys; sys.path.insert(0, 'sprint'); import board"],
                         cwd=ROOT, env=env, capture_output=True, text=True)
    assert imp.returncode == 0, imp.stderr
    assert imp.stdout == "", imp.stdout

    # (b) a non X-N ID cell is skipped by next_id
    path2 = os.path.join(tmp, "test2.xlsx")
    env2 = dict(os.environ, BOARD_PATH=path2)
    run(env2, "init")
    run(env2, "add", "Tasks", "Title=x")
    run(env2, "add", "Tasks", "Title=y")
    wb2 = load_workbook(path2)
    wb2["Tasks"].append(["note", "stray row"])
    wb2.save(path2)
    assert "T-003" in run(env2, "add", "Tasks", "Title=z")

    # (c) missing board file: clear message, no traceback
    env3 = dict(os.environ, BOARD_PATH=os.path.join(tmp, "missing.xlsx"))
    err = run_fail(env3, "list", "Tasks")
    assert "board file not found" in err, err

    # (d) set with too few args: usage message, no traceback
    err = run_fail(env, "set", "Tasks")
    assert "usage" in err, err

    # (e) arg without '=' is rejected, not stored as an empty value
    err = run_fail(env, "add", "Tasks", "Title")
    assert "key=value" in err, err
    assert "Title" in err, err
    print("board ok")


main()
