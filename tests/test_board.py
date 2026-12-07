# Tests for sprint/board.py: init is repeatable, add gives auto IDs, set + list work.
import os
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOARD = os.path.join(ROOT, "sprint", "board.py")
SHEETS = ["Tasks", "Bugs", "Cycles", "Research", "Reader reports", "Ideas"]


def run(env, *args):
    out = subprocess.run([sys.executable, BOARD, *args], env=env,
                         capture_output=True, text=True)
    assert out.returncode == 0, out.stderr
    return out.stdout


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
    print("board ok")


main()
