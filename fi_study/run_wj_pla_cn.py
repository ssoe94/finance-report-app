import json
import pathlib
import sys
import traceback


def display(*_args, **_kwargs):
    return None


def main() -> int:
    notebook_path = pathlib.Path("wj_pla (cn).ipynb")
    nb = json.loads(notebook_path.read_text(encoding="utf-8"))

    try:
        import matplotlib

        matplotlib.use("Agg", force=True)
    except Exception:
        pass

    namespace = {
        "__name__": "__main__",
        "__file__": str(notebook_path),
        "display": display,
    }

    for index, cell in enumerate(nb.get("cells", [])):
        if cell.get("cell_type") != "code":
            continue

        code = "".join(cell.get("source", []))
        if not code.strip():
            continue

        try:
            exec(compile(code, f"{notebook_path}#cell-{index}", "exec"), namespace)
        except SystemExit:
            raise
        except Exception as exc:
            print(f"ERROR executing {notebook_path} cell {index}: {exc}", file=sys.stderr)
            traceback.print_exc()
            return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

