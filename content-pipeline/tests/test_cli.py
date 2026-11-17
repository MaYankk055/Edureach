import pytest

from pipeline.__main__ import STAGES, build_parser, main


def test_all_stages_are_exposed():
    assert STAGES[0] == "ingest" and STAGES[-1] == "publish"


def test_unknown_stage_is_rejected():
    with pytest.raises(SystemExit):
        build_parser().parse_args(["scrape", "--input", "a", "--output", "b"])


def test_unimplemented_stage_returns_nonzero():
    assert main(["ingest", "--input", "a", "--output", "b"]) == 2
