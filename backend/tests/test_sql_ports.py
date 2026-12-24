"""``SqlPorts`` (``sql_ports.py``) serves each name from one adapter only."""

from collections import Counter

from sql_ports import SqlPorts


def test_no_two_adapters_behind_sql_ports_define_the_same_name() -> None:
    # Inheritance would serve a name two adapters define from the first of them, silently.
    definitions = Counter(
        name
        for adapter in SqlPorts.__bases__
        for name in vars(adapter)
        if not (name.startswith("__") and name.endswith("__"))
    )

    assert [name for name, adapters in definitions.items() if adapters > 1] == []
