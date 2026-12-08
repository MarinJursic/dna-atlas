"""Refit from committed catalogs without downloads. Check all placements and numerical results."""
import numpy as np
from study import read, run


def compare(actual, expected):
    if isinstance(expected, dict):
        assert actual.keys() == expected.keys()
        for key in expected:
            compare(actual[key], expected[key])
    elif isinstance(expected, (list, tuple)):
        assert len(actual) == len(expected)
        for left, right in zip(actual, expected):
            compare(left, right)
    elif isinstance(expected, float):
        np.testing.assert_allclose(actual, expected, rtol=2e-5, atol=1e-6)
    else:
        assert actual == expected, (actual, expected)


if __name__ == "__main__":
    study, predictions = run()
    compare(study, read("study"))
    compare(predictions, read("predictions"))
    print(f"Verified the refit, {len(study['groups'])} transfer catalogs and {len(predictions)} query records.")
