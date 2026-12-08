"""Refit from committed catalogs without downloads. Check all placements and numerical results."""
import numpy as np
from study import read, run


def compare(actual, expected, path="root"):
    if isinstance(expected, dict):
        assert actual.keys() == expected.keys()
        for key in expected:
            compare(actual[key], expected[key], f"{path}.{key}")
    elif isinstance(expected, (list, tuple)):
        assert len(actual) == len(expected)
        for i, (left, right) in enumerate(zip(actual, expected)):
            compare(left, right, f"{path}[{i}]")
    elif isinstance(expected, float):
        np.testing.assert_allclose(actual, expected, rtol=2e-5, atol=1e-6, err_msg=path)
    else:
        assert actual == expected, (path, actual, expected)


if __name__ == "__main__":
    study, predictions = run()
    compare(study, read("study"))
    compare(predictions, read("predictions"))
    print(f"Verified the refit, {len(study['groups'])} transfer catalogs and {len(predictions)} query records.")
