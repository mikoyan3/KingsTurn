# /// script
# requires-python = ">=3.12"
# ///
"""Create task-graph edges with GitHub's native relationships.

uv run scripts/gh/link.py sub <parent> <child>          # child becomes a sub-issue of parent
uv run scripts/gh/link.py blocked-by <issue> <blocker>  # issue is blocked by blocker
"""

from __future__ import annotations

import argparse

from _gh import database_id, gh, repo


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="command", required=True)
    p_sub = sub.add_parser("sub", help="make CHILD a sub-issue of PARENT")
    p_sub.add_argument("parent", type=int)
    p_sub.add_argument("child", type=int)
    p_block = sub.add_parser("blocked-by", help="mark ISSUE as blocked by BLOCKER")
    p_block.add_argument("issue", type=int)
    p_block.add_argument("blocker", type=int)
    args = parser.parse_args()

    if args.command == "sub":
        gh(
            "api",
            "--method",
            "POST",
            f"repos/{repo()}/issues/{args.parent}/sub_issues",
            "-F",
            f"sub_issue_id={database_id(args.child)}",
        )
        print(f"#{args.child} is now a sub-issue of #{args.parent}")
    else:
        if args.issue == args.blocker:
            raise SystemExit("error: an issue cannot block itself")
        gh(
            "api",
            "--method",
            "POST",
            f"repos/{repo()}/issues/{args.issue}/dependencies/blocked_by",
            "-F",
            f"issue_id={database_id(args.blocker)}",
        )
        print(f"#{args.issue} is now blocked by #{args.blocker}")


if __name__ == "__main__":
    main()
