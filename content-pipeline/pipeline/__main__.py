"""CLI entry point. Stages are implemented in Phase 2; Phase 0 defines the contract."""

import argparse
import sys

STAGES = ["ingest", "clean", "chunk", "tag", "embed", "simplify", "translate", "publish"]


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="pipeline", description="EduReach AI content pipeline")
    parser.add_argument("stage", choices=STAGES, help="pipeline stage to run")
    parser.add_argument("--input", required=True, help="input directory or file")
    parser.add_argument("--output", required=True, help="output directory")
    parser.add_argument("--dry-run", action="store_true", help="validate only, write nothing")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    print(f"[pipeline] stage '{args.stage}' is not implemented yet (Phase 2).", file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
