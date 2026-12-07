# Sprint board helper: keeps sprint/sprint.xlsx in the same shape for every agent.
# Usage:
#   python sprint/board.py init
#   python sprint/board.py add <sheet> key=value ...
#   python sprint/board.py set <sheet> <ID> key=value ...
#   python sprint/board.py list <sheet> [key=value ...]
# Env BOARD_PATH overrides the default file.
import os
import re
import sys
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font

DEFAULT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sprint.xlsx")
PATH = os.environ.get("BOARD_PATH", DEFAULT)

# Sheet name -> columns (from the sprint design spec, "Board" section).
SHEETS = {
    "Tasks": ["ID", "Title", "Role", "Owner agent", "Status", "Cycle", "Files", "Notes"],
    "Bugs": ["ID", "Found by", "Steps", "Severity", "Status", "Fixed in commit"],
    "Cycles": ["Cycle", "Dates", "Goal", "Done", "Retro"],
    "Research": ["Date", "Source/finding", "Suggestion", "Decision"],
    "Reader reports": ["Cycle", "Where attention dropped", "What helped", "Resulting task IDs"],
    "Ideas": ["ID", "Date", "Proposed by", "Idea", "Why", "Status", "Task ID"],
}
# Sheets with an auto ID column, and the ID prefix.
PREFIX = {"Tasks": "T", "Bugs": "B", "Ideas": "I"}


def init():
    # Create the file or any missing sheet. Existing rows are never touched.
    wb = load_workbook(PATH) if os.path.exists(PATH) else Workbook()
    if wb.sheetnames == ["Sheet"]:
        del wb["Sheet"]
    for name, cols in SHEETS.items():
        if name in wb.sheetnames:
            continue
        ws = wb.create_sheet(name)
        ws.append(cols)
        for cell in ws[1]:
            cell.font = Font(bold=True)
        ws.freeze_panes = "A2"
    wb.save(PATH)


def parse(pairs):
    # ["a=b", "c=d"] -> {"a": "b", "c": "d"}
    out = {}
    for p in pairs:
        if "=" not in p:
            sys.exit("expected key=value, got '%s'" % p)
        key, _, val = p.partition("=")
        out[key] = val
    return out


def check_cols(name, values):
    for key in values:
        if key not in SHEETS[name]:
            sys.exit("unknown column '%s' in %s. Columns: %s" % (key, name, SHEETS[name]))


def next_id(ws, prefix):
    # Only cells shaped like X-N count; stray values (notes, blanks) are skipped.
    nums = []
    for r in ws.iter_rows(min_row=2, values_only=True):
        m = re.match(r"^[A-Z]-(\d+)$", str(r[0] or ""))
        if m:
            nums.append(int(m.group(1)))
    return "%s-%03d" % (prefix, max(nums, default=0) + 1)


def add(name, values):
    check_cols(name, values)
    wb = load_workbook(PATH)
    ws = wb[name]
    if name in PREFIX:
        values["ID"] = next_id(ws, PREFIX[name])
    ws.append([values.get(c, "") for c in SHEETS[name]])
    wb.save(PATH)
    print(values.get("ID", "added"))


def set_row(name, row_id, values):
    check_cols(name, values)
    if name not in PREFIX:
        sys.exit("set works only on sheets with IDs: %s" % list(PREFIX))
    wb = load_workbook(PATH)
    ws = wb[name]
    for row in ws.iter_rows(min_row=2):
        if row[0].value == row_id:
            for key, val in values.items():
                row[SHEETS[name].index(key)].value = val
            wb.save(PATH)
            print("updated", row_id)
            return
    sys.exit("no row %s in %s" % (row_id, name))


def list_rows(name, filters):
    check_cols(name, filters)
    ws = load_workbook(PATH)[name]
    cols = SHEETS[name]
    for row in ws.iter_rows(min_row=2, values_only=True):
        rec = dict(zip(cols, row))
        if all(str(rec[k] or "") == v for k, v in filters.items()):
            print(" | ".join(str(v or "") for v in row))


def main():
    args = sys.argv[1:]
    if not args:
        sys.exit("usage: board.py init | add | set | list (see header comment)")
    cmd = args[0]
    if cmd == "init":
        init()
        return
    if not os.path.exists(PATH):
        sys.exit("board file not found: %s (run: python sprint/board.py init)" % PATH)
    if len(args) < 2 or args[1] not in SHEETS:
        sys.exit("need a sheet name: %s" % list(SHEETS))
    name = args[1]
    if cmd == "add":
        add(name, parse(args[2:]))
    elif cmd == "set":
        if len(args) < 3:
            sys.exit("usage: board.py set <sheet> <ID> key=value ...")
        set_row(name, args[2], parse(args[3:]))
    elif cmd == "list":
        list_rows(name, parse(args[2:]))
    else:
        sys.exit("unknown command " + cmd)


if __name__ == "__main__":
    main()
